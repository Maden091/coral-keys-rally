[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/Maden091/coral-keys-rally/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/Maden091/coral-keys-rally/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

# Coral Keys Rally

A sunlit tropical island aerobatic air-rally flight game built from scratch with pure WebGL2, procedural 3D meshes, real-time flight physics, dual chase/cockpit cameras, and deep simulation systems.

## Exact System Counts

- **1,728 deterministic sorties**: `4` courses (`Coral Loop`, `Lighthouse Sprint`, `Atoll Ridge`, `Harbor Circuit`) &times; `12` mission kinds &times; `6` wind profiles (`1kt`–`20kt`) &times; `6` airframe setups = **1,728 sorties** (`#0001`–`#1728`).
- **12 mission kinds** (`game/missions/12-mission-kinds.js`): `Gate Rally`, `Thermal Hunt`, `Mail Drop`, `Doctor Ferry`, `Survey Rings`, `Photo Pass`, `Rescue Pickup`, `Cargo Balance`, `Storm Run`, `Night Lamps`, `Formation Follow`, and `Landing Precision` — each with dedicated live objectives, handling/sky rules, and scoring.
- **42 faults & borrowed field-repair parts** (`game/faults/42-faults.js`, `FLT-01`–`FLT-42`): wing rigging washout, filed propeller nicks, borrowed climb props, fuel gasket leaks, heading gyro precession drift, pitot salt bias, sticky ailerons, loose throttle friction, and structural fairings that change real flight handling and cockpit instruments.
- **5 per-hit airframe damage zones** (`game/damage/every-hit.js`): `wing`, `tail`, `engine`, `gear`, and `fuel` — every gate rim graze, surface skim, or hard touchdown logs an incident and immediately alters roll/pitch/yaw authority, trim, drag, thrust sputter, and active fuel leak rates.
- **20 Hz input & pose flight replay** (`game/replay/replay.js`): records pilot control inputs (`pitch`, `roll`, `yaw`, `throttle`, `flaps`) and aircraft keyframes during every sortie for instant Chase or Cockpit playback (`V` or Debrief `Watch replay`).
- **6-axis Runway 09 landing grader**: scores sink rate (`FPM`), centerline offset (`m`), touchdown zone placement (`m`), wings-level bank (`deg`), approach airspeed (`KT`), and flap configuration into tiers `S` / `A` / `B` / `C`.

## Module Map

| File | Role |
| --- | --- |
| `game/index.html` | Avionics HUD overlay, 1,728-sortie & 12-mission title menu, detailed landing debrief |
| `game/style.css` | Translucent navy aviation glass theme, tabular telemetry, 4px layout grid |
| `game/main.js` | Game loop, sortie orchestration, keyboard/mouse input, camera rigs, scoring |
| `game/math.js` | Seeded PRNG, 3D vector/matrix math, fbm terrain noise, procedural `MeshBuilder` |
| `game/renderer.js` | WebGL2 sky dome (`midday`/`storm`/`twilight`), ocean shoals/foam, lit meshes, particles |
| `game/world.js` | Coral Keys archipelago, Runway 09, lighthouse, coastal village, palms, boats, gulls, 9 gates, 4 thermals |
| `game/aircraft.js` | Glossy red-orange aerobatic monoplane mesh and physics consuming airframe, damage, fault, and gust deltas |
| `game/cockpit.js` | First-person canopy struts, nose/prop, 6 backlit analog gauges, annunciators, and live moving control yoke |
| `game/hud.js` | Heading tape, circular attitude indicator, course SVG chart, live HUD, and landing debrief renderer |
| `game/audio.js` | Procedural WebAudio propeller drone, wind rush, ascending gate chimes, touchdown chirp |
| `game/missions/12-mission-kinds.js` | 12 mission kinds, `4x12x6x6 = 1,728` sortie encoder/decoder, runtime objective tracker, landing grader |
| `game/damage/every-hit.js` | Per-hit structural damage across `wing`, `tail`, `engine`, `gear`, `fuel` with live handling deltas |
| `game/faults/42-faults.js` | 42 mechanical faults and borrowed parts (`FLT-01`–`FLT-42`) modifying aerodynamics, fuel, and gauges |
| `game/replay/replay.js` | 20 Hz input/keyframe flight recorder and binary-searched interpolated replay playback |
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
