# Banana Surf Game

**Counter-Strike surf, distilled to glass, sky and speed.** Eighteen winding glass routes — day and night, each with its own sky and layout — climb, dive and snake through painted panoramas. Carve the sweeping ribbons, pump your speed with the right strafe, launch huge spaced jumps from one sliding surface to the next — sometimes straight through a floating glass ring — hold `Space` to auto-hop, and finish with a banana combo.

![Banana Surf Game main menu](docs/screenshots/menu-cove.png)

> **Continuing later?** Read **[HANDOFF.md](HANDOFF.md)** first — it captures the full current state, controls, architecture, test commands and a resume prompt for a new chat. Everything permanent lives in this project folder and on disk; the local Python server just needs restarting after boot.

## Play now

Plain HTML, CSS and ES modules. No build step, no install, no runtime dependency beyond the vendored Three.js.

```bash
# from the repository root
python3 -m http.server 8137
# open http://localhost:8137
```

Serve it over HTTP — opening `index.html` via `file://` blocks ES modules.

> **Input:** desktop keyboard + mouse. Click **DIVE IN** to capture the mouse; `Esc` releases it and pauses.

## What's in the game

- **Clean glass + painted sky art direction**
  - Scenery is just a **painted panoramic sky** and the glass structures that make up the route — no 3D clouds, terrain, ocean or prop clutter. Each route has its own hand-painted 360° equirectangular panorama: a deep multi-stop sky gradient, layered cumulus banks with sun-lit crowns and cool undersides, feathery high cirrus, a soft cloud-sea haze below the horizon, and a slow drift.
  - 18 themes, including three full night skies: COVE azure, AQUA DOME tropical mint, SKY GARDEN lavender-rose, CIRRUS icy cirrus, ZENITH golden hour, GLASSFALL glacier blue, SWITCHBACK sakura pink, ZIGZAG solar noon, VORTEX deep violet, RINGMASTER jade mint, STAIRWAY ember sunset, CORKSCREW aurora teal-violet, GAUNTLET storm indigo, TITAN pearlescent opal, ASCENDANT starry cosmic twilight, MIDNIGHT moonlit navy with 340 stars, STARFALL violet-pink nebula with 460 stars and a moon halo, and ECLIPSE a blood-orange totality with 280 stars. A cheap shader adds the crisp sun/moon disc, bloom and glow on top of the panorama.
  - Every sliding surface and pad is **real see-through glass**: alpha-blended ribbons let you watch clouds, ring walls and the next ribbon through the surface, with Fresnel-mirror sky reflections, a moving liquid-caustic sheen, bright specular glints and crisp white/cyan/orange edge lines — rendered **double-sided** so the underside/back of every ribbon is fully textured and visible too. No concrete or metal panels, no painted hazard stripes, no arrow textures.
  - Start and finish are clean glass hoops; gaps are guarded by clear glass walls with circular holes, luminous white rims and thin cathedral-glass frames. Ring holes are centred on the ballistic jump arc so they sit right where you fly.
  - The UI and HUD are minimal frosted-glass panels with rounded Fredoka/Nunito type, soft blue shadows and no clutter.
