import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { ContentProvider, useContent } from "@/components/site/ContentProvider";
import {
  createProjectFn,
  deleteProjectFn,
  listContactsFn,
  listProjectsFn,
  loginAdminFn,
  moveProjectFn,
  resetContentFn,
  saveContentFn,
  updateProjectFn,
  uploadImageFn,
  type ContactMessage,
} from "@/lib/admin-server";
import {
  clearAdminSession,
  getAdminSession,
  setAdminSession,
  type AdminSession,
} from "@/lib/admin-session";
import type { SiteContent, TechRing } from "@/lib/content";
import type { Project } from "@/lib/projects";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [{ title: "Admin | DevToSoft" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: AdminPage,
});

type Path = (string | number)[];

function getAt<T>(obj: unknown, path: Path): T {
  return path.reduce<unknown>((acc, key) => (acc as Record<string, unknown>)?.[key], obj) as T;
}

function setAt(obj: SiteContent, path: Path, value: unknown): SiteContent {
  const clone = structuredClone(obj);
  let cur = clone as Record<string, unknown>;
  for (let i = 0; i < path.length - 1; i++) {
    cur = cur[path[i]!] as Record<string, unknown>;
  }
  cur[path[path.length - 1]!] = value;
  return clone;
}

function pushTo(obj: SiteContent, path: Path, value: unknown): SiteContent {
  const arr = getAt<unknown[]>(obj, path) ?? [];
  return setAt(obj, path, [...arr, value]);
}

function removeAt(obj: SiteContent, path: Path, index: number): SiteContent {
  const arr = getAt<unknown[]>(obj, path) ?? [];
  return setAt(
    obj,
    path,
    arr.filter((_, i) => i !== index),
  );
}

const inputCls =
  "w-full border border-border bg-card px-3 py-2 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary";

function Label({ children }: { children: ReactNode }) {
  return <label className="eyebrow block text-[10px] text-muted-foreground">{children}</label>;
}

function Text({ path, row, col }: { path: Path; row?: "full"; col?: boolean }) {
  const { content, update } = useContent();
  const value = getAt<string>(content, path);
  return (
    <div className={col ? "min-w-0" : row === "full" ? "sm:col-span-full" : ""}>
      <Label>{String(path[path.length - 1])}</Label>
      <input
        className={`${inputCls} mt-1`}
        value={value ?? ""}
        onChange={(e) => update((d) => setAt(d, path, e.target.value))}
      />
    </div>
  );
}

function TextArea({ path }: { path: Path }) {
  const { content, update } = useContent();
  const value = getAt<string>(content, path);
  return (
    <div className="sm:col-span-full">
      <Label>{String(path[path.length - 1])}</Label>
      <textarea
        className={`${inputCls} mt-1 min-h-20`}
        value={value ?? ""}
        onChange={(e) => update((d) => setAt(d, path, e.target.value))}
      />
    </div>
  );
}

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

