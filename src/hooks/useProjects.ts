import { useEffect, useState } from "react";
import { loadProjects } from "@/lib/projects-data";
import { projects as staticProjects, type Project } from "@/lib/projects";

/**
 * Projects from PostgreSQL with the static list as instant fallback.
 * Swap to DB rows as soon as they arrive so the page never blocks on the DB.
 */
export function useProjects(): Project[] {
  const [list, setList] = useState<Project[]>(() => staticProjects);

  useEffect(() => {
    let cancelled = false;
    loadProjects()
      .then((rows) => {
        if (!cancelled) setList(rows);
      })
      .catch(() => {
        // Keep static fallback.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return list;
}
