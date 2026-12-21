// Pure Node headless smoke & invariant test for "DON'T LET THEM IN" simulation
// Covers: monster exterior wall-clipping invariant, PHASE_CHORES + SMS trigger,
// supply scavenge/gun mechanics, faster clock BPM escalation, furniture barricades,
// minimap noise pings, Nights 1-5 progression, and binary STL validation.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  FIXED_DT,
  PHASE_PLAYING,
  PHASE_CHORES,
  PHASE_PREP,
  PHASE_NIGHT_CLEAR,
  PHASE_WIN,
  PHASE_LOSE,
  SCARE_CLOWN_BEHIND,
  SCARE_ANTLERED_SLAM,
  SCARE_OPENED_DOOR,
  MONSTER_COUNT,
  MONSTER_NEIGHBOR,
  MSTATE_LURING,
  MSTATE_RETREATING,
  NIGHT_DURATION_SECONDS,
  PICKUP_BATTERY,
  PICKUP_HAMMER,
  PICKUP_PLANKS,
  PICKUP_GUN,
} from '../src/constants.js';
import {
  ROOMS,
  MOVEABLE_FURNITURE_DEFS,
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
  pushNoisePing,
  getFurnitureHalfExtents,
} from '../src/state.js';
import {
  stepSimulation,
  startNextNight,
  attemptOpenEntry,
  skipPrepPhase,
  skipChoresPhase,
  triggerPhoneAlertAndStartPrep,
  collectPickup,
  fireGun,
  computeClockBpm,
  toggleGrabFurniture,
  updateFurnitureBarricades,
  submitKeypadCode,
  rotateGrabbedFurniture,
  toggleStackGrabbedFurniture,
  tryEngageCeilingBolt,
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

  const state = createGameState(42, 1);
  const input = createInputState();

  // 1) Pre-stage Mum's Chores -> Randomized SMS Alert -> 60s Lockdown Prep
  state.phase = PHASE_CHORES;
  assert.equal(state.chores.length, 3, 'Must define 3 interactive chores');
  assert.ok(state.choreTextTimer >= 18 && state.choreTextTimer <= 42, 'Randomized SMS timer must be 18-42s');
  assert.equal(getClockLabel(0, false, 0, 60, true), '2:56 AM');
  const choresBpm = computeClockBpm(state);
  assert.equal(choresBpm, 52, 'Chores phase metronome must be slow/eerie (~52 BPM)');

  // Trigger phone alert and transition to PHASE_PREP
  triggerPhoneAlertAndStartPrep(state);
  assert.equal(state.phase, PHASE_PREP);
  assert.equal(state.prepActive, true);
  assert.equal(state.phoneAlert.active, true);
  assert.ok(state.phoneAlert.text.length > 10, 'Phone alert must contain urgent SMS text');

  const prepStartBpm = computeClockBpm(state);
  assert.ok(prepStartBpm >= 84 && prepStartBpm <= 86, `Prep start BPM expected ~85, got ${prepStartBpm}`);

  // Fast-forward near end of 60s lockdown countdown
  state.prepTimer = 1.0;
  const prepEndBpm = computeClockBpm(state);
  assert.ok(prepEndBpm >= 145, `Prep end BPM expected ~150, got ${prepEndBpm}`);

  // Skip into active storm night
  assert.equal(skipPrepPhase(state), true);
  assert.equal(state.phase, PHASE_PLAYING);
  assert.equal(state.prepActive, false);
  assert.equal(getClockLabel(0, false), '3:14 AM');
  assert.equal(getClockLabel(1, false), '6:00 AM');
  assert.equal(state.monsters.length, MONSTER_COUNT);
  assert.equal(MONSTER_COUNT, 5);
  assert.equal(getActiveMimicCount(state), 2);

  // Active night BPM escalates with threat/low battery
  const playLowBpm = computeClockBpm(state);
  assert.ok(playLowBpm >= 95, `Active night baseline BPM expected >= 95, got ${playLowBpm}`);
  state.threatLevel = 0.9;
  state.nightProgress = 0.85;
  state.players[0].battery = 10;
  const playHighBpm = computeClockBpm(state);
  assert.ok(playHighBpm > playLowBpm + 40, `Expected aggressive BPM escalation (${playLowBpm} -> ${playHighBpm})`);

  // 2) Floor-plan layout invariants + exterior hatch safety check
  assert.equal(MOVEABLE_FURNITURE_DEFS.length, 8);
  assert.equal(state.furniture.length, 8);
  for (const room of ROOMS) {
    assert.ok(typeof room.short === 'string' && room.short.length > 0);
  }
  for (const ep of state.entryPoints) {
    assert.equal(
      isInsideHouseInterior(ep.outsideX, ep.outsideZ),
      false,
      `Entry ${ep.key} outside approach point (${ep.outsideX}, ${ep.outsideZ}) must be outside house walls!`
    );
  }

  // 3) Supply Scavenge & Gun Mechanics
  const scav = createGameState(55, 1);
  scav.phase = PHASE_PREP;
  const batBefore = scav.players[0].battery;
  const batPickup = scav.pickups.find((p) => p.kind === PICKUP_BATTERY);
  const hamPickup = scav.pickups.find((p) => p.kind === PICKUP_HAMMER);
  const plankPickup = scav.pickups.find((p) => p.kind === PICKUP_PLANKS);
  const gunPickup = scav.pickups.find((p) => p.kind === PICKUP_GUN);
  assert.ok(batPickup && hamPickup && plankPickup && gunPickup);

  assert.equal(collectPickup(scav, scav.players[0], batPickup.id), true);
  assert.ok(scav.players[0].battery > batBefore, 'Battery pickup must refill flashlight');
  assert.equal(scav.inventory.hasHammer, false);
  assert.equal(collectPickup(scav, scav.players[0], hamPickup.id), true);
  assert.equal(scav.inventory.hasHammer, true);
  assert.ok(scav.inventory.nails > 0);
  assert.equal(collectPickup(scav, scav.players[0], plankPickup.id), true);
  assert.ok(scav.inventory.planks > 0);
  assert.equal(collectPickup(scav, scav.players[0], gunPickup.id), true);
  assert.equal(scav.inventory.hasGun, true);
  assert.equal(scav.inventory.ammo, 2);

  // Flashlight drains battery during play
  skipPrepPhase(scav);
  scav.players[0].flashlightOn = true;
  const b0 = scav.players[0].battery;
  for (let i = 0; i < 60; i++) stepSimulation(scav, input, FIXED_DT);
  assert.ok(scav.players[0].battery < b0, 'Flashlight must drain battery over time');

  // Firing gun consumes ammo, creates gunshot noise ping, and staggers peeking mimic
  const m0 = scav.monsters[0];
  m0.active = true;
  m0.aiState = MSTATE_LURING;
  m0.peekingAtEntryId = 0;
  m0.x = 0;
  m0.z = 8.85;
  scav.players[0].x = 0;
  scav.players[0].z = 4.2;
  scav.players[0].yaw = Math.PI; // looking south toward front door
  scav.players[0].lookingAtEntryId = 0;
  scav.inventory.gunCooldown = 0;
  const fired = fireGun(scav);
  assert.equal(fired, true, 'Gun should fire when loaded');
  assert.equal(scav.inventory.ammo, 1, 'Firing gun must consume 1 shell');
  assert.equal(m0.aiState, MSTATE_RETREATING, 'Blasted mimic must stagger and retreat');
  assert.ok(scav.noisePings.some((p) => p.kind === 'gunshot'), 'Gunshot must emit noise ping');

  // 4) CRITICAL WALL-CLIP INVARIANT: All 5 active monsters over 1,200 ticks (20s)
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
      if (m.breachedEntryId >= 0) continue;
      assert.equal(
        isInsideHouseInterior(m.x, m.z),
        false,
        `Wall clip! Monster ${m.name} entered house interior at (${m.x.toFixed(2)}, ${m.z.toFixed(2)}) on tick ${tick}`
      );
    }
  }

  // 5) Movement & collision bounds
  const moveTest = createGameState(42, 1);
  moveTest.phase = PHASE_PLAYING;
  skipPrepPhase(moveTest);
  const startZ = moveTest.players[0].z;
  input.forward = true;
  for (let i = 0; i < 60; i++) stepSimulation(moveTest, input, FIXED_DT);
  input.forward = false;
  assert.ok(moveTest.players[0].z < startZ - 1.5);
  assert.ok(moveTest.audioQueue.count > 0);
  moveTest.audioQueue.count = 0;

  // 6) Front Door Keypad (non-barricadable) + Rotatable/Stackable/Weighted Furniture + Fatigue + Ceiling Hatch
  const kpTest = createGameState(321, 1);
  kpTest.phase = PHASE_PLAYING;
  skipPrepPhase(kpTest);
  const fDoor = kpTest.entryPoints[0];
  assert.equal(fDoor.canBoard, false, 'Front door must NOT be boardable');
  assert.equal(fDoor.canFurnitureBarricade, false, 'Front door must NOT be furniture-barricadable');
  assert.match(kpTest.frontDoorCode, /^[0-9]{4}$/, 'Front door code must be 4 digits');

  // Verify placing furniture against front door does NOT barricade it
  const hallConsole = kpTest.furniture.find((f) => f.key === 'console_hall');
  hallConsole.x = fDoor.x;
  hallConsole.z = fDoor.z - 0.65;
  updateFurnitureBarricades(kpTest);
  assert.equal(fDoor.furnitureBarricaded, false, 'Furniture must not barricade keypad-only front door');

  // Wrong keypad code triggers noise ping, threat bump, and sanity penalty
  const sanity0 = kpTest.players[0].sanity;
  const threat0 = kpTest.threatLevel;
  const wrongCode = kpTest.frontDoorCode === '0000' ? '1111' : '0000';
  const badRes = submitKeypadCode(kpTest, wrongCode);
  assert.equal(badRes.ok, false);
  assert.ok(kpTest.players[0].sanity < sanity0, 'Wrong keypad code must cost sanity');
  assert.ok(kpTest.threatLevel > threat0, 'Wrong keypad code must bump threat');
  assert.ok(kpTest.noisePings.length > 0, 'Wrong keypad code must emit noise ping');

  // Correct keypad code locks/secures front door
  const okRes = submitKeypadCode(kpTest, kpTest.frontDoorCode);
  assert.equal(okRes.ok, true);
  assert.equal(fDoor.locked, true);
  assert.equal(isEntrySecured(fDoor), true);

  // Moveable furniture grab, rotate (AABB swap), stack (y elevation + combined reinforce), and barricade back door
  const furnTest = createGameState(123, 1);
  furnTest.phase = PHASE_PLAYING;
  const frontDoor = furnTest.entryPoints[0];
  const backDoor = furnTest.entryPoints[1];
  const baseTable = furnTest.furniture.find((f) => f.key === 'kitchen_table');
  const topConsole = furnTest.furniture.find((f) => f.key === 'console_hall');
  assert.ok(baseTable && topConsole);

  // Place table near back door & verify barricade works on non-keypad door
  baseTable.x = backDoor.x;
  baseTable.z = backDoor.z + 0.85;
  topConsole.x = baseTable.x + 1.45;
  topConsole.z = baseTable.z + 0.15;
  furnTest.players[0].grabbedFurnitureId = topConsole.id;
  topConsole.grabbedBy = 0;

  // Test rotation swaps half-extents
  const extBefore = getFurnitureHalfExtents(topConsole);
  assert.equal(rotateGrabbedFurniture(furnTest, furnTest.players[0], 1), true);
  const extAfter = getFurnitureHalfExtents(topConsole);
  assert.equal(extAfter.hw, extBefore.hd, '90deg rotation must swap hw/hd');
  assert.equal(extAfter.hd, extBefore.hw, '90deg rotation must swap hd/hw');

  // Test stacking elevates y and combines strength reinforce bonus on back door
  assert.equal(toggleStackGrabbedFurniture(furnTest, furnTest.players[0]), true);
  assert.ok(topConsole.y > 0.5, 'Stacked furniture must have y elevation > 0');
  assert.equal(topConsole.stackedOnId, baseTable.id);
  updateFurnitureBarricades(furnTest);
  assert.equal(backDoor.furnitureBarricaded, true);
  assert.ok(backDoor.furnitureReinforce >= baseTable.strength + topConsole.strength - 0.01, 'Stacked pieces combine strength');

  // Test fatigue/tired state on stamina drain
  furnTest.players[0].stamina = 12;
  skipPrepPhase(furnTest);
  stepSimulation(furnTest, input, FIXED_DT);
  assert.equal(furnTest.players[0].tired, true, 'Low stamina must set tired=true');

  // Test jump physics & Ceiling Attic Hatch bolt sequence
  const hTest = createGameState(88, 1);
  hTest.phase = PHASE_PLAYING;
  skipPrepPhase(hTest);
  const ch = hTest.ceilingHatch;
  const hp = hTest.players[0];
  hp.x = ch.x;
  hp.z = ch.z;

  // Must be airborne to engage bolts
  assert.equal(tryEngageCeilingBolt(hTest, hp, ch.sequence[0]).ok, false);

  // Trigger jump via Space input
  input.jumpJustPressed = true;
  stepSimulation(hTest, input, FIXED_DT);
  input.jumpJustPressed = false;
  assert.ok(hp.y > 0 && !hp.grounded, 'Space must jump player airborne');

  // Wrong bolt resets sequence
  const wrongBolt = (ch.sequence[0] + 1) % 3;
  assert.equal(tryEngageCeilingBolt(hTest, hp, wrongBolt).reset, true);
  assert.equal(ch.step, 0);

  // Exact 3-bolt sequence while airborne locks ceiling hatch
  assert.equal(tryEngageCeilingBolt(hTest, hp, ch.sequence[0]).ok, true);
  assert.equal(tryEngageCeilingBolt(hTest, hp, ch.sequence[1]).ok, true);
  const finalBolt = tryEngageCeilingBolt(hTest, hp, ch.sequence[2]);
  assert.equal(finalBolt.locked, true);
  assert.equal(ch.locked, true);

  // Mimic slam physically shoves light furniture inward away from window
  const shoveTest = createGameState(444, 1);
  shoveTest.phase = PHASE_PLAYING;
  skipPrepPhase(shoveTest);
  const win = shoveTest.entryPoints[2]; // living_window (nx=-1, nz=0)
  const coffeeTableShove = shoveTest.furniture.find((f) => f.key === 'coffee_table');
  if (coffeeTableShove) { coffeeTableShove.x = -3.8; coffeeTableShove.z = 4.6; }
  const lightChair = shoveTest.furniture.find((f) => f.key === 'armchair');
  lightChair.x = win.x + 0.7;
  lightChair.z = win.z;
  updateFurnitureBarricades(shoveTest);
  assert.equal(win.furnitureBarricaded, true);
  const oldChairX = lightChair.x;
  const m = shoveTest.monsters[0];
  m.active = true;
  m.aiState = 4; // MSTATE_ATTACKING
  m.targetEntryId = win.id;
  m.attackCooldown = 0;
  m.stateTimer = 5;
  stepSimulation(shoveTest, input, FIXED_DT);
  assert.ok(lightChair.x > oldChairX + 0.5, `Light furniture should get shoved inward by mimic slam (${oldChairX.toFixed(2)} -> ${lightChair.x.toFixed(2)})`);

  // 7) Noise ping decay
  pushNoisePing(furnTest, frontDoor.x, frontDoor.z, 'knock');
  assert.equal(furnTest.noisePings.length, 1);
  for (let i = 0; i < 60 * 5; i++) stepSimulation(furnTest, input, FIXED_DT);
  assert.equal(furnTest.noisePings.length, 0);

  // 8) Scares & exterior safety
  triggerScare(moveTest, SCARE_CLOWN_BEHIND);
  assert.equal(moveTest.scareState.activeType, SCARE_CLOWN_BEHIND);
  triggerScare(moveTest, SCARE_ANTLERED_SLAM, { entryId: 2 });
  assert.equal(moveTest.entryPoints[2].cracked, true);

  // 9) Open door while mimic knocking -> instant breach
  const mimicTest = createGameState(99, 1);
  mimicTest.phase = PHASE_PLAYING;
  skipPrepPhase(mimicTest);
  const mFrontDoor = mimicTest.entryPoints[0];
  mFrontDoor.peepMonsterVisible = MONSTER_NEIGHBOR;
  mFrontDoor.mimicPleaActive = true;
  mFrontDoor.mimicPleaText = "It's me, I forgot my keys!";
  const res = attemptOpenEntry(mimicTest, 0);
  assert.equal(res.breached, true);
  assert.equal(mimicTest.phase, PHASE_LOSE);
  assert.equal(mimicTest.scareState.activeType, SCARE_OPENED_DOOR);

  // 10) skipChoresPhase smoke check
  const chTest = createGameState(12, 1);
  chTest.phase = PHASE_CHORES;
  assert.equal(skipChoresPhase(chTest), true);
  assert.equal(chTest.phase, PHASE_PREP);

  // 11) Multi-night progression (Night 1 -> 5 -> Win)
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
      assert.equal(prog.phase, PHASE_NIGHT_CLEAR, `Night ${night} should advance to PHASE_NIGHT_CLEAR`);
      startNextNight(prog);
    } else {
      assert.equal(prog.phase, PHASE_WIN, 'Surviving Night 5 should reach PHASE_WIN');
    }
  }

  console.log('PASS: All DON\'T LET THEM IN simulation invariants, wall-clip fix, chores/SMS, pickups/gun, BPM curve, and STL asset verified.');
}

runTest();
