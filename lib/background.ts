import { forPlace, imageUrl, readDeviceChoice, snapshotSchema, type Snapshot } from "./model.ts";
import { CAPY_CSS, mountCapyEffect, type CapyEffect } from "./capy-effect.ts";

export const LOCAL_CHANGE = "bb:pixel-scenes:changed";
export const TARGETS = ':is([id="thread-detail-timeline-panel"], [id="root-compose-main-panel"])';
export const NEW_THREAD_TARGET = '[id="root-compose-main-panel"]';
export function targetsFor(snapshot: Snapshot): string { return snapshot.settings.newThreadOnly ? NEW_THREAD_TARGET : TARGETS; }
export function backgroundRules(selector: string): string { return `${selector}{position:relative;isolation:isolate;}`; }
// BB's page header sits inside the decorated panel and uses a translucent scrim.
// Keep the wallpaper below that chrome band unless the user opts in, so the top
// bar cannot pick up the background by default.
export function topbarBackgroundRule(selector: string, show: boolean): string {
  return `${selector} > .pixel-scenes-page, ${selector} .pixel-scenes-capy-layer{top:${show ? "0" : "var(--bb-app-chrome-row-height, 48px)"};}`;
}

// Center only the full New thread compose layout. Auto margins collapse when
// the draft grows taller than the viewport, keeping it reachable by scrolling.
// Scope the override to BB's md breakpoint: below it the host already pins the
// composer to the bottom of the viewport, which is the right reach for phones,
// so mobile must keep the native compact layout untouched.
export const COMPOSE_CENTER = `
@media (min-width:768px) {
${NEW_THREAD_TARGET} [class~="@container/page"]:has(> .mx-auto) {
  display:flex; flex-direction:column;
}
${NEW_THREAD_TARGET} [class~="@container/page"] > .mx-auto {
  margin-block:auto; padding-block:28px;
}
${NEW_THREAD_TARGET} [data-testid="root-compose-compact-home"] {
  display:flex; flex-direction:column; overflow-y:auto;
}
${NEW_THREAD_TARGET} [data-testid="root-compose-compact-composer"] {
  position:relative; inset:auto; order:-1; flex:none;
  display:flex; flex-direction:column; justify-content:center;
  min-height:min(45dvh,440px); padding-block:28px;
}
${NEW_THREAD_TARGET} [data-testid="root-compose-compact-scroll-viewport"] {
  position:relative; top:auto !important; bottom:auto; flex:none; overflow:visible;
}
${NEW_THREAD_TARGET} [data-testid="root-compose-compact-scroll-content"] {
  min-height:0; justify-content:flex-start;
}
${NEW_THREAD_TARGET} :is([data-testid="root-compose-compact-recents-offset"],[data-testid="root-compose-compact-bottom-spacer"],[data-testid="root-compose-compact-fade"]) {
  display:none;
}
}
`;
// BB only renders the compact Recent list below its md breakpoint, so the
// list's surface lives there too. It replaces the host's opaque sticky header
// band with a quiet heading rule and hairline row dividers inside one card,
// keeping the wallpaper visible above and around it.
export const MOBILE_RECENTS = `
@media (max-width:767px) {
${NEW_THREAD_TARGET} [data-root-compose-mobile-recents] {
  margin:0 10px 8px; padding:10px 8px 8px;
  border:1px solid color-mix(in oklab,var(--border) 70%,transparent);
  border-radius:16px;
  background:color-mix(in oklab,var(--background) 94%,transparent);
  box-shadow:0 10px 30px color-mix(in oklab,var(--foreground) 8%,transparent);
  -webkit-backdrop-filter:blur(16px) saturate(.88);
  backdrop-filter:blur(16px) saturate(.88);
}
${NEW_THREAD_TARGET} [data-root-compose-mobile-recents] > :first-child {
  position:static; display:flex; align-items:center; gap:12px;
  margin:0 0 6px; padding:2px 4px 8px;
  background-color:transparent;
}
${NEW_THREAD_TARGET} [data-root-compose-mobile-recents] > :first-child::after {
  content:""; height:1px; flex:1;
  background:linear-gradient(to right,color-mix(in oklab,var(--foreground) 22%,transparent),transparent);
}
${NEW_THREAD_TARGET} [data-root-compose-mobile-recents] > :first-child > div {
  display:none;
}
${NEW_THREAD_TARGET} [data-root-compose-mobile-recents] h2 {
  color:color-mix(in oklab,var(--foreground) 76%,transparent);
  font-size:.75rem; line-height:1; font-weight:600;
  letter-spacing:.02em; text-transform:none;
}
${NEW_THREAD_TARGET} [data-root-compose-mobile-recents] [data-overflow-fade] {
  display:none;
}
${NEW_THREAD_TARGET} [data-root-compose-mobile-recents] > ul > li,
${NEW_THREAD_TARGET} [data-root-compose-mobile-recents] > [role="status"] {
  border:0; background:transparent; box-shadow:none;
  transition:background-color 140ms ease,border-color 140ms ease,box-shadow 140ms ease;
}
${NEW_THREAD_TARGET} [data-root-compose-mobile-recents] > ul > li + li {
  margin-top:0;
  border-top:1px solid color-mix(in oklab,var(--border) 55%,transparent);
}
${NEW_THREAD_TARGET} [data-root-compose-mobile-recents] > ul > li:hover,
${NEW_THREAD_TARGET} [data-root-compose-mobile-recents] > ul > li[class~="bg-surface-selected"] {
  background:color-mix(in oklab,var(--foreground) 5%,transparent);
  border-radius:8px;
}
}
`;

