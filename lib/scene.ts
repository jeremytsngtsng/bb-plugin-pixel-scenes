import { callCat, newCat, paintCat, petCat, stepCat, type Cat, type Stop } from "./cat.ts";
import { BUILT_IN, parseRecipe, type Recipe } from "./recipe.ts";
import type { BackgroundSettings } from "./model.ts";
import { css, dot, hex, lightAt, mix, noise, puffs, ramp, sheet, type Ctx, type Light, type Rgb } from "./paint.ts";

// CSS pixels per scene pixel.
const PIXEL: Record<BackgroundSettings["quality"], number> = { performance: 5, balanced: 4, sharp: 3 };
const FRAME_MS = 125;
const MINUTE_MS = 60_000;
// BB's centered reading column. The cat rests in the margins beside it.
const COLUMN = 760;
const WHITE: Rgb = [255, 255, 255];

type Frame = Readonly<{ w: number; h: number; stops: readonly Stop[] }>;
type Painted = Readonly<{ minute: number; light: Light; back: HTMLCanvasElement; land: HTMLCanvasElement; clouds: readonly Cloud[]; plants: readonly Plant[]; disc: readonly [number, number] }>;
type Cloud = Readonly<{ art: HTMLCanvasElement; x: number; y: number; speed: number }>;
type Plant = Readonly<{ x: number; top: number; bottom: number; head: HTMLCanvasElement | null; stem: string; phase: number }>;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16 - .5);
const SKY_STEPS = 18;

function paintSky({ w, h }: Frame, { hour, sky: [top, middle, horizon], day }: Light, cloudiness: number): Pick<Painted, "back" | "disc"> {
  const ctx = sheet(w, h), tile = sheet(4, h), end = h * .74;
  // Ordered dither between flat color bands; the 4-pixel pattern tiles across.
  for (let y = 0; y < h; y++) for (let x = 0; x < 4; x++) {
    const t = ramp(0, 1, Math.round(y / end * SKY_STEPS + BAYER[(y % 4) * 4 + x]!) / SKY_STEPS);
    dot(tile, css(t < .5 ? mix(top, middle, t * 2) : mix(middle, horizon, t * 2 - 1)), x, y);
  }
  ctx.fillStyle = ctx.createPattern(tile.canvas, "repeat")!; ctx.fillRect(0, 0, w, h);
  const sun = hour > 5.5 && hour < 19.5, progress = sun ? (hour - 5.5) / 14 : ((hour + 4.5) % 24) / 10, radius = sun ? 6 : 5;
  const x = Math.round(w * (.08 + .84 * progress)), y = Math.round(h * (.6 - .47 * Math.sin(Math.PI * progress)));
  const face = sun ? css(mix(hex("#ffb45e"), hex("#fff3c4"), day)) : "#f1edd8";
  ctx.globalAlpha = 1 - ramp(.75, 1, cloudiness);
  for (const [r, fill] of [[radius + 3, sun ? "rgb(255 226 150 / .28)" : "rgb(214 220 255 / .14)"], [radius, face]] as const)
    for (let dy = -r; dy <= r; dy++) { const half = Math.floor(Math.sqrt((r + .4) ** 2 - dy * dy)); dot(ctx, fill, x - half, y + dy, half * 2 + 1); }
  if (!sun) { dot(ctx, "#cfcab8", x - 2, y - 2, 2, 2); dot(ctx, "#cfcab8", x + 1, y + 1, 2); dot(ctx, "#cfcab8", x + 2, y - 3); }
  return { back: ctx.canvas, disc: [x, y] };
}

function paintClouds({ w, h }: Frame, light: Light, recipe: Recipe): Cloud[] {
  const [, middle, horizon] = light.sky, color = mix(light.lit(hex(recipe.cloudColor)), middle, (1 - light.day) * .3);
  const tones = [css(mix(color, horizon, .06)), css(mix(color, middle, .3)), css(mix(color, middle, .58))] as const;
  const count = Math.round(recipe.clouds * (3 + w / 45));
  return Array.from({ length: count }, (_, i) => {
    // Big cumulus towers stand low near the horizon; small ones drift high.
    const low = i % 2 === 0, size = low ? .75 + noise(i + 3) * .5 : .3 + noise(i + 3) * .3;
    const cw = Math.round(Math.min(110, h * .52) * size), ch = Math.round(cw * (low ? .56 : .36));
    const y = low ? h * (.6 - noise(i + 8) * .1) - ch : h * (.05 + noise(i + 8) * .2);
    return { art: puffs(cw, ch, i * 17 + 5, tones), x: (i + noise(i + 31) * .7) / count * (w + cw), y: Math.round(y), speed: low ? .015 : .035 };
  }).sort((a, b) => b.y - a.y);
}

