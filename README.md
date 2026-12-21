# DON'T LET THEM IN — *Don't Open the Door*

A 3D Roblox-style horror browser game built with **Three.js** (`0.170.0`) using a flat, Casey Muratori-style pure ES6 architecture (`src/state.js`, `src/simulation.js`, `src/renderer.js`, `src/minimap.js`, `src/audio.js`).

## Hourly Night Progression (10 PM → 6 AM Dawn)
1. **10:00 PM — Evening (`PHASE_DELIVERY` → `PHASE_DISHES`)** — Calm house held until you check your **Phone (`P`)** for Mum's 4-digit keypad code, unlock the **Front Door keypad (`E`)** (with a tense 4-beep unlock countdown), accept delivery, then wash Kitchen dishes (running water audio, composure bonus). No barricading yet.
2. **11:00 PM — First Signs (`PHASE_FIRST_SIGNS`)** — Distant thunder, one brief lamp flicker, and a harmless stray shadow cue outside.
3. **12:00 AM — Lockdown (`PHASE_PREP`)** — Mum's urgent SMS buzzes in and starts a visible **60-second countdown** to collect **4 room keys**, Home-Defense Gun & shells, Hammer & Nails/Planks, and batteries. Barricading/boarding is gated on collecting supplies.
4. **1:00 AM – 2:00 AM — Testing the House** — Gentler pacing: 1 mimic active at a time, longer knock patience, slower break-in damage, and reduced stamina drain.
5. **3:00 AM – 3:14 AM — Peak Storm** — Full 6-entity roster ramps up (including the animated 4-armed `assets/shadow_intruder.stl`, furniture-disguise mimics leaving wet muddy footprints, and **The Floating Serpent**).
6. **4:00 AM – 5:00 AM — False Calm & Last Push** — An uneasy quiet valley followed by a final coordinated wave until **6:00 AM Dawn**.
- **Quiet Lulls & Slow Clock**: Between spikes (after repelling/trapping a mimic or at 4 AM), tension drops into 20–35s dead-quiet valleys where the clock slows to **45–55 BPM**, rain softens, and lamps steady so you can recover and repair.
- **Hourly Checkpoints**: Dying at any hour ≥ 12 AM offers **`Retry from [Hour]`** alongside full restart.

## Key Mechanics
- **The Floating Serpent (`MONSTER_SERPENT`)**: Long, floating, segmented snake-like entity with a pale human-ish face. On first encounter it sends a foreshadowing SMS, reveals itself clearly in view with an eerie chime, and displays diegetic cues (`GAZE LOCKED — IT CAN'T MOVE` while stared at, `! IT MOVED !` the first time you break sight). Back away keeping eyes on it, shut the room doors, and deadlock them (`K`) to trap it inside.
- **Front Door Multi-Beep Delay**: Entering the correct 4-digit code plays a tense 4-beep countdown (~1.8s) with a glowing keypad indicator before the deadbolt clunks open/shut. Wrong codes trigger an immediate alarm buzz, noise ping, and sanity/threat penalty.
- **Interior Room Doors, Per-Room Keys & Furniture-Disguise Mimics**: Each room (`living`, `kitchen`, `bedroom`, `utility`) has 2 hinged doors; 1 unique key deadlocks **both** doors (`K`). Breached mimics disguised as furniture leave wet muddy footprint trails and erupt on grab (`G`). Trap any monster inside the **Switchboard Room** and breaker access stays blocked until you release and re-trap it elsewhere.
- **Split Switchboard Circuits (2-of-4 Cap)**: At the Switchboard panel, toggle `Living`, `Kitchen`, `Hallway`, or `Exterior Floodlight` — storm power caps you at **2 active circuits**.
- **Live Phone Tools (`P`) & Spoofed Texts**: Includes `SMS` (Mum/Courier + later-hour spoofed mimic texts trying to trick you), `CAM` (live grainy porch camera draining phone battery — recharge at Kitchen/Bedroom wall outlets), and `NOTES` (distinct mimic tells & counterplay rules).

## Controls
- **WASD** — Move
- **Mouse** (Pointer Lock / drag fallback) or **← / →** — Look
- **Shift** — Sprint
- **P** — Toggle Phone (`SMS` / `CAM` / `NOTES`)
- **E / Click** — Interact, pick up supplies/keys, open/close interior doors, open Front Door keypad or Switchboard panel
- **K** — Deadlock / unlock deadlock on a closed interior room door (requires matching room key)
- **G** — Grab / drop moveable furniture (requires at least 1 lockdown supply collected)
- **Z / C** — Rotate grabbed furniture 90°
- **T** — Stack / unstack grabbed furniture
- **X / Right-Click** — Fire Home-Defense Gun
- **Q** — Peek for mimic tells & counterplay rules
- **O** — Open exterior door (risky!)
- **F** — Toggle flashlight
- **Space** — Jump (reach overhead hallway ceiling attic hatch bolts)
- **1 / 2 / 3** — Engage attic hatch bolts in order while airborne
- **Shift + Space** — Skip opening phase / prep countdown
- **Tab** — Toggle floor plan minimap
- **V** — Toggle First-Person / Over-Shoulder view
- **M** — Toggle sound

- **The Watcher (Glowing Eyes)**: A completely harmless atmospheric pair of eerie pale glowing eyes that appears in dark corners or doorways of lit rooms. Kill that room's circuit at the Switchboard (or turn off your flashlight if only your beam illuminates it) and they vanish immediately.
- **Debug Mode (`999`)**: Type **`999`** on the title screen or early gameplay to enable god-mode testing (prevents Game Over locks while logging `[DEBUG: Would have died — <reason>]` toasts) and unlock a compact toolbar (toggle with `` ` `` or `DBG`) to jump to any hour (`10 PM`–`6 AM Win`), skip to Prep/Playing, grant all supplies, spawn The Serpent with live gaze/LOS/distance telemetry, or trigger a furniture-disguise mimic.

## Checks & Tests
```bash
npm run check
npm test
```
