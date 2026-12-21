// Pure fixed-timestep simulation logic.
// Zero DOM, zero Three.js, zero Web Audio imports — runs cleanly in both browser and Node tests.

import {
  PHASE_PLAYING,
  PHASE_WIN,
  PHASE_LOSE,
  CAM_FIRST_PERSON,
  CAM_OVER_SHOULDER,
  NIGHT_DURATION_SECONDS,
  PLAYER_RADIUS,
  PLAYER_WALK_SPEED,
  PLAYER_SPRINT_SPEED,
  PLAYER_MAX_STAMINA,
  PLAYER_STAMINA_DRAIN,
  PLAYER_STAMINA_REGEN,
  INTERACT_RANGE,
  ENTRY_DOOR,
  ENTRY_WINDOW,
  ENTRY_HATCH,
  ENTRY_BREAKER,
  MSTATE_STALKING,
  MSTATE_APPROACHING,
  MSTATE_PEEKING,
  MSTATE_ATTACKING,
  MSTATE_RETREATING,
  MONSTER_CLOWN,
  SCARE_BREACH_KILL,
  AUDIO_LOCK,
  AUDIO_BARRICADE,
  AUDIO_SHUTTER,
  AUDIO_BREAKER_TRIP,
  AUDIO_BREAKER_ON,
  AUDIO_KNOCK,
  AUDIO_SCRAPE,
  AUDIO_CREAK,
  AUDIO_FOOTSTEP,
  AUDIO_GLASS_CRACK,
  AUDIO_BREACH,
  AUDIO_WIN_DAWN,
  AUDIO_PEEP,
} from './constants.js';
import {
  WALL_SEGMENTS,
  FURNITURE,
  YARD_WAYPOINTS,
  HOUSE_MIN_X,
  HOUSE_MAX_X,
  HOUSE_MIN_Z,
  HOUSE_MAX_Z,
  findRoomName,
} from './houseLayout.js';
import { nextRandom, randRange } from './rng.js';
import {
  pushAudioEvent,
  getEntrySecurityScore,
  computeStereoPan,
} from './state.js';
import { updateScareSystem, triggerScare } from './scares.js';

function setStatusMessage(state, text, duration = 2.6) {
  state.statusMessage = text;
  state.statusMessageTimer = duration;
}

function circleIntersectsAABB(cx, cz, r, minX, maxX, minZ, maxZ) {
  const nearestX = Math.max(minX, Math.min(cx, maxX));
  const nearestZ = Math.max(minZ, Math.min(cz, maxZ));
  const dx = cx - nearestX;
  const dz = cz - nearestZ;
  return dx * dx + dz * dz < r * r;
}

function collidesWithWorld(x, z, r) {
  // Keep player safely inside house walls (and porch bounds if needed)
  if (
    x < HOUSE_MIN_X + r + 0.1 ||
    x > HOUSE_MAX_X - r - 0.1 ||
    z < HOUSE_MIN_Z + r + 0.1 ||
    z > HOUSE_MAX_Z - r - 0.1
  ) {
    return true;
  }

  for (let i = 0; i < WALL_SEGMENTS.length; i++) {
    const w = WALL_SEGMENTS[i];
    if (circleIntersectsAABB(x, z, r, w.minX, w.maxX, w.minZ, w.maxZ)) {
      return true;
    }
  }

  for (let i = 0; i < FURNITURE.length; i++) {
    const f = FURNITURE[i];
    if (!f.collide) continue;
    const hw = f.w * 0.5;
    const hd = f.d * 0.5;
    if (circleIntersectsAABB(x, z, r, f.x - hw, f.x + hw, f.z - hd, f.z + hd)) {
      return true;
    }
  }

  return false;
}

function findLookedAtEntry(state, player) {
  const fx = -Math.sin(player.yaw);
  const fz = -Math.cos(player.yaw);
  let bestId = -1;
  let bestScore = -999;

  for (let i = 0; i < state.entryPoints.length; i++) {
    const e = state.entryPoints[i];
    const dx = e.x - player.x;
    const dz = e.z - player.z;
    const dist = Math.hypot(dx, dz);
    if (dist > INTERACT_RANGE) continue;
    const dot = (dx * fx + dz * fz) / (dist || 1);
    // Allow slightly looser angle when looking down at basement hatch
    const minDot = e.kind === ENTRY_HATCH ? 0.35 : 0.58;
    if (dot < minDot) continue;
    const score = dot * 2.0 - dist * 0.35;
    if (score > bestScore) {
      bestScore = score;
      bestId = e.id;
    }
  }
  return bestId;
}

