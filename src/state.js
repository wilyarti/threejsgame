// Flat Casey Muratori-style state structs for "DON'T LET THEM IN" (Don't Open the Door).
// Includes 10 PM -> 6 AM hourly stages, quiet lulls, hourly checkpoints, keypad multi-beep
// unlock delay, Floating Serpent gaze-lock state, split switchboard circuits (2-of-4 cap),
// phone battery/camera/spoofed texts, wet footprints, and 6 interior doors with per-room keys.

import {
  PHASE_TITLE,
  CAM_FIRST_PERSON,
  PLAYER_MAX_STAMINA,
  HOUR_10PM,
  HOUR_11PM,
  HOUR_12AM,
  HOUR_1AM,
  HOUR_2AM,
  HOUR_3AM,
  HOUR_4AM,
  HOUR_5AM,
  HOUR_6AM,
  HOUR_STAGES,
  PREP_START_MINUTES,
  NIGHT_START_MINUTES,
  NIGHT_END_MINUTES,
  FIRST_SIGNS_DURATION,
  KEYPAD_UNLOCK_DELAY,
  MAX_STORY_NIGHTS,
  MONSTER_COUNT,
  MONSTER_DEFS,
  MONSTER_EYELESS,
  MONSTER_SERPENT,
  MSTATE_INACTIVE,
  MSTATE_STALKING,
  MSTATE_TRAPPED,
  SCARE_NONE,
  ENTRY_BREAKER,
  MAX_AUDIO_EVENTS,
  MAX_ENTRY_POINTS,
  MAX_NOISE_PINGS,
  MAX_FOOTPRINTS,
  CIRCUIT_KEYS,
  getPrepDurationForNight,
} from './constants.js';
import {
  ENTRY_POINT_DEFS,
  INTERIOR_DOOR_DEFS,
  MOVEABLE_FURNITURE_DEFS,
  CHORE_DEFS,
  PICKUP_DEFS,
  CEILING_HATCH_DEF,
} from './houseLayout.js';
import { nextRandom } from './rng.js';

export function createPlayerEntity(id, x = 0, z = 3.0) {
  return {
    id,
    active: id === 0,
    x,
    y: 0,
    vy: 0,
    grounded: true,
    z,
    vx: 0,
    vz: 0,
    yaw: 0,
    pitch: -0.04,
    stamina: PLAYER_MAX_STAMINA,
    maxStaminaBonus: 0,
    tired: false,
    isSprinting: false,
    isMoving: false,
    walkPhase: 0,
    footstepAccum: 0,
    flashlightOn: true,
    battery: 72,
    sanity: 100,
    roomName: 'Hallway',
    lookingAtEntryId: -1,
    lookingAtInteriorDoorId: -1,
    lookingAtFurnitureId: -1,
    lookingAtChoreId: -1,
    lookingAtPickupId: -1,
    nearOutletId: '',
    grabbedFurnitureId: -1,
    dragAudioCooldown: 0,
    interactHoldProgress: 0,
    choreHoldProgress: 0,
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
    deadlockJustPressed: false,      // 'K' — deadlock/unlock closed interior door with room key
    peep: false,
    peepJustPressed: false,
    openDoorJustPressed: false,
    grabFurnitureJustPressed: false, // 'G' — grab/drop moveable furniture
    jumpJustPressed: false,          // 'Space' — jump (for ceiling hatch)
    skipPrepJustPressed: false,      // 'Shift+Space' / HUD button — skip opening/prep
    rotateLeftJustPressed: false,    // 'Z' — rotate grabbed furniture -90 deg
    rotateRightJustPressed: false,   // 'C' — rotate grabbed furniture +90 deg
    stackFurnitureJustPressed: false,// 'T' — stack/unstack grabbed furniture
    boltKeyJustPressed: -1,          // 0='1'(L), 1='2'(C), 2='3'(R) ceiling hatch bolts
    fireGunJustPressed: false,       // 'X' or Right-Click — fire home-defense gun
    turnLeft: false,
    turnRight: false,
    flashlightJustToggled: false,
    cameraJustToggled: false,
    mouseDeltaX: 0,
    mouseDeltaY: 0,
    pointerLocked: false,
  };
}

