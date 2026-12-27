"use client";

import { useId, useState } from "react";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** The one wording for local AI. Use it everywhere, unchanged. */
export const AI_SIGN: Record<Locale, { label: string; note: string }> = {
  de: { label: "KI auf deinem Gerät", note: "Die KI läuft nur auf diesem Computer. Dein Text wird nicht verschickt. Internet braucht sie nur einmal, zum Laden." },
  en: { label: "AI on your device", note: "The AI runs only on this computer. Your text is not sent anywhere. It needs the internet only once, to download." },
};

/** A laptop whose screen is the plumari tile (pointed top right corner), with the text staying inside. */
export function AiIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
      <path d="M8.5 3.5H20V14.5H4V8A4.5 4.5 0 0 1 8.5 3.5Z" />
      <path d="M1.8 19H22.2" />
      <path d="M8.3 7.8H15.7M8.3 11H13" />
    </svg>
  );
}

const chip = "inline-flex h-[26px] items-center gap-1.5 whitespace-nowrap rounded-[9px_0_9px_9px] bg-ai-soft pr-2.5 pl-2 text-[13px] font-semibold text-ai";

/** Small sign for every place where AI was used. Pressing it opens the explanation right below. */
export function AiSign({ lang, className }: { lang: Locale; className?: string }) {
  const s = AI_SIGN[lang];
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <div className={cn("flex flex-col items-start gap-1.5", className)}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className={cn(chip, "cursor-pointer hover:underline")}>
        <AiIcon />
        {s.label}
      </button>
      <p id={id} hidden={!open} className="text-[13px] text-muted">{s.note}</p>
    </div>
  );
}

/** Sign and explanation, always open: once per view, for example below the field for own rules, or at the download. */
export function AiNote({ lang, className }: { lang: Locale; className?: string }) {
  const s = AI_SIGN[lang];
  return (
    <div className={cn("rounded-[14px_0_14px_14px] bg-ai-soft p-3.5", className)}>
      <p className="flex items-center gap-2 text-[15px] font-semibold text-ai"><AiIcon size={20} />{s.label}</p>
      <p className="mt-1.5 text-sm text-ink">{s.note}</p>
    </div>
  );
}
