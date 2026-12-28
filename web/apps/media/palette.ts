/**
 * The colours that stand for a picture best. gifenc's own search compares every shade with every other one, which
 * takes a tenth of a second and more for a single picture of a film. This one cuts the space of colours in two, again
 * and again, where the colours lie furthest apart (after Wu). That takes a few milliseconds and comes closer to the original.
 */
export function palette(rgba: Uint8Array | Uint8ClampedArray, max = 256): number[][] {
  const count = new Uint32Array(65536), sum = new Float64Array(65536 * 3);
  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2], k = ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
    count[k]++;
    sum[k * 3] += r;
    sum[k * 3 + 1] += g;
    sum[k * 3 + 2] += b;
  }
  const keys: number[] = [];
  for (let k = 0; k < 65536; k++) if (count[k]) keys.push(k);
  const n = keys.length, bins = Uint32Array.from(keys), spare = new Uint32Array(n);
  type Box = { from: number; to: number; gain: number; axis: number; at: number };
  const level = (k: number, axis: number) => (axis === 0 ? k >> 11 : axis === 1 ? (k >> 5) & 63 : k & 31);
  const N = new Float64Array(64), S = new Float64Array(192);

  /** The best place to cut a group, and how much closer the colours come to their middle by it. */
  const box = (from: number, to: number): Box => {
    const best: Box = { from, to, gain: 0, axis: 0, at: 0 };
    if (to - from < 2) return best;
    for (let axis = 0; axis < 3; axis++) {
      N.fill(0);
      S.fill(0);
      let n = 0, r = 0, g = 0, b = 0;
      for (let i = from; i < to; i++) {
        const k = bins[i], l = level(k, axis);
        N[l] += count[k]; S[l * 3] += sum[k * 3]; S[l * 3 + 1] += sum[k * 3 + 1]; S[l * 3 + 2] += sum[k * 3 + 2];
        n += count[k]; r += sum[k * 3]; g += sum[k * 3 + 1]; b += sum[k * 3 + 2];
      }
      const whole = (r * r + g * g + b * b) / n;
      let m = 0, x = 0, y = 0, z = 0;
      for (let l = 0; l < 63; l++) {
        if (!N[l]) continue;
        m += N[l]; x += S[l * 3]; y += S[l * 3 + 1]; z += S[l * 3 + 2];
        if (m >= n) break;
        const gain = (x * x + y * y + z * z) / m + ((r - x) ** 2 + (g - y) ** 2 + (b - z) ** 2) / (n - m) - whole;
        if (gain > best.gain) { best.gain = gain; best.axis = axis; best.at = l; }
      }
    }
    return best;
  };

  const boxes = [box(0, n)];
  while (boxes.length < max) {
    let w = 0;
    for (let i = 1; i < boxes.length; i++) if (boxes[i].gain > boxes[w].gain) w = i;
    const { from, to, gain, axis, at } = boxes[w];
    if (!(gain > 0)) break;
    let a = from, b = 0;
    for (let i = from; i < to; i++) if (level(bins[i], axis) <= at) bins[a++] = bins[i]; else spare[b++] = bins[i];
    bins.set(spare.subarray(0, b), a);
    boxes[w] = box(from, a);
    boxes.push(box(a, to));
  }
  return boxes.map(({ from, to }) => {
    let n = 0, r = 0, g = 0, b = 0;
    for (let i = from; i < to; i++) { const k = bins[i]; n += count[k]; r += sum[k * 3]; g += sum[k * 3 + 1]; b += sum[k * 3 + 2]; }
    return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
  });
}
