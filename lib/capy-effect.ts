import { VERTEX_SHADER, DITHERING_SHADER } from "./capy-shaders.ts";
import { ANIMATED_PHOTO_SHADER, patternUniforms } from "./photo-shader.ts";
import { isAnimatedImage, type BackgroundSettings } from "./model.ts";
import { mountScene, type Scene } from "./scene.ts";
import { CELL, CHARACTER_SHADER, drawGlyphs, glyphMask, lightRange } from "./characters.ts";
import { openAnimatedImage, type FramePlayer } from "./animated-image.ts";

export const CAPY_CSS = `
.engawa-capy-layer { position:absolute; inset:0; z-index:-1; pointer-events:none; overflow:hidden; border-radius:inherit; }
.engawa-capy-air, .engawa-capy-ink, .engawa-capy-fade { position:absolute; inset:0; pointer-events:none; }
.engawa-capy-air { background:linear-gradient(180deg in oklab, var(--engawa-panel, #f9fafc) 0%, var(--background, #fff) 100%); }
.engawa-capy-ink { background-position:center; background-repeat:no-repeat; background-size:var(--engawa-fit, cover); }

.engawa-capy-ink canvas { display:block; position:absolute; inset:0; width:100%; height:100%; image-rendering:pixelated; }
.engawa-capy-focus { position:absolute; top:46%; left:50%; width:1360px; height:680px; transform:translate(-50%,-50%); }
.engawa-capy-focus::after { content:""; position:absolute; inset:160px; border-radius:48px; background:rgba(255,255,255,.88); filter:blur(88px); }
.engawa-capy-fade { background:linear-gradient(to bottom,rgba(255,255,255,0) 30%,rgba(255,255,255,.48) 48%,rgba(255,255,255,.86) 66%,#fff 82%); }
.dark .engawa-capy-air { display:none; }
.dark .engawa-capy-focus::after { background:rgba(0,0,0,.9); }
.dark .engawa-capy-fade { background:linear-gradient(to bottom,rgba(0,0,0,0) 12%,rgba(0,0,0,.3) 34%,rgba(0,0,0,.68) 52%,rgba(0,0,0,.92) 70%,#000 88%); }
/* The page behind the messages. It is a layer of its own, so fading it never touches the words. */
.engawa-page { display:none; position:absolute; inset:0 auto 0 calc(50% - min(380px,50%)); z-index:-1; width:min(760px,100%); pointer-events:none; box-shadow:0 0 0 1px var(--border); background:color-mix(in oklab,var(--background) var(--engawa-surface),transparent); }
:is([data-engawa-reading="tinted"],[data-engawa-reading="glass"],[data-engawa-reading="liquid"],[data-engawa-reading="clear"]:has(> .engawa-page:not([data-edge="none"]))) > .engawa-page:not([hidden]) { display:block; }
/* The brightness trim keeps software renderers from overflowing white under a mask. */
[data-engawa-reading="glass"] > .engawa-page { -webkit-backdrop-filter:blur(var(--engawa-blur)) brightness(.98); backdrop-filter:blur(var(--engawa-blur)) brightness(.98); }
[data-engawa-reading="clear"] > .engawa-page { background:var(--background); }
.engawa-page:not([data-edge="none"]) { box-shadow:none; }
/* Clear glass with a lit rim. Where the browser can, --engawa-lens also bends the scene at its edges. */
[data-engawa-reading="liquid"] > .engawa-page {
  --engawa-shine:#fff; border-radius:28px 28px 0 0;
  background:linear-gradient(135deg,color-mix(in srgb,var(--engawa-shine) 22%,transparent),transparent 28% 72%,color-mix(in srgb,var(--engawa-shine) 14%,transparent)),color-mix(in oklab,var(--background) calc(var(--engawa-surface) * .5),transparent);
  box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--engawa-shine) 45%,transparent),inset 1.5px 1.5px 1px color-mix(in srgb,var(--engawa-shine) 75%,transparent),inset 0 0 22px color-mix(in srgb,var(--engawa-shine) 35%,transparent),0 0 36px #0003;
  -webkit-backdrop-filter:blur(calc(var(--engawa-blur) * .3)) saturate(1.4) brightness(.98); backdrop-filter:blur(calc(var(--engawa-blur) * .3)) var(--engawa-lens,) saturate(1.4) brightness(.98);
}
.dark [data-engawa-reading="liquid"] > .engawa-page { --engawa-shine:#ffffff70; }
.engawa-capy-ink[data-half-wallpaper] {
  -webkit-mask-image:linear-gradient(to bottom, #000 0%, #000 25%, transparent 50%, transparent 100%);
  mask-image:linear-gradient(to bottom, #000 0%, #000 25%, transparent 50%, transparent 100%);
}
/* Fit the whole scene, cat included, above the same midpoint. */
.engawa-capy-ink[data-scene][data-half-wallpaper] {
  -webkit-mask-image:linear-gradient(to bottom, #000 42%, transparent 50%);
  mask-image:linear-gradient(to bottom, #000 42%, transparent 50%);
}
.engawa-capy-ink[data-scene][data-half-wallpaper] canvas { height:50%; }
.engawa-capy-ink canvas[data-characters] { image-rendering:auto; }
.engawa-capy-ink canvas.engawa-actors { z-index:1; }
/* A styled scene still drives the picture and the clicks from its own hidden canvas. */
.engawa-capy-ink[data-styled] > canvas:first-of-type { visibility:hidden; }
[data-engawa-playable] { cursor:grab; }
[data-engawa-playable="sun"], [data-engawa-playable="cloud"], [data-engawa-playable="prop"] { cursor:pointer; }
[data-engawa-playable="held"], [data-engawa-playable="held"] * { cursor:grabbing !important; }

`;

