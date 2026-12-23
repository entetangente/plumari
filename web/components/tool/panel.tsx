import { cn } from "@/lib/utils";

/**
 * Workspace panel. "input" is neutral, "output" carries the category colour (2 px border, tinted bar),
 * so input and result are never confused.
 */
export function Panel({
  kind = "input",
  title,
  titleFor,
  meta,
  actions,
  children,
  className,
  bodyClassName,
}: {
  kind?: "input" | "output" | "plain";
  title?: React.ReactNode;
  titleFor?: string;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  const out = kind === "output";
  const TitleTag = titleFor ? "label" : "h2";
  return (
    <section className={cn("flex min-w-0 flex-col overflow-hidden rounded-md bg-surface", out ? "border-2 border-cat" : "border border-line", className)}>
      {(title || actions) && (
        <div className={cn("flex min-h-[52px] flex-wrap items-center gap-x-2 gap-y-1 border-b border-line py-1.5 pr-2 pl-4", out && "bg-cat-tint border-cat/20")}>
          {title && (
            <TitleTag {...(titleFor ? { htmlFor: titleFor } : {})} className="text-[15px] font-bold">
              {title}
            </TitleTag>
          )}
          {meta && <div className="flex min-w-0 items-center gap-2 text-[13px] text-muted">{meta}</div>}
          {actions && <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">{actions}</div>}
        </div>
      )}
      <div className={cn("min-h-0 flex-1", bodyClassName)}>{children}</div>
    </section>
  );
}

/** Calculator style result: big number, small label. */
export function Stat({ label, value, sub, big = false, className }: { label: React.ReactNode; value: React.ReactNode; sub?: React.ReactNode; big?: boolean; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1 rounded-md border border-line bg-surface p-4", big && "border-2 border-cat bg-cat-tint", className)}>
      <span className="text-[13px] font-semibold text-muted">{label}</span>
      <span key={typeof value === "string" ? value : undefined} className={cn("font-mono font-semibold tabular-nums tracking-tight [overflow-wrap:anywhere]", big ? "text-[clamp(22px,7vw,32px)] leading-tight text-ink animate-[rise_.25s_var(--ease-out)]" : "text-xl")}>{value}</span>
      {sub && <span className="text-[13px] text-muted">{sub}</span>}
    </div>
  );
}

export function Toolbar({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-3 rounded-md border border-line bg-surface px-4 py-3", className)}>{children}</div>;
}

export function ErrorNote({ children }: { children: React.ReactNode }) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded-sm border border-err/25 bg-err-soft px-3 py-2.5 text-sm text-err">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mt-0.5 shrink-0" aria-hidden>
        <circle cx="12" cy="12" r="10" />
        <path d="M12 8v4M12 16h.01" />
      </svg>
      <span>{children}</span>
    </div>
  );
}
