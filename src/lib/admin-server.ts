import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SiteContent } from "@/lib/content";
import type { Project } from "@/lib/projects";

const credentialsSchema = z.object({
  email: z.string(),
  password: z.string(),
});

const saveContentSchema = z.object({
  email: z.string(),
  password: z.string(),
  content: z.custom<SiteContent>((v) => typeof v === "object" && v !== null),
});

const contactSchema = z.object({
  name: z.string(),
  email: z.string(),
  need: z.string(),
  budget: z.string(),
  message: z.string(),
});

const uploadSchema = z.object({
  email: z.string(),
  password: z.string(),
  filename: z.string(),
  mime: z.string(),
  dataBase64: z.string(),
});

export const uploadImageFn = createServerFn({ method: "POST" })
  .validator(uploadSchema)
  .handler(async ({ data }) => {
    const { email, password, mime, dataBase64 } = data;
    if (!(await verifyAdmin(email, password))) {
      return { ok: false as const, error: "Unauthorized. Please log in again." };
    }
    const { MAX_BASE64_LENGTH, isPlausibleSvg, storeUpload, validateUpload } =
      await import("@/lib/uploads.server");
    // Reject oversized payloads before allocating the decoded buffer.
    if (dataBase64.length > MAX_BASE64_LENGTH) {
      return { ok: false as const, error: "Image must be under 4MB." };
    }
    let buf: Buffer;
    try {
      buf = Buffer.from(dataBase64, "base64");
    } catch {
      return { ok: false as const, error: "Could not read the file." };
    }
    const checked = validateUpload(mime, buf.length);
    if ("error" in checked) {
      return { ok: false as const, error: checked.error };
    }
    if (checked.ext === "svg" && !isPlausibleSvg(buf.toString("utf8"))) {
      return { ok: false as const, error: "That file is not a valid SVG image." };
    }
    try {
      const { url } = await storeUpload(buf, checked.ext);
      return { ok: true as const, url };
    } catch (err) {
      console.error("[upload] save failed", err);
      return { ok: false as const, error: "Could not save the image on the server." };
    }
  });

function cleanEmail(email: unknown): string {
  return typeof email === "string" ? email.trim().toLowerCase() : "";
}

async function verifyAdmin(email: string, password: string): Promise<boolean> {
  const clean = cleanEmail(email);
  if (!clean || typeof password !== "string" || password === "") return false;
  try {
    const [{ getPool }, { compare }] = await Promise.all([
      import("@/lib/db.server"),
      import("bcryptjs"),
    ]);
    const res = await getPool().query("SELECT password_hash FROM admin_users WHERE email = $1", [
      clean,
    ]);
    const row = res.rows[0] as { password_hash: string } | undefined;
    if (!row) return false;
    return await compare(password, row.password_hash);
  } catch (err) {
    console.error("[auth] verify failed", err);
    return false;
  }
}

export const loginAdminFn = createServerFn({ method: "POST" })
  .validator(credentialsSchema)
  .handler(async ({ data }) => {
    const { email, password } = data;
    if (!cleanEmail(email) || password === "") {
      return { ok: false as const, error: "Email and password are required." };
    }
    const valid = await verifyAdmin(email as string, password);
    if (!valid) return { ok: false as const, error: "Invalid email or password." };
    return { ok: true as const, email: cleanEmail(email) };
  });

export const getContentFn = createServerFn({ method: "POST" }).handler(async () => {
  try {
    const { getPool } = await import("@/lib/db.server");
    const res = await getPool().query("SELECT content FROM site_content WHERE id = 'default'");
    const row = res.rows[0] as { content: SiteContent } | undefined;
    return { content: (row?.content ?? null) as SiteContent | null };
  } catch (err) {
    console.error("[content] load failed", err);
    return { content: null as SiteContent | null };
  }
});