- **Eighteen long glass routes, each harder and stranger than the last**

  | # | Route | Difficulty | Stages | Jumps | Ring walls | Longest gap | Total gap | Elevation swing | Par | Bot time | Bot top speed |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | 01 | **COVE** | Beginner | 3 | 2 | 1 | 1,250 u | 1,800 u | 920 u | 19 s | 13.45 s | 1889 u/s |
  | 02 | **AQUA DOME** | Intermediate | 4 | 3 | 2 | 1,650 u | 3,750 u | 1,440 u | 25 s | 18.10 s | 1948 u/s |
  | 03 | **SKY GARDEN** | Expert | 4 | 3 | 2 | 1,720 u | 4,000 u | 1,470 u | 27 s | 19.54 s | 1944 u/s |
  | 04 | **CIRRUS** | Expert | 5 | 4 | 4 | 1,850 u | 5,050 u | 1,760 u | 32 s | 25.49 s | 1945 u/s |
  | 05 | **ZENITH** | Master | 5 | 4 | 3 | 1,900 u | 5,130 u | 1,960 u | 34 s | 26.34 s | 1978 u/s |
  | 06 | **GLASSFALL** | Master+ | 5 | 4 | 3 | 1,850 u | 7,050 u | 4,310 u | 36 s | 22.40 s | 2165 u/s |
  | 07 | **SWITCHBACK** | Insane | 6 | 5 | 4 | 2,000 u | 7,160 u | 1,954 u | 42 s | 33.41 s | 1997 u/s |
  | 08 | **ZIGZAG** | Insane+ | 7 | 6 | 5 | 1,950 u | 7,280 u | 1,600 u | 45 s | 26.77 s | 1856 u/s |
  | 09 | **VORTEX** | Legend | 6 | 5 | 5 | 2,000 u | 7,260 u | 6,334 u | 48 s | 21.21 s | 2665 u/s |
  | 10 | **RINGMASTER** | Legend+ | 6 | 5 | 5 | 2,200 u | 7,530 u | 2,114 u | 50 s | 29.07 s | 1937 u/s |
  | 11 | **STAIRWAY** | Mythic | 7 | 6 | 6 | 620 u | 3,620 u | 6,222 u | 53 s | 41.93 s | 1213 u/s |
  | 12 | **CORKSCREW** | Mythic+ | 6 | 5 | 5 | 1,040 u | 4,940 u | 4,770 u | 56 s | 44.61 s | 1290 u/s |
  | 13 | **GAUNTLET** | Godlike | 7 | 6 | 5 | 1,950 u | 7,520 u | 2,290 u | 59 s | 37.02 s | 1871 u/s |
  | 14 | **TITAN** | Godlike+ | 7 | 6 | 5 | 2,200 u | 8,220 u | 2,456 u | 62 s | 41.63 s | 1940 u/s |
  | 15 | **ASCENDANT** | Ascendant | 7 | 6 | 6 | 2,300 u | 8,500 u | 2,458 u | 66 s | 41.49 s | 2022 u/s |
  | 16 | **MIDNIGHT** | Nightfall | 6 | 5 | 5 | 1,700 u | 6,130 u | 5,954 u | 70 s | 19.76 s | 2557 u/s |
  | 17 | **STARFALL** | Nebula | 6 | 5 | 5 | 1,950 u | 6,900 u | 1,894 u | 76 s | 31.06 s | 1886 u/s |
  | 18 | **ECLIPSE** | Totality | 7 | 6 | 6 | 2,300 u | 8,720 u | 2,428 u | 82 s | 28.05 s | 2015 u/s |

  Every route has a completely different layout and par increases with every route, from 19 s on COVE to 82 s on ECLIPSE:
  - **01–05** introduce rolling S-bends, huge flat-lip gaps, ring walls and two 2,000-unit climbs/dives per route.
  - **06 GLASSFALL** is a cascading plunge: five ribbons drop over 4,300 units through four giant open gaps (up to 1,850 u).
  - **07 SWITCHBACK** is hairpin heaven: six stages joined by 168°–176° turns that whip you back and forth, with 2,000-unit gaps and two step-up rings.
  - **08 ZIGZAG** is a rapid-fire solar slalom: seven shorter ribbons flicking ±100° left and right through six gaps.
  - **09 VORTEX** is a clockwise descending spiral: every curve turns right, coiling more than 2.3 rotations down a 6,300-unit funnel with five huge jumps.
  - **10 RINGMASTER** is a pure ring slalom: all five gaps are guarded by smaller, left- or right-offset ring walls (up to 2,200 u) plus two step-up rings.
  - **11 STAIRWAY** climbs into the sun: seven rising stages and six step-up ring jumps, climbing over 6,000 units from the start pad.
  - **12 CORKSCREW** twists upward: each stage is a double-curve twist (two banked ribbons turning the same way) spiralling counter-clockwise nearly 5,000 units higher, with five ring-walled drop gaps.
  - **13 GAUNTLET** is the complete storm-lit test: seven narrow ribbons, 120°–152° turns, five ring walls, three giant drops and three step-ups across 7,520 u of gap.
  - **14 TITAN** is built for giant air: 155°–162° colossal arcs, 2,000–2,200 unit drop gaps and 8,220 u of total gap.
  - **15 ASCENDANT** is the finale of the day routes: seven narrow ribbons under a starfield, six gigantic flights led by a 2,300-unit void, six ring walls, 160°+ turns and a twisted two-part dive to the finish.
  - **16 MIDNIGHT** kicks off the night routes: six quarter-turn ribbons descend in an outward-spiraling square circuit under a moonlit navy sky, with three giant drop gaps, two step-up rings and a 5,950-unit drop.
  - **17 STARFALL** is a braided nebula run: every stage is a double-curve twist — two banked ribbons turning the same way — alternating right and left across the violet-pink sky, with five huge gaps up to 1,950 u.
  - **18 ECLIPSE** is the final night mega-route under a blood-orange totality: seven narrow ribbon stages, six gigantic walled flights up to 2,300 u, 150°–168° turns climbing and diving 1,400 u at a time, and a twisted two-part final dive.
