// Pure Node headless smoke & invariant test for Lockdown Night simulation.
// Zero DOM, zero Three.js, zero Web Audio required.

import assert from 'node:assert/strict';
import {
  FIXED_DT,
  PHASE_PLAYING,
  PHASE_WIN,
  PHASE_LOSE,
  SCARE_CLOWN_BEHIND,
  SCARE_WENDIGO_SLAM,
  NIGHT_DURATION_SECONDS,
} from '../src/constants.js';
import { createGameState, createInputState, getClockLabel, isEntrySecured } from '../src/state.js';
import { stepSimulation } from '../src/simulation.js';
import { triggerScare } from '../src/scares.js';

function runTest() {
  const state = createGameState(42);
  const input = createInputState();
  state.phase = PHASE_PLAYING;

  assert.equal(state.players.length, 1);
  assert.equal(state.entryPoints.length, 8);
  assert.equal(state.monsters.length, 2);
  assert.equal(getClockLabel(0), '12:00 AM');
  assert.equal(getClockLabel(0.5), '3:00 AM');
  assert.equal(getClockLabel(1), '6:00 AM');

  // 1) Simulate player walking forward and turning
  const startZ = state.players[0].z;
  input.forward = true;
  for (let i = 0; i < 60; i++) {
    stepSimulation(state, input, FIXED_DT);
  }
  input.forward = false;
  assert.ok(state.players[0].z < startZ - 1.5, 'Player should move north when holding forward');
  assert.ok(state.audioQueue.count > 0, 'Footsteps/ambient audio events should enqueue');
  state.audioQueue.count = 0;

  // 2) Verify collision bounds keep player inside house
  input.left = true;
  for (let i = 0; i < 240; i++) {
    stepSimulation(state, input, FIXED_DT);
  }
  input.left = false;
  assert.ok(state.players[0].x > -7.5 && state.players[0].x < 7.5, 'Player must stay inside X wall bounds');
  assert.ok(state.players[0].z > -6.0 && state.players[0].z < 6.0, 'Player must stay inside Z wall bounds');

  // 3) Verify scare system triggers and decays cleanly
  triggerScare(state, SCARE_CLOWN_BEHIND);
  assert.equal(state.scareState.activeType, SCARE_CLOWN_BEHIND);
  assert.ok(state.cameraShake > 0.4, 'Scare should add camera shake');
  assert.ok(state.scareTelemetry.totalScaresTriggered >= 1, 'Scare counter increments');

  triggerScare(state, SCARE_WENDIGO_SLAM, { entryId: 2 });
  assert.equal(state.entryPoints[2].cracked, true, 'Wendigo slam should crack window');

  // 4) Verify securing entry point helper
  const door = state.entryPoints[0];
  assert.equal(isEntrySecured(door), false);
  door.locked = true;
  door.boards = 1;
  assert.equal(isEntrySecured(door), true);

  // 5) Fast-forward to dawn win state (keeping doors reinforced to test win branch)
  for (let i = 0; i < NIGHT_DURATION_SECONDS * 60 + 10; i++) {
    for (let j = 0; j < 7; j++) {
      state.entryPoints[j].integrity = 100;
      state.entryPoints[j].locked = true;
      state.entryPoints[j].boards = 2;
    }
    state.audioQueue.count = 0;
    stepSimulation(state, input, FIXED_DT);
    if (state.phase === PHASE_WIN || state.phase === PHASE_LOSE) break;
  }
  assert.equal(state.phase, PHASE_WIN, 'Surviving until 6:00 AM should trigger win state');

  console.log('PASS: All simulation invariants verified.');
}

runTest();
