import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { SESSION_COOKIE, isValidSession } from "./session";

/** Authoritative check for server components and server actions. */
export async function requireSession(): Promise<void> {
  // DB reads (and the Neon driver's own clock use) must happen at request time
  await connection();
  const store = await cookies();
  if (!(await isValidSession(store.get(SESSION_COOKIE)?.value))) redirect("/login");
}