- **Huge ramp-to-ramp jumps and ring walls**
  - **Tap `Space`** near the end of a ribbon's launch lip (on ground or while surfing) to hop across the gap to the next ribbon. Horizontal momentum carries through untouched. Long flight gaps are **1,250–1,900 units of open air** (over a second of hang time at surf speed); expert routes also add 550–780 unit step-up jumps that land slightly above the takeoff lip and are ringed by glass walls.
  - **Hold `Space` to auto-hop**: you jump automatically every time you touch a ground pad or a glass ramp. Hops never scrub speed.
  - **Momentum-safe landings**: clipping onto a glass ramp from the air restores your pre-landing speed along the new surface instead of bleeding it.
  - **Glass walls with circular holes** sit in most gaps. Solid glass blocks you; the glowing ring lets you fly straight through. A HUD prompt warns `JUMP THROUGH THE RING` (or `JUMP THE GAP`) and switches to `JUMP NOW!` at the edge.
- **Fast surf physics (128 Hz fixed tick)**
  - Classic Source-server foundation: ramps steeper than ~45.6° are never ground; gravity is projected along the ramp and inward velocity is clipped.
  - **Air-strafing builds speed:** in the air, hold `A` or `D` while steering the mouse the same way — the 60 u/s air-strafe cap turns a smooth mid-air carve into real speed gain (e.g. 800 → 900+ u/s over one second of clean air-strafing). Plain forward air travel keeps momentum without adding speed.
  - **Flow pump**: holding the strafe key that points into the high edge pumps speed along your current line — up to a 2,300 u/s flow ceiling. Hold the right key and steer smoothly, and speed builds fast. Let go or pick the wrong key and gravity peels you off the low side.
  - Sweeping 105°–155° curves, big climbing and diving ribbons, flat launch lips, glass-wall rings and momentum-preserving landings all add to the speed. 1,400–1,900 u/s is routine on a clean line; the speedometer scales to 2,250+.
  - A short ramp-glue snap keeps you attached across curved glass facet seams instead of micro-hopping.
  - Jump impulse 301.99 u/s, ground friction, accelerate/air-accelerate, walk/crouch, 128 Hz sub-stepped hull collision.
