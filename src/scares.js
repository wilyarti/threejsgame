// Unpredictable input-driven + randomized jump-scare engine.
// Combines player telemetry (stillness, mouse whip velocity, entry hover, hold-to-lock,
// turning away, repeated door checks, opening door to a mimic, furniture mimic eruption)
// with randomized cooldowns, weighted dice rolls, and false alarms.
// Guarantees visual jump-scare positions never push real AI monsters inside solid walls.

import {
  SCARE_NONE,
  SCARE_CLOWN_WINDOW,
  SCARE_CLOWN_BEHIND,
  SCARE_ANTLERED_SLAM,
  SCARE_HALLWAY_SILHOUETTE,
  SCARE_CLOCK_STOP_STARE,
  SCARE_FALSE_KNOCK,
  SCARE_BREACH_KILL,
  SCARE_OPENED_DOOR,
  SCARE_LIGHTNING_REVEAL,
  SCARE_FURNITURE_MIMIC,
  AUDIO_KNOCK,
  AUDIO_SCRAPE,
  AUDIO_SCARE_STINGER,
  AUDIO_SCARE_SOFT,
  AUDIO_CLOWN_LAUGH,
  AUDIO_GLASS_CRACK,
  AUDIO_THUNDER,
  AUDIO_MIMIC_ERUPT,
  MONSTER_EYELESS,
  MONSTER_SHADOW,
  MONSTER_CLOWN,
  MONSTER_ANTLERED,
  MONSTER_EXT_MARGIN,
  ENTRY_WINDOW,
  ENTRY_DOOR,
  ENTRY_HATCH,
} from './constants.js';
import { HOUSE_MIN_X, HOUSE_MAX_X, HOUSE_MIN_Z, HOUSE_MAX_Z } from './houseLayout.js';
import { nextRandom, randRange, pickWeighted } from './rng.js';
import { pushAudioEvent, computeStereoPan } from './state.js';

function pushOutsideHouse(x, z) {
  const minX = HOUSE_MIN_X - MONSTER_EXT_MARGIN;
  const maxX = HOUSE_MAX_X + MONSTER_EXT_MARGIN;
  const minZ = HOUSE_MIN_Z - MONSTER_EXT_MARGIN;
  const maxZ = HOUSE_MAX_Z + MONSTER_EXT_MARGIN;
  if (x > minX && x < maxX && z > minZ && z < maxZ) {
    const dL = x - minX;
    const dR = maxX - x;
    const dN = z - minZ;
    const dS = maxZ - z;
    const m = Math.min(dL, dR, dN, dS);
    if (m === dL) return [minX, z];
    if (m === dR) return [maxX, z];
    if (m === dN) return [x, minZ];
    return [x, maxZ];
  }
  return [x, z];
}

function pickActiveMonster(state, preferredKind) {
  if (preferredKind >= 0 && state.monsters[preferredKind] && state.monsters[preferredKind].active && !state.monsters[preferredKind].insideHouse) {
    return state.monsters[preferredKind];
  }
  const active = [];
  for (let i = 0; i < state.monsters.length; i++) {
    if (state.monsters[i].active && !state.monsters[i].insideHouse) active.push(state.monsters[i]);
  }
  if (active.length === 0) return state.monsters[0];
  return active[Math.floor(nextRandom(state.rng) * active.length)];
}