export function createInteriorDoorState(def) {
  return {
    id: def.id,
    key: def.key,
    label: def.label,
    roomId: def.roomId,
    roomIds: def.roomIds.slice(),
    x: def.x,
    z: def.z,
    width: def.width,
    axis: def.axis,
    hingeDir: def.hingeDir || 1,
    open: true,
    deadlocked: false,
    openAngle: 1.0,
    rattleTimer: 0,
    thumpTimer: 0,
  };
}

export function createFurnitureState(def, index) {
  return {
    id: index,
    key: def.id,
    label: def.label,
    kind: def.kind,
    x: def.x,
    y: 0,
    z: def.z,
    w: def.w,
    d: def.d,
    h: def.h,
    rotSteps: 0,
    mass: def.mass,
    weightClass: def.weightClass || 'medium',
    moveSpeedMult: def.moveSpeedMult || 0.6,
    strength: def.strength || def.mass,
    color: def.color,
    grabbedBy: -1,
    stackedOnId: -1,
    barricadingEntryId: -1,
    shakeTimer: 0,
    disguiseTellTimer: 0,
  };
}

export function createChoreState(def, index) {
  return {
    id: index,
    key: def.key,
    label: def.label,
    room: def.room,
    hint: def.hint,
    x: def.x,
    z: def.z,
    duration: def.duration,
    progress: 0,
    completed: false,
  };
}

export function createPickupState(def, index) {
  return {
    id: index,
    key: def.key,
    kind: def.kind,
    roomKey: def.roomKey || '',
    label: def.label,
    room: def.room,
    x: def.x,
    z: def.z,
    value: def.value,
    collected: false,
  };
}

export function createInventoryState() {
  return {
    hasHammer: false,
    nails: 0,
    planks: 0,
    hasGun: false,
    ammo: 0,
    batteriesPicked: 0,
    suppliesCollected: 0,
    keys: {
      living: false,
      kitchen: false,
      bedroom: false,
      utility: false,
    },
    gunCooldown: 0,
    gunFlashTimer: 0,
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
    canBoard: def.canBoard !== undefined ? def.canBoard : def.maxBoards > 0,
    canFurnitureBarricade: def.canFurnitureBarricade !== undefined ? def.canFurnitureBarricade : true,
    hasKeypad: Boolean(def.hasKeypad),
    locked: def.kind === ENTRY_BREAKER,
    shuttersClosed: false,
    boards: 0,
    integrity: 100,
    cracked: false,
    powerOn: def.kind === ENTRY_BREAKER,
    furnitureBarricaded: false,
    furnitureReinforce: 0,
    monsterPressure: 0,
    lastCheckedTime: -99,
    checkCountWindow: 0,
    breached: false,
    rattleTimer: 0,
    peepMonsterVisible: -1,
    mimicPleaText: '',
    mimicPleaActive: false,
    mimicRevealTimer: 0,
    mimicTellText: '',
    mimicRuleText: '',
  };
}

export function createMonsterState(kind, startX, startZ, waypointIdx, nightNumber) {
  const def = MONSTER_DEFS[kind];
  const active = nightNumber >= def.introNight;
  return {
    id: kind,
    kind,
    name: def.name,
    introNight: def.introNight,
    active: kind === MONSTER_SERPENT ? false : active, // Serpent activates dynamically from 2 AM/3 AM or spawn helper
    aiState: kind === MONSTER_SERPENT ? MSTATE_INACTIVE : (active ? MSTATE_STALKING : MSTATE_INACTIVE),
    x: startX,
    y: kind === MONSTER_SERPENT ? 1.55 : 0,
    z: startZ,
    yaw: 0,
    targetEntryId: -1,
    waypointIdx,
    stateTimer: 4.5 + kind * 1.6,
    attackCooldown: 3.0,
    staggerTimer: 0,
    aggression: 0.14,
    visible: kind === MONSTER_SERPENT ? false : active,
    peekingAtEntryId: -1,
    walkPhase: 0,
    lurePleaIndex: 0,
    scareOverrideTimer: 0,
    scareX: startX,
    scareY: 0,
    scareZ: startZ,
    scareYaw: 0,
    flickerHidden: false,
    breachedEntryId: -1,
    insideHouse: false,
    disguisedFurnitureId: -1,
    trappedRoomId: '',
    trappedThumpTimer: 2.5,
    // Floating Serpent gaze-lock state
    gazeLocked: false,
    serpentAudioCooldown: 0,
  };
}