export interface CapyEffect { update(settings: BackgroundSettings, image: string | null): void; dispose(): void; }

export const QUALITY_SCALE: Record<BackgroundSettings["quality"], number> = {
  performance: 1 / 4,
  balanced: 1 / 3,
  sharp: 1 / 2,
};
export const MAX_IMAGE_FRAMEBUFFER_PIXELS = 2_073_600;

// Settings whose change needs a fresh shader program and uniforms.
const SHADER_KEYS = ["scene", "recipe", "animals", "style", "characters", "characterColor", "characterAnimals", "backdrop", "scroll", "reading", "interactive", "enabled", "tint", "fit", "fps", "quality", "pattern", "dither", "photoMotion"] as const;
export function shaderSettingsChanged(previous: BackgroundSettings, next: BackgroundSettings): boolean {
  return SHADER_KEYS.some(key => JSON.stringify(previous[key]) !== JSON.stringify(next[key]));
}

/** A still photo with no texture motion only needs redrawing on resize. */
export function shaderAnimates(settings: BackgroundSettings, imageUrl: string | null): boolean {
  return !imageUrl || settings.photoMotion !== "still" || isAnimatedImage(imageUrl);
}

export function frameIsDue(lastDraw: number | null, now: number, fps: BackgroundSettings["fps"]): boolean {
  return lastDraw === null || now - lastDraw >= 1000 / fps;
}

export function canvasSize(width: number, height: number, quality: BackgroundSettings["quality"], imageBacked: boolean): { width: number; height: number } {
  const requestedScale = QUALITY_SCALE[quality];
  const scale = imageBacked
    ? Math.min(requestedScale, Math.sqrt(MAX_IMAGE_FRAMEBUFFER_PIXELS / (width * height)))
    : requestedScale;
  const round = imageBacked ? Math.floor : Math.round;
  return {
    width: Math.max(1, round(width * scale)),
    height: Math.max(1, round(height * scale)),
  };
}