export function triggerScare(state, type, opts = {}) {
  const sc = state.scareState;
  const player = state.players[state.localPlayerId];
  const entryId = opts.entryId !== undefined ? opts.entryId : -1;
  const entry = entryId >= 0 ? state.entryPoints[entryId] : null;
  const pan = entry ? computeStereoPan(player, entry.x, entry.z) : opts.pan || 0;

  sc.activeType = type;
  sc.entryId = entryId;
  sc.monsterKind = opts.monsterKind !== undefined ? opts.monsterKind : MONSTER_EYELESS;
  sc.intensity = opts.intensity !== undefined ? opts.intensity : 0.85;

  if (type === SCARE_BREACH_KILL || type === SCARE_OPENED_DOOR) {
    sc.duration = 2.8;
    sc.timer = sc.duration;
    sc.flashAlpha = state.photosensitiveMode ? 0.55 : 1.0;
    state.cameraShake = 1.0;
    state.lampBlackoutTimer = 2.6;
    state.clockStoppedTimer = 3.2;
    pushAudioEvent(state, AUDIO_SCARE_STINGER, 0, 1.0, type === SCARE_OPENED_DOOR ? 0.72 : 0.82);
    return;
  }

  state.scareTelemetry.totalScaresTriggered++;

  switch (type) {
    case SCARE_FURNITURE_MIMIC: {
      sc.duration = 1.45;
      sc.timer = sc.duration;
      sc.flashAlpha = state.photosensitiveMode ? 0.45 : 0.92;
      sc.globalCooldown = 6.0;
      state.cameraShake = 0.95;
      state.lampBlackoutTimer = 0.75;
      state.clockStoppedTimer = 2.8;
      player.sanity = Math.max(0, player.sanity - 18);
      pushAudioEvent(state, AUDIO_MIMIC_ERUPT, pan, 1.0, 0.95);
      pushAudioEvent(state, AUDIO_SCARE_STINGER, pan, 0.95, 1.08);
      break;
    }

    case SCARE_CLOWN_WINDOW: {
      const m = pickActiveMonster(state, MONSTER_CLOWN);
      sc.monsterKind = m.kind;
      sc.duration = 1.15;
      sc.timer = sc.duration;
      sc.flashAlpha = state.photosensitiveMode ? 0.32 : 0.7;
      sc.cooldowns[type] = randRange(state.rng, 14, 24);
      sc.globalCooldown = randRange(state.rng, 7.5, 13);
      state.cameraShake = Math.max(state.cameraShake, 0.55);
      state.clockStoppedTimer = 2.1;
      player.sanity = Math.max(0, player.sanity - 12);
      if (entry) {
        const [sx, sz] = pushOutsideHouse(entry.outsideX, entry.outsideZ);
        m.scareOverrideTimer = 1.3;
        m.scareX = sx;
        m.scareZ = sz;
        m.scareY = 0;
        m.scareYaw = Math.atan2(entry.x - sx, entry.z - sz);
      }
      pushAudioEvent(state, AUDIO_SCARE_STINGER, pan, 0.88, 1.12);
      if (m.kind === MONSTER_CLOWN) pushAudioEvent(state, AUDIO_CLOWN_LAUGH, pan, 0.72, 1.08);
      break;
    }

    case SCARE_CLOWN_BEHIND: {
      const m = pickActiveMonster(state, state.monsters[MONSTER_CLOWN].active ? MONSTER_CLOWN : MONSTER_EYELESS);
      sc.monsterKind = m.kind;
      sc.duration = 0.8;
      sc.timer = sc.duration;
      sc.flashAlpha = state.photosensitiveMode ? 0.3 : 0.62;
      sc.cooldowns[type] = randRange(state.rng, 17, 28);
      sc.globalCooldown = randRange(state.rng, 9.5, 15);
      state.cameraShake = Math.max(state.cameraShake, 0.68);
      state.lampBlackoutTimer = 0.45;
      player.sanity = Math.max(0, player.sanity - 14);
      const fx = -Math.sin(player.yaw);
      const fz = -Math.cos(player.yaw);
      m.scareOverrideTimer = 0.55;
      m.scareX = player.x + fx * 1.75;
      m.scareZ = player.z + fz * 1.75;
      m.scareY = 0;
      m.scareYaw = player.yaw + Math.PI;
      pushAudioEvent(state, AUDIO_SCARE_STINGER, 0, 0.92, 1.25);
      break;
    }

    case SCARE_ANTLERED_SLAM: {
      const m = pickActiveMonster(state, state.monsters[MONSTER_ANTLERED].active ? MONSTER_ANTLERED : MONSTER_EYELESS);
      sc.monsterKind = m.kind;
      sc.duration = 1.05;
      sc.timer = sc.duration;
      sc.flashAlpha = state.photosensitiveMode ? 0.28 : 0.56;
      sc.cooldowns[type] = randRange(state.rng, 14, 24);
      sc.globalCooldown = randRange(state.rng, 8.0, 13.5);
      state.cameraShake = Math.max(state.cameraShake, 0.72);
      state.clockStoppedTimer = 1.8;
      player.sanity = Math.max(0, player.sanity - 11);
      if (entry) {
        entry.rattleTimer = 0.9;
        entry.cracked = true;
        entry.integrity = Math.max(20, entry.integrity - 8);
        const [sx, sz] = pushOutsideHouse(entry.outsideX, entry.outsideZ);
        m.scareOverrideTimer = 1.1;
        m.scareX = sx;
        m.scareZ = sz;
        m.scareY = 0;
        m.scareYaw = Math.atan2(entry.x - sx, entry.z - sz);
      }
      pushAudioEvent(state, AUDIO_GLASS_CRACK, pan, 0.9, 0.95);
      pushAudioEvent(state, AUDIO_SCARE_STINGER, pan, 0.85, 0.72);
      break;
    }

    case SCARE_HALLWAY_SILHOUETTE: {
      sc.monsterKind = state.monsters[MONSTER_SHADOW].active ? MONSTER_SHADOW : MONSTER_EYELESS;
      sc.duration = 1.0;
      sc.timer = sc.duration;
      sc.silhouetteFlash = 1.0;
      sc.silhouetteZ = player.z > 0 ? -4.8 : 4.8;
      sc.cooldowns[type] = randRange(state.rng, 15, 26);
      sc.globalCooldown = randRange(state.rng, 8.5, 13.5);
      state.lampBlackoutTimer = 0.85;
      state.clockStoppedTimer = 2.4;
      player.sanity = Math.max(0, player.sanity - 9);
      pushAudioEvent(state, AUDIO_SCARE_SOFT, 0, 0.85, 0.88);
      break;
    }

    case SCARE_LIGHTNING_REVEAL: {
      sc.duration = 0.95;
      sc.timer = sc.duration;
      sc.cooldowns[type] = randRange(state.rng, 12, 22);
      sc.globalCooldown = randRange(state.rng, 6.0, 10.0);
      state.lightningFlash = state.photosensitiveMode ? 0.35 : 1.0;
      state.pendingThunderDelay = 0.35;
      if (entry) entry.mimicRevealTimer = 2.5;
      pushAudioEvent(state, AUDIO_THUNDER, pan, 0.85, 0.95);
      break;
    }

    case SCARE_CLOCK_STOP_STARE: {
      sc.duration = 1.4;
      sc.timer = sc.duration;
      sc.cooldowns[type] = randRange(state.rng, 13, 22);
      sc.globalCooldown = randRange(state.rng, 7, 12);
      state.clockStoppedTimer = 3.2;
      state.clockSkipNext = true;
      player.sanity = Math.max(0, player.sanity - 6);
      pushAudioEvent(state, AUDIO_SCRAPE, nextRandom(state.rng) < 0.5 ? -0.85 : 0.85, 0.72, 0.85);
      break;
    }

    case SCARE_FALSE_KNOCK: {
      sc.duration = 0.65;
      sc.timer = sc.duration;
      const nightScale = Math.max(0.55, 1 - (state.nightNumber - 1) * 0.1);
      sc.cooldowns[type] = randRange(state.rng, 6, 12) * nightScale;
      sc.globalCooldown = randRange(state.rng, 4, 8) * nightScale;
      state.scareTelemetry.falseAlarmsTriggered++;
      if (entry) entry.rattleTimer = 0.4;
      pushAudioEvent(state, nextRandom(state.rng) < 0.65 ? AUDIO_KNOCK : AUDIO_SCRAPE, pan, 0.76, randRange(state.rng, 0.88, 1.15));
      if (nextRandom(state.rng) < 0.35) state.clockSkipNext = true;
      break;
    }

    default:
      break;
  }
}

