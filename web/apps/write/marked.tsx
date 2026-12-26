"use client";

import { memo, useRef, useState } from "react";
import { Panel } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** The text with its marked places, for the checks that go through a list beside it. */
export type Mark = { from: number; to: number; look: string };

/** A long thesis has thousands of marks; they only change with the text. */
const Marks = memo(function Marks({ text, marks }: { text: string; marks: Mark[] }) {
  const out: React.ReactNode[] = [];
  let at = 0;
  for (const h of marks) {
    if (h.from > at) out.push(text.slice(at, h.from));
    out.push(<mark key={h.from} data-at={h.from} className={cn("rounded-[3px] text-ink underline underline-offset-4", h.look)}>{text.slice(h.from, h.to)}</mark>);
    at = h.to;
  }
  out.push(text.slice(at));
  return <>{out}</>;
});

/** `marks` are sorted and do not overlap. */
export function MarkedText({ box, title, lang, text, marks, actions }: { box: React.RefObject<HTMLDivElement | null>; title: string; lang: string; text: string; marks: Mark[]; actions?: React.ReactNode }) {
  return (
    <Panel kind="output" title={title} className="self-start" actions={actions}>
      <div ref={box} tabIndex={0} role="region" aria-label={title} lang={lang} className="h-[420px] overflow-auto p-5 text-[17px] leading-[1.8] whitespace-pre-wrap [overflow-wrap:anywhere] lg:h-[560px] [&_[data-now]]:outline-2 [&_[data-now]]:outline-offset-2 [&_[data-now]]:outline-[var(--focus)]">
        <Marks text={text} marks={marks} />
      </div>
    </Panel>
  );
}

/** Every click goes on to the next place of the same word. */
export function useJump() {
  const box = useRef<HTMLDivElement>(null);
  const last = useRef<Record<string, number>>({});
  const jump = (key: string, at: number[]) => {
    const b = box.current;
    if (!b || !at.length) return;
    const i = ((last.current[key] ?? -1) + 1) % at.length;
    last.current[key] = i;
    // A place inside a longer mark has no mark of its own.
    const el = b.querySelector<HTMLElement>(`[data-at="${at[i]}"]`) ?? [...b.querySelectorAll<HTMLElement>("[data-at]")].findLast((x) => Number(x.dataset.at) <= at[i]);
    if (!el) return;
    b.querySelector("[data-now]")?.removeAttribute("data-now");
    el.setAttribute("data-now", "");
    b.scrollTop += el.getBoundingClientRect().top - b.getBoundingClientRect().top - b.clientHeight / 3;
    // On a phone the text is above the list and may be out of sight.
    b.scrollIntoView({ block: "nearest" });
  };
  return { box, jump };
}

/** Pasting shows the result at once, typing waits for the button. */
export function Start({ id, title, empty, run, onText }: { id: string; title: string; empty: string; run: string; onText: (text: string) => void }) {
  const [draft, setDraft] = useState("");
  const pasted = useRef(false);
  return (
    <Panel title={title} titleFor={id} className="self-start" actions={<Button size="sm" variant="primary" disabled={!draft.trim()} onClick={() => onText(draft)}>{run}</Button>}>
      <textarea
        id={id}
        value={draft}
        placeholder={empty}
        onPaste={() => (pasted.current = true)}
        onChange={(e) => {
          if (pasted.current && e.target.value.trim()) onText(e.target.value);
          else setDraft(e.target.value);
          pasted.current = false;
        }}
        className="block h-[420px] w-full resize-y bg-surface p-5 text-[17px] leading-[1.7] outline-none placeholder:text-subtle lg:h-[560px]"
      />
    </Panel>
  );
}
