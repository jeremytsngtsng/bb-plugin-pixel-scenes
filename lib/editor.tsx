import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useBbContext, useRealtime, useRpc } from "@get-bb/plugin-sdk/app";
import type { rpcContract } from "../server.ts";
import { paintPortrait } from "./animal.ts";
import { castOf, coatsOf, companion, KINDS, kindName, lookOf, MAX_COMPANIONS, type Avatar, type Companion } from "./avatars.ts";
import { backgroundRules, LOCAL_CHANGE, markPlace, notifyChange } from "./background.ts";
import { CAPY_CSS, edgeMask, mountCapyEffect, type CapyEffect } from "./capy-effect.ts";
import { CHARACTER_SETS } from "./characters.ts";
import { CHANGED, defaults, forPlace, imageUrl, isAnimatedImage, readDeviceChoice, SLOT_COUNT, snapshotSchema, writeDeviceChoice, type BackgroundSettings, type DeviceChoice, type SetTheme, type Snapshot, type Theme } from "./model.ts";
import { hex, lightAt } from "./paint.ts";
import { listPalettes, readDevicePalette, writeDevicePalette, type PaletteOption } from "./palette.ts";
import { BUILT_IN, BUILT_INS, MAX_PROMPT } from "./recipe.ts";
import { paintThumb, recipeFor } from "./scene.ts";
import { readImage } from "./upload.ts";

type Settings = BackgroundSettings;
type Options<T extends string> = readonly (readonly [value: T, label: string, help?: string])[];
const TABS: Options<"scene" | "animals" | "style" | "reading" | "motion" | "more"> = [["scene", "Scene"], ["animals", "Pets"], ["style", "Style"], ["reading", "Reading area"], ["motion", "Motion"], ["more", "More"]];
const STYLE: Options<Settings["style"]> = [["plain", "Pixels", "As painted"], ["dots", "Dots", "Fine dithering"], ["characters", "Characters", "Drawn with text"]];
const EDGE: Options<Settings["edge"]> = [["none", "None"], ["top", "From top"], ["bottom", "From bottom"], ["left", "From left"], ["right", "From right"], ["sides", "Both sides"], ["all", "All edges"], ["circle", "Circle"]];
const READING: Options<Settings["reading"]> = [["solid", "Solid", "Plain page"], ["tinted", "Tinted", "See-through page"], ["glass", "Glass", "Frosted page"], ["liquid", "Liquid glass", "Bends the scene"], ["clear", "Transparent", "No page"]];
const PAPER = [["#e0b070", "Sand"], ["#e58aa0", "Rose"], ["#7fb58a", "Sage"], ["#6aa6d8", "Sky"], ["#9a8ae0", "Lavender"], ["#808080", "Gray"]] as const;
const SCROLL: Options<Settings["scroll"]> = [["still", "Still", "Stays put"], ["parallax", "Look up", "Older messages reveal more sky"], ["fade", "Fade away", "Dims as you read back"], ["breeze", "Breeze", "Scrolling stirs the plants"]];
const SIZE: Options<Settings["quality"]> = [["sharp", "Fine"], ["balanced", "Medium"], ["performance", "Coarse"]];
const DITHER: Options<Settings["dither"]> = [["random", "Grain"], ["2x2", "2×2"], ["4x4", "4×4"], ["8x8", "8×8"]];
const PATTERN: Options<Settings["pattern"]> = [["noise", "Drifting noise"], ["warp", "Warp"], ["dots", "Falling dots"], ["wave", "Sine wave"], ["ripple", "Ripple"], ["swirl", "Swirl"], ["sphere", "Lit sphere"]];
const MOTION: Options<Settings["motion"]> = [["auto", "Automatic", "Saves power while unplugged"], ["full", "Full", "Always lively"], ["saver", "Battery saver", "Slower, rests when you leave"], ["off", "Off", "One still picture"]];
const SHIMMER: Options<Settings["photoMotion"]> = [["wave", "Wave"], ["ripple", "Ripple"], ["drift", "Diagonal drift"], ["shimmer", "Shimmer"], ["still", "Still"]];
const SCENE_IDEAS = [
  ["Rainy village", "A rainy mountain village with glowing lanterns, two shiba dogs and a calico cat"],
  ["Farm", "A sunny farm with a red-roofed house, three sheep, a cow and a brown rabbit among the daisies"],
  ["Robot garden", "A lavender field below a tall city, looked after by two small robots and a hamster"],
  ["Snowy woods", "A snowy pine forest with a red fox, two penguins and soft falling snow"],
  ["Bamboo pandas", "A misty bamboo grove with two pandas, drawn in fine dots, fading out at the bottom"],
  ["Text sea", "A calm sea at the end of summer with one black cat, drawn with text characters"],
] as const;
const CHANGE_IDEAS = [["Make it rain", "Keep the scene, but make it rain"], ["Add friends", "Keep the scene and add two ducks and a puppy"], ["Autumn", "Turn the same place into late autumn with red trees and falling leaves"], ["Glass", "Keep the scene and make the reading area frosted glass"]] as const;
const AVATAR_IDEAS = [
  ["Tiny dragon", "A tiny green dragon with little horns, a cream belly and a long tail"], ["Ghost", "A friendly white ghost that floats, with a red bow"], ["Wizard cat", "A black cat with a purple wizard hat and yellow eyes"],
  ["Red panda", "A red panda with a bushy striped tail and a green scarf"], ["Bee robot", "A yellow robot with black panels, an antenna and glowing blue eyes"], ["Royal frog", "A plump green frog wearing a gold crown"],
] as const;

