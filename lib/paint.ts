export type Rgb = readonly [number, number, number];
export type Ctx = CanvasRenderingContext2D;

export const hex = (value: string): Rgb => [parseInt(value.slice(1, 3), 16), parseInt(value.slice(3, 5), 16), parseInt(value.slice(5, 7), 16)];
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const css = (c: Rgb): string => `rgb(${Math.round(c[0])} ${Math.round(c[1])} ${Math.round(c[2])})`;
export const ramp = (from: number, to: number, value: number): number => Math.min(1, Math.max(0, (value - from) / (to - from)));
/** Stable pseudo-random value in 0..1, so resizing never reshuffles a scene. */
export function noise(n: number): number { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }
export function sheet(w: number, h: number): Ctx {
  const canvas = document.createElement("canvas"); canvas.width = Math.max(1, Math.round(w)); canvas.height = Math.max(1, Math.round(h));
  return canvas.getContext("2d")!;
}
export function dot(ctx: Ctx, color: string, x: number, y: number, w = 1, h = 1): void { ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), w, h); }

export type Sky = readonly [top: Rgb, middle: Rgb, horizon: Rgb];
type Key = readonly [hour: number, sky: Sky | null, light: Rgb];
const sky = (top: string, middle: string, horizon: string): Sky => [hex(top), hex(middle), hex(horizon)];
const NIGHT = sky("#0b1030", "#1b2150", "#34356b"), MOONLIGHT: Rgb = [.36, .42, .74], SUN: Rgb = [1, 1, 1];
// Fixed local clock hours, not astronomical sunrise and sunset. A null sky is
// the recipe's own midday sky.
const KEYS: readonly Key[] = [
  [0, NIGHT, MOONLIGHT],
  [4.5, sky("#10153a", "#262659", "#4a4278"), [.4, .43, .74]],
  [6, sky("#3d3a78", "#b86a90", "#ffb583"), [.86, .7, .78]],
  [7, sky("#5b76b8", "#e3a3a4", "#ffd9a0"), [1, .87, .82]],
  [8.5, null, SUN],
  [16, null, SUN],
  [17.5, sky("#5a6fae", "#dc9a92", "#ffc27a"), [1, .86, .74]],
  [18.7, sky("#453070", "#d0587a", "#ff9e58"), [.94, .66, .64]],
  [20, sky("#1f1d50", "#553775", "#a4557c"), [.54, .46, .7]],
  [21.5, NIGHT, MOONLIGHT],
  [24, NIGHT, MOONLIGHT],
];
export interface Light { hour: number; sky: Sky; day: number; lit: (color: Rgb) => Rgb }
export function lightAt(hour: number, midday: Sky): Light {
  const next = Math.max(1, KEYS.findIndex(([at]) => at > hour));
  const [start, from, a] = KEYS[next - 1]!, [end, to, b] = KEYS[next]!;
  const t = (hour - start) / (end - start), left = from ?? midday, right = to ?? midday, light = mix(a, b, t);
  return {
    hour, sky: [mix(left[0], right[0], t), mix(left[1], right[1], t), mix(left[2], right[2], t)],
    day: Math.min(ramp(5, 8, hour), 1 - ramp(17.5, 20.5, hour)),
    lit: c => [c[0] * light[0], c[1] * light[1], c[2] * light[2]],
  };
}

/** Overlapping cel-shaded puffs: anime cumulus, and also tree crowns. */
export function puffs(w: number, h: number, seed: number, tones: readonly [light: string, base: string, shade: string], flat = true): HTMLCanvasElement {
  const ctx = sheet(w, h), count = Math.max(6, Math.round(w / 5));
  const lobes = Array.from({ length: count }, (_, i) => {
    const across = (i + .5) / count * 2 - 1, up = noise(seed + i * 3.1), arch = Math.sqrt(1 - across * across * .92);
    const r = h * (.16 + .15 * arch) * (.8 + noise(seed + i) * .5);
    return { x: w / 2 + across * (w / 2 - r), y: flat ? h - r * .55 - up * up * arch * (h - r * 1.6) : h / 2 + (up * 2 - 1) * arch * (h / 2 - r), r };
  }).sort((a, b) => a.y - b.y);
  if (flat) lobes.unshift({ x: w * .5, y: h * .52, r: h * .46 });
  for (const { x, y, r } of lobes) for (let py = Math.floor(y - r); py <= y + r && py < h; py++) for (let px = Math.floor(x - r); px <= x + r; px++) {
    const dx = (px - x) / r, dy = (py - y) / r;
    if (dx * dx + dy * dy > 1) continue;
    const lit = -dx * .5 - dy * .85 + ((px + py) % 2) * .1;
    dot(ctx, tones[lit > .32 ? 0 : lit > -.3 ? 1 : 2]!, px, py);
  }
  return ctx.canvas;
}
