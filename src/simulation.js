// Pure fixed-timestep simulation logic for "DON'T LET THEM IN" (Don't Open the Door).
// Zero DOM, zero Three.js, zero Web Audio imports — runs cleanly in both browser and Node tests.

import {
  PHASE_PLAYING,
  PHASE_NIGHT_CLEAR,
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
  FURNITURE_GRAB_RANGE,
  FURNITURE_BARRICADE_DIST,
  ENTRY_DOOR,
  ENTRY_WINDOW,
  ENTRY_HATCH,
  ENTRY_BREAKER,
  MONSTER_DEFS,
  MONSTER_SHADOW,
  MONSTER_CLOWN,
  MONSTER_ANTLERED,
  MONSTER_NEIGHBOR,
  MSTATE_STALKING,
  MSTATE_APPROACHING,
  MSTATE_LURING,
  MSTATE_ATTACKING,
  MSTATE_RETREATING,
  SCARE_BREACH_KILL,
  SCARE_OPENED_DOOR,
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
  AUDIO_DOORBELL,
  AUDIO_THUNDER,
  AUDIO_DOOR_CREAK_OPEN,
  AUDIO_FURNITURE_DRAG,
} from './constants.js';
import {
  WALL_SEGMENTS,
  STATIC_FURNITURE,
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
  pushNoisePing,
  getEntrySecurityScore,
  computeStereoPan,
  resetForNight,
} from './state.js';
import { updateScareSystem, triggerScare } from './scares.js';

function setStatusMessage(state, text, duration = 3.0) {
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

function aabbIntersectsAABB(ax0, az0, ax1, az1, bx0, bz0, bx1, bz1) {
  return ax0 < bx1 && ax1 > bx0 && az0 < bz1 && az1 > bz0;
}

function collidesPlayerWithWorld(state, x, z, r, ignoreFurnitureId = -1) {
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
    if (circleIntersectsAABB(x, z, r, w.minX, w.maxX, w.minZ, w.maxZ)) return true;
  }

  for (let i = 0; i < STATIC_FURNITURE.length; i++) {
    const f = STATIC_FURNITURE[i];
    if (!f.collide) continue;
    const hw = f.w * 0.5;
    const hd = f.d * 0.5;
    if (circleIntersectsAABB(x, z, r, f.x - hw, f.x + hw, f.z - hd, f.z + hd)) return true;
  }

  for (let i = 0; i < state.furniture.length; i++) {
    if (i === ignoreFurnitureId) continue;
    const f = state.furniture[i];
    const hw = f.w * 0.5;
    const hd = f.d * 0.5;
    if (circleIntersectsAABB(x, z, r, f.x - hw, f.x + hw, f.z - hd, f.z + hd)) return true;
  }

  return false;
}

function collidesFurnitureWithWorld(state, x, z, w, d, selfId) {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const minX = x - hw;
  const maxX = x + hw;
  const minZ = z - hd;
  const maxZ = z + hd;

  // Keep safely inside exterior house walls
  if (
    minX < HOUSE_MIN_X + 0.18 ||
    maxX > HOUSE_MAX_X - 0.18 ||
    minZ < HOUSE_MIN_Z + 0.18 ||
    maxZ > HOUSE_MAX_Z - 0.18
  ) {
    return true;
  }

  for (let i = 0; i < WALL_SEGMENTS.length; i++) {
    const wall = WALL_SEGMENTS[i];
    if (aabbIntersectsAABB(minX, minZ, maxX, maxZ, wall.minX, wall.minZ, wall.maxX, wall.maxZ)) {
      return true;
    }
  }

  for (let i = 0; i < STATIC_FURNITURE.length; i++) {
    const s = STATIC_FURNITURE[i];
    if (!s.collide) continue;
    const shw = s.w * 0.5;
    const shd = s.d * 0.5;
    if (aabbIntersectsAABB(minX, minZ, maxX, maxZ, s.x - shw, s.z - shd, s.x + shw, s.z + shd)) {
      return true;
    }
  }

  for (let i = 0; i < state.furniture.length; i++) {
    if (i === selfId) continue;
    const other = state.furniture[i];
    const ohw = other.w * 0.5;
    const ohd = other.d * 0.5;
    if (aabbIntersectsAABB(minX, minZ, maxX, maxZ, other.x - ohw, other.z - ohd, other.x + ohw, other.z + ohd)) {
      return true;
    }
  }

  return false;
}

