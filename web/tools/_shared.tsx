"use client";

import { useLang } from "@/components/providers/lang";
import { Panel } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Eraser } from "lucide-react";

/** Two-pane text in → text out layout used by the encoders and converters. */
export function TextInOut({
  id,
  input,
  setInput,
  output,
  error,
  placeholder,
  mono = true,
  extra,
}: {
  id: string;
  input: string;
  setInput: (v: string) => void;
  output: string;
  error?: string | null;
  placeholder?: string;
  mono?: boolean;
  extra?: React.ReactNode;
}) {
  const { t } = useLang();
  const area = `block h-[240px] w-full resize-y bg-surface p-4 text-ink outline-none placeholder:text-subtle lg:h-[360px] ${mono ? "code-area" : "text-base leading-relaxed"}`;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel
        title={t.ui.input}
        titleFor={id}
        actions={
          <Button variant="ghost" size="sm" onClick={() => setInput("")} disabled={!input}>
            <Eraser size={16} aria-hidden />
            {t.ui.clear}
          </Button>
        }
      >
        <textarea id={id} value={input} onChange={(e) => setInput(e.target.value)} spellCheck={false} placeholder={placeholder} aria-invalid={!!error} className={area} />
      </Panel>
      <Panel kind="output" title={t.ui.output} meta={extra} actions={<CopyButton size="sm" text={error ? "" : output} />}>
        {error ? (
          <p role="alert" className="p-4 text-sm font-medium text-err">{error}</p>
        ) : (
          <output htmlFor={id} className={`${area} overflow-auto break-all whitespace-pre-wrap ${output ? "" : "text-subtle"}`}>{output || t.ui.empty}</output>
        )}
      </Panel>
    </div>
  );
}

export const nf = (lang: string, max = 2) => new Intl.NumberFormat(lang, { maximumFractionDigits: max });

export { parseNum } from "@/lib/number";