export const COMPOSE_LAYOUT = `${COMPOSE_CENTER}
/* A full-height scene runs behind the home sections; keep their text readable. */
${NEW_THREAD_TARGET}:has(> .pixel-scenes-capy-layer > .pixel-scenes-capy-ink[data-scene]:not([data-half-wallpaper])) [data-testid="plugin-homepage-sections"] {
  padding:16px; border:1px solid color-mix(in oklab,var(--border) 70%,transparent); border-radius:16px;
  background:color-mix(in oklab,var(--background) 92%,transparent);
}
${NEW_THREAD_TARGET}[data-pixel-scenes-reading]:not([data-pixel-scenes-reading="solid"]) [data-testid="plugin-homepage-sections"] {
  background:color-mix(in oklab,var(--background) max(35%,var(--pixel-scenes-surface)),transparent) !important;
  -webkit-backdrop-filter:blur(var(--pixel-scenes-blur)); backdrop-filter:blur(var(--pixel-scenes-blur));
}
/* No page of messages here, so the composer brings its own blur. It must not become
   a stacking context: its menus would slide under the row below. */
${NEW_THREAD_TARGET}[data-pixel-scenes-pane] [data-promptbox] { background-color:color-mix(in oklab,var(--background) max(45%,var(--pixel-scenes-surface)),transparent); }
${NEW_THREAD_TARGET}[data-pixel-scenes-pane] [data-promptbox]::before {
  content:""; position:absolute; inset:0; z-index:-1; border-radius:inherit; pointer-events:none;
  -webkit-backdrop-filter:blur(max(8px,var(--pixel-scenes-blur))); backdrop-filter:blur(max(8px,var(--pixel-scenes-blur)));
}
@media (min-width:768px) {
  ${NEW_THREAD_TARGET} [data-app-composer-role="primary"] > :last-child {
    position:relative; z-index:0; margin-top:8px; padding:5px 9px;
    border-radius:11px;
    -webkit-backdrop-filter:blur(14px) saturate(.86);
    backdrop-filter:blur(14px) saturate(.86);
  }
  :root:not(.dark) ${NEW_THREAD_TARGET} [data-app-composer-role="primary"] > :last-child {
    border:1px solid color-mix(in oklab,var(--border) 74%,transparent);
    background:color-mix(in oklab,var(--background) 94%,transparent);
    box-shadow:0 5px 18px color-mix(in oklab,var(--foreground) 7%,transparent);
  }
  .dark ${NEW_THREAD_TARGET} [data-app-composer-role="primary"] > :last-child {
    border:1px solid color-mix(in oklab,var(--border) 48%,transparent);
    background:color-mix(in oklab,var(--background) 46%,transparent);
    box-shadow:0 5px 18px color-mix(in oklab,var(--foreground) 5%,transparent);
  }
}
${MOBILE_RECENTS}
`;
const CHAT = '[id="thread-detail-timeline-panel"]', SEEN = `${CHAT}[data-pixel-scenes-reading]:not([data-pixel-scenes-reading="solid"])`, PANE = `${SEEN}[data-pixel-scenes-pane]`, OWN = `:is(${SEEN},${CHAT}[data-pixel-scenes-paper])`;
// What BB stacks on the composer: running commands, to-dos, queued messages, questions.
const BANNER = '.thread-scrollbar [class~="bg-surface-raised-solid"]:not([class*="before:"],[data-promptbox] *)';
// The reading area is the column of messages. It can be a solid page, a tinted
// or frosted pane, or nothing at all; those are drawn by .pixel-scenes-page. The footer always keeps enough frost to
// stop messages from showing through it while they scroll past.
export const READING_SURFACE = `
${CHAT} [data-scroll-footer] { --pixel-scenes-foot:var(--background); }
${SEEN} [data-scroll-footer] {
  --pixel-scenes-foot:color-mix(in oklab,var(--background) var(--pixel-scenes-footer),transparent);
}
/* BB's quiet grays are made for a plain page. */
${OWN} .thread-scrollbar > div > .mx-auto {
  --muted-foreground:var(--foreground); --subtle-foreground:var(--foreground);
}
${OWN} .thread-scrollbar > div > .mx-auto .opacity-40 { opacity:.75; }
${OWN} [data-promptbox] { --subtle-foreground:var(--muted-foreground); }
${CHAT} .thread-scrollbar:has(> div > .mx-auto) {
  background-color:transparent;
}
${CHAT} .thread-scrollbar > div > .mx-auto {
  background-color:var(--background); box-shadow:0 0 0 1px var(--border);
}
${SEEN} .thread-scrollbar > div > .mx-auto {
  background-color:transparent; box-shadow:none;
}
${CHAT}:is([data-pixel-scenes-reading="clear"],[data-pixel-scenes-reading="liquid"],:has(> .pixel-scenes-page:not([data-edge="none"])))[data-pixel-scenes-reading]:not([data-pixel-scenes-reading="solid"]) .thread-scrollbar > div > .mx-auto {
  text-shadow:0 0 2px var(--background),0 0 3px var(--background),0 0 5px var(--background),0 0 8px var(--background),0 0 12px var(--background),0 0 18px var(--background);
}
/* Continue the wallpaper beside the sticky composer instead of covering
   the bottom of the whole pane with the host's full-width footer paint. */
${CHAT} [data-scroll-footer] > .bg-background:has(> .mx-auto) {
  background-color:transparent;
}
${CHAT} [data-scroll-footer] > .bg-background > .mx-auto {
  background-color:var(--pixel-scenes-foot);
}
/* One soft-edged blur under the composer, so messages melt away before they reach it. */
${SEEN} [data-scroll-footer] > .bg-background > .mx-auto { position:relative; isolation:isolate; background:none; }
${SEEN} [data-scroll-footer] > .bg-background > .mx-auto::before {
  content:""; position:absolute; inset:-20px 0 0; z-index:-1; pointer-events:none; background:var(--pixel-scenes-foot);
  -webkit-backdrop-filter:blur(18px) brightness(.98); backdrop-filter:blur(18px) brightness(.98);
  -webkit-mask-image:linear-gradient(transparent,#000 32px); mask-image:linear-gradient(transparent,#000 32px);
}
${CHAT} [data-scroll-footer] > .bg-background:has(> .mx-auto) > [data-overflow-fade] {
  left:50%; right:auto; width:min(760px,100%); transform:translateX(-50%);
}
${SEEN} [data-scroll-footer] > .bg-background > [data-overflow-fade] { display:none; }
/* Only the page is see-through: what BB tints lightly becomes solid. */
${SEEN} .thread-scrollbar :is([class~="bg-surface-recessed"],[class~="bg-muted/70"]) {
  background-color:color-mix(in oklab,var(--foreground) 7%,var(--background)); text-shadow:none;
}
/* On a tinted or glass page the composer, cards and bubbles are panes too. The page
   under them is already blurred, so they only add a tint: no blur on top of a blur. */
${PANE} [data-scroll-footer] { --pixel-scenes-foot:color-mix(in oklab,var(--background) calc(var(--pixel-scenes-surface) * .3),transparent); }
${PANE}[data-pixel-scenes-reading="liquid"] [data-scroll-footer] > .bg-background > .mx-auto::before {
  box-shadow:inset 1px 0 0 color-mix(in srgb,var(--pixel-scenes-shine) 60%,transparent),inset -1px 0 0 color-mix(in srgb,var(--pixel-scenes-shine) 60%,transparent);
  -webkit-backdrop-filter:blur(18px) saturate(1.4) brightness(.98); backdrop-filter:blur(18px) saturate(1.4) brightness(.98);
}
${PANE} :is([data-promptbox],.thread-scrollbar :is([class~="bg-background"][class~="border"],[class~="bg-surface-recessed"],[class~="bg-muted/70"]),${BANNER}) {
  background-color:color-mix(in oklab,var(--foreground) 5%,color-mix(in oklab,var(--background) calc(15% + var(--pixel-scenes-surface) * .5),transparent));
}
${PANE} ${BANNER} [class~="bg-background/70"] { background-color:transparent; }
/* Some banners tuck 20px under the composer, which would show through it now. */
${PANE} ${BANNER}[class~="-mb-5"] { clip-path:inset(-24px -24px 1.25rem); }
${PANE}[data-pixel-scenes-reading="liquid"] :is([data-promptbox],.thread-scrollbar :is([class~="bg-background"][class~="border"],[class~="bg-surface-recessed"]),${BANNER}) {
  box-shadow:inset 0 1px 0 color-mix(in oklab,var(--foreground) 22%,transparent);
}
/* BB intentionally lets wide Markdown tables extend beyond the text column.
   Paint the whole scrollable table surface, including its overflow area. */
${CHAT} [data-markdown-preview] table,
${CHAT} [data-markdown-preview] div:has(> table) {
  background-color:var(--background);
}
`;

