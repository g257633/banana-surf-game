# BANANA SURF GAME — Project Handoff

_Last updated: 2026-12-16. Read this file first when resuming the project in a new chat._

## What this is

A browser Counter-Strike surf clone called **Banana Surf Game** (internal/old title: Surf Strike).
Vanilla **HTML + CSS + JavaScript ES modules** with a vendored **Three.js r160** renderer. No build step, no backend, no npm packages at runtime.

## Run it

```bash
cd /home/g666/Projects/surf
python3 -m http.server 8137 --bind 127.0.0.1
# open http://127.0.0.1:8137
```

Serve over HTTP (opening `index.html` with `file://` breaks ES modules). The Python server dies when the PC shuts down — just restart the command above.

## Controls

| Input | Action |
| --- | --- |
| `W A S D` | Move / strafe. On ramps hold `A` (cyan left-high edge) or `D` (orange right-high edge) to pump speed. |
| Mouse | Steer the carve. In mid-air hold `A`/`D` and steer the same way to **air-strafe and gain speed**. |
| `Space` | Jump off a ramp end. **Hold to auto-hop** on every ground/ramp contact (momentum preserved). |
| `Ctrl` / `Shift` | Crouch / walk |
| `M1` | Banana trick: Twirl (`twirl`) |
| `Q` | Banana trick: Peel / re-peel (`peel`) |
| `E` | Banana trick: Toss & Catch (`toss`) |
| `F` | Banana trick: Balance (`balance`) |
| `G` | Banana trick: Backflip (`flip`) |
| `C` | Banana trick: Shimmy (`shimmy`) |
| `X` | Banana trick: Chop (`chop`) |
| `R` | Banana trick: Rocket (`rocket`) |
| `Enter` | Restart run (resumes from pause; restarts after finish; deploys from menu) |
| `P` | Toggle Practice / Time Trial |
| `M` | Mute / unmute |
| `Esc` | Pause / release mouse lock |
| `←` `→` | Switch route in menu |
| `?` | Surf School |

## Current feature state

### Routes — 18 maps, each harder and structurally different
Order in `MAP_IDS` (`src/maps.js`) and pars (strictly increasing 19 → 66 s):

1. **COVE** (beginner, par 19) — 3 stages, 2 jumps, S-bends
2. **AQUA DOME** (intermediate, par 25) — 4 stages, 3 jumps
3. **SKY GARDEN** (expert, par 27) — 4 stages, 3 jumps
4. **CIRRUS** (expert, par 32) — 5 stages, 4 jumps
5. **ZENITH** (master, par 34) — 5 stages, 4 jumps
6. **GLASSFALL** (master+, par 36) — cascading plunge, 5 stages, 4 huge drop gaps
7. **SWITCHBACK** (insane, par 42) — 6 stages, 168°–176° hairpins, 5 gaps
8. **ZIGZAG** (insane+, par 45) — 7 short stages, ±100° rapid flicks, 6 gaps
9. **VORTEX** (legend, par 48) — clockwise descending spiral (all right turns), 6 stages, 5 gaps
10. **RINGMASTER** (legend+, par 50) — every gap ringed, offset ring holes, 6 stages, 5 gaps
11. **STAIRWAY** (mythic, par 53) — 7 rising stages, 6 step-up ring jumps, climbs 6,200+ u
12. **CORKSCREW** (mythic+, par 56) — ascending counter-clockwise double-curve twist stages (`twistStage`), 6 stages, 5 drop gaps
13. **GAUNTLET** (godlike, par 59) — 7 narrow ribbons, 120°–152° turns, 6 mixed gaps
14. **TITAN** (godlike+, par 62) — 155°–162° giant arcs, gaps up to 2,200 u
15. **ASCENDANT** (ascendant, par 66) — 7 stages, 6 monster gaps up to 2,300 u, final twisted dive

Route builder facts:
- `stage()` = straight catch ramp → one banked carve (`turn`, `rise`, ease-out on climbs) → flat launch lip.
- `twistStage()` = straight catch → two same-direction banked curves → flat lip (used by CORKSCREW and ASCENDANT finish).
- Gaps use `b.gap(dist, dy, { wall })`; some are step-ups (`dy > 0`). Ring wall hole height is auto-centred on the jump arc using `wall.designSpeed = max(950, dist * 0.9)`.
- Finish zones are enlarged to cover the whole finish hoop volume (`radius >= 560`, `yTolerance 620`) so fast/boosted/airborne passes through the finish line always trigger the finish.
- Walls presets: `WALL_STD`, `WALL_WIDE`, `WALL_TITAN`, `RING_A/B/C` (offset ring slalom holes in RINGMASTER).
- Each map has unique meta: title, codename, difficulty, tagline, description, par, medal thresholds, accent colors, and theme (below).

