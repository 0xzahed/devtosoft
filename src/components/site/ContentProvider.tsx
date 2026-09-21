import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { getContentFn } from "@/lib/admin-server";
import {
  defaultContent,
  loadContent,
  resetContent,
  sanitizeContent,
  saveContent,
  type SiteContent,
} from "@/lib/content";

type ContentContextValue = {
  content: SiteContent;
  setContent: (next: SiteContent) => void;
  update: (mutate: (draft: SiteContent) => SiteContent) => void;
  reset: () => void;
  source: "local" | "db";
};

const ContentContext = createContext<ContentContextValue | null>(null);

export function ContentProvider({ children }: { children: ReactNode }) {
  // Start from defaults so SSR and first client render match exactly
  // (no hydration mismatch), then layer local + DB content in effects.
  const [content, setContentState] = useState<SiteContent>(() => defaultContent);
  const [source, setSource] = useState<"local" | "db">("local");

  // Load shared content from PostgreSQL once on mount.
  // Falls back to localStorage defaults when the DB is unreachable.
  useEffect(() => {
    setContentState(loadContent());
    let cancelled = false;
    getContentFn()
      .then((res) => {
        if (cancelled) return;
        if (!res.content) return;
        // Sanitize: DB rows saved by older versions (or hand-edited) may
        // have wrong shapes — bad sections fall back to defaults, never crash.
        const clean = sanitizeContent(res.content);
        setContentState(clean);
        saveContent(clean);
        setSource("db");
      })
      .catch(() => {
        // Offline / DB down: keep local content.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const setContent = (next: SiteContent) => {
    setContentState(next);
    saveContent(next);
  };

  const update = (mutate: (draft: SiteContent) => SiteContent) => {
    setContentState((prev) => {
      const next = mutate(structuredClone(prev));
      saveContent(next);
      return next;
    });
  };

  const reset = () => {
    resetContent();
    setContentState(loadContent());
  };

  return (
    <ContentContext.Provider value={{ content, setContent, update, reset, source }}>
      {children}
    </ContentContext.Provider>
  );
}

export function useContent(): ContentContextValue {
  const ctx = useContext(ContentContext);
  if (!ctx) throw new Error("useContent must be used within ContentProvider");
  return ctx;
}
