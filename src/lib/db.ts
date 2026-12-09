import "server-only";
import pg from "pg";
import { attachDatabasePool } from "@vercel/functions";

// keep dates as strings (like the JSON the UI expects), not JS Date objects
pg.types.setTypeParser(1082, (v: string) => v); // date -> "2027-01-15"
const tsz = (v: string) => {
  const d = new Date(v.replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00"));
  return Number.isNaN(d.getTime()) ? v : d.toISOString();
};
pg.types.setTypeParser(1184, tsz); // timestamptz -> ISO
pg.types.setTypeParser(1114, tsz); // timestamp
pg.types.setTypeParser(20, (v: string) => Number(v)); // bigint counts -> number

let pool: pg.Pool | null = null;

function getPool() {
  if (!pool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not configured");
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
    pool = new pg.Pool({
      connectionString: url,
      max: 5,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
      ssl: local ? false : { rejectUnauthorized: true },
    });
    // on Vercel: release idle clients before the function instance is suspended
    attachDatabasePool(pool);
  }
  return pool;
}

/** Parameterised query ($1, $2 …) returning rows. */
export async function q<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const res = await getPool().query(text, params);
  return res.rows as T[];
}
