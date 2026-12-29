import { css, dot, hex, mix, noise, type Ctx, type Light, type Rgb } from "./paint.ts";
import type { Recipe } from "./recipe.ts";

type Coat = Record<"fur" | "stripe" | "cream" | "eye", string> & { patch?: readonly [string, string]; mask?: string };
const COAT: Record<Recipe["cat"]["coat"], Coat> = {
  orange: { fur: "#f09a48", stripe: "#cc6c2b", cream: "#fff1dc", eye: "#5c8f4a" },
  black: { fur: "#4a4558", stripe: "#383445", cream: "#6a6478", eye: "#f2c14e" },
  white: { fur: "#f6f1ea", stripe: "#dcd3cb", cream: "#ffffff", eye: "#5f9fd6" },
  gray: { fur: "#9aa3b2", stripe: "#717a8c", cream: "#eef0f3", eye: "#e0b04a" },
  calico: { fur: "#fbf3e8", stripe: "#e9dccb", cream: "#ffffff", eye: "#6d9a52", patch: ["#e88f42", "#4b4250"] },
  siamese: { fur: "#efe2cf", stripe: "#dccab2", cream: "#f8efe2", eye: "#4f8fd0", mask: "#6b5149" },
};

// f fur, s stripe, c cream, p pink, d shaded fur, e eye. All face right.
const HEAD = [
  ".f....f.",
  ".pf..fp.",
  ".ffssff.",
  "ffffffff",
  "fffeffef",
  "fffeffef",
  "ffffcpcc",
  ".ffffcc.",
];
const WALK = [
  "..ffsffsffsf..",
  ".fffsffsffsfff",
  "ffffsffsffffff",
  "ffffffffffffff",
  "ddffffffffffd.",
  ".ddddcccccdd..",
];
const SIT = [
  "...fffff..",
  "..fffffcf.",
  "..fsfffcc.",
  ".fffsffccf",
  ".fsfffffcf",
  "fffsffffff",
  "fffffffffd",
  "dffffffdff",
  ".dffffcdcc",
];
const SLEEP = [
  "....ffsffsf....",
  "..ffsffsffsff..",
  ".fffsffsffsfff.",
  "ffffffsffffffff",
  "fffffffffffffff",
  "fffffffffffffff",
  "dffffffffffffff",
  ".ddffffffffffd.",
];
// Rows under FLOOR leave room for a paw that reaches downhill.
const W = 40, H = 32, LEFT = 12, MID = LEFT + 7, FLOOR = H - 6;

export interface Stop { x: number; rest: number }
/** `walked` is null while the cat rests; `happy` and `awake` count down in ticks. */
export interface Cat { x: number; facing: 1 | -1; walked: number | null; rest: number; goal: Stop | null; pace: number; next: number; happy: number; awake: number }
export function newCat(stops: readonly Stop[]): Cat { return { x: stops[0]!.x, facing: 1, walked: null, rest: stops[0]!.rest, goal: null, pace: 1, next: 1, happy: 0, awake: 0 }; }

/** One tick of strolling from stop to stop, unless someone petted or called the cat. */
export function stepCat(cat: Cat, stops: readonly Stop[]): void {
  if (cat.awake > 0) cat.awake--;
  if (cat.happy > 0) { cat.happy--; return; }
  if (cat.rest > 0) { cat.rest--; return; }
  if (!cat.goal) { cat.goal = stops[cat.next % stops.length]!; cat.next++; cat.pace = Math.abs(cat.goal.x - cat.x) > 60 ? 2 : 1; }
  const left = cat.goal.x - cat.x;
  if (Math.abs(left) <= cat.pace) { cat.x = cat.goal.x; cat.rest = cat.goal.rest; cat.goal = null; cat.walked = null; return; }
  cat.facing = left < 0 ? -1 : 1; cat.x += cat.facing * cat.pace; cat.walked = (cat.walked ?? 0) + cat.pace;
}
const SECOND = 8;
export function petCat(cat: Cat): void { cat.happy = 3 * SECOND; cat.awake = 20 * SECOND; cat.walked = null; }
export function callCat(cat: Cat, x: number): void { cat.goal = { x, rest: 4 * SECOND }; cat.pace = 6; cat.rest = 0; cat.happy = 0; cat.awake = 20 * SECOND; }