export function updateFurnitureBarricades(state) {
  for (let eIdx = 0; eIdx < 7; eIdx++) {
    state.entryPoints[eIdx].furnitureBarricaded = false;
    state.entryPoints[eIdx].furnitureReinforce = 0;
  }
  for (let i = 0; i < state.furniture.length; i++) {
    const f = state.furniture[i];
    let bestEntryId = -1;
    let bestDist = FURNITURE_BARRICADE_DIST;
    for (let eIdx = 0; eIdx < 7; eIdx++) {
      const e = state.entryPoints[eIdx];
      if (e.breached) continue;
      const dist = Math.hypot(f.x - e.x, f.z - e.z);
      if (dist <= bestDist) {
        bestDist = dist;
        bestEntryId = e.id;
      }
    }
    f.barricadingEntryId = bestEntryId;
    if (bestEntryId >= 0) {
      const e = state.entryPoints[bestEntryId];
      e.furnitureBarricaded = true;
      e.furnitureReinforce += f.mass;
    }
  }
}

export function skipPrepPhase(state) {
  if (!state.prepActive) return false;
  state.prepActive = false;
  state.prepTimer = 0;
  state.stormTime = 0;
  setStatusMessage(state, `3:14 AM — Storm hits! Don't open the door.`, 3.8);
  pushAudioEvent(state, AUDIO_THUNDER, 0, 0.88, 0.92);
  return true;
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
    const minDot = e.kind === ENTRY_HATCH ? 0.35 : 0.56;
    if (dot < minDot) continue;
    const score = dot * 2.0 - dist * 0.35;
    if (score > bestScore) {
      bestScore = score;
      bestId = e.id;
    }
  }
  return bestId;
}

function findLookedAtFurniture(state, player) {
  const fx = -Math.sin(player.yaw);
  const fz = -Math.cos(player.yaw);
  let bestId = -1;
  let bestScore = -999;

  for (let i = 0; i < state.furniture.length; i++) {
    const f = state.furniture[i];
    if (f.grabbedBy >= 0 && f.grabbedBy !== player.id) continue;
    const dx = f.x - player.x;
    const dz = f.z - player.z;
    const dist = Math.hypot(dx, dz);
    if (dist > FURNITURE_GRAB_RANGE) continue;
    const dot = (dx * fx + dz * fz) / (dist || 1);
    if (dot < 0.42) continue;
    const score = dot * 1.8 - dist * 0.45;
    if (score > bestScore) {
      bestScore = score;
      bestId = f.id;
    }
  }
  return bestId;
}

function getInteractDuration(entry) {
  if (entry.kind === ENTRY_BREAKER) return 0.7;
  if (entry.kind === ENTRY_WINDOW) return entry.shuttersClosed ? 1.15 : 0.65;
  return entry.locked ? 1.2 : 0.75;
}

export function getInteractPrompt(entry) {
  if (!entry) return '';
  if (entry.kind === ENTRY_BREAKER) {
    return entry.powerOn ? 'Breaker Online' : 'Hold [E] Restore Breaker';
  }
  if (entry.kind === ENTRY_WINDOW) {
    if (!entry.shuttersClosed) return `Hold [E] Close ${entry.label} Shutters`;
    if (entry.boards < entry.maxBoards) return `Hold [E] Board Up (${entry.boards}/${entry.maxBoards})`;
    if (entry.integrity < 95) return `Hold [E] Reinforce ${entry.label}`;
    return entry.furnitureBarricaded ? `${entry.label} Barricaded` : `${entry.label} Secured`;
  }
  if (entry.kind === ENTRY_HATCH) {
    if (!entry.locked) return 'Hold [E] Latch Basement Hatch';
    if (entry.boards < entry.maxBoards) return `Hold [E] Bar Hatch (${entry.boards}/${entry.maxBoards})`;
    if (entry.integrity < 95) return 'Hold [E] Reinforce Hatch';
    return entry.furnitureBarricaded ? 'Basement Hatch Barricaded' : 'Basement Hatch Secured';
  }
  if (!entry.locked) return `Hold [E] Lock ${entry.label}`;
  if (entry.boards < entry.maxBoards) return `Hold [E] Barricade ${entry.label} (${entry.boards}/${entry.maxBoards})`;
  if (entry.integrity < 95) return `Hold [E] Reinforce ${entry.label}`;
  return entry.furnitureBarricaded ? `${entry.label} Barricaded` : `${entry.label} Secured`;
}

export function startNextNight(state) {
  const next = state.nightNumber + 1;
  resetForNight(state, next);
  state.phase = PHASE_PLAYING;
  setStatusMessage(state, `PREPARE THE HOUSE — Lock doors & drag furniture [G] before 3:14 AM!`, 4.0);
  return state;
}

