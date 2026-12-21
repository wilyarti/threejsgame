# DON'T LET THEM IN (*Don't Open the Door*)

A 3D Roblox-style horror browser game built with **Three.js `0.170.0`** using **Casey Muratori-style pure ES6 modules**: flat state structs, TypedArray audio queues, strict separation of simulation and rendering, and a fixed `60 Hz` loop.

## Flow
1. **Mum's Chores (`PHASE_CHORES`)** — Quietly complete 3 household chores (Wash the Dishes, Put Away the Clothes, Accept Late-Night Delivery) before an urgent, randomized text message from Mum hits.
2. **60-Second Lockdown Scavenge (`PHASE_PREP`)** — Race the accelerating clock to grab limited supplies across the house (**Batteries**, **Hammer & Nails**, **Boarding Planks**, and the **Home-Defense Gun & Shells**), lock doors/shutters, and drag furniture to barricade weak entry points.
3. **3:14 AM Storm Night (`PHASE_PLAYING`)** — Five mimic entities stalk the house perimeter outside in heavy rain and lightning. Peek (`Q`) to spot tells, never open the door (`O`) to a mimic, use the gun (`X` / Right-Click) sparingly to stagger threats, and survive until **6:00 AM** across Nights 1–5 (plus Endless).

## Controls
- `WASD` / Arrow Keys: Move • `Shift`: Sprint
- `Mouse`: Look (Pointer Lock with drag fallback)
- `E` / Left-Click: Interact, pick up supplies, complete chores, lock/board entries
- `G`: Grab / slide moveable furniture to barricade doors and windows
- `X` / Right-Click: Fire Home-Defense Gun (staggers mimics, emits loud noise ping)
- `Q`: Peek through doors/windows for mimic tells
- `O`: Open door/window (risky — instant breach if a mimic is outside)
- `F`: Flashlight • `Tab`: Toggle Floor Plan Minimap • `Space`: Skip Chores / Prep
- `V`: Toggle First-Person / Over-Shoulder • `M`: Mute • `R`: Restart

## Development & Tests
```bash
npm run check
npm test
npm run dev
```