function getInteractDuration(entry) {
  if (entry.kind === ENTRY_BREAKER) return 0.7;
  if (entry.kind === ENTRY_WINDOW) {
    return entry.shuttersClosed ? 1.15 : 0.65;
  }
  return entry.locked ? 1.2 : 0.75;
}

export function getInteractPrompt(entry) {
  if (!entry) return '';
  if (entry.kind === ENTRY_BREAKER) {
    return entry.powerOn ? 'Power Online' : 'Hold [E] Restore Breaker Power';
  }
  if (entry.kind === ENTRY_WINDOW) {
    if (!entry.shuttersClosed) return `Hold [E] Close ${entry.label} Shutters`;
    if (entry.boards < entry.maxBoards) {
      return `Hold [E] Board Up (${entry.boards}/${entry.maxBoards})`;
    }
    if (entry.integrity < 95) return `Hold [E] Reinforce ${entry.label}`;
    return `${entry.label} Secured`;
  }
  if (entry.kind === ENTRY_HATCH) {
    if (!entry.locked) return 'Hold [E] Latch Basement Hatch';
    if (entry.boards < entry.maxBoards) {
      return `Hold [E] Bar Hatch (${entry.boards}/${entry.maxBoards})`;
    }
    if (entry.integrity < 95) return 'Hold [E] Reinforce Hatch';
    return 'Basement Hatch Secured';
  }
  // Door
  if (!entry.locked) return `Hold [E] Lock ${entry.label}`;
  if (entry.boards < entry.maxBoards) {
    return `Hold [E] Barricade ${entry.label} (${entry.boards}/${entry.maxBoards})`;
  }
  if (entry.integrity < 95) return `Hold [E] Reinforce ${entry.label}`;
  return `${entry.label} Secured`;
}

function completeEntryInteraction(state, player, entry) {
  const pan = computeStereoPan(player, entry.x, entry.z);

  if (entry.kind === ENTRY_BREAKER) {
    if (!entry.powerOn) {
      entry.powerOn = true;
      state.powerOn = true;
      state.breakerTripTimer = randRange(state.rng, 32, 54);
      setStatusMessage(state, 'Power restored. Lights back online.');
      pushAudioEvent(state, AUDIO_BREAKER_ON, pan, 0.9, 1.0);
    }
    return;
  }

  if (entry.kind === ENTRY_WINDOW) {
    if (!entry.shuttersClosed) {
      entry.shuttersClosed = true;
      setStatusMessage(state, `${entry.label} shutters closed.`);
      pushAudioEvent(state, AUDIO_SHUTTER, pan, 0.85, 1.0);
    } else if (entry.boards < entry.maxBoards) {
      entry.boards++;
      entry.integrity = Math.min(100, entry.integrity + 18);
      entry.cracked = false;
      setStatusMessage(state, `${entry.label} boarded (${entry.boards}/${entry.maxBoards}).`);
      pushAudioEvent(state, AUDIO_BARRICADE, pan, 0.92, randRange(state.rng, 0.92, 1.08));
    } else if (entry.integrity < 100) {
      entry.integrity = 100;
      entry.cracked = false;
      setStatusMessage(state, `${entry.label} reinforced.`);
      pushAudioEvent(state, AUDIO_BARRICADE, pan, 0.8, 1.06);
    }
  } else {
    // Door or Basement Hatch
    if (!entry.locked) {
      entry.locked = true;
      setStatusMessage(state, `${entry.label} locked.`);
      pushAudioEvent(state, AUDIO_LOCK, pan, 0.88, 1.0);
    } else if (entry.boards < entry.maxBoards) {
      entry.boards++;
      entry.integrity = Math.min(100, entry.integrity + 18);
      setStatusMessage(state, `${entry.label} barricaded (${entry.boards}/${entry.maxBoards}).`);
      pushAudioEvent(state, AUDIO_BARRICADE, pan, 0.92, randRange(state.rng, 0.9, 1.05));
    } else if (entry.integrity < 100) {
      entry.integrity = 100;
      setStatusMessage(state, `${entry.label} reinforced.`);
      pushAudioEvent(state, AUDIO_BARRICADE, pan, 0.8, 1.08);
    }
  }

  // Track repeated compulsive door checks for jump-scare telemetry
  if (state.simTime - entry.lastCheckedTime < 7.5) {
    entry.checkCountWindow++;
  } else {
    entry.checkCountWindow = 1;
  }
  entry.lastCheckedTime = state.simTime;
}

