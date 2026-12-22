"use client";

import { useId, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { cn } from "@/lib/utils";

/** File drop area. Keyboard: the whole area is a labelled button that opens the file picker. */
export function Dropzone({ accept, multiple = true, onFiles, hint, compact = false }: { accept?: string; multiple?: boolean; onFiles: (files: File[]) => void; hint?: React.ReactNode; compact?: boolean }) {
  const { t } = useLang();
  const ref = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const id = useId();
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const files = Array.from(e.dataTransfer.files);
        if (files.length) onFiles(multiple ? files : files.slice(0, 1));
      }}
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-md border-2 border-dashed text-center transition-colors",
        compact ? "px-4 py-6" : "px-6 py-12",
        over ? "border-cat bg-cat-tint" : "border-line-strong bg-surface hover:border-cat",
      )}
    >
      {!compact && (
        <span className="inline-flex size-12 items-center justify-center rounded-[14px_0_14px_14px] bg-cat-tint text-cat">
          <Upload size={22} aria-hidden />
        </span>
      )}
      <p className="text-[15px]">
        {t.ui.dropHere}{" "}
        <button type="button" onClick={() => ref.current?.click()} className="font-semibold text-cat underline underline-offset-4 hover:no-underline">
          {t.ui.browse}
        </button>
      </p>
      {hint && <p id={`${id}-hint`} className="text-[13px] text-muted">{hint}</p>}
      <input
        ref={ref}
        type="file"
        accept={accept}
        multiple={multiple}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length) onFiles(files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
