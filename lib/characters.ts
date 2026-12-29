import type { BackgroundSettings } from "./model.ts";

export const CHARACTER_SETS = { Classic: " .:-=+*#%@", Blocks: " ░▒▓█", Dots: " ·•●", Code: " .;:+=<>/{}#&", Kana: " ・ノイクサネホ" } as const;
// CSS pixels per character.
export const CELL: Record<BackgroundSettings["quality"], readonly [number, number]> = { performance: [10, 16], balanced: [7, 12], sharp: [5, 9] };

// One character per cell: the darker or lighter the picture, the denser the glyph.
// Precision must match the vertex shader: GPUs refuse to link the two when it differs.
export const CHARACTER_SHADER = `#version 300 es
precision mediump float;
uniform vec2 u_resolution;
uniform vec2 u_cell;
uniform sampler2D u_image;
uniform sampler2D u_glyphs;
uniform float u_imageAspectRatio;
uniform float u_fit;
uniform float u_count;
uniform vec2 u_range;
uniform float u_dark;
uniform float u_backdrop;
uniform vec4 u_ink;
out vec4 fragColor;
vec4 picture(vec2 point) {
  vec2 across = vec2(max(u_resolution.x / u_imageAspectRatio, u_resolution.y));
  if (u_fit < 1.5) across = vec2(min(u_resolution.x / u_imageAspectRatio, u_resolution.y));
  vec2 uv = (point - .5 * u_resolution) / (across * vec2(u_imageAspectRatio, 1.)) + .5;
  return any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.))) ? vec4(0.) : texture(u_image, uv);
}
void main() {
  vec2 point = vec2(gl_FragCoord.x, u_resolution.y - gl_FragCoord.y), cell = floor(point / u_cell), inside = fract(point / u_cell), middle = (cell + .5) * u_cell, off = u_cell * .25;
  vec4 color = (picture(middle + off) + picture(middle - off) + picture(middle + vec2(off.x, -off.y)) + picture(middle + vec2(-off.x, off.y))) * .25;
  float light = clamp((dot(color.rgb, vec3(.2126, .7152, .0722)) - u_range.x) / max(.05, u_range.y - u_range.x), 0., 1.);
  float index = clamp(floor((u_dark > .5 ? light : 1. - light) * u_count), min(1., u_count - 1.), u_count - 1.);
  float glyph = texture(u_glyphs, vec2((index + inside.x) / u_count, inside.y)).a;
  vec3 tint = mix(u_dark > .5 ? min(vec3(1.), color.rgb * 1.7 + .12) : color.rgb * .72, u_ink.rgb, u_ink.a);
  fragColor = (vec4(tint, 1.) * glyph + vec4(color.rgb, 1.) * u_backdrop * (1. - glyph)) * color.a;
}`;

/** The characters side by side, sorted from the emptiest to the fullest. */
export function drawGlyphs(characters: string, [w, h]: readonly [number, number]): { canvas: HTMLCanvasElement; count: number } {
  const probe = document.createElement("canvas"); probe.width = w; probe.height = h;
  const pen = (canvas: HTMLCanvasElement) => { const ctx = canvas.getContext("2d", { willReadFrequently: true })!; ctx.font = `bold ${Math.round(h * .92)}px ui-monospace, Menlo, Consolas, monospace`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; return ctx; };
  const write = (ctx: CanvasRenderingContext2D, character: string, x: number) => { const wide = ctx.measureText(character).width, squeeze = Math.min(1, w / wide); ctx.save(); ctx.translate(x + w / 2, h * .54); ctx.scale(squeeze || 1, 1); ctx.fillText(character, 0, 0); ctx.restore(); };
  const test = pen(probe), coverage = (character: string) => { test.clearRect(0, 0, w, h); write(test, character, 0); const { data } = test.getImageData(0, 0, w, h); let sum = 0; for (let i = 3; i < data.length; i += 4) sum += data[i]!; return sum; };
  // A blank always leads, so clear areas stay clear.
  const sorted = [...new Set([" ", ...characters])].map(character => ({ character, ink: coverage(character) })).sort((a, b) => a.ink - b.ink);
  const canvas = document.createElement("canvas"); canvas.width = w * sorted.length; canvas.height = h;
  const ctx = pen(canvas); sorted.forEach(({ character }, i) => write(ctx, character, i * w));
  return { canvas, count: sorted.length };
}

/** Cuts a picture into characters while its shape and colors stay. Animals are too small to be drawn with whole characters. */
export function glyphMask(characters: string, cell: readonly [number, number]): Pick<CSSStyleDeclaration, "maskImage" | "maskSize" | "maskComposite"> {
  const [w, h] = [cell[0] * 2, cell[1] * 2], { canvas, count } = drawGlyphs(characters, [w, h]), dense = Math.max(1, Math.floor(count / 2)), tile = document.createElement("canvas"); tile.width = w * dense; tile.height = h * dense;
  const ctx = tile.getContext("2d")!;
  for (let y = 0; y < dense; y++) for (let x = 0; x < dense; x++) ctx.drawImage(canvas, (count - 1 - (x + y * 2) % dense) * w, 0, w, h, x * w, y * h, w, h);
  return { maskImage: `url(${tile.toDataURL()}), linear-gradient(#0008, #0008)`, maskSize: `${tile.width / 2}px ${tile.height / 2}px, auto`, maskComposite: "add" };
}

/** The darkest and lightest parts of a picture, ignoring stray pixels, so every scene uses the whole character range. */
export function lightRange(source: CanvasImageSource): readonly [number, number] {
  const canvas = document.createElement("canvas"); canvas.width = 48; canvas.height = 27;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!; ctx.drawImage(source, 0, 0, 48, 27);
  const { data } = ctx.getImageData(0, 0, 48, 27), values: number[] = [];
  for (let i = 0; i < data.length; i += 4) if (data[i + 3]) values.push((data[i]! * .2126 + data[i + 1]! * .7152 + data[i + 2]! * .0722) / 255);
  values.sort((a, b) => a - b);
  return [values[Math.floor(values.length * .02)] ?? 0, values[Math.floor(values.length * .98)] ?? 1];
}