/** The CSS mask that turns one side, or everything outside a circle, see-through. `foot` is space at the bottom that something else covers. */
export function edgeMask(edge: BackgroundSettings["edge"], fade: number, inverted = false, foot = "0px"): string {
  if (edge === "none" || !fade) return "none";
  const soft = Math.round(fade * 90), [out, full] = inverted ? ["#000", "transparent"] : ["transparent", "#000"], start = edge === "bottom" || edge === "all" ? foot : "0px";
  const end = (side: string, from = "0px") => `linear-gradient(to ${side}, ${out} ${from}, ${full} calc(${from} + ${soft}%))`;
  const both = (axis: string, to = "0px") => `linear-gradient(to ${axis}, ${out}, ${full} ${soft / 2}%, ${full} calc(${100 - soft / 2}% - ${to}), ${out} calc(100% - ${to}))`;
  return { top: end("bottom"), bottom: end("top", start), left: end("right"), right: end("left"), sides: both("right"), all: `${both("right")}, ${both("bottom", start)}`, circle: `radial-gradient(farthest-side at 50% calc(50% - ${foot} / 2), ${full} ${100 - soft}%, ${out})` }[edge];
}
let lenses = 0;
/** Red and green say how far each spot looks sideways and down: strongest at the rim, nothing in the middle. The bottom edge sits behind the composer. */
function lensFilter(id: string, w: number, h: number): string {
  const rim = Math.min(34, w / 9), map = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><linearGradient id="x"><stop stop-color="#000"/><stop offset="1" stop-color="#f00"/></linearGradient><linearGradient id="y" x2="0" y2="1"><stop stop-color="#000"/><stop offset="1" stop-color="#0f0"/></linearGradient><rect width="100%" height="100%"/><rect width="100%" height="100%" fill="url(#x)"/><rect width="100%" height="100%" fill="url(#y)" style="mix-blend-mode:screen"/><rect x="${rim}" y="${rim}" width="${w - rim * 2}" height="${h}" rx="${rim}" fill="#808000" style="filter:blur(${rim / 2.5}px)"/></svg>`;
  return `<svg width="0" height="0"><filter id="${id}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}" color-interpolation-filters="sRGB"><feImage href="data:image/svg+xml,${encodeURIComponent(map)}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/><feDisplacementMap in="SourceGraphic" in2="map" scale="${-rim * 3}" xChannelSelector="R" yChannelSelector="G"/></filter></svg>`;
}
function fadeOut(element: HTMLElement, ...shape: Parameters<typeof edgeMask>): void { element.style.maskImage = edgeMask(...shape); element.style.maskComposite = shape[2] ? "add" : "intersect"; }