/** Draw the small cat standing on the hill line `ground`. */
export function paintCat(ctx: Ctx, cat: Cat, ground: (x: number) => number, coatName: Recipe["cat"]["coat"], light: Light, tick: number): void {
  const { x: cx, facing, walked, happy } = cat, coat = COAT[coatName], asleep = walked === null && !happy && !cat.awake && (light.hour < 5 || light.hour >= 20);
  // Keep the coat readable at night: only part of the scene's darkness applies.
  const tone = (value: string): Rgb => mix(hex(value), light.lit(hex(value)), .55);
  const fur = tone(coat.fur), dusk = (c: Rgb): Rgb => mix(c, [c[0] * .6, c[1] * .5, c[2] * .66], .5), ink = tone(coatName === "black" ? "#15121f" : "#4a2a22");
  const points = coat.mask ? tone(coat.mask) : fur, muzzle = coat.mask ? points : tone(coat.cream), patch = coat.patch?.map(tone);
  const paint: Record<string, Rgb> = { f: fur, s: tone(coat.stripe), c: tone(coat.cream), p: tone("#f2a0a0"), d: dusk(fur), e: coatName === "black" || coat.mask ? tone(coat.eye) : ink };
  // Only what touches the ground follows the hill; the head and a standing body stay level.
  const level = ground(cx), drop = (x: number) => Math.max(-3, Math.min(4, ground(Math.round(cx) + (Math.round(x) - MID) * facing) - level));
  const art: (Rgb | undefined)[] = [];
  const put = (x: number, y: number, color: Rgb) => { art[Math.round(y) * W + Math.round(x)] = color; };
  const stamp = (rows: readonly string[], left: number, top: number, color: (letter: string, x: number, y: number) => Rgb, flip = false) => rows.forEach((row, y) => [...row].forEach((letter, x) => { if (letter !== ".") put(left + (flip ? row.length - 1 - x : x), top + y, color(letter, x, y)); }));
  const coatAt = (letter: string, x: number, y: number): Rgb => patch && (letter === "f" || letter === "s") ? x > 6 && x < 12 && y < 4 ? patch[0]! : x < 4 && y < 5 ? patch[1]! : fur : paint[letter]!;
  // A resting cat gets drowsy in the evening; a walking one watches where it goes.
  const drowsy = walked === null && !cat.awake && light.hour >= 17.5 && tick % 48 < 24, blink = happy > 0 || tick % 37 < 1 || drowsy;
  const head = (left: number, top: number, shut: boolean, flip = false) => stamp(HEAD, left, top, (letter, x, y) =>
    letter === "e" ? shut ? y === 5 ? ink : coat.mask ? points : fur : paint.e! : y > 5 && letter === "c" ? muzzle : coat.mask && (y < 2 || (y > 3 && x > 2)) && letter === "f" ? points : patch && letter === "f" && y < 5 ? x > 4 ? patch[0]! : x < 3 && y < 3 ? patch[1]! : fur : paint[letter]!, flip);
  const tail = (x: number, y: number, length: number, bend: (t: number) => readonly [number, number]) => { for (let i = 0; i <= length; i++) { const t = i / length, [dx, dy] = bend(t), color = t > .8 ? muzzle : points; put(x + dx, y + dy, color); put(x + dx + 1, y + dy, color); } };

  if (walked !== null) {
    // A foot slides back exactly as fast as the body moves on, so it never skates.
    const cycle = walked / (cat.pace > 2 ? 16 : 8), bob = Math.floor(cycle * 2) % 2, top = FLOOR - 9 + bob;
    const leg = (hip: number, phase: number, color: Rgb) => {
      const t = (cycle + phase) % 1, reach = t < .5 ? 2 - t * 8 : -2 + (t - .5) * 8, lift = t < .5 ? 0 : t < .9 ? 1 : 0;
      const length = 4 + drop(hip + reach);
      for (let y = 0; y <= length - lift; y++) { const x = hip + reach * y / length; put(x, FLOOR - 4 + y, color); put(x + 1, FLOOR - 4 + y, color); }
    };
    leg(LEFT + 3, .5, dusk(points)); leg(LEFT + 11, .75, dusk(points));
    tail(LEFT, top + 1, 24, t => [-1 - t * 5 + t * t * 2, -t * 8 + Math.sin(tick / 4 + t * 3) * t * 1.6]);
    stamp(WALK, LEFT, top, coatAt);
    leg(LEFT + 1, 0, points); leg(LEFT + 9, .25, points);
    head(LEFT + 10, top - 5, blink);
  } else if (asleep) {
    const breath = tick % 32 < 16 ? 0 : 1;
    // A loaf is soft, so its body settles onto the slope.
    for (let x = 0; x < SLEEP[0]!.length; x++) stamp(SLEEP.slice(breath).map(row => row[x]!), LEFT + x, FLOOR - 7 + breath + drop(LEFT + x), (letter, _, y) => coatAt(letter, x, y));
    head(LEFT + 9, FLOOR - 8 + drop(LEFT + 13), true);
    // Tail curled round to the nose.
    tail(LEFT + 2, FLOOR, 24, t => [t * 9, drop(LEFT + 2 + t * 9) - Math.sin(t * Math.PI) * .6]);
  } else {
    const flick = Math.max(0, Math.sin(tick / 7)) * 2.4;
    tail(LEFT + 3, FLOOR, 16, t => [-t * 7, drop(LEFT + 3 - t * 7) - (t ** 2) * (1 + flick)]);
    stamp(SIT, LEFT + 2, FLOOR - 8, (letter, x, y) => patch && letter === "f" && x < 5 && y > 3 ? patch[0]! : paint[letter]!);
    for (let x = LEFT + 2; x < LEFT + 12; x++) for (let y = 1; y <= drop(x); y++) put(x, FLOOR + y, art[FLOOR * W + x] ?? fur);
    // It looks back over its shoulder now and then.
    const back = !happy && Math.floor(tick / 22) % 4 === 2;
    head(LEFT + (back ? 2 : 4), FLOOR - 15 + (tick % 28 < 14 ? 0 : 1), blink, back);
  }

  const base = level - (happy > 16 ? [2, 4, 4, 2][happy % 4]! : 0), edge = css(mix(ink, fur, .18));
  const plot = (color: string, x: number, y: number) => dot(ctx, color, Math.round(cx) + (x - MID) * facing, base + y - FLOOR);
  const shadow = `rgb(20 30 50 / ${.12 + light.day * .12})`;
  for (let x = LEFT - 1; x < LEFT + 17; x++) dot(ctx, shadow, Math.round(cx) + (x - MID) * facing, level + drop(x) + 1);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const color = art[y * W + x];
    if (color) plot(css(color), x, y);
    else if (y <= FLOOR + drop(x) && ((x > 0 && art[y * W + x - 1]) || art[y * W + x + 1] || art[(y - 1) * W + x] || art[(y + 1) * W + x])) plot(edge, x, y);
  }
  if (asleep) for (let i = 0; i < Math.min(Math.floor(tick / 8) % 6, 3); i++) {
    const x = cx + facing * (12 + i * 4), y = base - 13 - i * 6, z = `rgb(232 236 255 / ${.9 - i * .2})`;
    dot(ctx, z, x, y, 3); dot(ctx, z, x + 1, y + 1); dot(ctx, z, x, y + 2, 3);
  }
}