/** Record which thread and project a panel shows, so each one gets its own theme. */
export function markPlace(anchor: Element | null, place: { thread?: string; project?: string }): (() => void) | undefined {
  const panel = anchor?.closest<HTMLElement>(TARGETS);
  if (!panel) return;
  for (const key of ["pixelScenesThread", "pixelScenesProject"] as const) { const id = key === "pixelScenesThread" ? place.thread : place.project; if (id) panel.dataset[key] = id; else delete panel.dataset[key]; }
  return () => { delete panel.dataset.pixelScenesThread; delete panel.dataset.pixelScenesProject; };
}
export function notifyChange(snapshot: Snapshot): void {
  window.dispatchEvent(new CustomEvent(LOCAL_CHANGE, { detail: snapshot }));
}

export function mountBackground(signal: AbortSignal): () => void {
  const style = document.createElement("style");
  style.dataset.pixelScenes = "";
  document.head.append(style);
  let disposed = false;
  let requestId = 0;
  let lastCss = "";
  let current: Snapshot | null = null;
  const effects = new Map<HTMLElement, CapyEffect>();
  // BB builds a new panel when you switch tabs. The scene moves into it instead of being painted again.
  let spare: CapyEffect | null = null;
  let pending = false;
  function reconcile(): void {
    pending = false;
    if (disposed) return;
    const shared = current, device = readDeviceChoice();
    const at = (element: HTMLElement) => shared?.settings.enabled && element.isConnected && element.matches(targetsFor(shared)) ? forPlace(shared, device, { thread: element.dataset.pixelScenesThread, project: element.dataset.pixelScenesProject }) : null;
    for (const [element, effect] of effects) if (!at(element)?.settings.enabled) { effects.delete(element); spare?.dispose(); spare = effect; effect.leave(); }
    if (!shared?.settings.enabled) { spare?.dispose(); spare = null; return; }
    for (const element of document.querySelectorAll<HTMLElement>(targetsFor(shared))) {
      const view = at(element);
      if (!view?.settings.enabled) continue;
      const existing = effects.get(element);
      // BB can reuse the same panel element when navigating between a
      // conversation and New thread. Reapply its surface-specific dimming.
      if (existing) existing.update(view.settings, imageUrl(view.image));
      else if (spare) { effects.set(element, spare); spare.enter(element, view.settings, imageUrl(view.image)); spare = null; }
      else effects.set(element, mountCapyEffect(element, view.settings, imageUrl(view.image)));
    }
  }
  const observer = new MutationObserver(records => {
    const relevant = records.some(record => record.type === "attributes"
      ? record.target instanceof HTMLElement && (effects.has(record.target) || record.target.matches(TARGETS))
      : [...record.addedNodes, ...record.removedNodes].some(node =>
      node instanceof Element && (node.matches(TARGETS) || node.querySelector(TARGETS) !== null)));
    if (relevant && !pending) { pending = true; queueMicrotask(reconcile); }
  });
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["id", "data-pixel-scenes-thread", "data-pixel-scenes-project"] });
  const controller = new AbortController();
  function apply(snapshot: Snapshot): void {
    current = snapshot;
    const target = targetsFor(snapshot);
    const css = snapshot.settings.enabled && readDeviceChoice() !== "off" ? `${backgroundRules(target)}\n${CAPY_CSS}\n${topbarBackgroundRule(target, snapshot.settings.topbarBackground)}\n${COMPOSE_LAYOUT}\n${snapshot.settings.newThreadOnly ? "" : READING_SURFACE}` : COMPOSE_CENTER;
    if (css !== lastCss) { style.textContent = css; lastCss = css; }
    reconcile();
  }

  async function refresh(): Promise<void> {
    if (disposed || document.visibilityState === "hidden") return;
    const id = ++requestId;
    try {
      const response = await fetch("/api/v1/plugins/pixel-scenes/rpc/get", {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: "null", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
      });
      if (!response.ok) return;
      const body = await response.json();
      const parsed = snapshotSchema.safeParse(body.result);
      if (!disposed && id === requestId && body.ok && parsed.success) apply(parsed.data);
    } catch { /* Keep the last valid background through a transient disconnect. */ }
  }
  function onChange(event: Event): void {
    const parsed = snapshotSchema.safeParse((event as CustomEvent).detail);
    if (parsed.success && !disposed) { requestId++; apply(parsed.data); }
  }
  function dispose(): void {
    if (disposed) return;
    disposed = true;
    controller.abort();
    observer.disconnect();
    for (const effect of effects.values()) effect.dispose();
    effects.clear(); spare?.dispose(); spare = null;
    clearInterval(timer);
    window.removeEventListener(LOCAL_CHANGE, onChange);
    window.removeEventListener("focus", refresh);
    document.removeEventListener("visibilitychange", refresh);
    signal.removeEventListener("abort", dispose);
    style.remove();
  }
  // Refresh small metadata only, never image bytes, for changes from other clients.
  const timer = setInterval(() => { void refresh(); }, 15000);
  window.addEventListener(LOCAL_CHANGE, onChange);
  window.addEventListener("focus", refresh);
  document.addEventListener("visibilitychange", refresh);
  signal.addEventListener("abort", dispose, { once: true });
  if (signal.aborted) dispose(); else void refresh();
  return dispose;
}