### Art direction
- Pure sky + glass: **no 3D clouds, terrain, ocean or props**.
- 18 painted panoramic equirectangular sky themes in `THEMES` (`src/world.js`): cove, reactor, orbital, cirrus, zenith, glacier, sakura, solar, violet, mint, ember, aurora, storm, opal, cosmic, plus **night skies** midnight (moonlit navy + 340 stars), nebula (violet-pink + 460 stars + halo), eclipse (blood-orange totality + 280 stars). Each defines sky gradient colors, sun dir/color, cloud palette/style, stars, glass/wall tints, accents.
- Sky painter in `world.js` draws 1536×768 canvas panorama (layered cumulus/cirrus, horizon wash, starfield, sun halo) once at world creation; shader adds analytic sun disc/bloom and slow drift.
- Glass ribbons/pads are **real alpha-blended see-through ShaderMaterial** (Fresnel sky reflection, liquid caustic/sweep, sun glint, bright edge lines), rendered **DoubleSide** with the normal flipped for back faces (`if (!gl_FrontFacing) n = -n;`) so undersides/backs are fully textured and visible. Side skirts, hoops and ring walls are translucent glass (DoubleSide).
- Main menu: brand **BANANA SURF GAME** / “BANANA SURF CLUB”; **no DEFY GRAVITY hero title**; compact 2-column picker showing all 18 maps at 1440×900 (scrolls on smaller widths). Counts (`18 OPEN`, `x / 18`) are dynamic.
- Clean frosted-glass HUD: route, timer, radar, strafe/sync panel, speed, **STYLE meter** (rank badge, combo, boost multiplier, segmented fill bar, last trick, %), banana key strip `M1 Q E F G C X R`.
- Game name in `<title>`, meta, menu brand, README, source headers = **Banana Surf Game**.

### Physics (`src/physics.js`, renderer-independent, 128 Hz fixed tick)
Key constants:
- `GRAVITY: 800`, `JUMP_VELOCITY: 301.993377`
- `AIR_ACCEL: 180`, **`AIR_SPEED_CAP: 60`** (raised from 34 so air-strafing clearly gains speed; e.g. 800 → 900+ u/s over 1 s of clean air-strafe)
- `AIR_SPEED_CAP` applies via `airAccelerate` only when airborne; plain forward air travel keeps momentum without gaining.
- `FLOW_GAIN: 340`, `FLOW_MAX: 2300`, `FRICTION: 5.2`, `RAMP_SNAP: 22`, `MAX_VELOCITY: 5000`
- `tickPlayer(player, map, input, dt)` accepts `input.boost` (default 1): scales ground stride target and flow ceiling (`FLOW_MAX * boost`), so full STYLE boost (×1.85) raises flow ceiling to 4,255 u/s.
- Jumping from ground or ramp sets `vel.y = JUMP_VELOCITY`; auto-hop while `input.jump` held; ramp landings rescale speed to pre-landing speed; flow pump adds along velocity while holding the ramp's high-side strafe; ramp glue snaps across curved facet seams.
- Ring walls are oriented planes with a square-ish hole test (3 hull height samples must fit in circular hole bounds) — block solid faces, pass through holes.
- Sub-stepping handles boosted speeds up to 5000 (6–7 substeps max, under the 8 cap).

