// Unpredictable input-driven + randomized jump-scare engine.
// Combines player telemetry (stillness, mouse whip velocity, entry hover, hold-to-lock,
// turning away after checking, repeated door checks) with randomized cooldowns,
// weighted dice rolls, and false alarms so scares never feel timer-based.

import {
  SCARE_NONE,
  SCARE_CLOWN_WINDOW,
  SCARE_CLOWN_BEHIND,
  SCARE_WENDIGO_SLAM,
  SCARE_HALLWAY_SILHOUETTE,
  SCARE_CLOCK_STOP_STARE,
  SCARE_FALSE_KNOCK,
  SCARE_BREACH_KILL,
  AUDIO_KNOCK,
  AUDIO_SCRAPE,
  AUDIO_SCARE_STINGER,
  AUDIO_SCARE_SOFT,
  AUDIO_CLOWN_LAUGH,
  AUDIO_GLASS_CRACK,
  MONSTER_CLOWN,
  MONSTER_WENDIGO,
  ENTRY_WINDOW,
  ENTRY_DOOR,
  ENTRY_HATCH,
} from './constants.js';
import { nextRandom, randRange, pickWeighted } from './rng.js';
import { pushAudioEvent, computeStereoPan } from './state.js';

export function triggerScare(state, type, opts = {}) {
  const sc = state.scareState;
  const player = state.players[state.localPlayerId];
  const entryId = opts.entryId !== undefined ? opts.entryId : -1;
  const entry = entryId >= 0 ? state.entryPoints[entryId] : null;
  const pan = entry ? computeStereoPan(player, entry.x, entry.z) : opts.pan || 0;

  sc.activeType = type;
  sc.entryId = entryId;
  sc.monsterKind = opts.monsterKind !== undefined ? opts.monsterKind : MONSTER_CLOWN;
  sc.intensity = opts.intensity !== undefined ? opts.intensity : 0.85;

  if (type === SCARE_BREACH_KILL) {
    sc.duration = 2.6;
    sc.timer = sc.duration;
    sc.flashAlpha = 1.0;
    state.cameraShake = 1.0;
    state.lampBlackoutTimer = 2.4;
    state.clockStoppedTimer = 3.0;
    pushAudioEvent(state, AUDIO_SCARE_STINGER, 0, 1.0, 0.82);
    return;
  }

  state.scareTelemetry.totalScaresTriggered++;

  switch (type) {
    case SCARE_CLOWN_WINDOW: {
      sc.duration = 1.15;
      sc.timer = sc.duration;
      sc.flashAlpha = state.photosensitiveMode ? 0.35 : 0.72;
      sc.cooldowns[type] = randRange(state.rng, 14, 24);
      sc.globalCooldown = randRange(state.rng, 8, 13);
      state.cameraShake = Math.max(state.cameraShake, 0.55);
      state.clockStoppedTimer = 2.1;
      player.sanity = Math.max(0, player.sanity - 12);
      // Place clown right outside the window
      if (entry) {
        const clown = state.monsters[0];
        clown.scareOverrideTimer = 1.25;
        clown.scareX = entry.x + entry.nx * 0.95;
        clown.scareZ = entry.z + entry.nz * 0.95;
        clown.scareY = 0;
        clown.scareYaw = Math.atan2(-entry.nx, -entry.nz);
      }
      pushAudioEvent(state, AUDIO_SCARE_STINGER, pan, 0.88, 1.12);
      pushAudioEvent(state, AUDIO_CLOWN_LAUGH, pan, 0.7, 1.08);
      break;
    }

    case SCARE_CLOWN_BEHIND: {
      sc.duration = 0.8;
      sc.timer = sc.duration;
      sc.flashAlpha = state.photosensitiveMode ? 0.32 : 0.65;
      sc.cooldowns[type] = randRange(state.rng, 18, 30);
      sc.globalCooldown = randRange(state.rng, 10, 16);
      state.cameraShake = Math.max(state.cameraShake, 0.68);
      state.lampBlackoutTimer = 0.45;
      player.sanity = Math.max(0, player.sanity - 14);
      const clown = state.monsters[0];
      // Spawn right in front of the direction player just whipped toward
      const fx = -Math.sin(player.yaw);
      const fz = -Math.cos(player.yaw);
      clown.scareOverrideTimer = 0.72;
      clown.scareX = player.x + fx * 1.65;
      clown.scareZ = player.z + fz * 1.65;
      clown.scareY = 0;
      clown.scareYaw = player.yaw + Math.PI;
      pushAudioEvent(state, AUDIO_SCARE_STINGER, 0, 0.92, 1.25);
      break;
    }

    case SCARE_WENDIGO_SLAM: {
      sc.duration = 1.05;
      sc.timer = sc.duration;
      sc.flashAlpha = state.photosensitiveMode ? 0.28 : 0.58;
      sc.cooldowns[type] = randRange(state.rng, 15, 26);
      sc.globalCooldown = randRange(state.rng, 8.5, 14);
      state.cameraShake = Math.max(state.cameraShake, 0.72);
      state.clockStoppedTimer = 1.8;
      player.sanity = Math.max(0, player.sanity - 11);
      if (entry) {
        entry.rattleTimer = 0.9;
        entry.cracked = true;
        entry.integrity = Math.max(20, entry.integrity - 8);
        const wendigo = state.monsters[1];
        wendigo.scareOverrideTimer = 1.1;
        wendigo.scareX = entry.x + entry.nx * 1.0;
        wendigo.scareZ = entry.z + entry.nz * 1.0;
        wendigo.scareY = 0;
        wendigo.scareYaw = Math.atan2(-entry.nx, -entry.nz);
      }
      pushAudioEvent(state, AUDIO_GLASS_CRACK, pan, 0.9, 0.95);
      pushAudioEvent(state, AUDIO_SCARE_STINGER, pan, 0.85, 0.72);
      break;
    }

    case SCARE_HALLWAY_SILHOUETTE: {
      sc.duration = 1.0;
      sc.timer = sc.duration;
      sc.silhouetteFlash = 1.0;
      sc.silhouetteZ = player.z > 0 ? -4.8 : 4.8;
      sc.cooldowns[type] = randRange(state.rng, 16, 28);
      sc.globalCooldown = randRange(state.rng, 9, 14);
      state.lampBlackoutTimer = 0.85;
      state.clockStoppedTimer = 2.4;
      player.sanity = Math.max(0, player.sanity - 9);
      pushAudioEvent(state, AUDIO_SCARE_SOFT, 0, 0.85, 0.88);
      break;
    }

    case SCARE_CLOCK_STOP_STARE: {
      sc.duration = 1.4;
      sc.timer = sc.duration;
      sc.cooldowns[type] = randRange(state.rng, 14, 24);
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
      sc.cooldowns[type] = randRange(state.rng, 7, 14);
      sc.globalCooldown = randRange(state.rng, 4.5, 9);
      state.scareTelemetry.falseAlarmsTriggered++;
      if (entry) entry.rattleTimer = 0.4;
      pushAudioEvent(state, nextRandom(state.rng) < 0.65 ? AUDIO_KNOCK : AUDIO_SCRAPE, pan, 0.76, randRange(state.rng, 0.88, 1.15));
      if (nextRandom(state.rng) < 0.35) {
        state.clockSkipNext = true;
      }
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

  // Decay active scare visuals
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

  // Track input telemetry continuously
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

  // Stillness tracking (no movement + tiny look change)
  if (!player.isMoving && tel.mouseWhipSpeed < 0.25) {
    tel.stillnessDuration += dt;
  } else {
    tel.stillnessDuration = 0;
  }

  // Entry point hover / turn-away tracking
  const lookId = player.lookingAtEntryId;
  if (lookId >= 0) {
    if (tel.hoveredEntryId === lookId) {
      tel.entryHoverDuration += dt;
    } else {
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

  if (tel.justTurnedAwayTimer > 0) {
    tel.justTurnedAwayTimer = Math.max(0, tel.justTurnedAwayTimer - dt);
  }

  if (player.interactHolding) {
    tel.holdInteractDuration += dt;
  } else {
    tel.holdInteractDuration = 0;
  }

  if (tel.doorCheckCooldown > 0) {
    tel.doorCheckCooldown = Math.max(0, tel.doorCheckCooldown - dt);
  }

  // Don't fire random/telemetry scares while another scare is active or cooling down
  if (sc.activeType !== SCARE_NONE || sc.globalCooldown > 0 || state.simTime < 5.0) {
    return;
  }

  // Tension factor scales with night progress & threat level
  const tension = 0.25 + state.nightProgress * 0.5 + state.threatLevel * 0.45;
  const candidates = [];

  // 1) Hovering near a window -> Clown face lunging at window glass
  if (lookId >= 0 && tel.entryHoverDuration > 1.25 && sc.cooldowns[SCARE_CLOWN_WINDOW] <= 0) {
    const e = state.entryPoints[lookId];
    if (e.kind === ENTRY_WINDOW) {
      candidates.push({
        type: SCARE_CLOWN_WINDOW,
        weight: 2.2 * tension,
        chance: (0.28 + 0.35 * tension) * dt,
        entryId: lookId,
        monsterKind: MONSTER_CLOWN,
      });
    }
  }

  // 2) Rapid mouse whip -> Clown right behind/in front on turn
  if (tel.mouseWhipSpeed > 6.2 && sc.cooldowns[SCARE_CLOWN_BEHIND] <= 0) {
    candidates.push({
      type: SCARE_CLOWN_BEHIND,
      weight: 2.5 * tension,
      chance: (0.42 + 0.4 * tension) * Math.min(1, dt * 8),
      entryId: -1,
      monsterKind: MONSTER_CLOWN,
    });
  }

  // 3) Holding E to barricade / lock -> Wendigo slamming/cracking glass or door
  if (player.interactHolding && tel.holdInteractDuration > 0.35 && lookId >= 0 && sc.cooldowns[SCARE_WENDIGO_SLAM] <= 0) {
    const e = state.entryPoints[lookId];
    if (e.kind === ENTRY_WINDOW || e.kind === ENTRY_DOOR || e.kind === ENTRY_HATCH) {
      candidates.push({
        type: SCARE_WENDIGO_SLAM,
        weight: 2.8 * tension,
        chance: (0.22 + 0.28 * tension) * dt,
        entryId: lookId,
        monsterKind: MONSTER_WENDIGO,
      });
    }
  }

  // 4) Turning away after checking an entry point -> Hallway silhouette flash
  if (tel.justTurnedAwayTimer > 0.2 && sc.cooldowns[SCARE_HALLWAY_SILHOUETTE] <= 0) {
    candidates.push({
      type: SCARE_HALLWAY_SILHOUETTE,
      weight: 1.9 * tension,
      chance: (0.25 + 0.3 * tension) * dt,
      entryId: tel.turnedAwayFromEntryId,
      monsterKind: MONSTER_WENDIGO,
    });
  }

  // 5) Standing still too long -> Clock stops + directional wall scrape
  if (tel.stillnessDuration > 3.6 && sc.cooldowns[SCARE_CLOCK_STOP_STARE] <= 0) {
    candidates.push({
      type: SCARE_CLOCK_STOP_STARE,
      weight: 1.6 * tension,
      chance: (0.3 + 0.25 * tension) * dt,
      entryId: -1,
      monsterKind: MONSTER_CLOWN,
    });
  }

  // 6) False alarm phantom knock at a random entry point (keeps player guessing!)
  if (sc.cooldowns[SCARE_FALSE_KNOCK] <= 0) {
    const randomEntryId = Math.floor(nextRandom(state.rng) * 7);
    candidates.push({
      type: SCARE_FALSE_KNOCK,
      weight: 1.4,
      chance: (0.09 + 0.14 * tension) * dt,
      entryId: randomEntryId,
      monsterKind: MONSTER_WENDIGO,
    });
  }

  if (candidates.length === 0) return;

  // Evaluate probabilistic roll (weighted dice)
  const chosen = pickWeighted(state.rng, candidates);
  if (nextRandom(state.rng) < chosen.chance) {
    triggerScare(state, chosen.type, {
      entryId: chosen.entryId,
      monsterKind: chosen.monsterKind,
    });
    tel.justTurnedAwayTimer = 0;
  }
}
