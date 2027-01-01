import { listen } from "@tauri-apps/api/event";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { EYE, WING, WING_SCALE } from "@/components/brand/bird-shape";
import { cheer, shown, windows } from "~/native";
import { OPENED } from "~/opened";

/**
 * The start: an egg rocks, the bird hatches from it, spreads its feathers, blinks and flies to its
 * place. Behind it the six family colours open like a wing, and the app appears inside.
 * It never holds anyone up: clicks and keys reach the app below, and the first one ends it.
 */
export const INTRO_MS = 2250;
export const REPLAY = "plumari:intro";
export type Box = { x: number; y: number; size: number };
type Colors = { bg: string; bird: string; wing: string[] };

const part = (t: number, from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)));
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
const inOut = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
const out = (p: number) => 1 - (1 - p) ** 3;
const over = (p: number, k = 1.9) => 1 + (k + 1) * (p - 1) ** 3 + k * (p - 1) ** 2;
const bump = (p: number) => Math.sin(Math.PI * p);

/** The tile of the emblems. beak 0 is still an egg, beak 1 is the bird's outline. */
function tile(c: CanvasRenderingContext2D, x: number, y: number, size: number, beak = 1) {
  const r = (size * mix(50, 34, Math.min(1, beak))) / 100;
  c.beginPath();
  c.roundRect(x, y, size, size, [r, (size * Math.max(0, mix(50, 0, beak))) / 100, r, r]);
}

/** One moment of the start, t in milliseconds. to is the place where the bird lands. */
export function drawIntro(c: CanvasRenderingContext2D, w: number, h: number, t: number, to: Box | null, col: Colors) {
  const size0 = Math.min(168, h * 0.24);
  const cx = w / 2;
  const cy = h * 0.46;
  c.clearRect(0, 0, w, h);
  c.fillStyle = col.bg;
  c.fillRect(0, 0, w, h);

  // The wing opens: six bands in the family colours, and the app in the middle.
  const full = Math.hypot(w, h) * 1.45;
  for (let i = 0; i <= WING.length; i++) {
    const p = part(t, 1330 + i * 48, 1960 + i * 48);
    if (!p) continue;
    const s = mix(size0 * 0.5, full, p ** 2.6);
    if (i === WING.length) c.globalCompositeOperation = "destination-out";
    c.fillStyle = col.wing[i] ?? "#000";
    tile(c, cx - s / 2, cy - s / 2, s);
    c.fill();
  }
  c.globalCompositeOperation = "source-over";

  const born = part(t, 0, 340);
  const rock = part(t, 330, 700);
  const beak = over(part(t, 640, 860), 2.6);
  const crouch = bump(part(t, 1180, 1400));
  const fly = inOut(part(t, 1300, 2050));
  const land = to ?? { x: cx - size0 / 2, y: cy - size0 / 2, size: size0 };
  const size = mix(size0, land.size, fly) * (born ? over(born) : 0);
  const [tx, ty] = [land.x + land.size / 2, land.y + land.size / 2];
  const [mx, my] = [mix(cx, tx, 0.42), Math.min(cy, ty) - h * 0.05]; // the arc goes up first
  const q = (a: number, m: number, b: number) => (1 - fly) ** 2 * a + 2 * (1 - fly) * fly * m + fly ** 2 * b;
  const hatch = bump(part(t, 640, 900));
  const x = q(cx, mx, tx);
  const y = q(cy, my, ty) - hatch * size0 * 0.16;

  if (t < 1330) {
    c.fillStyle = "#0b0918";
    c.globalAlpha = 0.13 * born * (1 - hatch * 0.5) * (1 - part(t, 1250, 1330));
    c.beginPath();
    c.ellipse(cx, cy + size0 * 0.6, size0 * 0.36 * born * (1 - hatch * 0.25), size0 * 0.045, 0, 0, 7);
    c.fill();
    c.globalAlpha = 1;
  }

  const squash = 1 - 0.13 * crouch - 0.1 * bump(part(t, 860, 1000)) + 0.07 * bump(part(fly, 0.1, 0.8));
  c.save();
  c.translate(x, y + size / 2);
  c.rotate(Math.sin(rock * Math.PI * 4) * 0.16 * (1 - rock * 0.3) - bump(fly) * 0.24);
  c.scale((2 - squash) * (size / 100), squash * (size / 100));
  c.translate(-50, -100);
  tile(c, 0, 0, 100, t < 640 ? 0 : beak);
  c.fillStyle = col.bird;
  c.fill();
  c.clip();
  // Feathers unfold one after the other, then beat twice on the way.
  WING_SCALE.forEach((s, i) => {
    const p = part(t, 800 + (5 - i) * 44, 1080 + (5 - i) * 44);
    if (!p) return;
    const beat = 1 - 0.17 * Math.sin(Math.max(0, part(fly, 0.02, 0.96)) * Math.PI * 4 - i * 0.22) * bump(fly);
    const f = 100 * s * over(p, 2.2) * beat;
    c.fillStyle = col.wing[i];
    tile(c, 0, 100 - f, f);
    c.fill();
  });
  const look = part(t, 1080, 1180);
  const wake = over(part(t, 900, 1040), 2.4);
  const open = Math.max(0.08, 1 - bump(part(t, 1090, 1230)));
  if (t > 900) {
    c.fillStyle = "#fff";
    c.beginPath();
    c.ellipse(EYE.cx + look * 1.6 * (1 - fly), EYE.cy, EYE.r * wake, EYE.r * wake * open, 0, 0, 7);
    c.fill();
  }
  c.restore();
}

