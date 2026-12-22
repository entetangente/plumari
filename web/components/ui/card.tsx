import { cn } from "@/lib/utils";

export function Card({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("rounded-lg border border-line bg-surface", className)} {...props} />;
}

export function Badge({ className, tone = "neutral", ...props }: React.ComponentProps<"span"> & { tone?: "neutral" | "primary" | "ok" | "err" | "warn" | "cat" }) {
  const tones = {
    neutral: "border-line text-muted",
    primary: "border-primary/40 bg-primary-soft text-primary",
    ok: "border-transparent bg-ok-soft text-ok",
    err: "border-transparent bg-err-soft text-err",
    warn: "border-transparent bg-warn-soft text-warn",
    cat: "border-transparent bg-cat-tint text-cat",
  };
  return <span className={cn("inline-flex h-6 items-center gap-1 rounded-[6px] border px-2 text-xs font-semibold", tones[tone], className)} {...props} />;
}
