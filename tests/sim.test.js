// Pure Node headless smoke & invariant test for "DON'T LET THEM IN" simulation
// plus binary STL asset validation for assets/shadow_intruder.stl.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  FIXED_DT,
  PHASE_PLAYING,
  PHASE_NIGHT_CLEAR,
  PHASE_WIN,
  PHASE_LOSE,
  SCARE_CLOWN_BEHIND,
  SCARE_ANTLERED_SLAM,
  SCARE_OPENED_DOOR,
  MONSTER_COUNT,
  MONSTER_NEIGHBOR,
  NIGHT_DURATION_SECONDS,
} from '../src/constants.js';
import {
  ROOMS,
  MOVEABLE_FURNITURE_DEFS,
} from '../src/houseLayout.js';
import {
  createGameState,
  createInputState,
  getClockLabel,
  getActiveMimicCount,
  isEntrySecured,
  pushNoisePing,
} from '../src/state.js';
import {
  stepSimulation,
  startNextNight,
  attemptOpenEntry,
  skipPrepPhase,
  toggleGrabFurniture,
  updateFurnitureBarricades,
} from '../src/simulation.js';
import { triggerScare } from '../src/scares.js';

function verifyShadowSTLAsset() {
  const stlPath = new URL('../assets/shadow_intruder.stl', import.meta.url);
  const buf = fs.readFileSync(stlPath);
  assert.ok(buf.length > 84, 'STL file must be larger than 84-byte binary header');
  const triCount = buf.readUInt32LE(80);
  assert.equal(84 + triCount * 50, buf.length, 'Binary STL byte length must match triangle count');
  assert.equal(triCount, 40000, 'Shadow Intruder STL should have 40,000 triangles');

  // Verify rotated height (old Z span) is taller than width (old X span)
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

function runTest() {
  verifyShadowSTLAsset();

  const state = createGameState(42, 1);
  const input = createInputState();
  state.phase = PHASE_PLAYING;

  // 1) Prep phase, clock, and roster invariants
  assert.equal(state.nightNumber, 1);
  assert.equal(state.prepActive, true, 'Night must start in planning/prep phase');
  assert.equal(getClockLabel(0, true, state.prepTimer, state.prepDuration), '3:00 AM');
  assert.equal(getClockLabel(0, false), '3:14 AM');
  assert.equal(getClockLabel(1, false), '6:00 AM');
  assert.equal(state.monsters.length, MONSTER_COUNT);
  assert.equal(MONSTER_COUNT, 5, 'Must have 5 distinct mimic entity archetypes');
  assert.equal(getActiveMimicCount(state), 2, 'Night 1 starts with Eyeless + Neighbor Mimic active');

  // Floor-plan layout invariants
  assert.equal(MOVEABLE_FURNITURE_DEFS.length, 8, 'Must have 8 moveable furniture pieces');
  assert.equal(state.furniture.length, 8);
  for (const room of ROOMS) {
    assert.ok(typeof room.short === 'string' && room.short.length > 0, `Room ${room.name} must define a short minimap label`);
  }

  // Prep countdown & skip transition
  const initialPrep = state.prepTimer;
  for (let i = 0; i < 60; i++) stepSimulation(state, input, FIXED_DT);
  assert.ok(state.prepTimer < initialPrep - 0.9, 'Prep timer must count down during play');
  assert.equal(skipPrepPhase(state), true, 'skipPrepPhase should end prep phase');
  assert.equal(state.prepActive, false);
  assert.equal(skipPrepPhase(state), false, 'skipPrepPhase should be no-op once storm started');

  // 2) Movement & collision bounds
  const startZ = state.players[0].z;
  input.forward = true;
  for (let i = 0; i < 60; i++) stepSimulation(state, input, FIXED_DT);
  input.forward = false;
  assert.ok(state.players[0].z < startZ - 1.5, 'Player moves north when holding forward');
  assert.ok(state.audioQueue.count > 0, 'Audio events enqueue');
  state.audioQueue.count = 0;

  input.left = true;
  for (let i = 0; i < 240; i++) stepSimulation(state, input, FIXED_DT);
  input.left = false;
  assert.ok(state.players[0].x > -7.5 && state.players[0].x < 7.5);
  assert.ok(state.players[0].z > -6.0 && state.players[0].z < 6.0);

  // 3) Moveable furniture grab, move, bounds clamping, and entry barricade detection
  const furnTest = createGameState(123, 1);
  furnTest.phase = PHASE_PLAYING;
  const frontDoor = furnTest.entryPoints[0];
  const hallConsole = furnTest.furniture.find((f) => f.key === 'console_hall');
  assert.ok(hallConsole, 'Expected hallway console in moveable furniture');
  furnTest.players[0].x = hallConsole.x;
  furnTest.players[0].z = hallConsole.z + 1.0;
  furnTest.players[0].yaw = 0;
  furnTest.players[0].lookingAtFurnitureId = furnTest.furniture.indexOf(hallConsole);
  assert.equal(toggleGrabFurniture(furnTest, furnTest.players[0]), true, 'Should grab nearby furniture');
  assert.equal(furnTest.players[0].grabbedFurnitureId, furnTest.furniture.indexOf(hallConsole));
  assert.equal(toggleGrabFurniture(furnTest, furnTest.players[0]), true, 'Should release grabbed furniture');
  assert.equal(furnTest.players[0].grabbedFurnitureId, -1);

  // Place console right against front door and confirm barricade flag updates
  hallConsole.x = frontDoor.x;
  hallConsole.z = frontDoor.z - 0.65;
  updateFurnitureBarricades(furnTest);
  assert.equal(frontDoor.furnitureBarricaded, true, 'Furniture placed near front door must barricade it');
  assert.ok(frontDoor.furnitureReinforce >= hallConsole.mass);
  assert.equal(isEntrySecured(frontDoor), true, 'Furniture-barricaded entry counts as secured');

  // 4) Noise ping decay for minimap
  pushNoisePing(furnTest, frontDoor.x, frontDoor.z, 'knock');
  assert.equal(furnTest.noisePings.length, 1);
  for (let i = 0; i < 60 * 5; i++) stepSimulation(furnTest, input, FIXED_DT);
  assert.equal(furnTest.noisePings.length, 0, 'Noise pings must decay after maxAge');

  // 5) Input-driven jump scares
  triggerScare(state, SCARE_CLOWN_BEHIND);
  assert.equal(state.scareState.activeType, SCARE_CLOWN_BEHIND);
  assert.ok(state.cameraShake > 0.4);
  triggerScare(state, SCARE_ANTLERED_SLAM, { entryId: 2 });
  assert.equal(state.entryPoints[2].cracked, true);

  // 6) Entry securing helper
  const door = state.entryPoints[0];
  door.furnitureBarricaded = false;
  assert.equal(isEntrySecured(door), false);
  door.locked = true;
  door.boards = 1;
  assert.equal(isEntrySecured(door), true);

  // 7) Opening door while mimic is knocking triggers instant breach jump scare
  const mimicTest = createGameState(99, 1);
  mimicTest.phase = PHASE_PLAYING;
  skipPrepPhase(mimicTest);
  const mFrontDoor = mimicTest.entryPoints[0];
  mFrontDoor.peepMonsterVisible = MONSTER_NEIGHBOR;
  mFrontDoor.mimicPleaActive = true;
  mFrontDoor.mimicPleaText = "It's me, I forgot my keys!";
  const res = attemptOpenEntry(mimicTest, 0);
  assert.equal(res.breached, true, 'Opening door to mimic must breach immediately');
  assert.equal(mimicTest.phase, PHASE_LOSE);
  assert.equal(mimicTest.scareState.activeType, SCARE_OPENED_DOOR);
  assert.equal(mimicTest.doorsOpenedUnsafe, 1);

  // 8) Multi-night progression (Night 1 -> 2 -> 3 -> 4 -> 5 -> Win)
  const prog = createGameState(7, 1);
  prog.phase = PHASE_PLAYING;
  for (let night = 1; night <= 5; night++) {
    assert.equal(prog.nightNumber, night);
    assert.equal(prog.prepActive, true, `Night ${night} should start in prep phase`);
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

  console.log('PASS: All DON\'T LET THEM IN simulation invariants, prep phase, furniture barricades, minimap pings, and STL asset verified.');
}

runTest();
