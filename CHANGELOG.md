# Changelog

## 1.1.1 - 2026-12-30

- Switching between a chat, New thread, Canvas and other pages keeps the same scene
  instead of painting it again, so tabs open without the delay. Pets stay where they were.
- Scenes start faster, and the scenery is repainted every 5 minutes instead of every
  minute, so there are fewer small hitches while you work.

## 1.1.0 - 2026-12-30

- Add **Page color** to the reading area: six colors, or your own. It keeps your hue and
  adjusts how light it is, so words stay readable on dark and light themes.
- Banners above the message box (running commands, to-dos, queued messages) are now
  glass like the rest of the page.
- **Page strength** now also changes the message box, cards and banners, and the lit rim
  of liquid glass runs down to the bottom of the page.

## 1.0.0 - 2026-12-30

- First public release, under a new name: **Pixel Scenes**, formerly Engawa. The plugin
  id, the settings page and the command are now `pixel-scenes`.

## 0.6.0 - 2026-12-29

- Add **Motion**: Automatic, Full, Battery saver and Off. Automatic saves power while
  the computer is unplugged.
- Tinted, Glass and Liquid glass now continue under the message box. The message box,
  cards, code and bubbles are glass too.
- Liquid glass has square corners. The scene bends its own picture, which is much
  lighter while an agent works and also works in Safari and Firefox. Your own images
  and patterns no longer bend.
- Pets take half as many drawing steps, and patterns no longer wake at every screen
  refresh.

## 0.5.3 - 2026-12-29

- Characters now fill the darkest sky, up to the top edge.
- Pets need much less processor time to draw; they look the same.

## 0.5.2 - 2026-12-29

- Fix Characters showing the plain pixel scene on real graphics cards.
- Changes reach the page sooner, without waiting for the server.
- Add **Liquid glass** to the reading area: clear, lit at the rim, and it bends the
  scene at its edges.
- Animals are now called **Pets**.

## 0.5.1 - 2026-12-29

- Transparent now changes only the page behind your messages. Words, code, tables
  and message bubbles stay solid.
- Choose where that page turns transparent: from the top, bottom, left or right, both
  sides, all edges, or a circle, with a fade length and **Invert**. Tinted and
  Glass have the same choices, and so does fading the scene itself.
- Characters: animals can take on the character texture. Pixels stay the default.

## 0.5.0 - 2026-12-29

- Add 16 more animals, up to eight at once, and **Add your own**: describe a
  character and Claude builds it from the same parts.
- Poke, drag and toss any animal. Trees, houses, clouds, the sun, the moon and the
  ground answer clicks too, with a random reply each time.
- Add drawing styles for scenes and images: Pixels, Dots and Characters, with
  ready-made character sets or your own.
- Add faded edges, scroll effects, and a reading area that can be solid, tinted,
  glass or transparent.
- Prompts can set the animals, style, edges, scroll effect and reading area.
- Replace the settings screen. Changes save by themselves, with a live preview.
- Move the editor from the thread header to the right panel.
- A new install starts with the flower meadow and the cat.

## 0.4.0 - 2026-12-29

