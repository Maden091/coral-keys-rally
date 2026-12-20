[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/Maden091/coral-keys-rally/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/Maden091/coral-keys-rally/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

# Coral Keys Rally (Golden-Hour Edition)

A golden-hour tropical island aerobatic air-rally flight game built from scratch with pure WebGL2, procedural 3D meshes, real-time flight dynamics, dual chase/cockpit cameras, holographic ghost rivals, and deep aviation simulation systems.

## Golden-Hour Visuals & Flight Experience

- **Sunset Sky, Low Sun & Volumetric God Rays**: Custom WebGL2 sky dome transitioning from violet-indigo zenith through dusty rose and coral-orange to molten amber-gold around the low setting sun, with diagonal solar god rays and sculpted coral-gold sunset clouds.
- **Blazing Gold Sea Reflection & Living Harbor**: Deep turquoise-teal coastal water with shimmering golden sun-path reflections across animated waves, shoreline surf foam, sailing yachts & speedboats carving white V-wakes, floating orange-white gate anchor buoys, soaring coastal seagulls, red-and-white headland lighthouse, terracotta village, dense palm groves, and paved Runway 09.
- **Close-Up Banking Aerobatic Plane & Ghost Rivals**: Glossy crimson-vermilion monoplane with white racing stripes, seated helmeted pilot visible inside the translucent glass canopy, sweeping curved white wingtip contrail ribbons, and two translucent holographic cyan ghost rival planes racing the golden gate chain ahead with twin slipstream trails.
- **Interactive Cockpit (`C`)**: Articulated control yoke moving with bank and pitch, six backlit analog flight gauges (`AIRSPEED`, `Attitude`, `ALTITUDE`, `VERT SPD`, `Heading`, `THR / FUEL`), dedicated **STALL** and **GEAR** warning lamps (`STALL`, `GEAR`, `THERM`, `FLAPS`/`DMG`, `GATE`/`RWY 09`), live **COM 122.8 MHz VHF radio chatter** mission feed, rim-lit canopy struts, and sunset-lit cowling nose & spinning prop ahead.

## Exact System Counts

- **1,728 deterministic sorties**: `4` courses (`Coral Loop`, `Lighthouse Sprint`, `Atoll Ridge`, `Harbor Circuit`) &times; `12` mission kinds &times; `6` wind profiles (`1kt`–`20kt`) &times; `6` airframe setups = **1,728 sorties** (`#0001`–`#1728`).
- **12 mission kinds** (`game/missions/12-mission-kinds.js`): `Gate Rally`, `Thermal Hunt`, `Mail Drop`, `Doctor Ferry`, `Survey Rings`, `Photo Pass`, `Rescue Pickup`, `Cargo Balance`, `Storm Run`, `Night Lamps`, `Formation Follow`, and `Landing Precision` — each with live goals, radio chatter, handling/sky rules, and scoring.
- **42 faults & borrowed parts** (`game/faults/42-faults.js`, `FLT-01`–`FLT-42`): wing rigging washout, filed prop nicks, borrowed climb props, fuel leaks, gyro precession drift, pitot salt bias, sticky ailerons, loose throttle friction, and bent wheel fairings altering live aerodynamics and instruments.
- **5 per-hit airframe damage zones** (`game/damage/every-hit.js`): `wing`, `tail`, `engine`, `gear`, and `fuel` — gate rim grazes, surface skims, and hard touchdowns log incidents and immediately degrade handling, thrust, trim, and fuel integrity.
- **20 Hz input & pose flight replay** (`game/replay/replay.js`): records pilot control inputs and aircraft keyframes during every sortie for instant Chase or Cockpit playback (`V` or Debrief `Watch replay`).
- **6-axis Runway 09 landing grader**: scores sink rate (`FPM`), centerline offset (`m`), touchdown zone (`m`), wings-level bank (`deg`), approach speed (`KT`), and flaps into tiers `S` / `A` / `B` / `C`.

## Module Map

| File | Role |
| --- | --- |
| `game/index.html` | Avionics HUD overlay, 1,728-sortie & 12-mission title screen, 6-axis landing debrief |
| `game/style.css` | Translucent marine-navy glass theme, tabular telemetry, 4px spacing grid |
| `game/main.js` | Game loop, sortie orchestration, close-up chase/cockpit cameras, ghost fleet, VHF radio chatter |
| `game/math.js` | Seeded PRNG, 3D vector/matrix math, fbm noise, procedural `MeshBuilder` |
| `game/renderer.js` | WebGL2 golden-hour sky & god rays, gold-reflection ocean, ghost shader, ribbon contrails, particles |
| `game/world.js` | Coral Keys archipelago, Runway 09, lighthouse, village, palms, sunset clouds, buoys, boats, seagulls, 9 gates, 4 thermals |
| `game/aircraft.js` | Crimson aerobatic monoplane with seated helmeted pilot, contrail ribbons, `GhostRivalFleet`, flight physics |
| `game/cockpit.js` | Canopy struts, nose/prop, 6 backlit analog gauges, `STALL`/`GEAR` warning lamps, `COM 122.8` radio chatter, moving yoke |
| `game/hud.js` | Heading tape, circular attitude indicator, course SVG chart, HUD telemetry, landing debrief |
| `game/audio.js` | Procedural WebAudio propeller drone, wind rush, ascending gate chimes, touchdown chirp |
| `game/missions/12-mission-kinds.js` | 12 mission kinds, `4x12x6x6 = 1,728` sortie generator, objective tracker, 6-axis landing grader |
| `game/damage/every-hit.js` | Per-hit damage across `wing`, `tail`, `engine`, `gear`, `fuel` with live handling effects |
| `game/faults/42-faults.js` | 42 mechanical faults & borrowed parts (`FLT-01`–`FLT-42`) changing handling & instruments |
| `game/replay/replay.js` | 20 Hz input/pose flight recorder and smooth interpolated replay playback |
| `main.ts` | Node 22+ dossier builder calling unchanged `vendor/makefun-game.ts` |

## Controls

| Action | Input |
| --- | --- |
| Pitch / Roll | `W` `A` `S` `D` or Arrow Keys or Mouse Drag |
| Rudder | `Q` / `E` |
| Throttle | `Shift` / `Ctrl` or `+` / `-` or Mouse Wheel |
| Camera (Chase / Cockpit) | `C` |
| Flaps (`UP` / `T/O` / `LDG`) | `F` |
| Replay Playback | `V` (or Debrief `Watch replay`) |
| Restart / Mute / Menu | `R` / `M` / `Esc` |

## Running

- **Play in browser**: Serve `game/` with any local static server and open `game/index.html`.
- **Build dossier (Node 22+)**:
  ```bash
  MAKEFUN_OUTPUT_DIR=/tmp/coral-keys-out node main.ts
  ```
