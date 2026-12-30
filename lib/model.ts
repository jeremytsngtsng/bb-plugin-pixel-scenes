import { z } from "zod";
import { avatarSchema, companionSchema, MAX_COMPANIONS } from "./avatars.ts";
import { BUILT_INS, RECIPE_CHARS, type BuiltIn } from "./recipe.ts";

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
// GIFs are stored as uploaded: resizing through a canvas would drop every
// frame after the first, so they get a larger, fixed budget instead.
export const MAX_GIF_BYTES = 8 * 1024 * 1024;
// Stills are resized to this size; GIFs cannot be, so they must already fit
// within it to stay inside common GPU texture limits and frame memory.
export const MAX_GIF_SIDE = 4096;
export const MAX_UPLOAD_BYTES = 32 * 1024 * 1024;
export const SLOT_COUNT = 6;
export const PATTERNS = ["noise", "warp", "dots", "wave", "ripple", "swirl", "sphere"] as const;
export const DITHERS = ["random", "2x2", "4x4", "8x8"] as const;
export const SCENES = ["none", ...BUILT_INS, "custom"] as const;
// What a thread or project can be given: a built-in scene, a saved slot, or nothing.
export const SLOT_THEMES = ["slot:1", "slot:2", "slot:3", "slot:4", "slot:5", "slot:6"] as const;
export const themeSchema = z.enum([...BUILT_INS, ...SLOT_THEMES, "off"]);
export type Theme = z.infer<typeof themeSchema>;
export const STYLES = ["plain", "dots", "characters"] as const;
export const EDGES = ["none", "top", "bottom", "left", "right", "sides", "all", "circle"] as const;
export const SCROLLS = ["still", "parallax", "fade", "breeze"] as const;
export const READINGS = ["solid", "tinted", "glass", "liquid", "clear"] as const;
export const MOTIONS = ["auto", "full", "saver", "off"] as const;
export const PHOTO_MOTIONS = ["wave", "ripple", "drift", "shimmer", "still"] as const;
// Stored settings may come from a newer Pixel Scenes build (for example after a user
// downgrades, or an older published release reads data written by this one).
// Unknown keys are stripped instead of rejecting the whole snapshot.
export const settingsSchema = z.object({
  enabled: z.boolean(),
  newThreadOnly: z.boolean().default(false),
  dimmerEnabled: z.boolean().default(true),
  topbarBackground: z.boolean().default(false),
  activityOverview: z.boolean().default(false),
  // A scene replaces the image or pattern while selected; the image is kept.
  scene: z.enum(SCENES).default("flower-meadow"),
  // JSON text, so unchanged settings compare equal and never remount a scene.
  recipe: z.string().max(RECIPE_CHARS).default(""),
  sceneOpacity: z.number().min(0).max(1).default(1),
  // How the scene or image is drawn: as it is, as dithered dots, or as text.
  style: z.enum(STYLES).default("plain"),
  characters: z.string().max(40).default(" .:-=+*#%@"),
  characterColor: z.enum(["picture", "text"]).default("picture"),
  backdrop: z.number().min(0).max(1).default(.3),
  characterAnimals: z.enum(["pixels", "characters"]).default("pixels"),
  edge: z.enum(EDGES).default("none"),
  edgeInverted: z.boolean().default(false),
  scroll: z.enum(SCROLLS).default("still"),
  reading: z.enum(READINGS).default("solid"),
  readingOpacity: z.number().min(0).max(1).default(.7),
  readingBlur: z.number().min(0).max(40).default(16),
  // Null keeps the page color of the bb theme.
  readingColor: z.string().regex(/^#[0-9a-f]{6}$/).nullable().default(null),
  // Where the page behind the messages turns see-through.
  readingEdge: z.enum(EDGES).default("none"),
  readingInverted: z.boolean().default(false),
  readingFade: z.number().min(0).max(1).default(.5),
  // Null keeps the animals each scene comes with.
  animals: z.array(companionSchema).max(MAX_COMPANIONS).nullable().default(null),
  interactive: z.boolean().default(true),
  motion: z.enum(MOTIONS).default("auto"),
  pattern: z.enum(PATTERNS).default("noise"),
  dither: z.enum(DITHERS).default("8x8"),
  photoMotion: z.enum(PHOTO_MOTIONS).default("wave"),
  fps: z.union([z.literal(15), z.literal(30), z.literal(60)]).default(15),
  quality: z.enum(["performance", "balanced", "sharp"]).default("balanced"),
  tint: z.enum(["lavender", "theme"]),
  intensity: z.number().min(0).max(1),
  imageOpacity: z.number().min(0).max(1),
  fit: z.enum(["cover", "contain"]),
  fade: z.number().min(0).max(1),
});
export type BackgroundSettings = z.infer<typeof settingsSchema>;
export const defaults: BackgroundSettings = {
  enabled: true, newThreadOnly: false, dimmerEnabled: true, topbarBackground: false, activityOverview: false, interactive: true, motion: "auto",
  scene: "flower-meadow", recipe: "", sceneOpacity: 1, animals: null, style: "plain", characters: " .:-=+*#%@", characterColor: "picture", backdrop: .3, characterAnimals: "pixels", edge: "none", edgeInverted: false, scroll: "still", reading: "solid", readingOpacity: .7, readingBlur: 16, readingColor: null, readingEdge: "none", readingInverted: false, readingFade: .5,
  pattern: "noise", dither: "8x8", photoMotion: "wave", fps: 15, quality: "balanced", tint: "lavender", intensity: 0.5,
  imageOpacity: 0.7, fit: "cover", fade: 0.35,
};
// These belong to the whole app, so switching looks never changes them.
export const appWide = ({ enabled, newThreadOnly, dimmerEnabled, topbarBackground, activityOverview, interactive, motion }: BackgroundSettings) => ({ enabled, newThreadOnly, dimmerEnabled, topbarBackground, activityOverview, interactive, motion });
export const imageInfoSchema = z.object({
  version: z.string().regex(/^[a-f0-9]{24}$/), name: z.string().max(160),
  mime: z.enum(["image/png", "image/jpeg", "image/gif"]), bytes: z.number().int().min(1).max(MAX_GIF_BYTES),
});
export const slotNumberSchema = z.number().int().min(1).max(SLOT_COUNT);
export const slotSchema = z.object({
  slot: slotNumberSchema, name: z.string().trim().min(1).max(60),
  settings: settingsSchema, image: imageInfoSchema.nullable(),
});
const themeMap = z.record(z.string(), themeSchema);
export const setThemeSchema = z.object({
  scope: z.enum(["default", "project", "thread"]), id: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/).nullable(),
  theme: themeSchema.nullable(),
}).strict().refine(value => value.scope === "default" ? value.id === null && value.theme !== null && value.theme !== "off" : value.id !== null, "Choose a theme and where it applies.");
export type SetTheme = z.infer<typeof setThemeSchema>;
export const MAX_AVATARS = 24;
export const savedAvatarSchema = z.object({ id: z.number().int().positive(), look: avatarSchema });
export const snapshotSchema = z.object({
  settings: settingsSchema, image: imageInfoSchema.nullable(),
  slots: z.array(slotSchema).max(SLOT_COUNT), activeSlot: slotNumberSchema.nullable(),
  themes: z.object({ thread: themeMap, project: themeMap }).optional(),
  avatars: z.array(savedAvatarSchema).optional(),
});
export type Snapshot = z.infer<typeof snapshotSchema>;
export const uploadSchema = z.object({
  name: z.string().trim().min(1).max(160),
  dataUrl: z.string().max(Math.ceil(MAX_GIF_BYTES / 3) * 4 + 40),
}).strict();
export const applySchema = z.object({
  settings: settingsSchema,
  image: z.discriminatedUnion("action", [
    z.object({ action: z.literal("keep") }).strict(),
    z.object({ action: z.literal("remove") }).strict(),
    uploadSchema.extend({ action: z.literal("replace") }).strict(),
  ]),
  saveSlot: z.object({ slot: slotNumberSchema, name: z.string().trim().min(1).max(60) }).strict().optional(),
}).strict();
export type ApplyInput = z.infer<typeof applySchema>;
export const CHANGED = "pixel-scenes-changed";
export function imageUrl(image: Snapshot["image"]): string | null {
  // The type hint lets the renderer pick the animated path without fetching
  // first; the server ignores it and serves the stored type.
  return image ? `/api/v1/plugins/pixel-scenes/http/image?v=${image.version}${image.mime === "image/gif" ? "&type=gif" : ""}` : null;
}
export function isAnimatedImage(url: string | null): boolean {
  return url !== null && (url.startsWith("data:image/gif;") || url.endsWith("&type=gif"));
}
// Per-device choice, kept in this browser/app's localStorage so each machine
// can show a different saved slot (or no Pixel Scenes at all) from the same BB server.
export type DeviceChoice = "shared" | "off" | number;
export const DEVICE_KEY = "pixel-scenes.device-background";
export function readDeviceChoice(): DeviceChoice {
  try {
    const raw = globalThis.localStorage?.getItem(DEVICE_KEY);
    if (raw === "off") return "off";
    const slot = slotNumberSchema.safeParse(Number(raw));
    return raw && slot.success ? slot.data : "shared";
  } catch { return "shared"; }
}
export function writeDeviceChoice(choice: DeviceChoice): void {
  try {
    if (choice === "shared") globalThis.localStorage?.removeItem(DEVICE_KEY);
    else globalThis.localStorage?.setItem(DEVICE_KEY, String(choice));
  } catch { /* Storage unavailable: stay on the shared background. */ }
}
/** One saved slot's look, with the app-wide settings in place. */
function withSlot(snapshot: Snapshot, number: number): Snapshot | null {
  const saved = snapshot.slots.find(slot => slot.slot === number);
  if (!saved) return null;
  return { ...snapshot, settings: { ...saved.settings, ...appWide(snapshot.settings) }, image: saved.image };
}
const turnedOff = (snapshot: Snapshot): Snapshot => ({ ...snapshot, settings: { ...snapshot.settings, enabled: false } });
export function forDevice(snapshot: Snapshot, choice: DeviceChoice): Snapshot {
  if (choice === "off") return turnedOff(snapshot);
  return (choice === "shared" ? null : withSlot(snapshot, choice)) ?? snapshot;
}
export function withTheme(snapshot: Snapshot, theme: Theme): Snapshot | null {
  if (theme === "off") return turnedOff(snapshot);
  if (theme.startsWith("slot:")) return withSlot(snapshot, Number(theme.slice(5)));
  return { ...snapshot, settings: { ...snapshot.settings, scene: theme as BuiltIn } };
}
/** The thread's theme, else its project's, else this device's background. */
export function forPlace(snapshot: Snapshot, choice: DeviceChoice, place: { thread?: string; project?: string }): Snapshot {
  if (choice === "off") return forDevice(snapshot, choice);
  for (const theme of [snapshot.themes?.thread[place.thread ?? ""], snapshot.themes?.project[place.project ?? ""]]) {
    // A theme whose slot was cleared falls through to the next level.
    const themed = theme && withTheme(snapshot, theme);
    if (themed) return themed;
  }
  return forDevice(snapshot, choice);
}
