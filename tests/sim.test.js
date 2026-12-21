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
  createGameState,
  createInputState,
  getClockLabel,
  getActiveMimicCount,
  isEntrySecured,
} from '../src/state.js';
import { stepSimulation, startNextNight, attemptOpenEntry } from '../src/simulation.js';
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

  // 1) Start time & roster invariants
  assert.equal(state.nightNumber, 1);
  assert.equal(getClockLabel(0), '3:14 AM');
  assert.equal(getClockLabel(1), '6:00 AM');
  assert.equal(state.monsters.length, MONSTER_COUNT);
  assert.equal(MONSTER_COUNT, 5, 'Must have 5 distinct mimic entity archetypes');
  assert.equal(getActiveMimicCount(state), 2, 'Night 1 starts with Eyeless + Neighbor Mimic active');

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

  // 3) Input-driven jump scares
  triggerScare(state, SCARE_CLOWN_BEHIND);
  assert.equal(state.scareState.activeType, SCARE_CLOWN_BEHIND);
  assert.ok(state.cameraShake > 0.4);
  triggerScare(state, SCARE_ANTLERED_SLAM, { entryId: 2 });
  assert.equal(state.entryPoints[2].cracked, true);

  // 4) Entry securing helper
  const door = state.entryPoints[0];
  assert.equal(isEntrySecured(door), false);
  door.locked = true;
  door.boards = 1;
  assert.equal(isEntrySecured(door), true);

  // 5) Opening door while mimic is knocking triggers instant breach jump scare
  const mimicTest = createGameState(99, 1);
  mimicTest.phase = PHASE_PLAYING;
  const frontDoor = mimicTest.entryPoints[0];
  frontDoor.peepMonsterVisible = MONSTER_NEIGHBOR;
  frontDoor.mimicPleaActive = true;
  frontDoor.mimicPleaText = "It's me, I forgot my keys!";
  const res = attemptOpenEntry(mimicTest, 0);
  assert.equal(res.breached, true, 'Opening door to mimic must breach immediately');
  assert.equal(mimicTest.phase, PHASE_LOSE);
  assert.equal(mimicTest.scareState.activeType, SCARE_OPENED_DOOR);
  assert.equal(mimicTest.doorsOpenedUnsafe, 1);

  // 6) Multi-night progression (Night 1 -> 2 -> 3 -> 4 -> 5 -> Win)
  const prog = createGameState(7, 1);
  prog.phase = PHASE_PLAYING;
  for (let night = 1; night <= 5; night++) {
    assert.equal(prog.nightNumber, night);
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

  console.log('PASS: All DON\'T LET THEM IN simulation invariants and STL asset verified.');
}

runTest();