function UploadButton({
  session,
  onUploaded,
  label,
}: {
  session: AdminSession;
  onUploaded: (url: string) => void;
  label?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onFile = async (file: File | undefined) => {
    if (!file || busy) return;
    setError(null);
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file (PNG, JPG, WEBP, GIF or SVG).");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError("Image must be under 4MB.");
      return;
    }
    setBusy(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result !== "string") reject(new Error("read"));
          else resolve(reader.result);
        };
        reader.onerror = () => reject(new Error("read"));
        reader.readAsDataURL(file);
      });
      const comma = dataUrl.indexOf(",");
      const dataBase64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
      const res = await uploadImageFn({
        data: {
          email: session.email,
          password: session.password,
          filename: file.name,
          mime: file.type,
          dataBase64,
        },
      });
      if (res.ok) {
        onUploaded(res.url);
      } else {
        setError(res.error);
      }
    } catch {
      setError("Upload failed. Is the server running?");
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="inline-block">
      <label className="eyebrow inline-block cursor-pointer border border-primary px-3 py-1.5 text-[10px] text-primary transition-colors hover:bg-primary hover:text-primary-foreground">
        {busy ? "Uploading…" : (label ?? "+ Upload image")}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
          className="hidden"
          disabled={busy}
          onChange={(e) => {
            void onFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </label>
      {error && <span className="ml-2 text-xs text-destructive">{error}</span>}
    </span>
  );
}

function ImagePicker({
  session,
  value,
  onChange,
}: {
  session: AdminSession;
  value: string;
  onChange: (url: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="flex h-16 w-32 items-center justify-center overflow-hidden border border-border bg-card">
        {value ? (
          <img src={value} alt="preview" className="max-h-full max-w-full object-contain" />
        ) : (
          <span className="font-mono text-xs text-muted-foreground">no image</span>
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <input
          className={inputCls}
          value={value}
          placeholder="/logo.png or /uploads/….png"
          onChange={(e) => onChange(e.target.value)}
        />
        <UploadButton session={session} onUploaded={onChange} />
      </div>
    </div>
  );
}

function ImageField({ path, session }: { path: Path; session: AdminSession }) {
  const { content, update } = useContent();
  const value = getAt<string>(content, path) ?? "";

  return (
    <div className="sm:col-span-full">
      <Label>{String(path[path.length - 1])}</Label>
      <div className="mt-1">
        <ImagePicker
          session={session}
          value={value}
          onChange={(url) => update((d) => setAt(d, path, url))}
        />
      </div>
      <p className="mt-1 font-mono text-[11px] text-muted-foreground">
        PNG/JPG/WEBP/GIF/SVG, max 4MB. Saved under /uploads/. Press “Save now” to publish.
      </p>
    </div>
  );
}

function ListEditor({ path, separator = "|" }: { path: Path; separator?: string }) {
  const { content, update } = useContent();
  const items = getAt<string[]>(content, path) ?? [];
  return (
    <div className="sm:col-span-full">
      <Label>
        {String(path[path.length - 1])} (separate with “{separator}”)
      </Label>
      <input
        className={`${inputCls} mt-1`}
        defaultValue={items.join(` ${separator} `)}
        onChange={(e) =>
          update((d) =>
            setAt(
              d,
              path,
              e.target.value
                .split(separator)
                .map((x) => x.trim())
                .filter(Boolean),
            ),
          )
        }
      />
    </div>
  );
}

function SimpleItems({ path }: { path: Path }) {
  const { content, update } = useContent();
  const items = getAt<string[]>(content, path) ?? [];
  return (
    <div className="sm:col-span-full">
      <Label>{String(path[path.length - 1])}</Label>
      <div className="mt-1 space-y-2">
        {items.map((item, i) => (
          <div key={i} className="flex gap-2">
            <input
              className={inputCls}
              value={item}
              onChange={(e) =>
                update((d) => {
                  const arr = getAt<string[]>(d, path);
                  return setAt(
                    d,
                    path,
                    arr.map((x, j) => (j === i ? e.target.value : x)),
                  );
                })
              }
            />
            <button
              type="button"
              onClick={() => update((d) => removeAt(d, path, i))}
              className="shrink-0 border border-border px-3 text-muted-foreground transition-colors hover:border-destructive hover:text-destructive"
            >
              ×
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => update((d) => pushTo(d, path, ""))}
          className="eyebrow border border-primary px-3 py-1.5 text-[10px] text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
        >
          + Add
        </button>
      </div>
    </div>
  );
}

function SectionCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid gap-4 rounded border border-border bg-background p-5 sm:grid-cols-2">
      <h3 className="eyebrow text-sm text-primary sm:col-span-full">{title}</h3>
      {children}
    </div>
  );
}

const tabs = [
  { id: "global", label: "Global" },
  { id: "navbar", label: "Navbar" },
  { id: "hero", label: "Hero" },
  { id: "services", label: "Services" },
  { id: "stats", label: "Stats" },
  { id: "trust", label: "Trust Bar" },
  { id: "problems", label: "Problems" },
  { id: "ai", label: "AI" },
  { id: "steps", label: "Process" },
  { id: "why", label: "Why Us" },
  { id: "principles", label: "Principles" },
  { id: "security", label: "Security" },
  { id: "industries", label: "Industries" },
  { id: "pricing", label: "Pricing" },
  { id: "testimonials", label: "Testimonials" },
  { id: "faq", label: "FAQ" },
  { id: "contact", label: "Contact" },
  { id: "cta", label: "Final CTA" },
  { id: "tech", label: "Tech Stack" },
  { id: "projects", label: "Projects" },
  { id: "messages", label: "Messages" },
] as const;

type TabId = (typeof tabs)[number]["id"];

function AdminLogin({ onLoggedIn }: { onLoggedIn: (s: AdminSession) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await loginAdminFn({ data: { email, password } });
      if (res.ok) {
        const session = { email: res.email, password };
        setAdminSession(session);
        onLoggedIn(session);
      } else {
        setError(res.error);
      }
    } catch {
      setError("Login failed. Is the server / database reachable?");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <form
        onSubmit={submit}
        className="w-full max-w-sm space-y-4 rounded border border-border bg-card p-6"
      >
        <div>
          <p className="eyebrow text-sm text-primary">DevToSoft Admin</p>
          <p className="mt-1 text-sm text-muted-foreground">Sign in to edit site content.</p>
        </div>
        <div>
          <Label>Email</Label>
          <input
            type="email"
            required
            autoComplete="username"
            className={`${inputCls} mt-1`}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@devtosoft.com"
          />
        </div>
        <div>
          <Label>Password</Label>
          <input
            type="password"
            required
            autoComplete="current-password"
            className={`${inputCls} mt-1`}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="eyebrow w-full bg-primary px-4 py-2 text-xs text-primary-foreground transition-transform hover:-translate-y-0.5 disabled:opacity-50"
        >
          {busy ? "Signing in…" : "Sign in"}
        </button>
        <Link
          to="/"
          className="eyebrow block text-center text-xs text-muted-foreground hover:text-primary"
        >
          ← Back to site
        </Link>
      </form>
    </div>
  );
}

function MessagesPanel({ session }: { session: AdminSession }) {
  const [messages, setMessages] = useState<ContactMessage[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listContactsFn({ data: session })
      .then((res) => {
        if (cancelled) return;
        if (res.ok) setMessages(res.messages);
        else setError(res.error);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load messages.");
      });
    return () => {
      cancelled = true;
    };
  }, [session]);

  if (error) return <SectionCard title="Messages">{error}</SectionCard>;
  if (!messages) return <SectionCard title="Messages">Loading…</SectionCard>;
  if (messages.length === 0) return <SectionCard title="Messages">No enquiries yet.</SectionCard>;

  return (
    <div className="space-y-4">
      {messages.map((m) => (
        <div key={m.id} className="rounded border border-border bg-background p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-semibold text-foreground">{m.name}</p>
            <p className="font-mono text-xs text-muted-foreground">{m.created_at}</p>
          </div>
          <p className="mt-1 font-mono text-xs text-primary">{m.email}</p>
          <p className="mt-2 font-mono text-xs text-muted-foreground">
            {m.need} {m.budget ? `· ${m.budget}` : ""}
          </p>
          {m.message && <p className="mt-3 text-sm text-foreground">{m.message}</p>}
        </div>
      ))}
    </div>
  );
}

function StringListEditor({
  items,
  onChange,
  placeholder,
}: {
  items: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
}) {
  return (
    <div className="space-y-2">
      {items.map((item, i) => (
        <div key={i} className="flex gap-2">
          <input
            className={inputCls}
            value={item}
            placeholder={placeholder}
            onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))}
          />
          <button
            type="button"
            onClick={() => onChange(items.filter((_, j) => j !== i))}
            className="shrink-0 border border-border px-3 text-muted-foreground transition-colors hover:border-destructive hover:text-destructive"
          >
            ×
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...items, ""])}
        className="eyebrow border border-primary px-3 py-1.5 text-[10px] text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
      >
        + Add
      </button>
    </div>
  );
}

type ProjectForm = {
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
  results: string[];
  stack: string[];
  services: string[];
  hasTestimonial: boolean;
  quote: string;
  tname: string;
  trole: string;
};

function blankProjectForm(sortOrder: number): ProjectForm & { sortOrder: number } {
  return {
    slug: "",
    tag: "",
    title: "",
    metric: "",
    image: "",
    client: "",
    year: "",
    duration: "",
    team: "",
    summary: "",
    challenge: "",
    solution: "",
    results: [],
    stack: [],
    services: [],
    hasTestimonial: false,
    quote: "",
    tname: "",
    trole: "",
    sortOrder,
  };
}