const wave = (x: number, period: number, shift: number): number => Math.abs((((x / period + shift) % 1) + 1) % 1 * 2 - 1);

function paintFar(ctx: Ctx, { w, h }: Frame, light: Light, recipe: Recipe): void {
  recipe.far.forEach((layer, index) => {
    // Air perspective: layers farther back pick up more of the sky.
    const haze = .5 * (1 - (index + 1) / (recipe.far.length + 1)), sky = mix(light.sky[2], light.sky[1], .5);
    const base = mix(light.lit(hex(layer.color)), sky, haze), color = css(base), dark = css(mix(base, light.lit([30, 40, 70]), .22));
    const floor = h * .86, tall = h * layer.height, seed = index * 41 + 7, glow = 1 - light.day;
    if (layer.shape === "sea") {
      const y = Math.round(floor - tall); dot(ctx, color, 0, y, w, h - y);
      for (let i = 0; i < w * tall / 26; i++) { const down = noise(seed + i) ** 1.6, len = 2 + Math.round(down * 7); dot(ctx, css(mix(base, i % 3 ? light.sky[2] : WHITE, .35)), noise(seed + i * 1.7) * w, y + 1 + down * (h - y), len); }
      return;
    }
    if (layer.shape === "city") {
      for (let x = 0, i = 0; x < w; i++) {
        const bw = 5 + Math.floor(noise(seed + i) * 10), top = Math.round(floor - tall * (.35 + noise(seed + i * 2.3) * .65));
        dot(ctx, noise(seed + i * 5) > .5 ? color : css(mix(base, sky, .16)), x, top, bw, h - top);
        for (let wy = top + 2; wy < floor; wy += 3) for (let wx = x + 1; wx < x + bw - 1; wx += 2)
          if (noise(wx * 7 + wy * 13 + seed) > .62) dot(ctx, css(mix(mix(base, WHITE, .25), hex("#ffd98a"), glow * .9)), wx, wy);
        x += bw;
      }
      return;
    }
    const sharp = layer.shape === "peaks";
    for (let x = 0; x < w; x++) {
      const rise = sharp
        ? wave(x, h * .55 + index * 13, seed * .37) * .7 + wave(x, h * .21, seed * .71) * .3 - noise(Math.floor(x / 2) + seed) * .03
        : .55 + Math.sin(x / (h * .16) + seed) * .22 + Math.sin(x / (h * .07) + seed * 2) * .1;
      const y = Math.round(floor - tall * rise); dot(ctx, color, x, y, 1, h - y);
      if (sharp) {
        // One lit and one shaded face, with a ragged seam between them.
        if (wave(x, h * .55 + index * 13, seed * .37) < wave(x - 1, h * .55 + index * 13, seed * .37)) dot(ctx, dark, x, y, 1, Math.round(tall * .5 * rise + noise(x + seed) * 5));
        const cap = Math.round(floor - tall * .74 + noise(x + seed) * 3 + wave(x, 9, 0) * 3) - y;
        if (layer.snow && cap > 0) dot(ctx, css(mix(light.lit([250, 252, 255]), sky, haze * .5)), x, y, 1, cap);
      }
      if (layer.shape === "forest" && x % 4 === 0) pine(ctx, x, y + 3, 6 + noise(x + seed) * h * .05, color, noise(x) > .5 ? dark : color);
    }
  });
}

function pine(ctx: Ctx, x: number, ground: number, size: number, color: string, shade: string): void {
  for (let row = 0; row < size; row++) { const half = Math.floor(row * .36) - (row % 4 === 3 ? 1 : 0); if (half < 0) continue; dot(ctx, color, x - half, ground - size + row, half * 2 + 1); if (half > 0) dot(ctx, shade, x + 1, ground - size + row, half); }
}

/** The hill line the cat walks on: a shallow valley, lowest in the middle. */
function hill({ w, h }: Frame, x: number): number { return Math.round(h * (.79 - .16 * Math.min(1.1, Math.abs(x / w * 2 - 1)) ** 1.5) + Math.sin(x / 19) * 1.2); }