export const saveContentFn = createServerFn({ method: "POST" })
  .validator(saveContentSchema)
  .handler(async ({ data }) => {
    const { email, password, content } = data;
    if (!(await verifyAdmin(email ?? "", password ?? ""))) {
      return { ok: false as const, error: "Unauthorized. Please log in again." };
    }
    if (!content || typeof content !== "object") {
      return { ok: false as const, error: "Invalid content payload." };
    }
    try {
      const { getPool } = await import("@/lib/db.server");
      await getPool().query(
        `INSERT INTO site_content (id, content, updated_at)
       VALUES ('default', $1::jsonb, now())
       ON CONFLICT (id) DO UPDATE SET content = EXCLUDED.content, updated_at = now()`,
        [JSON.stringify(content)],
      );
      return { ok: true as const };
    } catch (err) {
      console.error("[content] save failed", err);
      return { ok: false as const, error: "Could not save to database." };
    }
  });

export const resetContentFn = createServerFn({ method: "POST" })
  .validator(credentialsSchema)
  .handler(async ({ data }) => {
    const { email, password } = data;
    if (!(await verifyAdmin(email ?? "", password ?? ""))) {
      return { ok: false as const, error: "Unauthorized. Please log in again." };
    }
    try {
      const { getPool } = await import("@/lib/db.server");
      await getPool().query("DELETE FROM site_content WHERE id = 'default'");
      return { ok: true as const };
    } catch (err) {
      console.error("[content] reset failed", err);
      return { ok: false as const, error: "Could not reset content." };
    }
  });

export type ContactInput = {
  name: string;
  email: string;
  need: string;
  budget: string;
  message: string;
};

export type ContactMessage = ContactInput & { id: number; created_at: string };

export const submitContactFn = createServerFn({ method: "POST" })
  .validator(contactSchema)
  .handler(async ({ data }) => {
    const input = data;
    const name = typeof input.name === "string" ? input.name.trim().slice(0, 200) : "";
    const email = cleanEmail(input.email).slice(0, 320);
    const need = typeof input.need === "string" ? input.need.slice(0, 200) : "";
    const budget = typeof input.budget === "string" ? input.budget.slice(0, 100) : "";
    const message = typeof input.message === "string" ? input.message.slice(0, 5000) : "";
    if (!name || !email || !email.includes("@")) {
      return { ok: false as const, error: "Name and a valid email are required." };
    }
    try {
      const { getPool } = await import("@/lib/db.server");
      await getPool().query(
        "INSERT INTO contact_messages (name, email, need, budget, message) VALUES ($1, $2, $3, $4, $5)",
        [name, email, need, budget, message],
      );
      return { ok: true as const };
    } catch (err) {
      console.error("[contact] save failed", err);
      return { ok: false as const, error: "Could not save enquiry." };
    }
  });

export const listContactsFn = createServerFn({ method: "POST" })
  .validator(credentialsSchema)
  .handler(async ({ data }) => {
    const { email, password } = data;
    if (!(await verifyAdmin(email ?? "", password ?? ""))) {
      return { ok: false as const, error: "Unauthorized. Please log in again." };
    }
    try {
      const { getPool } = await import("@/lib/db.server");
      const res = await getPool().query(
        `SELECT id, name, email, need, budget, message, created_at::text AS created_at
       FROM contact_messages ORDER BY id DESC LIMIT 200`,
      );
      return { ok: true as const, messages: res.rows as ContactMessage[] };
    } catch (err) {
      console.error("[contact] list failed", err);
      return { ok: false as const, error: "Could not load messages." };
    }
  });

// ── Projects ─────────────────────────────────────────────────────────────

const testimonialSchema = z.object({
  quote: z.string(),
  name: z.string(),
  role: z.string(),
});

const projectSchema = z.object({
  slug: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase letters, numbers and dashes."),
  tag: z.string(),
  title: z.string().min(1, "Title is required."),
  metric: z.string(),
  image: z.string(),
  client: z.string(),
  year: z.string(),
  duration: z.string(),
  team: z.string(),
  summary: z.string(),
  challenge: z.string(),
  solution: z.string(),
  results: z.array(z.string()),
  stack: z.array(z.string()),
  services: z.array(z.string()),
  testimonial: testimonialSchema.nullable(),
  sortOrder: z.number().int(),
});

