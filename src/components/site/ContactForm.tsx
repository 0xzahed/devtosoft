import { useState } from "react";
import { submitContactFn } from "@/lib/admin-server";
import { useContent } from "@/components/site/ContentProvider";

export function ContactForm() {
  const { content } = useContent();
  const budgets = content.contact.formDefaults.budgets.length
    ? content.contact.formDefaults.budgets
    : ["< $5k", "$5k – $20k"];
  const needs = content.contact.formDefaults.needs.length
    ? content.contact.formDefaults.needs
    : ["Web platform", "Not sure yet"];
  const [budget, setBudget] = useState(budgets[1] ?? budgets[0] ?? "");
  const [need, setNeed] = useState(needs[0] ?? "");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");

  const mailto = `mailto:${content.global.contactEmail}?subject=${encodeURIComponent(
    `Project enquiry: ${need}`,
  )}&body=${encodeURIComponent(
    `Name: ${name}\nEmail: ${email}\nNeed: ${need}\nBudget: ${budget}\n\n${msg}`,
  )}`;

  const field =
    "w-full border border-border bg-background px-4 py-3 text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary";

  return (
    <form
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        // Store a copy in PostgreSQL (best-effort), then open the mail client.
        submitContactFn({ data: { name, email, need, budget, message: msg } }).catch(() => {});
        window.location.href = mailto;
      }}
    >
      <div className="grid gap-6 sm:grid-cols-2">
        <input
          className={field}
          placeholder="Your name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <input
          className={field}
          type="email"
          placeholder="Work email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </div>

      <div>
        <p className="eyebrow text-sm text-muted-foreground">What do you need?</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {needs.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setNeed(n)}
              className={`eyebrow border px-4 py-2 text-sm transition-colors ${
                need === n
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground hover:border-primary hover:text-primary"
              }`}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="eyebrow text-sm text-muted-foreground">Budget range</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {budgets.map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setBudget(b)}
              className={`font-mono border px-4 py-2 text-sm transition-colors ${
                budget === b
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground hover:border-primary hover:text-primary"
              }`}
            >
              {b}
            </button>
          ))}
        </div>
      </div>

      <textarea
        className={`${field} min-h-32`}
        placeholder="Tell us about the project"
        value={msg}
        onChange={(e) => setMsg(e.target.value)}
      />

      <button
        type="submit"
        className="eyebrow bg-primary px-6 py-3 text-base text-primary-foreground transition-transform hover:-translate-y-0.5"
      >
        Send enquiry
      </button>
    </form>
  );
}