function paintHill(ctx: Ctx, frame: Frame, light: Light, recipe: Recipe): void {
  const { w, h } = frame, lit = (value: string) => css(light.lit(hex(value))), { rocky } = recipe;
  // A little air between the viewer and the hill keeps it behind the plants.
  const leaf = mix(light.lit(hex(recipe.ground)), light.sky[2], .2), tip = css(mix(leaf, light.lit([240, 250, 170]), .35)), base = css(leaf), deep = css(mix(leaf, light.lit([24, 48, 52]), .28));
  const rock = lit("#7a7480"), crack = lit("#6d6773"), glint = lit("#8b8590");
  for (let x = 0; x < w; x++) {
    const y = hill(frame, x), turf = rocky ? 4 + Math.floor(noise(Math.floor(x / 3)) * 4) : h; dot(ctx, base, x, y, 1, h - y); dot(ctx, tip, x, y);
    if (noise(x + 41) > .62) dot(ctx, noise(x) > .5 ? tip : base, x, y - 1 - Math.round(noise(x + 7)), 1, 2);
    for (let row = y + 3; row < h; row += 2) if (row - y > turf) dot(ctx, noise(Math.floor((x + Math.floor(row / 6) * 4) / 9) * 31 + Math.floor(row / 6) * 17) > .72 ? crack : noise(Math.floor(x / 4) + row * 3) > .93 ? glint : rock, x, row, 1, 2); else if (noise(x * 2.7 + row) > .8 - (row - y) / h) dot(ctx, deep, x, row, 1, 2);
  }
}

function paintProps(ctx: Ctx, frame: Frame, light: Light, recipe: Recipe): void {
  const { w, h } = frame, lit = (value: string) => css(light.lit(hex(value))), warm = css(mix(light.lit(hex("#cfe0ea")), hex("#ffd27a"), 1 - light.day));
  const poles: (readonly [number, number])[] = [];
  for (const [i, prop] of [...recipe.props].sort((a, b) => a.size - b.size).entries()) {
    const s = Math.round(h * (.14 + prop.size * .36));
    const x = Math.round(prop.x * w), ground = hill(frame, x) + 3, base = light.lit(hex(prop.color)), color = css(base), shade = css(mix(base, light.lit([40, 30, 70]), .35)), light2 = css(mix(base, light.lit(WHITE), .3));
    if (prop.kind === "tree") {
      const trunk = lit("#7a5642"), tw = Math.max(2, Math.round(s * .07)); dot(ctx, trunk, x - tw / 2, ground - s * .55, tw, s * .6); dot(ctx, lit("#5b3f35"), x + tw / 2 - 1, ground - s * .55, 1, s * .6);
      ctx.drawImage(puffs(s * .95, s * .66, i * 9 + 2, [light2, color, shade], false), Math.round(x - s * .475), Math.round(ground - s));
    } else if (prop.kind === "pine") { dot(ctx, lit("#6b4a3a"), x, ground - s * .1, 2, s * .14); pine(ctx, x, ground - Math.round(s * .06), s, color, shade); }
    else if (prop.kind === "bamboo") for (let stalk = 0; stalk < 6; stalk++) {
      const bx = x + (stalk - 3) * 5 + Math.round(noise(stalk + i) * 3), tall = s * (.75 + noise(stalk * 3 + i) * .4);
      dot(ctx, stalk % 2 ? color : light2, bx, ground - tall, 2, tall); for (let y = 6; y < tall; y += 7) { dot(ctx, shade, bx, ground - y, 2); if (noise(y + stalk) > .45) { dot(ctx, color, bx + 2, ground - y - 1, 4); dot(ctx, color, bx + 4, ground - y, 3); } }
    } else if (prop.kind === "torii") {
      const half = s * .42, post = Math.max(2, Math.round(s * .07));
      dot(ctx, color, x - half * .72, ground - s * .9, post, s * .95); dot(ctx, shade, x + half * .72 - post, ground - s * .9, post, s * .95);
      dot(ctx, color, x - half * .9, ground - s * .7, half * 1.8, post); dot(ctx, color, x - half * 1.1, ground - s * .95, half * 2.2, post); dot(ctx, lit("#3a3040"), x - half * 1.2, ground - s, half * 2.4, Math.max(1, post - 1)); dot(ctx, lit("#3a3040"), x - half * 1.3, ground - s - 1, 3, 2); dot(ctx, lit("#3a3040"), x + half * 1.3 - 3, ground - s - 1, 3, 2);
    } else if (prop.kind === "house") {
      const bw = Math.round(s * .9), wall = Math.round(s * .42), roof = Math.round(s * .34);
      dot(ctx, lit("#efe4d2"), x - bw / 2, ground - wall, bw, wall + 4); dot(ctx, lit("#8a6650"), x - bw / 2, ground - 3, bw, 7);
      for (let row = 0; row < roof; row++) { const half = bw * .32 + (bw * .3) * (row / roof) ** .8; dot(ctx, row % 3 === 2 ? shade : color, x - half, ground - wall - roof + row, Math.round(half * 2)); }
      for (const at of [-.32, .08]) { const ww = Math.round(bw * .24), wy = Math.round(ground - wall * .78); dot(ctx, warm, x + bw * at, wy, ww, wall * .4); dot(ctx, lit("#8a6650"), x + bw * at + ww / 2, wy, 1, wall * .4); }
    } else if (prop.kind === "pole") {
      poles.push([x, ground - s * 1.15]); dot(ctx, color, x, ground - s * 1.25, 2, s * 1.3); dot(ctx, color, x - s * .16, ground - s * 1.15, s * .34, 1); dot(ctx, color, x - s * .12, ground - s * 1.04, s * .26, 1); dot(ctx, shade, x + 2, ground - s * .98, 3, 5);
    } else {
      dot(ctx, lit("#5a4a50"), x, ground - s * .7, 2, s * .75); dot(ctx, color, x - 3, ground - s * .78, 8, 9); dot(ctx, warm, x - 2, ground - s * .78 + 2, 6, 5); dot(ctx, lit("#3a3040"), x - 4, ground - s * .78 - 1, 10, 1);
      if (light.day < .6) for (const [r, a] of [[11, .07], [7, .12]] as const) for (let dy = -r; dy <= r; dy++) { const half = Math.floor(Math.sqrt(r * r - dy * dy)); dot(ctx, `rgb(255 210 122 / ${a})`, x + 1 - half, ground - s * .78 + 4 + dy, half * 2); }
    }
  }
  // Sagging wires link neighboring utility poles and run off both edges.
  const wire = css(light.lit([58, 56, 72])), line = poles.sort((a, b) => a[0] - b[0]);
  if (line.length) [[-w * .2, line[0]![1]] as const, ...line, [w * 1.2, line.at(-1)![1]] as const].reduce((from, to) => {
    for (let px = Math.max(0, Math.round(from[0])); px < Math.min(w, to[0]); px++) { const t = (px - from[0]) / (to[0] - from[0]); for (const off of [0, 5]) dot(ctx, wire, px, from[1] + (to[1] - from[1]) * t + Math.sin(Math.PI * t) * h * .05 + off); }
    return to;
  });
}