### Banana system (`src/weapon.js`, `src/tricks.js`, `src/audio.js`, `src/main.js`)
- **Floating banana:** no hand, arm or glove meshes; banana floats on its own with slow levitation bob, drift and gentle tumble. Procedural swept geometry, 1024×512 painted skin texture, stem, calyx, dew drops, blue wave sticker, clearcoat material with custom sky env cube.
- **Peel visual:** partial peel, bottom stays yellow. Unpeeled shows the full `skin` mesh. When peeled (`anim.peel > 0.42`), `skin` hides and `skinBottom` shows (`makeBananaGeometry(1, 0, 0.546)` — bottom half yellow peel skin), the top half shows the inset cream `flesh` mesh (`makeBananaGeometry(0.972)`, near-white flesh texture), and six `makePeelStrip(angle)` yellow petals (using the banana skin texture, with a cream inner lining mesh) fold down over the bottom half. Each petal is spring-jiggle simulated (`swing/sway/curl` with velocity, driven by landings, trick kicks `anim.peelKick`, speed changes and mouse yaw/pitch) and bent per vertex around its root; the wave sticker and dew drops hide while peeled. Peel timing is linear progress (`PEEL_OPEN_DUR = 1.45 s`, `PEEL_CLOSE_DUR = 1.05 s`), composition switches at `PEEL_ON = 0.24` (~0.35 s in) with a short pre-stretch anticipation and a transition jiggle kick; `settle` smoothly folds the petals down from lifted to resting over the remaining ~1.1 s.
- **8 keyed tricks** (`TRICKS` in `src/tricks.js`): twirl, peel, toss, balance, flip, shimmy, chop, rocket. `M1/Q/E/F/G/C/X/R`. Each has animation, sound, toast, base gain. New keyed trick interrupts previous. Peel toggles independently.
- **24 combos** (`COMBO_PATTERNS`), longest suffix wins, matched sequence is consumed so it can't be retriggered without rebuilding. **No combo has the same trick twice in a row.**
  - Examples: `E→M1` SKY SUNDAE, `G→M1` GYRO SPIN, `F→E` CIRCUS ACT, `G→F→G` DOUBLE FLIP, `X→M1→X` FRUIT NINJA, `R→M1` ORBIT LAUNCH, `G→R` LIFTOFF, `R→X` ROCKET CHOP, `Q→R` PEEL & FLY, `E→R→X` APOLLO, `C→R→G` STARSHIP, `E→C→E` JUGGLER, `C→E→C` FULL SHAKE, `M1→F→M1` TWIN SPIN, `Q→F→M1` BANANA SPLIT, `G→E→X` SKY CHEF, `C→G→M1` TORNADO, `X→M1→E→G` GRAND SLAM.
- **Anti-spam:** repeating the exact last trick in a row (even across animation) gives **SPAM PENALTY**: no style, **−12 STYLE** (`SPAM_PENALTY`), combo reset to 0, queue clear, comboTimer 0, toast `SPAM PENALTY · −12 STYLE · COMBO BROKEN`, error buzz + red panel shake. Any different trick clears the lock.
- **STYLE meter:** 0–100; trick gain = `TRICKS[kind].gain * (1 + min(combo-1, 12) * 0.07)` + combo bonus. Ranks D (<14), C (<30), B (<46), A (<62), S (<80), SS (<95), SSS (≥95).
- **Speed boost:** `MAX_BOOST = 0.85`; `boostMultiplier(state) = 1 + 0.85 * meter/100` → **×1.00 empty → ×1.85 full**. In `simulateTick`, `tickStyle` decays combo/meter, `input.boost = boostMultiplier`, and `applyStyleBoost()` immediately rescales horizontal velocity by `newBoost / oldBoost` when the multiplier changes, clamped under `MAX_VELOCITY - 20`.
- **Decay:** combos expire after `COMBO_WINDOW = 2.6 s`; meter holds during `DECAY_GRACE = 1.6 s` idle then drains at `DECAY_RATE = 7.0 %/s`. Falling, restarting, starting a run (`beginRun`) resets STYLE/combo (`resetStyle`).
- Audio: fully synthesised via Web Audio API (`src/audio.js`) — pad/wind/surf bed per theme, footsteps, jump/land, finish/record, all trick sounds, combo arpeggios, styleMax fanfare, spam buzz.

### Saves
- `localStorage`: `surfstrike.saves.v1` (PB, splits, ghost frames, top speed, rank, runs) and `surfstrike.settings.v1`.
- Practice mode: no records/ghosts; falling at checkpoints respawns; cove/others only start finish zones, fall resets to start.
- Personal-best ghost replays as hologram in Time Trial.

## Important files

