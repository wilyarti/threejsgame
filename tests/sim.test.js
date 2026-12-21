// Pure Node headless smoke & invariant test for "DON'T LET THEM IN" simulation
// Covers: 10 PM -> 6 AM hourly stages, quiet lulls (~45-55 BPM), hourly checkpoint retry,
// Front Door multi-beep unlock delay, Floating Serpent gaze-lock & room trapping,
// split 2-of-4 Switchboard circuit cap, phone battery/outlet/spoofed texts,
// Delivery->Dishes->11 PM->12 AM 60s Prep flow, per-room keys deadlocking ALL doors,
// furniture-disguise mimics + muddy footprints, exterior wall-clipping, rotatable/stackable
// furniture, jump-lock ceiling hatch, gun & pickups, Nights 1-5, and STL integrity.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  FIXED_DT,
  PHASE_PLAYING,
  PHASE_DELIVERY,
  PHASE_DISHES,
  PHASE_FIRST_SIGNS,
  PHASE_PREP,
  PHASE_NIGHT_CLEAR,
  PHASE_WIN,
  PHASE_LOSE,
  HOUR_10PM,
  HOUR_11PM,
  HOUR_12AM,
  HOUR_1AM,
  HOUR_3AM,
  HOUR_4AM,
  KEYPAD_UNLOCK_DELAY,
  CIRCUIT_MAX_ACTIVE,
  SCARE_CLOWN_BEHIND,
  SCARE_ANTLERED_SLAM,
  SCARE_OPENED_DOOR,
  SCARE_FURNITURE_MIMIC,
  MONSTER_COUNT,
  MONSTER_NEIGHBOR,
  MONSTER_SERPENT,
  MSTATE_LURING,
  MSTATE_RETREATING,
  MSTATE_DISGUISED,
  MSTATE_CHASING,
  MSTATE_TRAPPED,
  NIGHT_DURATION_SECONDS,
  PICKUP_BATTERY,
  PICKUP_HAMMER,
  PICKUP_PLANKS,
  PICKUP_GUN,
  PICKUP_KEY,
  AUDIO_KEYPAD_BEEP,
  AUDIO_KEYPAD_OK,
  AUDIO_HOUR_CHIME,
} from '../src/constants.js';
import {
  ROOMS,
  MOVEABLE_FURNITURE_DEFS,
  INTERIOR_DOOR_DEFS,
  PHONE_OUTLETS,
  HOUSE_MIN_X,
  HOUSE_MAX_X,
  HOUSE_MIN_Z,
  HOUSE_MAX_Z,
} from '../src/houseLayout.js';
import {
  createGameState,
  createInputState,
  getClockLabel,
  getActiveMimicCount,
  getActiveCircuitCount,
  isEntrySecured,
  isRoomSealed,
  isMonsterTrappedInRoom,
  getInteriorDoorsForRoom,
  pushNoisePing,
  getFurnitureHalfExtents,
} from '../src/state.js';
import {
  stepSimulation,
  startNextNight,
  attemptOpenEntry,
  acceptDelivery,
  skipPrepPhase,
  skipChoresPhase,
  triggerPhoneAlertAndStartPrep,
  enterHourStage,
  triggerQuietLull,
  retryFromCheckpoint,
  spawnSerpentInside,
  isPlayerLookingAtMonster,
  toggleCircuit,
  pushSpoofedText,
  collectPickup,
  fireGun,
  computeClockBpm,
  toggleGrabFurniture,
  canGrabFurnitureNow,
  updateFurnitureBarricades,
  submitKeypadCode,
  rotateGrabbedFurniture,
  toggleStackGrabbedFurniture,
  tryEngageCeilingBolt,
  toggleInteriorDoorOpen,
  toggleInteriorDoorDeadlock,
  disguiseMonsterAsFurniture,
  getInteractPrompt,
  activateDebugMode,
  debugGrantAllSupplies,
  debugJumpToHour,
  debugTriggerFurnitureDisguise,
  spawnWatcher,
  stepWatcher,
} from '../src/simulation.js';
import { triggerScare } from '../src/scares.js';

