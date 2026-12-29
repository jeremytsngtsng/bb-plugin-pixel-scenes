import type { BackgroundSettings } from "./model.ts";

/** "saver" draws less often. "still" draws once a minute, so the sky keeps following the clock. */
export type Pace = "full" | "saver" | "still";
type Battery = EventTarget & { charging: boolean };

/** How much may move now: the setting, the system's "Reduce motion", the battery, and whether anyone is looking. */
export function watchPace(motion: () => BackgroundSettings["motion"], changed: () => void): { now(): Pace; stop(): void } {
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  let battery: Battery | null = null, stopped = false;
  reduced?.addEventListener("change", changed); window.addEventListener("focus", changed); window.addEventListener("blur", changed);
  // Only Chromium tells a page about the battery; others count as plugged in.
  void (navigator as { getBattery?: () => Promise<Battery> }).getBattery?.().then(found => {
    if (stopped) return;
    battery = found; found.addEventListener("chargingchange", changed); if (!found.charging) changed();
  }, () => {});
  return {
    now() {
      if (reduced?.matches || motion() === "off") return "still";
      if (motion() === "full" || (motion() === "auto" && battery?.charging !== false)) return "full";
      return document.hasFocus() ? "saver" : "still";
    },
    stop() {
      stopped = true; battery?.removeEventListener("chargingchange", changed);
      reduced?.removeEventListener("change", changed); window.removeEventListener("focus", changed); window.removeEventListener("blur", changed);
    },
  };
}