/** One flower head, seen slightly from the side. */
function bloom(kind: Recipe["plants"]["kind"], r: number, squash: number, color: Rgb, light: Light): HTMLCanvasElement | null {
  if (kind === "grass" || kind === "none") return null;
  const deep = css(mix(color, light.lit([120, 30, 90]), .28)), base = css(color), pale = css(mix(color, light.lit(WHITE), .4)), eye = css(light.lit(hex(kind === "sunflower" ? "#6b4128" : "#f7c948"))), rim = css(light.lit(hex(kind === "sunflower" ? "#4c2d20" : "#d99a2b")));
  if (kind === "lavender" || kind === "wheat") {
    const tall = Math.round(r * 3.2) + 2, ctx = sheet(5, tall);
    for (let y = 0; y < tall; y++) { const half = y === 0 || y > tall - 2 ? 0 : 1 + (y % 3 === 1 && r > 2 ? 1 : 0); dot(ctx, y % 3 === 0 ? deep : base, 2 - half, y, half * 2 + 1); if (y % 3 === 1) dot(ctx, pale, 2 - half, y); }
    return ctx.canvas;
  }
  if (kind === "tulip") {
    const tw = r * 2 + 1, ctx = sheet(tw, r * 2 + 2);
    for (let y = 0; y < r * 2 + 2; y++) for (let x = 0; x < tw; x++) { const across = (x - r) / (r + .4), full = Math.sqrt(Math.max(0, 1 - Math.max(0, y / (r * 2 + 1) * 2 - 1) ** 2)); if (Math.abs(across) <= full * .95 && y >= Math.abs(Math.sin(across * 4.7)) * r * .5) dot(ctx, across > .45 ? deep : across < -.3 ? pale : base, x, y); }
    return ctx.canvas;
  }
  const petals = kind === "sunflower" ? 13 : kind === "daisy" ? 11 : 8, side = r * 2 + 1, ctx = sheet(side, side), core = kind === "sunflower" ? .46 : .26;
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const dx = (x - r) / (r + .35), dy = (y - r) / ((r + .35) * squash), away = Math.hypot(dx, dy), turn = Math.abs(Math.cos(Math.atan2(dy, dx) * petals / 2));
    if (away <= core) dot(ctx, dy > .1 ? rim : eye, x, y);
    else if (away <= .7 + .3 * turn ** .6) dot(ctx, r > 2 && turn < .34 ? deep : away > .78 && dy < 0 ? pale : dy > .45 ? deep : base, x, y);
  }
  return ctx.canvas;
}

