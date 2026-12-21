# Lockdown Night — 3D Roblox-Style Horror Game

A pure ES6 + Three.js browser horror game built with **Casey Muratori-style flat state structs**, strict separation of state and logic, a fixed-timestep simulation loop, procedural Roblox-style blocky 3D rigs/textures, 100% procedural Web Audio API sound design, and an unpredictable input-driven jump-scare system.

## Quick Start

Serve the repository root over HTTP (ES modules + importmap require a local server):

```bash
npm run dev
# or
python3 -m http.server 8080
```

Then open `http://localhost:8080` in your browser.

### Checks & Tests

```bash
npm run check   # Syntax-checks all ES6 modules
npm test        # Runs headless pure-Node simulation invariants (no DOM/Three needed)
```

## Controls

| Key / Input | Action |
|---|---|
| `WASD` / `Arrow Up/Down` | Move |
| `Mouse` (Pointer Lock, or click-drag fallback) | Look around |
| `Arrow Left / Right` | Turn fallback |
| `Shift` | Sprint (uses stamina, louder footsteps) |
| Hold `E` / Left-Click | Lock door, close window shutters, hammer barricade boards, latch hatch, restore breaker |
| `Q` | Peek door / window for lurking monsters |
| `F` | Toggle flashlight |
| `V` | Toggle First-Person / Roblox Over-Shoulder view |
| `M` | Mute / unmute audio |
| `R` | Instant replay after win or lose |

## Architecture Highlights

- **`src/constants.js`** — Flat numeric enums and tuning constants (zero classes).
- **`src/state.js`** — `createGameState()` returns plain flat structs + TypedArrays (`audioQueue`, `scareState.cooldowns`). Players live in `state.players[]` for clean multiplayer readiness.
- **`src/houseLayout.js`** — Single source of truth for rooms, wall AABBs, furniture, flickering lamps, yard waypoints, and all 8 interactive entry points:
  1. Front Door
  2. Back Door
  3. Living Room Window
  4. Kitchen Window
  5. Bedroom Window
  6. Porch Window
  7. Basement Hatch
  8. Power Breaker Box
- **`src/simulation.js`** — Pure `stepSimulation(state, input, dt)` with zero DOM/Three/Audio dependencies. Verified directly by `tests/sim.test.js`.
- **`src/scares.js`** — Input-driven + randomized jump-scare engine. Tracks player telemetry inside `state.scareTelemetry`:
  - Stillness duration
  - Mouse whip / look angular velocity
  - Hovering near windows/doors
  - Holding `E` to lock/barricade
  - Turning away after checking an entry point
  - Repeated door-checking
  Combined with weighted dice rolls, randomized cooldowns, and false-alarm knocks/clock stops so scares never follow a predictable timer.
- **`src/textures.js`** — Procedural canvas textures (Roblox studs, wood planks, wallpaper, siding, grass, bark, cracked glass, grinning clown face, classic player face).
- **`src/models.js`** — Procedural blocky rigs for the player, **Smiling Clown** (chalk-white face, jagged red grin, ruffled collar, puffy red hair, red balloon), **Antlered Wendigo** (tall gaunt rig, glowing pale eyes, branching antlers), house, porch, fence, and trees.
- **`src/renderer.js`** — Three.js scene synchronization with flashlight cone, flickering warm lamps vs. cold moonlight, storm lightning, red emergency power-out lighting, dawn sunrise transition, and breach close-up camera shake.
- **`src/audio.js`** — 100% procedural Web Audio API: drifting/skipping/stopping ticking clock, wind bed, breaker electrical hum, stereo-panned knocks/scrapes/creaks, lock/barricade SFX, footsteps, clown laugh, glass crack, and layered jump-scare stingers.
- **`src/netAdapter.js`** — Multiplayer-ready adapter interface (`local` default, plus documented `webrtc` and `socketio` hook stubs) plugging straight into `state.players[]` and `state.entryPoints[]`.

## Multiplayer Hook (`src/netAdapter.js`)

Solo play runs out of the box with zero server using `createNetAdapter({ mode: 'local' })`. To wire multiplayer (PeerJS/WebRTC DataChannels or Socket.IO):

1. Call `adapter.connect(state, endpointUrl)`.
2. Forward local inputs via `adapter.sendInput(state.localPlayerId, input)`.
3. Feed incoming snapshots to `adapter.applySnapshot(state, snapshot)` (preserves local player prediction while syncing remote players and shared entry-point locks/boards/breaker state).
