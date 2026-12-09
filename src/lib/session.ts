/**
 * Single-user session: an HMAC-signed cookie "v1.<expiresAtMs>.<signature>".
 * Uses Web Crypto so it works both in proxy.ts and in server code.
 */
export const SESSION_COOKIE = "id_session";
export const SESSION_DAYS = 30;

const enc = new TextEncoder();

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  let bin = "";
  for (const b of new Uint8Array(sig)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Signing key = secret + password: changing CRM_PASSWORD logs every session out. */
function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET missing or too short (min 32 chars)");
  return `${s}|${process.env.CRM_PASSWORD ?? ""}`;
}

export async function createSessionValue(now = Date.now()): Promise<{ value: string; expires: Date }> {
  const exp = now + SESSION_DAYS * 24 * 3600 * 1000;
  const payload = `v1.${exp}`;
  return { value: `${payload}.${await hmac(secret(), payload)}`, expires: new Date(exp) };
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function isValidSession(value: string | undefined | null, now = Date.now()): Promise<boolean> {
  if (!value) return false;
  const parts = value.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp < now) return false;
  try {
    return safeEqual(parts[2], await hmac(secret(), `v1.${parts[1]}`));
  } catch {
    return false;
  }
}

export async function checkPassword(input: string): Promise<boolean> {
  const expected = process.env.CRM_PASSWORD;
  if (!expected) return false;
  // compare HMACs so the comparison time doesn't depend on the password content
  const [a, b] = await Promise.all([hmac(secret(), `pw:${input}`), hmac(secret(), `pw:${expected}`)]);
  return safeEqual(a, b);
}