/** Height of the plant bank at x: low in the middle, climbing to both edges. */
function bank(frame: Frame, recipe: Recipe, x: number): number {
  const { w, h } = frame;
  return h * (.13 + recipe.plants.rise * .42 * Math.abs(x / w * 2 - 1) ** 1.9) + Math.sin(x / 9) * 2 + noise(Math.floor(x / 3)) * 3;
}

function paintBank(ctx: Ctx, frame: Frame, light: Light, recipe: Recipe): Plant[] {
  const { w, h } = frame, { kind, colors, density } = recipe.plants;
  if (kind === "none") return [];
  const leaf = light.lit(hex(recipe.ground)), deep = mix(leaf, light.lit([24, 48, 52]), .5), pale = mix(leaf, light.lit([238, 240, 150]), .32);
  const greens = [css(deep), css(leaf), css(pale)] as const;
  for (let x = 0; x < w; x++) {
    const y = Math.round(h - bank(frame, recipe, x) * .82); dot(ctx, greens[1], x, y, 1, h - y);
    for (let row = y; row < h; row += 3) { const depth = (row - y) / (h - y + 1); dot(ctx, greens[noise(x * 3.3 + row) > .35 + depth * .4 ? 1 : 0]!, x, row, 1, 4); }
    if (noise(x + 3) > .3) { const tall = 3 + noise(x + 9) * h * .05; dot(ctx, greens[noise(x + 1) > .6 ? 2 : 1]!, x, y - tall, 1, tall + 4); }
  }
  const palette = colors.map(value => light.lit(hex(value))), scale = Math.max(.6, h / 225);
  // Heads repeat a few sizes and tilts, so draw each once per palette color.
  const cache = new Map<string, HTMLCanvasElement | null>();
  const head = (r: number, tilt: number, tint: number) => { const key = `${r} ${tilt} ${tint}`; if (!cache.has(key)) cache.set(key, bloom(kind, r, [.62, .8, .95][tilt]!, palette[tint]!, light)); return cache.get(key)!; };
  const plants: Plant[] = [], count = Math.round(w * density * 1.5);
  for (let i = 0; i < count; i++) {
    const depth = (i / count) ** 1.25, x = Math.round(noise(i * 1.3 + 2) * w), climb = bank(frame, recipe, x);
    const r = Math.max(1, Math.round((1 + depth * 6.2 * (.7 + noise(i + 77) * .5)) * scale));
    let top = Math.round(h - climb * (1.12 - depth * .72) + (noise(i + 13) - .5) * h * .1);
    // Keep the cat's path in view; only the outer edges frame the picture with tall stems.
    if (Math.abs(x / w * 2 - 1) < .92) top = Math.max(top, hill(frame, x) + Math.round(r * .8 + noise(i) * h * .06));
    if (top > h + r) continue;
    const art = head(r, Math.floor(noise(i + 5) * 3), Math.floor(noise(i + 19) * palette.length));
    const plant: Plant = { x, top, bottom: h, head: art, stem: greens[depth < .4 ? 1 : noise(i) > .5 ? 2 : 0]!, phase: noise(i + 40) * 6 };
    // Distant flowers hold still in the cached layer; nearer ones sway.
    if (depth < .35) drawPlant(ctx, plant, 0); else plants.push(plant);
  }
  return plants;
}
const cloudX = ({ art, x, speed }: Cloud, w: number, tick: number): number => Math.round((x + tick * speed) % (w + art.width) - art.width);
function drawPlant(ctx: Ctx, { x, top, bottom, head, stem, phase }: Plant, tick: number, push = 0): void {
  const lean = (tick ? Math.sin(tick / 9 + phase + x / 30) * 1.6 : 0) + push, tall = bottom - top;
  if (tall > 0) for (let y = 0; y < tall; y += 4) dot(ctx, stem, x + lean * (1 - y / tall) ** 2, top + y, 1, Math.min(4, tall - y));
  if (head) ctx.drawImage(head, Math.round(x + lean - head.width / 2), Math.round(top - head.height / 2));
}

