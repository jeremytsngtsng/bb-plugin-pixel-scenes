import type { Avatar } from "./avatars.ts";
import { css, dot, hex, mix, type Ctx, type Light, type Rgb } from "./paint.ts";

// f coat, s marking, c belly, d shaded coat, p pink, e eye, n nose, b accent,
// g dark glass. All art faces right.
type Art = readonly string[];
const HEAD: Record<Avatar["face"], Art> = {
  flat: [".ffssff.", "ffffffff", "fffeffef", "fffeffef", "ffffcpcc", ".ffffcc."],
  snout: [".ffssff..", "ffffffff.", "fffeffef.", "fffeffefc", "fffffcccn", ".ffffccc."],
  broad: [".fffffff.", "fffffffff", "fffeffeff", "fffeffeff", "ffffccccc", "ffffcncnc", ".fffcccc."],
  beak: [".fffff..", "fffffff.", "ffffeff.", "ffffefbbb", "fffffffbb", ".fffff.."],
  screen: ["fffffffff", "fgggggggf", "fggeggegf", "fggeggegf", "fgggggggf", "fffffffff"],
};
const BODY: Record<Avatar["body"], Art> = {
  slim: ["..ffsffsffsf..", ".fffsffsffsfff", "ffffsffsffffff", "ffffffffffffff", "ddffffffffffd.", ".ddddcccccdd.."],
  stout: ["...fffffffffff...", ".fffffffffffffff.", "fffffffffffffffff", "fffffffffffffffff", "fffffffffffffffff", "fffffffffffffffff", "dfffffffffffffffd", ".ddddcccccccddd.."],
  small: ["...fffff...", ".fffffffff.", "fffffffffff", "fffffffffff", "dfffffffccf", ".ddddccccd."],
  upright: [".ffffff.", "ffffcccf", "fffccccf", "fffccccf", "fffccccf", "dffccccf", ".dffccf."],
  bird: ["f....ffff..", "ff.ffffffff", "fffffffffff", "ffssssffffc", ".ffsssfffcc", "..ddffffcc."],
};
const SIT: Art = ["...fffff..", "..fffffcf.", "..fsfffcc.", ".fffsffccf", ".fsfffffcf", "fffsffffff", "fffffffffd", "dffffffdff", ".dffffcdcc"];
const LOAF: Art = ["....ffsffsf....", "..ffsffsffsff..", ".fffsffsffsfff.", "ffffffsffffffff", "fffffffffffffff", "fffffffffffffff", "dffffffffffffff", ".ddffffffffffd."];
// Where the head, tail and legs meet each body. `legs` holds hip columns, near then far.
const RIG: Record<Avatar["body"], { head: readonly [number, number]; tail: readonly [number, number]; legs: readonly number[]; leg: number }> = {
  slim: { head: [10, -3], tail: [0, 1], legs: [1, 9, 3, 11], leg: 4 }, stout: { head: [11, -3], tail: [0, 2], legs: [2, 11, 4, 13], leg: 3 },
  small: { head: [5, -4], tail: [0, 3], legs: [2, 7], leg: 2 }, upright: { head: [0, -6], tail: [0, 5], legs: [1, 5], leg: 3 }, bird: { head: [6, -5], tail: [0, 1], legs: [4, 7], leg: 2 },
};
const W = 48, H = 44, LEFT = 15, FLOOR = H - 9;