const message = (cause: unknown): string => cause instanceof Error ? cause.message : String(cause);
const NOON = lightAt(12, [hex("#5ea6e0"), hex("#5ea6e0"), hex("#bfe3f2")]);
type Project = { id: string; name: string };

/** Native radio buttons, so arrow keys and screen readers work without extra code. */
function Pick<T extends string>({ label, value, options, onChange, cards = false, children }: { label: string; value: T; options: Options<T>; onChange: (value: T) => void; cards?: boolean; children?: (value: T) => ReactNode }) {
  const name = useId();
  return <fieldset className={cards ? "pixel-scenes-cards" : "pixel-scenes-pick"}><legend>{label}</legend><div>{options.map(([option, text, help]) => <label key={option}>
    <input type="radio" name={name} value={option} checked={value === option} onChange={() => onChange(option)} />{children?.(option)}<span>{text}{help && <small>{help}</small>}</span>
  </label>)}</div></fieldset>;
}
/** Which part fades away, how far, and whether to swap the two parts. */
function Fade({ label, none = "None", edge, inverted, fade, onChange }: { label: string; none?: string; edge: Settings["edge"]; inverted: boolean; fade: number; onChange: (next: { edge?: Settings["edge"]; inverted?: boolean; fade?: number }) => void }) {
  return <>
    <Pick label={label} value={edge} options={EDGE.map(([value, text]) => [value, value === "none" ? none : text] as const)} onChange={next => onChange({ edge: next })}>{value => <i className="pixel-scenes-shape" aria-hidden="true" style={{ maskImage: edgeMask(value, .8, inverted), maskComposite: inverted ? "add" : "intersect" }} />}</Pick>
    {edge !== "none" && <><Slide label="Fade length" value={fade} onChange={next => onChange({ fade: next })} /><Switch label="Invert" help="Swap the part that shows and the part that fades." checked={inverted} onChange={next => onChange({ inverted: next })} /></>}
  </>;
}
function Slide({ label, value, max = 1, unit = "%", onChange }: { label: string; value: number; max?: number; unit?: string; onChange: (value: number) => void }) {
  const id = useId();
  return <div className="pixel-scenes-slide"><label htmlFor={id}>{label}</label><output htmlFor={id}>{Math.round(unit === "%" ? value * 100 : value)}{unit}</output><input id={id} type="range" min="0" max={max} step={max / 100} value={value} onChange={event => onChange(Number(event.target.value))} /></div>;
}
function Switch({ label, help, checked, onChange }: { label: string; help: string; checked: boolean; onChange: (value: boolean) => void }) {
  const id = useId();
  return <label className="pixel-scenes-switch"><span>{label}<small id={id}>{help}</small></span><input type="checkbox" role="switch" aria-label={label} aria-describedby={id} checked={checked} onChange={event => onChange(event.target.checked)} /></label>;
}
function Choose<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Options<T>; onChange: (value: T) => void }) {
  return <label className="pixel-scenes-select">{label}<select value={value} onChange={event => onChange(event.target.value as T)}>{options.map(([option, text]) => <option key={option} value={option}>{text}</option>)}</select></label>;
}
function Portrait({ look }: { look: Avatar }) {
  const canvas = useRef<HTMLCanvasElement>(null), key = JSON.stringify(look);
  useLayoutEffect(() => { const ctx = canvas.current?.getContext("2d"); if (ctx) paintPortrait(ctx, JSON.parse(key) as Avatar, NOON); }, [key]);
  return <canvas ref={canvas} className="pixel-scenes-portrait" width={38} height={32} aria-hidden="true" />;
}
function Thumb({ settings, image }: { settings: Pick<Settings, "scene" | "recipe">; image: string | null }) {
  const canvas = useRef<HTMLCanvasElement>(null), { scene, recipe } = settings;
  useLayoutEffect(() => { const ctx = canvas.current?.getContext("2d"); if (ctx) paintThumb(ctx, recipeFor({ scene, recipe })); }, [scene, recipe]);
  if (scene !== "none") return <canvas ref={canvas} width={176} height={110} aria-hidden="true" />;
  return image ? <img src={image} alt="" /> : <span className="pixel-scenes-dots" />;
}
function Preview({ settings, image }: { settings: Settings; image: string | null }) {
  const anchor = useRef<HTMLSpanElement>(null), effect = useRef<CapyEffect | null>(null);
  useEffect(() => { const mounted = mountCapyEffect(anchor.current!.parentElement!, settings, image); effect.current = mounted; return () => { mounted.dispose(); effect.current = null; }; }, []);
  useEffect(() => { effect.current?.update(settings, image); }, [settings, image]);
  return <div className="pixel-scenes-preview"><span ref={anchor} hidden /><div className="pixel-scenes-preview-page"><b>Your messages</b><p>This is how words sit on your scene. Poke a pet, or pick it up and toss it.</p></div></div>;
}
/** A prompt box with ready-made ideas. An idea fills the box; it never submits by itself. */
function PromptBox({ label, help, ideas, start = "", action, working, busy, onSubmit, children }: { label: string; help: string; ideas: readonly (readonly [string, string])[]; start?: string; action: string; working: string; busy: boolean; onSubmit: (prompt: string) => Promise<boolean>; children?: ReactNode }) {
  const id = useId(), [text, setText] = useState(start), [running, setRunning] = useState(false), box = useRef<HTMLTextAreaElement>(null);
  // Autofilled text is selected, so typing replaces it.
  useEffect(() => { if (start) { box.current?.focus(); box.current?.select(); } }, [start]);
  async function submit() { if (!text.trim() || busy) return; setRunning(true); const done = await onSubmit(text.trim()); setRunning(false); if (done) setText(""); }
  return <form className="pixel-scenes-prompt" onSubmit={event => { event.preventDefault(); void submit(); }}>
    <label htmlFor={id}>{label}</label>
    <div className="pixel-scenes-chips" role="group" aria-label="Ideas">{ideas.map(([name, idea]) => <button key={name} type="button" disabled={busy} title={idea} onClick={() => { setText(idea); box.current?.focus(); }}>{name}</button>)}</div>
    <textarea ref={box} id={id} rows={3} maxLength={MAX_PROMPT} aria-describedby={`${id}-help`} placeholder="Pick an idea above, or describe your own" value={text} disabled={busy} onChange={event => setText(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !event.nativeEvent.isComposing) { event.preventDefault(); void submit(); } }} />
    <div className="pixel-scenes-row"><small id={`${id}-help`}>{help}</small>{children}<button type="submit" className="pixel-scenes-primary" disabled={busy || !text.trim()}>{running ? working : action}</button></div>
  </form>;
}