export function toggleGrabFurniture(state, player) {
  if (player.grabbedFurnitureId >= 0) {
    const f = state.furniture[player.grabbedFurnitureId];
    if (f) {
      f.grabbedBy = -1;
      updateFurnitureBarricades(state);
      if (f.barricadingEntryId >= 0) {
        const e = state.entryPoints[f.barricadingEntryId];
        setStatusMessage(state, `${f.label} barricading ${e.label}! (+${f.mass.toFixed(1)} mass)`, 2.2);
      } else {
        setStatusMessage(state, `Released ${f.label}.`, 1.2);
      }
    }
    player.grabbedFurnitureId = -1;
    return true;
  }

  const targetId = player.lookingAtFurnitureId >= 0
    ? player.lookingAtFurnitureId
    : findLookedAtFurniture(state, player);
  if (targetId < 0) return false;
  const f = state.furniture[targetId];
  f.grabbedBy = player.id;
  player.grabbedFurnitureId = targetId;
  setStatusMessage(state, `Dragging ${f.label} — [G] to drop against a door/window`, 2.2);
  pushAudioEvent(state, AUDIO_FURNITURE_DRAG, 0, 0.55, 0.95);
  return true;
}

export function attemptOpenEntry(state, entryId) {
  const entry = state.entryPoints[entryId];
  if (!entry || entry.kind === ENTRY_BREAKER) return { breached: false };
  const player = state.players[state.localPlayerId];
  const pan = computeStereoPan(player, entry.x, entry.z);

  if (entry.peepMonsterVisible >= 0 || entry.mimicPleaActive) {
    const kind = entry.peepMonsterVisible >= 0 ? entry.peepMonsterVisible : MONSTER_NEIGHBOR;
    const mDef = MONSTER_DEFS[kind];
    entry.breached = true;
    entry.integrity = 0;
    state.doorsOpenedUnsafe++;
    state.phase = PHASE_LOSE;
    state.breachEntryId = entry.id;
    state.breachMonsterKind = kind;
    state.loseReason = `You opened the ${entry.label} and let ${mDef.name} inside!`;
    pushAudioEvent(state, AUDIO_BREACH, pan, 1.0, 0.92);
    triggerScare(state, SCARE_OPENED_DOOR, { entryId: entry.id, monsterKind: kind });
    return { breached: true, monsterKind: kind };
  }

  pushAudioEvent(state, AUDIO_DOOR_CREAK_OPEN, pan, 0.72, 1.0);
  player.sanity = Math.max(0, player.sanity - 8);
  entry.locked = false;
  setStatusMessage(state, `Nothing at ${entry.label}... cold rain pours in. Re-lock it!`, 2.8);
  return { breached: false };
}