function drawParticles(ctx: Ctx, { w, h }: Frame, light: Light, { kind, color }: Recipe["particles"], tick: number): void {
  if (kind === "none") return;
  const night = 1 - light.day, count = Math.round(w * h / (kind === "rain" ? 420 : kind === "snow" ? 700 : 2600));
  const base = kind === "fireflies" ? hex(color) : light.lit(hex(color)), fill = css(base), pale = css(mix(base, WHITE, .35));
  for (let i = 0; i < count; i++) {
    const seed = noise(i + 200), speed = kind === "rain" ? 7 + seed * 3 : kind === "snow" ? .5 + seed * .5 : .25 + seed * .3, across = kind === "rain" ? -1.2 : kind === "petals" || kind === "leaves" ? -.55 - seed * .3 : 0;
    const fall = kind === "fireflies" ? Math.sin(tick / 21 + i) * 8 : tick * speed;
    const x = (((noise(i + 300) * w + tick * across + Math.sin(tick / 11 + i * 2) * (kind === "rain" ? 0 : 3)) % w) + w) % w, y = kind === "fireflies" ? h * (.5 + noise(i + 400) * .42) + fall : (noise(i + 400) * h + fall) % h;
    if (kind === "fireflies") { const glow = Math.max(0, Math.sin(tick / 9 + i * 1.9)) * (.25 + night * .75); if (glow > .1) { ctx.globalAlpha = glow; dot(ctx, fill, x, y, 2, 2); ctx.globalAlpha = glow * .25; dot(ctx, fill, x - 1, y - 1, 4, 4); ctx.globalAlpha = 1; } }
    else if (kind === "rain") { ctx.globalAlpha = .5; dot(ctx, fill, x, y, 1, 4); ctx.globalAlpha = 1; }
    else if (kind === "snow") dot(ctx, fill, x, y, seed > .7 ? 2 : 1, seed > .7 ? 2 : 1);
    else { const flip = Math.floor(tick / 5 + i) % 3; dot(ctx, flip ? fill : pale, x, y, flip === 1 ? 1 : 2, flip === 1 ? 2 : 1); }
  }
}

// Something a click set loose: petals, hearts, raindrops, sparkles.
type Spark = { x: number; y: number; vx: number; vy: number; fall: number; life: number; color: string; heart?: boolean };
function burst(count: number, make: (turn: number, i: number) => Spark): Spark[] { return Array.from({ length: count }, (_, i) => make(i / count * Math.PI * 2, i)); }
function drawSpark(ctx: Ctx, { x, y, life, color, heart }: Spark): void {
  ctx.globalAlpha = Math.min(1, life / 6);
  if (heart) { dot(ctx, color, x - 2, y, 2, 2); dot(ctx, color, x + 1, y, 2, 2); dot(ctx, color, x - 1, y + 1, 3, 2); dot(ctx, color, x, y + 3); } else dot(ctx, color, x, y, 2, 2);
  ctx.globalAlpha = 1;
}

/** True when nothing but the wallpaper is under the pointer: no control, text or painted surface. */
function onWallpaper(target: EventTarget | null, panel: HTMLElement): boolean {
  if (!(target instanceof HTMLElement) || target.closest("a,button,input,select,textarea,label,summary,[contenteditable]")) return false;
  if ([...target.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())) return false;
  for (let at: HTMLElement | null = target; at && at !== panel; at = at.parentElement) { const { backgroundColor, backgroundImage } = getComputedStyle(at); if (backgroundImage !== "none" || !/^transparent$|[,/] ?0\)$/.test(backgroundColor)) return false; }
  return panel.contains(target);
}

export function recipeFor(settings: Pick<BackgroundSettings, "scene" | "recipe">): Recipe { return settings.scene === "custom" || settings.scene === "none" ? parseRecipe(settings.recipe) : BUILT_IN[settings.scene]; }