```
index.html                markup: menu (15-card picker), HUD (style + speed + radar), pause, finish, surf school, settings
css/style.css             frosted-glass UI + 15-card 2-col grid + style meter + rocket/spam styles
src/
  physics.js              128 Hz movement core: surf clipping, auto-hop, air-strafe cap 60, flow pump (+boost), ring-wall collision
  maps.js                 CourseBuilder + 15 routes, stage/twistStage helpers, gap/wall presets, pars/medals
  world.js                THEMES (15 sky palettes), painted sky panorama, glass shader, hoops, ring walls, ghost factory
  weapon.js               floating procedural banana, 8 keyed trick animations, env cube (NO hand/glove)
  tricks.js               TRICKS, 24 COMBO_PATTERNS, SPAM_PENALTY, style state/scoring/decay/rank/boost (pure logic)
  audio.js                Web Audio synth engine
  main.js                 state machine, input/pointer lock, runs/ghost/saves, style boost application, HUD/radar/toasts/FX
vendor/three.module.min.js  Three.js r160 (JS/WebGL library)
assets/fonts/             Fredoka + Nunito (plus unused legacy Barlow/Chakra font files)
tools/bot.js              headless autopilot; steers ramp micro-air + gap aim; proves all 15 routes clearable
test/physics.test.js      11 movement/air-strafe/auto-hop/momentum/wall/map-order/bot tests
test/tricks.test.js       5 trick/combo/anti-spam/STYLE/decay/boost tests
docs/screenshots/         screenshots referenced by README (menus, day/night gameplay, banana tricks, style, spam)
README.md                 full feature/route/controls/verification docs
HANDOFF.md                this file
```

`window.__SURF__` exposes debug hooks (`app`, `selectMap`, `startMap`, `restartRun`, `pauseGame`, `resumeGame`, `quitToMenu`, `togglePractice`, `openModal`, `closeModals`, `renderMenuData`, `simulateTick`).

## Verification (all passing at handoff)

```bash
cd /home/g666/Projects/surf
deno check src/main.js src/world.js src/weapon.js src/audio.js src/maps.js src/physics.js src/tricks.js tools/bot.js
deno test -A test/          # 16 tests passed
deno run -A tools/bot.js    # clears all 15 routes
```

Expected bot results (approx): COVE 13.38 s / 1889 u/s; AQUA DOME 18.01 / 1948; SKY GARDEN 19.44 / 1944; CIRRUS 25.41 / 1945; ZENITH 26.27 / 1978; GLASSFALL 22.33 / 2165; SWITCHBACK 33.30 / 1997; ZIGZAG 26.69 / 1856; VORTEX 21.16 / 2665; RINGMASTER 28.95 / 1937; STAIRWAY 41.80 / 1213; CORKSCREW 44.47 / 1290; GAUNTLET 36.93 / 1871; TITAN 41.55 / 1940; ASCENDANT 41.41 / 2022; MIDNIGHT 19.76 / 2557; STARFALL 31.06 / 1886; ECLIPSE 28.05 / 2015.

Browser checks (Playwright via Deno; ephemeral scripts in `/tmp` do NOT survive reboot):
- Chromium executable: `/home/g666/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome`
- In Deno script: `import { chromium } from 'npm:playwright-core@1.58.2';`
- Launch args: `--no-sandbox --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist --disable-dev-shm-usage`
- Headless SwiftShader is slow; drive simulation with debug hooks + `await import('/tools/bot.js')` inside `page.evaluate` for full-run tests.
- Previously verified: menu 15 cards, all 10 advanced maps finishing and saving ghost/PB, tricks/combos/STYLE/boost ×1.85, spam penalty, rocket on `R`, `Enter` restart, ring prompt, auto-hop, pointer lock/settings/pause, practice mode. Zero console errors.

## Known quirks / possible next steps

- `surfstrike.*` localStorage keys retained from old name; harmless.
- Legacy unused bits: old jump-pad code in physics/audio, unused Barlow/Chakra font files, old `.title-solid/.title-outline` CSS after removing DEFY GRAVITY.
- Sky panoramas are painted once per world load (~200–400 ms in slow software renderer), no texture cache across maps.
- Step-up gaps have smaller distances than drop gaps (by design), so raw "total gap distance" is not monotonic across all 15 routes; difficulty is expressed via par, layouts, turns, elevation, gaps and rings.
- No git repo was initialized. Consider `git init && git add -A && git commit -m "handoff"` before large future changes.
- Ideas if continuing: more trick-specific visuals/particles, per-trick sound mixing, ghost leaderboard, mobile/touch support, settings for graphic quality, additional boss routes, code cleanup.

## Resume prompt for a new chat

> Read `HANDOFF.md` and `README.md` in `/home/g666/Projects/surf` first. It is a browser surf game (HTML/CSS/JS + vendored Three.js r160, no build step). Continue from the current state: 18 routes including 3 night-sky maps, glass/sky world, floating banana with 8 tricks, 24 combos, STYLE meter ×1.85 speed boost, anti-spam penalty, air-strafing. Run tests with `deno test -A test/` and bot with `deno run -A tools/bot.js`; serve with `python3 -m http.server 8137 --bind 127.0.0.1`.