- **The Banana™ — eight tricks, combos & the STYLE speed meter**
  - Custom swept geometry: a deep two-control-point curve with five subtle lengthwise lobes, tapered neck and tip, 72 rings × 30 radial segments.
  - Hand-painted procedurally at 1024×512 per pixel: golden-yellow gradient, baked ridge highlights and warm valleys, waxy streaks, sugar freckles, a natural bruise, dark radial fibre ends at the blossom and green shoulders at the stem.
  - Clearcoat physical material reflecting a custom sky-and-sun cube environment map, plus a curved two-segment olive stem with a cut face, dark pointed blossom calyx petals, five glassy dew droplets and a glossy domed blue wave sticker.
  - **It floats by itself:** there is no hand, arm or glove in the view — the banana levitates in the right of the view with a slow bob, gentle drift and subtle tumble, and every trick moves it through open air.
  - **Eight keyed tricks:** `M1` **Twirl** (360° spin) · `Q` **Peel / re-peel** (a slow 1.45 s peel: the banana stretches briefly, the top half opens to white cream flesh while the bottom half keeps its yellow peel skin, and six springy peel petals unfold then fold down over it with jiggle physics) · `E` **Toss & catch** (high double-flip throw) · `F` **Balance** (wobbling, spinning upright in mid-air) · `G` **Backflip** (full somersault arc) · `C` **Shimmy** (rapid side-to-side dance) · `X` **Chop** (fast diagonal slash) · `R` **Rocket** (stretch tall, shake and barrel-roll upward on a launch arc). Each has its own synthesised sound and HUD toast; a new keyed trick interrupts the previous one so chains flow smoothly, and peeling toggles independently.
  - **Anti-spam rule:** repeating the exact trick you just did gives **no style** and triggers a **SPAM PENALTY**: **−12 STYLE**, **combo broken**, meter bars cleared, and the panel flashes red. Alternate tricks to score; after a penalty any different trick scores normally again. No combo requires spamming one key.
  - **24 named combos:** chain different tricks within 2.6 seconds. Matched sequences are consumed so one key can't re-trigger the same bonus. Examples: `E→M1` **SKY SUNDAE**, `G→M1` **GYRO SPIN**, `F→E` **CIRCUS ACT**, `G→F→G` **DOUBLE FLIP**, `X→M1→X` **FRUIT NINJA**, `R→M1` **ORBIT LAUNCH**, `G→R` **LIFTOFF**, `R→X` **ROCKET CHOP**, `E→C→E` **JUGGLER**, `C→E→C` **FULL SHAKE**, `M1→F→M1` **TWIN SPIN**, `E→R→X` **APOLLO**, `C→R→G` **STARSHIP**, `Q→R` **PEEL & FLY**, `Q→F→M1` **BANANA SPLIT**, `G→E→X` **SKY CHEF**, `C→G→M1` **TORNADO**, `X→M1→E→G` **GRAND SLAM** — plus PEEL & FLING, CIRCUS FLIP, KNIFE EDGE, FLIP & FLING, SLICED SHAKE and SHAKE & SPIN.
  - **STYLE meter + stronger speed boost:** every trick fills the segmented STYLE bar (base style × a rising chain multiplier + combo bonuses) and climbs ranks **D → C → B → A → S → SS → SSS**. The fuller the bar, the higher the speed multiplier: **×1.00 empty → ×1.85 full**. The boost instantly rescales your current horizontal speed by `newBoost / oldBoost` and raises the surf flow ceiling from 2,300 to 4,255 u/s (and the ground stride cap), so tricks literally make you faster. Idle for 1.6 s and the bar drains at 7%/s; combos expire after 2.6 s; falling or restarting clears it.
- **Race loop**
  - Timer starts when you leave the start pad; finish through the final hoop. The finish trigger covers the whole hoop volume (560 u radius, ±620 u vertical) so even a boosted or airborne pass through the line always counts.
  - Rank stamps (`S+` → `D`), PB delta, top speed, and a local **personal-best ghost** replayed as a hologram on your next Time Trial run.
  - **Practice mode** (`P`): no records or ghosts; falling resets to the start pad.
  - Records, ghosts and settings are stored in `localStorage`. Nothing leaves the browser.