type ProjectRow = {
  id: number;
  slug: string;
  tag: string;
  title: string;
  metric: string;
  image: string;
  client: string;
  year: string;
  duration: string;
  team: string;
  summary: string;
  challenge: string;
  solution: string;
  results: unknown;
  stack: unknown;
  services: unknown;
  testimonial: unknown;
  sort_order: number;
};

function toStrArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((x): x is string => typeof x === "string");
}

function toTestimonial(value: unknown): Project["testimonial"] {
  if (typeof value !== "object" || value === null) return undefined;
  const v = value as Record<string, unknown>;
  if (typeof v["quote"] !== "string" || typeof v["name"] !== "string") return undefined;
  return {
    quote: v["quote"],
    name: v["name"],
    role: typeof v["role"] === "string" ? v["role"] : "",
  };
}

function rowToProject(row: ProjectRow): Project {
  const project: Project = {
    id: row.id,
    slug: row.slug,
    tag: row.tag,
    title: row.title,
    metric: row.metric,
    image: row.image,
    client: row.client,
    year: row.year,
    duration: row.duration,
    team: row.team,
    summary: row.summary,
    challenge: row.challenge,
    solution: row.solution,
    results: toStrArray(row.results),
    stack: toStrArray(row.stack),
    services: toStrArray(row.services),
    sortOrder: row.sort_order,
  };
  const testimonial = toTestimonial(row.testimonial);
  if (testimonial) project.testimonial = testimonial;
  return project;
}

const PROJECT_COLUMNS = `id, slug, tag, title, metric, image, client, year, duration, team,
  summary, challenge, solution, results, stack, services, testimonial, sort_order`;

export const listProjectsFn = createServerFn({ method: "POST" }).handler(async () => {
  try {
    const { getPool } = await import("@/lib/db.server");
    const res = await getPool().query(
      `SELECT ${PROJECT_COLUMNS} FROM projects ORDER BY sort_order ASC, id ASC`,
    );
    return { projects: (res.rows as ProjectRow[]).map(rowToProject) };
  } catch (err) {
    console.error("[projects] list failed", err);
    return { projects: [] as Project[] };
  }
});

export const getProjectFn = createServerFn({ method: "POST" })
  .validator(z.object({ slug: z.string() }))
  .handler(async ({ data }) => {
    try {
      const { getPool } = await import("@/lib/db.server");
      const res = await getPool().query(`SELECT ${PROJECT_COLUMNS} FROM projects WHERE slug = $1`, [
        data.slug,
      ]);
      const row = res.rows[0] as ProjectRow | undefined;
      return { project: (row ? rowToProject(row) : null) as Project | null };
    } catch (err) {
      console.error("[projects] get failed", err);
      return { project: null as Project | null };
    }
  });

export const createProjectFn = createServerFn({ method: "POST" })
  .validator(credentialsSchema.extend({ project: projectSchema }))
  .handler(async ({ data }) => {
    const { email, password, project } = data;
    if (!(await verifyAdmin(email, password))) {
      return { ok: false as const, error: "Unauthorized. Please log in again." };
    }
    try {
      const { getPool } = await import("@/lib/db.server");
      const res = await getPool().query(
        `INSERT INTO projects
          (slug, tag, title, metric, image, client, year, duration, team,
           summary, challenge, solution, results, stack, services, testimonial, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14::jsonb,$15::jsonb,$16::jsonb,$17)
         RETURNING ${PROJECT_COLUMNS}`,
        [
          project.slug,
          project.tag,
          project.title,
          project.metric,
          project.image,
          project.client,
          project.year,
          project.duration,
          project.team,
          project.summary,
          project.challenge,
          project.solution,
          JSON.stringify(project.results),
          JSON.stringify(project.stack),
          JSON.stringify(project.services),
          project.testimonial ? JSON.stringify(project.testimonial) : null,
          project.sortOrder,
        ],
      );
      const row = res.rows[0] as ProjectRow;
      return { ok: true as const, project: rowToProject(row) };
    } catch (err) {
      console.error("[projects] create failed", err);
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("duplicate key") || msg.includes("unique")) {
        return { ok: false as const, error: "A project with this slug already exists." };
      }
      return { ok: false as const, error: "Could not create the project." };
    }
  });

