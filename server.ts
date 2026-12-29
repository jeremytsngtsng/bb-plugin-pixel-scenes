import { randomBytes } from "node:crypto";
import { defineRpcContract, type BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";
import { avatarSchema, type Avatar } from "./lib/avatars.ts";
import { appWide, CHANGED, defaults, MAX_AVATARS, SCENES, settingsSchema, setThemeSchema, snapshotSchema, applySchema, slotNumberSchema, themeSchema, type SetTheme, type Snapshot, type ApplyInput } from "./lib/model.ts";
import { decodeImage } from "./lib/image.ts";
import { composeAvatar, composeScene } from "./lib/compose.ts";
import { MAX_PROMPT, recipeSchema, RECIPE_CHARS } from "./lib/recipe.ts";
import { activityInputSchema, activityResultSchema } from "./lib/activity.ts";
import { createActivityService } from "./lib/github.ts";

const promptSchema = z.string().trim().min(1).max(MAX_PROMPT), avatarId = z.number().int().positive();
export const rpcContract = defineRpcContract({
  get: { input: z.null(), output: snapshotSchema },
  apply: { input: applySchema, output: snapshotSchema },
  setDimmer: { input: z.object({ enabled: z.boolean() }).strict(), output: snapshotSchema },
  setActivityOverview: { input: z.object({ enabled: z.boolean() }).strict(), output: snapshotSchema },
  activity: { input: activityInputSchema, output: activityResultSchema },
  compose: { input: z.object({ prompt: promptSchema, recipe: z.string().max(RECIPE_CHARS) }).strict(), output: z.object({ recipe: z.string().max(RECIPE_CHARS), name: z.string(), look: settingsSchema.pick({ style: true, edge: true, edgeInverted: true, scroll: true, reading: true, readingEdge: true, readingInverted: true }).partial() }) },
  composeAvatar: { input: z.object({ prompt: promptSchema, look: avatarSchema.nullable() }).strict(), output: avatarSchema },
  saveAvatar: { input: z.object({ id: avatarId.nullable(), look: avatarSchema }).strict(), output: snapshotSchema },
  deleteAvatar: { input: z.object({ id: avatarId }).strict(), output: snapshotSchema },
  activateSlot: { input: z.object({ slot: slotNumberSchema }).strict(), output: snapshotSchema },
  deleteSlot: { input: z.object({ slot: slotNumberSchema }).strict(), output: snapshotSchema },
  setTheme: { input: setThemeSchema, output: snapshotSchema },
  reset: { input: z.null(), output: snapshotSchema },
});
type Stored = { settings: string; image_info: string | null; image_bytes: Buffer | null };
export default function pixelScenes(bb: BbPluginApi): void {
  const activity = createActivityService();
  const db = bb.storage.database();
  bb.storage.migrate(db, [
    "CREATE TABLE background (id INTEGER PRIMARY KEY CHECK (id = 1), settings TEXT NOT NULL, image_info TEXT, image_bytes BLOB)",
    "ALTER TABLE background ADD COLUMN active_slot INTEGER",
    "CREATE TABLE slots (slot INTEGER PRIMARY KEY CHECK (slot BETWEEN 1 AND 6), name TEXT NOT NULL, settings TEXT NOT NULL, image_info TEXT, image_bytes BLOB)",
    "CREATE TABLE themes (scope TEXT NOT NULL CHECK (scope IN ('thread', 'project')), id TEXT NOT NULL, theme TEXT NOT NULL, PRIMARY KEY (scope, id))",
    "CREATE TABLE avatars (id INTEGER PRIMARY KEY, look TEXT NOT NULL)",
  ]);
  db.prepare("INSERT OR IGNORE INTO background (id, settings) VALUES (1, ?)").run(JSON.stringify(defaults));
  function read(): Snapshot {
    const row = db.prepare("SELECT settings, image_info, active_slot FROM background WHERE id = 1").get() as Stored & { active_slot: number | null };
    const slots = (db.prepare("SELECT slot, name, settings, image_info FROM slots ORDER BY slot").all() as (Stored & { slot: number; name: string })[])
      .map(slot => ({ slot: slot.slot, name: slot.name, settings: JSON.parse(slot.settings), image: slot.image_info ? JSON.parse(slot.image_info) : null }));
    const themes: NonNullable<Snapshot["themes"]> = { thread: {}, project: {} };
    const chosen = db.prepare("SELECT scope, id, theme FROM themes").all() as { scope: "thread" | "project"; id: string; theme: string }[];
    // A theme from a newer Pixel Scenes build is skipped, not fatal.
    for (const { scope, id, theme } of chosen) { const known = themeSchema.safeParse(theme); if (known.success) themes[scope][id] = known.data; }
    const avatars = (db.prepare("SELECT id, look FROM avatars ORDER BY id").all() as { id: number; look: string }[]).map(({ id, look }) => ({ id, look: JSON.parse(look) }));
    return snapshotSchema.parse({ ...(chosen.length ? { themes } : {}), ...(avatars.length ? { avatars } : {}), settings: JSON.parse(row.settings), image: row.image_info ? JSON.parse(row.image_info) : null, slots, activeSlot: row.active_slot });
  }
  function changed(): Snapshot { const value = read(); bb.realtime.publish(CHANGED, null); return value; }
  function apply(input: ApplyInput): Snapshot {
    // Validate/decode before entering the transaction. A bad image never applies
    // partial settings or overwrites a saved slot.
    const value = applySchema.parse(input);
    const decoded = value.image.action === "replace" ? decodeImage(value.image.dataUrl) : null;
    db.transaction(() => {
      const previous = db.prepare("SELECT settings, image_info, image_bytes, active_slot FROM background WHERE id = 1").get() as Stored & { active_slot: number | null };
      let info = previous.image_info, bytes = previous.image_bytes;
      if (value.image.action === "remove") { info = null; bytes = null; }
      else if (value.image.action === "replace" && decoded) {
        bytes = decoded.bytes;
        info = JSON.stringify({ version: randomBytes(12).toString("hex"), name: value.image.name, mime: decoded.mime, bytes: bytes.length });
      }
      const settings = JSON.stringify(value.settings);
      const appearance = (from: Snapshot["settings"]) => JSON.stringify({ ...from, ...appWide(defaults) });
      const sameAppearance = value.image.action === "keep" && appearance(settingsSchema.parse(JSON.parse(previous.settings))) === appearance(value.settings);
      const activeSlot = value.saveSlot?.slot ?? (sameAppearance ? previous.active_slot : null);
      db.prepare("UPDATE background SET settings = ?, image_info = ?, image_bytes = ?, active_slot = ? WHERE id = 1")
        .run(settings, info, bytes, activeSlot);
      if (value.saveSlot) db.prepare("INSERT INTO slots (slot, name, settings, image_info, image_bytes) VALUES (?, ?, ?, ?, ?) ON CONFLICT(slot) DO UPDATE SET name=excluded.name, settings=excluded.settings, image_info=excluded.image_info, image_bytes=excluded.image_bytes")
        .run(value.saveSlot.slot, value.saveSlot.name, settings, info, bytes);
    })();
    return changed();
  }
  function activate(slot: number): Snapshot {
    db.transaction(() => {
      const saved = db.prepare("SELECT settings, image_info, image_bytes FROM slots WHERE slot = ?").get(slot) as Stored | undefined;
      if (!saved) throw new Error(`Slot ${slot} is empty.`);
      const settings = settingsSchema.parse({ ...JSON.parse(saved.settings), ...appWide(read().settings) });
      db.prepare("UPDATE background SET settings = ?, image_info = ?, image_bytes = ?, active_slot = ? WHERE id = 1")
        .run(JSON.stringify(settings), saved.image_info, saved.image_bytes, slot);
    })();
    return changed();
  }
  function deleteSlot(slot: number): Snapshot {
    db.transaction(() => {
      db.prepare("DELETE FROM slots WHERE slot = ?").run(slot);
      db.prepare("UPDATE background SET active_slot = NULL WHERE active_slot = ?").run(slot);
    })();
    return changed();
  }
  function setTheme({ scope, id, theme }: SetTheme): Snapshot {
    const slot = theme?.startsWith("slot:") ? Number(theme.slice(5)) : null;
    if (scope === "default") return slot ? activate(slot) : apply({ settings: settingsSchema.parse({ ...read().settings, scene: theme }), image: { action: "keep" } });
    if (slot && !read().slots.some(saved => saved.slot === slot)) throw new Error(`Slot ${slot} is empty.`);
    if (theme) db.prepare("INSERT INTO themes (scope, id, theme) VALUES (?, ?, ?) ON CONFLICT(scope, id) DO UPDATE SET theme = excluded.theme").run(scope, id, theme);
    else db.prepare("DELETE FROM themes WHERE scope = ? AND id = ?").run(scope, id);
    return changed();
  }
  function reset(): Snapshot {
    return apply({ settings: { ...defaults, ...appWide(read().settings) }, image: { action: "remove" } });
  }
  const lifetime = new AbortController();
  bb.onDispose(() => lifetime.abort());
  let composing = false;
  async function oneAtATime<T>(work: () => Promise<T>): Promise<T> {
    if (composing) throw new Error("Pixel Scenes is already drawing something. Try again in a moment.");
    composing = true;
    try { return await work(); } finally { composing = false; }
  }
  const compose = (input: { prompt: string; recipe: string }) => oneAtATime(async () => {
    const { scene, look } = await composeScene(input.prompt, input.recipe ? recipeSchema.parse(JSON.parse(input.recipe)) : null, lifetime.signal);
    return { recipe: JSON.stringify(scene), name: scene.name, look: Object.fromEntries(Object.entries(look).filter(([, value]) => value !== null)) };
  });
  function saveAvatar({ id, look }: { id: number | null; look: Avatar }): Snapshot {
    const text = JSON.stringify(look);
    if (id !== null) db.prepare("UPDATE avatars SET look = ? WHERE id = ?").run(text, id);
    else if ((read().avatars?.length ?? 0) >= MAX_AVATARS) throw new Error(`You have ${MAX_AVATARS} characters. Delete one first.`);
    else db.prepare("INSERT INTO avatars (look) VALUES (?)").run(text);
    return changed();
  }
  function deleteAvatar({ id }: { id: number }): Snapshot { db.prepare("DELETE FROM avatars WHERE id = ?").run(id); return changed(); }
  bb.rpc.register(rpcContract, { compose, composeAvatar: ({ prompt, look }) => oneAtATime(() => composeAvatar(prompt, look, lifetime.signal)), saveAvatar, deleteAvatar, get: read, apply, setDimmer: ({ enabled }) => {
    const current = read().settings;
    return apply({ settings: { ...current, dimmerEnabled: enabled, fade: enabled && current.fade === 0 ? 1 : current.fade }, image: { action: "keep" } });
  }, setActivityOverview: ({ enabled }) => apply({ settings: { ...read().settings, activityOverview: enabled }, image: { action: "keep" } }),
  activity: input => read().settings.activityOverview ? activity(input) : Promise.resolve({ status: "unavailable" as const, message: "Enable Activity overview in Settings → Pixel Scenes.", data: null }),
  activateSlot: ({slot}) => activate(slot), deleteSlot: ({slot}) => deleteSlot(slot), setTheme, reset });
  bb.http.route("GET", "/image", c => {
    const version = c.req.query("v");
    if (!version || !/^[a-f0-9]{24}$/.test(version)) return c.notFound();
    // A saved slot keeps its own image, even when the active image changes.
    const row = db.prepare("SELECT image_info, image_bytes FROM background WHERE json_extract(image_info, '$.version') = ? UNION ALL SELECT image_info, image_bytes FROM slots WHERE json_extract(image_info, '$.version') = ? LIMIT 1").get(version, version) as Stored | undefined;
    if (!row?.image_info || !row.image_bytes) return c.notFound();
    return new Response(new Uint8Array(row.image_bytes), { headers: {
      "Content-Type": JSON.parse(row.image_info).mime, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    } });
  });
  const usage = `bb pixel-scenes status [--json]\nbb pixel-scenes enable|disable|reset\nbb pixel-scenes slots\nbb pixel-scenes use <1-6>\nbb pixel-scenes scene ${SCENES.join("|")}\nbb pixel-scenes theme default <theme>\nbb pixel-scenes theme project|thread <id> <theme>|clear\n  themes: ${themeSchema.options.join(", ")}\nbb pixel-scenes new-thread-only on|off\nbb pixel-scenes overview on|off\nOpen Settings → Pixel Scenes to upload images, save slots and toggle Activity overview.`;
  bb.cli.register({
    name: "pixel-scenes", summary: "Manage Pixel Scenes backgrounds and saved slots",
    commands: ["status", "enable", "disable", "reset", "slots", "use", "scene", "theme", "new-thread-only", "overview"].map(name => ({ name, summary: `Pixel Scenes ${name}`, usage: `bb pixel-scenes ${name}` })),
    async run(argv) {
      const [command, ...args] = argv.filter(arg => arg !== "--json");
      if (!command || command === "help" || command === "--help") return { exitCode: 0, stdout: usage };
      let result: unknown;
      try {
        if (["status", "slots", "reset", "enable", "disable"].includes(command) && args.length === 0) {
          if (command === "reset") result = reset();
          else if (command === "enable" || command === "disable") result = apply({ settings: { ...read().settings, enabled: command === "enable" }, image: { action: "keep" } });
          else result = command === "slots" ? read().slots : read();
        } else if (command === "use" && args.length === 1 && /^[1-6]$/.test(args[0]!)) result = activate(Number(args[0]));
        else if (command === "scene" && args.length === 1 && SCENES.some(scene => scene === args[0])) result = apply({ settings: settingsSchema.parse({ ...read().settings, scene: args[0] }), image: { action: "keep" } });
        else if (command === "theme" && (args[0] === "default" ? args.length === 2 : args.length === 3)) {
          const theme = args.at(-1), input = setThemeSchema.safeParse({ scope: args[0], id: args[0] === "default" ? null : args[1], theme: theme === "clear" ? null : theme });
          if (!input.success) return { exitCode: 1, stderr: usage };
          result = setTheme(input.data);
        }
        else if (command === "new-thread-only" && args.length === 1 && ["on", "off"].includes(args[0]!)) result = apply({ settings: { ...read().settings, newThreadOnly: args[0] === "on" }, image: { action: "keep" } });
        else if (command === "overview" && args.length === 1 && ["on", "off"].includes(args[0]!)) result = apply({ settings: { ...read().settings, activityOverview: args[0] === "on" }, image: { action: "keep" } });
        else return { exitCode: 1, stderr: usage };
        return { exitCode: 0, stdout: JSON.stringify(result, null, 2) };
      } catch (error) { return { exitCode: 1, stderr: error instanceof Error ? error.message : String(error) }; }
    },
  });
}
