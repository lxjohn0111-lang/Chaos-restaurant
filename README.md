# 🍔 Chaos Cooking Simulator

A first-person restaurant survival game for the browser, built for **CrazyGames** with the **CrazyGames HTML5 SDK v3** integrated.
You run a diner on your own: take orders, cook, assemble, serve, and deal with the chaos. Something weird happens every day: grease fires, aliens, ghosts, goats, UFO abductions, disco fever, indoor tornadoes, health inspectors, kaiju walking past the window. **Survive as many days as you can.**

Everything is procedural: every model, texture, sound effect and music track is generated in code. There are no asset files besides the fonts.

## Features

- **First-person cooking that feels good:** two-sided patty grilling with a flip animation and a shader that browns each side separately. Eggs crack into the pan with flying shell halves. Cheese melts over hot patties. You chop with a knife on a cutting board, pour soda with a rising fill gauge, pull fries from the fryer, brew espresso and blend milkshakes. Burgers stack with a squash-and-bounce animation and a rising "plop" pitch.
- **Detailed models everywhere:** sesame-seed buns with baked colour gradients, lobed tomatoes with seed cross-sections, ruffled lettuce, wavy bacon, Swiss-cheese holes, condensation droplets and ice cubes in cups, latte art, a sizzle-shield grill, a wire fryer basket, a jukebox with glowing tubes, and so on.
- **Jelly NPCs:** wobbly gummy bodies with a squash-and-stretch shader, googly eyes whose pupils are physically simulated, noodle arms with cartoon gloves, a verlet ragdoll for slips and bonks, and gibberish voices. Hundreds of combinations of body shapes, hats, hair, glasses, mustaches, outfits and props, plus 35+ special characters.
- **159 chaos events** in 8 categories: fires, messes, critters, special visitors, reality modifiers, machine malfunctions, phone calls and scripted set pieces. Each has a funny Weirdpedia (codex) entry and a rarity tier (common to legendary).
- **Interactive tutorial** led by the ghost of Uncle Sal. It covers a burger, a soda, fried eggs and putting out a fire, then hands you the restaurant to customise.
- **Customisation:** restaurant name (shown on the neon sign, menu board and cups), neon colour, wall paint, floor style, seats, table tops, chef sleeves and a counter mascot. Plus 21 permanent decorations bought with Golden Spatulas (aquarium, arcade cabinet, disco ball, shop cat, moose head with googly eyes, and more).
- **Progression:** chef levels with silly titles, recipe unlocks (fries, bacon, coffee, onions, hot dogs, milkshakes), 36 achievements, 3 daily goals per day, combos, daily login streaks, personal-best tracking and per-run upgrades.

## Controls

| Action | Input |
| --- | --- |
| Move / Run / Jump | `WASD` / `Shift` / `Space` |
| Look | Mouse |
| Interact (pick up, place, cook, serve, take order) | **Left click** or `E` |
| Hold actions (pour soda, spray extinguisher, mop, fast chop) | **Hold left click** |
| Throw held item | **Right click** or `Q` (a customer catches a dish they ordered; anything else bonks them, and critters can be hit) |
| Drop held item | `F` (a dish dropped onto the table of the customer who ordered it counts as served) |
| Recipe book | Hold `Tab` |
| Pause / menus | `Esc` |

### Phones and tablets

Touch controls switch on automatically on touch devices (or the moment you touch the screen).