export function updateScareSystem(state, input, dt) {
  const sc = state.scareState;
  const tel = state.scareTelemetry;
  const player = state.players[state.localPlayerId];

  if (sc.timer > 0) {
    sc.timer = Math.max(0, sc.timer - dt);
    if (sc.timer === 0) sc.activeType = SCARE_NONE;
  }
  sc.flashAlpha = Math.max(0, sc.flashAlpha - dt * 2.2);
  sc.silhouetteFlash = Math.max(0, sc.silhouetteFlash - dt * 2.6);
  sc.globalCooldown = Math.max(0, sc.globalCooldown - dt);
  for (let i = 0; i < sc.cooldowns.length; i++) {
    if (sc.cooldowns[i] > 0) sc.cooldowns[i] = Math.max(0, sc.cooldowns[i] - dt);
  }

  const mouseMag = Math.hypot(input.mouseDeltaX, input.mouseDeltaY) / Math.max(dt, 0.008);
  const keyTurn = (input.turnLeft || input.turnRight) ? 1.8 : 0;
  tel.mouseWhipSpeed = mouseMag * 0.0022 + keyTurn;

  if (tel.mouseWhipSpeed > 5.8) {
    tel.mouseWhipEvents = Math.min(5, tel.mouseWhipEvents + 1);
    tel.mouseWhipDecay = 2.0;
  } else if (tel.mouseWhipDecay > 0) {
    tel.mouseWhipDecay -= dt;
    if (tel.mouseWhipDecay <= 0) tel.mouseWhipEvents = Math.max(0, tel.mouseWhipEvents - 1);
  }

  if (!player.isMoving && tel.mouseWhipSpeed < 0.25) {
    tel.stillnessDuration += dt;
  } else {
    tel.stillnessDuration = 0;
  }

  const lookId = player.lookingAtEntryId;
  if (lookId >= 0) {
    if (tel.hoveredEntryId === lookId) tel.entryHoverDuration += dt;
    else {
      tel.hoveredEntryId = lookId;
      tel.entryHoverDuration = 0;
    }
    tel.lastCheckedEntryId = lookId;
  } else {
    if (tel.hoveredEntryId >= 0 && tel.entryHoverDuration > 0.6) {
      tel.justTurnedAwayTimer = 1.6;
      tel.turnedAwayFromEntryId = tel.hoveredEntryId;
    }
    tel.hoveredEntryId = -1;
    tel.entryHoverDuration = 0;
  }

  if (tel.justTurnedAwayTimer > 0) tel.justTurnedAwayTimer = Math.max(0, tel.justTurnedAwayTimer - dt);
  tel.holdInteractDuration = player.interactHolding ? tel.holdInteractDuration + dt : 0;
  if (tel.doorCheckCooldown > 0) tel.doorCheckCooldown = Math.max(0, tel.doorCheckCooldown - dt);

  if (sc.activeType !== SCARE_NONE || sc.globalCooldown > 0 || state.simTime < 4.5) return;

  const nightBoost = (state.nightNumber - 1) * 0.14;
  const tension = 0.28 + state.nightProgress * 0.45 + state.threatLevel * 0.4 + nightBoost;
  const candidates = [];

  if (lookId >= 0 && tel.entryHoverDuration > 1.2 && sc.cooldowns[SCARE_CLOWN_WINDOW] <= 0) {
    const e = state.entryPoints[lookId];
    if (e.kind === ENTRY_WINDOW) {
      candidates.push({ type: SCARE_CLOWN_WINDOW, weight: 2.2 * tension, chance: (0.28 + 0.32 * tension) * dt, entryId: lookId });
    }
  }

  if (tel.mouseWhipSpeed > 6.2 && sc.cooldowns[SCARE_CLOWN_BEHIND] <= 0) {
    candidates.push({ type: SCARE_CLOWN_BEHIND, weight: 2.5 * tension, chance: (0.4 + 0.35 * tension) * Math.min(1, dt * 8), entryId: -1 });
  }

  if (player.interactHolding && tel.holdInteractDuration > 0.35 && lookId >= 0 && sc.cooldowns[SCARE_ANTLERED_SLAM] <= 0) {
    const e = state.entryPoints[lookId];
    if (e.kind === ENTRY_WINDOW || e.kind === ENTRY_DOOR || e.kind === ENTRY_HATCH) {
      candidates.push({ type: SCARE_ANTLERED_SLAM, weight: 2.6 * tension, chance: (0.22 + 0.26 * tension) * dt, entryId: lookId });
    }
  }

  if (tel.justTurnedAwayTimer > 0.2 && sc.cooldowns[SCARE_HALLWAY_SILHOUETTE] <= 0) {
    candidates.push({ type: SCARE_HALLWAY_SILHOUETTE, weight: 1.9 * tension, chance: (0.24 + 0.28 * tension) * dt, entryId: tel.turnedAwayFromEntryId });
  }

  if (tel.stillnessDuration > 3.5 && sc.cooldowns[SCARE_CLOCK_STOP_STARE] <= 0) {
    candidates.push({ type: SCARE_CLOCK_STOP_STARE, weight: 1.6 * tension, chance: (0.3 + 0.25 * tension) * dt, entryId: -1 });
  }

  if (sc.cooldowns[SCARE_FALSE_KNOCK] <= 0) {
    const randomEntryId = Math.floor(nextRandom(state.rng) * 7);
    candidates.push({ type: SCARE_FALSE_KNOCK, weight: 1.4, chance: (0.09 + 0.14 * tension) * dt, entryId: randomEntryId });
  }

  if (candidates.length === 0) return;
  const chosen = pickWeighted(state.rng, candidates);
  if (nextRandom(state.rng) < chosen.chance) {
    triggerScare(state, chosen.type, { entryId: chosen.entryId });
    tel.justTurnedAwayTimer = 0;
  }
}