export function introColors(): Colors {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string) => css.getPropertyValue(n).trim();
  return { bg: v("--bg"), bird: v("--bird"), wing: WING.map((c) => v(`--s-${c}`)) };
}

export function Intro() {
  const [run, setRun] = useState(1);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const again = () => setRun((n) => Math.abs(n) + 1);
    window.addEventListener(REPLAY, again);
    const started = windows ? listen("started-again", again) : null;
    return () => {
      window.removeEventListener(REPLAY, again);
      void started?.then((off) => off());
    };
  }, []);
  useLayoutEffect(() => {
    const el = ref.current;
    const c = el?.getContext("2d");
    if (run < 0 || !el || !c) return;
    const html = document.documentElement;
    // On Windows the switch for motion is the one in the app: many people turn the system's effects off only for speed.
    const calm = html.dataset.motion === "less" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    const colors = introColors();
    const ratio = Math.min(2, devicePixelRatio || 1);
    let frame = 0;
    let start = 0;
    let over = false;
    html.dataset.intro = "on";
    const end = (quick: boolean) => {
      if (over) return;
      over = true;
      cancelAnimationFrame(frame);
      delete html.dataset.intro;
      if (!quick) return void (cheer("happy"), setRun((n) => -n));
      el.animate({ opacity: [1, 0] }, { duration: 160, fill: "forwards" }).finished.then(() => setRun((n) => -n), () => {});
    };
    const paint = (t: number) => {
      const w = innerWidth;
      const h = innerHeight;
      if (el.width !== Math.round(w * ratio) || el.height !== Math.round(h * ratio)) {
        el.width = Math.round(w * ratio);
        el.height = Math.round(h * ratio);
      }
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      const b = (document.querySelector(".welcome-bird svg, svg.welcome-bird") ?? document.querySelector(".nest-bird svg"))?.getBoundingClientRect();
      drawIntro(c, w, h, t, b ? { x: b.x, y: b.y, size: b.width } : null, colors);
    };
    const step = (now: number) => {
      start ||= now;
      const t = now - start;
      if (t >= INTRO_MS) return end(false);
      paint(t);
      frame = requestAnimationFrame(step);
    };
    const skip = () => end(true);
    paint(calm ? 1080 : 0);
    let late: ReturnType<typeof setTimeout> | undefined;
    // A window that is not on screen gets no frames. The app must never stay covered.
    void shown.then(() => {
      if (over) return;
      frame = requestAnimationFrame(calm ? () => end(true) : step);
      late = setTimeout(skip, INTRO_MS + 1500);
    });
    window.addEventListener("pointerdown", skip, true);
    window.addEventListener("keydown", skip, true);
    // Whoever comes with a file wants to get to it.
    window.addEventListener(OPENED, skip);
    return () => {
      over = true;
      cancelAnimationFrame(frame);
      clearTimeout(late);
      delete html.dataset.intro;
      window.removeEventListener("pointerdown", skip, true);
      window.removeEventListener("keydown", skip, true);
      window.removeEventListener(OPENED, skip);
    };
  }, [run]);
  return run > 0 ? <canvas ref={ref} key={run} aria-hidden className="pointer-events-none fixed inset-0 z-[100] size-full" /> : null;
}
