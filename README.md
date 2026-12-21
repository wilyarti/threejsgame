# DON'T LET THEM IN — *Don't Open the Door*

A 3D Roblox-style horror browser game built with **Three.js** and **Casey Muratori-style pure ES6 flat-state modules**. Survive Nights 1–5 (plus Endless Night 6+) starting at **3:14 AM** during a heavy storm as five distinct mimic entities try to trick you into opening the door.

## Quick Start

```bash
npm run dev
# or
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

```bash
npm run check   # Syntax-check all ES6 modules
npm test        # Headless pure-Node simulation test (3:14 AM clock, 5 mimics, breach & Nights 1–5)
```

## Controls

| Input | Action |
|---|---|
| `WASD` / `Arrow Up/Down` | Move |
| `Mouse` (Pointer Lock, or click-drag fallback) | Look around |
| `Arrow Left / Right` | Turn fallback |
| `Shift` | Sprint (stamina, louder footsteps) |
| Hold `E` / Left-Click | Lock door, close shutters, barricade boards, latch hatch, restore breaker |
| `Q` | Peek door/window to reveal mimic tells |
| `O` | Open door / window (triggers instant breach if a mimic is outside!) |
| `F` | Toggle flashlight |
| `V` | Toggle First-Person / Over-Shoulder view |
| `M` | Mute / unmute audio |
| `Enter` / `N` | Advance to next night after surviving 6:00 AM |
| `R` | Replay from Night 1 |

## The 5 Mimic Entities

1. **Pale Eyeless Creature** *(Night 1+)* — Blank pale blocky humanoid with no eyes and long pale arms.
2. **The Neighbor Mimic** *(Night 1+)* — Deceptively normal figure in a raincoat knocking politely with fake human pleas.
3. **Shadow Intruder** *(Night 2+)* — Tall void silhouette flickering between frames in the fog and dark hallways.
4. **The Mimic Clown** *(Night 3+)* — Chalk-white grinning mimic with red hair tufts, ruffled collar, and a floating red balloon.
5. **The Antlered Mimic** *(Night 4+)* — Tall gaunt antlered stalker scraping outside in the storm.

## Multi-Night Progression

Each night runs from **3:14 AM to 6:00 AM** during an escalating heavy storm (falling 3D rain streaks, periodic lightning flashes revealing mimics outside windows, rolling procedural thunder, muffled rain, doorbell rings, and drifting/skipping ticking clock).

- **Night 1**: 2 mimics active (Pale Eyeless Creature, Neighbor Mimic)
- **Night 2**: 3 mimics (+ Shadow Intruder)
- **Night 3**: 4 mimics (+ The Mimic Clown)
- **Night 4**: All 5 mimics (+ The Antlered Mimic)
- **Night 5**: All 5 mimics at peak storm & aggression
- **Night 6+**: Optional Endless mode after surviving all 5 story nights

## Architecture

- Pure ES6 flat structs & TypedArrays (`src/state.js`, `src/constants.js`), fixed `60 Hz` `stepSimulation(state, input, dt)` (`src/simulation.js`), single-source-of-truth floor plan & entry points (`src/houseLayout.js`).
- Unpredictable input-driven + randomized jump-scare engine (`src/scares.js`) including `SCARE_OPENED_DOOR` and `SCARE_LIGHTNING_REVEAL`.
- 100% procedural Web Audio API (`src/audio.js`) including muffled storm rain, rolling thunder, doorbell chime, door creak open, and layered stingers.
- Multiplayer-ready hook (`src/netAdapter.js`) operating on `state.players[]` and `state.entryPoints[]`.