function stepPlayer(state, player, input, dt) {
  // Mouse look + keyboard fallback turning
  const mouseSens = 0.0024;
  player.yaw -= input.mouseDeltaX * mouseSens;
  player.pitch -= input.mouseDeltaY * mouseSens;

  const keyTurnSpeed = 2.0;
  if (input.turnLeft) player.yaw += keyTurnSpeed * dt;
  if (input.turnRight) player.yaw -= keyTurnSpeed * dt;

  // Clamp vertical pitch
  player.pitch = Math.max(-1.15, Math.min(1.15, player.pitch));

  if (input.cameraJustToggled) {
    state.cameraMode = state.cameraMode === CAM_FIRST_PERSON ? CAM_OVER_SHOULDER : CAM_FIRST_PERSON;
    setStatusMessage(state, state.cameraMode === CAM_FIRST_PERSON ? 'First-Person View' : 'Roblox Over-Shoulder View', 1.4);
  }

  if (input.flashlightJustToggled) {
    if (player.battery > 1 || player.flashlightOn) {
      player.flashlightOn = !player.flashlightOn;
      pushAudioEvent(state, AUDIO_LOCK, 0, 0.35, player.flashlightOn ? 1.45 : 1.1);
    } else {
      setStatusMessage(state, 'Flashlight battery dead!', 1.5);
    }
  }

  // Flashlight battery gentle drain/regen
  if (player.flashlightOn) {
    player.battery = Math.max(0, player.battery - (state.powerOn ? 0.5 : 1.3) * dt);
    if (player.battery <= 0) player.flashlightOn = false;
  } else {
    player.battery = Math.min(100, player.battery + (state.powerOn ? 3.5 : 1.4) * dt);
  }

  // Movement vector relative to yaw
  let moveF = 0;
  let moveR = 0;
  if (input.forward) moveF += 1;
  if (input.backward) moveF -= 1;
  if (input.right) moveR += 1;
  if (input.left) moveR -= 1;

  const mag = Math.hypot(moveF, moveR);
  player.isMoving = mag > 0.01;

  const wantSprint = input.sprint && player.isMoving && player.stamina > 2;
  player.isSprinting = wantSprint;
  if (wantSprint) {
    player.stamina = Math.max(0, player.stamina - PLAYER_STAMINA_DRAIN * dt);
  } else {
    player.stamina = Math.min(PLAYER_MAX_STAMINA, player.stamina + PLAYER_STAMINA_REGEN * dt);
  }

  const speed = wantSprint ? PLAYER_SPRINT_SPEED : PLAYER_WALK_SPEED;
  if (player.isMoving) {
    moveF /= mag;
    moveR /= mag;
    const fx = -Math.sin(player.yaw);
    const fz = -Math.cos(player.yaw);
    const rx = Math.cos(player.yaw);
    const rz = -Math.sin(player.yaw);
    player.vx = (fx * moveF + rx * moveR) * speed;
    player.vz = (fz * moveF + rz * moveR) * speed;

    // Slide along X and Z independently against AABB walls/furniture
    const nextX = player.x + player.vx * dt;
    if (!collidesWithWorld(nextX, player.z, PLAYER_RADIUS)) {
      player.x = nextX;
    }
    const nextZ = player.z + player.vz * dt;
    if (!collidesWithWorld(player.x, nextZ, PLAYER_RADIUS)) {
      player.z = nextZ;
    }

    player.walkPhase += dt * (wantSprint ? 13.5 : 8.5);
    player.footstepAccum += dt * (wantSprint ? 2.5 : 1.55);
    if (player.footstepAccum >= 0.68) {
      player.footstepAccum = 0;
      pushAudioEvent(state, AUDIO_FOOTSTEP, randRange(state.rng, -0.15, 0.15), wantSprint ? 0.55 : 0.34, randRange(state.rng, 0.88, 1.12));
    }
  } else {
    player.vx = 0;
    player.vz = 0;
    player.footstepAccum = 0.4;
  }

  player.roomName = findRoomName(player.x, player.z);

  // Subtle sanity recovery in lit rooms, drain in dark
  if (state.powerOn && player.flashlightOn) {
    player.sanity = Math.min(100, player.sanity + 1.1 * dt);
  } else if (!state.powerOn) {
    player.sanity = Math.max(0, player.sanity - 1.8 * dt);
  }

  // Entry point look/interact/peep
  const lookId = findLookedAtEntry(state, player);
  player.lookingAtEntryId = lookId;

  if (lookId >= 0) {
    const entry = state.entryPoints[lookId];

    // Quick peephole/window check
    if (input.peepJustPressed && (entry.kind === ENTRY_DOOR || entry.kind === ENTRY_WINDOW)) {
      player.peepingEntryId = entry.id;
      entry.lastCheckedTime = state.simTime;
      pushAudioEvent(state, AUDIO_PEEP, computeStereoPan(player, entry.x, entry.z), 0.6, 1.0);
      if (entry.peepMonsterVisible >= 0) {
        const who = entry.peepMonsterVisible === MONSTER_CLOWN ? 'Something smiling' : 'Tall antlered figure';
        setStatusMessage(state, `${who} right outside ${entry.label}!`, 2.0);
      } else {
        setStatusMessage(state, `${entry.label}: dark outside... for now.`, 1.6);
      }
    }

    const needsAction =
      (entry.kind === ENTRY_BREAKER && !entry.powerOn) ||
      (entry.kind === ENTRY_WINDOW && (!entry.shuttersClosed || entry.boards < entry.maxBoards || entry.integrity < 100)) ||
      ((entry.kind === ENTRY_DOOR || entry.kind === ENTRY_HATCH) && (!entry.locked || entry.boards < entry.maxBoards || entry.integrity < 100));

    if (input.interact && needsAction) {
      player.interactHolding = true;
      const req = getInteractDuration(entry);
      player.interactHoldProgress = Math.min(1, player.interactHoldProgress + dt / req);
      if (player.interactHoldProgress >= 1) {
        player.interactHoldProgress = 0;
        completeEntryInteraction(state, player, entry);
      }
    } else {
      player.interactHolding = false;
      player.interactHoldProgress = Math.max(0, player.interactHoldProgress - dt * 3.0);
    }
  } else {
    player.interactHolding = false;
    player.interactHoldProgress = 0;
    player.peepingEntryId = -1;
  }
}

