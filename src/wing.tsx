import { useState, type CSSProperties } from "react";
import Link from "next/link";
import { useLang } from "@/components/providers/lang";
import { Emblem } from "@/components/brand/emblem";
import { CATEGORIES, toolHref, type CatId } from "@/lib/catalog";
import { placeDesc, placeName, placesInCat } from "~/places";
import { S, family } from "~/strings";

/** As tall as the feather with the most tools needs, in two columns. */
const ROWS = Math.max(...CATEGORIES.map((c) => Math.ceil(placesInCat(c.id).length / 2)));

/** All tools as a wing: feathers side by side, folded until you point at one. */
export function Wing({ onFeather }: { onFeather?: (c: CatId | null) => void }) {
  const { lang } = useLang();
  const [open, setOpen] = useState<CatId | null>(null);
  const spread = (c: CatId) => {
    setOpen(c);
    onFeather?.(c);
  };
  return (
    <section aria-label={S[lang].tools} data-spread={open ? "" : undefined} className="wing" style={{ "--rows": ROWS } as CSSProperties} onMouseLeave={() => onFeather?.(null)}>
      {CATEGORIES.map((c, i) => {
        const on = open === c.id;
        const places = placesInCat(c.id);
        const only = places.length === 1 ? places[0] : null;
        return (
          <div key={c.id} data-cat={c.id} data-open={on || undefined} style={{ zIndex: CATEGORIES.length - i }} className="wing-feather" onMouseEnter={() => spread(c.id)}>
            {only ? (
              <Link href={toolHref(lang, only)} onFocus={() => spread(c.id)} className="wing-name">
                <Emblem cat={c.id} size={on ? 30 : 34} variant="line" />
                <span>{family(c.id, lang)}</span>
              </Link>
            ) : (
              <button type="button" aria-expanded={on} onClick={() => spread(c.id)} onFocus={() => spread(c.id)} className="wing-name">
                <Emblem cat={c.id} size={on ? 30 : 34} variant="line" />
                <span>{family(c.id, lang)}</span>
              </button>
            )}
            {only ? (
              <Link href={toolHref(lang, only)} tabIndex={-1} inert={!on} className="wing-tools wing-only">{placeDesc(only, lang)}</Link>
            ) : (
              <ul className="wing-tools" inert={!on}>
                {places.map((t) => (
                  <li key={t.id}><Link href={toolHref(lang, t)} title={placeDesc(t, lang)} className="wing-tool">{placeName(t, lang)}</Link></li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </section>
  );
}