export const REACTIONS = ["love", "jump", "spin", "roll", "startle", "sing", "follow", "nap"] as const;
export type Reaction = (typeof REACTIONS)[number];
const LASTS: Record<Reaction, number> = { love: 22, jump: 14, spin: 14, roll: 26, startle: 7, sing: 28, follow: 48, nap: 40 };
/** `walked` is null while it rests, `lift` is its height above the ground, and `box` is where it was last drawn. */
export interface Animal {
  look: Avatar; x: number; facing: 1 | -1; walked: number | null; rest: number; goal: number | null; pace: number;
  mood: Reaction | null; left: number; last: Reaction | null; awake: number; lift: number; rise: number; drift: number; held: boolean; seed: number;
  box: { left: number; right: number; top: number; bottom: number };
}
export type Range = readonly [from: number, to: number];
export const pick = <T,>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)]!;
const within = (ranges: readonly Range[]): number => { const [from, to] = pick(ranges); return Math.round(from + Math.random() * (to - from)); };
/** A free spot: the best of a few tries, so a group spreads out. */
function spot(ranges: readonly Range[], others: readonly Animal[]): number {
  const room = (x: number) => Math.min(60, ...others.map(other => Math.abs((other.goal ?? other.x) - x)));
  return Array.from({ length: 12 }, () => within(ranges)).reduce((best, x) => room(x) > room(best) ? x : best);
}
export function newAnimal(look: Avatar, ranges: readonly Range[], others: readonly Animal[]): Animal {
  return { look, x: spot(others.length ? ranges : ranges.slice(-1), others), facing: Math.random() < .5 ? 1 : -1, walked: null, rest: 8 + Math.random() * 40, goal: null, pace: 1, mood: null, left: 0, last: null, awake: 0, lift: 0, rise: 0, drift: 0, held: false, seed: Math.floor(Math.random() * 90), box: { left: 0, right: 0, top: 0, bottom: 0 } };
}
const TICKS = 8;
/** One tick of wandering, or of whatever a poke set off. */
export function stepAnimal(animal: Animal, others: readonly Animal[], ranges: readonly Range[], width: number, pointer: number | null): void {
  if (animal.awake > 0) animal.awake--;
  if (animal.held || airborne(animal)) return;
  if (animal.mood) {
    const { mood } = animal; animal.left--;
    if (mood === "follow" && pointer !== null) { const gap = pointer - animal.x; if (Math.abs(gap) > 14) stride(animal, gap, 3); else animal.walked = null; }
    if (animal.left <= 0) { animal.mood = null; animal.walked = null; if (mood === "startle") callAnimal(animal, animal.x + (animal.x < width / 2 ? 1 : -1) * width * .4, width); else animal.rest = TICKS * 2; }
    return;
  }
  if (animal.rest > 0) { animal.rest--; return; }
  if (animal.goal === null) {
    // Mostly potter about on this side; cross the picture now and then.
    const near = ranges.filter(([from, to]) => animal.x >= from - 20 && animal.x <= to + 20);
    animal.goal = spot(near.length && Math.random() < .7 ? near : ranges, others.filter(other => other !== animal)); animal.pace = Math.abs(animal.goal - animal.x) > 60 ? 2 : 1;
  }
  const gap = animal.goal - animal.x;
  if (Math.abs(gap) <= animal.pace) { animal.x = animal.goal; animal.rest = TICKS * (2 + Math.random() * 9); animal.goal = null; animal.walked = null; return; }
  stride(animal, gap, animal.pace);
}
function stride(animal: Animal, gap: number, pace: number): void { animal.facing = gap < 0 ? -1 : 1; animal.x += animal.facing * pace; animal.walked = (animal.walked ?? 0) + pace; }
/** A poke never gets the same answer twice in a row. */
export function pokeAnimal(animal: Animal, choices: readonly Reaction[] = REACTIONS): Reaction {
  const mood = pick(choices.filter(choice => choice !== animal.last));
  Object.assign(animal, { mood, last: mood, left: LASTS[mood], awake: mood === "nap" ? 0 : 20 * TICKS, walked: null, goal: null });
  return mood;
}
export function callAnimal(animal: Animal, x: number, width: number): void { Object.assign(animal, { goal: Math.round(Math.min(width - 12, Math.max(12, x))), pace: 5, rest: 0, mood: null, awake: 20 * TICKS }); }
export const airborne = (animal: Animal): boolean => animal.lift > 0 || animal.rise !== 0;
/** Fall, bounce and slide after a drop or a toss. Runs at about 30 steps a second. Returns true on landing. */
export function fallAnimal(animal: Animal, width: number): boolean {
  animal.rise -= .42; animal.lift += animal.rise; animal.x += animal.drift;
  if (animal.x < 10 || animal.x > width - 10) { animal.x = Math.min(width - 10, Math.max(10, animal.x)); animal.drift *= -.6; }
  if (animal.lift > 0) return false;
  animal.lift = 0; animal.drift *= .5;
  if (animal.rise < -2.2) { animal.rise *= -.38; return false; }
  animal.rise = 0; animal.drift = 0; animal.x = Math.round(animal.x);
  return true;
}