function chooseMonsterTargetEntry(state, monster) {
  // Clown prefers windows/front door; Wendigo prefers unlatched/weakest doors & windows
  let bestId = 0;
  let bestWeight = -1;
  for (let i = 0; i < 7; i++) { // 0..6 are breachable entries (7 is breaker)
    const e = state.entryPoints[i];
    if (e.breached) return i;
    const sec = getEntrySecurityScore(e);
    let w = (1.25 - sec) + randRange(state.rng, 0.1, 0.9);
    if (monster.kind === MONSTER_CLOWN && e.kind === ENTRY_WINDOW) w += 0.45;
    if (monster.kind === MONSTER_CLOWN && i === 0) w += 0.35;
    if (monster.kind !== MONSTER_CLOWN && (e.kind === ENTRY_DOOR || e.kind === ENTRY_HATCH)) w += 0.35;
    if (w > bestWeight) {
      bestWeight = w;
      bestId = i;
    }
  }
  return bestId;
}

function moveTowards(monster, tx, tz, speed, dt) {
  const dx = tx - monster.x;
  const dz = tz - monster.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.08) return true;
  const step = Math.min(dist, speed * dt);
  monster.x += (dx / dist) * step;
  monster.z += (dz / dist) * step;
  monster.yaw = Math.atan2(dx, dz);
  monster.walkPhase += dt * (speed * 2.2);
  return dist - step < 0.15;
}

