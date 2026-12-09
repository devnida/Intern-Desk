"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { q } from "@/lib/db";
import { SESSION_COOKIE, checkPassword, createSessionValue } from "@/lib/session";
import { CATEGORIES, CHECKLIST, isStage, type Stage } from "@/lib/meta";

// ------------------------------------------------------------------ auth

/** Only same-origin paths ("/jobs?x=1"); anything that resolves elsewhere ("/\\evil", "//evil") goes home. */
function safeNext(next: string) {
  try {
    const u = new URL(next, "http://local.invalid");
    return u.origin === "http://local.invalid" && next.startsWith("/") ? u.pathname + u.search : "/";
  } catch {
    return "/";
  }
}

const MAX_FAILURES = 8; // per IP per 15 minutes

async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
}

export async function login(_prev: { error?: string } | undefined, form: FormData) {
  const password = String(form.get("password") ?? "");
  const ip = await clientIp();
  const recent = await q<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM login_failures WHERE ip = $1 AND at > now() - interval '15 minutes'`,
    [ip],
  );
  if (recent[0].n >= MAX_FAILURES) return { error: "Too many attempts. Try again in 15 minutes." };
  if (!(await checkPassword(password))) {
    await q(`INSERT INTO login_failures (ip) VALUES ($1)`, [ip]);
    await q(`DELETE FROM login_failures WHERE at < now() - interval '1 day'`);
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    return { error: "Wrong password" };
  }
  const { value, expires } = await createSessionValue();
  (await cookies()).set(SESSION_COOKIE, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
  redirect(safeNext(String(form.get("next") ?? "/")));
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

// ---------------------------------------------------------------- stages

const toId = (v: unknown) => {
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : NaN;
};

async function upsertStage(ids: number[], stage: Stage) {
  // log only real changes (for the statistics)
  await q(
    `INSERT INTO stage_events (job_id, stage)
     SELECT id, $2 FROM unnest($1::int[]) AS id
     WHERE COALESCE((SELECT stage FROM applications WHERE job_id = id), 'new') <> $2`,
    [ids, stage],
  );
  await q(
    `INSERT INTO applications (job_id, stage, updated_at, applied_at)
     SELECT id, $2, now(), CASE WHEN $2 = 'applied' THEN now() END FROM unnest($1::int[]) AS id
     ON CONFLICT (job_id) DO UPDATE SET stage = EXCLUDED.stage, updated_at = now(),
       applied_at = CASE WHEN EXCLUDED.stage IN ('new','interested','discarded') THEN NULL
                         ELSE COALESCE(applications.applied_at, EXCLUDED.applied_at) END`,
    [ids, stage],
  );
}

export async function setStage(rawId: number, stage: string) {
  await requireSession();
  const id = toId(rawId);
  if (!Number.isInteger(id) || !isStage(stage)) throw new Error("Invalid data");
  await upsertStage([id], stage);
  revalidatePath("/", "layout");
}

export async function bulkSetStage(ids: number[], stage: string) {
  await requireSession();
  const clean = ids.map(toId).filter((i) => Number.isInteger(i)).slice(0, 500);
  if (!isStage(stage) || clean.length === 0) throw new Error("Invalid data");
  await upsertStage(clean, stage);
  revalidatePath("/", "layout");
}

/**
 * Applied date: the day typed in the form (a Zurich calendar day, stored as Zurich midnight);
 * empty = keep the existing one (or now when moving to Applied); cleared before "applied" stages.
 */
const DAY = `(($6::date)::timestamp AT TIME ZONE 'Europe/Zurich')`;
const APPLIED_NEW = `CASE WHEN $2 IN ('new','interested','discarded') THEN NULL ELSE COALESCE(${DAY}, now()) END`;
const APPLIED_UPDATE = `CASE WHEN $2 IN ('new','interested','discarded') THEN NULL
  ELSE COALESCE(${DAY}, applications.applied_at, now()) END`;

const validDate = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);

export async function saveDetails(rawId: number, _prev: unknown, form: FormData) {
  await requireSession();
  const id = toId(rawId);
  if (!Number.isInteger(id)) throw new Error("Invalid id");
  const stage = String(form.get("stage") ?? "new");
  if (!isStage(stage)) return { ok: false, message: "Invalid stage" };
  const notes = String(form.get("notes") ?? "").slice(0, 10000);
  const contact = String(form.get("contact") ?? "").slice(0, 500);
  const followUp = validDate(String(form.get("follow_up") ?? ""));
  const appliedAt = validDate(String(form.get("applied_at") ?? ""));
  await q(
    `INSERT INTO stage_events (job_id, stage)
     SELECT $1, $2 WHERE COALESCE((SELECT stage FROM applications WHERE job_id = $1), 'new') <> $2`,
    [id, stage],
  );
  await q(
    `INSERT INTO applications (job_id, stage, notes, contact, follow_up, applied_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, ${APPLIED_NEW}, now())
     ON CONFLICT (job_id) DO UPDATE SET stage = EXCLUDED.stage, notes = EXCLUDED.notes, contact = EXCLUDED.contact,
       follow_up = EXCLUDED.follow_up, applied_at = ${APPLIED_UPDATE}, updated_at = now()`,
    [id, stage, notes, contact, followUp, appliedAt],
  );
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved" };
}

export async function toggleChecklist(rawId: number, key: string, done: boolean) {
  await requireSession();
  const id = toId(rawId);
  if (!Number.isInteger(id) || !CHECKLIST.some((c) => c.key === key)) throw new Error("Invalid data");
  await q(
    `INSERT INTO applications (job_id, stage, checklist, updated_at) VALUES ($1, 'interested', jsonb_build_object($2::text, $3::boolean), now())
     ON CONFLICT (job_id) DO UPDATE SET checklist = applications.checklist || jsonb_build_object($2::text, $3::boolean), updated_at = now()`,
    [id, key, done],
  );
  // ticking a document on a brand-new role means you're working on it
  await q(`UPDATE applications SET stage = 'interested' WHERE job_id = $1 AND stage = 'new'`, [id]);
  revalidatePath("/", "layout");
}

// --------------------------------------------------------------- hiding

export async function hideCompany(rawCompanyId: number) {
  await requireSession();
  const id = toId(rawCompanyId);
  if (!Number.isInteger(id)) throw new Error("Invalid id");
  await q(
    `INSERT INTO hidden (kind, value, label) SELECT 'company', key, name FROM companies WHERE id = $1 ON CONFLICT DO NOTHING`,
    [id],
  );
  revalidatePath("/", "layout");
}

export async function hideCategory(category: string) {
  await requireSession();
  if (!(CATEGORIES as readonly string[]).includes(category)) throw new Error("Invalid category");
  await q(`INSERT INTO hidden (kind, value, label) VALUES ('category', $1, $1) ON CONFLICT DO NOTHING`, [category]);
  revalidatePath("/", "layout");
}

export async function unhide(kind: string, value: string) {
  await requireSession();
  if (kind !== "company" && kind !== "category") throw new Error("Invalid kind");
  await q(`DELETE FROM hidden WHERE kind = $1 AND value = $2`, [kind, value.slice(0, 300)]);
  revalidatePath("/", "layout");
}

export async function unhideCompany(rawCompanyId: number) {
  await requireSession();
  const id = toId(rawCompanyId);
  if (!Number.isInteger(id)) throw new Error("Invalid id");
  await q(`DELETE FROM hidden WHERE kind = 'company' AND value = (SELECT key FROM companies WHERE id = $1)`, [id]);
  revalidatePath("/", "layout");
}

export async function hideCategoryForm(form: FormData) {
  await hideCategory(String(form.get("category") ?? ""));
}

// ------------------------------------------------------------- companies

export async function saveCompanyNotes(rawId: number, _prev: unknown, form: FormData) {
  await requireSession();
  const id = toId(rawId);
  if (!Number.isInteger(id)) throw new Error("Invalid id");
  const notes = String(form.get("notes") ?? "").slice(0, 10000);
  await q(`UPDATE companies SET notes = $2 WHERE id = $1`, [id, notes]);
  revalidatePath(`/companies/${id}`);
  return { ok: true, message: "Saved" };
}