function verifyShadowSTLAsset() {
  const stlPath = new URL('../assets/shadow_intruder.stl', import.meta.url);
  const buf = fs.readFileSync(stlPath);
  assert.ok(buf.length > 84, 'STL file must be larger than 84-byte binary header');
  const triCount = buf.readUInt32LE(80);
  assert.equal(84 + triCount * 50, buf.length, 'Binary STL byte length must match triangle count');
  assert.equal(triCount, 40000, 'Shadow Intruder STL should have 40,000 triangles');

  let minX = Infinity, maxX = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < triCount; i += 4) {
    const base = 84 + i * 50;
    const x = buf.readFloatLE(base + 12);
    const z = buf.readFloatLE(base + 20);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  const width = maxX - minX;
  const height = maxZ - minZ;
  assert.ok(height > width, `Expected upright STL height (${height.toFixed(2)}) > width (${width.toFixed(2)})`);
}

function isInsideHouseInterior(x, z) {
  return x > HOUSE_MIN_X && x < HOUSE_MAX_X && z > HOUSE_MIN_Z && z < HOUSE_MAX_Z;
}

function runTicks(state, input, seconds) {
  const n = Math.ceil(seconds / FIXED_DT);
  for (let i = 0; i < n; i++) stepSimulation(state, input, FIXED_DT);
}

function hasAudioEvent(state, type) {
  for (let i = 0; i < state.audioQueue.count; i++) {
    if (state.audioQueue.types[i] === type) return true;
  }
  return false;
}

