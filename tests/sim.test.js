// Pure Node headless smoke & invariant test for "DON'T LET THEM IN" simulation
// Covers: Delivery->Dishes->60s Prep flow, Phone SMS code, supply gating,
// per-room keys deadlocking ALL doors of a room, furniture-disguise mimic eruption &
// MSTATE_TRAPPED isolation (including Switchboard Room trade-off & release/re-trap),
// exterior wall-clipping invariant, keypad, rotatable/stackable/weighted furniture,
// jump-lock ceiling hatch, gun & pickups, faster clock BPM, Nights 1-5, and STL integrity.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  FIXED_DT,
  PHASE_PLAYING,
  PHASE_DELIVERY,
  PHASE_DISHES,
  PHASE_PREP,
  PHASE_NIGHT_CLEAR,
  PHASE_WIN,
  PHASE_LOSE,
  SCARE_CLOWN_BEHIND,
  SCARE_ANTLERED_SLAM,
  SCARE_OPENED_DOOR,
  SCARE_FURNITURE_MIMIC,
  MONSTER_COUNT,
  MONSTER_NEIGHBOR,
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
} from '../src/constants.js';
import {
  ROOMS,
  MOVEABLE_FURNITURE_DEFS,
  INTERIOR_DOOR_DEFS,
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

function runTest() {
  verifyShadowSTLAsset();

  // 1) Finalized Opening Flow: PHASE_DELIVERY -> PHASE_DISHES -> 60s PHASE_PREP -> PHASE_PLAYING
  const state = createGameState(42, 1);
  const input = createInputState();
  state.phase = PHASE_DELIVERY;

  // Verify filler clothes chore removed (only Delivery + Dishes)
  assert.equal(state.chores.length, 2, 'Opening must only have Delivery and Dishes chores');
  assert.equal(state.chores[0].key, 'delivery');
  assert.equal(state.chores[1].key, 'dishes');

  // Verify Phone SMS contains randomized 4-digit Front Door code
  assert.match(state.frontDoorCode, /^[0-9]{4}$/);
  assert.ok(
    state.phoneMessages.some((m) => m.text.includes(state.frontDoorCode)),
    'Opening Phone SMS thread must contain the 4-digit Front Door code'
  );

  // PHASE_DELIVERY holds indefinitely and blocks barricading/furniture grabbing
  for (let i = 0; i < 60 * 30; i++) {
    stepSimulation(state, input, FIXED_DT);
  }
  assert.equal(state.phase, PHASE_DELIVERY, 'PHASE_DELIVERY must hold until delivery is accepted');
  assert.equal(canGrabFurnitureNow(state), false, 'Must NOT allow furniture grabbing during PHASE_DELIVERY');
  assert.equal(acceptDelivery(state), false, 'Cannot accept delivery before unlocking Front Door keypad');

  // Unlock Front Door keypad using Phone SMS code -> accept delivery -> enters PHASE_DISHES
  assert.equal(submitKeypadCode(state, state.frontDoorCode).ok, true);
  assert.equal(state.frontDoorUnlockedForDelivery, true);
  assert.equal(acceptDelivery(state), true);
  assert.equal(state.phase, PHASE_DISHES, 'Accepting delivery must transition to PHASE_DISHES');
  assert.equal(canGrabFurnitureNow(state), false, 'Must NOT allow furniture grabbing during PHASE_DISHES');
  assert.ok(state.dishesTextTimer >= 10 && state.dishesTextTimer <= 30, 'Dishes SMS timer must be 10-30s');
  assert.equal(getClockLabel(0, false, 0, 60, true), '2:56 AM');
  assert.equal(computeClockBpm(state), 52, 'Opening phase metronome must be eerie slow ~52 BPM');

  // Randomized SMS trigger during PHASE_DISHES transitions to visible 60s PHASE_PREP
  triggerPhoneAlertAndStartPrep(state);
  assert.equal(state.phase, PHASE_PREP);
  assert.equal(state.prepActive, true);
  assert.equal(state.phoneAlert.active, true);
  assert.equal(state.prepDuration, 60);
  assert.equal(canGrabFurnitureNow(state), false, 'Furniture grabbing gated until at least 1 supply is collected');

  const prepStartBpm = computeClockBpm(state);
  assert.ok(prepStartBpm >= 84 && prepStartBpm <= 86, `Prep start BPM expected ~85, got ${prepStartBpm}`);
  state.prepTimer = 1.0;
  assert.ok(computeClockBpm(state) >= 145, 'Prep end BPM expected ~150');

  // Skip into active storm night
  assert.equal(skipPrepPhase(state), true);
  assert.equal(state.phase, PHASE_PLAYING);
  assert.equal(state.prepActive, false);
  assert.equal(getClockLabel(0, false), '3:14 AM');
  assert.equal(getClockLabel(1, false), '6:00 AM');
  assert.equal(state.monsters.length, MONSTER_COUNT);
  assert.equal(getActiveMimicCount(state), 2);

  // Active night BPM escalates with threat/low battery
  const playLowBpm = computeClockBpm(state);
  state.threatLevel = 0.9;
  state.nightProgress = 0.85;
  state.players[0].battery = 10;
  assert.ok(computeClockBpm(state) > playLowBpm + 40, 'Expected aggressive BPM escalation');

  // 2) Floor-plan layout invariants + exterior hatch safety check
  assert.equal(MOVEABLE_FURNITURE_DEFS.length, 8);
  assert.equal(INTERIOR_DOOR_DEFS.length, 6, 'Must define 6 interior room doors');
  for (const room of ROOMS) {
    assert.ok(typeof room.short === 'string' && room.short.length > 0);
  }
  for (const ep of state.entryPoints) {
    assert.equal(
      isInsideHouseInterior(ep.outsideX, ep.outsideZ),
      false,
      `Entry ${ep.key} outside approach point must be outside house walls!`
    );
  }

  // 3) Per-Room Keys & Interior Door Deadlocking (1 key locks BOTH doors of a room!)
  const keyTest = createGameState(101, 1);
  keyTest.phase = PHASE_PREP;
  const livDoors = getInteriorDoorsForRoom(keyTest, 'living');
  assert.equal(livDoors.length, 2, 'Living Room must have 2 interior doors');
  const utilDoors = getInteriorDoorsForRoom(keyTest, 'utility');
  assert.equal(utilDoors.length, 2, 'Switchboard Room must have 2 interior doors');

  // Cannot deadlock without key
  assert.equal(toggleInteriorDoorOpen(keyTest, livDoors[0].id), true); // close door 0
  assert.equal(toggleInteriorDoorDeadlock(keyTest, livDoors[0].id), false, 'Missing key must block deadlock');

  // Collect single Living Room Key -> unlocks deadlocking on BOTH Living Room doors!
  const livKeyPickup = keyTest.pickups.find((p) => p.kind === PICKUP_KEY && p.roomKey === 'living');
  assert.ok(livKeyPickup, 'Living Room key pickup must exist');
  assert.equal(collectPickup(keyTest, keyTest.players[0], livKeyPickup.id), true);
  assert.equal(canGrabFurnitureNow(keyTest), true, 'Collecting a supply unlocks furniture grabbing');
  assert.equal(toggleInteriorDoorDeadlock(keyTest, livDoors[0].id), true, 'Living key deadlocks door 1');
  assert.equal(toggleInteriorDoorOpen(keyTest, livDoors[1].id), true); // close door 2
  assert.equal(toggleInteriorDoorDeadlock(keyTest, livDoors[1].id), true, 'Same Living key deadlocks door 2');
  assert.equal(isRoomSealed(keyTest, 'living'), true, 'Living Room must now be completely sealed');

  // 4) Furniture-Disguise Mimic Eruption & Room Isolation (including Switchboard Room trade-off!)
  const isoTest = createGameState(202, 1);
  isoTest.phase = PHASE_PLAYING;
  skipPrepPhase(isoTest);
  const utilKeyPickup = isoTest.pickups.find((p) => p.kind === PICKUP_KEY && p.roomKey === 'utility');
  assert.ok(utilKeyPickup);
  collectPickup(isoTest, isoTest.players[0], utilKeyPickup.id);

  // Disguise a mimic as the Switchboard Room steel cabinet
  const cabinet = isoTest.furniture.find((f) => f.key === 'cabinet_u');
  assert.ok(cabinet);
  assert.equal(disguiseMonsterAsFurniture(isoTest, 0, cabinet.id), true);
  assert.equal(isoTest.monsters[0].aiState, MSTATE_DISGUISED);
  assert.equal(isoTest.monsters[0].disguisedFurnitureId, cabinet.id);

  // Player grabs the disguised cabinet -> HUGE jump scare eruption!
  isoTest.players[0].x = cabinet.x - 1.2;
  isoTest.players[0].z = cabinet.z;
  isoTest.players[0].lookingAtFurnitureId = cabinet.id;
  toggleGrabFurniture(isoTest, isoTest.players[0]);
  assert.equal(isoTest.scareState.activeType, SCARE_FURNITURE_MIMIC, 'Grabbing disguised furniture must trigger SCARE_FURNITURE_MIMIC');
  assert.equal(isoTest.monsters[0].aiState, MSTATE_CHASING, 'Erupted mimic must chase player inside');
  assert.equal(isoTest.monsters[0].disguisedFurnitureId, -1);

  // Player seals both Switchboard Room doors -> mimic becomes MSTATE_TRAPPED!
  const swDoors = getInteriorDoorsForRoom(isoTest, 'utility');
  for (const d of swDoors) {
    d.open = false;
    assert.equal(toggleInteriorDoorDeadlock(isoTest, d.id), true);
  }
  assert.equal(isoTest.monsters[0].aiState, MSTATE_TRAPPED, 'Sealing room must trap chasing mimic inside');
  assert.equal(isoTest.monsters[0].trappedRoomId, 'utility');
  assert.equal(isMonsterTrappedInRoom(isoTest, 'utility'), true);

  // Switchboard Room trade-off: cannot restore breaker while mimic is trapped in utility!
  isoTest.powerOn = false;
  isoTest.entryPoints[7].powerOn = false;
  isoTest.players[0].x = 6.2;
  isoTest.players[0].z = -4.2;
  isoTest.players[0].yaw = -Math.PI * 0.5; // looking east at breaker
  input.interact = true;
  for (let i = 0; i < 60; i++) stepSimulation(isoTest, input, FIXED_DT);
  input.interact = false;
  assert.equal(isoTest.powerOn, false, 'Breaker must stay blocked while mimic is trapped in Switchboard Room');

  // Releasing one door lets the mimic escape back to MSTATE_CHASING
  assert.equal(toggleInteriorDoorDeadlock(isoTest, swDoors[0].id), true); // unlock deadlock
  assert.equal(isoTest.monsters[0].aiState, MSTATE_CHASING, 'Unlocking sealed room must release trapped mimic');

  // 5) Supply Scavenge & Gun Mechanics
  const scav = createGameState(55, 1);
  scav.phase = PHASE_PREP;
  const batBefore = scav.players[0].battery;
  const batPickup = scav.pickups.find((p) => p.kind === PICKUP_BATTERY);
  const hamPickup = scav.pickups.find((p) => p.kind === PICKUP_HAMMER);
  const plankPickup = scav.pickups.find((p) => p.kind === PICKUP_PLANKS);
  const gunPickup = scav.pickups.find((p) => p.kind === PICKUP_GUN);
  assert.ok(batPickup && hamPickup && plankPickup && gunPickup);

  assert.equal(collectPickup(scav, scav.players[0], batPickup.id), true);
  assert.ok(scav.players[0].battery > batBefore);
  assert.equal(collectPickup(scav, scav.players[0], hamPickup.id), true);
  assert.equal(scav.inventory.hasHammer, true);
  assert.equal(collectPickup(scav, scav.players[0], plankPickup.id), true);
  assert.ok(scav.inventory.planks > 0);
  assert.equal(collectPickup(scav, scav.players[0], gunPickup.id), true);
  assert.equal(scav.inventory.hasGun, true);
  assert.equal(scav.inventory.ammo, 2);

  skipPrepPhase(scav);
  scav.players[0].flashlightOn = true;
  const b0 = scav.players[0].battery;
  for (let i = 0; i < 60; i++) stepSimulation(scav, input, FIXED_DT);
  assert.ok(scav.players[0].battery < b0);

  const m0 = scav.monsters[0];
  m0.active = true;
  m0.aiState = MSTATE_LURING;
  m0.peekingAtEntryId = 0;
  m0.x = 0;
  m0.z = 8.85;
  scav.players[0].x = 0;
  scav.players[0].z = 4.2;
  scav.players[0].yaw = Math.PI;
  scav.players[0].lookingAtEntryId = 0;
  scav.inventory.gunCooldown = 0;
  assert.equal(fireGun(scav), true);
  assert.equal(scav.inventory.ammo, 1);
  assert.equal(m0.aiState, MSTATE_RETREATING);
  assert.ok(scav.noisePings.some((p) => p.kind === 'gunshot'));

  // 6) CRITICAL WALL-CLIP INVARIANT: All 5 exterior monsters over 1,200 ticks (20s)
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

  // 7) Front Door Keypad (non-barricadable) + Rotatable/Stackable/Weighted Furniture + Fatigue + Ceiling Hatch
  const kpTest = createGameState(321, 1);
  kpTest.phase = PHASE_PLAYING;
  skipPrepPhase(kpTest);
  const fDoor = kpTest.entryPoints[0];
  assert.equal(fDoor.canBoard, false);
  assert.equal(fDoor.canFurnitureBarricade, false);

  const hallConsole = kpTest.furniture.find((f) => f.key === 'console_hall');
  hallConsole.x = fDoor.x;
  hallConsole.z = fDoor.z - 0.65;
  updateFurnitureBarricades(kpTest);
  assert.equal(fDoor.furnitureBarricaded, false);

  const sanity0 = kpTest.players[0].sanity;
  const wrongCode = kpTest.frontDoorCode === '0000' ? '1111' : '0000';
  assert.equal(submitKeypadCode(kpTest, wrongCode).ok, false);
  assert.ok(kpTest.players[0].sanity < sanity0);

  // Night 1 frontDoor starts locked -> first correct code unlocks, second re-locks
  assert.equal(submitKeypadCode(kpTest, kpTest.frontDoorCode).ok, true);
  assert.equal(fDoor.locked, false);
  assert.equal(submitKeypadCode(kpTest, kpTest.frontDoorCode).ok, true);
  assert.equal(fDoor.locked, true);
  assert.equal(isEntrySecured(fDoor), true);

  // Rotate & stack furniture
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
  assert.equal(extAfter.hd, extBefore.hw);

  assert.equal(toggleStackGrabbedFurniture(furnTest, furnTest.players[0]), true);
  assert.ok(topConsole.y > 0.5);
  assert.equal(topConsole.stackedOnId, baseTable.id);
  updateFurnitureBarricades(furnTest);
  assert.equal(backDoor.furnitureBarricaded, true);
  assert.ok(backDoor.furnitureReinforce >= baseTable.strength + topConsole.strength - 0.01);

  furnTest.players[0].stamina = 12;
  skipPrepPhase(furnTest);
  stepSimulation(furnTest, input, FIXED_DT);
  assert.equal(furnTest.players[0].tired, true);

  // Jump physics & Ceiling Attic Hatch bolt sequence
  const hTest = createGameState(88, 1);
  hTest.phase = PHASE_PLAYING;
  skipPrepPhase(hTest);
  const ch = hTest.ceilingHatch;
  const hp = hTest.players[0];
  hp.x = ch.x;
  hp.z = ch.z;
  assert.equal(tryEngageCeilingBolt(hTest, hp, ch.sequence[0]).ok, false);
  input.jumpJustPressed = true;
  stepSimulation(hTest, input, FIXED_DT);
  input.jumpJustPressed = false;
  assert.ok(hp.y > 0 && !hp.grounded);
  assert.equal(tryEngageCeilingBolt(hTest, hp, (ch.sequence[0] + 1) % 3).reset, true);
  assert.equal(tryEngageCeilingBolt(hTest, hp, ch.sequence[0]).ok, true);
  assert.equal(tryEngageCeilingBolt(hTest, hp, ch.sequence[1]).ok, true);
  assert.equal(tryEngageCeilingBolt(hTest, hp, ch.sequence[2]).locked, true);

  // 8) Scares, noise ping decay, open-door mimic breach, skipChoresPhase
  pushNoisePing(furnTest, furnTest.entryPoints[0].x, furnTest.entryPoints[0].z, 'knock');
  for (let i = 0; i < 60 * 5; i++) stepSimulation(furnTest, input, FIXED_DT);
  assert.equal(furnTest.noisePings.length, 0);

  triggerScare(scav, SCARE_CLOWN_BEHIND);
  assert.equal(scav.scareState.activeType, SCARE_CLOWN_BEHIND);
  triggerScare(scav, SCARE_ANTLERED_SLAM, { entryId: 2 });
  assert.equal(scav.entryPoints[2].cracked, true);

  const mimicTest = createGameState(99, 1);
  mimicTest.phase = PHASE_PLAYING;
  skipPrepPhase(mimicTest);
  mimicTest.entryPoints[0].peepMonsterVisible = MONSTER_NEIGHBOR;
  mimicTest.entryPoints[0].mimicPleaActive = true;
  assert.equal(attemptOpenEntry(mimicTest, 0).breached, true);
  assert.equal(mimicTest.phase, PHASE_LOSE);
  assert.equal(mimicTest.scareState.activeType, SCARE_OPENED_DOOR);

  const chTest = createGameState(12, 1);
  chTest.phase = PHASE_DELIVERY;
  assert.equal(skipChoresPhase(chTest), true);
  assert.equal(chTest.phase, PHASE_PREP);

  // 9) Multi-night progression (Night 1 -> 5 -> Win)
  const prog = createGameState(7, 1);
  prog.phase = PHASE_PLAYING;
  for (let night = 1; night <= 5; night++) {
    assert.equal(prog.nightNumber, night);
    skipPrepPhase(prog);
    if (night === 1) assert.equal(getActiveMimicCount(prog), 2);
    if (night === 2) assert.equal(getActiveMimicCount(prog), 3);
    if (night === 3) assert.equal(getActiveMimicCount(prog), 4);
    if (night >= 4) assert.equal(getActiveMimicCount(prog), 5);

    for (let i = 0; i < NIGHT_DURATION_SECONDS * 60 + 10; i++) {
      for (let j = 0; j < 7; j++) {
        prog.entryPoints[j].integrity = 100;
        prog.entryPoints[j].locked = true;
        prog.entryPoints[j].boards = 2;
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

  console.log("PASS: All DON'T LET THEM IN simulation invariants, Delivery->Dishes->Prep flow, room keys/deadlocks, furniture-disguise mimics, Switchboard trade-off, wall-clip fix, and STL integrity verified.");
}

runTest();
