# DON'T LET THEM IN (*Don't Open the Door*)

A 3D Roblox-style horror browser game built with **Three.js `0.170.0`** using **Casey Muratori-style pure ES6 modules**: flat state structs, TypedArray audio queues, strict separation of simulation and rendering, and a fixed `60 Hz` loop.

## Flow
1. **Mum's Chores (`PHASE_CHORES`)** — Quietly complete 3 household chores (Wash the Dishes, Put Away the Clothes, Accept Late-Night Delivery) and **memorize the 4-digit Front Door keypad code** shown in Mum's note & delivery label before an urgent text hits.
2. **60-Second Lockdown Scavenge (`PHASE_PREP`)** — Race the accelerating clock to grab limited supplies (**Batteries**, **Hammer & Nails**, **Boarding Planks**, and **Home-Defense Gun & Shells**), enter the front door keypad code, jump-lock the **Ceiling Attic Hatch** bolt sequence, and drag/rotate/stack furniture against weak doors and windows.
3. **3:14 AM Storm Night (`PHASE_PLAYING`)** — Five mimic entities stalk the house perimeter outside in heavy rain and lightning. Peek (`Q`) to spot tells, never open the door (`O`) to a mimic, watch weak furniture get shoved back on slam, use the gun (`X` / Right-Click) sparingly, and survive until **6:00 AM** across Nights 1–5 (plus Endless).

## Controls
- `WASD` / Arrow Keys: Move • `Shift`: Sprint • `Space`: Jump (reach Ceiling Attic Hatch)
- `Mouse`: Look (Pointer Lock with drag fallback)
- `E` / Left-Click: Interact, chores, pickups, Front Door keypad, lock/board entries
- `G`: Grab / drop furniture • `Z` / `C`: Rotate 90° • `T`: Stack / unstack furniture
- `1` / `2` / `3`: Engage Ceiling Attic Hatch bolts (L / C / R) **while jumping**
- `X` / Right-Click: Fire Home-Defense Gun (staggers mimics, emits loud noise ping)
- `Q`: Peek for mimic tells • `O`: Open door (risky — instant breach if a mimic is outside)
- `F`: Flashlight • `Tab`: Toggle Floor Plan Minimap • `Shift+Space`: Skip Chores / Prep
- `V`: Camera View • `M`: Mute • `R`: Restart

## Development & Tests
```bash
npm run check
npm test
npm run dev
```
