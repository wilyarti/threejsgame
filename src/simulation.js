// Pure fixed-timestep simulation logic for "DON'T LET THEM IN" (Don't Open the Door).
// Zero DOM, zero Three.js, zero Web Audio imports — runs cleanly in both browser and Node tests.
// Features:
//  - Opening flow: PHASE_DELIVERY (gated) -> PHASE_DISHES (random SMS alert) -> 60s PHASE_PREP -> PHASE_PLAYING
//  - Interior doors on every room with single per-room key deadlocking BOTH doors of that room
//  - Furniture-disguise mimics that erupt on [G] grab and can be isolated (MSTATE_TRAPPED) in sealed rooms
//  - Perimeter monster routing + exterior AABB clamping so exterior monsters never clip through walls

import {
  PHASE_PLAYING,
  PHASE_CHORES,
  PHASE_DELIVERY,
  PHASE_DISHES,
  PHASE_PREP,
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
  PLAYER_JUMP_VELOCITY,
  PLAYER_GRAVITY,
  CEILING_HATCH_RANGE,
  PLAYER_STAMINA_DRAIN,
  PLAYER_STAMINA_REGEN,
  INTERACT_RANGE,
  INTERIOR_DOOR_RANGE,
  CHORE_RANGE,
  PICKUP_RANGE,
  FURNITURE_GRAB_RANGE,
  FURNITURE_BARRICADE_DIST,
  MONSTER_EXT_MARGIN,
  ENTRY_DOOR,
  ENTRY_WINDOW,
  ENTRY_HATCH,
  ENTRY_BREAKER,
  PICKUP_BATTERY,
  PICKUP_HAMMER,
  PICKUP_PLANKS,
  PICKUP_GUN,
  PICKUP_AMMO,
  PICKUP_KEY,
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
  MSTATE_DISGUISED,
  MSTATE_CHASING,
  MSTATE_TRAPPED,
  SCARE_BREACH_KILL,
  SCARE_OPENED_DOOR,
  SCARE_FURNITURE_MIMIC,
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
  AUDIO_PHONE_BUZZ,
  AUDIO_CHORE_DONE,
  AUDIO_PICKUP,
  AUDIO_GUNSHOT,
  AUDIO_GUN_EMPTY,
  AUDIO_KEYPAD_BEEP,
  AUDIO_KEYPAD_OK,
  AUDIO_KEYPAD_ERR,
  AUDIO_HATCH_CLATTER,
  AUDIO_DOOR_TOGGLE,
  AUDIO_DEADLOCK,
  AUDIO_ROOM_SEALED,
  AUDIO_MIMIC_ERUPT,
} from './constants.js';
import {
  ROOMS,
  WALL_SEGMENTS,
  STATIC_FURNITURE,
  YARD_WAYPOINTS,
  EXTERIOR_CORNERS,
  HOUSE_MIN_X,
  HOUSE_MAX_X,
  HOUSE_MIN_Z,
  HOUSE_MAX_Z,
  findRoomName,
  findRoomId,
} from './houseLayout.js';
import { nextRandom, randRange } from './rng.js';
import {
  pushAudioEvent,
  pushNoisePing,
  getEntrySecurityScore,
  computeStereoPan,
  resetForNight,
  getFurnitureHalfExtents,
  hasKeyForInteriorDoor,
  isRoomSealed,
  isMonsterTrappedInRoom,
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

function getInteriorDoorAABB(door) {
  const halfThick = 0.14;
  if (door.axis === 'z') {
    return {
      minX: door.x - halfThick,
      maxX: door.x + halfThick,
      minZ: door.z - door.width * 0.5,
      maxZ: door.z + door.width * 0.5,
    };
  }
  return {
    minX: door.x - door.width * 0.5,
    maxX: door.x + door.width * 0.5,
    minZ: door.z - halfThick,
    maxZ: door.z + halfThick,
  };
}

// Slab intersection test: does 2D segment (ax,az)->(bx,bz) intersect AABB [minX,maxX]x[minZ,maxZ]?
function segmentIntersectsAABB(ax, az, bx, bz, minX, maxX, minZ, maxZ) {
  const dx = bx - ax;
  const dz = bz - az;
  let tmin = 0;
  let tmax = 1;

  if (Math.abs(dx) < 1e-6) {
    if (ax < minX || ax > maxX) return false;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - ax) * inv;
    let t2 = (maxX - ax) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  if (Math.abs(dz) < 1e-6) {
    if (az < minZ || az > maxZ) return false;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - az) * inv;
    let t2 = (maxZ - az) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  return true;
}

// Clamp non-breaching exterior monster strictly outside the expanded exterior house AABB.
export function clampMonsterOutsideHouse(monster) {
  if (monster.breachedEntryId >= 0 || monster.insideHouse) return;
  const minX = HOUSE_MIN_X - MONSTER_EXT_MARGIN;
  const maxX = HOUSE_MAX_X + MONSTER_EXT_MARGIN;
  const minZ = HOUSE_MIN_Z - MONSTER_EXT_MARGIN;
  const maxZ = HOUSE_MAX_Z + MONSTER_EXT_MARGIN;

  if (monster.x > minX && monster.x < maxX && monster.z > minZ && monster.z < maxZ) {
    const dLeft = monster.x - minX;
    const dRight = maxX - monster.x;
    const dNorth = monster.z - minZ;
    const dSouth = maxZ - monster.z;
    const m = Math.min(dLeft, dRight, dNorth, dSouth);
    if (m === dLeft) monster.x = minX;
    else if (m === dRight) monster.x = maxX;
    else if (m === dNorth) monster.z = minZ;
    else monster.z = maxZ;
  }
}

// Route smoothly around the exterior corners whenever a straight line would cut through the house.
function moveTowardsOutsideHouse(monster, tx, tz, speed, dt) {
  const minX = HOUSE_MIN_X - MONSTER_EXT_MARGIN;
  const maxX = HOUSE_MAX_X + MONSTER_EXT_MARGIN;
  const minZ = HOUSE_MIN_Z - MONSTER_EXT_MARGIN;
  const maxZ = HOUSE_MAX_Z + MONSTER_EXT_MARGIN;

  let goalX = tx;
  let goalZ = tz;
  if (goalX > minX && goalX < maxX && goalZ > minZ && goalZ < maxZ) {
    const dL = goalX - minX;
    const dR = maxX - goalX;
    const dN = goalZ - minZ;
    const dS = maxZ - goalZ;
    const mm = Math.min(dL, dR, dN, dS);
    if (mm === dL) goalX = minX;
    else if (mm === dR) goalX = maxX;
    else if (mm === dN) goalZ = minZ;
    else goalZ = maxZ;
  }

  let steerX = goalX;
  let steerZ = goalZ;

  if (segmentIntersectsAABB(monster.x, monster.z, goalX, goalZ, minX + 0.05, maxX - 0.05, minZ + 0.05, maxZ - 0.05)) {
    let bestCorner = null;
    let bestCost = Infinity;
    for (let i = 0; i < EXTERIOR_CORNERS.length; i++) {
      const c = EXTERIOR_CORNERS[i];
      if (segmentIntersectsAABB(monster.x, monster.z, c.x, c.z, minX + 0.08, maxX - 0.08, minZ + 0.08, maxZ - 0.08)) {
        continue;
      }
      const cost = Math.hypot(c.x - monster.x, c.z - monster.z) + Math.hypot(goalX - c.x, goalZ - c.z);
      if (cost < bestCost) {
        bestCost = cost;
        bestCorner = c;
      }
    }
    if (bestCorner) {
      steerX = bestCorner.x;
      steerZ = bestCorner.z;
    } else {
      let near = EXTERIOR_CORNERS[0];
      let nearD = Infinity;
      for (let i = 0; i < EXTERIOR_CORNERS.length; i++) {
        const c = EXTERIOR_CORNERS[i];
        const d = Math.hypot(c.x - monster.x, c.z - monster.z);
        if (d < nearD) { nearD = d; near = c; }
      }
      steerX = near.x;
      steerZ = near.z;
    }
  }

  const dx = steerX - monster.x;
  const dz = steerZ - monster.z;
  const dist = Math.hypot(dx, dz);
  if (dist > 0.05) {
    const step = Math.min(dist, speed * dt);
    monster.x += (dx / dist) * step;
    monster.z += (dz / dist) * step;
    monster.yaw = Math.atan2(dx, dz);
    monster.walkPhase += dt * (speed * 2.2);
  }

  clampMonsterOutsideHouse(monster);
  return Math.hypot(goalX - monster.x, goalZ - monster.z) < 0.25;
}

function collidesInteriorMonsterWithWorld(state, x, z, r) {
  if (
    x < HOUSE_MIN_X + r + 0.15 ||
    x > HOUSE_MAX_X - r - 0.15 ||
    z < HOUSE_MIN_Z + r + 0.15 ||
    z > HOUSE_MAX_Z - r - 0.15
  ) {
    return true;
  }
  for (let i = 0; i < WALL_SEGMENTS.length; i++) {
    const w = WALL_SEGMENTS[i];
    if (circleIntersectsAABB(x, z, r, w.minX, w.maxX, w.minZ, w.maxZ)) return true;
  }
  for (let i = 0; i < state.interiorDoors.length; i++) {
    const d = state.interiorDoors[i];
    if (d.open) continue;
    const box = getInteriorDoorAABB(d);
    if (circleIntersectsAABB(x, z, r, box.minX, box.maxX, box.minZ, box.maxZ)) return true;
  }
  return false;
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

  for (let i = 0; i < state.interiorDoors.length; i++) {
    const d = state.interiorDoors[i];
    if (d.open) continue;
    const box = getInteriorDoorAABB(d);
    if (circleIntersectsAABB(x, z, r, box.minX, box.maxX, box.minZ, box.maxZ)) return true;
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
    if (f.y > 0.45) continue;
    const { hw, hd } = getFurnitureHalfExtents(f);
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

  for (let i = 0; i < state.interiorDoors.length; i++) {
    const door = state.interiorDoors[i];
    if (door.open) continue;
    const box = getInteriorDoorAABB(door);
    if (aabbIntersectsAABB(minX, minZ, maxX, maxZ, box.minX, box.minZ, box.maxX, box.maxZ)) {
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

  const self = state.furniture[selfId];
  const selfY = self ? self.y : 0;
  for (let i = 0; i < state.furniture.length; i++) {
    if (i === selfId) continue;
    const other = state.furniture[i];
    if (self && other.stackedOnId === selfId) continue;
    if (Math.abs(other.y - selfY) > 0.35 && other.y > 0.35) continue;
    if (selfY > 0.35 && other.y < 0.1) continue;
    const { hw: ohw, hd: ohd } = getFurnitureHalfExtents(other);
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
      if (e.breached || !e.canFurnitureBarricade) continue;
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
      e.furnitureReinforce += (f.strength || f.mass);
    }
  }
}

export function canGrabFurnitureNow(state) {
  if (state.phase === PHASE_DELIVERY || state.phase === PHASE_DISHES || state.phase === PHASE_CHORES) {
    return false;
  }
  return state.inventory.suppliesCollected >= 1;
}

// Compute escalating clock/metronome BPM based on phase, countdown, threat, low battery, and dawn progress.
export function computeClockBpm(state) {
  if (state.phase === PHASE_DELIVERY || state.phase === PHASE_DISHES || state.phase === PHASE_CHORES) {
    return 52;
  }
  if (state.prepActive || state.phase === PHASE_PREP) {
    const p = 1 - Math.max(0, Math.min(1, state.prepTimer / Math.max(1, state.prepDuration)));
    return Math.round(85 + p * 65); // 85 -> 150 BPM across the 60s lockdown!
  }
  const player = state.players[state.localPlayerId];
  const lowBatBonus = player && player.battery < 25 ? 16 : 0;
  let activeKnocks = 0;
  for (let i = 0; i < 7; i++) {
    if (state.entryPoints[i].mimicPleaActive || state.entryPoints[i].monsterPressure > 0.35) activeKnocks++;
  }
  const knockBonus = Math.min(20, activeKnocks * 9);
  const raw = 96 + state.threatLevel * 44 + state.nightProgress * 22 + knockBonus + lowBatBonus;
  return Math.round(Math.min(192, raw));
}

// Fire urgent text message from Mum and launch the 60-second Lockdown Scavenge Phase
export function triggerPhoneAlertAndStartPrep(state) {
  state.phase = PHASE_PREP;
  state.prepActive = true;
  state.prepTimer = state.prepDuration;
  state.waterRunning = false;
  const msgText = "LOCK THE DOORS NOW. DON'T LET ANYONE IN. Whatever just rang the bell isn't human.";
  state.phoneAlert.active = true;
  state.phoneAlert.timer = 7.5;
  state.phoneAlert.sender = 'MUM';
  state.phoneAlert.text = msgText;
  state.phoneMessages.unshift({
    sender: 'MUM',
    time: '3:00 AM',
    text: msgText,
  });
  state.clockBpm = computeClockBpm(state);
  state.clockTempo = state.clockBpm / 60;
  pushAudioEvent(state, AUDIO_PHONE_BUZZ, 0, 0.95, 1.0);
  setStatusMessage(state, '60s LOCKDOWN: Grab keys & supplies, then lock down the house!', 4.2);
}

export function acceptDelivery(state) {
  if (state.phase !== PHASE_DELIVERY && state.phase !== PHASE_CHORES) return false;
  if (!state.frontDoorUnlockedForDelivery) {
    setStatusMessage(state, 'Check Phone [P] for the 4-digit code & unlock the Front Door keypad first!', 3.0);
    return false;
  }
  state.deliveryAccepted = true;
  const delChore = state.chores.find((c) => c.key === 'delivery');
  if (delChore) {
    delChore.progress = 1;
    delChore.completed = true;
  }
  state.choresCompletedCount = Math.max(state.choresCompletedCount, 1);
  state.phase = PHASE_DISHES;
  pushAudioEvent(state, AUDIO_CHORE_DONE, 0, 0.78, 1.0);
  setStatusMessage(state, 'Delivery brought inside. Head to the Kitchen sink to wash the dishes!', 3.8);
  return true;
}

export function skipChoresPhase(state) {
  if (state.phase !== PHASE_CHORES && state.phase !== PHASE_DELIVERY && state.phase !== PHASE_DISHES) return false;
  triggerPhoneAlertAndStartPrep(state);
  return true;
}

export function skipPrepPhase(state) {
  if (!state.prepActive && state.phase !== PHASE_PREP) return false;
  state.phase = PHASE_PLAYING;
  state.prepActive = false;
  state.prepTimer = 0;
  state.stormTime = 0;
  state.clockBpm = computeClockBpm(state);
  state.clockTempo = state.clockBpm / 60;
  setStatusMessage(state, "3:14 AM — Storm hits! Don't open the door.", 3.8);
  pushAudioEvent(state, AUDIO_THUNDER, 0, 0.88, 0.92);
  return true;
}

// --- Furniture-Disguise Mimic & Room Isolation System ---

export function disguiseMonsterAsFurniture(state, monsterKind, furnitureId) {
  const m = state.monsters[monsterKind];
  const f = state.furniture[furnitureId];
  if (!m || !f) return false;
  m.active = true;
  m.insideHouse = true;
  m.aiState = MSTATE_DISGUISED;
  m.disguisedFurnitureId = f.id;
  m.trappedRoomId = '';
  m.peekingAtEntryId = -1;
  m.x = f.x;
  m.z = f.z;
  f.disguiseTellTimer = 0;
  return true;
}

export function eruptDisguisedMimic(state, monster, furniture) {
  if (!monster || monster.aiState !== MSTATE_DISGUISED) return false;
  const player = state.players[state.localPlayerId];
  monster.disguisedFurnitureId = -1;
  monster.aiState = MSTATE_CHASING;
  monster.insideHouse = true;
  monster.stateTimer = 18;

  // Position safely slightly away from furniture toward player inside room
  const dx = player.x - furniture.x;
  const dz = player.z - furniture.z;
  const dist = Math.hypot(dx, dz) || 1;
  monster.x = furniture.x + (dx / dist) * 0.45;
  monster.z = furniture.z + (dz / dist) * 0.45;
  monster.yaw = Math.atan2(dx, dz);

  triggerScare(state, SCARE_FURNITURE_MIMIC, { monsterKind: monster.kind });
  pushNoisePing(state, monster.x, monster.z, 'attack');
  setStatusMessage(
    state,
    `MIMIC! ${monster.name} burst out of ${furniture.label}! Close & deadlock [K] the room!`,
    4.2
  );
  return true;
}

export function checkAndTrapMonstersInSealedRooms(state) {
  let trappedAny = false;
  for (let i = 0; i < state.monsters.length; i++) {
    const m = state.monsters[i];
    if (!m.active || !m.insideHouse) continue;
    if (m.aiState !== MSTATE_CHASING && m.aiState !== MSTATE_DISGUISED) continue;
    const roomId = findRoomId(m.x, m.z);
    if (!roomId || roomId === 'hallway') continue;
    if (isRoomSealed(state, roomId)) {
      m.aiState = MSTATE_TRAPPED;
      m.trappedRoomId = roomId;
      m.disguisedFurnitureId = -1;
      m.trappedThumpTimer = 2.0;
      state.mimicsTrappedCount++;
      trappedAny = true;
      pushAudioEvent(state, AUDIO_ROOM_SEALED, 0, 0.92, 0.9);
      const roomDef = ROOMS.find((r) => r.id === roomId);
      const rName = roomDef ? roomDef.name : roomId;
      setStatusMessage(
        state,
        roomId === 'utility'
          ? `${m.name} SEALED inside ${rName}! Switchboard blocked until released.`
          : `${m.name} SEALED & TRAPPED inside ${rName}!`,
        4.0
      );
    }
  }
  return trappedAny;
}

export function releaseMonstersFromRoom(state, roomId) {
  let releasedAny = false;
  for (let i = 0; i < state.monsters.length; i++) {
    const m = state.monsters[i];
    if (m.active && m.aiState === MSTATE_TRAPPED && m.trappedRoomId === roomId) {
      m.aiState = MSTATE_CHASING;
      m.trappedRoomId = '';
      m.stateTimer = 18;
      releasedAny = true;
      setStatusMessage(state, `${m.name} escaped! Lure it out & re-trap it!`, 3.2);
    }
  }
  return releasedAny;
}

// --- Interior Door Controls ---

function findLookedAtInteriorDoor(state, player) {
  const fx = -Math.sin(player.yaw);
  const fz = -Math.cos(player.yaw);
  let bestId = -1;
  let bestScore = -999;

  for (let i = 0; i < state.interiorDoors.length; i++) {
    const d = state.interiorDoors[i];
    const dx = d.x - player.x;
    const dz = d.z - player.z;
    const dist = Math.hypot(dx, dz);
    if (dist > INTERIOR_DOOR_RANGE) continue;
    const dot = (dx * fx + dz * fz) / (dist || 1);
    if (dot < 0.35 && dist > 1.35) continue;
    const score = dot * 1.8 - dist * 0.4;
    if (score > bestScore) {
      bestScore = score;
      bestId = d.id;
    }
  }
  return bestId;
}

export function toggleInteriorDoorOpen(state, doorId) {
  const door = state.interiorDoors[doorId];
  if (!door) return false;
  if (door.deadlocked) {
    setStatusMessage(state, `${door.label} is DEADLOCKED. Press [K] with the room key to unlock.`, 2.4);
    pushAudioEvent(state, AUDIO_LOCK, 0, 0.45, 0.72);
    return false;
  }
  door.open = !door.open;
  pushAudioEvent(state, AUDIO_DOOR_TOGGLE, 0, 0.62, door.open ? 1.1 : 0.88);
  setStatusMessage(state, `${door.label} ${door.open ? 'opened' : 'closed'}.`, 1.4);
  return true;
}

export function toggleInteriorDoorDeadlock(state, doorId) {
  const door = state.interiorDoors[doorId];
  if (!door) return false;
  if (door.open) {
    setStatusMessage(state, `Close ${door.label} [E] before deadlocking it.`, 1.8);
    return false;
  }
  if (!hasKeyForInteriorDoor(state.inventory, door)) {
    const needName = door.roomIds.map((r) => r.toUpperCase()).join(' or ');
    setStatusMessage(state, `Need ${needName} KEY to deadlock ${door.label}!`, 2.4);
    pushAudioEvent(state, AUDIO_KEYPAD_ERR, 0, 0.45, 1.15);
    return false;
  }
  door.deadlocked = !door.deadlocked;
  pushAudioEvent(state, AUDIO_DEADLOCK, 0, 0.82, door.deadlocked ? 0.92 : 1.18);
  if (door.deadlocked) {
    setStatusMessage(state, `${door.label} DEADLOCKED.`, 2.0);
    checkAndTrapMonstersInSealedRooms(state);
  } else {
    setStatusMessage(state, `${door.label} deadlock removed.`, 2.0);
    for (let i = 0; i < door.roomIds.length; i++) {
      releaseMonstersFromRoom(state, door.roomIds[i]);
    }
  }
  return true;
}

export function collectPickup(state, player, pickupId) {
  const p = state.pickups[pickupId];
  if (!p || p.collected) return false;
  p.collected = true;
  const inv = state.inventory;
  inv.suppliesCollected++;
  let msg = `Picked up ${p.label}`;

  if (p.kind === PICKUP_BATTERY) {
    player.battery = Math.min(100, player.battery + p.value);
    inv.batteriesPicked++;
    msg = `Batteries grabbed! Flashlight at ${Math.round(player.battery)}%`;
  } else if (p.kind === PICKUP_HAMMER) {
    inv.hasHammer = true;
    inv.nails += p.value;
    msg = `Hammer & Nails grabbed! (+${p.value} nails — can now board entries)`;
  } else if (p.kind === PICKUP_PLANKS) {
    inv.planks += p.value;
    msg = `Boarding Planks grabbed! (Total: ${inv.planks})`;
  } else if (p.kind === PICKUP_GUN) {
    inv.hasGun = true;
    inv.ammo += p.value;
    msg = `Home-Defense Gun ready! (${inv.ammo} shells — press [X] or Right-Click)`;
  } else if (p.kind === PICKUP_AMMO) {
    inv.ammo += p.value;
    msg = `Shells grabbed! (Ammo: ${inv.ammo})`;
  } else if (p.kind === PICKUP_KEY) {
    inv.keys[p.roomKey] = true;
    msg = `${p.label} collected! Deadlocks ALL doors of that room [K].`;
  }

  pushAudioEvent(state, AUDIO_PICKUP, 0, 0.72, 1.0 + (p.kind * 0.06));
  setStatusMessage(state, msg, 2.8);
  return true;
}

export function fireGun(state) {
  const inv = state.inventory;
  const player = state.players[state.localPlayerId];
  if (!inv.hasGun || inv.gunCooldown > 0) return false;
  if (inv.ammo <= 0) {
    inv.gunCooldown = 0.35;
    pushAudioEvent(state, AUDIO_GUN_EMPTY, 0, 0.55, 1.0);
    setStatusMessage(state, 'Click — out of shells!', 1.5);
    return false;
  }

  inv.ammo--;
  inv.gunCooldown = 0.75;
  inv.gunFlashTimer = 0.14;
  state.cameraShake = Math.max(state.cameraShake, 0.68);
  player.sanity = Math.max(0, player.sanity - 6);
  pushAudioEvent(state, AUDIO_GUNSHOT, 0, 1.0, 0.96);
  pushNoisePing(state, player.x, player.z, 'gunshot');

  const fx = -Math.sin(player.yaw);
  const fz = -Math.cos(player.yaw);
  let staggered = null;

  for (let i = 0; i < state.monsters.length; i++) {
    const m = state.monsters[i];
    if (!m.active || m.aiState === MSTATE_TRAPPED) continue;
    const dx = m.x - player.x;
    const dz = m.z - player.z;
    const dist = Math.hypot(dx, dz);
    const dot = (dx * fx + dz * fz) / (dist || 1);
    const atLookedEntry = player.lookingAtEntryId >= 0 && m.peekingAtEntryId === player.lookingAtEntryId;
    if (atLookedEntry || (dist < 11.5 && dot > 0.52 && (m.peekingAtEntryId >= 0 || m.aiState === MSTATE_ATTACKING || m.aiState === MSTATE_LURING || m.aiState === MSTATE_CHASING))) {
      staggered = m;
      break;
    }
  }

  if (staggered) {
    const eid = staggered.peekingAtEntryId >= 0 ? staggered.peekingAtEntryId : staggered.targetEntryId;
    if (!staggered.insideHouse && eid >= 0 && state.entryPoints[eid]) {
      const e = state.entryPoints[eid];
      e.peepMonsterVisible = -1;
      e.mimicPleaActive = false;
      e.mimicPleaText = '';
    }
    staggered.peekingAtEntryId = -1;
    staggered.staggerTimer = 3.5;
    if (!staggered.insideHouse) {
      staggered.aiState = MSTATE_RETREATING;
      staggered.stateTimer = 7.5;
    }
    state.tricksResisted++;
    setStatusMessage(state, `BLASTED ${staggered.name}! It staggered back — noise attracted others!`, 3.0);
  } else {
    setStatusMessage(state, 'BANG! Missed — loud shot echoed outside!', 2.4);
  }

  for (let i = 0; i < state.monsters.length; i++) {
    const m = state.monsters[i];
    if (m.active && m !== staggered && m.aiState === MSTATE_STALKING) {
      m.stateTimer = Math.min(m.stateTimer, 1.8);
    }
  }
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

function findLookedAtChore(state, player) {
  if (state.phase !== PHASE_DELIVERY && state.phase !== PHASE_DISHES && state.phase !== PHASE_CHORES) return -1;
  const fx = -Math.sin(player.yaw);
  const fz = -Math.cos(player.yaw);
  let bestId = -1;
  let bestScore = -999;

  for (let i = 0; i < state.chores.length; i++) {
    const c = state.chores[i];
    if (c.completed) continue;
    if (state.phase === PHASE_DELIVERY && c.key !== 'delivery') continue;
    if (state.phase === PHASE_DISHES && c.key !== 'dishes') continue;
    const dx = c.x - player.x;
    const dz = c.z - player.z;
    const dist = Math.hypot(dx, dz);
    if (dist > CHORE_RANGE) continue;
    const dot = (dx * fx + dz * fz) / (dist || 1);
    if (dot < 0.25 && dist > 1.35) continue;
    const score = dot * 1.5 - dist * 0.45;
    if (score > bestScore) {
      bestScore = score;
      bestId = c.id;
    }
  }
  return bestId;
}

function findLookedAtPickup(state, player) {
  if (state.phase === PHASE_DELIVERY || state.phase === PHASE_DISHES) return -1;
  const fx = -Math.sin(player.yaw);
  const fz = -Math.cos(player.yaw);
  let bestId = -1;
  let bestScore = -999;

  for (let i = 0; i < state.pickups.length; i++) {
    const p = state.pickups[i];
    if (p.collected) continue;
    const dx = p.x - player.x;
    const dz = p.z - player.z;
    const dist = Math.hypot(dx, dz);
    if (dist > PICKUP_RANGE) continue;
    const dot = (dx * fx + dz * fz) / (dist || 1);
    if (dot < 0.2 && dist > 1.15) continue;
    const score = dot * 1.6 - dist * 0.45;
    if (score > bestScore) {
      bestScore = score;
      bestId = p.id;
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

export function submitKeypadCode(state, code) {
  const clean = String(code || '').trim();
  const frontDoor = state.entryPoints[0];
  if (clean === state.frontDoorCode) {
    frontDoor.locked = !frontDoor.locked;
    if (!frontDoor.locked && state.phase === PHASE_DELIVERY) {
      state.frontDoorUnlockedForDelivery = true;
    }
    state.keypadOpen = false;
    state.keypadInput = '';
    pushAudioEvent(state, AUDIO_KEYPAD_OK, 0, 0.85, 1.0);
    setStatusMessage(
      state,
      frontDoor.locked
        ? 'Front Door LOCKED via keypad.'
        : state.phase === PHASE_DELIVERY
          ? 'Front Door UNLOCKED! Press [E] at the mat to accept delivery.'
          : 'Front Door UNLOCKED via keypad!',
      2.8
    );
    return { ok: true, locked: frontDoor.locked };
  }
  state.keypadInput = '';
  state.keypadErrorTimer = 0.85;
  const player = state.players[state.localPlayerId];
  player.sanity = Math.max(0, player.sanity - 8);
  state.threatLevel = Math.min(1, state.threatLevel + 0.14);
  pushAudioEvent(state, AUDIO_KEYPAD_ERR, 0, 0.9, 0.92);
  pushNoisePing(state, frontDoor.x, frontDoor.z, 'attack');
  setStatusMessage(state, 'WRONG KEYPAD CODE! Loud alarm echoed outside!', 2.6);
  for (let i = 0; i < state.monsters.length; i++) {
    const m = state.monsters[i];
    if (m.active && m.aiState === MSTATE_STALKING) m.stateTimer = Math.min(m.stateTimer, 1.6);
  }
  return { ok: false, locked: frontDoor.locked };
}

export function rotateGrabbedFurniture(state, player, dir = 1) {
  if (player.grabbedFurnitureId < 0) return false;
  const f = state.furniture[player.grabbedFurnitureId];
  if (!f) return false;
  const prevRot = f.rotSteps;
  f.rotSteps = (f.rotSteps + dir + 4) & 3;
  const { hw, hd } = getFurnitureHalfExtents(f);
  if (f.y < 0.1 && collidesFurnitureWithWorld(state, f.x, f.z, hw * 2, hd * 2, f.id)) {
    f.rotSteps = prevRot;
    setStatusMessage(state, `No room to rotate ${f.label} here.`, 1.4);
    return false;
  }
  updateFurnitureBarricades(state);
  pushAudioEvent(state, AUDIO_FURNITURE_DRAG, 0, 0.38, 1.15);
  setStatusMessage(state, `Rotated ${f.label} (${f.rotSteps * 90}°)`, 1.2);
  return true;
}

export function toggleStackGrabbedFurniture(state, player) {
  if (player.grabbedFurnitureId < 0) return false;
  const f = state.furniture[player.grabbedFurnitureId];
  if (!f) return false;

  if (f.stackedOnId >= 0) {
    f.stackedOnId = -1;
    f.y = 0;
    updateFurnitureBarricades(state);
    setStatusMessage(state, `Unstacked ${f.label} to floor.`, 1.5);
    return true;
  }

  let best = null;
  let bestDist = 1.9;
  for (let i = 0; i < state.furniture.length; i++) {
    if (i === f.id) continue;
    const other = state.furniture[i];
    if (other.grabbedBy >= 0) continue;
    const nextY = other.y + other.h;
    if (nextY + f.h > 2.65) continue;
    const d = Math.hypot(other.x - f.x, other.z - f.z);
    if (d < bestDist) {
      bestDist = d;
      best = other;
    }
  }
  if (!best) {
    setStatusMessage(state, 'Move closer to another piece of furniture to stack [T].', 1.8);
    return false;
  }
  f.x = best.x;
  f.z = best.z;
  f.y = best.y + best.h;
  f.stackedOnId = best.id;
  f.grabbedBy = -1;
  player.grabbedFurnitureId = -1;
  updateFurnitureBarricades(state);
  pushAudioEvent(state, AUDIO_BARRICADE, 0, 0.55, 1.1);
  setStatusMessage(state, `Stacked ${f.label} onto ${best.label}!`, 2.2);
  return true;
}

export function tryEngageCeilingBolt(state, player, boltIdx) {
  const hatch = state.ceilingHatch;
  if (!hatch || hatch.locked) return { ok: false, locked: Boolean(hatch && hatch.locked) };
  const dist = Math.hypot(player.x - hatch.x, player.z - hatch.z);
  if (dist > CEILING_HATCH_RANGE) {
    setStatusMessage(state, 'Stand beneath the attic hatch in the Hallway.', 1.6);
    return { ok: false, reason: 'too_far' };
  }
  if (player.grounded || player.y < 0.04) {
    setStatusMessage(state, 'Jump [Space] to reach the ceiling hatch bolts!', 1.8);
    return { ok: false, reason: 'not_airborne' };
  }

  const expected = hatch.sequence[hatch.step];
  if (boltIdx === expected) {
    hatch.boltStates[boltIdx] = true;
    hatch.step++;
    pushAudioEvent(state, AUDIO_LOCK, 0, 0.85, 1.18 + hatch.step * 0.12);
    if (hatch.step >= hatch.sequence.length) {
      hatch.locked = true;
      pushAudioEvent(state, AUDIO_BARRICADE, 0, 0.9, 0.88);
      setStatusMessage(state, 'Ceiling Attic Hatch LOCKED SECURE!', 3.0);
      return { ok: true, locked: true };
    }
    setStatusMessage(state, `Bolt ${hatch.sequenceLabels[hatch.step - 1]} latched! (${hatch.step}/${hatch.sequence.length})`, 1.8);
    return { ok: true, locked: false, step: hatch.step };
  }

  hatch.step = 0;
  hatch.boltStates[0] = false;
  hatch.boltStates[1] = false;
  hatch.boltStates[2] = false;
  hatch.clatterTimer = 0.65;
  player.sanity = Math.max(0, player.sanity - 5);
  pushAudioEvent(state, AUDIO_HATCH_CLATTER, 0, 0.92, 0.9);
  pushNoisePing(state, hatch.x, hatch.z, 'attack');
  setStatusMessage(state, `Wrong bolt! Sequence reset (${hatch.noteText}).`, 2.4);
  return { ok: false, reason: 'wrong_bolt', reset: true };
}

export function getInteractPrompt(entry, inv = null, state = null) {
  if (!entry) return '';
  if (entry.kind === ENTRY_BREAKER) {
    if (state && isMonsterTrappedInRoom(state, 'utility')) {
      return 'Switchboard BLOCKED — Mimic trapped inside!';
    }
    return entry.powerOn ? 'Breaker Online' : 'Hold [E] Restore Breaker';
  }
  if (entry.hasKeypad) {
    return entry.locked
      ? '[E] Front Door Keypad (LOCKED)'
      : '[E] Front Door Keypad (UNLOCKED — Enter 4-Digit Code)';
  }
  const canBoard = !inv || (inv.hasHammer && inv.planks > 0 && inv.nails > 0);
  if (entry.kind === ENTRY_WINDOW) {
    if (!entry.shuttersClosed) return `Hold [E] Close ${entry.label} Shutters`;
    if (entry.boards < entry.maxBoards) {
      return canBoard
        ? `Hold [E] Board Up (${entry.boards}/${entry.maxBoards})`
        : 'Need Hammer, Nails & Planks to board';
    }
    if (entry.integrity < 95) return canBoard ? `Hold [E] Reinforce ${entry.label}` : 'Need Hammer & Planks to reinforce';
    return entry.furnitureBarricaded ? `${entry.label} Barricaded` : `${entry.label} Secured`;
  }
  if (entry.kind === ENTRY_HATCH) {
    if (!entry.locked) return 'Hold [E] Latch Basement Hatch';
    if (entry.boards < entry.maxBoards) {
      return canBoard
        ? `Hold [E] Bar Hatch (${entry.boards}/${entry.maxBoards})`
        : 'Need Hammer, Nails & Planks to bar hatch';
    }
    if (entry.integrity < 95) return canBoard ? 'Hold [E] Reinforce Hatch' : 'Need Hammer & Planks to reinforce';
    return entry.furnitureBarricaded ? 'Basement Hatch Barricaded' : 'Basement Hatch Secured';
  }
  if (!entry.locked) return `Hold [E] Lock ${entry.label}`;
  if (entry.boards < entry.maxBoards) {
    return canBoard
      ? `Hold [E] Barricade ${entry.label} (${entry.boards}/${entry.maxBoards})`
      : 'Need Hammer, Nails & Planks to board';
  }
  if (entry.integrity < 95) return canBoard ? `Hold [E] Reinforce ${entry.label}` : 'Need Hammer & Planks to reinforce';
  return entry.furnitureBarricaded ? `${entry.label} Barricaded` : `${entry.label} Secured`;
}

export function startNextNight(state) {
  const next = state.nightNumber + 1;
  resetForNight(state, next);
  state.phase = PHASE_PREP;
  state.prepActive = true;
  state.prepTimer = state.prepDuration;
  setStatusMessage(state, `NIGHT ${next} — 60s LOCKDOWN! Grab keys & supplies before 3:14 AM!`, 4.0);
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

  // Gate furniture grabbing during opening phases and until at least 1 supply is collected!
  if (!canGrabFurnitureNow(state)) {
    setStatusMessage(
      state,
      state.phase === PHASE_DELIVERY || state.phase === PHASE_DISHES
        ? 'No barricading yet — finish the opening tasks first.'
        : 'Grab a lockdown supply first before moving furniture!',
      2.2
    );
    return false;
  }

  const targetId = player.lookingAtFurnitureId >= 0
    ? player.lookingAtFurnitureId
    : findLookedAtFurniture(state, player);
  if (targetId < 0) return false;
  const f = state.furniture[targetId];

  // Check if a mimic is hiding disguised as this piece of furniture!
  for (let i = 0; i < state.monsters.length; i++) {
    const m = state.monsters[i];
    if (m.active && m.aiState === MSTATE_DISGUISED && m.disguisedFurnitureId === f.id) {
      eruptDisguisedMimic(state, m, f);
      return true;
    }
  }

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
    state.monsters[kind].breachedEntryId = entry.id;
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

function canUseBoardSupplies(state) {
  return state.inventory.hasHammer && state.inventory.planks > 0 && state.inventory.nails > 0;
}

function consumeBoardSupply(state) {
  state.inventory.planks = Math.max(0, state.inventory.planks - 1);
  state.inventory.nails = Math.max(0, state.inventory.nails - 1);
}

function completeEntryInteraction(state, player, entry) {
  const pan = computeStereoPan(player, entry.x, entry.z);

  if (entry.kind === ENTRY_BREAKER) {
    if (isMonsterTrappedInRoom(state, 'utility')) {
      setStatusMessage(state, 'Switchboard Room is sealed with a mimic inside! Release & re-trap it first.', 3.2);
      return;
    }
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
    } else if (entry.canBoard && entry.boards < entry.maxBoards) {
      if (!canUseBoardSupplies(state)) {
        setStatusMessage(state, 'Need Hammer & Nails + Planks to board up!', 2.2);
        return;
      }
      consumeBoardSupply(state);
      entry.boards++;
      entry.integrity = Math.min(100, entry.integrity + 18);
      entry.cracked = false;
      setStatusMessage(state, `${entry.label} boarded (${entry.boards}/${entry.maxBoards}).`);
      pushAudioEvent(state, AUDIO_BARRICADE, pan, 0.92, randRange(state.rng, 0.92, 1.08));
    } else if (entry.integrity < 100) {
      if (!canUseBoardSupplies(state)) {
        setStatusMessage(state, 'Need Hammer & Nails + Planks to reinforce!', 2.2);
        return;
      }
      consumeBoardSupply(state);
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
    } else if (entry.canBoard && entry.boards < entry.maxBoards) {
      if (!canUseBoardSupplies(state)) {
        setStatusMessage(state, 'Need Hammer & Nails + Planks to barricade!', 2.2);
        return;
      }
      consumeBoardSupply(state);
      entry.boards++;
      entry.integrity = Math.min(100, entry.integrity + 18);
      setStatusMessage(state, `${entry.label} barricaded (${entry.boards}/${entry.maxBoards}).`);
      pushAudioEvent(state, AUDIO_BARRICADE, pan, 0.92, randRange(state.rng, 0.9, 1.05));
    } else if (entry.integrity < 100) {
      if (!canUseBoardSupplies(state)) {
        setStatusMessage(state, 'Need Hammer & Nails + Planks to reinforce!', 2.2);
        return;
      }
      consumeBoardSupply(state);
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
  if (state.keypadOpen || state.phoneOpen) return;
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
      setStatusMessage(state, 'Flashlight battery dead! Grab batteries.', 1.8);
    }
  }

  const isOpening = state.phase === PHASE_DELIVERY || state.phase === PHASE_DISHES || state.phase === PHASE_CHORES;

  if (player.flashlightOn) {
    const drainRate = isOpening
      ? 0.08
      : state.prepActive
        ? 0.25
        : state.powerOn
          ? 0.72
          : 1.45;
    player.battery = Math.max(0, player.battery - drainRate * dt);
    if (player.battery <= 0) player.flashlightOn = false;
  }

  state.inventory.gunCooldown = Math.max(0, state.inventory.gunCooldown - dt);
  state.inventory.gunFlashTimer = Math.max(0, state.inventory.gunFlashTimer - dt);
  if (input.fireGunJustPressed && !isOpening) {
    fireGun(state);
  }

  let moveF = 0;
  let moveR = 0;
  if (input.forward) moveF += 1;
  if (input.backward) moveF -= 1;
  if (input.right) moveR += 1;
  if (input.left) moveR -= 1;

  const mag = Math.hypot(moveF, moveR);
  player.isMoving = mag > 0.01;

  if (input.jumpJustPressed && player.grounded) {
    player.vy = PLAYER_JUMP_VELOCITY;
    player.grounded = false;
    pushAudioEvent(state, AUDIO_FOOTSTEP, 0, 0.35, 1.35);
  }
  if (!player.grounded || player.y > 0) {
    player.vy -= PLAYER_GRAVITY * dt;
    player.y += player.vy * dt;
    if (player.y <= 0) {
      player.y = 0;
      player.vy = 0;
      player.grounded = true;
    }
  }

  if (state.ceilingHatch && !state.ceilingHatch.locked && input.boltKeyJustPressed >= 0) {
    tryEngageCeilingBolt(state, player, input.boltKeyJustPressed);
  }

  const maxStamina = PLAYER_MAX_STAMINA + (player.maxStaminaBonus || 0);
  const dragging = player.grabbedFurnitureId >= 0;
  const draggedFurn = dragging ? state.furniture[player.grabbedFurnitureId] : null;
  const wantSprint = !dragging && !player.tired && input.sprint && player.isMoving && player.stamina > 4;
  player.isSprinting = wantSprint;

  if (dragging && player.isMoving) {
    const drain = draggedFurn.weightClass === 'heavy' ? 24 : draggedFurn.weightClass === 'medium' ? 16 : 12;
    player.stamina = Math.max(0, player.stamina - drain * dt);
  } else if (wantSprint) {
    player.stamina = Math.max(0, player.stamina - PLAYER_STAMINA_DRAIN * dt);
  } else {
    player.stamina = Math.min(maxStamina, player.stamina + PLAYER_STAMINA_REGEN * dt);
  }

  if (player.stamina < 18) player.tired = true;
  else if (player.stamina > 35) player.tired = false;

  const baseMoveSpeed = player.tired
    ? PLAYER_WALK_SPEED * 0.62
    : wantSprint
      ? PLAYER_SPRINT_SPEED
      : PLAYER_WALK_SPEED;
  const speed = dragging ? baseMoveSpeed * (draggedFurn.moveSpeedMult || 0.58) : baseMoveSpeed;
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
  if (input.rotateLeftJustPressed) rotateGrabbedFurniture(state, player, -1);
  if (input.rotateRightJustPressed) rotateGrabbedFurniture(state, player, 1);
  if (input.stackFurnitureJustPressed) toggleStackGrabbedFurniture(state, player);

  // Slide grabbed furniture smoothly ahead of player with wall/door/furniture AABB clamping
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

    const { hw: fhw, hd: fhd } = getFurnitureHalfExtents(f);
    const candX = f.x + (targetX - f.x) * lerp;
    if (!collidesFurnitureWithWorld(state, candX, f.z, fhw * 2, fhd * 2, f.id)) {
      f.x = candX;
    }
    const candZ = f.z + (targetZ - f.z) * lerp;
    if (!collidesFurnitureWithWorld(state, f.x, candZ, fhw * 2, fhd * 2, f.id)) {
      f.z = candZ;
    }
    for (let si = 0; si < state.furniture.length; si++) {
      if (state.furniture[si].stackedOnId === f.id) {
        state.furniture[si].x = f.x;
        state.furniture[si].z = f.z;
      }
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
    ? Math.min(100, player.sanity + 0.8 * dt)
    : !state.powerOn
      ? Math.max(0, player.sanity - 1.9 * dt)
      : player.sanity;

  // Check pickups, chores & interior doors
  player.lookingAtChoreId = findLookedAtChore(state, player);
  player.lookingAtPickupId = findLookedAtPickup(state, player);
  player.lookingAtInteriorDoorId = findLookedAtInteriorDoor(state, player);

  if (player.lookingAtPickupId >= 0 && input.interactJustPressed) {
    collectPickup(state, player, player.lookingAtPickupId);
    player.lookingAtPickupId = findLookedAtPickup(state, player);
    return;
  }

  // PHASE_DELIVERY & PHASE_DISHES chore interactions
  state.waterRunning = false;
  if (isOpening && player.lookingAtChoreId >= 0) {
    const chore = state.chores[player.lookingAtChoreId];
    if (chore.key === 'delivery') {
      if (input.interactJustPressed || input.interact) {
        if (!state.frontDoorUnlockedForDelivery) {
          if (input.interactJustPressed) {
            setStatusMessage(state, 'Unlock the Front Door keypad first! Read code in Phone [P].', 2.8);
          }
          player.choreHoldProgress = 0;
        } else {
          player.interactHolding = true;
          chore.progress = Math.min(1, chore.progress + dt / chore.duration);
          player.choreHoldProgress = chore.progress;
          if (chore.progress >= 1) {
            player.choreHoldProgress = 0;
            acceptDelivery(state);
            return;
          }
        }
      } else {
        player.choreHoldProgress = Math.max(0, player.choreHoldProgress - dt * 2.5);
      }
      return;
    } else if (chore.key === 'dishes') {
      if (input.interact) {
        state.waterRunning = true;
        player.interactHolding = true;
        chore.progress = Math.min(1, chore.progress + dt / chore.duration);
        player.choreHoldProgress = chore.progress;
        if (chore.progress >= state.dishesTriggerProgress && !state.dishesCompleted) {
          // Randomized dish-progress trigger!
          if (chore.progress >= 1) {
            chore.completed = true;
            state.dishesCompleted = true;
            state.dishesComposureBonus = true;
            player.maxStaminaBonus = 10;
            player.stamina = PLAYER_MAX_STAMINA + 10;
            player.sanity = Math.min(100, player.sanity + 10);
            state.choresCompletedCount++;
            pushAudioEvent(state, AUDIO_CHORE_DONE, 0, 0.82, 1.08);
            triggerPhoneAlertAndStartPrep(state);
            setStatusMessage(state, 'Dishes done (+10 Composure)! MUM: LOCK THE DOORS NOW!', 4.2);
            return;
          }
          triggerPhoneAlertAndStartPrep(state);
          return;
        }
        if (chore.progress >= 1) {
          chore.completed = true;
          state.dishesCompleted = true;
          state.dishesComposureBonus = true;
          player.maxStaminaBonus = 10;
          player.stamina = PLAYER_MAX_STAMINA + 10;
          player.sanity = Math.min(100, player.sanity + 10);
          state.choresCompletedCount++;
          player.choreHoldProgress = 0;
          pushAudioEvent(state, AUDIO_CHORE_DONE, 0, 0.82, 1.08);
          triggerPhoneAlertAndStartPrep(state);
          setStatusMessage(state, 'Dishes done (+10 Composure)! MUM: LOCK THE DOORS NOW!', 4.2);
          return;
        }
      } else {
        player.choreHoldProgress = Math.max(0, player.choreHoldProgress - dt * 2.5);
      }
      return;
    }
  } else {
    player.choreHoldProgress = 0;
  }

  // Interior door interaction ([E] open/close, [K] deadlock/unlock deadlock with matching room key)
  if (player.lookingAtInteriorDoorId >= 0) {
    if (input.deadlockJustPressed) {
      toggleInteriorDoorDeadlock(state, player.lookingAtInteriorDoorId);
      return;
    }
    if (input.interactJustPressed && findLookedAtEntry(state, player) < 0) {
      toggleInteriorDoorOpen(state, player.lookingAtInteriorDoorId);
      return;
    }
  }

  const lookId = findLookedAtEntry(state, player);
  player.lookingAtEntryId = lookId;

  if (lookId >= 0) {
    const entry = state.entryPoints[lookId];
    if (entry.hasKeypad && input.interactJustPressed && !state.keypadOpen) {
      state.keypadOpen = true;
      state.keypadInput = '';
      pushAudioEvent(state, AUDIO_KEYPAD_BEEP, 0, 0.45, 1.0);
      return;
    }

    // Block barricading/boarding/opening during opening Delivery & Dishes phases
    if (isOpening) {
      player.interactHolding = false;
      player.interactHoldProgress = 0;
      return;
    }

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

    const canBoard = canUseBoardSupplies(state);
    const needsLockOrShutter =
      (entry.kind === ENTRY_BREAKER && !entry.powerOn) ||
      (entry.kind === ENTRY_WINDOW && !entry.shuttersClosed) ||
      ((entry.kind === ENTRY_DOOR || entry.kind === ENTRY_HATCH) && !entry.locked);
    const needsBoardOrRepair =
      entry.kind !== ENTRY_BREAKER &&
      (entry.boards < entry.maxBoards || entry.integrity < 100);
    const needsAction = needsLockOrShutter || needsBoardOrRepair;

    if (input.interact && needsAction) {
      if (!needsLockOrShutter && needsBoardOrRepair && !canBoard) {
        if (input.interactJustPressed) {
          setStatusMessage(state, 'Need Hammer & Nails + Planks to board up!', 2.2);
        }
        player.interactHolding = false;
        player.interactHoldProgress = 0;
      } else {
        player.interactHolding = true;
        const req = getInteractDuration(entry);
        player.interactHoldProgress = Math.min(1, player.interactHoldProgress + dt / req);
        if (player.interactHoldProgress >= 1) {
          player.interactHoldProgress = 0;
          completeEntryInteraction(state, player, entry);
        }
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

function stepMonster(state, monster, dt) {
  if (
    !monster.active ||
    state.prepActive ||
    state.phase === PHASE_DELIVERY ||
    state.phase === PHASE_DISHES ||
    state.phase === PHASE_CHORES ||
    state.phase === PHASE_PREP
  ) {
    return;
  }

  const player = state.players[state.localPlayerId];

  // Handle furniture-disguise mimic state (subtle breathing tell)
  if (monster.aiState === MSTATE_DISGUISED) {
    const f = state.furniture[monster.disguisedFurnitureId];
    if (f) {
      monster.x = f.x;
      monster.z = f.z;
      f.disguiseTellTimer = (f.disguiseTellTimer || 0) + dt;
    }
    return;
  }

  // Handle permanently trapped mimic inside a sealed room
  if (monster.aiState === MSTATE_TRAPPED) {
    if (!isRoomSealed(state, monster.trappedRoomId)) {
      releaseMonstersFromRoom(state, monster.trappedRoomId);
      return;
    }
    monster.trappedThumpTimer = (monster.trappedThumpTimer || 2.5) - dt;
    if (monster.trappedThumpTimer <= 0) {
      monster.trappedThumpTimer = randRange(state.rng, 2.2, 4.4);
      const pan = computeStereoPan(player, monster.x, monster.z);
      pushAudioEvent(state, AUDIO_KNOCK, pan, 0.35, 0.62);
      pushNoisePing(state, monster.x, monster.z, 'knock');
      for (let di = 0; di < state.interiorDoors.length; di++) {
        const d = state.interiorDoors[di];
        if (d.roomIds.includes(monster.trappedRoomId)) d.thumpTimer = 0.45;
      }
    }
    return;
  }

  // Handle active interior chasing mimic (collides strictly with walls & closed/deadlocked interior doors!)
  if (monster.aiState === MSTATE_CHASING) {
    if (monster.staggerTimer > 0) {
      monster.staggerTimer = Math.max(0, monster.staggerTimer - dt);
      return;
    }
    const dx = player.x - monster.x;
    const dz = player.z - monster.z;
    const dist = Math.hypot(dx, dz) || 1;
    const chaseSpeed = 2.65 + (state.nightNumber - 1) * 0.18;
    const step = Math.min(dist, chaseSpeed * dt);
    const nx = monster.x + (dx / dist) * step;
    const nz = monster.z + (dz / dist) * step;

    if (!collidesInteriorMonsterWithWorld(state, nx, monster.z, 0.42)) {
      monster.x = nx;
    }
    if (!collidesInteriorMonsterWithWorld(state, monster.x, nz, 0.42)) {
      monster.z = nz;
    }
    monster.yaw = Math.atan2(dx, dz);
    monster.walkPhase += dt * chaseSpeed * 2.2;

    if (Math.hypot(player.x - monster.x, player.z - monster.z) < 0.92) {
      state.phase = PHASE_LOSE;
      state.breachMonsterKind = monster.kind;
      state.loseReason = `${monster.name} caught you inside the house!`;
      pushAudioEvent(state, AUDIO_BREACH, 0, 1.0, 0.95);
      triggerScare(state, SCARE_BREACH_KILL, { monsterKind: monster.kind });
    }
    return;
  }

  // Standard exterior monster behavior (strictly clamped outside house walls!)
  clampMonsterOutsideHouse(monster);

  if (monster.staggerTimer > 0) {
    monster.staggerTimer = Math.max(0, monster.staggerTimer - dt);
  }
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

  const baseSpeed = monster.kind === MONSTER_ANTLERED ? 2.55 : monster.kind === MONSTER_SHADOW ? 2.85 : 2.1;
  const speed = (baseSpeed + monster.aggression * 1.35) * (monster.staggerTimer > 0 ? 0.55 : 1.0);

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
      if (moveTowardsOutsideHouse(monster, wp.x, wp.z, speed, dt)) {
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
        monster.stateTimer = 3.5;
        break;
      }
      const reached = moveTowardsOutsideHouse(monster, entry.outsideX, entry.outsideZ, speed * 1.15, dt);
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

        if (entry.furnitureBarricaded) {
          let shovedAny = false;
          for (let fi = 0; fi < state.furniture.length; fi++) {
            const f = state.furniture[fi];
            if (f.barricadingEntryId === entry.id) {
              f.shakeTimer = 0.55;
              const str = f.strength || f.mass;
              const pushDist = str < 1.5 ? 0.95 : str < 2.5 ? 0.35 : 0.08;
              if (pushDist > 0.2 && f.y < 0.1) {
                const { hw: fhw, hd: fhd } = getFurnitureHalfExtents(f);
                const px = f.x - entry.nx * pushDist;
                const pz = f.z - entry.nz * pushDist;
                if (!collidesFurnitureWithWorld(state, px, pz, fhw * 2, fhd * 2, f.id)) {
                  f.x = px;
                  f.z = pz;
                  shovedAny = true;
                  for (let si = 0; si < state.furniture.length; si++) {
                    if (state.furniture[si].stackedOnId === f.id) {
                      state.furniture[si].x = f.x;
                      state.furniture[si].z = f.z;
                    }
                  }
                }
              }
            }
          }
          if (shovedAny) {
            updateFurnitureBarricades(state);
            setStatusMessage(state, `${entry.label}: Weak furniture got SHOVED back! Stack heavier pieces!`, 2.8);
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
          monster.breachedEntryId = entry.id;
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
      moveTowardsOutsideHouse(monster, wp.x, wp.z, speed * (monster.staggerTimer > 0 ? 2.1 : 1.2), dt);
      if (monster.stateTimer <= 0) {
        monster.aiState = MSTATE_STALKING;
        monster.stateTimer = randRange(state.rng, 4.2, 8.2);
      }
      break;
    }

    default:
      monster.aiState = MSTATE_STALKING;
  }

  clampMonsterOutsideHouse(monster);
}

export function stepSimulation(state, input, dt) {
  state.cameraShake = Math.max(0, state.cameraShake - dt * 1.85);
  if (state.keypadErrorTimer > 0) state.keypadErrorTimer = Math.max(0, state.keypadErrorTimer - dt);
  if (state.ceilingHatch && state.ceilingHatch.clatterTimer > 0) state.ceilingHatch.clatterTimer = Math.max(0, state.ceilingHatch.clatterTimer - dt);
  if (state.statusMessageTimer > 0) {
    state.statusMessageTimer = Math.max(0, state.statusMessageTimer - dt);
    if (state.statusMessageTimer === 0) state.statusMessage = '';
  }
  if (state.phoneAlert.active && state.phoneAlert.timer > 0) {
    state.phoneAlert.timer = Math.max(0, state.phoneAlert.timer - dt);
    if (state.phoneAlert.timer === 0) state.phoneAlert.active = false;
  }

  // Decay noise pings, furniture shake & interior door rattle/thump timers
  for (let i = state.noisePings.length - 1; i >= 0; i--) {
    state.noisePings[i].age += dt;
    if (state.noisePings[i].age >= state.noisePings[i].maxAge) state.noisePings.splice(i, 1);
  }
  for (let i = 0; i < state.furniture.length; i++) {
    if (state.furniture[i].shakeTimer > 0) {
      state.furniture[i].shakeTimer = Math.max(0, state.furniture[i].shakeTimer - dt);
    }
  }
  for (let i = 0; i < state.interiorDoors.length; i++) {
    const d = state.interiorDoors[i];
    if (d.thumpTimer > 0) d.thumpTimer = Math.max(0, d.thumpTimer - dt);
    const targetOpen = d.open ? 1.0 : 0.0;
    d.openAngle += (targetOpen - d.openAngle) * Math.min(1, dt * 10);
  }

  if (state.phase === PHASE_LOSE || state.phase === PHASE_WIN || state.phase === PHASE_NIGHT_CLEAR) {
    if (state.scareState.timer > 0) state.scareState.timer = Math.max(0, state.scareState.timer - dt);
    state.scareState.flashAlpha = Math.max(0, state.scareState.flashAlpha - dt * 1.2);
    return;
  }

  const isInPlayablePhase =
    state.phase === PHASE_PLAYING ||
    state.phase === PHASE_DELIVERY ||
    state.phase === PHASE_DISHES ||
    state.phase === PHASE_CHORES ||
    state.phase === PHASE_PREP;

  if (!isInPlayablePhase) {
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

  // Part 1: PHASE_DELIVERY (held/gated start until phone code unlocked & delivery accepted)
  if (state.phase === PHASE_DELIVERY || state.phase === PHASE_CHORES) {
    if (input.skipPrepJustPressed) {
      triggerPhoneAlertAndStartPrep(state);
      return;
    }
    state.lampFlicker = 0.98 + 0.02 * Math.sin(state.simTime * 3.5);
    state.threatLevel = 0.02;
    state.clockBpm = computeClockBpm(state);
    state.clockTempo = state.clockBpm / 60;
    for (let i = 0; i < state.players.length; i++) {
      if (state.players[i].active && i === state.localPlayerId) {
        stepPlayer(state, state.players[i], input, dt);
      }
    }
    return;
  }

  // Part 2: PHASE_DISHES (wash dishes until randomized SMS alert triggers 60s lockdown)
  if (state.phase === PHASE_DISHES) {
    if (input.skipPrepJustPressed) {
      triggerPhoneAlertAndStartPrep(state);
      return;
    }
    state.dishesTextTimer = Math.max(0, state.dishesTextTimer - dt);
    if (state.dishesTextTimer <= 0) {
      triggerPhoneAlertAndStartPrep(state);
      return;
    }
    state.lampFlicker = 0.96 + 0.03 * Math.sin(state.simTime * 4.5);
    state.threatLevel = 0.05;
    state.clockBpm = computeClockBpm(state);
    state.clockTempo = state.clockBpm / 60;
    for (let i = 0; i < state.players.length; i++) {
      if (state.players[i].active && i === state.localPlayerId) {
        stepPlayer(state, state.players[i], input, dt);
      }
    }
    return;
  }

  // Part 3: Visible 60-Second Lockdown Scavenge & Prep Phase (3:00 AM -> 3:14 AM)
  if (state.prepActive || state.phase === PHASE_PREP) {
    if (input.skipPrepJustPressed) {
      skipPrepPhase(state);
    } else {
      state.prepTimer = Math.max(0, state.prepTimer - dt);
      if (state.prepTimer <= 0) {
        skipPrepPhase(state);
      }
    }
    state.lampFlicker = 0.95 + 0.05 * Math.sin(state.simTime * 6.0);
    state.threatLevel = 0.14 + (1 - state.prepTimer / Math.max(1, state.prepDuration)) * 0.25;
    state.clockBpm = computeClockBpm(state);
    state.clockTempo = state.clockBpm / 60;
    for (let i = 0; i < state.players.length; i++) {
      if (state.players[i].active && i === state.localPlayerId) {
        stepPlayer(state, state.players[i], input, dt);
      }
    }
    return;
  }

  // Part 4: Active Storm Survival Night (3:14 AM -> 6:00 AM)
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
      setStatusMessage(state, 'STORM SURGE: Breaker tripped in Switchboard Room!', 3.8);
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
  state.clockBpm = computeClockBpm(state);
  state.clockTempo = state.clockBpm / 60;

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