/** Live pixel scene, lit by this computer's local clock. */
export function mountScene(parent: HTMLElement, settings: BackgroundSettings): () => void {
  const canvas = document.createElement("canvas"), context = canvas.getContext("2d");
  if (!context) return () => {};
  const ctx = context, recipe = recipeFor(settings), midday = [hex(recipe.sky.top), hex(recipe.sky.middle), hex(recipe.sky.horizon)] as const;
  parent.append(canvas);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const panel = parent.closest(".engawa-capy-layer")?.parentElement ?? parent;
  let cat: Cat | null = null, sparks: Spark[] = [], rustle = { x: 0, at: -99 }, squash: { x: number; at: number } = { x: 0, at: -99 };
  let frame: Frame | null = null, painted: Painted | null = null, timer: ReturnType<typeof setInterval> | undefined, visible = true;
  let tick = 1; // The first frame, and the only reduced-motion pose, has open eyes.

  function paint(at: Frame, minute: number, hour: number): Painted {
    const light = lightAt(hour, midday), land = sheet(at.w, at.h);
    paintFar(land, at, light, recipe); paintProps(land, at, light, recipe); paintHill(land, at, light, recipe);
    const plants = paintBank(land, at, light, recipe);
    return { minute, light, land: land.canvas, plants, ...paintSky(at, light, recipe.clouds), clouds: paintClouds(at, light, recipe) };
  }
  function draw(): void {
    if (!frame) return;
    const now = new Date(), minute = Math.floor(now.getTime() / MINUTE_MS), { w, h } = frame;
    if (painted?.minute !== minute) painted = paint(frame, minute, now.getHours() + now.getMinutes() / 60);
    const { light, disc } = painted, dark = (1 - ramp(0, .55, light.day)) * (1 - ramp(.6, 1, recipe.clouds));
    ctx.drawImage(painted.back, 0, 0);
    if (dark > 0) for (let i = 0; i < w * h / 420; i++) {
      const x = Math.floor(noise(i) * w), y = Math.floor(noise(i + 1000) * h * .6);
      // Nothing shines through the moon or its halo.
      if (Math.hypot(x - disc[0], y - disc[1]) < 10) continue;
      dot(ctx, `rgb(240 243 255 / ${dark * ((tick + Math.floor(noise(i + 5) * 60)) % 60 < 5 ? .3 : 1) * (.35 + noise(i + 9) * .6)})`, x, y);
    }
    for (const cloud of painted.clouds) ctx.drawImage(cloud.art, cloudX(cloud, w, tick), cloud.y + (cloud.x === squash.x && tick - squash.at < 6 ? [2, 3, 2, 1, 0, -1][tick - squash.at]! : 0));
    ctx.drawImage(painted.land, 0, 0);
    // Plants are ordered far to near, so the cat stands between two halves.
    const half = Math.floor(painted.plants.length * .45);
    const swayed = (plant: Plant) => { const age = tick - rustle.at, near = 1 - Math.abs(plant.x - rustle.x) / 22; drawPlant(ctx, plant, tick, age < 14 && near > 0 ? Math.sin(age * 1.4 + .8) * 5 * near * (1 - age / 14) : 0); };
    painted.plants.slice(0, half).forEach(swayed);
    if (cat) { const at = frame; paintCat(ctx, cat, x => hill(at, x), recipe.cat.coat, light, tick); }
    painted.plants.slice(half).forEach(swayed);
    drawParticles(ctx, frame, light, recipe.particles, tick);
    for (const spark of sparks) drawSpark(ctx, spark);
    canvas.dataset.rendered = "true";
  }
  function step(): void {
    tick++;
    if (cat && frame) stepCat(cat, frame.stops);
    sparks = sparks.filter(spark => spark.life-- > 0);
    for (const spark of sparks) { spark.x += spark.vx; spark.y += spark.vy; spark.vy += spark.fall; }
    draw();
  }
  type Hit = Readonly<{ kind: "cat" | "sun" | "ground"; x: number; y: number }> | Readonly<{ kind: "cloud"; cloud: Cloud; x: number; y: number }>;
  function hit(event: MouseEvent): Hit | null {
    if (!frame || !painted || reduced.matches) return null;
    const box = canvas.getBoundingClientRect(), { w, h } = frame, x = (event.clientX - box.left) / box.width * w, y = (event.clientY - box.top) / box.height * h;
    if (x < 0 || y < 0 || x >= w || y >= h) return null;
    const ground = hill(frame, x);
    if (cat && Math.abs(x - cat.x) < 13 && y > hill(frame, cat.x) - 19 && y < ground + 3) return { kind: "cat", x, y };
    if (y > ground - 2) return { kind: "ground", x, y };
    if (Math.hypot(x - painted.disc[0], y - painted.disc[1]) < 11) return { kind: "sun", x, y };
    const cloud = [...painted.clouds].reverse().find(at => ((x - cloudX(at, w, tick)) / at.art.width * 2 - 1) ** 2 + ((y - at.y) / at.art.height * 2 - 1) ** 2 < 1);
    return cloud ? { kind: "cloud", cloud, x, y } : null;
  }
  // Small, brief replies to a click. Nothing here asks for attention on its own.
  function play(event: MouseEvent): void {
    const found = event.button === 0 && getSelection()?.isCollapsed !== false && onWallpaper(event.target, panel) ? hit(event) : null;
    if (!found || !frame || !painted) return;
    const { light, disc } = painted, { x, y } = found, at = frame;
    if (found.kind === "cat" && cat) {
      petCat(cat); const top = hill(at, cat.x) - 18, from = cat.x;
      sparks.push(...burst(3, (_, i) => ({ x: from - 5 + i * 5, y: top - (i % 2) * 3, vx: (i - 1) * .25, vy: -.7 - i * .1, fall: 0, life: 18 + i * 3, color: "#ff7d9c", heart: true })));
    } else if (found.kind === "ground") {
      if (cat) callCat(cat, Math.min(at.w - 12, Math.max(12, Math.round(x))));
      rustle = { x, at: tick };
      const { kind, colors } = recipe.plants, tints = kind === "none" || kind === "grass" ? [recipe.ground] : colors;
      sparks.push(...burst(12, (turn, i) => ({ x: x + Math.cos(turn) * 3, y: y + Math.sin(turn) * 2, vx: Math.cos(turn) * 1.6, vy: Math.sin(turn) - 1.9, fall: .16, life: 14 + i % 4, color: css(mix(light.lit(hex(tints[i % tints.length]!)), WHITE, i % 2 ? .55 : .2)) })));
    } else if (found.kind === "cloud") {
      squash = { x: found.cloud.x, at: tick }; const { art, y: top } = found.cloud, left = cloudX(found.cloud, at.w, tick), drop = css(mix(light.lit(hex("#6fb0ec")), WHITE, .2));
      sparks.push(...burst(12, (_, i) => ({ x: left + art.width * (.2 + .6 * noise(i + tick)), y: top + art.height - 2 - noise(i) * 5, vx: 0, vy: 1 + noise(i + 7), fall: .22, life: 12 + i % 6, color: drop })));
    } else {
      const day = light.hour > 5.5 && light.hour < 19.5;
      // The sun throws light; the moon sends a shooting star.
      sparks.push(...day ? burst(12, turn => ({ x: disc[0] + Math.cos(turn) * 9, y: disc[1] + Math.sin(turn) * 9, vx: Math.cos(turn) * 1.2, vy: Math.sin(turn) * 1.2, fall: 0, life: 12, color: "#ffe9a6" }))
        : burst(7, (_, i) => ({ x: disc[0] + 14 + i * 2, y: disc[1] + i * .7, vx: 5, vy: 1.8, fall: 0, life: 6 + i * 2, color: "#f4f1ff" })));
    }
    draw();
  }
  function hover(event: PointerEvent): void { const found = hit(event); if (found && found.kind !== "ground" && onWallpaper(event.target, panel)) panel.dataset.engawaPlayable = found.kind; else delete panel.dataset.engawaPlayable; }
  function schedule(): void {
    clearInterval(timer);
    if (document.hidden || !visible) return;
    draw();
    // Reduced motion keeps one still pose, but the sky still follows the clock.
    timer = reduced.matches ? setInterval(draw, MINUTE_MS) : setInterval(step, FRAME_MS);
  }
  function resize(): void {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    // Short canvases use finer pixels so the cat never outgrows the picture.
    const pixel = Math.max(1, Math.min(PIXEL[settings.quality], Math.floor(clientHeight / 110)));
    const before = canvas.width, w = canvas.width = Math.ceil(clientWidth / pixel), h = canvas.height = Math.ceil(clientHeight / pixel);
    // Rest beside the column where there is room, otherwise anywhere along the hill.
    const beside = (w - COLUMN / pixel) / 2, side = beside < 28 ? w / 2 : beside, stop = (x: number, seconds: number): Stop => ({ x: Math.round(x), rest: seconds * 1000 / FRAME_MS });
    frame = { w, h, stops: [stop(w - side * .62, 2), stop(w - side * .28, 7), stop(w - side * .6, 5), stop(side * .7, 8), stop(side * .5, 4)] };
    if (recipe.cat.show) cat = cat ? { ...cat, x: Math.round(cat.x / before * w), goal: null, walked: null } : newCat(frame.stops);
    painted = null;
    draw();
  }
  const resizeObserver = new ResizeObserver(resize); resizeObserver.observe(canvas);
  const intersection = new IntersectionObserver(entries => { visible = entries.at(-1)?.isIntersecting ?? true; schedule(); }); intersection.observe(parent);
  document.addEventListener("visibilitychange", schedule); reduced.addEventListener("change", schedule);
  panel.addEventListener("click", play); panel.addEventListener("pointermove", hover);
  resize(); schedule();
  return () => {
    clearInterval(timer);
    resizeObserver.disconnect(); intersection.disconnect();
    document.removeEventListener("visibilitychange", schedule); reduced.removeEventListener("change", schedule);
    panel.removeEventListener("click", play); panel.removeEventListener("pointermove", hover); delete panel.dataset.engawaPlayable;
    canvas.remove();
  };
}
