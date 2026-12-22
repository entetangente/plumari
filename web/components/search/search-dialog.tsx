"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Dialog } from "radix-ui";
import { Search } from "lucide-react";
import { ToolSearch } from "./tool-search";
import { useLang } from "@/components/providers/lang";
import { cn } from "@/lib/utils";
import { getCommands, formatKeys, SINGLE_KEYS, useCommandsVersion } from "@/platform/commands";
import { readPref } from "@/platform/prefs";
import { PS } from "@/platform/strings";

/** Header search: a field-like trigger on desktop, an icon on mobile, ⌘K / Ctrl+K anywhere. */
export function SearchDialog({ compact = false }: { compact?: boolean }) {
  const { t, lang } = useLang();
  const [open, setOpen] = useState(false);
  useCommandsVersion();
  const cmds = open ? getCommands().filter((c, i, a) => a.findIndex((x) => x.label === c.label) === i) : [];
  const mac = useSyncExternalStore(
    () => () => {},
    () => /Mac|iPhone|iPad/.test(navigator.platform),
    () => false,
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === "/" && readPref(SINGLE_KEYS, true) && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || (e.target as HTMLElement)?.isContentEditable)) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        {compact ? (
          <button aria-label={t.search.open} className="inline-flex size-11 items-center justify-center rounded-sm text-ink hover:bg-surface-2">
            <Search size={20} />
          </button>
        ) : (
          <button className="flex h-10 w-full max-w-[340px] items-center gap-2 rounded-[10px] border border-line bg-bg px-3 text-left text-sm text-muted transition-colors hover:border-line-strong">
            <Search size={16} aria-hidden />
            <span className="flex-1">{t.search.short}</span>
            <kbd className="rounded-[5px] border border-line bg-surface px-1.5 py-0.5 font-mono text-[11px] text-muted">{mac ? "⌘K" : "Ctrl K"}</kbd>
          </button>
        )}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay-fade fixed inset-0 z-50 bg-[#0b0918]/45 backdrop-blur-[2px]" />
        <Dialog.Content
          className={cn(
            "dialog-pop fixed left-1/2 top-0 z-50 w-full -translate-x-1/2 overflow-hidden border-line bg-surface shadow-lg outline-none",
            "max-sm:h-dvh sm:top-[12vh] sm:w-[min(640px,calc(100vw-32px))] sm:rounded-lg sm:border",
          )}
        >
          <Dialog.Title className="sr-only">{t.search.label}</Dialog.Title>
          <Dialog.Description className="sr-only">{t.search.placeholder}</Dialog.Description>
          <ToolSearch variant="dialog" autoFocus onPick={() => setOpen(false)} />
          {cmds.length > 0 && (
            <div className="max-h-[40vh] overflow-auto border-t border-line p-2">
              <p className="px-2 pt-1 pb-1.5 text-[13px] font-semibold text-muted">{PS[lang].actions}</p>
              <ul>
                {cmds.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        setTimeout(c.run, 0);
                      }}
                      className="flex h-10 w-full items-center gap-3 rounded-sm px-2 text-left text-[15px] hover:bg-surface-2 focus-visible:bg-surface-2"
                    >
                      <span className="flex-1 truncate">{c.label}</span>
                      {c.keys && <kbd className="rounded-[5px] border border-line bg-surface px-1.5 py-0.5 font-mono text-[11px] text-muted">{formatKeys(c.keys, mac)}</kbd>}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Dialog.Close className="absolute right-2 top-2 inline-flex h-10 items-center rounded-sm px-3 text-sm text-muted hover:bg-surface-2 sm:hidden">{t.nav.close}</Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
