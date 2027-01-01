"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { AiNote } from "@/components/brand/ai-sign";
import { ai } from "@/platform/ai";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const S = {
  en: {
    open: "More about it",
    more: (gb: string, packed?: boolean) => [
      ["What it does", "It reads rules that you word freely, for a paper, a report or a letter, for example “Tables have to be referred to in the text”. plumari understands simple sentences without it, and plumari itself checks your file, not the AI."],
      ["Where it runs", "Only on this computer, even without internet. Your rules, texts and files are not sent anywhere."],
      ["When it needs internet", `Only once, for the download${gb && ` (${gb} GB)`} from Hugging Face${packed ? "" : " and GitHub"}. As with any download your IP address is visible there, but nothing of your texts.`],
      ["What it cannot do", "It does not judge whether the content is right or well written, and it does not write anything for you. It can misread a rule. That is why every rule says what is checked."],
      ["Space", `${gb ? `${gb} GB on the disk` : "Several gigabytes on the disk"} and about 4 GB of memory while it reads. A few minutes later it ends by itself. You can delete it in the settings.`],
    ],
  },
  de: {
    open: "Mehr dazu",
    more: (gb: string, packed?: boolean) => [
      ["Was sie macht", "Sie liest Regeln, die du frei formulierst, ob für eine Arbeit, einen Bericht oder einen Brief, zum Beispiel „Auf Tabellen muss im Text hingewiesen werden“. Einfache Sätze versteht plumari ohne sie, und deine Datei prüft plumari selbst, nicht die KI."],
      ["Wo sie läuft", "Nur auf diesem Computer, auch ohne Internet. Deine Regeln, Texte und Dateien werden nirgendwohin geschickt."],
      ["Wann sie Internet braucht", `Nur einmal, für den Download${gb && ` (${gb} GB)`} von Hugging Face${packed ? "" : " und GitHub"}. Wie bei jedem Download ist dort deine IP-Adresse zu sehen, aber nichts von deinen Texten.`],
      ["Was sie nicht kann", "Sie beurteilt nicht, ob der Inhalt stimmt oder gut geschrieben ist, und sie schreibt nichts für dich. Sie kann eine Regel falsch verstehen. Deshalb steht unter jeder Regel, was geprüft wird."],
      ["Platz", `${gb ? `${gb} GB auf der Festplatte` : "Einige Gigabyte auf der Festplatte"} und etwa 4 GB Arbeitsspeicher, während sie liest. Ein paar Minuten danach beendet sie sich von selbst. Löschen kannst du sie in den Einstellungen.`],
    ],
  },
};

/** The sign for AI with its explanation, and the details for those who want them. Once per view. */
export function LocalAi({ lang, bytes, className }: { lang: Locale; bytes?: number; className?: string }) {
  const s = S[lang];
  const [open, setOpen] = useState(false);
  const gb = bytes ? new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(bytes / 1e9) : "";
  return (
    <div className={cn("text-[13px]", className)}>
      <AiNote lang={lang} />
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-1 inline-flex min-h-7 cursor-pointer items-center gap-1 font-semibold text-ai hover:underline">
        {s.open}
        <ChevronDown size={14} aria-hidden className={cn("shrink-0 transition-transform", open && "rotate-180")} />
      </button>
      {open && <dl className="mt-1 flex flex-col gap-2">{s.more(gb, ai()?.packed).map(([title, text]) => <div key={title}><dt className="font-semibold">{title}</dt><dd className="text-muted">{text}</dd></div>)}</dl>}
    </div>
  );
}
