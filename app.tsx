import type { ComponentType } from "react";
import { definePluginApp } from "@get-bb/plugin-sdk/app";
import { mountBackground } from "./lib/background.ts";
import { BackgroundEditor, PlaceMark } from "./lib/editor.tsx";
import { mountDevicePalette } from "./lib/palette.ts";
import { ActivityOverview } from "./lib/activity-view.tsx";
import "./app.css";

// Slots BB added after the plugin SDK this repo pins.
type NewerSlots = {
  experimental_tab(tab: { id: string; title: string; icon: string; context: { kind: "thread" }; availability: "fixed"; layout: "flush"; component: ComponentType<{ threadId: string }> }): void;
  experimental_threadRail(item: { id: string; component: ComponentType<{ threadId: string; projectId?: string | null }> }): void;
};
export default definePluginApp(app => {
  const slots = app.slots as typeof app.slots & NewerSlots;
  app.contentScripts.register({ id: "engawa-background", mount: ({ signal }) => mountBackground(signal) });
  app.contentScripts.register({ id: "engawa-palette", mount: ({ signal }) => mountDevicePalette(signal) });
  slots.settingsSection({ id: "backgrounds", title: "Engawa", component: BackgroundEditor });
  slots.homepageSection({ id: "activity-overview", title: "Activity overview", component: ActivityOverview });
  slots.experimental_tab({ id: "theme", title: "Engawa theme", icon: "Palette", context: { kind: "thread" }, availability: "fixed", layout: "flush", component: BackgroundEditor });
  slots.experimental_threadRail({ id: "place", component: PlaceMark });
  slots.experimental_newThreadPanelAction({ id: "backgrounds", title: "Engawa", icon: "Image", component: BackgroundEditor, layout: "flush" });
});