export function BackgroundEditor({ threadId, projectId }: { threadId?: string; projectId?: string | null }) {
  const context = useBbContext(), rpc = useRpc<typeof rpcContract>(), thread = threadId ?? context.threadId ?? null, project = projectId ?? context.projectId ?? null;
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null), [settings, setSettings] = useState<Settings>(defaults), [tab, setTab] = useState<(typeof TABS)[number][0]>("scene");
  const [projects, setProjects] = useState<Project[]>([]), [place, setPlace] = useState("default");
  const [device, setDevice] = useState<DeviceChoice>(readDeviceChoice), [palette, setPalette] = useState(() => readDevicePalette() ?? ""), [palettes, setPalettes] = useState<PaletteOption[]>([]);
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [status, setStatus] = useState("");
  const [creating, setCreating] = useState<{ id: number | null; look: Avatar | null; start: string } | null>(null), [naming, setNaming] = useState<string | null>(null), [slot, setSlot] = useState(1), [resetting, setResetting] = useState(false);
  const file = useRef<HTMLInputElement>(null), pending = useRef<{ settings: Settings; timer: number } | null>(null), latest = useRef<Settings>(defaults), shownNow = useRef<Snapshot | null>(null), requests = useRef(0);

  const accept = useCallback((value: Snapshot) => { shownNow.current = value; setSnapshot(value); if (!pending.current) { latest.current = value.settings; setSettings(value.settings); } }, []);
  const refresh = useCallback(() => { const request = ++requests.current; void rpc.call("get", null).then(value => { if (request === requests.current) accept(value); }).catch(cause => setError(message(cause))); }, [rpc, accept]);
  useRealtime(CHANGED, refresh);
  useEffect(() => {
    const controller = new AbortController(), { signal } = controller;
    refresh(); listPalettes(signal).then(setPalettes).catch(() => {});
    fetch("/api/v1/projects", { credentials: "same-origin", signal }).then(response => response.ok ? response.json() as Promise<Project[]> : []).then(setProjects).catch(() => {});
    window.addEventListener(LOCAL_CHANGE, event => { const value = snapshotSchema.safeParse((event as CustomEvent).detail); if (value.success) accept(value.data); }, { signal });
    return () => controller.abort();
  }, [refresh, accept]);

  /** Every call answers with the whole snapshot, which goes to the wallpaper at once. */
  const run = useCallback(async (work: () => Promise<Snapshot>, done = "Saved"): Promise<boolean> => {
    setError(null); requests.current++;
    try { const value = await work(); requests.current++; accept(value); notifyChange(value); setStatus(done); return true; }
    catch (cause) { setError(message(cause)); setStatus(""); refresh(); return false; }
  }, [accept, refresh]);
  const flush = useCallback(async () => {
    const waiting = pending.current; if (!waiting) return true;
    clearTimeout(waiting.timer); pending.current = null;
    if (shownNow.current) notifyChange({ ...shownNow.current, settings: waiting.settings }); // The page need not wait for the server.
    return run(() => rpc.call("apply", { settings: waiting.settings, image: { action: "keep" } }));
  }, [rpc, run]);
  useEffect(() => () => { void flush(); }, [flush]);
  /** Changes show in the preview at once, then on the page, then save themselves. */
  function change(patch: Partial<Settings>) {
    const next = { ...latest.current, ...patch }; latest.current = next; setSettings(next); setStatus("Saving…");
    clearTimeout(pending.current?.timer); pending.current = { settings: next, timer: window.setTimeout(() => void flush(), 150) };
  }
  async function guarded(work: () => Promise<boolean>): Promise<boolean> { if (busy) return false; setBusy(true); await flush(); try { return await work(); } catch (cause) { setError(message(cause)); return false; } finally { setBusy(false); } }

  const scope = place.split(":")[0] as SetTheme["scope"], target = scope === "default" ? null : place.slice(scope.length + 1);
  const current = useMemo(() => snapshot && { ...snapshot, settings }, [snapshot, settings]);
  const shown = current && forPlace(current, "shared", scope === "thread" ? { thread: target!, project: project ?? undefined } : scope === "project" ? { project: target! } : {});
  const chosen: Theme | null = scope === "default" ? null : snapshot?.themes?.[scope][target!] ?? null;
  // A thread or project that shows a saved look keeps that look's own style.
  const used = snapshot?.themes?.thread[thread ?? ""] ?? snapshot?.themes?.project[project ?? ""], look = used?.startsWith("slot:") ? snapshot?.slots.find(saved => `slot:${saved.slot}` === used) : undefined;
  const image = imageUrl(shown?.image ?? null), own = imageUrl(snapshot?.image ?? null), recipe = recipeFor(settings), live = settings.scene !== "none", style = !live && !own ? "dots" : settings.style;
  const preview = useMemo(() => ({ ...(shown?.settings ?? settings), dimmerEnabled: false, enabled: shown?.settings.enabled ?? true, newThreadOnly: false }), [JSON.stringify(shown?.settings ?? settings)]);

  const animals = settings.animals ?? (live ? recipe.animals : []), total = animals.reduce((sum, entry) => sum + entry.count, 0);
  const same = (a: Companion, b: Companion) => a.kind === b.kind && a.coat === b.coat && a.look?.name === b.look?.name;
  const setAnimals = (next: Companion[]) => change({ animals: next.filter(entry => entry.count > 0) });
  function add(entry: Companion) { if (total >= MAX_COMPANIONS) return; const at = animals.findIndex(other => same(other, entry)); setAnimals(at < 0 ? [...animals, entry] : animals.map((other, i) => i === at ? { ...other, count: other.count + 1 } : other)); }

  const chooseTheme = (theme: Theme | null) => void guarded(() => run(() => rpc.call("setTheme", { scope, id: target, theme })));
  const upload = (picked: File | undefined) => { if (picked) void guarded(async () => { const { dataUrl } = await readImage(picked); return run(() => rpc.call("apply", { settings: { ...latest.current, scene: "none" }, image: { action: "replace", name: picked.name.slice(0, 160), dataUrl } })); }); };
  const paint = (prompt: string) => guarded(async () => {
    const { recipe, name, look } = await rpc.call("compose", { prompt, recipe: latest.current.scene === "custom" ? latest.current.recipe : "" });
    // A painted scene brings its own animals.
    return run(() => rpc.call("apply", { settings: { ...latest.current, ...look, scene: "custom", recipe, animals: null }, image: { action: "keep" } }), `Painted “${name}”`);
  });
  const create = (prompt: string) => guarded(async () => {
    const before = creating!, look = await rpc.call("composeAvatar", { prompt, look: before.look });
    if (!await run(() => rpc.call("saveAvatar", { id: before.id, look }), `${look.name} is ready`)) return false;
    const old = JSON.stringify(before.look), base = latest.current.animals ?? (live ? recipe.animals : []);
    const next = before.look ? base.map(entry => JSON.stringify(entry.look) === old ? { ...entry, look } : entry) : base.reduce((sum, entry) => sum + entry.count, 0) < MAX_COMPANIONS ? [...base, { kind: "custom" as const, coat: "", count: 1, look }] : base;
    if (JSON.stringify(next) !== JSON.stringify(base)) change({ animals: next });
    setCreating(null); return true;
  });
  const saveLook = () => void guarded(async () => { const done = await run(() => rpc.call("apply", { settings: latest.current, image: { action: "keep" }, saveSlot: { slot, name: naming!.trim() || `Look ${slot}` } }), "Look saved"); if (done) setNaming(null); return done; });
  const startNaming = () => { const empty = Array.from({ length: SLOT_COUNT }, (_, i) => i + 1).find(n => !snapshot?.slots.some(saved => saved.slot === n)); setSlot(empty ?? 1); setNaming(live ? recipe.name : snapshot?.image?.name.replace(/\.\w+$/, "") ?? "My look"); };

  const tile = (key: string, name: string, pressed: boolean, act: () => void, art: ReactNode, remove?: () => void) => <div className="pixel-scenes-tile" key={key}><button type="button" aria-pressed={pressed} disabled={busy || !snapshot} onClick={act}><span className="pixel-scenes-art">{art}</span><span className="pixel-scenes-name">{name}</span></button>{remove && <button type="button" className="pixel-scenes-remove" disabled={busy} aria-label={`Delete ${name}`} title={`Delete ${name}`} onClick={remove}>×</button>}</div>;
  const everywhere = scope === "default";
  const scenes = <>
    <label className="pixel-scenes-select">Show in<select value={place} onChange={event => setPlace(event.target.value)}>
      <option value="default">Everywhere</option>
      {thread && <option value={`thread:${thread}`}>This thread only</option>}
      {[...projects].sort((a, b) => Number(b.id === project) - Number(a.id === project)).map(({ id, name }) => <option key={id} value={`project:${id}`}>{id === project ? `This project: ${name}` : `Project: ${name}`}</option>)}
    </select></label>
    <div className="pixel-scenes-tiles">
      {!everywhere && tile("same", scope === "thread" ? "Same as project" : "Same as everywhere", chosen === null, () => chooseTheme(null), <span className="pixel-scenes-sign" aria-hidden="true">↺</span>)}
      {BUILT_INS.map(name => tile(name, BUILT_IN[name].name, everywhere ? settings.scene === name : chosen === name, () => everywhere ? change({ scene: name }) : chooseTheme(name), <Thumb settings={{ scene: name, recipe: "" }} image={null} />))}
      {everywhere && settings.recipe && tile("custom", recipeFor({ scene: "custom", recipe: settings.recipe }).name, settings.scene === "custom", () => change({ scene: "custom" }), <Thumb settings={{ scene: "custom", recipe: settings.recipe }} image={null} />)}
      {everywhere && tile("image", own ? "Your image" : "Add an image", !live && own !== null, () => own ? change({ scene: "none" }) : file.current?.click(), own ? <img src={own} alt="" /> : <span className="pixel-scenes-sign" aria-hidden="true">↥</span>)}
      {everywhere && !own && tile("pattern", "Pattern", !live, () => change({ scene: "none" }), <Thumb settings={{ scene: "none", recipe: "" }} image={null} />)}
      {!everywhere && tile("off", "Plain", chosen === "off", () => chooseTheme("off"), <span className="pixel-scenes-sign" aria-hidden="true">∅</span>)}
      {!everywhere && snapshot?.slots.map(saved => tile(`slot:${saved.slot}`, saved.name, chosen === `slot:${saved.slot}`, () => chooseTheme(`slot:${saved.slot}` as Theme), <Thumb settings={saved.settings} image={imageUrl(saved.image)} />))}
    </div>
    <input ref={file} type="file" hidden accept="image/png,image/jpeg,image/gif" aria-label="Upload an image" onChange={event => { upload(event.target.files?.[0]); event.target.value = ""; }} />
    {!everywhere && <p className="pixel-scenes-note">To use your own scene or image here, make it under “Everywhere” and save it as a look.</p>}
    {everywhere && !live && own && <div className="pixel-scenes-row"><span className="pixel-scenes-name">{snapshot?.image?.name}</span><button type="button" disabled={busy} onClick={() => file.current?.click()}>Replace</button><button type="button" disabled={busy} onClick={() => void guarded(() => run(() => rpc.call("apply", { settings: latest.current, image: { action: "remove" } }), "Image removed"))}>Remove</button></div>}
    {everywhere && <>
      <PromptBox label={settings.scene === "custom" ? "Change this scene, or describe a new one" : "Paint a scene from words"} help="Sent to Claude through your BB server." ideas={settings.scene === "custom" ? [...CHANGE_IDEAS, ...SCENE_IDEAS.slice(0, 3)] : SCENE_IDEAS} action="Paint" working="Painting…" busy={busy || !snapshot} onSubmit={paint} />
      <section aria-label="Saved looks"><h3>Saved looks</h3>
        <p className="pixel-scenes-note">A look keeps the scene, pets, style and reading area together.</p>
        <div className="pixel-scenes-tiles">
          {snapshot?.slots.map(saved => tile(`slot:${saved.slot}`, saved.name, snapshot.activeSlot === saved.slot, () => void guarded(() => run(() => rpc.call("activateSlot", { slot: saved.slot }), `Using ${saved.name}`)), <Thumb settings={saved.settings} image={imageUrl(saved.image)} />, () => void guarded(() => run(() => rpc.call("deleteSlot", { slot: saved.slot }), `${saved.name} deleted`))))}
          {naming === null && tile("save", "Save this look", false, startNaming, <span className="pixel-scenes-sign" aria-hidden="true">+</span>)}
        </div>
        {naming !== null && <form className="pixel-scenes-row" onSubmit={event => { event.preventDefault(); saveLook(); }}>
          <input aria-label="Look name" autoFocus maxLength={60} value={naming} onChange={event => setNaming(event.target.value)} />
          {(snapshot?.slots.length ?? 0) > 0 && <select aria-label="Save as" value={slot} onChange={event => setSlot(Number(event.target.value))}>{Array.from({ length: SLOT_COUNT }, (_, i) => i + 1).map(n => { const saved = snapshot?.slots.find(at => at.slot === n); return <option key={n} value={n}>{saved ? `Replace ${saved.name}` : `New (slot ${n})`}</option>; })}</select>}
          <button type="button" onClick={() => setNaming(null)}>Cancel</button><button type="submit" className="pixel-scenes-primary" disabled={busy}>Save</button>
        </form>}
      </section>
    </>}
  </>;

  const animalTile = (key: string, look: Avatar, entry: Companion, more?: ReactNode) => <div className="pixel-scenes-tile pixel-scenes-animal" key={key}><button type="button" disabled={!snapshot || total >= MAX_COMPANIONS} aria-label={`Add ${look.name}`} onClick={() => add(entry)}><Portrait look={look} /><span className="pixel-scenes-name">{look.name}</span></button>{more}</div>;
  const idea = AVATAR_IDEAS[(snapshot?.avatars?.length ?? 0) % AVATAR_IDEAS.length]!;
  const animalsTab = <>
    <div className="pixel-scenes-row"><h3>In your scene</h3><small>{total} of {MAX_COMPANIONS}</small>{settings.animals && live && <button type="button" onClick={() => change({ animals: null })}>Use this scene's own</button>}</div>
    {!live && <p className="pixel-scenes-note">Pets live in scenes. Pick a scene to see them.</p>}
    <ul className="pixel-scenes-cast">{animals.map((entry, i) => { const look = lookOf(entry), set = (next: Partial<Companion>) => setAnimals(animals.map((other, at) => at === i ? { ...other, ...next } : other)), coats = entry.kind === "custom" ? [] : coatsOf(entry.kind); return <li key={`${entry.kind} ${i}`}>
      <Portrait look={look} /><span className="pixel-scenes-name">{look.name}</span>
      {coats.length > 1 && <select aria-label={`${look.name} color`} value={coats.includes(entry.coat) ? entry.coat : coats[0]} onChange={event => set({ coat: event.target.value })}>{coats.map(coat => <option key={coat} value={coat}>{coat[0]!.toUpperCase() + coat.slice(1)}</option>)}</select>}
      <span className="pixel-scenes-count"><button type="button" aria-label={`One ${look.name} less`} onClick={() => set({ count: entry.count - 1 })}>−</button><output aria-label={`${look.name} count`}>{entry.count}</output><button type="button" aria-label={`One ${look.name} more`} disabled={total >= MAX_COMPANIONS} onClick={() => set({ count: entry.count + 1 })}>+</button></span>
    </li>; })}{animals.length === 0 && live && <li className="pixel-scenes-note">Nobody is here. Add someone below.</li>}</ul>
    <div className="pixel-scenes-row"><h3>Add</h3>{total >= MAX_COMPANIONS && <small>Full. Take one out first.</small>}</div>
    <div className="pixel-scenes-tiles pixel-scenes-animals">
      {(snapshot?.avatars ?? []).map(({ id, look }) => animalTile(`own-${id}`, look, { kind: "custom", coat: "", count: 1, look }, <span className="pixel-scenes-own"><button type="button" aria-label={`Change ${look.name}`} title={`Change ${look.name}`} onClick={() => setCreating({ id, look, start: "" })}>✎</button><button type="button" aria-label={`Delete ${look.name}`} title={`Delete ${look.name}`} disabled={busy} onClick={() => void guarded(() => run(() => rpc.call("deleteAvatar", { id }), `${look.name} deleted`))}>×</button></span>))}
      {KINDS.map(kind => animalTile(kind, { ...lookOf(companion(kind)), name: kindName(kind) }, companion(kind, coatsOf(kind)[0])))}
      <div className="pixel-scenes-tile pixel-scenes-animal"><button type="button" aria-expanded={creating !== null} disabled={!snapshot} onClick={() => setCreating({ id: null, look: null, start: idea[1] })}><span className="pixel-scenes-sign" aria-hidden="true">+</span><span className="pixel-scenes-name">Add your own</span></button></div>
    </div>
    {creating && <PromptBox key={`${creating.id} ${creating.start}`} label={creating.look ? `Change ${creating.look.name}` : "Describe your own character"} help="Sent to Claude through your BB server." ideas={creating.look ? [["Add a hat", "Give it a small red hat"], ["Other color", "Make its coat sky blue"], ["Float", "Make it float"]] : AVATAR_IDEAS} start={creating.start} action={creating.look ? "Change" : "Create"} working="Drawing…" busy={busy} onSubmit={create}><button type="button" onClick={() => setCreating(null)}>Cancel</button></PromptBox>}
  </>;

  const preset = Object.entries(CHARACTER_SETS).find(([, set]) => set === settings.characters)?.[0] ?? "Own";
  const styleTab = <>
    {!live && !own ? <Choose label="Pattern" value={settings.pattern} options={PATTERN} onChange={pattern => change({ pattern })} /> : <Pick label="Drawn as" cards value={settings.style} options={STYLE} onChange={style => change({ style })}>{value => <span className="pixel-scenes-sample" data-sample={value} aria-hidden="true">{value === "characters" ? ".:-=+*#%\n:-=+*#%@\n-=+*#%@@" : null}</span>}</Pick>}
    {style === "characters" && <>
      <Pick label="Characters" value={preset} options={[...Object.keys(CHARACTER_SETS), "Own"].map(name => [name, name] as const)} onChange={name => change({ characters: name === "Own" ? "pixels" : CHARACTER_SETS[name as keyof typeof CHARACTER_SETS] })} />
      {preset === "Own" && <label className="pixel-scenes-select">Your characters<input value={settings.characters} maxLength={40} spellCheck={false} onChange={event => change({ characters: event.target.value })} /><small>Any letters or signs. They are sorted from light to heavy for you.</small></label>}
      <Pick label="Character color" value={settings.characterColor} options={[["picture", "From the scene"], ["text", "One color"]]} onChange={characterColor => change({ characterColor })} />
      <Pick label="Pets" value={settings.characterAnimals} options={[["pixels", "Pixels"], ["characters", "Characters"]]} onChange={characterAnimals => change({ characterAnimals })} />
      <Slide label="Scene behind the characters" value={settings.backdrop} onChange={backdrop => change({ backdrop })} />
    </>}
    <Pick label={style === "characters" ? "Character size" : style === "dots" ? "Dot size" : "Pixel size"} value={settings.quality} options={SIZE} onChange={quality => change({ quality })} />
    {style === "dots" && <Pick label="Dot pattern" value={settings.dither} options={DITHER} onChange={dither => change({ dither })} />}
    {!live && !own && <Pick label="Color" value={settings.tint} options={[["lavender", "Lavender"], ["theme", "BB theme"]]} onChange={tint => change({ tint })} />}
    {!live && own && <Pick label="Image fit" value={settings.fit} options={[["cover", "Fill"], ["contain", "Whole image"]]} onChange={fit => change({ fit })} />}
    {live ? <Slide label="Strength" value={settings.sceneOpacity} onChange={sceneOpacity => change({ sceneOpacity })} /> : own ? <Slide label="Strength" value={settings.imageOpacity} onChange={imageOpacity => change({ imageOpacity })} /> : <Slide label="Strength" value={settings.intensity} onChange={intensity => change({ intensity })} />}
    <Fade label="Fade the scene out" edge={settings.edge} inverted={settings.edgeInverted} fade={settings.fade} onChange={({ edge = settings.edge, inverted: edgeInverted = settings.edgeInverted, fade = settings.fade }) => change({ edge, edgeInverted, fade })} />
  </>;
  const readingTab = <>
    <Pick label="Behind your messages" cards value={settings.reading} options={READING} onChange={reading => change({ reading })}>{value => <span className="pixel-scenes-sample pixel-scenes-page-sample" data-sample={value} aria-hidden="true"><i /></span>}</Pick>
    {(settings.reading !== "clear" || settings.readingEdge !== "none") && <>
      <Pick label="Page color" value={!settings.readingColor ? "theme" : PAPER.some(([color]) => color === settings.readingColor) ? settings.readingColor : "own"} options={[["theme", "Theme"], ...PAPER, ["own", "Your own"]]} onChange={color => change({ readingColor: color === "theme" ? null : color === "own" ? "#d07a5a" : color })}>{color => <i className="pixel-scenes-shape" aria-hidden="true" style={{ background: color === "theme" ? "var(--background)" : color === "own" ? "conic-gradient(#e66,#dc5,#5b7,#5ad,#96d,#e66)" : color }} />}</Pick>
      {settings.readingColor && !PAPER.some(([color]) => color === settings.readingColor) && <label className="pixel-scenes-color">Pick a color<input type="color" value={settings.readingColor} onChange={event => change({ readingColor: event.target.value })} /></label>}
      {settings.readingColor && <p className="pixel-scenes-note">The page keeps your color but stays dark on a dark theme and light on a light one, so words are easy to read.</p>}
    </>}
    {settings.reading !== "solid" && settings.reading !== "clear" && <Slide label="Page strength" value={settings.readingOpacity} onChange={readingOpacity => change({ readingOpacity })} />}
    {settings.reading === "glass" && <Slide label="Blur" max={40} unit="px" value={settings.readingBlur} onChange={readingBlur => change({ readingBlur })} />}
    {settings.reading === "liquid" && <Slide label="Frost" value={settings.readingBlur / 40} onChange={frost => change({ readingBlur: frost * 40 })} />}
    {settings.reading !== "solid" && <Fade label={settings.reading === "clear" ? "Where it is transparent" : "Fade the page out"} none={settings.reading === "clear" ? "Everywhere" : "None"} edge={settings.readingEdge} inverted={settings.readingInverted} fade={settings.readingFade} onChange={({ edge: readingEdge = settings.readingEdge, inverted: readingInverted = settings.readingInverted, fade: readingFade = settings.readingFade }) => change({ readingEdge, readingInverted, readingFade })} />}
    {settings.reading !== "solid" && <p className="pixel-scenes-note">Words and tables stay solid. Cards and the message box turn to glass with the page, but not when the page fades or is transparent.</p>}
  </>;
  const motionTab = <>
    <Pick label="Motion" cards value={settings.motion} options={MOTION} onChange={motion => change({ motion })} />
    <Switch label="Pets and things react" help="Click, drag and toss them. Each answer is random." checked={settings.interactive} onChange={interactive => change({ interactive })} />
    <Pick label="When you scroll a chat" cards value={settings.scroll} options={SCROLL} onChange={scroll => change({ scroll })} />
    {style === "dots" && (live || own) && <Choose label="Dot movement" value={settings.photoMotion} options={SHIMMER} onChange={photoMotion => change({ photoMotion })} />}
    {!live && (!own || style === "dots" || isAnimatedImage(own)) && <Pick label="Frames per second" value={String(settings.fps) as "15" | "30" | "60"} options={[["15", "15"], ["30", "30"], ["60", "60"]]} onChange={fps => change({ fps: Number(fps) as Settings["fps"] })} />}
    <p className="pixel-scenes-note">Battery saver draws about 2 frames a second and stops when BB is not the active window. The sky keeps following the clock, also when motion is off. “Reduce motion” in your system settings turns motion off too.</p>
  </>;
  const moreTab = <>
    <Switch label="New thread screen only" help="Keep existing chats plain." checked={settings.newThreadOnly} onChange={newThreadOnly => change({ newThreadOnly })} />
    <Switch label="Half height on New thread" help="The scene ends halfway down the New thread screen." checked={settings.dimmerEnabled} onChange={dimmerEnabled => change({ dimmerEnabled })} />
    <Switch label="Top bar background" help="Continue the scene behind BB's top bar." checked={settings.topbarBackground} onChange={topbarBackground => change({ topbarBackground })} />
    <Switch label="Activity overview" help="Show your GitHub activity on the New thread screen." checked={settings.activityOverview} onChange={activityOverview => change({ activityOverview })} />
    <label className="pixel-scenes-select">On this device<select value={String(device)} disabled={!snapshot} onChange={event => { const { value } = event.target, choice = value === "shared" || value === "off" ? value : Number(value); writeDeviceChoice(choice); setDevice(choice); if (current) notifyChange(current); }}><option value="shared">Same as everywhere</option>{snapshot?.slots.map(saved => <option key={saved.slot} value={saved.slot}>{saved.name}</option>)}<option value="off">Off</option></select><small>Only for this browser or app.</small></label>
    <label className="pixel-scenes-select">BB palette on this device<select value={palette} onChange={event => { writeDevicePalette(event.target.value || null); setPalette(event.target.value); }}><option value="">Same as everywhere</option>{palettes.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}{palette && !palettes.some(({ id }) => id === palette) && <option value={palette}>{palette}</option>}</select><small>Light and dark still follow Settings → Appearance.</small></label>
    <div className="pixel-scenes-row"><span>Start over with the meadow and the cat. Saved looks and your own characters stay{own ? "; your image is removed" : ""}.</span>{resetting ? <><button type="button" onClick={() => setResetting(false)}>Cancel</button><button type="button" className="pixel-scenes-danger" disabled={busy} onClick={() => { setResetting(false); void guarded(() => run(() => rpc.call("reset", null), "Reset")); }}>Reset now</button></> : <button type="button" disabled={busy || !snapshot} onClick={() => setResetting(true)}>Reset…</button>}</div>
  </>;
  const name = useId();
  return <div className="pixel-scenes-editor">
    <style>{backgroundRules(".pixel-scenes-preview") + CAPY_CSS}</style>
    <header><Preview settings={preview} image={image} />
      <div className="pixel-scenes-row"><label className="pixel-scenes-power"><input type="checkbox" role="switch" checked={settings.enabled} disabled={!snapshot} onChange={event => change({ enabled: event.target.checked })} />Pixel Scenes</label><span role="status">{snapshot ? status : "Loading…"}</span></div>
      <div className="pixel-scenes-tabs" role="radiogroup" aria-label="Settings">{TABS.map(([value, text]) => <label key={value}><input type="radio" name={name} checked={tab === value} onChange={() => setTab(value)} /><span>{text}</span></label>)}</div>
    </header>
    {error && <p className="pixel-scenes-error" role="alert">{error}</p>}
    {look && tab !== "scene" && tab !== "more" && <p className="pixel-scenes-note">This chat shows the saved look “{look.name}”. Changes here apply everywhere else.</p>}
    <fieldset className="pixel-scenes-tab" disabled={!snapshot}><legend className="pixel-scenes-hidden">{TABS.find(([value]) => value === tab)![1]}</legend>{{ scene: scenes, animals: animalsTab, style: styleTab, reading: readingTab, motion: motionTab, more: moreTab }[tab]}</fieldset>
  </div>;
}

/** Draws nothing. It tells the wallpaper which thread and project the pane around it shows. */
export function PlaceMark({ threadId, projectId }: { threadId: string; projectId?: string | null }) {
  const anchor = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => markPlace(anchor.current, { thread: threadId, project: projectId ?? undefined }), [threadId, projectId]);
  return <span ref={anchor} hidden />;
}
