import { listProjectsFn } from "@/lib/admin-server";
import { getProject, projects as staticProjects, type Project } from "@/lib/projects";

/** Runtime shape check for project rows coming from the database. */
export function isProject(value: unknown): value is Project {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v["slug"] === "string" &&
    typeof v["title"] === "string" &&
    Array.isArray(v["results"]) &&
    Array.isArray(v["stack"]) &&
    Array.isArray(v["services"])
  );
}

/**
 * Load projects from PostgreSQL, falling back to the built-in static list
 * when the DB is unreachable or empty. Never throws.
 */
export async function loadProjects(): Promise<Project[]> {
  try {
    const res = await listProjectsFn();
    if (Array.isArray(res.projects) && res.projects.length > 0) {
      const valid = res.projects.filter(isProject);
      if (valid.length > 0) return valid;
    }
  } catch {
    // Offline / DB down: use static fallback below.
  }
  return staticProjects;
}

export function findProject(list: Project[], slug: string): Project | undefined {
  return list.find((p) => p.slug === slug) ?? getProject(slug);
}
