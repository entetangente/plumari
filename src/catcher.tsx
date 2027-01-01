import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ChevronDown, CircleHelp, ClipboardPaste, Copy, CornerDownLeft, FileUp, Settings, X } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Emblem } from "@/components/brand/emblem";
import { answer as answerTo } from "@/platform/answers";
import { areaByName, taskTool } from "@/platform/areas";
import { detect, detectFiles, resolve, type Match } from "@/platform/content";
import { lookInside } from "@/platform/inspect";
import { flowsFor, useFlows, type Flow } from "@/platform/flows";
import type { CatId } from "@/lib/catalog";
import { readPref, writePref } from "@/platform/prefs";
import { find, today, type Used } from "@/platform/search";
import { cn, copyText } from "@/lib/utils";
import { cheer, clipboardText, native } from "~/native";
import { helpAsked } from "~/help";
import { arrived } from "~/opened";
import { Bird } from "@/components/brand/bird";
import { LiveBird } from "~/live-bird";
import { S } from "~/strings";

export type Target = { tool: string; mode?: string; flow?: Flow; text: string; mime: string; files: File[] };
type Row = { id: string; cat: CatId; title: string; sub?: string; icon?: ReactNode; big?: boolean; run: () => void };

/** What was opened from here, so that it comes first next time. Only the name of the tool, never what was typed. */
const USED = "app-used";
const remember = (id: string) => {
  const used = readPref<Used>(USED, {});
  writePref(USED, Object.fromEntries(Object.entries({ ...used, [id]: [(used[id]?.[0] ?? 0) + 1, today()] as [number, number] }).sort((a, b) => b[1][1] - a[1][1]).slice(0, 60)));
};
const SETTINGS = /^(?:(?:meine |die |my )?einstell\p{L}*|(?:my )?settings?|dark ?mode|dunkel(?:modus|er modus)?|heller? modus|sprache(?: ändern)?|language|tasten(?:kürzel|kombi\p{L}*)(?: ändern)?|shortcuts?|updates?(?: suchen)?)$/iu;

const guess = (f: File) => detect({ file: { name: f.name, type: f.type } });

/**
 * The one field plumari is about: whatever goes in, it says what it is and what can be done next.
 * The same field finds tools by name and answers small questions at once. Used in the main window
 * ("nest") and in the quick window over other programs.
 */