- **Fully synthesised audio** — airy sky pad, wind, surf hiss, footsteps, jumps, landings, finish fanfare, record sting and banana-trick sounds. No sample files.

![Carving a glass ribbon on SKY GARDEN](docs/screenshots/gameplay-skygarden.png)

![Jumping from one ribbon to the next](docs/screenshots/gap-jump.png)

![Flying through a glass ring wall](docs/screenshots/wall-ring.png)

## Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` | Move / strafe. On a ramp hold the key pointing into the high wall: **A** for the cyan left-high edge, **D** for the orange right-high edge. |
| Mouse | Steer the carve. Aim along the glass to climb; aim toward the low side to drop and gain speed. |
| `Space` | Jump off the end of a ribbon. **Hold to auto-hop** on every ground or ramp contact — momentum is preserved. |
| `Ctrl` / `Shift` | Crouch / walk |
| `M1` | Banana trick: Twirl |
| `Q` | Banana trick: Peel / re-peel |
| `E` | Banana trick: Toss & catch |
| `F` | Banana trick: Balance |
| `G` | Banana trick: Backflip |
| `C` | Banana trick: Shimmy |
| `X` | Banana trick: Chop |
| `R` | Banana trick: Rocket |
| — | Chain different tricks into combos to fill **STYLE** — fuller bar = bigger speed boost (up to ×1.85); repeating a trick gives a −12 SPAM PENALTY |
| `Enter` | Restart the run (resumes from pause; restarts after finish) |
| `P` | Toggle Practice / Time Trial |
| `Esc` | Pause (releases pointer lock) |
| `M` | Mute / unmute |
| `Enter` | Dive in from the menu / resume from pause |
| `←` `→` | Switch route while in the menu |
| `?` | Open Surf School |

### How to surf & jump

1. Hold `W` off the start pad onto the first glass ribbon. Holding `W` + `Space` together starts hopping and picking up speed immediately.
2. On a ramp hold `A` (cyan left-high edge) or `D` (orange right-high edge). Keep the camera aimed along the ribbon so you follow its curve. This pumps speed up to the flow ceiling.
3. Use the mouse to steer between the low side (drop → more speed) and high side (climb → control).
4. When a ribbon ends at open air, tap `Space` (or hold it for auto-hop) to jump across to the next ribbon. If a glass wall with a glowing ring stands in the gap, aim through the ring. Landing on the next ribbon keeps your pre-landing speed.
5. In mid-air, hold `A` or `D` and turn the mouse the same way to air-strafe and build speed for long gaps. While riding or flying, chain *different* banana tricks into combos to fill **STYLE** — a fuller bar means a bigger speed multiplier (up to ×1.85), while repeating the same trick costs −12 STYLE and breaks the combo. The bar drains if you stop tricking. Press `Q` whenever the banana gets peckish.

![Banana toss trick](docs/screenshots/banana-toss.png)

More looks: [AQUA DOME menu](docs/screenshots/menu-aquadome.png) · [SKY GARDEN menu](docs/screenshots/menu-skygarden.png) · [CIRRUS menu](docs/screenshots/menu-cirrus.png) · [ZENITH menu](docs/screenshots/menu-zenith.png) · [ZENITH in motion](docs/screenshots/gameplay-zenith.png) · [COVE start](docs/screenshots/gameplay-cove.png) · [Surf School](docs/screenshots/field-manual.png)

New routes: [GLASSFALL menu](docs/screenshots/menu-glassfall.png) · [SWITCHBACK menu](docs/screenshots/menu-switchback.png) · [VORTEX menu](docs/screenshots/menu-vortex.png) · [CORKSCREW menu](docs/screenshots/menu-corkscrew.png) · [ASCENDANT menu](docs/screenshots/menu-ascendant.png)