- Rename the plugin to **Engawa** (id `engawa`, command `bb engawa`). It is a fork
  of [Aura](https://github.com/MateoCerquetella/bb-plugins/tree/main/plugins/aura);
  entries up to 0.2.10 are Aura's.
- Keep the cat's head and body level on a slope; only its paws follow the hill.
  It no longer shuts its eyes while it walks in the evening.

## 0.3.0 - 2026-12-29

- Add **Describe your background** in Settings → Engawa: type a prompt and Claude
  turns it into a live pixel scene in about ten seconds. Prompt again to change it.
- Add **Scene**, with six built in: Flower meadow, Mountain ledge, Autumn
  shrine, Seaside town, Snowy village and Lavender city. Sky, sun, moon, stars
  and lighting follow this computer's local clock, plants sway, and a small cat
  strolls along the hill, rests and naps between walks at night. Off by default;
  images, patterns, slots and all other settings work as before.
- Add **themes per thread and per project**, from the new button in a thread's
  header or Settings → Engawa. A thread's theme wins over its project's, and a
  project's over the default. A saved slot can be a theme too.
- Scenes respond to clicks: pet the cat, call it from the grass, rustle flowers,
  tap a cloud, the sun or the moon. Off with Reduce Motion.
- Put a readable surface behind the New thread home sections when a scene fills
  the whole screen.
- Add `bb engawa scene <name>` and `bb engawa theme default|project|thread …`.

## 0.2.10 - 2026-11-17

- Add **Palette on this device** in Settings → Aura. BB keeps one palette for
  the whole server; this overrides it in one browser or app only: BB default,
  any custom palette, or any plugin palette. Light, Dark or System still follows
  Settings → Appearance. Built-in Nord, Dracula, Solarized, Gruvbox and
  Catppuccin are not offered because BB does not expose their CSS.

## 0.2.9 - 2026-11-17

- Add **On this device** in Settings → Aura: each browser or app can follow the
  shared background, show a specific saved slot, or turn Aura off and keep the
  plain BB theme. The choice is saved locally, so it differs per machine.

## 0.2.8 - 2026-11-03

- Show the mobile New thread Recent list as one themed card over the wallpaper
  instead of loose rows under an opaque sticky band. The heading sits above a
  hairline rule and threads are separated by hairline dividers, so the list
  stays readable in light and dark themes while the wallpaper remains visible
  above and around it.

## 0.2.7 - 2026-11-02

- Keep BB's native compact New thread composer pinned to the bottom of the
  screen on phones. Aura's centered composition now applies only at 768px and
  wider, so mobile recents scroll above a thumb-reachable composer while the
  wallpaper and half-wallpaper modes still render.

## 0.2.6 - 2026-11-02

- Keep the wallpaper out of BB's top bar by default so the header cannot pick
  up the background. Add a **Top bar background** checkbox in Settings → Aura
  to opt the wallpaper back in behind the top bar.

## 0.2.5 - 2026-10-30

- Keep pixel dithering continuous when the panel size is not a multiple of four
  pixels instead of splitting the canvas into four threshold quadrants.

## 0.2.4

- Fix settings failing to load with `Unrecognized key: "activityOverview"` when
  data written by this build is read by the older published 0.2.3 release.
  Stored settings now ignore unknown keys instead of rejecting the snapshot.
- Add a default-off GitHub activity overview inside AURA, using authenticated
  dated contributions and actual PR/review counts with explicit source limits.
- Preserve native composer centering with wallpaper/overview disabled and make
  the compact New thread layout scrollable with the overview below the composer.
- Keep overview settings global across background slots and resets; add
  `bb aura overview on|off`. Preserve installed animation speed/quality controls.
- Accept animated GIF backgrounds up to 8 MB, stored as uploaded. Capy dithering
  plays them frame by frame with their own frame timing.
- Add texture choices: seven patterns for the image-free effect, five motions for
  photo dithering (including Still), and four dither styles. Existing backgrounds
  and saved slots keep their current look.

## 0.2.3

- Add 15, 30, and 60 FPS animation-speed controls.
- Add Performance, Balanced, and Sharp WebGL render-quality controls.
- Preserve conservative defaults for existing backgrounds and saved slots.

## 0.2.2

- Add theme-aware reading surfaces to New thread controls and recent threads.
- Cache immutable versioned background images privately for one year.
- Reduce animated dither rendering to 15 FPS and one-third resolution.
- Cache WebGL uniform locations instead of resolving them every frame.

## 0.2.1

- Extend chat wallpapers to the bottom of the pane, including beside the composer.
- Keep half/full wallpaper selection in Aura settings; remove the composer toggle.
- Fade half wallpapers out at the midpoint of New thread; keep chats full-height.
- Restore the correct background when BB reuses panels during navigation.
- Keep wide tables readable beyond the message column, with horizontal scrolling.
- Preserve saved images, slots, dimming preference and scope across reloads.
