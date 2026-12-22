"use client";

import { Bird } from "./bird";

/**
 * The plumari mark. It was a feather until December 2026 and is now the bird (see bird.tsx);
 * the name stays so that every place that shows the mark keeps working.
 */
export function Feather(props: { size?: number; className?: string; decorative?: boolean; mono?: boolean }) {
  return <Bird {...props} />;
}
