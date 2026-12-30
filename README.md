# Pixel Scenes

Living pixel scenes behind your BB chats, lit by your own clock, with pets that walk
around in them. Poke a pet, or pick it up and toss it.

![A pixel meadow behind the New thread screen](./screenshots/new-thread.png)

A fork of [Aura](https://github.com/MateoCerquetella/bb-plugins/tree/main/plugins/aura)
by Mateo Cerquetella (MIT). Aura's personal PNG, JPG and GIF backgrounds, Capy's
animated dithering, six saved looks and the optional GitHub activity overview are
still here.

## Install

Requires BB 0.40+.

```sh
bb plugin install pixel-scenes@bb-community
```

Then open the palette icon in a thread's right panel, or **Settings → Pixel Scenes**.

To work on it, clone this repository and run:

```sh
npm install
npm run check
bb plugin install . --yes
```

## Use Pixel Scenes

Changes save by themselves. The picture at the top of the editor shows them first.

**Scene**
- **Show in** picks where a scene applies: everywhere, this project or this chat.
  The chat wins, then its project, then everywhere else.
- Pick a built-in scene, describe your own, use an image, or go plain. The chips
  above the prompt fill it in for you. A prompt can also ask for pets, a
  drawing style, faded edges, a scroll effect or a reading area.
- The BB server runs its signed-in Claude Code CLI with no tools, so the prompt
  (and the current scene or character, when you change one) is sent to Claude and
  uses that account. Claude returns a checked recipe of shapes, colors and
  weather, never code or an image: it can arrange what Pixel Scenes knows how to draw.
- Scenes follow this computer's clock with fixed hours: dawn around 5:00-8:00,
  dusk around 17:30-20:00. They do not track seasons or your location.
- **Save this look** keeps up to six looks, each with its own image.
- PNG and JPG up to 32 MB are resized to fit the 2 MB stored-image limit. GIFs up
  to 8 MB and 4,096 px per side are stored as they are.

**Pets**
- Up to eight at once: cat, dog, puppy, rabbit, hamster, cow, sheep, monkey, robot,
  fox, duck, penguin, panda, pig, frog, capybara and deer, most in several colors.
- **Add your own** opens a prompt that is already filled in. Your characters are
  built from the same parts as the others, and up to 24 are kept.
- Click a pet to poke it, or drag it and toss it. Trees, houses, lanterns,
  clouds, the sun, the moon and the ground answer clicks too. Each answer is
  random. Only bare wallpaper responds, never text or controls. No sounds or scores.

**Style**
- **Pixels**, **Dots** (Capy's dithering) or **Characters**, for scenes and images.
  Characters have ready-made sets, or type your own. Pets stay as pixels so you can
  still see them; **Pets** can give them a character texture instead.
- **Fade the scene out** from any side, all edges or as a circle, or invert it.
  Also pixel size and strength.

**Reading area**
- What sits behind your messages: a solid page, a tint, frosted glass, liquid
  glass or nothing. Liquid glass bends the scene at its edges (your own images and
  patterns stay straight).
  The page can fade from any side, all edges or as a circle, or inverted. Only the
  page fades: words and tables stay solid.
- With a whole tinted or glass page, the message box, the banners above it, cards,
  code and bubbles are glass too. When the page fades or is transparent, they stay solid.
  The composer always keeps some frost, so messages do not show through it.
- **Page color** tints the page and everything on it. It stays dark on a dark theme and
  light on a light one, so words are easy to read.

**Motion**
- **Automatic** draws about 8 frames a second, and saves power while the computer is
  unplugged. **Battery saver** always does: about 2 frames a second, and none when BB
  is not the active window. **Off** shows one still picture. Browsers that do not
  report the battery (Safari, Firefox) count as plugged in.
- Turn reactions off, or choose what happens when you scroll a chat.
- With Reduce Motion on, the scene holds still and the sky updates once a minute.

**More**
- New thread screen only, half height on New thread, top bar background, activity
  overview and reset. These stay the same when you switch looks.
- **On this device** shows a saved look, or nothing, in this browser or app only.
  **BB palette on this device** does the same for BB's palette, which is
  otherwise one setting for the whole server.

Settings are shared across this BB server and its remote clients. Other windows
refresh on focus or within 15 seconds. Images stay in plugin-owned SQLite, are served
through a BB-authenticated route, and are never sent to Capy or included in prompts.

## Activity overview

Turn on **Activity overview** in **Settings → Pixel Scenes** to show a compact overview
below the native New thread composer. It is off by default. This preference stays
global when switching looks or resetting a background. Composer centering stays
active with the overview or wallpaper disabled; short windows and long drafts
remain scrollable. On phones the native composer stays pinned to the bottom of
the screen, with recent threads scrolling above it and the overview below the
composer. The overview is part of Pixel Scenes, with no extra plugin required.

The BB server needs an authenticated [GitHub CLI](https://cli.github.com/): run
`gh auth login` directly on that server if necessary. Pixel Scenes invokes `gh api` against
GitHub; credentials stay in the CLI and are never sent to the browser. The
overview makes no activity requests while disabled. Results are cached for five
minutes, with an update time displayed in the UI.

- **Contributions:** actual dated GitHub contribution-calendar counts. The
  selected period covers 30, 90 or 365 inclusive UTC dates ending today. Dates
  retain GitHub's contribution-day attribution; today's counts are still changing.
- **PRs opened / merged:** authored PR counts by creation or merge date. These
  use different events and can differ from contribution totals.
- **Review contributions:** GitHub's counted pull-request review contributions,
  rather than every individual review comment.
- **Patterns:** longest consecutive active streak within the selected period;
  current streak ends today or, if today has zero contributions, yesterday.
  Busiest date/month come from dated counts; earliest dates win ties. Streaks
  are bounded by the selected interval.
- **Repositories:** actual contribution repositories returned by GitHub, up to
  100 per contribution category. Scoped PR counts and available review counts
  requery that repository. GitHub's global contribution calendar has no repository
  filter, so repository contributions, calendar and patterns display **Unavailable**.
  Pixel Scenes never reuses global counts under a repository label.
- **Links:** open your real authored PRs and review-request search on GitHub.
  No invented attention items or example activity ship in the overview.

Visibility follows the authenticated account's GitHub permissions and private
contribution settings. Loading, incomplete, missing-authentication and API-error
states omit unconfirmed metrics and offer retry where appropriate. A complete
empty response shows zero activity explicitly. Source failures never become zero.
The heatmap scrolls inside its own keyboard-accessible region on narrow screens.

## CLI

```sh
bb pixel-scenes status --json
bb pixel-scenes slots
bb pixel-scenes use 1
bb pixel-scenes scene autumn-shrine
bb pixel-scenes theme project <project-id> seaside-town
bb pixel-scenes theme thread <thread-id> clear
bb pixel-scenes new-thread-only on
bb pixel-scenes new-thread-only off
bb pixel-scenes overview on
bb pixel-scenes overview off
bb pixel-scenes enable
bb pixel-scenes disable
bb pixel-scenes reset
```

Slots are the saved looks. Use the editor to upload images and save looks. CLI output contains metadata,
never image bytes.

## Reading and composing

Existing conversations have an opaque, theme-colored reading column unless you
choose another **Reading area**. The background stays visible in the side margins
all the way to the bottom, including beside the composer.
Wide Markdown tables get a backing across their entire width, including where they
extend beyond the normal reading column.
Half height applies only to the New thread screen.
On screens 768px and wider the New thread composer stays centered, with the
optional overview below it. Below that breakpoint Pixel Scenes leaves BB's compact
layout untouched: the composer stays pinned to the bottom of the screen for
one-thumb reach and the Recent list scrolls above it. On phones the Recent list
sits in its own theme-colored card below the wallpaper, with a quiet heading
rule and hairline dividers between threads.
Short windows and long drafts remain scrollable. Background styling follows
Pixel Scenes' enable/scope settings; composer centering stays independent of them.

## Effect and verification

The shader and fade masks come from [Capy](https://capy.ai/new). Source URLs and
the Paper Shaders Apache-2.0 license are recorded in
[THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md). Wallpaper requests stay local;
the optional overview requests GitHub activity from the BB server.

Pixel Scenes decorates BB's `root-compose-main-panel` and `thread-detail-timeline-panel`
DOM containers. Recheck these host names when upgrading BB. Canvas/GL resources,
observers and listeners are disposed when disabling or reloading. Noise and photo animation
run at the chosen FPS and pause off-screen, when hidden, and for reduced motion.
GIF frames keep their own timing and are decoded with WebCodecs' `ImageDecoder`;
without it, the shader shows the first frame. The image/gradient remains if WebGL is unavailable.

```sh
npm run check
```

Unit tests cover atomic apply/rejection, six-slot persistence and replacement,
global scope/overview preferences across switches, deletion/reset, legacy settings, and DOM cleanup
when switching to New thread only.
Activity tests cover UTC date ranges, gaps/ties/streaks, actual response parsing,
auth/source failures, scoped queries, discovery bounds, cache expiry/coalescing,
late responses, retry and disabled/empty/unavailable states. The component tests
use the SDK's isolated slot harness; installed-host screenshots require a
signed-in BB browser session.
