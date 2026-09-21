// Creates/updates the admin login in PostgreSQL.
// Usage: ADMIN_EMAIL=... ADMIN_PASSWORD=... node db/seed.mjs
import "dotenv/config";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import pg from "pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL is not set. Copy .env.example to .env first.");
  process.exit(1);
}

const email = (process.env.ADMIN_EMAIL || "admin@devtosoft.com").trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD || "DevToSoft@2026";
if (password.length < 8) {
  console.error("ADMIN_PASSWORD must be at least 8 characters.");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString });
try {
  const hash = await bcrypt.hash(password, 10);
  await pool.query(
    `INSERT INTO admin_users (email, password_hash)
     VALUES ($1, $2)
     ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash`,
    [email, hash],
  );
  console.log(`Admin user ready: ${email}`);

  // Seed portfolio projects (only inserts slugs that don't exist yet,
  // so edits made in /admin are never overwritten).
  const here = dirname(fileURLToPath(import.meta.url));
  const seeds = JSON.parse(readFileSync(join(here, "projects-seed.json"), "utf8"));
  let inserted = 0;
  for (const p of seeds) {
    const res = await pool.query(
      `INSERT INTO projects
        (slug, tag, title, metric, image, client, year, duration, team,
         summary, challenge, solution, results, stack, services, testimonial, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14::jsonb,$15::jsonb,$16::jsonb,$17)
       ON CONFLICT (slug) DO NOTHING`,
      [
        p.slug,
        p.tag,
        p.title,
        p.metric,
        p.image,
        p.client,
        p.year,
        p.duration,
        p.team,
        p.summary,
        p.challenge,
        p.solution,
        JSON.stringify(p.results),
        JSON.stringify(p.stack),
        JSON.stringify(p.services),
        p.testimonial ? JSON.stringify(p.testimonial) : null,
        p.sortOrder ?? 0,
      ],
    );
    inserted += res.rowCount ?? 0;
  }
  const { rows } = await pool.query("SELECT COUNT(*)::int AS n FROM projects");
  console.log(`Projects seeded: +${inserted} new (total ${rows[0].n}).`);

  // Seed the full landing-page content (only when the row doesn't exist yet,
  // so edits made in /admin are never overwritten). Imported straight from
  // src/lib/content.ts so the seed can never drift from the app defaults.
  const contentModule = await import("../src/lib/content.ts");
  const res2 = await pool.query(
    `INSERT INTO site_content (id, content, updated_at)
     VALUES ('default', $1::jsonb, now())
     ON CONFLICT (id) DO NOTHING`,
    [JSON.stringify(contentModule.defaultContent)],
  );
  console.log(
    (res2.rowCount ?? 0) > 0
      ? "Landing content seeded into site_content."
      : "Landing content already in site_content (kept as-is).",
  );
} finally {
  await pool.end();
}
