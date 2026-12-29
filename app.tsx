import { useCallback, useEffect, useId, useRef, useState } from "react";
import { definePluginApp, useBbContext, useRealtime, useRpc } from "@get-bb/plugin-sdk/app";
import type { rpcContract } from "./server.ts";
import { CHANGED, defaults, imageUrl, isAnimatedImage, readDeviceChoice, SLOT_COUNT, writeDeviceChoice, type BackgroundSettings, type DeviceChoice, type Snapshot } from "./lib/model.ts";
import { backgroundRules, mountBackground, notifyChange } from "./lib/background.ts";
import { CAPY_CSS, mountCapyEffect, type CapyEffect } from "./lib/capy-effect.ts";
import { recipeFor } from "./lib/scene.ts";
import { BUILT_IN, MAX_PROMPT } from "./lib/recipe.ts";
import { SceneSwatch, ThemeAction, ThemePicker } from "./lib/theme-picker.tsx";
import { readImage } from "./lib/upload.ts";
import { listPalettes, mountDevicePalette, readDevicePalette, writeDevicePalette, type PaletteOption } from "./lib/palette.ts";
import { ActivityOverview } from "./lib/activity-view.tsx";
import "./app.css";

const PATTERN_LABELS: Record<BackgroundSettings["pattern"], string> = {
  noise: "Drifting noise", warp: "Warp", dots: "Falling dots", wave: "Sine wave", ripple: "Ripple", swirl: "Swirl", sphere: "Lit sphere",
};
const MOTION_LABELS: Record<BackgroundSettings["photoMotion"], string> = {
  wave: "Wave", ripple: "Ripple", drift: "Diagonal drift", shimmer: "Shimmer", still: "Still",
};
const SCENE_LABELS: Record<BackgroundSettings["scene"], string> = { none: "None (image or pattern)", ...Object.fromEntries(Object.entries(BUILT_IN).map(([id, { name }]) => [id, name])) as Record<keyof typeof BUILT_IN, string>, custom: "Your prompt" };
const DITHER_OPTIONS = [["random", "Grain"], ["2x2", "2×2"], ["4x4", "4×4"], ["8x8", "8×8"]] as const;

function message(cause: unknown): string { return cause instanceof Error ? cause.message : String(cause); }

