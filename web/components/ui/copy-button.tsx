"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button, type ButtonProps } from "./button";
import { copyText } from "@/lib/utils";
import { useLang } from "@/components/providers/lang";

/** Copies text, swaps its label to "Copied" for 1.6 s and announces it to screen readers. */
export function CopyButton({ text, label, variant = "primary", size = "md", iconOnly = false, ...rest }: { text: string | (() => string); label?: string; iconOnly?: boolean } & Omit<ButtonProps, "onClick">) {
  const { t } = useLang();
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const value = typeof text === "function" ? undefined : text;
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={value === ""}
      aria-label={iconOnly ? (label ?? t.ui.copy) : undefined}
      onClick={async () => {
        const v = typeof text === "function" ? text() : text;
        if (!(await copyText(v))) return;
        setDone(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setDone(false), 1600);
      }}
      {...rest}
    >
      {done ? <Check size={16} className="pop-in" /> : <Copy size={16} />}
      {!iconOnly && <span>{done ? t.ui.copied : (label ?? t.ui.copy)}</span>}
      <span className="sr-only" aria-live="polite">
        {done ? t.ui.copied : ""}
      </span>
    </Button>
  );
}
