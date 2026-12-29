import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("Settings, the thread side panel and the New thread panel share one Pixel Scenes editor", async () => {
  const source = await readFile(new URL("../app.tsx", import.meta.url), "utf8");
  assert.match(source, /settingsSection\(\{[^}]*component:\s*BackgroundEditor/s);
  assert.match(source, /experimental_tab\(\{.*availability: "fixed".*component:\s*BackgroundEditor/);
  assert.match(source, /experimental_newThreadPanelAction\(\{[^}]*component:\s*BackgroundEditor/s);
  assert.match(await readFile(new URL("../lib/editor.tsx", import.meta.url), "utf8"), /label="Top bar background"/);
});