export const updateProjectFn = createServerFn({ method: "POST" })
  .validator(credentialsSchema.extend({ id: z.number().int(), project: projectSchema }))
  .handler(async ({ data }) => {
    const { email, password, id, project } = data;
    if (!(await verifyAdmin(email, password))) {
      return { ok: false as const, error: "Unauthorized. Please log in again." };
    }
    try {
      const { getPool } = await import("@/lib/db.server");
      const res = await getPool().query(
        `UPDATE projects SET
          slug=$2, tag=$3, title=$4, metric=$5, image=$6, client=$7, year=$8,
          duration=$9, team=$10, summary=$11, challenge=$12, solution=$13,
          results=$14::jsonb, stack=$15::jsonb, services=$16::jsonb,
          testimonial=$17::jsonb, sort_order=$18, updated_at=now()
         WHERE id=$1 RETURNING ${PROJECT_COLUMNS}`,
        [
          id,
          project.slug,
          project.tag,
          project.title,
          project.metric,
          project.image,
          project.client,
          project.year,
          project.duration,
          project.team,
          project.summary,
          project.challenge,
          project.solution,
          JSON.stringify(project.results),
          JSON.stringify(project.stack),
          JSON.stringify(project.services),
          project.testimonial ? JSON.stringify(project.testimonial) : null,
          project.sortOrder,
        ],
      );
      const row = res.rows[0] as ProjectRow | undefined;
      if (!row) return { ok: false as const, error: "Project not found." };
      return { ok: true as const, project: rowToProject(row) };
    } catch (err) {
      console.error("[projects] update failed", err);
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("duplicate key") || msg.includes("unique")) {
        return { ok: false as const, error: "A project with this slug already exists." };
      }
      return { ok: false as const, error: "Could not update the project." };
    }
  });

export const deleteProjectFn = createServerFn({ method: "POST" })
  .validator(credentialsSchema.extend({ id: z.number().int() }))
  .handler(async ({ data }) => {
    const { email, password, id } = data;
    if (!(await verifyAdmin(email, password))) {
      return { ok: false as const, error: "Unauthorized. Please log in again." };
    }
    try {
      const { getPool } = await import("@/lib/db.server");
      const res = await getPool().query("DELETE FROM projects WHERE id = $1", [id]);
      if ((res.rowCount ?? 0) === 0) {
        return { ok: false as const, error: "Project not found." };
      }
      return { ok: true as const };
    } catch (err) {
      console.error("[projects] delete failed", err);
      return { ok: false as const, error: "Could not delete the project." };
    }
  });

export const moveProjectFn = createServerFn({ method: "POST" })
  .validator(
    credentialsSchema.extend({
      id: z.number().int(),
      direction: z.union([z.literal(-1), z.literal(1)]),
    }),
  )
  .handler(async ({ data }) => {
    const { email, password, id, direction } = data;
    if (!(await verifyAdmin(email, password))) {
      return { ok: false as const, error: "Unauthorized. Please log in again." };
    }
    try {
      const { getPool } = await import("@/lib/db.server");
      const pool = getPool();
      const all = await pool.query(
        "SELECT id, sort_order FROM projects ORDER BY sort_order ASC, id ASC",
      );
      const rows = all.rows as { id: number; sort_order: number }[];
      const index = rows.findIndex((r) => r.id === id);
      if (index < 0) return { ok: false as const, error: "Project not found." };
      const other = rows[index + direction];
      if (!other) return { ok: false as const, error: "Already at the end." };
      const current = rows[index]!;
      await pool.query("UPDATE projects SET sort_order = $1 WHERE id = $2", [
        other.sort_order,
        current.id,
      ]);
      await pool.query("UPDATE projects SET sort_order = $1 WHERE id = $2", [
        current.sort_order,
        other.id,
      ]);
      return { ok: true as const };
    } catch (err) {
      console.error("[projects] move failed", err);
      return { ok: false as const, error: "Could not reorder." };
    }
  });
