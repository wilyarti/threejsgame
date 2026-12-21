// Casey Muratori-style flat state structs for Lockdown Night.
// All simulation state lives in plain objects and TypedArrays inside createGameState().
// Players are stored in an array so multiplayer adapters can plug straight into state.players[].

import {
  PHASE_TITLE,
  CAM_FIRST_PERSON,
  PLAYER_MAX_STAMINA,
  MONSTER_CLOWN,
  MONSTER_WENDIGO,
  MSTATE_STALKING,
  SCARE_NONE,
  ENTRY_DOOR,
  ENTRY_WINDOW,
  ENTRY_HATCH,
  ENTRY_BREAKER,
  MAX_AUDIO_EVENTS,
  MAX_ENTRY_POINTS,
  MAX_MONSTERS,
} from './constants.js';
import { ENTRY_POINT_DEFS } from './houseLayout.js';

export function createPlayerEntity(id, x = 0, z = 2.2) {
  return {
    id,
    active: id === 0,
    x,
    y: 0,
    z,
    vx: 0,
    vz: 0,
    yaw: 0, // forward = (-sin(yaw), -cos(yaw)) -> yaw=0 faces NORTH down the hallway
    pitch: -0.04,
    stamina: PLAYER_MAX_STAMINA,
    isSprinting: false,
    isMoving: false,
    walkPhase: 0,
    footstepAccum: 0,
    flashlightOn: true,
    battery: 100,
    sanity: 100,
    roomName: 'Hallway',
    // Interaction state
    lookingAtEntryId: -1,
    interactHoldProgress: 0,
    interactHolding: false,
    peepingEntryId: -1,
    name: id === 0 ? 'Player 1' : `Player ${id + 1}`,
    shirtColor: id === 0 ? 0x2d68c4 : id === 1 ? 0xc44b2d : id === 2 ? 0x2dc46b : 0xb82dc4,
  };
}

export function createInputState() {
  return {
    forward: false,
    backward: false,
    left: false,
    right: false,
    sprint: false,
    interact: false,
    interactJustPressed: false,
    peep: false,
    peepJustPressed: false,
    turnLeft: false,
    turnRight: false,
    flashlightJustToggled: false,
    cameraJustToggled: false,
    mouseDeltaX: 0,
    mouseDeltaY: 0,
    pointerLocked: false,
  };
}

export function createEntryPointState(def) {
  return {
    id: def.id,
    key: def.key,
    label: def.label,
    room: def.room,
    kind: def.kind,
    x: def.x,
    y: def.y,
    z: def.z,
    nx: def.nx,
    nz: def.nz,
    outsideX: def.outsideX,
    outsideZ: def.outsideZ,
    maxBoards: def.maxBoards,
    // Interactive security state
    locked: def.kind === ENTRY_BREAKER ? true : false,
    shuttersClosed: false, // for windows
    boards: 0,             // 0..maxBoards
    integrity: 100,        // 0..100 (cracks & breaks down under monster attack)
    cracked: false,
    // Breaker-specific
    powerOn: def.kind === ENTRY_BREAKER,
    // Telemetry & AI tracking
    monsterPressure: 0,    // 0..1 visual warning / rattle
    lastCheckedTime: -99,
    checkCountWindow: 0,   // repeated checks
    breached: false,
    rattleTimer: 0,
    peepMonsterVisible: -1, // -1 none, 0 clown, 1 wendigo
  };
}

export function createMonsterState(id, kind, x, z) {
  return {
    id,
    kind,
    name: kind === MONSTER_CLOWN ? 'Smiling Clown' : 'Antlered Wendigo',
    aiState: MSTATE_STALKING,
    x,
    y: 0,
    z,
    yaw: 0,
    targetEntryId: -1,
    waypointIdx: id === 0 ? 1 : 6,
    stateTimer: kind === MONSTER_CLOWN ? 7.5 : 5.5,
    attackCooldown: 3.0,
    aggression: 0.2,
    visible: true,
    peekingAtEntryId: -1,
    walkPhase: 0,
    // Scare override positioning (used briefly during scare flashes)
    scareOverrideTimer: 0,
    scareX: x,
    scareY: 0,
    scareZ: z,
    scareYaw: 0,
  };
}

export function createAudioEventQueue() {
  // Flat ring/array buffer so simulation never depends on Web Audio API.
  return {
    count: 0,
    types: new Uint8Array(MAX_AUDIO_EVENTS),
    pans: new Float32Array(MAX_AUDIO_EVENTS),     // -1 left .. +1 right
    volumes: new Float32Array(MAX_AUDIO_EVENTS),  // 0..1
    pitches: new Float32Array(MAX_AUDIO_EVENTS),  // multiplier
  };
}

export function pushAudioEvent(state, type, pan = 0, volume = 0.8, pitch = 1.0) {
  const q = state.audioQueue;
  if (q.count >= MAX_AUDIO_EVENTS) return;
  const idx = q.count++;
  q.types[idx] = type;
  q.pans[idx] = Math.max(-1, Math.min(1, pan));
  q.volumes[idx] = Math.max(0, Math.min(1, volume));
  q.pitches[idx] = pitch;
}

