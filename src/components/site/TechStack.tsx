import { useMemo } from "react";
import { useState } from "react";
import { useContent } from "@/components/site/ContentProvider";
import { useProjects } from "@/hooks/useProjects";
import type { TechRing } from "@/lib/content";

type Tool = { name: string; logo: string };

function num(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function LogoIcon({ logo, name }: { logo: string; name: string }) {
  const [broken, setBroken] = useState(false);
  if (broken) {
    return (
      <span className="flex h-5 w-5 items-center justify-center rounded bg-primary/15 text-[9px] font-bold text-primary">
        {name.slice(0, 2).toUpperCase()}
      </span>
    );
  }
  return (
    <img
      src={logo}
      alt={name}
      loading="lazy"
      onError={() => setBroken(true)}
      className="h-5 w-5 object-contain"
    />
  );
}

function usePositions(count: number, radius: number) {
  return useMemo(() => {
    return Array.from({ length: count }, (_, i) => {
      const angle = (360 / count) * i;
      const rad = (Math.PI / 180) * angle;
      // Round to 4 decimals: Math.cos/sin can differ by 1 ulp between the
      // server and browser JS engines, which otherwise breaks hydration.
      const round = (n: number) => Math.round(n * 10000) / 10000;
      return {
        left: round(50 + radius * Math.cos(rad)),
        top: round(50 + radius * Math.sin(rad)),
      };
    });
  }, [count, radius]);
}

function Ring({ ring, ringIndex }: { ring: TechRing; ringIndex: number }) {
  const radius = num(ring.radius, 30);
  const duration = num(ring.duration, 40);
  const positions = usePositions(ring.tools.length, radius);
  return (
    <>
      <div
        className="absolute rounded-full border border-dashed border-border"
        style={{ inset: `${50 - radius}%`, zIndex: ringIndex }}
      />
      <div
        className="absolute inset-0"
        style={{
          animation: `orbit ${duration}s linear infinite`,
          animationDirection: ring.reverse ? "reverse" : "normal",
          zIndex: ringIndex,
        }}
      >
        {ring.tools.map((tool, i) => (
          <div
            key={`${ring.id}-${tool.name}`}
            className="absolute"
            style={{
              left: `${positions[i]?.left ?? 50}%`,
              top: `${positions[i]?.top ?? 50}%`,
              transform: "translate(-50%, -50%)",
            }}
          >
            <div
              style={{
                animation: `orbit ${duration}s linear infinite`,
                animationDirection: ring.reverse ? "normal" : "reverse",
              }}
            >
              <div className="flex items-center gap-2 border border-border bg-card px-3 py-1.5 font-mono text-xs shadow-[0_0_24px_rgba(0,0,0,0.4)] transition-colors hover:border-primary">
                <LogoIcon logo={tool.logo} name={tool.name} />
                <span className="text-foreground">{tool.name}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function Orbit({
  rings,
  badgeValue,
  badgeLabel,
}: {
  rings: TechRing[];
  badgeValue: string;
  badgeLabel: string;
}) {
  return (
    <div className="relative aspect-square w-full max-w-[34rem]">
      <div className="absolute inset-0 z-0 rounded-full border border-border" />

      {rings.map((ring, i) => (
        <Ring key={ring.id || i} ring={ring} ringIndex={i + 1} />
      ))}

      <div className="absolute inset-0 z-10 flex items-center justify-center">
        <div className="volt-glow relative flex h-32 w-32 items-center justify-center rounded-full border border-primary/40 bg-primary/10 text-center sm:h-36 sm:w-36">
          <div>
            <p className="font-display text-3xl text-primary sm:text-4xl">{badgeValue}</p>
            <p className="eyebrow mt-1 text-[10px] text-primary/80">{badgeLabel}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TechStack() {
  const projects = useProjects();
  const { content } = useContent();
  const { techStack } = content;
  return (
    <section id="stack" className="grid-lines border-b border-border">
      <div className="relative overflow-hidden">
        <div className="volt-glow pointer-events-none absolute -right-40 top-0 h-[28rem] w-[28rem] rounded-full" />
        <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div>
              <div className="flex items-end gap-4">
                <h2 className="text-4xl md:text-5xl">
                  {techStack.title}
                  <span className="text-primary">.</span>
                </h2>
                <span className="eyebrow mb-1 text-xs text-muted-foreground">
                  {techStack.tagline}
                </span>
              </div>
              <p className="mt-6 max-w-md text-base text-muted-foreground">{techStack.body1}</p>
              <p className="mt-6 max-w-md text-sm text-muted-foreground">{techStack.body2}</p>
              <div className="mt-8 flex flex-wrap gap-2">
                {techStack.rings.map((r, i) => (
                  <span
                    key={r.id || i}
                    className="border border-border px-3 py-1.5 font-mono text-xs text-muted-foreground transition-colors hover:border-primary hover:text-primary"
                  >
                    {r.label}
                  </span>
                ))}
              </div>
            </div>
            <Orbit
              rings={techStack.rings}
              badgeValue={techStack.badgeValue}
              badgeLabel={techStack.badgeLabel}
            />
          </div>

          <div className="mt-20">
            <p className="eyebrow text-center text-xs text-muted-foreground">
              {techStack.clientsTitle}
            </p>
            <div className="mt-8 grid gap-px border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
              {projects.map((p) => (
                <div
                  key={p.slug}
                  className="group relative flex flex-col overflow-hidden bg-background transition-colors hover:bg-card"
                >
                  <div className="relative aspect-[16/9] overflow-hidden bg-card">
                    <img
                      src={p.image}
                      alt={p.title}
                      className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-110"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-background/80 to-transparent" />
                    <div className="absolute bottom-3 left-4 right-4">
                      <span className="eyebrow text-[10px] text-primary">{p.tag}</span>
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-foreground">{p.client}</p>
                      <span className="font-mono text-xs text-primary">{p.metric}</span>
                    </div>
                    <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                      {p.duration} · {p.team}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {p.stack.slice(0, 4).map((s) => (
                        <span
                          key={s}
                          className="border border-border px-2 py-0.5 font-mono text-[10px] text-muted-foreground transition-colors group-hover:border-primary group-hover:text-primary"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-16 border-t border-border pt-12">
            <p className="eyebrow text-center text-xs text-muted-foreground">
              {techStack.trustedTitle}
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-8 sm:gap-12">
              {techStack.trusted.map((name, i) => (
                <span
                  key={name}
                  className={`font-display text-xl font-semibold transition-colors ${i % 2 === 0 ? "text-primary" : "text-foreground"} opacity-60 hover:opacity-100`}
                >
                  {name}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