export function Catcher({ quick = false, feather = null, seed, onOpen, onDone }: { quick?: boolean; feather?: CatId | null; seed?: { text: string; n: number }; onOpen: (t: Target) => void | Promise<void>; onDone?: () => void }) {
  const { lang } = useLang();
  const s = S[lang];
  const id = useId();
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [active, setActive] = useState(0);
  const [over, setOver] = useState(false);
  const [note, setNote] = useState("");
  /** The content for which all suggestions are shown. */
  const [all, setAll] = useState<unknown>(null);
  const [fromClip, setFromClip] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const names = useRef<HTMLDivElement>(null);
  const passing = useRef(false);
  const flows = useFlows();

  useEffect(() => {
    if (!seed) return;
    setFiles([]);
    setNote("");
    setActive(0);
    // Only offer the clipboard when plumari can do something with it. Half a sentence is not worth it.
    const known = !!seed.text.trim() && !!(detect({ text: seed.text }) || answerTo(seed.text, lang));
    setText(known ? seed.text : "");
    setFromClip(known);
    requestAnimationFrame(() => {
      field.current?.focus();
      field.current?.select();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed]);

  // An invoice is only a PDF by its name, so plumari looks inside before it suggests anything.
  const [inside, setInside] = useState<{ files: File[]; match: Match | null } | null>(null);
  const search = useMemo(() => lookInside(files), [files]);
  useEffect(() => {
    let on = true;
    void search?.then((m) => on && setInside({ files, match: m }));
    return () => {
      on = false;
    };
  }, [search, files]);
  const better = inside?.files === files ? inside.match : null;
  const looking = !!search && inside?.files !== files;

  const match: Match | null = useMemo(() => (files.length ? (better ?? detectFiles(files)) : text.trim() ? detect({ text }) : null), [text, files, better]);
  const answer = useMemo(() => (files.length ? null : answerTo(text, lang)), [text, files, lang]);
  const same = useMemo(() => (match && files.length && !better && match.type.id !== "mixed" ? files.filter((f) => guess(f)?.type.id === match.type.id) : files), [files, match, better]);

  // "Hilfe pdf" asks about a tool. "Wie kann ich ein PDF drehen" too, but wants the tool most of all.
  const help = useMemo(() => (files.length ? null : helpAsked(text)), [text, files]);
  const query = help ? (help[1] ?? "") : text.trim();
  const found = useMemo(() => {
    if (files.length || !query || query.length > 90 || query.includes("\n") || (match && answer)) return null;
    const f = find(query, lang, readPref<Used>(USED, {}));
    // A long text that fits only in part is a text, not a search.
    return f.sure || query.length < 45 ? f : null;
  }, [query, files, match, answer, lang]);

  const key: unknown = files.length ? files : text;
  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    if (looking) return out;
    if (answer)
      out.push({
        id: "answer",
        cat: answer.cat,
        title: answer.value,
        sub: answer.note,
        big: true,
        icon: answer.swatch ? <span className="tile-shape size-9 shrink-0 border border-line" style={{ background: answer.swatch }} /> : undefined,
        run: async () => {
          if (!(await copyText(answer.value))) return;
          if (!native) cheer("happy");
          setNote(s.copied);
          if (quick) setTimeout(() => onDone?.(), 420);
        },
      });
    const pass = async (tool: string, mode?: string, flow?: Flow, plain = false) => {
      if (passing.current) return;
      passing.current = true;
      // A large file takes a moment on its way out of the quick window.
      const wait = setTimeout(() => setNote(s.passing), 250);
      let failed = false;
      try {
        await onOpen({ tool, mode, flow, text: plain || files.length ? "" : (match?.text ?? text), mime: match?.type.mime ?? "text/plain", files: same });
      } catch {
        failed = true;
      }
      clearTimeout(wait);
      setNote(failed ? s.passFailed : "");
      passing.current = false;
    };
    if (match) {
      const next = match.type.actions.flatMap((x, i): Row[] => {
        const r = resolve(x, lang);
        return r ? [{ id: `a${i}`, cat: match.type.cat, title: x.label[lang], run: () => pass(x.tool, x.mode) }] : [];
      });
      // Flows need the files themselves, so they start in the main window only.
      const ways = quick ? [] : flowsFor(match.type.id, flows).slice(0, 2).map((f): Row => ({ id: f.id, cat: match.type.cat, title: f.name, sub: lang === "de" ? "Ablauf" : "Flow", run: () => pass(f.steps[0].tool, f.steps[0].mode, f) }));
      const list = [...next.slice(0, 2), ...ways.slice(0, 1), ...next.slice(2), ...ways.slice(1)];
      // Three suggestions at a glance, the rest on request. A single hidden one would only be a riddle.
      const few = all !== key && list.length > 4;
      out.push(...(few ? list.slice(0, 3) : list));
      if (few) out.push({ id: "more", cat: match.type.cat, title: s.moreRows(list.length - 3), icon: <ChevronDown size={20} aria-hidden className="mx-1 text-muted" />, run: () => { setAll(key); setActive(3); } });
    }
    const about: Row[] = help ? [{ id: "help", cat: "everyday", title: s.help.title, sub: help[1] ?? s.help.sub, icon: <CircleHelp size={28} strokeWidth={1.8} aria-hidden className="text-cat" />, run: () => onOpen({ tool: "help", text: help[1] ?? "", mime: "text/plain", files: [] }) }] : [];
    const first = !found?.hits.length || /^(?:hilfe|help)/i.test(text.trim());
    if (first) out.push(...about);
    // Whatever it is, it can be packed. Otherwise the right click in the Explorer would lead nowhere.
    if (files.length && !match) out.push({ id: "pack", cat: "files", title: s.pack, run: () => pass("zip-files", "pack") });
    if (!files.length && !match && SETTINGS.test(query)) out.push({ id: "settings", cat: "everyday", title: s.settings, sub: s.settingsSub, icon: <Settings size={28} strokeWidth={1.8} aria-hidden className="text-cat" />, run: () => onOpen({ tool: "settings", text: "", mime: "text/plain", files: [] }) });
    if (found) {
      const area = help || match ? undefined : areaByName(query, lang);
      if (area) out.push({ id: `area-${area.id}`, cat: "everyday", title: area.title[lang], sub: s.areaSub, icon: <Bird size={28} />, run: () => pass(`area:${area.id}`, undefined, undefined, true) });
      const go = (id: string) => {
        remember(id);
        return pass(id, undefined, undefined, true);
      };
      out.push(
        ...found.hits.slice(0, match ? 2 : answer ? 3 : 6).map((h): Row =>
          h.kind === "tool"
            ? { id: `t-${h.tool.id}`, cat: h.tool.cat, title: h.tool.name[lang], sub: h.tool.desc[lang], run: () => go(h.tool.id) }
            : { id: `task-${h.task.id}`, cat: taskTool(h.task).cat, title: h.task.text[lang], sub: h.area?.name[lang] ?? taskTool(h.task).name[lang], run: () => go(`task:${h.task.id}`) },
        ),
      );
    }
    if (!first) out.push(...about);
    return out;
  }, [answer, match, found, help, query, looking, text, files, same, lang, quick, flows, onOpen, onDone, s, all, key]);

  const at = Math.min(active, Math.max(0, rows.length - 1));
  const lit = rows.length ? (rows[at]?.cat ?? null) : null;
  const filled = !!text.trim() || files.length > 0;

  const reset = () => {
    setText("");
    setFiles([]);
    setActive(0);
    setNote("");
    setFromClip(false);
    field.current?.focus();
  };
  const take = (list: File[]) => {
    if (!list.length) return;
    setFiles(list);
    setText("");
    setActive(0);
    setNote("");
    setFromClip(false);
  };
  // Files from a right click in the Explorer. Only the main window gets them.
  const came = useSyncExternalStore(arrived.watch, arrived.get);
  useEffect(() => {
    if (quick || !came) return;
    if (came.busy) {
      const wait = setTimeout(() => setNote(s.reading), 250);
      return () => clearTimeout(wait);
    }
    arrived.taken();
    take(came.files);
    setNote(came.failed ? s.readFailed : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [came, quick]);
  // With files the text field makes way for their names, which then take the keys.
  useEffect(() => {
    if (files.length) names.current?.focus();
  }, [files]);
  // In the quick window a file may be dropped anywhere. Beside the field it would replace the page.
  useEffect(() => {
    if (!quick) return;
    const drag = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes("Files")) return;
      e.preventDefault();
      setOver(true);
    };
    const leave = (e: DragEvent) => !e.relatedTarget && setOver(false);
    const drop = (e: DragEvent) => {
      e.preventDefault();
      setOver(false);
      take([...(e.dataTransfer?.files ?? [])]);
    };
    window.addEventListener("dragover", drag);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", drag);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  }, [quick]);
  const keys = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    const steps = rows.length > 0;
    if (e.key === "ArrowDown" && steps) {
      e.preventDefault();
      setActive((at + 1) % rows.length);
    } else if (e.key === "ArrowUp" && steps) {
      e.preventDefault();
      setActive((at - 1 + rows.length) % rows.length);
    } else if (e.key === "Enter" && !e.shiftKey && steps) {
      e.preventDefault();
      rows[at].run();
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (quick) onDone?.();
      else reset();
    }
  };
  const paste = async () => {
    const t = await clipboardText();
    if (!t.trim()) return setNote(s.clipEmpty);
    setFiles([]);
    setText(t);
    setActive(0);
    setNote("");
    field.current?.focus();
  };
  const pick = () => {
    const i = document.createElement("input");
    i.type = "file";
    i.multiple = true;
    i.onchange = () => take([...(i.files ?? [])]);
    i.click();
  };

  // An answer speaks for itself.
  const said = answer ? "" : looking
    ? s.looking
    : files.length
    ? match
      ? same.length > 1
        ? s.many(same.length, (match.type.many ?? match.type.name)[lang])
        : s.looks(match.type.name[lang])
      : s.unknown
    : match
      ? s.looks(match.type.name[lang])
      : found?.missing && !rows.length
        ? s.missing
        : filled && !rows.length
          ? s.nothing
          : found?.hits.length && !found.sure
            ? s.almost
            : "";

  return (
    <div
      data-cat={lit ?? undefined}
      data-filled={filled || undefined}
      className={cn("nest-zone", quick && "is-quick", over && "is-over", lit && "is-lit")}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        e.stopPropagation();
        setOver(false);
        take([...e.dataTransfer.files]);
      }}
    >
      <div className={quick ? "sr-only" : "nest-head"}>
        <label htmlFor={`${id}-in`} className="nest-ask">{over ? s.drop : s.ask}</label>
        <p className="max-w-[46ch] text-[16px] text-muted">{s.askSub}</p>
      </div>
      {!quick && <LiveBird size={128} lit={lit ?? feather} eager={over} className="nest-bird" />}
      <div className="nest shimmer-rim relative">
      {quick && <LiveBird size={52} lit={lit} eager={over} className="absolute top-4 right-4" />}
      <div className={quick ? "py-4 pr-32 pl-5" : "px-7 pt-2"}>
        {files.length ? (
          <div ref={names} tabIndex={0} role="group" aria-label={files.map((f) => f.name).join(", ")} aria-controls={`${id}-rows`} onKeyDown={keys} className={cn("flex items-center font-mono text-[15px] outline-none", quick ? "min-h-[52px]" : "mt-4 min-h-12")}>
            <span className="truncate">{files.slice(0, 3).map((f) => f.name).join(", ")}{files.length > 3 && ` +${files.length - 3}`}</span>
          </div>
        ) : (
          <textarea
            id={`${id}-in`}
            ref={field}
            autoFocus
            rows={quick ? 1 : 2}
            value={text}
            spellCheck={false}
            placeholder={quick ? s.quickAsk : s.placeholder}
            role="combobox"
            aria-expanded={rows.length > 0}
            aria-controls={`${id}-rows`}
            aria-activedescendant={rows[at] ? `${id}-${rows[at].id}` : undefined}
            onChange={(e) => {
              // GNOME keeps the letting go of the shortcut to itself, and the space bar goes on typing here.
              setText(quick && !e.target.value.trim() ? "" : e.target.value);
              setActive(0);
              setNote("");
              setFromClip(false);
            }}
            onPaste={(e) => {
              const list = [...e.clipboardData.files];
              if (!list.length) return;
              e.preventDefault();
              take(list);
            }}
            onKeyDown={keys}
            className={cn("block w-full resize-none bg-transparent leading-relaxed outline-none placeholder:text-subtle", quick ? "max-h-24 min-h-[52px] pt-3 text-[19px]" : "mt-4 max-h-56 text-[19px]", text.includes("\n") && "font-mono text-[14px]!")}
            style={{ fieldSizing: "content" } as React.CSSProperties}
          />
        )}
      </div>

      {quick && (
        <button type="button" aria-label={filled ? s.clear : s.paste} title={filled ? s.clear : s.paste} onClick={filled ? reset : paste} className="absolute top-[26px] right-[78px] inline-flex size-8 items-center justify-center rounded-sm text-muted hover:bg-surface-2 hover:text-ink">
          {filled ? <X size={17} aria-hidden /> : <ClipboardPaste size={17} aria-hidden />}
        </button>
      )}
      <div className={cn("flex min-h-9 flex-wrap items-center gap-x-1 gap-y-1 text-[13px]", quick ? (said || note || fromClip ? "-mt-3 px-3 pb-2" : "hidden") : "px-5 pt-1 pb-4")}>
        {said && <p role="status" className="mr-2 px-2 text-[14px] font-semibold">{said}</p>}
        {note && <p role="status" className="px-2 font-semibold text-ok">{note}</p>}
        {fromClip && !note && <p className="px-2 text-muted">{s.clip}</p>}
        <span className={cn("ml-auto flex gap-1", quick && "hidden")}>
          {filled ? (
            <NestButton onClick={reset}><X size={15} aria-hidden />{s.clear}</NestButton>
          ) : (
            <NestButton onClick={paste}><ClipboardPaste size={15} aria-hidden />{s.paste}</NestButton>
          )}
          {!filled && <NestButton onClick={pick}><FileUp size={15} aria-hidden />{s.pick}</NestButton>}
        </span>
      </div>

      {rows.length > 0 && (
        <ul id={`${id}-rows`} role="listbox" aria-label={said || s.search} className={cn("nest-rows border-t border-line", quick ? "max-h-[300px] overflow-auto p-2" : "p-3")}>
          {rows.map((r, i) => (
            <li
              key={r.id}
              id={`${id}-${r.id}`}
              role="option"
              aria-selected={i === at}
              data-cat={r.cat}
              style={{ ["--i" as string]: i }}
              onMouseDown={(e) => e.preventDefault()}
              onMouseMove={() => i !== at && setActive(i)}
              onClick={r.run}
              className={cn("nest-row flex cursor-pointer items-center gap-3 px-3 py-2", i === at ? "is-on bg-cat-tint" : "")}
            >
              {r.icon ?? <Emblem cat={r.cat} size={r.big ? 36 : 28} />}
              <span className={cn("min-w-0", r.big ? "flex-1" : "flex flex-1 items-baseline gap-2.5")}>
                <span className={cn("block truncate font-semibold", r.big ? "font-mono text-[22px] tracking-tight tabular-nums" : "shrink-0 text-[15px]")}>{r.title}</span>
                {r.sub && (i === at || r.big) && <span className="block truncate text-[13px] text-muted">{r.sub}</span>}
              </span>
              {r.big ? <Copy size={16} aria-label={s.copy} className="text-cat" /> : null}
              {i === at && <CornerDownLeft size={16} aria-hidden className="text-muted" />}
            </li>
          ))}
        </ul>
      )}
      </div>
    </div>
  );
}

const NestButton = (p: React.ComponentProps<"button">) => (
  <button type="button" {...p} className="inline-flex h-8 items-center gap-1.5 rounded-sm px-2.5 font-medium text-muted hover:bg-surface-2 hover:text-ink" />
);
