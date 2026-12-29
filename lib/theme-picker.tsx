import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useRealtime, useRpc, type PluginThreadHeaderActionProps } from "@get-bb/plugin-sdk/app";
import type { rpcContract } from "../server.ts";
import { LOCAL_CHANGE, markPlace, notifyChange } from "./background.ts";
import { CHANGED, imageUrl, snapshotSchema, type BackgroundSettings, type SetTheme, type Snapshot, type Theme } from "./model.ts";
import { BUILT_IN, BUILT_INS } from "./recipe.ts";
import { recipeFor } from "./scene.ts";

type Project = { id: string; name: string };
async function listProjects(signal: AbortSignal): Promise<Project[]> {
  const response = await fetch("/api/v1/projects", { credentials: "same-origin", signal });
  return response.ok ? await response.json() as Project[] : [];
}
export function SceneSwatch({ settings }: { settings: Pick<BackgroundSettings, "scene" | "recipe"> }) {
  const { sky, plants, ground } = recipeFor(settings);
  return <span className="engawa-slot-scene" style={{ background: `linear-gradient(${sky.top}, ${sky.middle} 45%, ${sky.horizon} 70%, ${plants.kind === "none" ? ground : plants.colors[0]} 70%, ${ground})` }} />;
}

/** Choose a theme for a thread, a project, or everywhere. Each click applies at once. */
export function ThemePicker({ threadId = null, projectId = null }: { threadId?: string | null; projectId?: string | null }) {
  const rpc = useRpc<typeof rpcContract>(), id = useId();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null), [projects, setProjects] = useState<Project[]>([]);
  const [place, setPlace] = useState(threadId ? `thread:${threadId}` : projectId ? `project:${projectId}` : "default");
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const refresh = useCallback(() => { void rpc.call("get", null).then(setSnapshot).catch(() => { /* Keep the last known themes during a disconnect. */ }); }, [rpc]);
  useEffect(() => {
    const controller = new AbortController();
    refresh(); listProjects(controller.signal).then(setProjects).catch(() => {});
    window.addEventListener(LOCAL_CHANGE, event => { const value = snapshotSchema.safeParse((event as CustomEvent).detail); if (value.success) setSnapshot(value.data); }, { signal: controller.signal });
    return () => controller.abort();
  }, [refresh]);
  useRealtime(CHANGED, refresh);

  const scope = place.split(":")[0] as SetTheme["scope"], target = scope === "default" ? null : place.slice(scope.length + 1);
  const scene = snapshot?.settings.scene;
  const chosen: Theme | null = !snapshot ? null : scope === "default" ? snapshot.activeSlot ? `slot:${snapshot.activeSlot}` as Theme : BUILT_INS.find(name => name === scene) ?? null : snapshot.themes?.[scope][target!] ?? null;
  async function choose(theme: Theme | null) {
    setBusy(true); setError(null);
    try { const value = await rpc.call("setTheme", { scope, id: target, theme }); setSnapshot(value); notifyChange(value); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { setBusy(false); }
  }
  const tile = (theme: Theme | null, name: string, art: React.ReactNode) => <button key={theme ?? "same"} type="button" className="engawa-theme" aria-pressed={chosen === theme} disabled={busy || !snapshot} onClick={() => void choose(theme)}><span className="engawa-slot-art">{art}</span><span className="engawa-slot-name">{name}</span></button>;
  const ordered = [...projects].sort((a, b) => Number(b.id === projectId) - Number(a.id === projectId));
  return <section className="engawa-themes" aria-label="Themes">
    <label className="engawa-field-title" htmlFor={id}>Theme for</label>
    <select id={id} value={place} onChange={e => { setPlace(e.target.value); setError(null); }}>
      {threadId && <option value={`thread:${threadId}`}>This thread</option>}
      {projectId && !projects.some(p => p.id === projectId) && <option value={`project:${projectId}`}>This project</option>}
      {ordered.map(p => <option key={p.id} value={`project:${p.id}`}>{p.id === projectId ? `This project: ${p.name}` : `Project: ${p.name}`}</option>)}
      <option value="default">Everywhere else (default)</option>
    </select>
    <div className="engawa-theme-grid">
      {scope !== "default" && tile(null, scope === "thread" ? "Same as project" : "Same as default", <span className="engawa-theme-mark" aria-hidden="true">↺</span>)}
      {BUILT_INS.map(name => tile(name, BUILT_IN[name].name, <SceneSwatch settings={{ scene: name, recipe: "" }} />))}
      {snapshot?.slots.map(saved => tile(`slot:${saved.slot}` as Theme, saved.name, saved.settings.scene !== "none" ? <SceneSwatch settings={saved.settings} /> : saved.image ? <img src={imageUrl(saved.image)!} alt="" /> : <span className="engawa-slot-pixels" />))}
      {scope !== "default" && tile("off", "Plain", <span className="engawa-theme-mark" aria-hidden="true">∅</span>)}
    </div>
    {error && <p className="engawa-error" role="alert">{error}</p>}
    <small className="engawa-field-help">{snapshot && !snapshot.settings.enabled ? "Engawa is turned off in Settings → Engawa, so no theme shows." : snapshot?.settings.newThreadOnly ? "“New thread screen only” is on in Settings → Engawa, so chats stay plain." : "A thread's theme wins over its project's, and a project's over the default. Save a painted scene or image to a slot to use it here."}</small>
  </section>;
}

/** The thread header button. It also tells the wallpaper which thread and project its panel shows. */
export function ThemeAction({ threadId, projectId }: PluginThreadHeaderActionProps) {
  const button = useRef<HTMLButtonElement>(null), panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => markPlace(button.current, { thread: threadId, project: projectId }), [threadId, projectId]);
  useEffect(() => {
    const element = panel.current;
    const toggled = (event: Event) => setOpen((event as ToggleEvent).newState === "open");
    element?.addEventListener("toggle", toggled);
    return () => element?.removeEventListener("toggle", toggled);
  }, []);
  function toggle() {
    const box = button.current!.getBoundingClientRect(), element = panel.current!;
    element.style.top = `${box.bottom + 6}px`; element.style.right = `${Math.max(8, window.innerWidth - box.right)}px`;
    element.togglePopover();
  }
  return <>
    <button ref={button} type="button" className="engawa-theme-button" aria-label="Choose a theme" title="Choose a theme" aria-expanded={open} onClick={toggle}>
      <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" aria-hidden="true"><path d="M1.8 12.8 6 6.6l2.7 3.9 1.7-2.2 3.8 4.5z" /><circle cx="11.2" cy="4.4" r="1.5" /></svg>
    </button>
    <div ref={panel} popover="auto" className="engawa-theme-popover">{open && <ThemePicker key={threadId} threadId={threadId} projectId={projectId} />}</div>
  </>;
}