function formFromProject(p: Project): ProjectForm & { sortOrder: number } {
  return {
    slug: p.slug,
    tag: p.tag,
    title: p.title,
    metric: p.metric,
    image: p.image,
    client: p.client,
    year: p.year,
    duration: p.duration,
    team: p.team,
    summary: p.summary,
    challenge: p.challenge,
    solution: p.solution,
    results: [...p.results],
    stack: [...p.stack],
    services: [...p.services],
    hasTestimonial: !!p.testimonial,
    quote: p.testimonial?.quote ?? "",
    tname: p.testimonial?.name ?? "",
    trole: p.testimonial?.role ?? "",
    sortOrder: p.sortOrder ?? 0,
  };
}

function ProjectsPanel({ session }: { session: AdminSession }) {
  const [list, setList] = useState<Project[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{
    id: number | undefined;
    form: ProjectForm & { sortOrder: number };
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    try {
      const res = await listProjectsFn();
      setList(res.projects);
    } catch {
      setError("Could not load projects. Is the server running?");
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const save = async () => {
    if (!editing) return;
    const f = editing.form;
    if (!f.title.trim()) {
      setError("Title is required.");
      return;
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(f.slug.trim())) {
      setError("Slug must be lowercase letters, numbers and dashes (e.g. my-project).");
      return;
    }
    setBusy(true);
    setError(null);
    const payload = {
      slug: f.slug.trim(),
      tag: f.tag,
      title: f.title,
      metric: f.metric,
      image: f.image,
      client: f.client,
      year: f.year,
      duration: f.duration,
      team: f.team,
      summary: f.summary,
      challenge: f.challenge,
      solution: f.solution,
      results: f.results.map((s) => s.trim()).filter(Boolean),
      stack: f.stack.map((s) => s.trim()).filter(Boolean),
      services: f.services.map((s) => s.trim()).filter(Boolean),
      testimonial: f.hasTestimonial ? { quote: f.quote, name: f.tname, role: f.trole } : null,
      sortOrder: f.sortOrder,
    };
    try {
      const res =
        editing.id === undefined
          ? await createProjectFn({ data: { ...session, project: payload } })
          : await updateProjectFn({ data: { ...session, id: editing.id, project: payload } });
      if (res.ok) {
        setEditing(null);
        await refresh();
      } else {
        setError(res.error);
      }
    } catch {
      setError("Save failed. Is the server running?");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number, title: string) => {
    if (!window.confirm(`Delete "${title}"? This cannot be undone.`)) return;
    setError(null);
    try {
      const res = await deleteProjectFn({ data: { ...session, id } });
      if (res.ok) await refresh();
      else setError(res.error);
    } catch {
      setError("Delete failed. Is the server running?");
    }
  };

  const move = async (id: number, direction: -1 | 1) => {
    setError(null);
    try {
      const res = await moveProjectFn({ data: { ...session, id, direction } });
      if (res.ok) await refresh();
      else setError(res.error);
    } catch {
      setError("Reorder failed.");
    }
  };

  if (!list) return <SectionCard title="Projects">Loading…</SectionCard>;

  if (editing) {
    const f = editing.form;
    const set = (patch: Partial<ProjectForm & { sortOrder: number }>) =>
      setEditing({ id: editing.id, form: { ...f, ...patch } });
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h3 className="eyebrow text-sm text-primary">
            {editing.id === undefined ? "New project" : `Edit: ${f.title || f.slug}`}
          </h3>
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setError(null);
            }}
            className="eyebrow border border-border px-3 py-1.5 text-[10px] text-muted-foreground hover:border-primary hover:text-primary"
          >
            ← Back to list
          </button>
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <SectionCard title="Basics">
          <div>
            <Label>title *</Label>
            <input
              className={`${inputCls} mt-1`}
              value={f.title}
              onChange={(e) => set({ title: e.target.value })}
            />
          </div>
          <div>
            <Label>slug * (used in URL: /projects/…)</Label>
            <input
              className={`${inputCls} mt-1 font-mono`}
              value={f.slug}
              placeholder="my-project"
              onChange={(e) =>
                set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })
              }
            />
          </div>
          <div>
            <Label>tag</Label>
            <input
              className={`${inputCls} mt-1`}
              value={f.tag}
              placeholder="FINTECH"
              onChange={(e) => set({ tag: e.target.value })}
            />
          </div>
          <div>
            <Label>metric</Label>
            <input
              className={`${inputCls} mt-1`}
              value={f.metric}
              placeholder="-72% manual hours"
              onChange={(e) => set({ metric: e.target.value })}
            />
          </div>
          <div>
            <Label>client</Label>
            <input
              className={`${inputCls} mt-1`}
              value={f.client}
              onChange={(e) => set({ client: e.target.value })}
            />
          </div>
          <div>
            <Label>year</Label>
            <input
              className={`${inputCls} mt-1`}
              value={f.year}
              placeholder="2024"
              onChange={(e) => set({ year: e.target.value })}
            />
          </div>
          <div>
            <Label>duration</Label>
            <input
              className={`${inputCls} mt-1`}
              value={f.duration}
              placeholder="7 weeks"
              onChange={(e) => set({ duration: e.target.value })}
            />
          </div>
          <div>
            <Label>team</Label>
            <input
              className={`${inputCls} mt-1`}
              value={f.team}
              placeholder="2 engineers + 1 designer"
              onChange={(e) => set({ team: e.target.value })}
            />
          </div>
        </SectionCard>
        <SectionCard title="Cover image">
          <div className="sm:col-span-full">
            <ImagePicker
              session={session}
              value={f.image}
              onChange={(url) => set({ image: url })}
            />
          </div>
        </SectionCard>
        <SectionCard title="Story">
          <div className="sm:col-span-full">
            <Label>summary</Label>
            <textarea
              className={`${inputCls} mt-1 min-h-20`}
              value={f.summary}
              onChange={(e) => set({ summary: e.target.value })}
            />
          </div>
          <div className="sm:col-span-full">
            <Label>challenge</Label>
            <textarea
              className={`${inputCls} mt-1 min-h-20`}
              value={f.challenge}
              onChange={(e) => set({ challenge: e.target.value })}
            />
          </div>
          <div className="sm:col-span-full">
            <Label>solution</Label>
            <textarea
              className={`${inputCls} mt-1 min-h-20`}
              value={f.solution}
              onChange={(e) => set({ solution: e.target.value })}
            />
          </div>
        </SectionCard>
        <SectionCard title="Results">
          <div className="sm:col-span-full">
            <StringListEditor
              items={f.results}
              onChange={(results) => set({ results })}
              placeholder="Result…"
            />
          </div>
        </SectionCard>
        <SectionCard title="Tech stack">
          <div className="sm:col-span-full">
            <StringListEditor
              items={f.stack}
              onChange={(stack) => set({ stack })}
              placeholder="React…"
            />
          </div>
        </SectionCard>
        <SectionCard title="Services">
          <div className="sm:col-span-full">
            <StringListEditor
              items={f.services}
              onChange={(services) => set({ services })}
              placeholder="Web Platform…"
            />
          </div>
        </SectionCard>
        <SectionCard title="Testimonial (optional)">
          <div className="flex items-center gap-3 sm:col-span-full">
            <input
              type="checkbox"
              checked={f.hasTestimonial}
              onChange={(e) => set({ hasTestimonial: e.target.checked })}
              className="h-4 w-4 accent-primary"
            />
            <span className="text-sm text-muted-foreground">Show testimonial on this project</span>
          </div>
          {f.hasTestimonial && (
            <>
              <div className="sm:col-span-full">
                <Label>quote</Label>
                <textarea
                  className={`${inputCls} mt-1 min-h-20`}
                  value={f.quote}
                  onChange={(e) => set({ quote: e.target.value })}
                />
              </div>
              <div>
                <Label>name</Label>
                <input
                  className={`${inputCls} mt-1`}
                  value={f.tname}
                  onChange={(e) => set({ tname: e.target.value })}
                />
              </div>
              <div>
                <Label>role</Label>
                <input
                  className={`${inputCls} mt-1`}
                  value={f.trole}
                  onChange={(e) => set({ trole: e.target.value })}
                />
              </div>
            </>
          )}
        </SectionCard>
        <button
          type="button"
          onClick={() => void save()}
          disabled={busy}
          className="eyebrow bg-primary px-6 py-2.5 text-xs text-primary-foreground transition-transform hover:-translate-y-0.5 disabled:opacity-50"
        >
          {busy ? "Saving…" : editing.id === undefined ? "Create project" : "Save changes"}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-destructive">{error}</p>}
      <button
        type="button"
        onClick={() =>
          setEditing({
            id: undefined,
            form: blankProjectForm(
              list.length > 0 ? Math.max(...list.map((p) => p.sortOrder ?? 0)) + 1 : 0,
            ),
          })
        }
        className="eyebrow border border-primary px-4 py-2 text-xs text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
      >
        + New project
      </button>
      {list.map((p) => (
        <div
          key={p.id ?? p.slug}
          className="flex flex-wrap items-center gap-3 rounded border border-border bg-background p-4"
        >
          {p.image && (
            <img
              src={p.image}
              alt=""
              className="h-10 w-16 shrink-0 border border-border object-cover"
            />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">{p.title}</p>
            <p className="font-mono text-xs text-muted-foreground">
              /projects/{p.slug} · {p.client} · {p.year}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              title="Move up"
              onClick={() => p.id !== undefined && void move(p.id, -1)}
              className="border border-border px-2.5 py-1 text-muted-foreground hover:border-primary hover:text-primary"
            >
              ↑
            </button>
            <button
              type="button"
              title="Move down"
              onClick={() => p.id !== undefined && void move(p.id, 1)}
              className="border border-border px-2.5 py-1 text-muted-foreground hover:border-primary hover:text-primary"
            >
              ↓
            </button>
            <button
              type="button"
              onClick={() => setEditing({ id: p.id, form: formFromProject(p) })}
              className="eyebrow border border-border px-3 py-1.5 text-[10px] text-muted-foreground hover:border-primary hover:text-primary"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => p.id !== undefined && void remove(p.id, p.title)}
              className="eyebrow border border-destructive px-3 py-1.5 text-[10px] text-destructive hover:bg-destructive hover:text-destructive-foreground"
            >
              Delete
            </button>
          </div>
        </div>
      ))}
      {list.length === 0 && (
        <SectionCard title="Projects">No projects yet. Create one above.</SectionCard>
      )}
    </div>
  );
}

function RingsEditor() {
  const { content, update } = useContent();
  const rings = content.techStack.rings;

  const setRings = (next: TechRing[]) => update((d) => setAt(d, ["techStack", "rings"], next));

  return (
    <div className="space-y-4">
      {rings.map((ring, ri) => (
        <SectionCard key={ring.id || ri} title={`Ring: ${ring.label || "(unnamed)"}`}>
          <div>
            <Label>label</Label>
            <input
              className={`${inputCls} mt-1`}
              value={ring.label}
              onChange={(e) =>
                setRings(rings.map((r, j) => (j === ri ? { ...r, label: e.target.value } : r)))
              }
            />
          </div>
          <div>
            <Label>radius (10–48)</Label>
            <input
              type="number"
              min={10}
              max={48}
              className={`${inputCls} mt-1`}
              value={ring.radius}
              onChange={(e) =>
                setRings(
                  rings.map((r, j) =>
                    j === ri ? { ...r, radius: Number(e.target.value) || 0 } : r,
                  ),
                )
              }
            />
          </div>
          <div>
            <Label>orbit seconds</Label>
            <input
              type="number"
              min={5}
              className={`${inputCls} mt-1`}
              value={ring.duration}
              onChange={(e) =>
                setRings(
                  rings.map((r, j) =>
                    j === ri ? { ...r, duration: Number(e.target.value) || 0 } : r,
                  ),
                )
              }
            />
          </div>
          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={ring.reverse}
              onChange={(e) =>
                setRings(rings.map((r, j) => (j === ri ? { ...r, reverse: e.target.checked } : r)))
              }
              className="h-4 w-4 accent-primary"
            />
            <span className="text-sm text-muted-foreground">Reverse direction</span>
          </div>
          <div className="sm:col-span-full">
            <Label>tools (name + logo URL)</Label>
            <div className="mt-1 space-y-2">
              {ring.tools.map((tool, ti) => (
                <div key={ti} className="flex gap-2">
                  <input
                    className={inputCls}
                    placeholder="React"
                    value={tool.name}
                    onChange={(e) =>
                      setRings(
                        rings.map((r, j) =>
                          j === ri
                            ? {
                                ...r,
                                tools: r.tools.map((t, k) =>
                                  k === ti ? { ...t, name: e.target.value } : t,
                                ),
                              }
                            : r,
                        ),
                      )
                    }
                  />
                  <input
                    className={inputCls}
                    placeholder="https://…/react.svg"
                    value={tool.logo}
                    onChange={(e) =>
                      setRings(
                        rings.map((r, j) =>
                          j === ri
                            ? {
                                ...r,
                                tools: r.tools.map((t, k) =>
                                  k === ti ? { ...t, logo: e.target.value } : t,
                                ),
                              }
                            : r,
                        ),
                      )
                    }
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setRings(
                        rings.map((r, j) =>
                          j === ri ? { ...r, tools: r.tools.filter((_, k) => k !== ti) } : r,
                        ),
                      )
                    }
                    className="shrink-0 border border-border px-3 text-muted-foreground transition-colors hover:border-destructive hover:text-destructive"
                  >
                    ×
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setRings(
                    rings.map((r, j) =>
                      j === ri ? { ...r, tools: [...r.tools, { name: "", logo: "" }] } : r,
                    ),
                  )
                }
                className="eyebrow border border-primary px-3 py-1.5 text-[10px] text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
              >
                + Add tool
              </button>
            </div>
          </div>
          <div className="sm:col-span-full">
            <button
              type="button"
              onClick={() => setRings(rings.filter((_, j) => j !== ri))}
              className="eyebrow border border-destructive px-3 py-1.5 text-[10px] text-destructive transition-colors hover:bg-destructive hover:text-destructive-foreground"
            >
              Delete ring
            </button>
          </div>
        </SectionCard>
      ))}
      <button
        type="button"
        onClick={() =>
          setRings([
            ...rings,
            {
              id: `ring-${Date.now()}`,
              label: "NEW RING",
              radius: 40,
              duration: 50,
              reverse: false,
              tools: [],
            },
          ])
        }
        className="eyebrow border border-primary px-4 py-2 text-xs text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
      >
        + Add ring
      </button>
    </div>
  );
}

function AdminEditor({ session, onLogout }: { session: AdminSession; onLogout: () => void }) {
  const { content, update, reset } = useContent();
  const [tab, setTab] = useState<TabId>("global");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const p = (...path: Path): Path => path;

  const handleSave = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const res = await saveContentFn({ data: { ...session, content } });
      if (res.ok) {
        setSavedAt(new Date().toLocaleTimeString());
      } else {
        setSaveError(res.error);
      }
    } catch {
      setSaveError("Save failed. Is the database reachable?");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaveError(null);
    try {
      const res = await resetContentFn({ data: session });
      if (res.ok) {
        reset();
        setSavedAt(null);
      } else {
        setSaveError(res.error);
      }
    } catch {
      setSaveError("Reset failed. Is the database reachable?");
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 border-b border-border bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <div>
            <p className="eyebrow text-sm text-primary">DevToSoft Admin</p>
            <p className="font-mono text-xs text-muted-foreground">
              {savedAt ? `Last saved ${savedAt}` : "Edits save to PostgreSQL on “Save now”"}
            </p>
            {saveError && <p className="mt-1 text-xs text-destructive">{saveError}</p>}
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="eyebrow border border-border px-4 py-2 text-xs text-muted-foreground transition-colors hover:border-primary hover:text-primary"
            >
              ← View site
            </Link>
            <button
              type="button"
              onClick={onLogout}
              className="eyebrow border border-border px-4 py-2 text-xs text-muted-foreground transition-colors hover:border-destructive hover:text-destructive"
            >
              Log out
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="eyebrow bg-primary px-4 py-2 text-xs text-primary-foreground transition-transform hover:-translate-y-0.5 disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save now"}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[210px_1fr]">
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <p className="eyebrow text-[10px] text-muted-foreground">Sections</p>
          <nav className="mt-3 flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`whitespace-nowrap border px-3 py-2 text-left text-xs transition-colors ${
                  tab === t.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border text-muted-foreground hover:border-primary hover:text-primary"
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>
          <button
            type="button"
            onClick={handleReset}
            className="eyebrow mt-4 w-full border border-destructive px-3 py-2 text-xs text-destructive transition-colors hover:bg-destructive hover:text-destructive-foreground"
          >
            Reset to defaults
          </button>
        </aside>

        <main className="min-w-0 space-y-6">
          {tab === "global" && (
            <>
              <SectionCard title="Global">
                <Text path={p("global", "siteName")} />
                <ImageField path={p("global", "logo")} session={session} />
                <TextArea path={p("global", "tagline")} />
                <Text path={p("global", "contactEmail")} />
                <Text path={p("global", "contactPhone")} />
                <Text path={p("global", "hours")} />
                <Text path={p("global", "address")} />
                <Text path={p("global", "copyright")} row="full" />
              </SectionCard>
            </>
          )}

          {tab === "navbar" && (
            <>
              <SectionCard title="Navbar CTA">
                <Text path={p("navbar", "ctaLabel")} />
              </SectionCard>
              <SectionCard title="Navbar Links">
                {content.navbar.links.map((link, i) => (
                  <div key={i} className="grid gap-2 sm:grid-cols-2 sm:col-span-full">
                    <input
                      className={inputCls}
                      placeholder="Label"
                      value={link.label}
                      onChange={(e) =>
                        update((d) => {
                          const arr = getAt<{ label: string; href: string }[]>(d, [
                            "navbar",
                            "links",
                          ]);
                          return setAt(d, ["navbar", "links", i, "label"], e.target.value);
                        })
                      }
                    />
                    <div className="flex gap-2">
                      <input
                        className={inputCls}
                        placeholder="#section"
                        value={link.href}
                        onChange={(e) =>
                          update((d) => {
                            const arr = getAt<{ label: string; href: string }[]>(d, [
                              "navbar",
                              "links",
                            ]);
                            return setAt(d, ["navbar", "links", i, "href"], e.target.value);
                          })
                        }
                      />
                      <button
                        type="button"
                        onClick={() => update((d) => removeAt(d, ["navbar", "links"], i))}
                        className="shrink-0 border border-border px-3 text-muted-foreground transition-colors hover:border-destructive hover:text-destructive"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    update((d) => pushTo(d, ["navbar", "links"], { label: "New", href: "#" }))
                  }
                  className="eyebrow border border-primary px-3 py-1.5 text-[10px] text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
                >
                  + Add link
                </button>
              </SectionCard>
            </>
          )}

          {tab === "hero" && (
            <>
              <SectionCard title="Hero">
                <Text path={p("hero", "eyebrow")} />
              </SectionCard>
              <SectionCard title="Headline Lines">
                {content.hero.headline.map((line, i) => (
                  <div key={i} className="flex gap-2 sm:col-span-full">
                    <input
                      className={inputCls}
                      value={line}
                      onChange={(e) =>
                        update((d) => {
                          const arr = getAt<string[]>(d, ["hero", "headline"]);
                          return setAt(
                            d,
                            ["hero", "headline"],
                            arr.map((x, j) => (j === i ? e.target.value : x)),
                          );
                        })
                      }
                    />
                    <button
                      type="button"
                      onClick={() => update((d) => removeAt(d, ["hero", "headline"], i))}
                      className="shrink-0 border border-border px-3 text-muted-foreground hover:border-destructive hover:text-destructive"
                    >
                      ×
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => update((d) => pushTo(d, ["hero", "headline"], "NEW LINE"))}
                  className="eyebrow border border-primary px-3 py-1.5 text-[10px] text-primary hover:bg-primary hover:text-primary-foreground"
                >
                  + Add line
                </button>
                <Text path={p("hero", "accentLine")} />
                <TextArea path={p("hero", "subtitle")} />
                <Text path={p("hero", "primaryCta")} />
                <Text path={p("hero", "secondaryCta")} />
              </SectionCard>
              <SectionCard title="Trust Points">
                <SimpleItems path={p("hero", "trustPoints")} />
              </SectionCard>
            </>
          )}

          {tab === "services" && (
            <>
              <SectionCard title="Services Header">
                <Text path={p("services", "title")} />
                <TextArea path={p("services", "subtitle")} />
              </SectionCard>
              {content.services.items.map((s, idx) => (
                <SectionCard key={idx} title={`Service ${idx + 1}`}>
                  <Text path={p("services", "items", idx, "n")} />
                  <Text path={p("services", "items", idx, "title")} />
                  <TextArea path={p("services", "items", idx, "body")} />
                  <ListEditor path={p("services", "items", idx, "tags")} />
                  <div className="sm:col-span-full">
                    <button
                      type="button"
                      onClick={() => update((d) => removeAt(d, ["services", "items"], idx))}
                      className="eyebrow border border-destructive px-3 py-1.5 text-[10px] text-destructive transition-colors hover:bg-destructive hover:text-destructive-foreground"
                    >
                      Delete service
                    </button>
                  </div>
                </SectionCard>
              ))}
              <button
                type="button"
                onClick={() =>
                  update((d) =>
                    pushTo(d, ["services", "items"], {
                      n: "0" + (content.services.items.length + 1),
                      title: "NEW SERVICE",
                      body: "",
                      tags: ["Tag"],
                    }),
                  )
                }
                className="eyebrow border border-primary px-4 py-2 text-xs text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
              >
                + Add service
              </button>
            </>
          )}

          {tab === "stats" && (
            <>
              {content.stats.map((s, idx) => (
                <SectionCard key={idx} title={`Stat ${idx + 1}`}>
                  <Text path={p("stats", idx, "v")} />
                  <Text path={p("stats", idx, "k")} />
                  <div className="sm:col-span-full">
                    <button
                      type="button"
                      onClick={() => update((d) => removeAt(d, ["stats"], idx))}
                      className="eyebrow border border-destructive px-3 py-1.5 text-[10px] text-destructive hover:bg-destructive hover:text-destructive-foreground"
                    >
                      Remove
                    </button>
                  </div>
                </SectionCard>
              ))}
              <button
                type="button"
                onClick={() => update((d) => pushTo(d, ["stats"], { v: "10+", k: "New stat" }))}
                className="eyebrow border border-primary px-4 py-2 text-xs text-primary hover:bg-primary hover:text-primary-foreground"
              >
                + Add stat
              </button>
            </>
          )}

          {tab === "trust" && (
            <>
              <SectionCard title="Trust Bar">
                <Text path={p("trustBar", "label")} row="full" />
              </SectionCard>
              {content.trustBar.clients.map((c, idx) => (
                <SectionCard key={idx} title={`Client ${idx + 1}`}>
                  <Text path={p("trustBar", "clients", idx, "name")} />
                  <Text path={p("trustBar", "clients", idx, "sector")} />
                  <div className="sm:col-span-full">
                    <button
                      type="button"
                      onClick={() => update((d) => removeAt(d, ["trustBar", "clients"], idx))}
                      className="eyebrow border border-destructive px-3 py-1.5 text-[10px] text-destructive hover:bg-destructive hover:text-destructive-foreground"
                    >
                      Remove
                    </button>
                  </div>
                </SectionCard>
              ))}
              <button
                type="button"
                onClick={() =>
                  update((d) =>
                    pushTo(d, ["trustBar", "clients"], { name: "Client", sector: "Sector" }),
                  )
                }
                className="eyebrow border border-primary px-4 py-2 text-xs text-primary hover:bg-primary hover:text-primary-foreground"
              >
                + Add client
              </button>
            </>
          )}

          {tab === "problems" && (
            <>
              <SectionCard title="Problems Header">
                <Text path={p("problems", "title")} />
                <Text path={p("problems", "accentLine")} />
                <TextArea path={p("problems", "subtitle")} />
              </SectionCard>
              {content.problems.items.map((item, idx) => (
                <SectionCard key={idx} title={`Problem ${idx + 1}`}>
                  <Text path={p("problems", "items", idx, "q")} />
                  <Text path={p("problems", "items", idx, "icon")} />
                  <TextArea path={p("problems", "items", idx, "s")} />
                  <div className="sm:col-span-full">
                    <button
                      type="button"
                      onClick={() => update((d) => removeAt(d, ["problems", "items"], idx))}
                      className="eyebrow border border-destructive px-3 py-1.5 text-[10px] text-destructive hover:bg-destructive hover:text-destructive-foreground"
                    >
                      Remove
                    </button>
                  </div>
                </SectionCard>
              ))}
              <button
                type="button"
                onClick={() =>
                  update((d) =>
                    pushTo(d, ["problems", "items"], {
                      q: "NEED HELP?",
                      s: "Description",
                      icon: "💡",
                    }),
                  )
                }
                className="eyebrow border border-primary px-4 py-2 text-xs text-primary hover:bg-primary hover:text-primary-foreground"
              >
                + Add problem
              </button>
            </>
          )}

          {tab === "ai" && (
            <>
              <SectionCard title="AI Header">
                <Text path={p("ai", "eyebrow")} />
                <Text path={p("ai", "title")} />
                <Text path={p("ai", "accentLine")} />
                <TextArea path={p("ai", "subtitle")} />
                <Text path={p("ai", "cta")} />
              </SectionCard>
              {content.ai.items.map((item, idx) => (
                <SectionCard key={idx} title={`AI Solution ${idx + 1}`}>
                  <Text path={p("ai", "items", idx, "t")} />
                  <TextArea path={p("ai", "items", idx, "d")} />
                  <div className="sm:col-span-full">
                    <button
                      type="button"
                      onClick={() => update((d) => removeAt(d, ["ai", "items"], idx))}
                      className="eyebrow border border-destructive px-3 py-1.5 text-[10px] text-destructive hover:bg-destructive hover:text-destructive-foreground"
                    >
                      Remove
                    </button>
                  </div>
                </SectionCard>
              ))}
              <button
                type="button"
                onClick={() =>
                  update((d) =>
                    pushTo(d, ["ai", "items"], { t: "NEW AI SERVICE", d: "Description" }),
                  )
                }
                className="eyebrow border border-primary px-4 py-2 text-xs text-primary hover:bg-primary hover:text-primary-foreground"
              >
                + Add AI solution
              </button>
            </>
          )}

          {tab === "steps" && (
            <>
              <SectionCard title="Process Header">
                <Text path={p("steps", "title")} />
                <TextArea path={p("steps", "subtitle")} />
              </SectionCard>
              {content.steps.items.map((s, idx) => (
                <SectionCard key={idx} title={`Step ${idx + 1}`}>
                  <Text path={p("steps", "items", idx, "k")} />
                  <TextArea path={p("steps", "items", idx, "v")} />
                  <div className="sm:col-span-full">
                    <button
                      type="button"
                      onClick={() => update((d) => removeAt(d, ["steps", "items"], idx))}
                      className="eyebrow border border-destructive px-3 py-1.5 text-[10px] text-destructive hover:bg-destructive hover:text-destructive-foreground"
                    >
                      Remove
                    </button>
                  </div>
                </SectionCard>
              ))}
              <button
                type="button"
                onClick={() =>
                  update((d) => pushTo(d, ["steps", "items"], { k: "NEW STEP", v: "Description" }))
                }
                className="eyebrow border border-primary px-4 py-2 text-xs text-primary hover:bg-primary hover:text-primary-foreground"
              >
                + Add step
              </button>
            </>
          )}

          {tab === "why" && (
            <>
              <SectionCard title="Why Header">
                <Text path={p("why", "eyebrow")} />
                <Text path={p("why", "title")} />
              </SectionCard>
              {content.why.items.map((w, idx) => (
                <SectionCard key={idx} title={`Why Point ${idx + 1}`}>
                  <Text path={p("why", "items", idx, "t")} />
                  <Text path={p("why", "items", idx, "icon")} />
                  <TextArea path={p("why", "items", idx, "b")} />
                  <div className="sm:col-span-full">
                    <button
                      type="button"
                      onClick={() => update((d) => removeAt(d, ["why", "items"], idx))}
                      className="eyebrow border border-destructive px-3 py-1.5 text-[10px] text-destructive hover:bg-destructive hover:text-destructive-foreground"
                    >
                      Remove
                    </button>
                  </div>
                </SectionCard>
              ))}
              <button
                type="button"
                onClick={() =>
                  update((d) =>
                    pushTo(d, ["why", "items"], { t: "NEW POINT", b: "Description", icon: "✓" }),
                  )
                }
                className="eyebrow border border-primary px-4 py-2 text-xs text-primary hover:bg-primary hover:text-primary-foreground"
              >
                + Add point
              </button>
            </>
          )}

          {tab === "principles" && (
            <>
              <SectionCard title="Principles Header">
                <Text path={p("principles", "eyebrow")} />
                <Text path={p("principles", "title")} />
                <Text path={p("principles", "accentLine")} />
                <TextArea path={p("principles", "subtitle")} />
              </SectionCard>
              {content.principles.items.map((item, idx) => (
                <SectionCard key={idx} title={`Principle ${idx + 1}`}>
                  <Text path={p("principles", "items", idx, "n")} />
                  <Text path={p("principles", "items", idx, "t")} />
                  <TextArea path={p("principles", "items", idx, "d")} />
                  <div className="sm:col-span-full">
                    <button
                      type="button"
                      onClick={() => update((d) => removeAt(d, ["principles", "items"], idx))}
                      className="eyebrow border border-destructive px-3 py-1.5 text-[10px] text-destructive hover:bg-destructive hover:text-destructive-foreground"
                    >
                      Remove
                    </button>
                  </div>
                </SectionCard>
              ))}
              <button
                type="button"
                onClick={() =>
                  update((d) =>
                    pushTo(d, ["principles", "items"], {
                      n: "06",
                      t: "NEW PRINCIPLE",
                      d: "Description",
                    }),
                  )
                }
                className="eyebrow border border-primary px-4 py-2 text-xs text-primary hover:bg-primary hover:text-primary-foreground"
              >
                + Add principle
              </button>
            </>
          )}

          {tab === "security" && (
            <>
              <SectionCard title="Security Header">
                <Text path={p("security", "eyebrow")} />
                <Text path={p("security", "title")} />
                <Text path={p("security", "accentLine")} />
                <TextArea path={p("security", "subtitle")} />
                <Text path={p("security", "cta")} />
              </SectionCard>
              <SectionCard title="Security Items">
                <SimpleItems path={p("security", "items")} />
              </SectionCard>
            </>
          )}

          {tab === "industries" && (
            <>
              <SectionCard title="Industries Header">
                <Text path={p("industries", "eyebrow")} />
                <Text path={p("industries", "name")} />
              </SectionCard>
              <SectionCard title="Industry Names">
                <SimpleItems path={p("industries", "items")} />
              </SectionCard>
            </>
          )}

          {tab === "pricing" && (
            <>
              <SectionCard title="Pricing Header">
                <Text path={p("pricing", "title")} />
                <TextArea path={p("pricing", "subtitle")} />
                <Text path={p("pricing", "cta")} />
              </SectionCard>
              {content.pricing.plans.map((plan, idx) => (
                <SectionCard key={idx} title={`Plan: ${plan.name}`}>
                  <Text path={p("pricing", "plans", idx, "name")} />
                  <Text path={p("pricing", "plans", idx, "price")} />
                  <Text path={p("pricing", "plans", idx, "unit")} />
                  <TextArea path={p("pricing", "plans", idx, "desc")} />
                  <div className="sm:col-span-full flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={plan.featured}
                      onChange={(e) =>
                        update((d) =>
                          setAt(d, ["pricing", "plans", idx, "featured"], e.target.checked),
                        )
                      }
                      className="h-4 w-4 accent-primary"
                    />
                    <span className="text-sm text-muted-foreground">Featured plan</span>
                  </div>
                  <ListEditor path={p("pricing", "plans", idx, "features")} separator=";" />
                  <div className="sm:col-span-full">
                    <button
                      type="button"
                      onClick={() => update((d) => removeAt(d, ["pricing", "plans"], idx))}
                      className="eyebrow border border-destructive px-3 py-1.5 text-[10px] text-destructive hover:bg-destructive hover:text-destructive-foreground"
                    >
                      Delete plan
                    </button>
                  </div>
                </SectionCard>
              ))}
              <button
                type="button"
                onClick={() =>
                  update((d) =>
                    pushTo(d, ["pricing", "plans"], {
                      name: "NEW PLAN",
                      price: "$0",
                      unit: "/ month",
                      desc: "",
                      features: ["Feature 1"],
                      featured: false,
                    }),
                  )
                }
                className="eyebrow border border-primary px-4 py-2 text-xs text-primary hover:bg-primary hover:text-primary-foreground"
              >
                + Add plan
              </button>
            </>
          )}

          {tab === "testimonials" && (
            <>
              <SectionCard title="Testimonials Header">
                <Text path={p("testimonials", "title")} />
              </SectionCard>
              {content.testimonials.items.map((t, idx) => (
                <SectionCard key={idx} title={`Testimonial ${idx + 1}`}>
                  <TextArea path={p("testimonials", "items", idx, "q")} />
                  <Text path={p("testimonials", "items", idx, "n")} />
                  <Text path={p("testimonials", "items", idx, "r")} />
                  <div className="sm:col-span-full">
                    <button
                      type="button"
                      onClick={() => update((d) => removeAt(d, ["testimonials", "items"], idx))}
                      className="eyebrow border border-destructive px-3 py-1.5 text-[10px] text-destructive hover:bg-destructive hover:text-destructive-foreground"
                    >
                      Remove
                    </button>
                  </div>
                </SectionCard>
              ))}
              <button
                type="button"
                onClick={() =>
                  update((d) =>
                    pushTo(d, ["testimonials", "items"], { q: "Quote", n: "Name", r: "Role" }),
                  )
                }
                className="eyebrow border border-primary px-4 py-2 text-xs text-primary hover:bg-primary hover:text-primary-foreground"
              >
                + Add testimonial
              </button>
            </>
          )}

          {tab === "faq" && (
            <>
              <SectionCard title="FAQ Header">
                <Text path={p("faq", "title")} />
              </SectionCard>
              {content.faq.items.map((f, idx) => (
                <SectionCard key={idx} title={`Question ${idx + 1}`}>
                  <TextArea path={p("faq", "items", idx, "q")} />
                  <TextArea path={p("faq", "items", idx, "a")} />
                  <div className="sm:col-span-full">
                    <button
                      type="button"
                      onClick={() => update((d) => removeAt(d, ["faq", "items"], idx))}
                      className="eyebrow border border-destructive px-3 py-1.5 text-[10px] text-destructive hover:bg-destructive hover:text-destructive-foreground"
                    >
                      Remove
                    </button>
                  </div>
                </SectionCard>
              ))}
              <button
                type="button"
                onClick={() =>
                  update((d) => pushTo(d, ["faq", "items"], { q: "Question?", a: "Answer." }))
                }
                className="eyebrow border border-primary px-4 py-2 text-xs text-primary hover:bg-primary hover:text-primary-foreground"
              >
                + Add question
              </button>
            </>
          )}

          {tab === "contact" && (
            <>
              <SectionCard title="Contact Header">
                <Text path={p("contact", "title")} row="full" />
                <Text path={p("contact", "accentLine")} row="full" />
                <TextArea path={p("contact", "subtitle")} />
              </SectionCard>
              <SectionCard title="Form Options">
                <SimpleItems path={p("contact", "formDefaults", "budgets")} />
                <SimpleItems path={p("contact", "formDefaults", "needs")} />
              </SectionCard>
            </>
          )}

          {tab === "cta" && (
            <>
              <SectionCard title="Final CTA">
                <TextArea path={p("finalCta", "title")} />
                <Text path={p("finalCta", "cta")} row="full" />
              </SectionCard>
            </>
          )}

          {tab === "tech" && (
            <>
              <SectionCard title="Tech Stack Header">
                <Text path={p("techStack", "title")} />
                <Text path={p("techStack", "tagline")} />
                <TextArea path={p("techStack", "body1")} />
                <TextArea path={p("techStack", "body2")} />
                <Text path={p("techStack", "badgeValue")} />
                <Text path={p("techStack", "badgeLabel")} />
                <Text path={p("techStack", "clientsTitle")} />
                <Text path={p("techStack", "trustedTitle")} />
              </SectionCard>
              <SectionCard title="Also trusted by (names)">
                <SimpleItems path={p("techStack", "trusted")} />
              </SectionCard>
              <RingsEditor />
            </>
          )}

          {tab === "projects" && <ProjectsPanel session={session} />}

          {tab === "messages" && <MessagesPanel session={session} />}
        </main>
      </div>
    </div>
  );
}

function AdminPage() {
  const [session, setSession] = useState<AdminSession | null>(() => getAdminSession());

  if (!session) {
    return <AdminLogin onLoggedIn={setSession} />;
  }

  return (
    <ContentProvider>
      <AdminEditor
        session={session}
        onLogout={() => {
          clearAdminSession();
          setSession(null);
        }}
      />
    </ContentProvider>
  );
}
