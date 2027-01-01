/**
 * Ready-made settings for places people send pictures to. Checked on 2026-12-31:
 * - Discord: 20 MB per file without Nitro (support.discord.com, article 25444343291031).
 * - WhatsApp: makes photos about 1600 pixels on the long side, in HD about 4096. Measured by others, Meta gives no numbers.
 * - Instagram: shows posts 1080 pixels wide.
 * - E-mail: no fixed limit, small enough to put several photos into one message.
 */
export const GOALS = ["discord", "whatsapp", "whatsapp-hd", "instagram", "mail"] as const;
export type Goal = (typeof GOALS)[number];
export type Fit = { fmt: "keep" | "image/jpeg"; q: number; resize: "none" | "side" | "maxw"; size: string; maxBytes: number };

export const FITS: Record<Goal, Fit> = {
  discord: { fmt: "keep", q: 0.85, resize: "none", size: "", maxBytes: 20_000_000 },
  whatsapp: { fmt: "image/jpeg", q: 0.85, resize: "side", size: "1600", maxBytes: 0 },
  "whatsapp-hd": { fmt: "image/jpeg", q: 0.9, resize: "side", size: "4096", maxBytes: 0 },
  instagram: { fmt: "image/jpeg", q: 0.9, resize: "maxw", size: "1080", maxBytes: 0 },
  mail: { fmt: "image/jpeg", q: 0.8, resize: "side", size: "2000", maxBytes: 0 },
};

type Try = { type: string; q: number; scale: number };
/**
 * Encodes again until the picture is small enough. First what nobody sees (PNG becomes WebP, or JPG where the
 * device cannot write WebP and nothing is see-through), then a lower quality, and only then fewer pixels. Returns the smallest try when even that is too large.
 */
export async function shrinkTo(first: Blob, start: Try, max: number, encode: (t: Try) => Promise<Blob>, opaque: () => boolean) {
  let out = first;
  let t = start;
  const go = async (next: Try) => {
    const b = await encode(next);
    // A device that cannot write a format answers with PNG.
    if (b.size < out.size) [out, t] = [b, { ...next, type: b.type }];
  };
  if (out.size > max && t.type === "image/png") await go({ ...t, type: "image/webp", q: 0.9 });
  if (out.size > max && t.type === "image/png" && opaque()) await go({ ...t, type: "image/jpeg", q: 0.9 });
  for (const q of [0.75, 0.6]) if (out.size > max && t.type !== "image/png") await go({ ...t, q });
  for (let i = 0; i < 6 && out.size > max; i++) await go({ ...t, scale: t.scale * Math.min(0.9, Math.sqrt(max / out.size) * 0.95) });
  return { blob: out, scale: t.scale };
}
