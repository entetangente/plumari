import { cn } from "@/lib/utils";
import { Feather } from "./feather";

/** Bird + lowercase wordmark. Geist Bold, -3.5 % tracking. */
export function Logo({ size = 28, className, wordmark = true }: { size?: number; className?: string; wordmark?: boolean }) {
  return (
    <span className={cn("inline-flex items-center text-ink", className)} style={{ gap: Math.max(3, Math.round(size * 0.12)) }}>
      <Feather size={Math.round(size * 1.05)} decorative={wordmark} />
      {wordmark && (
        <span className="font-bold leading-none" style={{ fontSize: Math.round(size * 0.72), letterSpacing: "-0.035em" }}>
          plumari
        </span>
      )}
    </span>
  );
}