Night routes: [MIDNIGHT menu](docs/screenshots/menu-midnight.png) · [STARFALL menu](docs/screenshots/menu-starfall.png) · [ECLIPSE menu](docs/screenshots/menu-eclipse.png)

![VORTEX — a descending glass spiral](docs/screenshots/gameplay-vortex.png)

![CORKSCREW — a twisting climb through the aurora](docs/screenshots/gameplay-corkscrew.png)

![ASCENDANT — the final starry route](docs/screenshots/gameplay-ascendant.png)

![MIDNIGHT — a moonlit quarter-turn circuit](docs/screenshots/gameplay-midnight.png)

![STARFALL — braided twists beneath a nebula](docs/screenshots/gameplay-starfall.png)

![ECLIPSE — the final night mega-route under totality](docs/screenshots/gameplay-eclipse.png)

More banana tricks: [peeled](docs/screenshots/banana-peel.png) · [balancing](docs/screenshots/banana-balance.png) · [backflip](docs/screenshots/banana-flip.png) · [chop](docs/screenshots/banana-chop.png) · [rocket](docs/screenshots/banana-rocket.png) · [STYLE meter at full boost](docs/screenshots/banana-style.png) · [SPAM PENALTY](docs/screenshots/banana-spam.png)

![Finish screen](docs/screenshots/finish.png)

## Project layout

```
index.html                clean markup: menu, HUD, pause, finish, surf school, settings, boot
css/style.css             minimal frosted-glass interface, responsive layout
src/
  physics.js              pure 128 Hz movement: surf clipping, air/ground accel, auto-hop,
                          ramp jumps, momentum-safe ramp landings, flow pump, ring-wall collision
  maps.js                 turtle course builder + 18 distinct routes (S-bends, plunge, hairpins,
                          zigzag flicks, spiral funnel, ring slalom, step-up ascent, twisting corkscrew, giant arcs, quarter-turn night circuit, braided nebula twists, eclipse mega-route) with launch lips, huge gaps and arc-aligned ring walls
  world.js                Three.js: 18 painted equirectangular sky panoramas (incl. 3 night
                          skies) + analytic sun/moon shader, see-through glass ribbon shader, glass hoops, ring walls
  tricks.js               pure trick definitions, 24 combo patterns, STYLE meter + boost rules
  weapon.js               overlay-scene floating banana + eight keyed trick animations
  audio.js                Web Audio synth engine (sky pad, surf hiss, SFX, banana tricks, combo queues)
  main.js                 state machine, input, pointer lock, run/ghost/save logic, HUD/radar,
                          jump prompts, speed FX and the fixed-timestep loop
vendor/                   three.module.min.js (Three.js r160) + MIT licence
assets/fonts/             locally served Fredoka + Nunito (plus legacy Barlow/Chakra) woff2 + OFL
tools/bot.js              headless autopilot proving every route is clearable at speed
test/physics.test.js      10 movement, auto-hop, momentum, ring-wall, elevation/gap and bot tests
test/tricks.test.js       5 trick, combo, anti-spam, STYLE meter, decay and speed-boost tests
docs/screenshots/         images used in this README
```

### Design notes

