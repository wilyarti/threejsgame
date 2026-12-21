# DON'T LET THEM IN — *Don't Open the Door*

A 3D Roblox-style horror browser game built with **Three.js** (`0.170.0`) using a flat, Casey Muratori-style pure ES6 architecture (`src/state.js`, `src/simulation.js`, `src/renderer.js`, `src/minimap.js`, `src/audio.js`).

## Gameplay Sequence
1. **Delivery (`PHASE_DELIVERY`)** — The night holds until you check your **Phone (`P`)** for Mum's 4-digit keypad code, unlock the **Front Door keypad (`E`)**, and accept the late-night delivery. No barricading or furniture moving is allowed yet.
2. **Wash the Dishes (`PHASE_DISHES`)** — Head to the Kitchen sink (`Hold E`). Finishing before the alert hits grants a **+10 Composure bonus** (max stamina & sanity). At a randomized moment, Mum's urgent SMS buzzes and launches the lockdown.
3. **60-Second Lockdown (`PHASE_PREP`)** — Scavenge batteries, Hammer & Nails, boarding planks, the Home-Defense Gun & shells, and **4 distinct room keys** (`living`, `kitchen`, `bedroom`, `utility` / Switchboard Room).
4. **3:14 AM → 6:00 AM Storm (`PHASE_PLAYING`)** — Survive 5 escalating nights against 5 distinct mimic archetypes (including the animated 4-armed `assets/shadow_intruder.stl`).
5. **Interior Room Isolation & Furniture-Disguise Mimics** — Every room has 2 hinged interior doors (`E` open/close). Collecting that room's **single unique key** lets you **deadlock BOTH doors** of that room (`K`). If a mimic disguises itself as a piece of furniture and you grab it (`G`), it erupts (`SCARE_FURNITURE_MIMIC`) and chases you — lure it into a room, close & deadlock all doors of that room to trap it (`MSTATE_TRAPPED`). Trapping a mimic inside the **Switchboard Room** keeps it contained, **but blocks breaker access** until you release and re-trap it elsewhere!

## Controls
- **WASD** — Move
- **Mouse** (Pointer Lock / drag fallback) or **← / →** — Look
- **Shift** — Sprint
- **P** — Toggle Phone SMS UI (read front door code & Mum's messages)
- **E / Click** — Interact, pick up supplies/keys, open/close interior doors, open Front Door keypad
- **K** — Deadlock / unlock deadlock on a closed interior room door (requires matching room key)
- **G** — Grab / drop moveable furniture (requires at least 1 lockdown supply collected)
- **Z / C** — Rotate grabbed furniture 90°
- **T** — Stack / unstack grabbed furniture
- **X / Right-Click** — Fire Home-Defense Gun
- **Q** — Peek for mimic tells
- **O** — Open exterior door (risky!)
- **F** — Toggle flashlight
- **Space** — Jump (reach the overhead hallway ceiling attic hatch bolts)
- **1 / 2 / 3** — Engage attic hatch bolts in order while airborne
- **Shift + Space** — Skip opening phase / prep countdown
- **Tab** — Toggle floor plan minimap
- **V** — Toggle First-Person / Over-Shoulder view
- **M** — Toggle sound

## Checks & Tests
```bash
npm run check
npm test
```