export function createGameState(seed = Date.now() >>> 0) {
  const entryPoints = new Array(MAX_ENTRY_POINTS);
  for (let i = 0; i < ENTRY_POINT_DEFS.length; i++) {
    entryPoints[i] = createEntryPointState(ENTRY_POINT_DEFS[i]);
  }

  const monsters = new Array(MAX_MONSTERS);
  monsters[0] = createMonsterState(0, MONSTER_CLOWN, -12.5, 9.5);
  monsters[1] = createMonsterState(1, MONSTER_WENDIGO, 12.5, -9.5);

  const players = [createPlayerEntity(0, 0.0, 3.0)];

  return {
    phase: PHASE_TITLE,
    simTime: 0,            // elapsed play time (seconds)
    tickCount: 0,
    nightProgress: 0,      // 0.0 (12:00 AM) -> 1.0 (6:00 AM)
    rng: { seed: seed >>> 0 || 0x12345678 },

    // Core survival stats
    threatLevel: 0.15,     // 0..1
    houseIntegrity: 100,   // average integrity of doors/windows/hatch
    powerOn: true,
    breakerTripTimer: 26,  // seconds until breaker might trip
    lampFlicker: 1.0,      // 0..1 global flicker multiplier
    lampBlackoutTimer: 0,  // brief scare blackout
    lightningFlash: 0,     // 0..1 occasional moonlight storm flash
    nextLightningTimer: 11,
    nextCreakTimer: 7,

    // Clock / metronome state (used by procedural audio)
    clockTempo: 1.0,
    clockStoppedTimer: 0,  // drops dead silent right before danger!
    clockSkipNext: false,

    // Camera & UI flags
    cameraMode: CAM_FIRST_PERSON,
    muted: false,
    photosensitiveMode: false,
    statusMessage: '',
    statusMessageTimer: 0,
    loseReason: '',
    breachEntryId: -1,
    breachMonsterKind: MONSTER_CLOWN,
    cameraShake: 0,

    // Multiplayer-ready flat players array
    localPlayerId: 0,
    players,

    // Interactive house systems
    entryPoints,

    // Monster entities
    monsters,

    // Unpredictable input-driven jump scare telemetry & state
    scareTelemetry: {
      stillnessDuration: 0,
      mouseWhipSpeed: 0,
      mouseWhipEvents: 0,
      mouseWhipDecay: 0,
      entryHoverDuration: 0,
      hoveredEntryId: -1,
      holdInteractDuration: 0,
      lastCheckedEntryId: -1,
      justTurnedAwayTimer: 0,
      turnedAwayFromEntryId: -1,
      doorCheckCooldown: 0,
      totalScaresTriggered: 0,
      falseAlarmsTriggered: 0,
    },
    scareState: {
      activeType: SCARE_NONE,
      timer: 0,
      duration: 0,
      intensity: 0,
      entryId: -1,
      monsterKind: MONSTER_CLOWN,
      globalCooldown: 5.5,
      // Per-event cooldowns indexed by SCARE_* enum
      cooldowns: new Float32Array(8),
      // Screen overlay flash (0..1)
      flashAlpha: 0,
      silhouetteFlash: 0,
      silhouetteZ: -5.2,
    },

    // Pending procedural audio events drained by audio.js each frame
    audioQueue: createAudioEventQueue(),
  };
}

export function resetGameState(state, seed = (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0) {
  const keepMuted = state.muted;
  const keepPhoto = state.photosensitiveMode;
  const keepCam = state.cameraMode;
  const fresh = createGameState(seed);
  fresh.muted = keepMuted;
  fresh.photosensitiveMode = keepPhoto;
  fresh.cameraMode = keepCam;
  fresh.phase = PHASE_TITLE;
  Object.assign(state, fresh);
  return state;
}

export function isEntrySecured(entry) {
  if (entry.kind === ENTRY_BREAKER) return entry.powerOn;
  if (entry.kind === ENTRY_WINDOW) return entry.shuttersClosed && entry.boards > 0;
  return entry.locked && entry.boards > 0;
}

export function getEntrySecurityScore(entry) {
  if (entry.kind === ENTRY_BREAKER) return entry.powerOn ? 1 : 0;
  if (entry.breached) return 0;
  let score = 0;
  if (entry.kind === ENTRY_WINDOW) {
    if (entry.shuttersClosed) score += 0.45;
  } else {
    if (entry.locked) score += 0.45;
  }
  if (entry.maxBoards > 0) {
    score += 0.55 * (entry.boards / entry.maxBoards);
  }
  return Math.min(1, score);
}

export function getClockLabel(nightProgress) {
  const totalMinutes = Math.floor(Math.min(1, Math.max(0, nightProgress)) * 360);
  const hour24 = Math.floor(totalMinutes / 60);
  const min = totalMinutes % 60;
  const displayHour = hour24 === 0 ? 12 : hour24;
  const mm = min < 10 ? `0${min}` : `${min}`;
  return `${displayHour}:${mm} AM`;
}

export function computeStereoPan(player, worldX, worldZ) {
  const dx = worldX - player.x;
  const dz = worldZ - player.z;
  const dist = Math.hypot(dx, dz) || 1;
  // forward = (-sin(yaw), -cos(yaw)), right = (cos(yaw), -sin(yaw))
  const rightX = Math.cos(player.yaw);
  const rightZ = -Math.sin(player.yaw);
  const dot = (dx * rightX + dz * rightZ) / dist;
  return Math.max(-1, Math.min(1, dot));
}
