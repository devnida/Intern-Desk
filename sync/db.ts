import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

/** Load .env.local for local runs (GitHub Actions passes DATABASE_URL as a secret). */
function loadEnv() {
  const p = join(import.meta.dirname, "..", ".env.local");
  if (!existsSync(p)) return;
  for (const line of readFileSync(p, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

export function connect() {
  loadEnv();
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  return new pg.Pool({ connectionString: url, max: 3, ssl: local ? false : { rejectUnauthorized: true } });
}

export async function migrate(pool: pg.Pool) {
  const sql = readFileSync(join(import.meta.dirname, "schema.sql"), "utf8");
  await pool.query(sql);
}