function stepMonster(state, monster, dt) {
  if (monster.scareOverrideTimer > 0) {
    monster.scareOverrideTimer = Math.max(0, monster.scareOverrideTimer - dt);
  }

  // Aggression escalates smoothly across the night (faster if power is out!)
  const powerBonus = state.powerOn ? 0 : 0.24;
  monster.aggression = Math.min(1.0, 0.16 + state.nightProgress * 0.72 + powerBonus);

  const player = state.players[state.localPlayerId];
  const baseSpeed = monster.kind === MONSTER_CLOWN ? 2.15 : 2.6;
  const speed = baseSpeed + monster.aggression * 1.4;

  // Clear peep flag if not peeking
  for (let i = 0; i < 7; i++) {
    if (state.entryPoints[i].peepMonsterVisible === monster.kind && monster.peekingAtEntryId !== i) {
      state.entryPoints[i].peepMonsterVisible = -1;
    }
  }

  monster.stateTimer -= dt;
  monster.attackCooldown = Math.max(0, monster.attackCooldown - dt);

  switch (monster.aiState) {
    case MSTATE_STALKING: {
      monster.peekingAtEntryId = -1;
      const wp = YARD_WAYPOINTS[monster.waypointIdx % YARD_WAYPOINTS.length];
      if (moveTowards(monster, wp.x, wp.z, speed, dt)) {
        monster.waypointIdx = (monster.waypointIdx + 1 + Math.floor(nextRandom(state.rng) * 2)) % YARD_WAYPOINTS.length;
      }
      if (monster.stateTimer <= 0) {
        monster.targetEntryId = chooseMonsterTargetEntry(state, monster);
        monster.aiState = MSTATE_APPROACHING;
        monster.stateTimer = randRange(state.rng, 8, 14);
      }
      break;
    }

    case MSTATE_APPROACHING: {
      const entry = state.entryPoints[monster.targetEntryId];
      if (!entry) {
        monster.aiState = MSTATE_STALKING;
        monster.stateTimer = 4;
        break;
      }
      const reached = moveTowards(monster, entry.outsideX, entry.outsideZ, speed * 1.12, dt);
      if (reached) {
        monster.aiState = MSTATE_PEEKING;
        monster.peekingAtEntryId = entry.id;
        entry.peepMonsterVisible = monster.kind;
        monster.stateTimer = randRange(state.rng, 2.5, 4.5);
        monster.yaw = Math.atan2(entry.x - monster.x, entry.z - monster.z);
        const pan = computeStereoPan(player, entry.x, entry.z);
        pushAudioEvent(state, monster.kind === MONSTER_CLOWN ? AUDIO_KNOCK : AUDIO_SCRAPE, pan, 0.72, randRange(state.rng, 0.9, 1.1));
      } else if (monster.stateTimer <= 0) {
        monster.aiState = MSTATE_STALKING;
        monster.stateTimer = randRange(state.rng, 3.5, 6);
      }
      break;
    }

    case MSTATE_PEEKING: {
      const entry = state.entryPoints[monster.targetEntryId];
      if (!entry) {
        monster.aiState = MSTATE_STALKING;
        break;
      }
      entry.monsterPressure = Math.min(1, entry.monsterPressure + dt * 0.45);
      entry.peepMonsterVisible = monster.kind;

      // If player is staring directly right back at them while secured, higher chance to retreat
      if (player.lookingAtEntryId === entry.id && getEntrySecurityScore(entry) > 0.7 && nextRandom(state.rng) < dt * 0.5) {
        monster.aiState = MSTATE_RETREATING;
        monster.peekingAtEntryId = -1;
        entry.peepMonsterVisible = -1;
        monster.stateTimer = randRange(state.rng, 4.0, 7.0);
        break;
      }

      if (monster.stateTimer <= 0) {
        monster.aiState = MSTATE_ATTACKING;
        monster.stateTimer = randRange(state.rng, 5.0, 9.0);
        monster.attackCooldown = 0.6;
      }
      break;
    }

    case MSTATE_ATTACKING: {
      const entry = state.entryPoints[monster.targetEntryId];
      if (!entry) {
        monster.aiState = MSTATE_STALKING;
        break;
      }
      entry.monsterPressure = Math.min(1, entry.monsterPressure + dt * 0.7);
      entry.peepMonsterVisible = monster.kind;

      if (monster.attackCooldown <= 0) {
        const pan = computeStereoPan(player, entry.x, entry.z);
        entry.rattleTimer = 0.55;
        const sec = getEntrySecurityScore(entry);
        // Stronger damage when night is late or entry is unlocked/unboarded
        const baseDmg = (11 + monster.aggression * 16) * (sec < 0.2 ? 1.55 : sec < 0.6 ? 1.1 : 0.72);
        entry.integrity = Math.max(0, entry.integrity - baseDmg);

        if (entry.integrity < 60) entry.cracked = true;
        if (entry.boards > 0 && entry.integrity < 55 && nextRandom(state.rng) < 0.5) {
          entry.boards--;
        }

        if (entry.kind === ENTRY_WINDOW && entry.integrity < 50) {
          pushAudioEvent(state, AUDIO_GLASS_CRACK, pan, 0.88, randRange(state.rng, 0.9, 1.1));
        } else {
          pushAudioEvent(state, AUDIO_KNOCK, pan, 0.92, randRange(state.rng, 0.75, 0.95));
        }

        // Occasionally stop the clock during a fierce assault
        if (nextRandom(state.rng) < 0.32) {
          state.clockStoppedTimer = Math.max(state.clockStoppedTimer, 1.6);
        }

        setStatusMessage(state, `WARNING: Something is forcing the ${entry.label}!`, 2.2);

        if (entry.integrity <= 0) {
          entry.breached = true;
          state.phase = PHASE_LOSE;
          state.breachEntryId = entry.id;
          state.breachMonsterKind = monster.kind;
          state.loseReason = `${monster.name} breached the ${entry.label}!`;
          pushAudioEvent(state, AUDIO_BREACH, pan, 1.0, 1.0);
          triggerScare(state, SCARE_BREACH_KILL, {
            entryId: entry.id,
            monsterKind: monster.kind,
          });
          return;
        }

        monster.attackCooldown = Math.max(1.3, 3.0 - monster.aggression * 1.35);
      }

      if (monster.stateTimer <= 0) {
        monster.aiState = MSTATE_RETREATING;
        monster.peekingAtEntryId = -1;
        entry.peepMonsterVisible = -1;
        monster.stateTimer = randRange(state.rng, 4.5, 8.0);
      }
      break;
    }

    case MSTATE_RETREATING: {
      monster.peekingAtEntryId = -1;
      const wp = YARD_WAYPOINTS[monster.waypointIdx % YARD_WAYPOINTS.length];
      moveTowards(monster, wp.x, wp.z, speed * 1.2, dt);
      if (monster.stateTimer <= 0) {
        monster.aiState = MSTATE_STALKING;
        monster.stateTimer = randRange(state.rng, 5.0, 9.5);
      }
      break;
    }

    default:
      monster.aiState = MSTATE_STALKING;
  }
}