export function mountCapyEffect(parent: HTMLElement, initial: BackgroundSettings, imageUrl: string | null): CapyEffect {
  const layer = document.createElement("div"); layer.className = "engawa-capy-layer"; layer.ariaHidden = "true";
  const air = document.createElement("div"); air.className = "engawa-capy-air";
  const ink = document.createElement("div"); ink.className = "engawa-capy-ink";
  const focus = document.createElement("div"); focus.className = "engawa-capy-focus";
  const fade = document.createElement("div"); fade.className = "engawa-capy-fade";
  layer.append(air, ink, focus, fade); parent.prepend(layer);
  const page = document.createElement("div"); page.className = "engawa-page"; page.ariaHidden = "true"; layer.after(page);
  /** Line the page up with the messages, and tell it how much the composer covers. */
  function align(): void {
    const column = parent.querySelector(".thread-scrollbar > div > .mx-auto")?.getBoundingClientRect(), foot = parent.querySelector<HTMLElement>("[data-scroll-footer]");
    if (column?.width) { page.style.left = `${column.left - parent.getBoundingClientRect().left}px`; page.style.width = `${column.width}px`; }
    page.style.setProperty("--engawa-foot-height", `${foot?.offsetHeight ?? 0}px`);
    bend();
  }
  // Only Chromium runs an SVG filter on what lies behind an element; others show the glass without the bend.
  const lens = /Chrome\//.test(navigator.userAgent) ? document.createElement("div") : null, lensId = `engawa-lens-${++lenses}`;
  if (lens) { lens.style.position = "absolute"; layer.append(lens); page.style.setProperty("--engawa-lens", `url(#${lensId})`); }
  function bend(): void {
    const { offsetWidth: w, offsetHeight: h } = page;
    if (!lens || settings.reading !== "liquid" || !w || !h || lens.dataset.size === `${w} ${h}`) return;
    lens.dataset.size = `${w} ${h}`; lens.innerHTML = lensFilter(lensId, w, h);
  }
  const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(align); sizes?.observe(parent);
  let settings = initial;
  let currentImage: string | null | undefined;
  let disposeShader = () => {};
  let scene: Scene | null = null;
  let stopped = false;
  let from: number | null = null;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  function scrolled(event: Event): void {
    const area = event.target;
    if (settings.reading !== "solid") align();
    if (settings.scroll === "still" || !(area instanceof HTMLElement) || area.clientHeight < parent.clientHeight * .5 || area.scrollHeight <= area.clientHeight) return;
    // Chats rest at the newest message, pages at their top.
    const top = area.scrollTop, distance = parent.id !== "thread-detail-timeline-panel" ? top : top < 0 ? -top : area.scrollHeight - area.clientHeight - top;
    const away = 1 - Math.exp(-Math.max(0, distance) / 1400), speed = from === null ? 0 : (distance - from) / area.clientHeight; from = distance;
    if (settings.scroll === "fade") ink.style.setProperty("--engawa-away", String(1 - away * .85));
    else if (scene) scene.scroll(away, speed);
    else if (settings.scroll === "parallax" && !reduced?.matches) ink.style.transform = `translateY(${(away * 8 - 4).toFixed(2)}%) scale(1.08)`;
  }
  parent.addEventListener("scroll", scrolled, { capture: true, passive: true });
  const theme = new MutationObserver(() => update(settings, currentImage ?? null, true));
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style", "data-color-theme", "data-theme"] });
  function update(next: BackgroundSettings, image: string | null, refresh = false): void {
    if (stopped) return;
    const previous = settings;
    settings = next;
    const dark = document.documentElement.classList.contains("dark");
    const live = settings.scene !== "none";
    if (live) image = null;
    // A pattern has no picture under it, so it is always made of dots.
    const style = !live && !image ? "dots" : settings.style;
    layer.style.display = settings.enabled ? "" : "none";
    parent.dataset.engawaReading = settings.reading;
    fadeOut(layer, settings.edge, settings.fade, settings.edgeInverted);
    fadeOut(page, settings.readingEdge, settings.readingFade, settings.readingInverted, "var(--engawa-foot-height)"); page.dataset.edge = settings.readingEdge; align();
    // BB reuses one pane for chats and New thread, which has no page of messages.
    page.hidden = parent.id === "root-compose-main-panel";
    for (const [name, value] of [["surface", `${settings.readingOpacity * 100}%`], ["footer", `${Math.max(55, settings.readingOpacity * 100)}%`], ["blur", `${settings.readingBlur}px`]]) parent.style.setProperty(`--engawa-${name}`, value!);
    if (settings.scroll !== previous.scroll) { from = null; ink.style.transform = ""; ink.style.removeProperty("--engawa-away"); }
    ink.style.opacity = `calc(var(--engawa-away, 1) * ${live ? settings.sceneOpacity : image ? settings.imageOpacity : Math.min(1, settings.intensity * (dark ? 1.1 : 1))})`;
    ink.style.mixBlendMode = image || live ? "normal" : dark ? "screen" : "multiply";
    ink.style.backgroundSize = settings.fit;
    // The settings toggle affects New thread only: show the top half of the
    // wallpaper with a fade to the theme background at the midpoint.
    fade.style.opacity = "0";
    focus.style.opacity = "0";
    if (settings.dimmerEnabled && parent.id !== "thread-detail-timeline-panel") ink.dataset.halfWallpaper = "";
    else delete ink.dataset.halfWallpaper;
    if (live) ink.dataset.scene = settings.scene;
    else delete ink.dataset.scene;
    if (image) { ink.dataset.image = ""; ink.style.backgroundImage = `url("${image}")`; }
    else { delete ink.dataset.image; ink.style.backgroundImage = "none"; }
    if (image !== currentImage || refresh || shaderSettingsChanged(previous, settings)) {
      currentImage = image;
      disposeShader(); scene = null;
      const read = (name: string, or: string) => getComputedStyle(parent).getPropertyValue(name).trim() || or;
      const color = style === "characters" ? read("--foreground", dark ? "#eeeeee" : "#222222") : settings.tint === "theme" ? read("--primary", "#5e6ad2") : dark ? "#606acc" : "#5e6ad2";
      let shader: Styled | null = null, mounted: Scene | null = null;
      if (settings.enabled && live) scene = mounted = mountScene(ink, settings, () => shader?.frame());
      if (settings.enabled && style !== "plain" && (!live || mounted)) shader = mountShader(ink, mounted?.canvas ?? image, color, { ...settings, style }, dark);
      // Without WebGL the plain picture stays in view.
      if (mounted && shader) { ink.dataset.styled = style; if (mounted.actors) { ink.append(mounted.actors); if (settings.characterAnimals === "characters") Object.assign(mounted.actors.style, glyphMask(settings.characters, CELL[settings.quality])); } shader.frame(); } else delete ink.dataset.styled;
      if (image && shader && style === "characters") ink.style.backgroundImage = "none";
      disposeShader = () => { shader?.dispose(); mounted?.dispose(); };
    }
  }
  update(initial, imageUrl);
  return { update, dispose() { if (stopped) return; stopped = true; theme.disconnect(); parent.removeEventListener("scroll", scrolled, true); disposeShader(); sizes?.disconnect(); layer.remove(); page.remove(); delete parent.dataset.engawaReading; for (const name of ["surface", "footer", "blur"]) parent.style.removeProperty(`--engawa-${name}`); } };
}

