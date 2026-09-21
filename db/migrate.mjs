// Applies db/schema.sql to the DATABASE_URL database.
// Usage: node db/migrate.mjs
import "dotenv/config";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const here = dirname(fileURLToPath(import.meta.url));
const schema = readFileSync(join(here, "schema.sql"), "utf8");

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL is not set. Copy .env.example to .env first.");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString });
try {
  await pool.query(schema);
  console.log("Schema applied OK.");
} finally {
  await pool.end();
}
