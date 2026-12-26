"use client";

import { memo, useRef } from "react";
import { Panel } from "@/components/tool/panel";
import { cn } from "@/lib/utils";

/** A text field with marked places, for the checks that go through a list beside it. */
export type Mark = { from: number; to: number; look: string };

/** A long thesis has thousands of marks; they only change with the text. */
const Marks = memo(function Marks({ text, marks }: { text: string; marks: Mark[] }) {
  const out: React.ReactNode[] = [];
  let at = 0;
  for (const h of marks) {
    if (h.from > at) out.push(text.slice(at, h.from));
    out.push(<mark key={h.from} data-at={h.from} className={cn("rounded-[3px] text-transparent underline underline-offset-4", h.look)}>{text.slice(h.from, h.to)}</mark>);
    at = h.to;
  }
  out.push(text.slice(at));
  return <>{out}</>;
});

const TYPE = "p-5 text-[17px] leading-[1.8] whitespace-pre-wrap [overflow-wrap:anywhere]";
/**
 * A field cannot mark single words, so the marks are drawn behind it by a copy of the text that is itself
 * invisible. Both need the same type and width, and they scroll together because the box around them scrolls.
 * `text` may be a moment behind `value` while typing. `marks` are sorted and do not overlap.
 */
export function MarkedText({ id, box, title, meta, lang, value, text, marks, placeholder, actions, onText }: { id: string; box?: React.RefObject<HTMLDivElement | null>; title: string; meta?: React.ReactNode; lang: string; value: string; text: string; marks: Mark[]; placeholder: string; actions?: React.ReactNode; onText: (text: string, key?: string) => void }) {
  return (
    <Panel kind="output" title={title} titleFor={id} meta={meta} className="self-start" actions={actions}>
      <div ref={box} className="h-[420px] overflow-auto lg:h-[560px] [&_[data-now]]:outline-2 [&_[data-now]]:outline-offset-2 [&_[data-now]]:outline-[var(--focus)]">
        <div className="relative min-h-full">
          <div aria-hidden className={cn(TYPE, "text-transparent select-none")}><Marks text={text} marks={marks} />{"\n"}</div>
          <textarea id={id} lang={lang} value={value} placeholder={placeholder} onChange={(e) => onText(e.target.value, "text")} className={cn(TYPE, "absolute inset-0 block size-full resize-none overflow-hidden bg-transparent text-ink outline-none placeholder:text-subtle")} />
        </div>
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