interface Styled { frame(): void; dispose(): void }
/** Draw a scene, an image or a pattern as dots or characters. Null when WebGL is unavailable. */
function mountShader(parent: HTMLElement, source: string | HTMLCanvasElement | null, color: string, settings: BackgroundSettings, dark: boolean): Styled | null {
  const drawn = source instanceof HTMLCanvasElement ? source : null, imageUrl = drawn ? null : source as string | null, characters = settings.style === "characters";
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha:true, antialias:false, depth:false, stencil:false, premultipliedAlpha:true, preserveDrawingBuffer:false });
  if (!gl) return null; // Keep the source image/gradient when WebGL is unavailable.
  let disposed = false;
  let frame = 40000;
  let raf = 0;
  let previous: number | null = null;
  let lastDraw: number | null = null;
  let visible = true;
  let lost = false;
  let imageReady = source === null;
  let image: HTMLImageElement | null = null;
  let texture: WebGLTexture | null = null;
  let glyphs: WebGLTexture | null = null;
  let frames = 0;
  let timeUniform: WebGLUniformLocation | null = null;
  let resolutionUniform: WebGLUniformLocation | null = null;
  let pixelRatioUniform: WebGLUniformLocation | null = null;
  const shaders: WebGLShader[] = [];
  const program = gl.createProgram();
  const buffer = gl.createBuffer();
  function releaseGl() {
    if (texture) gl!.deleteTexture(texture);
    if (glyphs) gl!.deleteTexture(glyphs);
    if (buffer) gl!.deleteBuffer(buffer);
    if (program) gl!.deleteProgram(program);
    shaders.forEach(shader => gl!.deleteShader(shader));
  }
  try {
    if (!program || !buffer) throw new Error("WebGL allocation failed");
    for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX_SHADER], [gl.FRAGMENT_SHADER, characters ? CHARACTER_SHADER : source ? ANIMATED_PHOTO_SHADER : DITHERING_SHADER]] as const) {
      const shader = gl.createShader(type);
      if (!shader) throw new Error("Shader allocation failed");
      shaders.push(shader);
      const precision = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.MEDIUM_FLOAT);
      gl.shaderSource(shader, precision && precision.precision < 23 ? code.replace(/precision mediump float/g, "precision highp float") : code);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "Shader compile failed");
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "Shader link failed");
    gl.useProgram(program);
    timeUniform = gl.getUniformLocation(program, "u_time");
    resolutionUniform = gl.getUniformLocation(program, "u_resolution");
    pixelRatioUniform = gl.getUniformLocation(program, "u_pixelRatio");
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(position); gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const values: Record<string, number> = { u_originX:.5,u_originY:.5,u_worldWidth:0,u_worldHeight:0,u_fit:source ? (drawn || settings.fit === "cover" ? 2 : 1) : 0,u_scale:source ? 1 : 2,u_rotation:0,u_offsetX:0,u_offsetY:0,...patternUniforms(settings),u_pxSize:source ? 2 : 3,u_colorSteps:4 };
    for (const [key, value] of Object.entries(values)) gl.uniform1f(gl.getUniformLocation(program, key), value);
    const probe = document.createElement("canvas"); probe.width = probe.height = 1;
    const ctx = probe.getContext("2d");
    let rgba = [94/255,106/255,210/255,1];
    if (ctx) { ctx.fillStyle = color; ctx.fillRect(0,0,1,1); rgba = Array.from(ctx.getImageData(0,0,1,1).data).map(v=>v/255); }
    gl.uniform4fv(gl.getUniformLocation(program,"u_colorFront"),rgba);
    gl.uniform4f(gl.getUniformLocation(program,"u_colorBack"),0,0,0,0);
    if (characters) {
      gl.uniform4f(gl.getUniformLocation(program,"u_ink"),rgba[0]!,rgba[1]!,rgba[2]!,settings.characterColor === "text" ? 1 : 0);
      gl.uniform1f(gl.getUniformLocation(program,"u_dark"),dark ? 1 : 0); gl.uniform1f(gl.getUniformLocation(program,"u_backdrop"),settings.backdrop);
      const ratio = Math.min(2, window.devicePixelRatio || 1), cell = CELL[settings.quality].map(side => Math.round(side * ratio)) as [number, number], sheet = drawGlyphs(settings.characters, cell);
      gl.uniform2f(gl.getUniformLocation(program,"u_cell"),...cell); gl.uniform1f(gl.getUniformLocation(program,"u_count"),sheet.count); gl.uniform1i(gl.getUniformLocation(program,"u_glyphs"),1);
      glyphs = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,glyphs);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sheet.canvas);
      for (const [key, value] of [[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST]] as const) gl.texParameteri(gl.TEXTURE_2D,key,value);
      gl.activeTexture(gl.TEXTURE0); canvas.dataset.characters = "";
    } else if (source) {
      gl.uniform1i(gl.getUniformLocation(program,"u_originalColors"),1);
      gl.uniform1i(gl.getUniformLocation(program,"u_inverted"),0);
      gl.uniform4f(gl.getUniformLocation(program,"u_colorHighlight"),1,1,1,1);
    }
  } catch (error) {
    console.warn("Engawa: Capy shader unavailable", error);
    releaseGl(); gl.getExtension("WEBGL_lose_context")?.loseContext(); return null;
  }
  parent.append(canvas);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const frameInterval = 1000 / settings.fps;
  // A live scene sets the pace itself, and still text only needs one frame.
  const animates = !drawn && (characters ? isAnimatedImage(imageUrl) : shaderAnimates(settings, imageUrl));
  let player: FramePlayer | null = null;
  const loading = new AbortController();
  function draw(now = performance.now()): void {
    if (disposed || lost || !imageReady || !canvas.width || !canvas.height) return;
    gl!.useProgram(program);
    gl!.uniform1f(timeUniform,frame * .001);
    gl!.clear(gl!.COLOR_BUFFER_BIT); gl!.drawArrays(gl!.TRIANGLES,0,6);
    lastDraw = now;
    if (canvas.dataset.rendered !== "true") canvas.dataset.rendered = "true";
  }
  function tick(now: number) {
    raf = 0;
    if (disposed || lost || document.hidden || !visible || reduced.matches) return;
    if (previous !== null) frame += Math.min(now-previous, frameInterval) * .5;
    previous = now;
    // A due GIF frame draws immediately so the FPS cap never drops its frames.
    const gifFrame = player?.advance(now) ?? null;
    if (gifFrame) upload(gifFrame);
    if (gifFrame || frameIsDue(lastDraw, now, settings.fps)) draw(now);
    raf = requestAnimationFrame(tick);
  }
  function schedule() {
    cancelAnimationFrame(raf); raf = 0; previous = null;
    if (!disposed && !lost && !document.hidden && visible) {
      const now = performance.now();
      if (frameIsDue(lastDraw, now, settings.fps)) draw(now);
      if (animates && !reduced.matches) raf = requestAnimationFrame(tick);
    }
  }
  function resize() {
    const {clientWidth: width, clientHeight: height} = canvas;
    if (disposed || lost || width <= 0 || height <= 0) return;
    // Dots made from a live scene are finer than its pixels, so they shade instead of repeating them.
    const ratio = Math.min(2, window.devicePixelRatio || 1), quality = drawn && settings.quality !== "sharp" ? ({ performance: "balanced", balanced: "sharp" } as const)[settings.quality] : settings.quality;
    const size = characters ? { width: Math.round(width * ratio), height: Math.round(height * ratio) } : canvasSize(width, height, quality, Boolean(source));
    canvas.width = size.width; canvas.height = size.height;
    gl!.viewport(0,0,canvas.width,canvas.height);
    gl!.useProgram(program);
    gl!.uniform2f(resolutionUniform,canvas.width,canvas.height);
    gl!.uniform1f(pixelRatioUniform,Math.max(1 / (source ? 2 : 3),canvas.width/width));
    draw();
  }
  function upload(source: TexImageSource): void {
    gl!.bindTexture(gl!.TEXTURE_2D,texture);
    gl!.texImage2D(gl!.TEXTURE_2D,0,gl!.RGBA,gl!.RGBA,gl!.UNSIGNED_BYTE,source);
  }
  function useTexture(source: TexImageSource, width: number, height: number): void {
    texture = gl!.createTexture(); gl!.activeTexture(gl!.TEXTURE0); gl!.bindTexture(gl!.TEXTURE_2D,texture);
    gl!.texParameteri(gl!.TEXTURE_2D,gl!.TEXTURE_WRAP_S,gl!.CLAMP_TO_EDGE); gl!.texParameteri(gl!.TEXTURE_2D,gl!.TEXTURE_WRAP_T,gl!.CLAMP_TO_EDGE);
    gl!.texParameteri(gl!.TEXTURE_2D,gl!.TEXTURE_MIN_FILTER,gl!.LINEAR); gl!.texParameteri(gl!.TEXTURE_2D,gl!.TEXTURE_MAG_FILTER,gl!.LINEAR);
    upload(source);
    gl!.useProgram(program); gl!.uniform1i(gl!.getUniformLocation(program!,"u_image"),0);
    gl!.uniform1f(gl!.getUniformLocation(program!,"u_imageAspectRatio"),width/height);
    if (characters) gl!.uniform2f(gl!.getUniformLocation(program!,"u_range"),...lightRange(source as CanvasImageSource));
    imageReady = true; resize(); schedule();
  }
  function loadStill(url: string): void {
    image = new Image();
    image.onload = () => { if (!disposed && !lost && image) useTexture(image, image.naturalWidth, image.naturalHeight); };
    image.onerror = () => { canvas.style.visibility = "hidden"; };
    image.src = url;
  }
  if (imageUrl && isAnimatedImage(imageUrl)) {
    openAnimatedImage(imageUrl, loading.signal).then(opened => {
      if (!opened) { if (!disposed) loadStill(imageUrl); return; } // No WebCodecs: show the first frame.
      if (disposed || lost) { opened.dispose(); return; }
      player = opened;
      const first = opened.current as VideoFrame;
      useTexture(first, first.displayWidth || 1, first.displayHeight || 1);
    }).catch(error => {
      if (disposed) return;
      console.warn("Engawa: animated image unavailable", error);
      loadStill(imageUrl);
    });
  } else if (imageUrl) loadStill(imageUrl);
  function onLost(event: Event) { event.preventDefault(); lost = true; cancelAnimationFrame(raf); canvas.style.visibility = "hidden"; }
  // A context loss falls back to the original image/gradient. A plugin reload
  // or appearance change retries with a fresh context.
  canvas.addEventListener("webglcontextlost",onLost);
  const resizeObserver = new ResizeObserver(resize); resizeObserver.observe(canvas);
  const intersection = new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??true;schedule();}); intersection.observe(parent);
  document.addEventListener("visibilitychange",schedule); reduced.addEventListener("change",schedule);
  resize(); schedule();
  /** Copy the scene's latest picture into the style. */
  function drawScene(): void {
    if (!drawn || disposed || lost || !drawn.width) return;
    if (!texture) { useTexture(drawn, drawn.width, drawn.height); return; }
    gl!.useProgram(program); gl!.uniform1f(gl!.getUniformLocation(program!,"u_imageAspectRatio"),drawn.width/drawn.height);
    // The light changes slowly, so measuring it now and then is enough.
    if (characters && ++frames % 40 === 0) gl!.uniform2f(gl!.getUniformLocation(program!,"u_range"),...lightRange(drawn));
    frame += reduced.matches ? 0 : 62; upload(drawn); draw();
  }
  return { frame: drawScene, dispose() {
    if (disposed) return; disposed = true; cancelAnimationFrame(raf);
    resizeObserver.disconnect(); intersection.disconnect(); document.removeEventListener("visibilitychange",schedule); reduced.removeEventListener("change",schedule);
    canvas.removeEventListener("webglcontextlost",onLost);
    if (image) { image.onload = null; image.onerror = null; image.src = ""; }
    loading.abort(); player?.dispose(); player = null;
    releaseGl(); gl!.getExtension("WEBGL_lose_context")?.loseContext(); canvas.remove();
  } };
}