export function BackgroundEditor({ projectId = null }: { threadId?: string; projectId?: string | null }) {
  const context = useBbContext();
  const rpc = useRpc<typeof rpcContract>();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [draft, setDraft] = useState<BackgroundSettings>({ ...defaults });
  const [upload, setUpload] = useState<{ name: string; dataUrl: string } | null>(null);
  const [remove, setRemove] = useState(false);
  const [slotNumber, setSlotNumber] = useState(1);
  const [slotName, setSlotName] = useState("My background");
  const [device, setDevice] = useState<DeviceChoice>(readDeviceChoice);
  const [palette, setPalette] = useState<string>(() => readDevicePalette() ?? "");
  const [palettes, setPalettes] = useState<PaletteOption[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    listPalettes(controller.signal).then(setPalettes).catch(() => {});
    return () => controller.abort();
  }, []);
  const [prompt, setPrompt] = useState("");
  const [painting, setPainting] = useState(false);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const dirty = useRef(false);
  const requests = useRef(0);
  const slotInitialized = useRef(false);
  const mounted = useRef(true);
  const picking = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const id = useId();
  const refresh = useCallback(() => {
    const request = ++requests.current;
    void rpc.call("get", null).then(value => {
      if (!mounted.current || request !== requests.current) return;
      if (!slotInitialized.current) {
        slotInitialized.current = true;
        const firstEmpty = Array.from({length:SLOT_COUNT}, (_,i)=>i+1).find(n=>!value.slots.some(s=>s.slot===n)) ?? 1;
        setSlotNumber(firstEmpty); setSlotName(value.slots.find(s=>s.slot===firstEmpty)?.name ?? `Slot ${firstEmpty}`);
      }
      setSnapshot(value);
      if (!dirty.current) setDraft(value.settings);
      notifyChange(value);
    }).catch(cause => { if (mounted.current) setError(message(cause)); });
  }, [rpc]);
  useEffect(() => { mounted.current = true; refresh(); return () => { mounted.current = false; picking.current++; }; }, [refresh]);
  useRealtime(CHANGED, refresh);

  function change<K extends keyof BackgroundSettings>(key: K, value: BackgroundSettings[K]) {
    dirty.current = true;
    setDraft(previous => ({ ...previous, [key]: value }));
    setStatus("Unsaved changes");
  }
  async function choose(file: File | undefined) {
    if (!file || saving.current) return;
    saving.current = true;
    const generation = ++picking.current;
    setBusy(true); setError(null);
    try {
      const { dataUrl, resized } = await readImage(file);
      if (!mounted.current || generation !== picking.current) return;
      setUpload({ name: file.name.slice(0, 160), dataUrl }); setRemove(false);
      dirty.current = true; setStatus(resized ? "Image resized and ready — apply to save" : isAnimatedImage(dataUrl) ? "Animated GIF ready — apply to save" : "Image ready — apply to save");
    } catch (cause) { if (mounted.current) setError(message(cause)); }
    finally { saving.current = false; if (mounted.current) setBusy(false); }
  }
  function accept(value: Snapshot, text: string) {
    requests.current++;
    notifyChange(value);
    if (!mounted.current) return;
    dirty.current = false;
    setSnapshot(value); setDraft(value.settings); setUpload(null); setRemove(false);
    if (fileInput.current) fileInput.current.value = "";
    setStatus(text);
  }
  async function apply(reset = false, saveSlot = false) {
    if (saving.current) return;
    saving.current = true; setBusy(true); setError(null); setStatus("");
    try {
      const value = reset ? await rpc.call("reset", null) : await rpc.call("apply", {
        settings: draft,
        image: upload ? { action: "replace", ...upload } : remove ? { action: "remove" } : { action: "keep" },
        ...(saveSlot ? { saveSlot: { slot: slotNumber, name: slotName.trim() || `Slot ${slotNumber}` } } : {}),
      });
      accept(value, reset ? "Default background restored; saved slots kept" : saveSlot ? `Saved to slot ${slotNumber}` : value.settings.newThreadOnly ? "Applied to the New thread screen" : "Applied to all threads");
    } catch (cause) { if (mounted.current) setError(message(cause)); }
    finally { saving.current = false; if (mounted.current) setBusy(false); }
  }
  async function useSlot(slot: number, deleting = false) {
    if (saving.current) return;
    saving.current = true; setBusy(true); setError(null);
    try {
      const value = deleting ? await rpc.call("deleteSlot", {slot}) : await rpc.call("activateSlot", {slot});
      if (deleting) { requests.current++; notifyChange(value); if (mounted.current) { setSnapshot(value); setStatus(`Slot ${slot} cleared`); } }
      else accept(value, `Using ${value.slots.find(s => s.slot === slot)?.name ?? `slot ${slot}`}`);
    } catch (cause) { if (mounted.current) setError(message(cause)); }
    finally { saving.current = false; if (mounted.current) setBusy(false); }
  }
  async function paint() {
    const text = prompt.trim();
    if (!text || saving.current) return;
    saving.current = true; setBusy(true); setPainting(true); setError(null);
    try {
      const { recipe, name } = await rpc.call("compose", { prompt: text, recipe: draft.scene === "custom" ? draft.recipe : "" });
      if (!mounted.current) return;
      dirty.current = true;
      setDraft(previous => ({ ...previous, scene: "custom", recipe })); setStatus(`“${name}” is ready — apply to save`);
    } catch (cause) { if (mounted.current) setError(message(cause)); }
    finally { saving.current = false; if (mounted.current) { setBusy(false); setPainting(false); } }
  }
  async function toggleOverview(enabled: boolean) {
    if (saving.current) return;
    saving.current = true; setBusy(true); setError(null);
    try {
      const value = await rpc.call("setActivityOverview", { enabled });
      requests.current++;
      notifyChange(value);
      if (mounted.current) {
        setSnapshot(value);
        setDraft(previous => ({ ...previous, activityOverview: value.settings.activityOverview }));
        setStatus(enabled ? "Activity overview enabled" : "Activity overview hidden");
      }
    } catch (cause) { if (mounted.current) setError(message(cause)); }
    finally { saving.current = false; if (mounted.current) setBusy(false); }
  }
  function chooseDevice(choice: DeviceChoice) {
    writeDeviceChoice(choice); setDevice(choice);
    if (snapshot) notifyChange(snapshot);
    setStatus(choice === "off" ? "Engawa off on this device" : choice === "shared" ? "This device uses the shared background" : `This device uses slot ${choice}`);
  }
  function choosePalette(id: string) {
    writeDevicePalette(id || null); setPalette(id);
    setStatus(id ? `This device uses the ${palettes.find(p => p.id === id)?.name ?? id} palette` : "This device follows BB's palette");
  }
  const currentImage = upload?.dataUrl ?? (remove ? null : imageUrl(snapshot?.image ?? null));
  const imageName = upload?.name ?? (!remove ? snapshot?.image?.name : null);
  const qualityControl = <SegmentedControl id={`${id}-quality`} label="Render quality" help="Sharp uses a denser drawing buffer." value={draft.quality} options={[["performance", "Performance"], ["balanced", "Balanced"], ["sharp", "Sharp"]]} onChange={value => change("quality", value as BackgroundSettings["quality"])} />;
  return (
    <div className="engawa-editor">
      <style>{backgroundRules(".engawa-preview-scene") + CAPY_CSS}</style>
      <div className="engawa-intro">
        <div><p className="engawa-eyebrow">MAKE ROOM FOR YOURSELF</p><h2>Your conversations, your backdrop.</h2><p>A little texture. A favorite image. A quieter place to think.</p></div>
        <label className="engawa-switch"><input type="checkbox" checked={draft.enabled} disabled={busy || !snapshot} onChange={e => change("enabled", e.target.checked)} /><span>Enabled</span></label>
      </div>
      {error && <p className="engawa-error" role="alert">{error}</p>}
      <ThemePicker key={`${context.threadId} ${context.projectId ?? projectId}`} threadId={context.threadId} projectId={context.projectId ?? projectId} />
      <label className="engawa-scope engawa-overview-setting"><input type="checkbox" aria-label="Activity overview" checked={snapshot?.settings.activityOverview ?? false} disabled={busy || !snapshot} onChange={e => void toggleOverview(e.target.checked)} /><span><strong>Activity overview</strong><small>Show your GitHub activity below the centered New thread composer. Saves immediately; your background draft stays intact.</small></span></label>
      <div className="engawa-field engawa-device"><label className="engawa-field-title" htmlFor={`${id}-device`}>On this device</label><select id={`${id}-device`} value={String(device)} disabled={busy || !snapshot} onChange={e => chooseDevice(e.target.value === "shared" || e.target.value === "off" ? e.target.value : Number(e.target.value))}><option value="shared">Shared background</option>{snapshot?.slots.map(s => <option key={s.slot} value={String(s.slot)}>Slot {s.slot} · {s.name}</option>)}<option value="off">Off (plain BB theme)</option></select><small className="engawa-field-help">Saved only in this browser or app, so each machine can show its own slot. Applying a background or switching slots changes the shared one.</small></div>
      <div className="engawa-field engawa-device"><label className="engawa-field-title" htmlFor={`${id}-palette`}>Palette on this device</label><select id={`${id}-palette`} value={palette} onChange={e => choosePalette(e.target.value)}><option value="">Shared (Settings → Appearance)</option>{palettes.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}{palette && !palettes.some(p => p.id === palette) && <option value={palette}>{palette}</option>}</select><small className="engawa-field-help">Overrides BB's palette only in this browser or app. Light, Dark or System still follows Settings → Appearance.</small></div>
      <form className="engawa-prompt" onSubmit={e => { e.preventDefault(); void paint(); }}>
        <label className="engawa-field-title" htmlFor={`${id}-prompt`}>Describe your background</label>
        <textarea id={`${id}-prompt`} rows={3} maxLength={MAX_PROMPT} aria-describedby={`${id}-prompt-help`} placeholder={draft.scene === "custom" ? "Change it, or describe a new one: make it snow, give me a black cat…" : "A rainy mountain village with lanterns and a calico cat…"} value={prompt} disabled={busy || !snapshot} onChange={e => setPrompt(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) { e.preventDefault(); void paint(); } }} />
        <div><small className="engawa-field-help" id={`${id}-prompt-help`}>Claude turns your words into a live pixel scene. Your prompt is sent to Claude through the BB server's Claude Code sign-in.</small><button type="submit" className="engawa-apply" disabled={busy || !snapshot || !prompt.trim()}>{painting ? "Painting…" : "Paint scene"}</button></div>
      </form>
      <div className="engawa-layout">
        <div className="engawa-preview-wrap">
          <div className="engawa-preview-scene">
            <CapyPreview settings={draft} image={currentImage} />
            <div className="engawa-preview-label"><span className="engawa-live-dot"/>LIVE PREVIEW</div>
            <div className="engawa-preview-conversation">
              <span className="engawa-preview-greeting">Space for your next idea.</span>
              <p>Your messages stay clear, with a soft background behind them.</p>
              <div className="engawa-preview-composer"><span>What would you like to make?</span><div><span>＋</span><span className="engawa-preview-send">↑</span></div></div>
            </div>
            <span className="engawa-preview-footnote">Engawa</span>
          </div>
          <p className="engawa-caption">{draft.newThreadOnly ? "Only on the New thread screen — existing conversations stay plain." : "Shown in all conversations and on New thread."} Images stay on your BB server.</p>
        </div>
        <fieldset className="engawa-controls" disabled={busy || !snapshot}>
          <legend className="engawa-sr-only">Background controls</legend>
          <label className="engawa-scope"><input type="checkbox" aria-label="New thread screen only" aria-describedby={`${id}-scope-help`} checked={draft.newThreadOnly} onChange={e => change("newThreadOnly", e.target.checked)} /><span><strong>New thread screen only</strong><small id={`${id}-scope-help`}>Hide Engawa inside existing conversations.</small></span></label>
          <label className="engawa-scope"><input type="checkbox" aria-label="Half wallpaper on New thread" checked={draft.dimmerEnabled} onChange={e => change("dimmerEnabled", e.target.checked)} /><span><strong>Half wallpaper on New thread</strong><small>On: wallpaper fades out halfway down. Off: full wallpaper. Chats always use full wallpaper.</small></span></label>
          <label className="engawa-scope"><input type="checkbox" aria-label="Top bar background" checked={draft.topbarBackground} onChange={e => change("topbarBackground", e.target.checked)} /><span><strong>Top bar background</strong><small>On: the wallpaper continues behind BB's top bar. Off: the top bar stays clean.</small></span></label>
          <div className="engawa-field"><label className="engawa-field-title" htmlFor={`${id}-scene`}>Scene</label><select id={`${id}-scene`} aria-describedby={`${id}-scene-help`} value={draft.scene} onChange={e => change("scene", e.target.value as BackgroundSettings["scene"])}>{Object.entries(SCENE_LABELS).map(([value, text]) => <option key={value} value={value} disabled={value === "custom" && !draft.recipe}>{value === "custom" && draft.recipe ? `${text}: ${recipeFor({ ...draft, scene: "custom" }).name}` : text}</option>)}</select><small className="engawa-field-help" id={`${id}-scene-help`}>Live pixel art. The sky follows this computer's clock. Your image and texture settings are kept.</small></div>
          {draft.scene !== "none" ? <>
            {qualityControl}
            <Slider id={`${id}-scene-opacity`} label="Scene visibility" value={draft.sceneOpacity} onChange={v => change("sceneOpacity", v)} />
          </> : <>
          <div className="engawa-field">
            <span className="engawa-field-title">Your image <span>optional</span></span>
            <button type="button" className="engawa-upload" onClick={() => fileInput.current?.click()} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); void choose(e.dataTransfer.files[0]); }}>
              <span className="engawa-upload-icon" aria-hidden="true">↥</span>
              <strong>{imageName ? "Replace image" : "Choose an image"}</strong>
              <span>or drop a PNG / JPG (up to 32 MB, resized automatically) or an animated GIF (up to 8 MB)</span>
            </button>
            <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/gif" aria-label="Upload background image" className="engawa-sr-only" onChange={e => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
            {imageName && <div className="engawa-file"><span title={imageName}>{imageName}</span><button type="button" onClick={() => { setUpload(null); setRemove(true); dirty.current = true; setStatus("Unsaved changes"); }}>Remove</button></div>}
          </div>
          <div className="engawa-field"><label className="engawa-field-title" htmlFor={`${id}-effect`}>Texture</label><select id={`${id}-effect`} value={draft.effect} onChange={e => change("effect", e.target.value as BackgroundSettings["effect"])}><option value="pixels">Capy dithering</option><option value="none">No texture</option></select></div>
          {draft.effect === "pixels" && <>
            <SegmentedControl id={`${id}-fps`} label="Animation speed" help="Higher FPS uses more GPU." value={String(draft.fps)} options={[["15", "15 FPS"], ["30", "30 FPS"], ["60", "60 FPS"]]} onChange={value => change("fps", Number(value) as BackgroundSettings["fps"])} />
            {qualityControl}
            {currentImage
              ? <div className="engawa-field"><label className="engawa-field-title" htmlFor={`${id}-motion`}>Texture motion</label><select id={`${id}-motion`} value={draft.photoMotion} onChange={e => change("photoMotion", e.target.value as BackgroundSettings["photoMotion"])}>{Object.entries(MOTION_LABELS).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></div>
              : <div className="engawa-field"><label className="engawa-field-title" htmlFor={`${id}-pattern`}>Pattern</label><select id={`${id}-pattern`} value={draft.pattern} onChange={e => change("pattern", e.target.value as BackgroundSettings["pattern"])}>{Object.entries(PATTERN_LABELS).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></div>}
            <SegmentedControl id={`${id}-dither`} label="Dither" help="Grain is random noise; larger grids look more ordered." value={draft.dither} options={DITHER_OPTIONS} onChange={value => change("dither", value as BackgroundSettings["dither"])} />
          </>}
          {draft.effect === "pixels" && !currentImage && <><div className="engawa-field"><label className="engawa-field-title" htmlFor={`${id}-tint`}>Pixel color</label><select id={`${id}-tint`} value={draft.tint} onChange={e => change("tint", e.target.value as BackgroundSettings["tint"])}><option value="lavender">Lavender</option><option value="theme">Follow BB theme</option></select></div>
          <Slider id={`${id}-strength`} label="Texture strength" value={draft.intensity} onChange={v => change("intensity", v)} /></>}
          {currentImage && <><Slider id={`${id}-opacity`} label="Image visibility" value={draft.imageOpacity} max={1} onChange={v => change("imageOpacity", v)} /><div className="engawa-field"><label className="engawa-field-title" htmlFor={`${id}-fit`}>Image fit</label><select id={`${id}-fit`} value={draft.fit} onChange={e => change("fit", e.target.value as BackgroundSettings["fit"])}><option value="cover">Fill the conversation</option><option value="contain">Show the whole image</option></select></div></>}
          </>}
        </fieldset>
      </div>
      <section className="engawa-library" aria-label="Saved backgrounds">
        <div className="engawa-library-heading"><h3>Saved backgrounds</h3><span>Six slots. Switch whenever you like.</span></div>
        <div className="engawa-slots">
          {Array.from({length: SLOT_COUNT}, (_, i) => i + 1).map(number => {
            const saved = snapshot?.slots.find(s => s.slot === number);
            const active = snapshot?.activeSlot === number;
            return <div className="engawa-slot" key={number} data-active={active ? "true" : undefined}>
              {saved ? <button type="button" className="engawa-slot-use" disabled={busy || !snapshot} aria-label={`Use slot ${number}: ${saved.name}`} onClick={() => void useSlot(number)}>
                <span className="engawa-slot-art">{saved.settings.scene !== "none" ? <SceneSwatch settings={saved.settings} /> : saved.image ? <img src={imageUrl(saved.image)!} alt="" /> : <span className="engawa-slot-pixels" />}</span>
                <span className="engawa-slot-name">{saved.name}</span><small>{active ? "Active" : `Slot ${number} · Use`}</small>
              </button> : <button type="button" className="engawa-slot-use engawa-slot-empty" disabled={busy || !snapshot} aria-label={`Choose empty slot ${number}`} onClick={() => { setSlotNumber(number); setSlotName(`Slot ${number}`); }}><span>＋</span><strong>Slot {number}</strong><small>Empty</small></button>}
              {saved && <button type="button" className="engawa-slot-clear" disabled={busy} aria-label={`Clear slot ${number}: ${saved.name}`} onClick={() => void useSlot(number, true)}>Clear</button>}
            </div>;
          })}
        </div>
        <div className="engawa-slot-save">
          <label>Save to<select aria-label="Save to slot" value={slotNumber} disabled={busy || !snapshot} onChange={e => { const n=Number(e.target.value);setSlotNumber(n);setSlotName(snapshot?.slots.find(s=>s.slot===n)?.name ?? `Slot ${n}`); }}>{Array.from({length:SLOT_COUNT},(_,i)=>i+1).map(n=><option key={n} value={n}>Slot {n}{snapshot?.slots.find(s=>s.slot===n) ? ` · ${snapshot.slots.find(s=>s.slot===n)!.name}` : " · Empty"}</option>)}</select></label>
          <label>Name<input aria-label="Slot name" maxLength={60} value={slotName} disabled={busy || !snapshot} onChange={e=>setSlotName(e.target.value)} /></label>
          <button type="button" className="engawa-save-slot" disabled={busy || !snapshot} onClick={() => void apply(false, true)}>{snapshot?.slots.some(s=>s.slot===slotNumber) ? `Replace slot ${slotNumber}` : `Save slot ${slotNumber}`}</button>
        </div>
        <p className="engawa-caption">Saves the current image and appearance. The New thread screen only setting stays the same when switching slots.</p>
      </section>
      <div className="engawa-actions"><button type="button" className="engawa-reset" disabled={busy || !snapshot} onClick={() => void apply(true)}>Reset to default</button><span role="status">{busy ? "Saving / processing…" : snapshot ? status : "Loading background…"}</span><button type="button" className="engawa-apply" disabled={busy || !snapshot} onClick={() => void apply()}>Apply background</button></div>
    </div>
  );
}
function CapyPreview({ settings, image }: { settings: BackgroundSettings; image: string | null }) {
  const anchor = useRef<HTMLSpanElement>(null);
  const effect = useRef<CapyEffect | null>(null);
  useEffect(() => {
    const parent = anchor.current?.parentElement;
    if (!parent) return;
    const mounted = mountCapyEffect(parent, settings, image);
    effect.current = mounted;
    return () => { mounted.dispose(); effect.current = null; };
  }, []);
  useEffect(() => { effect.current?.update(settings, image); }, [settings, image]);
  return <span ref={anchor} hidden />;
}
function Slider({ id, label, value, max = 1, onChange }: { id: string; label: string; value: number; max?: number; onChange: (value: number) => void }) {
  return <div className="engawa-field"><label className="engawa-field-title" htmlFor={id}>{label}<output htmlFor={id}>{Math.round(value * 100)}%</output></label><input id={id} type="range" min="0" max={max} step="0.01" value={value} onChange={e => onChange(Number(e.target.value))} /></div>;
}
function SegmentedControl({ id, label, help, value, options, onChange }: { id: string; label: string; help: string; value: string; options: readonly (readonly [string, string])[]; onChange: (value: string) => void }) {
  const helpId = `${id}-help`;
  return <div className="engawa-field"><span className="engawa-field-title" id={`${id}-label`}>{label}</span><div className="engawa-segmented" role="group" aria-labelledby={`${id}-label`} aria-describedby={helpId}>{options.map(([option, text]) => <button key={option} type="button" aria-pressed={value === option} onClick={() => onChange(option)}>{text}</button>)}</div><small className="engawa-field-help" id={helpId}>{help}</small></div>;
}
export default definePluginApp(app => {
  app.contentScripts.register({ id: "engawa-background", mount: ({ signal }) => mountBackground(signal) });
  app.contentScripts.register({ id: "engawa-palette", mount: ({ signal }) => mountDevicePalette(signal) });
  app.slots.settingsSection({ id: "backgrounds", title: "Engawa", component: BackgroundEditor });
  app.slots.homepageSection({ id: "activity-overview", title: "Activity overview", component: ActivityOverview });
  app.slots.experimental_threadHeaderAction?.({ id: "theme", title: "Engawa theme", component: ThemeAction });
  app.slots.threadPanelAction({ id: "backgrounds", title: "Engawa", icon: "Image", component: BackgroundEditor, layout: "flush" });
  app.slots.experimental_newThreadPanelAction({ id: "backgrounds", title: "Engawa", icon: "Image", component: BackgroundEditor, layout: "flush" });
});