function runTest() {
  verifyShadowSTLAsset();

  // 1) 10 PM Evening -> Keypad Multi-Beep Unlock Delay -> Delivery -> Dishes -> 11 PM -> 12 AM Lockdown
  const state = createGameState(42, 1);
  const input = createInputState();
  state.phase = PHASE_DELIVERY;

  assert.equal(state.chores.length, 2, 'Opening must only have Delivery and Dishes chores');
  assert.equal(state.chores[0].key, 'delivery');
  assert.equal(state.chores[1].key, 'dishes');
  assert.equal(state.hourIndex, HOUR_10PM);
  assert.equal(getClockLabel(0, false, 0, 60, true, HOUR_10PM), '10:15 PM');

  assert.match(state.frontDoorCode, /^[0-9]{4}$/);
  assert.ok(state.phoneMessages.some((m) => m.text.includes(state.frontDoorCode)));

  // Holds at 10 PM Delivery until accepted; no barricading yet
  runTicks(state, input, 10);
  assert.equal(state.phase, PHASE_DELIVERY);
  assert.equal(canGrabFurnitureNow(state), false);
  assert.equal(acceptDelivery(state), false);

  // Correct 4-digit code initiates multi-beep unlock delay (~1.8s) BEFORE deadbolt toggles!
  state.audioQueue.count = 0;
  const kpRes = submitKeypadCode(state, state.frontDoorCode);
  assert.equal(kpRes.ok, true);
  assert.equal(kpRes.pending, true);
  assert.equal(state.keypadUnlockPending, true);
  assert.equal(state.entryPoints[0].locked, true, 'Front door must stay locked during multi-beep delay');
  assert.equal(hasAudioEvent(state, AUDIO_KEYPAD_BEEP), true, 'First keypad beep must fire immediately');

  // Mid-way through delay it's still locked
  runTicks(state, input, KEYPAD_UNLOCK_DELAY * 0.5);
  assert.equal(state.entryPoints[0].locked, true, 'Door must remain locked mid-countdown');

  // After full delay, deadbolt clunks open and AUDIO_KEYPAD_OK plays
  runTicks(state, input, KEYPAD_UNLOCK_DELAY * 0.65);
  assert.equal(state.keypadUnlockPending, false);
  assert.equal(state.entryPoints[0].locked, false, 'Door must unlock after multi-beep countdown');
  assert.equal(state.frontDoorUnlockedForDelivery, true);
  assert.equal(hasAudioEvent(state, AUDIO_KEYPAD_OK), true);

  // Accept delivery -> 10 PM Dishes
  assert.equal(acceptDelivery(state), true);
  assert.equal(state.phase, PHASE_DISHES);
  assert.equal(computeClockBpm(state), 50, 'Opening phase BPM must be slow ~50 BPM');

  // 11 PM First Signs stage
  state.audioQueue.count = 0;
  enterHourStage(state, HOUR_11PM);
  assert.equal(state.phase, PHASE_FIRST_SIGNS);
  assert.equal(getClockLabel(0, false, 0, 60, true, HOUR_11PM), '11:00 PM');
  assert.equal(hasAudioEvent(state, AUDIO_HOUR_CHIME), true);

  // 12 AM Lockdown (60s countdown)
  triggerPhoneAlertAndStartPrep(state);
  assert.equal(state.phase, PHASE_PREP);
  assert.equal(state.hourIndex, HOUR_12AM);
  assert.equal(state.checkpointHour, HOUR_12AM);
  assert.equal(state.prepDuration, 60);
  assert.equal(canGrabFurnitureNow(state), false, 'Furniture grabbing gated until a supply is collected');

  // Skip into 1 AM active storm night
  assert.equal(skipPrepPhase(state), true);
  assert.equal(state.phase, PHASE_PLAYING);
  assert.equal(state.hourIndex, HOUR_1AM);
  assert.equal(state.checkpointHour, HOUR_1AM);
  assert.equal(getClockLabel(0, false), '1:00 AM');
  assert.equal(getClockLabel(1, false), '6:00 AM');
  assert.equal(state.monsters.length, MONSTER_COUNT);

  // 2) Quiet Lulls slow BPM to ~45-55 BPM
  assert.equal(triggerQuietLull(state, 25, true), true);
  assert.equal(state.lullActive, true);
  const lullBpm = computeClockBpm(state);
  assert.ok(lullBpm >= 45 && lullBpm <= 55, `Expected quiet lull BPM 45-55, got ${lullBpm}`);

  // 3) Hourly Checkpoint Retry from 3 AM
  enterHourStage(state, HOUR_3AM, { skipLull: true });
  assert.equal(state.checkpointHour, HOUR_3AM);
  state.phase = PHASE_LOSE;
  retryFromCheckpoint(state, state.checkpointHour);
  assert.equal(state.phase, PHASE_PLAYING);
  assert.equal(state.hourIndex, HOUR_3AM);
  assert.equal(state.inventory.hasGun, true, 'Checkpoint retry at 3 AM grants starter supplies');
  assert.equal(state.inventory.keys.utility, true);

  // 4) NEW Monster: Floating Serpent Weeping-Angel Gaze-Lock & Room Trapping!
  const sTest = createGameState(333, 1);
  sTest.phase = PHASE_PLAYING;
  skipPrepPhase(sTest);
  const serpent = spawnSerpentInside(sTest, 0.0, -3.5);
  assert.ok(serpent);
  assert.equal(serpent.kind, MONSTER_SERPENT);
  assert.equal(serpent.insideHouse, true);

  // Player in hallway looking straight north at serpent (-Z direction => yaw = 0)
  const sp = sTest.players[0];
  sp.x = 0.0;
  sp.z = 2.0;
  sp.yaw = 0.0;
  sp.pitch = 0.0;
  assert.equal(isPlayerLookingAtMonster(sTest, sp, serpent), true, 'Player should have clear LOS gaze on Serpent');

  const sxBefore = serpent.x;
  const szBefore = serpent.z;
  runTicks(sTest, input, 0.5);
  assert.equal(serpent.gazeLocked, true, 'Serpent must be gaze-locked when stared at');
  assert.equal(serpent.x, sxBefore, 'Serpent must NOT move horizontally while stared at');
  assert.equal(serpent.z, szBefore, 'Serpent must NOT advance while stared at');

  // Player turns around (yaw = PI, facing south away from serpent) -> Serpent glides rapidly closer!
  sp.yaw = Math.PI;
  assert.equal(isPlayerLookingAtMonster(sTest, sp, serpent), false);
  runTicks(sTest, input, 0.5);
  assert.equal(serpent.gazeLocked, false);
  assert.ok(serpent.z > szBefore + 0.8, 'Serpent must glide rapidly toward player when unobserved');

  // Closing an interior door blocks LOS across the doorway
  serpent.x = -5.0;
  serpent.z = 2.8;
  sp.x = 0.0;
  sp.z = 2.8;
  sp.yaw = Math.PI * 0.5; // looking west toward Living Room
  const livHallDoor = sTest.interiorDoors.find((d) => d.key === 'door_living_hall');
  livHallDoor.open = false;
  assert.equal(isPlayerLookingAtMonster(sTest, sp, serpent), false, 'Closed interior door must block LOS');

  // Deadlocking both Living Room doors traps the Serpent!
  sTest.inventory.keys.living = true;
  const livDoors = getInteriorDoorsForRoom(sTest, 'living');
  for (const d of livDoors) {
    d.open = false;
    assert.equal(toggleInteriorDoorDeadlock(sTest, d.id), true);
  }
  assert.equal(serpent.aiState, MSTATE_TRAPPED, 'Sealing room with Serpent inside must trap it');
  assert.equal(serpent.trappedRoomId, 'living');

  // 5) Split Switchboard Circuits (2-of-4 storm power cap) & trapped mimic block
  const cTest = createGameState(444, 1);
  cTest.phase = PHASE_PLAYING;
  skipPrepPhase(cTest);
  assert.equal(getActiveCircuitCount(cTest), 2, 'Should start with 2 active circuits');
  assert.equal(toggleCircuit(cTest, 'living').ok, false, '3rd circuit must be blocked by 2-of-4 storm cap');
  assert.equal(toggleCircuit(cTest, 'kitchen').ok, true, 'Turning off kitchen frees a slot');
  assert.equal(toggleCircuit(cTest, 'exterior').ok, true, 'Turning on exterior floodlight works');
  assert.equal(cTest.circuits.exterior, true);
  assert.equal(getActiveCircuitCount(cTest), CIRCUIT_MAX_ACTIVE);

  // 6) Phone Battery Drain on Camera Tab, Wall Outlet Recharge & Spoofed Texts
  const phTest = createGameState(555, 1);
  phTest.phase = PHASE_PLAYING;
  skipPrepPhase(phTest);
  phTest.phoneOpen = true;
  phTest.phoneTab = 'camera';
  const batStart = phTest.phoneBattery;
  runTicks(phTest, input, 1.0);
  assert.ok(phTest.phoneBattery < batStart, 'Viewing phone camera must drain phoneBattery');

  // Close phone, stand at Kitchen wall outlet -> phone recharges
  phTest.phoneOpen = false;
  phTest.players[0].x = PHONE_OUTLETS[0].x;
  phTest.players[0].z = PHONE_OUTLETS[0].z + 0.6;
  const batLow = phTest.phoneBattery;
  runTicks(phTest, input, 0.5);
  assert.ok(phTest.phoneBattery > batLow, 'Phone must recharge at Kitchen wall outlet');

  // Spoofed mimic texts
  const msgBefore = phTest.phoneMessages.length;
  pushSpoofedText(phTest);
  assert.equal(phTest.phoneMessages.length, msgBefore + 1);
  assert.equal(phTest.phoneMessages[0].spoofed, true);

  // 7) Furniture-Disguise Mimic + Muddy Footprints + Switchboard Trade-off
  const isoTest = createGameState(202, 1);
  isoTest.phase = PHASE_PLAYING;
  skipPrepPhase(isoTest);
  const utilKeyPickup = isoTest.pickups.find((p) => p.kind === PICKUP_KEY && p.roomKey === 'utility');
  collectPickup(isoTest, isoTest.players[0], utilKeyPickup.id);
  const cabinet = isoTest.furniture.find((f) => f.key === 'cabinet_u');
  assert.equal(disguiseMonsterAsFurniture(isoTest, 0, cabinet.id), true);
  assert.ok(isoTest.footprints.length >= 6, 'Disguised mimic must leave muddy footprint trail');
  assert.equal(isoTest.monsters[0].aiState, MSTATE_DISGUISED);

  isoTest.players[0].x = cabinet.x - 1.2;
  isoTest.players[0].z = cabinet.z;
  isoTest.players[0].lookingAtFurnitureId = cabinet.id;
  toggleGrabFurniture(isoTest, isoTest.players[0]);
  assert.equal(isoTest.scareState.activeType, SCARE_FURNITURE_MIMIC);
  assert.equal(isoTest.monsters[0].aiState, MSTATE_CHASING);

  const swDoors = getInteriorDoorsForRoom(isoTest, 'utility');
  for (const d of swDoors) {
    d.open = false;
    assert.equal(toggleInteriorDoorDeadlock(isoTest, d.id), true);
  }
  assert.equal(isoTest.monsters[0].aiState, MSTATE_TRAPPED);
  assert.equal(isMonsterTrappedInRoom(isoTest, 'utility'), true);
  assert.equal(toggleCircuit(isoTest, 'kitchen').ok, false, 'Trapped mimic in Switchboard blocks circuits');

  // 8) CRITICAL WALL-CLIP INVARIANT: All exterior monsters over 1,200 ticks (20s)
  const wallTest = createGameState(777, 5);
  wallTest.phase = PHASE_PLAYING;
  wallTest.prepActive = false;
  wallTest.prepTimer = 0;
  for (let tick = 0; tick < 1200; tick++) {
    for (let j = 0; j < 7; j++) {
      wallTest.entryPoints[j].integrity = 100;
      wallTest.entryPoints[j].locked = true;
      wallTest.entryPoints[j].boards = 2;
    }
    wallTest.audioQueue.count = 0;
    stepSimulation(wallTest, input, FIXED_DT);
    for (let k = 0; k < wallTest.monsters.length; k++) {
      const m = wallTest.monsters[k];
      if (m.breachedEntryId >= 0 || m.insideHouse) continue;
      assert.equal(
        isInsideHouseInterior(m.x, m.z),
        false,
        `Wall clip! Exterior monster ${m.name} entered house interior at (${m.x.toFixed(2)}, ${m.z.toFixed(2)}) on tick ${tick}`
      );
    }
  }

  // 9) Front door non-barricadable, rotate/stack furniture, jump-lock ceiling hatch, gun & open-door mimic breach
  const kpTest = createGameState(321, 1);
  kpTest.phase = PHASE_PLAYING;
  skipPrepPhase(kpTest);
  const fDoor = kpTest.entryPoints[0];
  assert.equal(fDoor.canBoard, false);
  assert.equal(fDoor.canFurnitureBarricade, false);
  const wrongCode = kpTest.frontDoorCode === '0000' ? '1111' : '0000';
  const sanity0 = kpTest.players[0].sanity;
  assert.equal(submitKeypadCode(kpTest, wrongCode).ok, false);
  assert.ok(kpTest.players[0].sanity < sanity0);

  const furnTest = createGameState(123, 1);
  furnTest.phase = PHASE_PLAYING;
  const backDoor = furnTest.entryPoints[1];
  const baseTable = furnTest.furniture.find((f) => f.key === 'kitchen_table');
  const topConsole = furnTest.furniture.find((f) => f.key === 'console_hall');
  baseTable.x = backDoor.x;
  baseTable.z = backDoor.z + 0.85;
  topConsole.x = baseTable.x + 1.45;
  topConsole.z = baseTable.z + 0.15;
  furnTest.players[0].grabbedFurnitureId = topConsole.id;
  topConsole.grabbedBy = 0;
  const extBefore = getFurnitureHalfExtents(topConsole);
  assert.equal(rotateGrabbedFurniture(furnTest, furnTest.players[0], 1), true);
  const extAfter = getFurnitureHalfExtents(topConsole);
  assert.equal(extAfter.hw, extBefore.hd);
  assert.equal(toggleStackGrabbedFurniture(furnTest, furnTest.players[0]), true);
  assert.equal(backDoor.furnitureBarricaded, true);

  const hTest = createGameState(88, 1);
  hTest.phase = PHASE_PLAYING;
  skipPrepPhase(hTest);
  const ch = hTest.ceilingHatch;
  const hp = hTest.players[0];
  hp.x = ch.x;
  hp.z = ch.z;
  input.jumpJustPressed = true;
  stepSimulation(hTest, input, FIXED_DT);
  input.jumpJustPressed = false;
  assert.equal(tryEngageCeilingBolt(hTest, hp, ch.sequence[0]).ok, true);
  assert.equal(tryEngageCeilingBolt(hTest, hp, ch.sequence[1]).ok, true);
  assert.equal(tryEngageCeilingBolt(hTest, hp, ch.sequence[2]).locked, true);

  // 10) Multi-night progression (Night 1 -> 5 -> Win)
  const prog = createGameState(7, 1);
  prog.phase = PHASE_PLAYING;
  for (let night = 1; night <= 5; night++) {
    assert.equal(prog.nightNumber, night);
    skipPrepPhase(prog);
    for (let i = 0; i < NIGHT_DURATION_SECONDS * 60 + 20; i++) {
      for (let j = 0; j < 7; j++) {
        prog.entryPoints[j].integrity = 100;
        prog.entryPoints[j].locked = true;
        prog.entryPoints[j].boards = 2;
      }
      // Keep Serpent gazed at if spawned during test
      const spM = prog.monsters[MONSTER_SERPENT];
      if (spM && spM.insideHouse) {
        prog.players[0].x = spM.x;
        prog.players[0].z = spM.z + 2.5;
        prog.players[0].yaw = 0;
        prog.players[0].pitch = 0;
      }
      prog.audioQueue.count = 0;
      stepSimulation(prog, input, FIXED_DT);
      if (prog.phase === PHASE_NIGHT_CLEAR || prog.phase === PHASE_WIN || prog.phase === PHASE_LOSE) break;
    }
    if (night < 5) {
      assert.equal(prog.phase, PHASE_NIGHT_CLEAR);
      startNextNight(prog);
    } else {
      assert.equal(prog.phase, PHASE_WIN);
    }
  }

  // 11) END-TO-END UNSKIPPED DELIVERY FLOW (Phone -> Walk to Front Door -> E opens Keypad -> 4-beep delay -> E accepts -> Dishes)
  const del = createGameState(909, 1);
  const delInput = createInputState();
  del.phase = PHASE_DELIVERY;
  const dp = del.players[0];

  // Step 1: Read phone code
  del.phoneOpen = true;
  del.phoneOpenedForCode = true;
  const doorCode = del.frontDoorCode;
  assert.ok(del.phoneMessages.some((m) => m.text.includes(doorCode)));
  del.phoneOpen = false;

  // Step 2: Walk south from (0, 3.0) toward Front Door (0, 5.95) facing south (yaw = PI)
  dp.x = 0.0;
  dp.z = 4.55;
  dp.yaw = Math.PI; // looking straight south at Front Door + delivery mat!
  dp.pitch = 0.0;
  delInput.interactJustPressed = true;
  stepSimulation(del, delInput, FIXED_DT);
  delInput.interactJustPressed = false;
  assert.equal(del.keypadOpen, true, 'Pressing E at Front Door during PHASE_DELIVERY MUST open keypad (not softlock on delivery chore!)');
  assert.equal(getInteractPrompt(del.entryPoints[0], del.inventory, del), '[E] Enter Door Code');

  // Step 3: Enter 4-digit code & wait through 4-beep unlock countdown
  submitKeypadCode(del, doorCode);
  assert.equal(del.keypadUnlockPending, true);
  assert.ok(getInteractPrompt(del.entryPoints[0], del.inventory, del).includes('Unlocking'));
  runTicks(del, delInput, KEYPAD_UNLOCK_DELAY + 0.15);
  assert.equal(del.keypadUnlockPending, false);
  assert.equal(del.keypadOpen, false);
  assert.equal(del.entryPoints[0].locked, false);
  assert.equal(del.frontDoorUnlockedForDelivery, true);
  assert.equal(getInteractPrompt(del.entryPoints[0], del.inventory, del), '[E] Accept Delivery');

  // Step 4: Press E once from inside doorway -> MUST accept delivery (NOT re-open keypad!) & enter Dishes!
  delInput.interactJustPressed = true;
  stepSimulation(del, delInput, FIXED_DT);
  delInput.interactJustPressed = false;
  assert.equal(del.keypadOpen, false, 'Pressing E after unlock MUST NOT re-open keypad');
  assert.equal(del.deliveryAccepted, true);
  assert.equal(del.phase, PHASE_DISHES, 'Pressing E after unlock must cleanly advance to PHASE_DISHES');

  // 12) Debug Mode ('999'): god-mode death interception, supplies, hour jump & disguise helper
  const dbg = createGameState(999, 1);
  dbg.phase = PHASE_PLAYING;
  skipPrepPhase(dbg);
  assert.equal(dbg.debug.enabled, false);
  activateDebugMode(dbg);
  assert.equal(dbg.debug.enabled, true);
  assert.equal(dbg.debug.panelOpen, true);

  // Triggering lethal open-door breach in Debug Mode must NOT enter PHASE_LOSE!
  const frontE = dbg.entryPoints[0];
  frontE.peepMonsterVisible = MONSTER_NEIGHBOR;
  const openRes = attemptOpenEntry(dbg, frontE.id);
  assert.equal(openRes.debugIntercepted, true);
  assert.equal(dbg.phase, PHASE_PLAYING, 'Debug mode must keep player in active play on lethal breach');
  assert.equal(dbg.debug.deaths, 1);
  assert.ok(dbg.debug.lastDeathReason.length > 0);
  assert.equal(frontE.breached, false);

  // Debug grant all supplies, hour jump & disguise trigger
  debugGrantAllSupplies(dbg);
  assert.equal(dbg.inventory.hasGun, true);
  assert.equal(dbg.inventory.keys.living, true);
  assert.equal(dbg.inventory.keys.utility, true);
  assert.equal(dbg.inventory.hasHammer, true);

  debugJumpToHour(dbg, HOUR_4AM);
  assert.equal(dbg.hourIndex, HOUR_4AM);
  assert.equal(dbg.phase, PHASE_PLAYING);

  assert.equal(debugTriggerFurnitureDisguise(dbg), true);
  assert.ok(dbg.monsters.some((m) => m.aiState === MSTATE_DISGUISED));

  // 13) Floating Serpent Intro Staging Flags (foreshadow SMS, gaze-lock, look-away moved flash)
  const si = createGameState(1234, 1);
  si.phase = PHASE_PLAYING;
  skipPrepPhase(si);
  si.players[0].x = 0.0;
  si.players[0].z = 2.0;
  si.players[0].yaw = 0.0;
  si.players[0].pitch = 0.0;
  const siSerp = spawnSerpentInside(si, null, null, { placeInView: true });
  assert.ok(siSerp);
  assert.equal(si.serpentForeshadowSent, true, 'Spawning Serpent must send foreshadow SMS');
  assert.equal(si.serpentIntroShown, true, 'Staged reveal marks serpentIntroShown');
  assert.equal(si.phoneMessages[0].text.includes('DO NOT look away'), true);
  assert.equal(siSerp.gazeLocked, true, 'Staged reveal places Serpent in player view');
  assert.equal(si.serpentIntroSawGaze, true);

  // Break gaze -> triggers moved flash & sets serpentIntroSawMove
  si.players[0].yaw = Math.PI;
  stepSimulation(si, createInputState(), FIXED_DT);
  assert.equal(siSerp.gazeLocked, false);
  assert.equal(si.serpentIntroSawMove, true);
  assert.ok(si.serpentMovedFlashTimer > 0, 'Breaking gaze must trigger IT MOVED flash cue');

  // 14) Harmless Glowing-Eyes Mimic ("The Watcher"): zero damage, vanishes when room circuit turned OFF
  const wt = createGameState(505, 1);
  wt.phase = PHASE_PLAYING;
  skipPrepPhase(wt);
  wt.circuits.kitchen = true;
  const wEnt = spawnWatcher(wt, 'kitchen');
  assert.ok(wEnt);
  assert.equal(wt.watcher.active, true);
  assert.equal(wt.watcher.visible, true);
  assert.equal(wt.watcher.roomId, 'kitchen');
  const intBeforeW = wt.houseIntegrity;
  const sanBeforeW = wt.players[0].sanity;
  stepWatcher(wt, 1.0);
  assert.equal(wt.phase, PHASE_PLAYING, 'Watcher must never kill player');
  assert.equal(wt.houseIntegrity, intBeforeW, 'Watcher must never damage house integrity');
  assert.equal(wt.players[0].sanity, sanBeforeW, 'Watcher must never drain sanity directly');

  // Turn off Kitchen circuit -> Watcher vanishes immediately!
  assert.equal(toggleCircuit(wt, 'kitchen').ok, true);
  assert.equal(wt.circuits.kitchen, false);
  stepWatcher(wt, FIXED_DT);
  assert.equal(wt.watcher.active, false, 'Watcher must vanish immediately when room circuit is turned OFF');
  assert.equal(wt.watcher.visible, false);

  console.log("PASS: All DON'T LET THEM IN tests (end-to-end delivery, 999 debug mode, Serpent intro, Watcher glowing eyes, hourly stages, quiet lulls, checkpoints, multi-beep keypad, 2-of-4 circuits, phone tools, footprint/disguise, wall-clip & STL) passed.");
}

runTest();