- **Physics is renderer-independent.** `src/physics.js` imports nothing from the browser stack, so the game and the headless bot share one 128 Hz tick function.
- **Hull + planes + ring walls.** The player is a 32×32×72 AABB hull (54 ducked). Flat pads and banked ribbons are finite planar quads with exact AABB support offsets. Boxes handle any solid props. Ring walls are oriented planes with finite width/height and a circular passage: three vertical hull samples must fit inside the hole to pass, otherwise the hull is pushed out and clipped along the wall normal. Movement is sub-stepped to about 6 units per pass.
- **Curved ribbons as stations.** Each ramp is a ribbon built from stations every ~280 units / 4.5° of turn; mesh, collision surfaces, edge lines, gates, radar path and bot look-ahead all derive from the same stations.
- **Momentum model.** Jumping from ground/ramp keeps horizontal velocity. On landing on a ramp, post-clip speed is rescaled to the pre-move speed, so the vertical drop converts into along-ramp speed. Flow pump adds acceleration along current horizontal motion while the correct high-side strafe is held, tapering toward the flow ceiling.
- **Procedural clean world.** No image or model files are loaded. Each theme's sky is a 1536×768 canvas panorama painted once at load time (gradient, sun wash, stars, soft cumulus and cirrus layers) and sampled by a small shader that adds the sun disc and bloom; there are no 3D cloud meshes. Glass ribbons are shaders, ribbons/hoops/ring walls are generated geometry, and sign labels are tiny canvas textures.
- **Trick animations** are procedural transforms on the banana rig, driven by a small state machine in `weapon.js`; scoring, combo matching and decay live in the pure `src/tricks.js` module.
- **STYLE → speed.** Each simulation tick feeds `boostMultiplier(style)` into `tickPlayer`'s `input.boost` (scaling ground stride target and the surf flow ceiling, now up to 2,300 × 1.85 = 4,255 u/s). Whenever the meter changes, the player's current horizontal velocity is rescaled by `newBoost / oldBoost` and clamped under `MAX_VELOCITY` (5,000), so the bar acts as a real multiplier on both existing momentum and the speed you can build.
- **Air-strafing.** In the airborne branch, `airAccelerate` adds up to the 60 u/s air-strafe cap along the held strafe direction; rotating the view so the strafe stays near-perpendicular to velocity turns that sideways acceleration into forward speed. The headless tests verify +8% speed over one second of clean air-strafing.

## Verification

```bash
deno run -A tools/bot.js          # clears all eighteen routes, prints times / top speeds
deno test -A test/                # 16 tests: movement, air-strafe, tricks, combos, STYLE, walls, maps, bot
```

The test suite covers: spawn stability on all eighteen routes, 250 u/s walking speed and friction, jump impulse/height, gravity-to-slide on a steep glass ribbon, holding `Space` for repeated auto-hops with momentum retained, jumping off a surf surface with horizontal momentum preserved, a ring wall blocking a grounded runner while letting a flyer pass through the hole, route requirements (long ramp distance, multiple jumps and ring walls), elevation/gap/course design (every route winds through real 85°+ turns — zigzagging both ways or coiling in a spiral — climbs and dives across 900+ units of glass, par increases strictly from route to route, advanced routes have 4+ jumps, ring holes align with the jump arc), air-strafing speed gain (and no gain from plain forward air travel), banana tricks and combos (all eight tricks defined, including R Rocket, no combo repeats a trick consecutively, longest suffix combo wins, combos consume their sequence), anti-spam penalty (repeating a trick costs exactly 12 STYLE, breaks the combo and drops the boost), meter caps at 100 = ×1.85, combos expire and the meter drains after the grace period, physics boost scaling (higher ground stride cap and flow ceiling), and full autopilot clears above 1,000 u/s. Browser automation also verifies real keyboard input, pointer lock, pause/resume, settings, tricks, PB/ghost saves and practice mode. `window.__SURF__` exposes the app for debugging.

## Browser support & scope

- Current desktop Chrome, Edge, Firefox and Safari with WebGL 2, Pointer Lock and Web Audio.
- Single-player Time Trial / Practice. No multiplayer, no server, no `.bsp` importer, no touch layout.
- Headless/software WebGL renders correctly but far below real-time; play on a machine with hardware acceleration.

## Assets & licences

- **Three.js r160** — MIT, vendored at `vendor/three.module.min.js` with licence at `vendor/THREE-LICENSE`.
- **Fredoka, Nunito, Barlow, Barlow Condensed, Chakra Petch** — SIL Open Font License 1.1, bundled under `assets/fonts/` with their licence texts.
- All code, course layouts, shaders, textures, models, effects and audio are original to this project. No Valve maps, models, sounds or other Counter-Strike assets are included.