/** Draw one character standing on the hill line `ground`. */
export function paintAnimal(ctx: Ctx, animal: Animal, ground: (x: number) => number, light: Light, tick: number): void {
  const { look, facing, mood, left } = animal, walked = animal.held ? null : animal.walked, { body, face } = look, rig = RIG[body], beat = tick + animal.seed, cx = Math.round(animal.x);
  const flying = animal.held || airborne(animal), hovering = look.gait === "float", bedtime = light.hour < 5 || light.hour >= 20;
  const asleep = !flying && (mood === "nap" || (walked === null && !mood && !animal.awake && bedtime));
  // Keep every coat readable at night: only part of the scene's darkness applies.
  const tone = (value: string): Rgb => mix(hex(value), light.lit(hex(value)), .55), dusk = (c: Rgb): Rgb => mix(c, [c[0] * .6, c[1] * .5, c[2] * .66], .5);
  const base = hex(look.coat), pale = (base[0] + base[1] + base[2]) / 3 > 100, coat = tone(look.coat), belly = tone(look.belly), marking = tone(look.marking), points = tone(look.points), accent = tone(look.accent);
  const ink = pale ? mix(tone("#3a2028"), dusk(coat), .18) : tone("#15121f"), eye = face === "screen" ? hex(look.eye) : tone(look.eye), gold = tone("#f5c542");
  const paint: Record<string, Rgb> = { f: coat, s: look.pattern === "stripes" ? marking : coat, c: belly, d: dusk(coat), p: tone("#f2a0a0"), e: eye, n: tone("#33242c"), b: accent, g: tone("#20283a") };
  // Paws follow the hill; the head and a standing body stay level.
  const level = ground(cx), mid = LEFT + Math.round(BODY[body][0]!.length / 2);
  const drop = (x: number) => flying || hovering ? 0 : Math.max(-3, Math.min(4, ground(cx + (Math.round(x) - mid) * facing) - level));
  const art = new Array<Rgb | undefined>(W * H).fill(undefined), put = (x: number, y: number, tint: Rgb) => { const at = Math.round(y) * W + Math.round(x); if (x >= 0 && x < W && y >= 0 && y < H) art[at] = tint; };
  const box = (x: number, y: number, w: number, h: number, tint: Rgb) => { for (let row = 0; row < h; row++) for (let at = 0; at < w; at++) put(x + at, y + row, tint); };
  const stamp = (rows: Art, x0: number, y0: number, tint: (letter: string, x: number, y: number) => Rgb, flip = false) => rows.forEach((row, y) => [...row].forEach((letter, x) => { if (letter !== ".") put(x0 + (flip ? row.length - 1 - x : x), y0 + y, tint(letter, x, y)); }));
  const onBody = (letter: string, x: number, y: number): Rgb => {
    if (letter !== "f" && letter !== "s") return paint[letter]!;
    if (look.pattern === "patches") return x > 6 && x < 12 && y < 4 ? marking : x < 4 && y < 5 ? (look.accent !== "#d8463c" && look.neck === "none" ? accent : marking) : coat;
    if (look.pattern === "spots") return (x * 5 + y * 7) % 11 < 1.5 && y < 5 ? marking : coat;
    if (look.pattern === "wool") return (x + (y % 2) * 2) % 4 === 0 ? marking : coat;
    if (look.pattern === "panels") return y === 0 || (letter === "f" && x === 2 && y > 1) ? marking : coat;
    return paint[letter]!;
  };

  const drowsy = walked === null && !animal.awake && !mood && light.hour >= 17.5 && beat % 48 < 24;
  const shut = asleep || mood === "love" || mood === "sing" || mood === "roll" || (!flying && beat % 37 < 1) || drowsy, wide = flying || mood === "startle";
  const head = (x0: number, y0: number, flip = false) => {
    const rows = HEAD[face], width = face === "snout" || face === "beak" ? 8 : rows[0]!.length, masked = look.pattern === "mask" || look.pattern === "wool", at = (x: number, w = 1) => x0 + (flip ? width - x - w : x);
    const ear = masked || look.points !== look.coat ? points : coat, inner = mix(ear, paint.p!, .7);
    if (look.ears === "pointed") for (const [x, side] of [[0, 1], [width - 3, -1]] as const) { box(at(x + 1), y0 - 2, 1, 1, ear); box(at(x, 3), y0 - 1, 3, 1, ear); box(at(side > 0 ? x + 1 : x + 1), y0 - 1, 1, 1, inner); }
    if (look.ears === "round") for (const x of [0, width - 3]) { box(at(x, 3), y0 - 1, 3, 2, ear); box(at(x + 1), y0 - 1, 1, 1, face === "flat" && body === "small" && look.emote === "note" ? eye : inner); }
    if (look.ears === "long") for (const x of [1, width - 3]) { box(at(x, 2), y0 - 6, 2, 7, ear); box(at(x + 1), y0 - 5, 1, 5, inner); }
    if (look.ears === "side") for (const x of [-2, width]) { box(at(x, 2), y0 + 1, 2, 2, ear); put(at(x < 0 ? x + 1 : x), y0 + 2, inner); }
    stamp(rows, x0, y0, (letter, x, y) => {
      if (letter === "e") return shut ? y === 3 ? face === "screen" ? eye : pale || masked ? paint.n! : belly : face === "screen" ? paint.g! : masked && look.pattern !== "wool" ? points : look.pattern === "wool" ? points : coat : eye;
      if (letter === "s") return look.pattern === "stripes" ? marking : masked ? coat : coat;
      if (look.pattern === "wool") return letter === "f" && y < 1 ? coat : letter === "p" ? paint.p! : letter === "f" || letter === "c" ? points : paint[letter]!;
      if (look.pattern === "mask" && letter === "f" && (face === "beak" || (x > 1 && y > 1))) return points;
      if (look.pattern === "patches" && letter === "f" && y < 4) return x > 4 ? marking : coat;
      if (look.pattern !== "mask" && look.points !== look.coat && look.ears === "round" && letter === "f" && x > 1 && x < 7 && (y === 2 || y === 3)) return points; // A panda's eye patches.
      return paint[letter]!;
    }, flip);
    // A coat this dark hides a dark eye, and eye patches need a light one.
    if (!shut && look.ears === "round" && look.points !== look.coat && face === "flat") for (const x of [3, 6]) put(at(x), y0 + 2, belly);
    if (wide && face !== "screen") for (const x of face === "beak" ? [4] : [3, 6]) put(at(x), y0 + 1, eye);
    if (look.ears === "floppy") { box(at(-1, 2), y0 + 1, 2, 5, marking); box(at(width - 2, 2), y0 - 1, 2, 2, marking); }
    if (look.extra === "horns") for (const x of [1, width - 2]) box(at(x), y0 - 2, 1, 2, tone("#efe2c4"));
    if (look.extra === "antlers") for (const x of [1, width - 3]) { box(at(x + 1), y0 - 5, 1, 5, tone("#8a6248")); box(at(x, 3), y0 - 4, 3, 1, tone("#8a6248")); put(at(x), y0 - 5, tone("#8a6248")); put(at(x + 2), y0 - 5, tone("#8a6248")); }
    if (look.extra === "antenna") { box(at(4), y0 - 3, 1, 3, paint.d!); box(at(4, 2), y0 - 5, 2, 2, beat % 16 < 8 ? hex(look.accent) : accent); }
    if (look.extra === "crown") { box(at(2, 5), y0 - 1, 5, 1, gold); for (const x of [2, 4, 6]) put(at(x), y0 - 2, gold); }
    if (look.extra === "hat") { box(at(0, 8), y0, 8, 1, dusk(accent)); box(at(2, 4), y0 - 3, 4, 3, accent); }
    if (look.extra === "flower") { box(at(0, 3), y0 - 1, 3, 1, accent); box(at(1), y0 - 2, 1, 3, accent); put(at(1), y0 - 1, gold); }
    if (look.extra === "leaf") { box(at(3, 4), y0 - 2, 4, 2, tone("#6aa84a")); put(at(2), y0 - 1, tone("#4c8038")); }
    if (look.extra === "glasses") { box(at(2, 6), y0 + 1, 6, 1, paint.n!); for (const x of [2, 4, 5, 7]) box(at(x), y0 + 2, 1, 2, paint.n!); box(at(2, 6), y0 + 4, 6, 1, paint.n!); }
  };
  const collar = (x0: number, y0: number) => {
    if (look.neck === "none") return;
    const under = y0 + HEAD[face].length; box(x0 + 1, under, 6, look.neck === "scarf" ? 2 : 1, accent);
    if (look.neck === "scarf") box(x0 + 1, under + 2, 2, 3, dusk(accent)); else if (look.neck === "bell") box(x0 + 4, under + 1, 2, 2, gold); else { box(x0 + 3, under - 1, 1, 3, accent); box(x0 + 6, under - 1, 1, 3, accent); }
  };
  const tail = (x0: number, y0: number, resting: boolean) => {
    const fur = body === "upright" ? coat : points;
    const sway = Math.sin(beat / 4) * 1.4, curve = (length: number, thick: number, bend: (t: number) => readonly [number, number], tip: Rgb) => { for (let i = 0; i <= length; i++) { const t = i / length, [dx, dy] = bend(t), size = thick > 2 ? Math.round(2 + Math.sin(t * Math.PI) * (thick - 2)) : thick; box(x0 + dx - (thick > 2 ? 1 : 0), y0 + dy, size, size, t > .78 ? tip : fur); } };
    const lying = (t: number) => drop(x0 - t * 7);
    if (look.tail === "long") curve(24, 2, resting ? t => [-t * 7, lying(t) - t * t * (1 + Math.max(0, Math.sin(beat / 7)) * 2.4)] : t => [-1 - t * 5 + t * t * 2, -t * 8 + Math.sin(beat / 4 + t * 3) * t * 1.6], look.pattern === "mask" ? fur : belly);
    else if (look.tail === "bushy") curve(18, 4, resting ? t => [-t * 8, lying(t) - 2 - t * t * 2] : t => [-1 - t * 8, -t * 1.5 + sway * t], belly);
    else if (look.tail === "curled") { for (const [dx, dy] of [[0, 0], [-1, -1], [-2, -2], [-2, -3], [-1, -4], [0, -4], [1, -3], [0, -2]] as const) put(x0 + dx, y0 + dy - (resting ? 1 : 0), dy < -2 && look.belly !== look.coat && body === "slim" ? belly : points); if (body === "slim") box(x0 - 2, y0 - 3, 3, 2, points); }
    else if (look.tail === "stub") box(x0 - 2, y0 - 1, 3, 3, look.pattern === "wool" || body === "small" ? belly : points);
    else if (look.tail === "tuft") curve(12, 1, t => [-1 - Math.sin(t * 2) - sway * t * .5, t * (resting ? 3 : 6)], marking);
  };
  const paw = look.points !== look.coat ? points : face === "beak" ? accent : coat, thick = body === "bird" ? 1 : 2;

  const headless = (rows: Art, x0: number, y0: number) => { for (let x = 0; x < rows[0]!.length; x++) stamp(rows.map(row => row[x]!), x0 + x, y0 + drop(x0 + x), (letter, _, y) => onBody(letter, x, y)); };
  const shuffle = look.gait === "hop" ? 0 : 1, cycle = (walked ?? 0) / (animal.pace > 2 || mood === "follow" ? 16 : 8);
  let hop = 0;
  if (walked !== null || flying || hovering || mood === "jump" || mood === "spin" || mood === "startle" || mood === "roll") {
    // Standing or moving. A foot slides back exactly as fast as the body moves on.
    const dangling = flying || hovering, leg = rig.leg, high = BODY[body].length, bob = walked !== null && shuffle ? Math.floor(cycle * 2) % 2 : 0, top = FLOOR - leg - high + 1 + bob;
    if (walked !== null && !shuffle) hop = Math.round(Math.abs(Math.sin(cycle * Math.PI * 1.5)) * 5);
    const limb = (hip: number, phase: number, tint: Rgb) => {
      const t = (cycle + phase) % 1, reach = dangling ? Math.sin(beat / 2 + phase * 6) * 1.2 : walked === null || !shuffle ? 0 : t < .5 ? 2 - t * 8 : -2 + (t - .5) * 8, lift = walked !== null && shuffle && t >= .5 && t < .9 ? 1 : 0;
      const length = dangling ? leg + 1 : Math.max(1, leg + drop(LEFT + hip + reach));
      for (let y = 0; y <= length - lift; y++) box(LEFT + hip + reach * y / length, FLOOR - leg + y, thick, 1, tint);
      if (body === "bird" || (body === "upright" && face === "beak")) box(LEFT + hip + reach, FLOOR - leg + length - lift, 3, 1, tint);
    };
    if (!hovering) rig.legs.slice(rig.legs.length / 2 >= 2 ? 2 : 1).forEach((hip, i) => limb(hip, rig.legs.length > 2 ? .5 + i * .25 : .5, dusk(paw)));
    tail(LEFT + rig.tail[0], top + rig.tail[1], false);
    stamp(BODY[body], LEFT, top, onBody);
    if (hovering) for (let x = 1; x < BODY[body][0]!.length - 1; x++) if ((x + Math.floor(beat / 3)) % 4 > 1) box(LEFT + x, top + high, 1, 2, coat);
    if (!hovering) rig.legs.slice(0, rig.legs.length / 2).forEach((hip, i) => limb(hip, i * .25, paw));
    if (body === "upright") { const swing = dangling ? -3 : walked === null ? 0 : Math.sin(cycle * Math.PI * 2) * 2, raised = mood === "jump" || dangling; for (let i = 0; i < 5; i++) box(LEFT + 2 + swing * i / 4, top + 1 + (raised ? -i : i), 2, 1, face === "beak" ? dusk(coat) : i > 3 ? paw : dusk(coat)); }
    collar(LEFT + rig.head[0], top + rig.head[1]); head(LEFT + rig.head[0], top + rig.head[1]);
  } else if (body === "slim") {
    if (asleep) {
      const breath = beat % 32 < 16 ? 0 : 1;
      headless(LOAF.slice(breath), LEFT, FLOOR - 7 + breath); head(LEFT + 9, FLOOR - 6 + drop(LEFT + 13));
      for (let i = 0; i < 9 && look.tail !== "none" && look.tail !== "stub"; i++) box(LEFT + 2 + i, FLOOR - (i > 2 && i < 7 ? 1 : 0) + drop(LEFT + 2 + i), 1, look.tail === "bushy" ? 2 : 1, i > 6 ? belly : points);
    } else {
      tail(LEFT + 3, look.tail === "long" || look.tail === "bushy" ? FLOOR : FLOOR - 2, true);
      stamp(SIT, LEFT + 2, FLOOR - 8, (letter, x, y) => look.pattern === "patches" && letter === "f" ? x < 5 && y > 3 ? marking : coat : look.pattern === "spots" && letter === "f" ? onBody("f", x, y) : paint[letter]!);
      for (let x = LEFT + 2; x < LEFT + 12; x++) for (let y = 1; y <= drop(x); y++) put(x, FLOOR + y, art[FLOOR * W + x] ?? coat);
      const back = !mood && Math.floor(beat / 22) % 4 === 2, nod = beat % 28 < 14 ? 0 : 1; // It looks back over its shoulder now and then.
      collar(LEFT + 4, FLOOR - 13 + nod); head(LEFT + (back ? 2 : 4), FLOOR - 13 + nod, back);
    }
  } else {
    // Everyone else settles straight down onto the slope.
    const high = BODY[body].length, breath = beat % 32 < 16 ? 0 : 1, top = FLOOR - high + 1, nod = asleep ? (body === "upright" ? 1 : body === "stout" ? 3 : 2) : breath;
    tail(LEFT + rig.tail[0], top + rig.tail[1] + (body === "upright" ? 0 : 1), true); headless(BODY[body], LEFT, top);
    if (body === "upright") box(LEFT + 5, FLOOR - 1 + drop(LEFT + 7), 5, 2, paw); else if (body !== "bird") for (const x of [2, BODY[body][0]!.length - 5]) box(LEFT + x, FLOOR + drop(LEFT + x), 3, 1, paw);
    if (body === "upright") for (let i = 0; i < 4; i++) box(LEFT + 2 + (mood === "sing" ? i / 2 : 0), top + 1 + i, 2, 1, i > 2 ? paw : dusk(coat));
    const hx = LEFT + rig.head[0], hy = top + rig.head[1] + nod + drop(LEFT + rig.head[0] + 3); collar(hx, hy); head(hx, hy);
  }

  // Height above the ground: hover, hop, jump, spin or toss.
  const bounce = mood === "love" && left > 16 ? [2, 4, 4, 2][left % 4]! : mood === "jump" || mood === "spin" ? Math.round(Math.abs(Math.sin(left / 14 * Math.PI * (mood === "jump" ? 2 : 1))) * (mood === "jump" ? 11 : 8)) : mood === "startle" && left > 4 ? 4 : 0;
  const up = Math.round(animal.lift) + hop + bounce + (hovering && !flying ? 5 + Math.round(Math.sin(beat / 6) * 1.5) : 0), turn = mood === "spin" ? (Math.floor(left / 2) % 2 ? 1 : -1) * facing : facing, over = mood === "roll" && left > 3 && left < 24;
  const wiggle = over ? Math.round(Math.sin(left * 1.3)) : 0, bottom = level - up, edge = mix(ink, dusk(coat), .15), shade = `rgb(20 30 50 / ${(.12 + light.day * .12) / (1 + up / 10)})`, span = BODY[body][0]!.length;
  for (let x = LEFT; x < LEFT + span; x++) { const at = cx + (x - mid) * turn; dot(ctx, shade, at, ground(at) + 1); }
  const crown = Math.floor(art.findIndex(Boolean) / W); // Upside down, the top of the head touches the ground.
  const seen = { left: 999, right: -999, top: 999, bottom: -999 };
  const plot = (tint: string, x: number, y: number, wide: number) => { const at = cx + wiggle + (turn > 0 ? x - mid : mid - x - wide + 1), down = bottom + (over ? crown - y : y - FLOOR); dot(ctx, tint, at, down, wide); seen.left = Math.min(seen.left, at); seen.right = Math.max(seen.right, at + wide - 1); seen.top = Math.min(seen.top, down); seen.bottom = Math.max(seen.bottom, down); };
  const at = (x: number, y: number): Rgb | undefined => art[y * W + x] ?? (((x > 0 && art[y * W + x - 1]) || art[y * W + x + 1] || (y > 0 && art[(y - 1) * W + x]) || (y < H - 1 && art[(y + 1) * W + x])) && (up || over || y <= FLOOR + drop(x)) ? edge : undefined);
  // Neighbors of one color are drawn as one strip.
  for (let y = 0; y < H; y++) for (let x = 0, end = 0; x < W; x = end) {
    const tint = at(x, y); end = x + 1;
    if (!tint) continue;
    while (end < W && at(end, y) === tint) end++;
    plot(css(tint), x, y, end - x);
  }
  animal.box = seen;
  const z = (i: number) => { const x = cx + facing * (12 + i * 4), y = seen.top - 2 - i * 7, tint = `rgb(232 236 255 / ${.9 - i * .2})`; dot(ctx, tint, x, y, 4); dot(ctx, tint, x + 2, y + 1); dot(ctx, tint, x + 1, y + 2); dot(ctx, tint, x, y + 3, 4); };
  if (asleep) for (let i = 0; i < Math.min(Math.floor(beat / 8) % 6, 3); i++) z(i);
  if (mood === "startle") { const x = cx + facing * 5; dot(ctx, "#ffffff", x - 1, seen.top - 8, 4, 7); dot(ctx, "#e5484d", x, seen.top - 7, 2, 3); dot(ctx, "#e5484d", x, seen.top - 3, 2, 1); }
}

/** A small still portrait for pickers. */
export function paintPortrait(ctx: Ctx, look: Avatar, light: Light): void {
  const { width, height } = ctx.canvas, floor = height - 4, still: Animal = { ...newAnimal(look, [[0, 0]], []), x: Math.round(width / 2) - 1, facing: 1, walked: 0, awake: 99, seed: 5 };
  ctx.clearRect(0, 0, width, height); paintAnimal(ctx, still, () => floor, light, 5);
}
