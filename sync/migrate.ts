import { connect, migrate } from "./db";

const pool = connect();
await migrate(pool);
console.log("schema up to date");
await pool.end();