| Action | Touch |
| --- | --- |
| Move | Drag anywhere on the **left side** (a floating joystick appears under your thumb) |
| Look | Drag on the **right side** |
| Interact | **Tap** the thing you want to use (it doesn't have to be in the middle of the screen), or the **✋ USE** button |
| Hold actions (pour, spray, mop, chop) | **Long-press** the thing, or hold **✋ USE** (you can keep dragging to aim while holding) |
| Throw / Jump / Run | **🎯**, **⤒** and **🏃** buttons (run is a toggle) |
| Pause / Recipe book | **⏸** / **📖** buttons |

The HUD, dialogs and menus scale down on small screens, and every menu scrolls with a finger. Landscape is best; in portrait a hint suggests turning the phone sideways.

## Running locally

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build into dist/
npm run preview  # serve the production build
```

Without the CrazyGames SDK (for example on localhost or with an ad blocker) the game falls back to `localStorage` saves. Ads resolve immediately, and rewarded ads grant the reward so you can test those flows.

## Uploading to CrazyGames

Everything for the submission is in **`crazygames-upload/`**:

| File | What it is |
| --- | --- |
| `chaos-cooking-simulator.zip` | The game: a zip with **one file**, `index.html`, with all JS, CSS and fonts inlined. Only the CrazyGames SDK is loaded from `sdk.crazygames.com`. |
| `video-landscape-1920x1080.mp4` / `video-portrait-1080x1620.mp4` | Short gameplay videos |
| `description.md` | Short description and controls text for the store page |

Rebuild the zip with `npm run build:crazygames` (uses `vite.single.config.js` + `tools/build-crazygames.cjs`).
Re-render the videos with `node tools/video.cjs <w> <h> <outDir> [seconds] [fps]` against a running `npx vite preview`, then encode the frames with ffmpeg.
Recommended portal settings: **desktop + mobile**, orientation **landscape**, progress saving **via the CrazyGames Data module**.

### SDK integration (`src/core/sdk.js`)

| SDK call | When |
| --- | --- |
| `SDK.init()` | At boot, before anything else (with a 4 s timeout fallback) |
| `game.loadingStart()` / `loadingStop()` | Around procedural world generation and shader compilation |
| `game.gameplayStart()` / `gameplayStop()` | Whenever the player enters or leaves active play (pause, menus, end of day, customisation, game over) |
| `game.happytime()` | Level-ups, completed daily goals, surviving a day |
| `ad.requestAd('midgame')` | Between days, from day 3 onwards, and when reopening after a game over |
| `ad.requestAd('rewarded')` | **Second chance** after a game over (once per run), and **double today's tips** on the end-of-day screen |
| `game.settings.muteAudio` + `addSettingsChangeListener` | Respected by the audio mixer |
| `data.getItem` / `setItem` | All progress (chef level, spatulas, decor, customisation, achievements, current run). Synced to the player's account when logged in; `localStorage` is only used when the SDK isn't available. Pending saves are flushed when the tab is hidden or closed. |

Audio is muted and the `AudioContext` suspended while an ad plays. The game loop pauses during midgame ads. No `alert`/`confirm`, no external links, and keys like Space and arrows don't scroll the page.

## Loading speed and performance

- **Small download:** one ~300 KB (gzipped) script, a CSS file and three web fonts. All models, textures, sounds and music are generated on the device, so there are no assets to download.
- **The loading screen paints instantly:** it's plain HTML/CSS in `index.html`, ahead of the SDK script and the game bundle.
- **No hitches mid-shift:** every shader (the restaurant, every food and tool, customers, critters, and the things only chaos events create) is compiled during the loading bar, for the post-processing render target the game really draws into. It runs in small chunks, or in parallel with `KHR_parallel_shader_compile` where the GPU supports it.
- **Few draw calls:** static geometry is baked per material. Plain-coloured materials are merged into shared vertex-coloured ones, and small label/sign/poster canvases are packed into texture atlases (`src/gfx/atlas.js`; a packed canvas that's redrawn at runtime updates its atlas slot automatically). Each customer's hat, hair, clothes and face accessories are merged too, and tiny face details are hidden beyond ~5 m.
- **Static shadows:** only the room casts into the key light's shadow map. It's redrawn only when the room changes (customisation, decor, unlocked tables), not every frame. Customers get a cheap blob shadow, which also works on low quality.
- **Fewer lights and triangles:** one shared effect light handles the flashlight, fires and the disco ball. Rounded boxes use as many corner segments as their radius needs, and curved shapes use fewer segments on low quality.
- **"Lite" rendering on phones and weak GPUs** (the `low` preset, automatic on touch devices): standard instead of physical materials, smaller textures without normal maps, no shadow maps, no bloom, no MSAA, and a capped pixel ratio.
- **Adaptive quality:** the starting preset depends on the GPU (high only for dedicated GPUs and Apple M-chips). During play the frame rate is watched continuously: below ~40 fps it steps down from high to medium to low, then to a lower resolution. Automatic steps never toggle shadows, because that would recompile every shader.

## Project structure

```
src/
  core/      state (global context), sdk, save, audio (procedural SFX + music sequencer), utils
  gfx/       textures (canvas), materials (custom shaders: cooking meat, melting cheese, jelly bodies, outlines),
             geometry helpers + static mesh baking, particles, post-processing (bloom + colour grade)
  models/    food & handheld items, kitchen equipment, dining room & decor, jelly NPCs, critters
  world/     restaurant layout, street outside, lighting, time of day, customisation, decor slots
  game/      items, stations, player & input, orders, customers, hazards, events + 159 event defs,
             progression, day/economy, tutorial
  ui/        HUD, tickets, world-anchored tags/bubbles/gauges, dialogs and all menu screens
tools/       headless Playwright scripts used for automated play-testing during development
docs/        GAME_DESIGN.md: retention psychology and where it's implemented
```
