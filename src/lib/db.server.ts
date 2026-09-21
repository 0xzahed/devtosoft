// Server-only PostgreSQL pool (never import from client components).
// This module is loaded via dynamic `await import()` inside server functions
// so `pg` is never bundled for the browser.
import "dotenv/config";
import { Pool } from "pg";

let pool: Pool | null = null;

export function getPool(): Pool {
  if (pool) return pool;
  const connectionString = process.env["DATABASE_URL"];
  if (!connectionString || connectionString.trim() === "") {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env and point it at PostgreSQL.",
    );
  }
  pool = new Pool({ connectionString, max: 10 });
  pool.on("error", (err) => {
    console.error("[db] idle pool error", err);
  });
  return pool;
}