export function stepSimulation(state, input, dt) {
  // Always drain status timers & camera shake
  state.cameraShake = Math.max(0, state.cameraShake - dt * 1.85);
  if (state.statusMessageTimer > 0) {
    state.statusMessageTimer = Math.max(0, state.statusMessageTimer - dt);
    if (state.statusMessageTimer === 0) state.statusMessage = '';
  }

  // Decay scare flash even on lose screen
  if (state.phase === PHASE_LOSE || state.phase === PHASE_WIN) {
    if (state.scareState.timer > 0) {
      state.scareState.timer = Math.max(0, state.scareState.timer - dt);
    }
    state.scareState.flashAlpha = Math.max(0, state.scareState.flashAlpha - dt * 1.2);
    return;
  }

  if (state.phase !== PHASE_PLAYING) {
    // Gentle atmospheric camera sway on title screen
    state.simTime += dt;
    return;
  }

  state.simTime += dt;
  state.tickCount++;
  state.nightProgress = Math.min(1, state.simTime / NIGHT_DURATION_SECONDS);

  // Win at 6:00 AM!
  if (state.nightProgress >= 1.0) {
    state.phase = PHASE_WIN;
    state.powerOn = true;
    setStatusMessage(state, '6:00 AM — Dawn has arrived. You survived!', 6.0);
    pushAudioEvent(state, AUDIO_WIN_DAWN, 0, 0.9, 1.0);
    return;
  }

  // Decay entry point rattle/pressure
  let totalIntegrity = 0;
  let integrityCount = 0;
  let maxPressure = 0;
  for (let i = 0; i < state.entryPoints.length; i++) {
    const e = state.entryPoints[i];
    e.rattleTimer = Math.max(0, e.rattleTimer - dt);
    e.monsterPressure = Math.max(0, e.monsterPressure - dt * 0.14);
    if (e.monsterPressure > maxPressure) maxPressure = e.monsterPressure;
    if (e.kind !== ENTRY_BREAKER) {
      totalIntegrity += e.integrity;
      integrityCount++;
    }
  }
  state.houseIntegrity = integrityCount > 0 ? totalIntegrity / integrityCount : 100;

  // Power breaker occasional trip
  if (state.powerOn) {
    state.breakerTripTimer -= dt * (1 + state.nightProgress * 0.55);
    if (state.breakerTripTimer <= 0 && state.simTime > 18) {
      state.powerOn = false;
      state.entryPoints[7].powerOn = false;
      state.lampBlackoutTimer = 0.9;
      state.clockStoppedTimer = 1.8;
      setStatusMessage(state, 'BREAKER TRIPPED! Check Utility Room!', 3.8);
      pushAudioEvent(state, AUDIO_BREAKER_TRIP, computeStereoPan(state.players[0], 7.25, -4.4), 0.95, 0.85);
    }
  }

  // Lighting flicker & lightning
  state.lampBlackoutTimer = Math.max(0, state.lampBlackoutTimer - dt);
  if (state.lampBlackoutTimer > 0) {
    state.lampFlicker = 0.08;
  } else if (!state.powerOn) {
    state.lampFlicker = 0.12;
  } else {
    const baseFlicker = state.photosensitiveMode ? 0.96 : 0.92 + 0.08 * Math.sin(state.simTime * 11.3);
    const dip = !state.photosensitiveMode && nextRandom(state.rng) < (0.015 + maxPressure * 0.035) ? 0.35 : 1.0;
    state.lampFlicker = baseFlicker * dip;
  }

  state.nextLightningTimer -= dt;
  state.lightningFlash = Math.max(0, state.lightningFlash - dt * 3.8);
  if (state.nextLightningTimer <= 0) {
    state.nextLightningTimer = randRange(state.rng, 14, 28);
    state.lightningFlash = state.photosensitiveMode ? 0.35 : 0.9;
    pushAudioEvent(state, AUDIO_CREAK, randRange(state.rng, -0.7, 0.7), 0.5, 0.75);
  }

  // Random ambient house creaks
  state.nextCreakTimer -= dt;
  if (state.nextCreakTimer <= 0) {
    state.nextCreakTimer = randRange(state.rng, 6.5, 14.0);
    pushAudioEvent(state, AUDIO_CREAK, randRange(state.rng, -0.9, 0.9), randRange(state.rng, 0.28, 0.55), randRange(state.rng, 0.75, 1.15));
  }

  // Clock tempo drift & stop timer
  state.clockStoppedTimer = Math.max(0, state.clockStoppedTimer - dt);
  state.threatLevel = Math.min(
    1,
    0.15 + state.nightProgress * 0.45 + maxPressure * 0.35 + (state.powerOn ? 0 : 0.18)
  );
  state.clockTempo = 1.0 + state.threatLevel * 0.75;

  // Step all active players (multiplayer-ready loop)
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (!p.active) continue;
    if (i === state.localPlayerId) {
      stepPlayer(state, p, input, dt);
    }
  }

  // Step monsters
  for (let i = 0; i < state.monsters.length; i++) {
    stepMonster(state, state.monsters[i], dt);
    if (state.phase === PHASE_LOSE) return;
  }

  // Update unpredictable input-driven jump scare system
  updateScareSystem(state, input, dt);
}