function completeEntryInteraction(state, player, entry) {
  const pan = computeStereoPan(player, entry.x, entry.z);

  if (entry.kind === ENTRY_BREAKER) {
    if (!entry.powerOn) {
      entry.powerOn = true;
      state.powerOn = true;
      state.breakerTripTimer = Math.max(18, randRange(state.rng, 28, 46) - state.nightNumber * 2);
      setStatusMessage(state, 'Power restored. Hallway lights online.');
      pushAudioEvent(state, AUDIO_BREAKER_ON, pan, 0.9, 1.0);
    }
    return;
  }

  if (entry.mimicPleaActive) {
    state.tricksResisted++;
    entry.mimicPleaActive = false;
    entry.mimicPleaText = '';
  }

  if (entry.kind === ENTRY_WINDOW) {
    if (!entry.shuttersClosed) {
      entry.shuttersClosed = true;
      setStatusMessage(state, `${entry.label} shutters shut.`);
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

  if (state.simTime - entry.lastCheckedTime < 7.5) entry.checkCountWindow++;
  else entry.checkCountWindow = 1;
  entry.lastCheckedTime = state.simTime;
}

function stepPlayer(state, player, input, dt) {
  const mouseSens = 0.0024;
  player.yaw -= input.mouseDeltaX * mouseSens;
  player.pitch -= input.mouseDeltaY * mouseSens;

  const keyTurnSpeed = 2.0;
  if (input.turnLeft) player.yaw += keyTurnSpeed * dt;
  if (input.turnRight) player.yaw -= keyTurnSpeed * dt;
  player.pitch = Math.max(-1.15, Math.min(1.15, player.pitch));

  if (input.cameraJustToggled) {
    state.cameraMode = state.cameraMode === CAM_FIRST_PERSON ? CAM_OVER_SHOULDER : CAM_FIRST_PERSON;
    setStatusMessage(state, state.cameraMode === CAM_FIRST_PERSON ? 'First-Person View' : 'Over-Shoulder View', 1.4);
  }

  if (input.flashlightJustToggled) {
    if (player.battery > 1 || player.flashlightOn) {
      player.flashlightOn = !player.flashlightOn;
      pushAudioEvent(state, AUDIO_LOCK, 0, 0.35, player.flashlightOn ? 1.45 : 1.1);
    } else {
      setStatusMessage(state, 'Flashlight battery dead!', 1.5);
    }
  }

  if (player.flashlightOn) {
    const drainRate = state.prepActive ? 0.15 : state.powerOn ? 0.5 : 1.25;
    player.battery = Math.max(0, player.battery - drainRate * dt);
    if (player.battery <= 0) player.flashlightOn = false;
  } else {
    player.battery = Math.min(100, player.battery + (state.powerOn ? 3.5 : 1.4) * dt);
  }

  let moveF = 0;
  let moveR = 0;
  if (input.forward) moveF += 1;
  if (input.backward) moveF -= 1;
  if (input.right) moveR += 1;
  if (input.left) moveR -= 1;

  const mag = Math.hypot(moveF, moveR);
  player.isMoving = mag > 0.01;
  const dragging = player.grabbedFurnitureId >= 0;
  const wantSprint = !dragging && input.sprint && player.isMoving && player.stamina > 2;
  player.isSprinting = wantSprint;
  player.stamina = wantSprint
    ? Math.max(0, player.stamina - PLAYER_STAMINA_DRAIN * dt)
    : Math.min(PLAYER_MAX_STAMINA, player.stamina + PLAYER_STAMINA_REGEN * dt);

  const speed = dragging ? PLAYER_WALK_SPEED * 0.68 : wantSprint ? PLAYER_SPRINT_SPEED : PLAYER_WALK_SPEED;
  if (player.isMoving) {
    moveF /= mag;
    moveR /= mag;
    const fx = -Math.sin(player.yaw);
    const fz = -Math.cos(player.yaw);
    const rx = Math.cos(player.yaw);
    const rz = -Math.sin(player.yaw);
    player.vx = (fx * moveF + rx * moveR) * speed;
    player.vz = (fz * moveF + rz * moveR) * speed;

    const nextX = player.x + player.vx * dt;
    if (!collidesPlayerWithWorld(state, nextX, player.z, PLAYER_RADIUS, player.grabbedFurnitureId)) {
      player.x = nextX;
    }
    const nextZ = player.z + player.vz * dt;
    if (!collidesPlayerWithWorld(state, player.x, nextZ, PLAYER_RADIUS, player.grabbedFurnitureId)) {
      player.z = nextZ;
    }

    player.walkPhase += dt * (wantSprint ? 13.5 : 8.5);
    player.footstepAccum += dt * (wantSprint ? 2.5 : 1.55);
    if (player.footstepAccum >= 0.68) {
      player.footstepAccum = 0;
      pushAudioEvent(state, AUDIO_FOOTSTEP, randRange(state.rng, -0.15, 0.15), wantSprint ? 0.52 : 0.32, randRange(state.rng, 0.88, 1.12));
    }
  } else {
    player.vx = 0;
    player.vz = 0;
    player.footstepAccum = 0.4;
  }

  // Handle [G] grab/drop moveable furniture
  player.lookingAtFurnitureId = findLookedAtFurniture(state, player);
  if (input.grabFurnitureJustPressed) {
    toggleGrabFurniture(state, player);
  }

  // Slide grabbed furniture smoothly ahead of player with wall/furniture AABB clamping
  player.dragAudioCooldown = Math.max(0, player.dragAudioCooldown - dt);
  if (player.grabbedFurnitureId >= 0) {
    const f = state.furniture[player.grabbedFurnitureId];
    const fx = -Math.sin(player.yaw);
    const fz = -Math.cos(player.yaw);
    const holdDist = 1.15 + Math.max(f.w, f.d) * 0.42;
    const targetX = player.x + fx * holdDist;
    const targetZ = player.z + fz * holdDist;
    const lerp = Math.min(1, dt * 10.5);
    const oldX = f.x;
    const oldZ = f.z;

    const candX = f.x + (targetX - f.x) * lerp;
    if (!collidesFurnitureWithWorld(state, candX, f.z, f.w, f.d, f.id)) {
      f.x = candX;
    }
    const candZ = f.z + (targetZ - f.z) * lerp;
    if (!collidesFurnitureWithWorld(state, f.x, candZ, f.w, f.d, f.id)) {
      f.z = candZ;
    }

    const movedDist = Math.hypot(f.x - oldX, f.z - oldZ);
    if (movedDist > 0.015 && player.dragAudioCooldown <= 0) {
      player.dragAudioCooldown = 0.28;
      pushAudioEvent(state, AUDIO_FURNITURE_DRAG, 0, Math.min(0.75, 0.3 + movedDist * 4), randRange(state.rng, 0.85, 1.08));
    }
    updateFurnitureBarricades(state);
  }

  player.roomName = findRoomName(player.x, player.z);
  player.sanity = state.powerOn && player.flashlightOn
    ? Math.min(100, player.sanity + 1.0 * dt)
    : !state.powerOn
      ? Math.max(0, player.sanity - 1.9 * dt)
      : player.sanity;

  const lookId = findLookedAtEntry(state, player);
  player.lookingAtEntryId = lookId;

  if (lookId >= 0) {
    const entry = state.entryPoints[lookId];

    if (input.openDoorJustPressed && (entry.kind === ENTRY_DOOR || entry.kind === ENTRY_WINDOW || entry.kind === ENTRY_HATCH)) {
      attemptOpenEntry(state, entry.id);
      return;
    }

    if (input.peepJustPressed && (entry.kind === ENTRY_DOOR || entry.kind === ENTRY_WINDOW)) {
      player.peepingEntryId = entry.id;
      entry.lastCheckedTime = state.simTime;
      pushAudioEvent(state, AUDIO_PEEP, computeStereoPan(player, entry.x, entry.z), 0.6, 1.0);
      if (entry.peepMonsterVisible >= 0) {
        const def = MONSTER_DEFS[entry.peepMonsterVisible];
        entry.mimicRevealTimer = 3.5;
        entry.mimicTellText = def.tell;
        setStatusMessage(state, `MIMIC SPOTTED: ${def.tell} — DO NOT OPEN!`, 3.4);
      } else {
        setStatusMessage(state, `${entry.label}: only heavy rain outside... for now.`, 1.8);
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
  let bestId = 0;
  let bestWeight = -1;
  for (let i = 0; i < 7; i++) {
    const e = state.entryPoints[i];
    if (e.breached) return i;
    const sec = getEntrySecurityScore(e);
    let w = (1.25 - sec) + randRange(state.rng, 0.1, 0.9);
    if (monster.kind === MONSTER_NEIGHBOR && e.kind === ENTRY_DOOR) w += 0.85;
    if (monster.kind === MONSTER_CLOWN && e.kind === ENTRY_WINDOW) w += 0.65;
    if (monster.kind === MONSTER_ANTLERED && (e.kind === ENTRY_DOOR || e.kind === ENTRY_HATCH)) w += 0.5;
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
  if (!monster.active || state.prepActive) return;

  if (monster.scareOverrideTimer > 0) {
    monster.scareOverrideTimer = Math.max(0, monster.scareOverrideTimer - dt);
  }

  if (monster.kind === MONSTER_SHADOW) {
    monster.flickerHidden = Math.sin(state.simTime * 19.3 + monster.x) > 0.62 && !state.photosensitiveMode;
  } else {
    monster.flickerHidden = false;
  }

  const nightBoost = (state.nightNumber - 1) * 0.12;
  const powerBonus = state.powerOn ? 0 : 0.22;
  monster.aggression = Math.min(1.0, 0.18 + nightBoost + state.nightProgress * 0.58 + powerBonus);

  const player = state.players[state.localPlayerId];
  const baseSpeed = monster.kind === MONSTER_ANTLERED ? 2.55 : monster.kind === MONSTER_SHADOW ? 2.85 : 2.1;
  const speed = baseSpeed + monster.aggression * 1.35;

  for (let i = 0; i < 7; i++) {
    if (state.entryPoints[i].peepMonsterVisible === monster.kind && monster.peekingAtEntryId !== i) {
      state.entryPoints[i].peepMonsterVisible = -1;
      state.entryPoints[i].mimicPleaActive = false;
      state.entryPoints[i].mimicPleaText = '';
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
        monster.stateTimer = randRange(state.rng, 7, 12);
      }
      break;
    }

    case MSTATE_APPROACHING: {
      const entry = state.entryPoints[monster.targetEntryId];
      if (!entry) {
        monster.aiState = MSTATE_STALKING;
        monster.stateTimer = 3.5;
        break;
      }
      const reached = moveTowards(monster, entry.outsideX, entry.outsideZ, speed * 1.15, dt);
      if (reached) {
        const def = MONSTER_DEFS[monster.kind];
        const plea = def.pleas[monster.lurePleaIndex % def.pleas.length];
        monster.lurePleaIndex++;
        monster.aiState = MSTATE_LURING;
        monster.peekingAtEntryId = entry.id;
        entry.peepMonsterVisible = monster.kind;
        entry.mimicPleaActive = true;
        entry.mimicPleaText = plea;
        entry.mimicTellText = def.tell;
        monster.stateTimer = Math.max(2.6, randRange(state.rng, 4.4, 6.8) - (state.nightNumber - 1) * 0.45);
        monster.yaw = Math.atan2(entry.x - monster.x, entry.z - monster.z);

        const pan = computeStereoPan(player, entry.x, entry.z);
        pushNoisePing(state, entry.x, entry.z, 'knock');
        if (entry.id === 0 && (monster.kind === MONSTER_NEIGHBOR || nextRandom(state.rng) < 0.45)) {
          pushAudioEvent(state, AUDIO_DOORBELL, pan, 0.85, 1.0);
        } else {
          pushAudioEvent(state, monster.kind === MONSTER_ANTLERED ? AUDIO_SCRAPE : AUDIO_KNOCK, pan, 0.78, randRange(state.rng, 0.9, 1.1));
        }
        setStatusMessage(state, `${entry.label}: "${plea}"`, 3.6);
      } else if (monster.stateTimer <= 0) {
        monster.aiState = MSTATE_STALKING;
        monster.stateTimer = randRange(state.rng, 3.0, 5.5);
      }
      break;
    }

    case MSTATE_LURING: {
      const entry = state.entryPoints[monster.targetEntryId];
      if (!entry) {
        monster.aiState = MSTATE_STALKING;
        break;
      }
      entry.monsterPressure = Math.min(1, entry.monsterPressure + dt * 0.42);
      entry.peepMonsterVisible = monster.kind;

      if (getEntrySecurityScore(entry) > 0.75 && monster.stateTimer < 1.2 && nextRandom(state.rng) < 0.45 * dt) {
        state.tricksResisted++;
        entry.mimicPleaActive = false;
        entry.mimicPleaText = '';
        entry.peepMonsterVisible = -1;
        monster.peekingAtEntryId = -1;
        monster.aiState = MSTATE_RETREATING;
        monster.stateTimer = randRange(state.rng, 4.0, 7.0);
        break;
      }

      if (monster.stateTimer <= 0) {
        monster.aiState = MSTATE_ATTACKING;
        monster.stateTimer = randRange(state.rng, 4.5, 8.2);
        monster.attackCooldown = 0.55;
      }
      break;
    }

    case MSTATE_ATTACKING: {
      const entry = state.entryPoints[monster.targetEntryId];
      if (!entry) {
        monster.aiState = MSTATE_STALKING;
        break;
      }
      entry.monsterPressure = Math.min(1, entry.monsterPressure + dt * 0.72);
      entry.peepMonsterVisible = monster.kind;

      if (monster.attackCooldown <= 0) {
        const pan = computeStereoPan(player, entry.x, entry.z);
        entry.rattleTimer = 0.55;
        pushNoisePing(state, entry.x, entry.z, 'attack');

        // Shake any furniture piece barricading this entry point!
        if (entry.furnitureBarricaded) {
          for (let fi = 0; fi < state.furniture.length; fi++) {
            if (state.furniture[fi].barricadingEntryId === entry.id) {
              state.furniture[fi].shakeTimer = 0.55;
            }
          }
        }

        const sec = getEntrySecurityScore(entry);
        const furnFactor = entry.furnitureBarricaded
          ? Math.max(0.32, 1 - Math.min(0.68, entry.furnitureReinforce * 0.16))
          : 1.0;
        const baseDmg =
          (10 + monster.aggression * 15) *
          (sec < 0.2 ? 1.5 : sec < 0.6 ? 1.05 : 0.68) *
          furnFactor;

        entry.integrity = Math.max(0, entry.integrity - baseDmg);

        if (entry.integrity < 60) entry.cracked = true;
        if (entry.boards > 0 && entry.integrity < 55 && nextRandom(state.rng) < 0.45) entry.boards--;

        pushAudioEvent(
          state,
          entry.kind === ENTRY_WINDOW && entry.integrity < 50 ? AUDIO_GLASS_CRACK : AUDIO_KNOCK,
          pan,
          0.92,
          randRange(state.rng, 0.78, 0.96)
        );
        if (nextRandom(state.rng) < 0.3) state.clockStoppedTimer = Math.max(state.clockStoppedTimer, 1.5);

        setStatusMessage(
          state,
          entry.furnitureBarricaded
            ? `WARNING: ${entry.label} slammed — furniture barricade holding!`
            : `WARNING: ${entry.label} is being forced!`,
          2.2
        );

        if (entry.integrity <= 0) {
          entry.breached = true;
          state.phase = PHASE_LOSE;
          state.breachEntryId = entry.id;
          state.breachMonsterKind = monster.kind;
          state.loseReason = `${monster.name} forced open the ${entry.label}!`;
          pushAudioEvent(state, AUDIO_BREACH, pan, 1.0, 1.0);
          triggerScare(state, SCARE_BREACH_KILL, { entryId: entry.id, monsterKind: monster.kind });
          return;
        }

        const slowBonus = entry.furnitureBarricaded ? 0.55 : 0;
        monster.attackCooldown = Math.max(1.25, 3.0 - monster.aggression * 1.4 + slowBonus);
      }

      if (monster.stateTimer <= 0) {
        entry.mimicPleaActive = false;
        entry.mimicPleaText = '';
        entry.peepMonsterVisible = -1;
        monster.peekingAtEntryId = -1;
        monster.aiState = MSTATE_RETREATING;
        monster.stateTimer = randRange(state.rng, 4.0, 7.5);
      }
      break;
    }

    case MSTATE_RETREATING: {
      monster.peekingAtEntryId = -1;
      const wp = YARD_WAYPOINTS[monster.waypointIdx % YARD_WAYPOINTS.length];
      moveTowards(monster, wp.x, wp.z, speed * 1.2, dt);
      if (monster.stateTimer <= 0) {
        monster.aiState = MSTATE_STALKING;
        monster.stateTimer = randRange(state.rng, 4.2, 8.2);
      }
      break;
    }

    default:
      monster.aiState = MSTATE_STALKING;
  }
}

export function stepSimulation(state, input, dt) {
  state.cameraShake = Math.max(0, state.cameraShake - dt * 1.85);
  if (state.statusMessageTimer > 0) {
    state.statusMessageTimer = Math.max(0, state.statusMessageTimer - dt);
    if (state.statusMessageTimer === 0) state.statusMessage = '';
  }

  // Decay acoustic noise pings & furniture shake timers
  for (let i = state.noisePings.length - 1; i >= 0; i--) {
    state.noisePings[i].age += dt;
    if (state.noisePings[i].age >= state.noisePings[i].maxAge) state.noisePings.splice(i, 1);
  }
  for (let i = 0; i < state.furniture.length; i++) {
    if (state.furniture[i].shakeTimer > 0) {
      state.furniture[i].shakeTimer = Math.max(0, state.furniture[i].shakeTimer - dt);
    }
  }

  if (state.phase === PHASE_LOSE || state.phase === PHASE_WIN || state.phase === PHASE_NIGHT_CLEAR) {
    if (state.scareState.timer > 0) state.scareState.timer = Math.max(0, state.scareState.timer - dt);
    state.scareState.flashAlpha = Math.max(0, state.scareState.flashAlpha - dt * 1.2);
    return;
  }

  if (state.phase !== PHASE_PLAYING) {
    state.simTime += dt;
    state.nextLightningTimer -= dt;
    state.lightningFlash = Math.max(0, state.lightningFlash - dt * 3.4);
    if (state.nextLightningTimer <= 0) {
      state.nextLightningTimer = randRange(state.rng, 5.5, 11.0);
      state.lightningFlash = state.photosensitiveMode ? 0.3 : 0.9;
    }
    return;
  }

  state.simTime += dt;
  state.tickCount++;

  // Handle Planning / Prep Phase (3:00 AM -> 3:14 AM)
  if (state.prepActive) {
    if (input.skipPrepJustPressed) {
      skipPrepPhase(state);
    } else {
      state.prepTimer = Math.max(0, state.prepTimer - dt);
      if (state.prepTimer <= 0) {
        skipPrepPhase(state);
      }
    }
    state.lampFlicker = 0.96 + 0.04 * Math.sin(state.simTime * 5.0);
    state.threatLevel = 0.08;
    state.clockTempo = 0.85;
    for (let i = 0; i < state.players.length; i++) {
      if (state.players[i].active && i === state.localPlayerId) {
        stepPlayer(state, state.players[i], input, dt);
      }
    }
    return;
  }

  state.stormTime += dt;
  state.nightProgress = Math.min(1, state.stormTime / NIGHT_DURATION_SECONDS);

  if (state.nightProgress >= 1.0) {
    state.powerOn = true;
    pushAudioEvent(state, AUDIO_WIN_DAWN, 0, 0.9, 1.0);
    if (state.nightNumber >= state.maxStoryNights) {
      state.phase = PHASE_WIN;
      setStatusMessage(state, '6:00 AM — All 5 nights survived!', 6.0);
    } else {
      state.phase = PHASE_NIGHT_CLEAR;
      setStatusMessage(state, `6:00 AM — Night ${state.nightNumber} survived.`, 6.0);
    }
    return;
  }

  let totalIntegrity = 0;
  let integrityCount = 0;
  let maxPressure = 0;
  for (let i = 0; i < state.entryPoints.length; i++) {
    const e = state.entryPoints[i];
    e.rattleTimer = Math.max(0, e.rattleTimer - dt);
    e.monsterPressure = Math.max(0, e.monsterPressure - dt * 0.14);
    e.mimicRevealTimer = Math.max(0, e.mimicRevealTimer - dt);
    if (e.monsterPressure > maxPressure) maxPressure = e.monsterPressure;
    if (e.kind !== ENTRY_BREAKER) {
      totalIntegrity += e.integrity;
      integrityCount++;
    }
  }
  state.houseIntegrity = integrityCount > 0 ? totalIntegrity / integrityCount : 100;

  if (state.powerOn) {
    state.breakerTripTimer -= dt * (1 + state.nightProgress * 0.45 + (state.nightNumber - 1) * 0.12);
    if (state.breakerTripTimer <= 0 && state.stormTime > 16) {
      state.powerOn = false;
      state.entryPoints[7].powerOn = false;
      state.lampBlackoutTimer = 0.9;
      state.clockStoppedTimer = 1.8;
      setStatusMessage(state, 'STORM SURGE: Breaker tripped in Utility Room!', 3.8);
      pushAudioEvent(state, AUDIO_BREAKER_TRIP, computeStereoPan(state.players[0], 7.25, -4.4), 0.95, 0.85);
    }
  }

  state.nextLightningTimer -= dt;
  state.lightningFlash = Math.max(0, state.lightningFlash - dt * 3.5);
  if (state.nextLightningTimer <= 0) {
    const stormFreq = Math.max(0.45, 1.0 - state.stormIntensity * 0.45);
    state.nextLightningTimer = randRange(state.rng, 7.5, 16.5) * stormFreq;
    state.lightningFlash = state.photosensitiveMode ? 0.32 : 0.95;
    state.pendingThunderDelay = randRange(state.rng, 0.25, 0.9);
    for (let i = 0; i < 7; i++) {
      if (state.entryPoints[i].peepMonsterVisible >= 0) {
        state.entryPoints[i].mimicRevealTimer = 2.0;
      }
    }
  }
  if (state.pendingThunderDelay > 0) {
    state.pendingThunderDelay = Math.max(0, state.pendingThunderDelay - dt);
    if (state.pendingThunderDelay === 0) {
      pushAudioEvent(state, AUDIO_THUNDER, randRange(state.rng, -0.6, 0.6), 0.65 + state.stormIntensity * 0.25, randRange(state.rng, 0.85, 1.12));
    }
  }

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

  state.nextCreakTimer -= dt;
  if (state.nextCreakTimer <= 0) {
    state.nextCreakTimer = randRange(state.rng, 6.0, 13.0);
    pushAudioEvent(state, AUDIO_CREAK, randRange(state.rng, -0.9, 0.9), randRange(state.rng, 0.25, 0.5), randRange(state.rng, 0.75, 1.15));
  }

  state.clockStoppedTimer = Math.max(0, state.clockStoppedTimer - dt);
  state.threatLevel = Math.min(
    1,
    0.18 + (state.nightNumber - 1) * 0.08 + state.nightProgress * 0.4 + maxPressure * 0.32 + (state.powerOn ? 0 : 0.16)
  );
  state.clockTempo = 1.0 + state.threatLevel * 0.75;

  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (!p.active) continue;
    if (i === state.localPlayerId) {
      stepPlayer(state, p, input, dt);
      if (state.phase === PHASE_LOSE) return;
    }
  }

  for (let i = 0; i < state.monsters.length; i++) {
    stepMonster(state, state.monsters[i], dt);
    if (state.phase === PHASE_LOSE) return;
  }

  updateScareSystem(state, input, dt);
}
