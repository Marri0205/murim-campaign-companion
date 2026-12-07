import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { clamp } from "@/lib/game";
import { cn } from "@/lib/utils";

export function Panel({
  title,
  hanzi,
  action,
  children,
  className,
}: {
  title?: string;
  hanzi?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("panel p-3.5 sm:p-5", className)}>
      {title ? (
        <header className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border pb-3">
          <h2 className="min-w-0 text-sm font-semibold uppercase tracking-[0.1em] text-gold sm:tracking-[0.18em]">
            {hanzi ? (
              <span aria-hidden="true" className="murim-glyph mr-2 font-hanzi text-lg tracking-normal text-crimson">
                {hanzi}
              </span>
            ) : null}
            {title}
          </h2>
          {action ? <div className="shrink-0">{action}</div> : null}
        </header>
      ) : null}
      {children}
    </section>
  );
}

/** Text that saves when the field loses focus or Enter is pressed. */
export function EditableText({
  value,
  onCommit,
  disabled,
  label,
  className,
  placeholder,
}: {
  value: string;
  onCommit: (value: string) => void;
  disabled?: boolean;
  label: string;
  className?: string;
  placeholder?: string;
}) {
  return (
    <input
      key={value}
      aria-label={label}
      className={cn("field", className)}
      defaultValue={value}
      disabled={disabled}
      placeholder={placeholder}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      onBlur={(e) => {
        const next = e.currentTarget.value.trim();
        if (next !== value) onCommit(next);
      }}
    />
  );
}

/** A number that saves on blur, kept inside its allowed range. */
export function NumField({
  value,
  onCommit,
  min,
  max,
  disabled,
  label,
  className,
}: {
  value: number;
  onCommit: (value: number) => void;
  min: number;
  max: number;
  disabled?: boolean;
  label: string;
  className?: string;
}) {
  return (
    <input
      key={value}
      aria-label={label}
      type="number"
      inputMode="numeric"
      className={cn("field tabular-nums", className)}
      defaultValue={value}
      min={min}
      max={max}
      disabled={disabled}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      onBlur={(e) => {
        const next = clamp(Number(e.currentTarget.value), min, max);
        e.currentTarget.value = String(next);
        if (next !== value) onCommit(next);
      }}
    />
  );
}

export function Meter({
  value,
  max,
  tone,
  label,
}: {
  value: number;
  max: number;
  tone: "hp" | "ki" | "gold" | "violet";
  label: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const fill = { hp: "bg-hp", ki: "bg-ki", gold: "bg-gold", violet: "bg-violet" }[tone];
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className="h-3 w-full overflow-hidden rounded-full border border-border bg-background/70"
    >
      <div className={cn("h-full rounded-full transition-[width] duration-300", fill)} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-dashed border-border p-4 text-center text-sm text-muted-foreground">{children}</p>;
}

export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="panel mx-auto mt-10 max-w-md p-6 text-center">
      <h1 className="text-lg text-gold">The scroll would not open</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Something went wrong."}
      </p>
      <button
        className="mt-4 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground"
        onClick={() => {
          void router.invalidate();
          reset();
        }}
      >
        Try again
      </button>
    </div>
  );
}

export function RouteNotFound({ what }: { what: string }) {
  return (
    <div className="panel mx-auto mt-10 max-w-md p-6 text-center">
      <h1 className="text-lg text-gold">{what} not found</h1>
      <p className="mt-2 text-sm text-muted-foreground">It may have been removed, or you may not have access to it.</p>
      <Link to="/characters" className="mt-4 inline-block rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground">
        Back to my characters
      </Link>
    </div>
  );
}