export function createAudioEventQueue() {
  return {
    count: 0,
    types: new Uint8Array(MAX_AUDIO_EVENTS),
    pans: new Float32Array(MAX_AUDIO_EVENTS),
    volumes: new Float32Array(MAX_AUDIO_EVENTS),
    pitches: new Float32Array(MAX_AUDIO_EVENTS),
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

export function pushNoisePing(state, x, z, kind = 'knock') {
  const pings = state.noisePings;
  if (pings.length >= MAX_NOISE_PINGS) pings.shift();
  const maxAge = kind === 'gunshot' ? 3.8 : 2.2;
  pings.push({ x, z, age: 0, maxAge, kind });
}

export function pushFootprintTrail(state, fromX, fromZ, toX, toZ, count = 8) {
  if (!state.footprints) state.footprints = [];
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  const dist = Math.hypot(dx, dz) || 1;
  const dirX = dx / dist;
  const dirZ = dz / dist;
  const perpX = -dirZ;
  const perpZ = dirX;
  const rot = Math.atan2(dx, dz);

  for (let i = 0; i < count; i++) {
    const t = (i + 0.6) / (count + 0.5);
    const side = (i % 2 === 0 ? 1 : -1) * 0.14;
    if (state.footprints.length >= MAX_FOOTPRINTS) state.footprints.shift();
    state.footprints.push({
      x: fromX + dx * t + perpX * side,
      z: fromZ + dz * t + perpZ * side,
      rot,
      side,
      age: 0,
      maxAge: 95,
    });
  }
}

const MONSTER_SPAWNS = [
  [-11.5, 10.5, 1],  // Eyeless Creature
  [11.5, 10.5, 8],   // Shadow Intruder
  [-13.0, -4.5, 3],  // Mimic Clown
  [13.0, -9.5, 6],   // Antlered Mimic
  [0.0, 13.5, 0],    // Neighbor Mimic
  [0.0, -14.0, 5],   // Floating Serpent
];

export function createGameState(seed = Date.now() >>> 0, nightNumber = 1) {
  const rng = { seed: seed >>> 0 || 0x12345678 };
  const entryPoints = new Array(MAX_ENTRY_POINTS);
  for (let i = 0; i < ENTRY_POINT_DEFS.length; i++) {
    entryPoints[i] = createEntryPointState(ENTRY_POINT_DEFS[i]);
  }
  if (nightNumber === 1) {
    entryPoints[0].locked = true;
  }

  const interiorDoors = INTERIOR_DOOR_DEFS.map((def) => createInteriorDoorState(def));
  const furniture = MOVEABLE_FURNITURE_DEFS.map((def, idx) => createFurnitureState(def, idx));
  const chores = CHORE_DEFS.map((def, idx) => createChoreState(def, idx));
  const pickups = PICKUP_DEFS.map((def, idx) => createPickupState(def, idx));

  const monsters = new Array(MONSTER_COUNT);
  for (let k = 0; k < MONSTER_COUNT; k++) {
    const [sx, sz, wp] = MONSTER_SPAWNS[k];
    monsters[k] = createMonsterState(k, sx, sz, wp, nightNumber);
  }

  const players = [createPlayerEntity(0, 0.0, 3.0)];
  const prepDuration = getPrepDurationForNight(nightNumber);
  const stormIntensity = Math.min(1.0, 0.42 + (nightNumber - 1) * 0.14);

  const frontDoorCode = String(1000 + Math.floor(nextRandom(rng) * 9000));
  const dishesTextTimer = 14 + nextRandom(rng) * 18;
  const dishesTriggerProgress = 0.55 + nextRandom(rng) * 0.4;

  return {
    phase: PHASE_TITLE,
    nightNumber,
    maxStoryNights: MAX_STORY_NIGHTS,
    simTime: 0,
    stormTime: 0,
    tickCount: 0,
    nightProgress: 0,

    // Hourly Stage Progression (10 PM -> 6 AM Dawn) + Checkpoints
    hourIndex: HOUR_10PM,
    hourBannerTimer: 0,
    hourBannerText: '',
    hourBannerSubtitle: '',
    checkpointHour: -1, // >= HOUR_12AM once reached
    firstSignsTimer: FIRST_SIGNS_DURATION,
    firstSignsFlickered: false,
    firstSignsShadowTriggered: false,
    serpentSpawned: false,
    serpentIntroShown: false,
    serpentIntroSawGaze: false,
    serpentIntroSawMove: false,
    serpentMovedFlashTimer: 0,
    serpentForeshadowSent: false,
    spoofedTextCooldown: 28,
    spoofedTextCount: 0,
    peakWaveTriggered: false,

    // Tension Director: Quiet Lulls (20-35s calm valleys at ~45-55 BPM)
    lullActive: false,
    lullTimer: 0,
    lullCooldown: 0,

    // Opening Flow: 10 PM Delivery -> Dishes -> 11 PM First Signs -> 12 AM 60s Lockdown -> 1 AM-6 AM
    chores,
    choresCompletedCount: 0,
    deliveryAccepted: false,
    frontDoorUnlockedForDelivery: false,
    dishesCompleted: false,
    dishesComposureBonus: false,
    dishesTextTimer,
    dishesTriggerProgress,
    waterRunning: false,

    // Toggleable Phone UI [P] with live security cam, battery, SMS & mimic notes
    phoneOpen: false,
    phoneOpenedForCode: false,
    phoneTab: 'messages', // 'messages' | 'camera' | 'notes'
    phoneBattery: 100,
    chargingPhone: false,
    phoneMessages: [
      {
        sender: 'MUM',
        time: '10:02 PM',
        text: `Late-night delivery should be on the porch. Front door keypad code is ${frontDoorCode}. After you bring it in, wash the dishes in the kitchen.`,
        spoofed: false,
      },
      {
        sender: 'COURIER',
        time: '10:04 PM',
        text: 'Order dropped at your front mat. Stay dry — storm is rolling in hard.',
        spoofed: false,
      },
    ],
    phoneAlert: {
      active: false,
      timer: 0,
      sender: 'MUM',
      text: '',
    },

    // Front Door Keypad + Multi-Beep Unlock Delay
    frontDoorCode,
    keypadOpen: false,
    keypadInput: '',
    keypadErrorTimer: 0,
    keypadUnlockPending: false,
    keypadUnlockTimer: 0,
    keypadUnlockDuration: KEYPAD_UNLOCK_DELAY,
    keypadBeepCount: 0,
    keypadBeepNext: 0,
    keypadTargetLocked: true,

    // Split Switchboard Circuits (2-of-4 storm power cap)
    switchboardOpen: false,
    circuits: {
      living: false,
      kitchen: true,
      hallway: true,
      exterior: false,
    },

    // Overhead Ceiling Latch / Attic Hatch
    ceilingHatch: (() => {
      const labels = ['L', 'C', 'R'];
      const seq = [0, 1, 2];
      for (let i = seq.length - 1; i > 0; i--) {
        const j = Math.floor(nextRandom(rng) * (i + 1));
        const t = seq[i]; seq[i] = seq[j]; seq[j] = t;
      }
      return {
        x: CEILING_HATCH_DEF.x,
        y: CEILING_HATCH_DEF.y,
        z: CEILING_HATCH_DEF.z,
        w: CEILING_HATCH_DEF.w,
        d: CEILING_HATCH_DEF.d,
        sequence: seq,
        sequenceLabels: seq.map((idx) => labels[idx]),
        step: 0,
        boltStates: [false, false, false],
        locked: false,
        clatterTimer: 0,
        noteText: seq.map((idx) => labels[idx]).join(' → '),
      };
    })(),

    // Prep / scavenge phase (12:00 AM lockdown countdown)
    prepActive: true,
    prepDuration,
    prepTimer: prepDuration,
    disguiseSpawnAttempted: false,
    rng,

    // Scavenge supplies, room keys & inventory
    pickups,
    inventory: createInventoryState(),

    // Stats & progression
    tricksResisted: 0,
    doorsOpenedUnsafe: 0,
    mimicsTrappedCount: 0,
    threatLevel: 0.05,
    houseIntegrity: 100,
    powerOn: true,
    breakerTripTimer: Math.max(24, 38 - nightNumber * 2.5),
    lampFlicker: 1.0,
    lampBlackoutTimer: 0,

    // Heavy storm state
    stormIntensity,
    lightningFlash: 0,
    nextLightningTimer: 8.5,
    pendingThunderDelay: 0,
    nextCreakTimer: 7.5,

    // Clock / metronome (slows down to ~45-55 BPM during quiet lulls)
    clockBpm: 50,
    clockTempo: 50 / 60,
    clockStoppedTimer: 0,
    clockSkipNext: false,

    // UI & camera
    cameraMode: CAM_FIRST_PERSON,
    minimapVisible: true,
    muted: false,
    photosensitiveMode: false,
    statusMessage: '',
    statusMessageTimer: 0,
    loseReason: '',
    breachEntryId: -1,
    breachMonsterKind: MONSTER_EYELESS,
    cameraShake: 0,

    localPlayerId: 0,
    players,

    entryPoints,
    interiorDoors,
    furniture,
    noisePings: [],
    footprints: [],
    monsters,

    // Harmless Glowing-Eyes Entity ("The Watcher") — pure paranoia & atmosphere
    watcher: {
      active: false,
      visible: false,
      roomId: 'kitchen', // 'living' | 'kitchen' | 'hallway'
      spotIdx: 0,
      x: -6.85,
      y: 1.55,
      z: -2.0,
      blinkTimer: 6.5,
      blinking: false,
      viaFlashlight: false,
      respawnCooldown: 18.0,
      fadeTimer: 0,
    },

    // Debug Mode (activated by typing '999' on title or early gameplay)
    debug: {
      enabled: false,
      panelOpen: false,
      deaths: 0,
      lastDeathReason: '',
      toastText: '',
      toastTimer: 0,
    },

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
      monsterKind: MONSTER_EYELESS,
      globalCooldown: 5.5,
      cooldowns: new Float32Array(12),
      flashAlpha: 0,
      silhouetteFlash: 0,
      silhouetteZ: -5.2,
    },

    audioQueue: createAudioEventQueue(),
  };
}

export function resetForNight(state, nightNumber = 1, seed = (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0) {
  const keepMuted = state.muted;
  const keepPhoto = state.photosensitiveMode;
  const keepCam = state.cameraMode;
  const keepMap = state.minimapVisible;
  const keepDebug = state.debug ? { ...state.debug } : null;
  const fresh = createGameState(seed, nightNumber);
  fresh.muted = keepMuted;
  fresh.photosensitiveMode = keepPhoto;
  fresh.cameraMode = keepCam;
  fresh.minimapVisible = keepMap;
  if (keepDebug && keepDebug.enabled) {
    fresh.debug = {
      enabled: true,
      panelOpen: keepDebug.panelOpen,
      deaths: keepDebug.deaths,
      lastDeathReason: keepDebug.lastDeathReason,
      toastText: '',
      toastTimer: 0,
    };
  }
  Object.assign(state, fresh);
  return state;
}

export function resetGameState(state, seed = (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0) {
  return resetForNight(state, 1, seed);
}

export function getActiveMimicCount(state) {
  let n = 0;
  for (let i = 0; i < state.monsters.length; i++) {
    if (state.monsters[i].active) n++;
  }
  return n;
}

export function getActiveCircuitCount(state) {
  if (!state.circuits) return 0;
  let n = 0;
  for (let i = 0; i < CIRCUIT_KEYS.length; i++) {
    if (state.circuits[CIRCUIT_KEYS[i]]) n++;
  }
  return n;
}

export function getHourStageForProgress(nightProgress) {
  const p = Math.max(0, Math.min(1, nightProgress));
  if (p >= 1.0) return HOUR_6AM;
  if (p >= 0.84) return HOUR_5AM;
  if (p >= 0.68) return HOUR_4AM;
  if (p >= 0.44) return HOUR_3AM;
  if (p >= 0.22) return HOUR_2AM;
  return HOUR_1AM;
}

export function getHourStageDef(hourIndex) {
  return HOUR_STAGES[Math.max(0, Math.min(HOUR_STAGES.length - 1, hourIndex))];
}

export function hasKeyForInteriorDoor(inv, door) {
  if (!inv || !inv.keys || !door || !door.roomIds) return false;
  for (let i = 0; i < door.roomIds.length; i++) {
    if (inv.keys[door.roomIds[i]]) return true;
  }
  return false;
}

export function getInteriorDoorsForRoom(state, roomId) {
  const res = [];
  for (let i = 0; i < state.interiorDoors.length; i++) {
    const d = state.interiorDoors[i];
    if (d.roomIds && d.roomIds.includes(roomId)) res.push(d);
  }
  return res;
}

export function isRoomSealed(state, roomId) {
  const doors = getInteriorDoorsForRoom(state, roomId);
  if (doors.length === 0) return false;
  for (let i = 0; i < doors.length; i++) {
    if (doors[i].open || !doors[i].deadlocked) return false;
  }
  return true;
}

export function isMonsterTrappedInRoom(state, roomId) {
  for (let i = 0; i < state.monsters.length; i++) {
    const m = state.monsters[i];
    if (m.active && m.aiState === MSTATE_TRAPPED && m.trappedRoomId === roomId) return true;
  }
  return false;
}

export function isEntrySecured(entry) {
  if (entry.kind === ENTRY_BREAKER) return entry.powerOn;
  if (entry.kind === 1) return (entry.shuttersClosed && entry.boards > 0) || entry.furnitureBarricaded;
  if (entry.hasKeypad || !entry.canBoard) return entry.locked;
  return (entry.locked && entry.boards > 0) || entry.furnitureBarricaded;
}

export function getEntrySecurityScore(entry) {
  if (entry.kind === ENTRY_BREAKER) return entry.powerOn ? 1 : 0;
  if (entry.breached) return 0;
  let score = 0;
  if (entry.kind === 1) {
    if (entry.shuttersClosed) score += 0.4;
  } else {
    if (entry.locked) score += 0.4;
  }
  if (entry.maxBoards > 0) {
    score += 0.45 * (entry.boards / entry.maxBoards);
  }
  if (entry.furnitureBarricaded) {
    score += Math.min(0.45, entry.furnitureReinforce * 0.14);
  }
  return Math.min(1, score);
}

export function getClockLabel(
  nightProgress,
  prepActive = false,
  prepTimer = 0,
  prepDuration = 60,
  isOpening = false,
  hourIndex = -1
) {
  if (hourIndex === HOUR_11PM) return '11:00 PM';
  if (isOpening || hourIndex === HOUR_10PM) return '10:15 PM';
  if (prepActive && prepDuration > 0) {
    const p = 1 - Math.max(0, Math.min(1, prepTimer / prepDuration));
    const min = Math.floor(p * 59);
    const mm = min < 10 ? `0${min}` : `${min}`;
    return `12:${mm} AM`;
  }
  const clamped = Math.min(1, Math.max(0, nightProgress));
  const totalMinutes = Math.floor(NIGHT_START_MINUTES + clamped * (NIGHT_END_MINUTES - NIGHT_START_MINUTES));
  const hour24 = Math.floor(totalMinutes / 60);
  const min = totalMinutes % 60;
  const mm = min < 10 ? `0${min}` : `${min}`;
  if (hour24 === 0) return `12:${mm} AM`;
  return `${hour24}:${mm} AM`;
}

export function computeStereoPan(player, worldX, worldZ) {
  const dx = worldX - player.x;
  const dz = worldZ - player.z;
  const dist = Math.hypot(dx, dz) || 1;
  const rightX = Math.cos(player.yaw);
  const rightZ = -Math.sin(player.yaw);
  const dot = (dx * rightX + dz * rightZ) / dist;
  return Math.max(-1, Math.min(1, dot));
}

export function getFurnitureHalfExtents(f) {
  const rotated = (f.rotSteps & 1) === 1;
  return {
    hw: (rotated ? f.d : f.w) * 0.5,
    hd: (rotated ? f.w : f.d) * 0.5,
  };
}
