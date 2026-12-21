// Flat Casey Muratori-style state structs for "DON'T LET THEM IN" (Don't Open the Door).
// Includes Delivery -> Dishes -> 60s Scavenge flow, Phone SMS thread, 6 interior doors with
// per-room key deadlocking, furniture-disguise mimic state, and 5-entity mimic roster.

import {
  PHASE_TITLE,
  CAM_FIRST_PERSON,
  PLAYER_MAX_STAMINA,
  PREP_START_MINUTES,
  NIGHT_START_MINUTES,
  NIGHT_END_MINUTES,
  MAX_STORY_NIGHTS,
  MONSTER_COUNT,
  MONSTER_DEFS,
  MONSTER_EYELESS,
  MSTATE_INACTIVE,
  MSTATE_STALKING,
  MSTATE_TRAPPED,
  SCARE_NONE,
  ENTRY_BREAKER,
  MAX_AUDIO_EVENTS,
  MAX_ENTRY_POINTS,
  MAX_NOISE_PINGS,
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
    yaw: 0, // forward = (-sin(yaw), -cos(yaw)) -> faces north down hallway
    pitch: -0.04,
    stamina: PLAYER_MAX_STAMINA,
    maxStaminaBonus: 0,
    tired: false,
    isSprinting: false,
    isMoving: false,
    walkPhase: 0,
    footstepAccum: 0,
    flashlightOn: true,
    battery: 68,
    sanity: 100,
    roomName: 'Hallway',
    lookingAtEntryId: -1,
    lookingAtInteriorDoorId: -1,
    lookingAtFurnitureId: -1,
    lookingAtChoreId: -1,
    lookingAtPickupId: -1,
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
    openAngle: 1.0, // visual animation interpolation 0=closed, 1=open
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
    rotSteps: 0, // 0, 1, 2, 3 (multiples of 90 deg)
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
    // Security state
    locked: def.kind === ENTRY_BREAKER,
    shuttersClosed: false,
    boards: 0,
    integrity: 100,
    cracked: false,
    powerOn: def.kind === ENTRY_BREAKER,
    // Furniture barricade reinforcement
    furnitureBarricaded: false,
    furnitureReinforce: 0,
    // Mimic / lure state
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
    active,
    aiState: active ? MSTATE_STALKING : MSTATE_INACTIVE,
    x: startX,
    y: 0,
    z: startZ,
    yaw: 0,
    targetEntryId: -1,
    waypointIdx,
    stateTimer: 3.5 + kind * 1.4,
    attackCooldown: 2.6,
    staggerTimer: 0,
    aggression: 0.18,
    visible: active,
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
    // Furniture-disguise mimic & room isolation state
    insideHouse: false,
    disguisedFurnitureId: -1,
    trappedRoomId: '',
    trappedThumpTimer: 2.5,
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

const MONSTER_SPAWNS = [
  [-11.5, 10.5, 1],  // Eyeless Creature
  [11.5, 10.5, 8],   // Shadow Intruder
  [-13.0, -4.5, 3],  // Mimic Clown
  [13.0, -9.5, 6],   // Antlered Mimic
  [0.0, 13.5, 0],    // Neighbor Mimic
];

export function createGameState(seed = Date.now() >>> 0, nightNumber = 1) {
  const rng = { seed: seed >>> 0 || 0x12345678 };
  const entryPoints = new Array(MAX_ENTRY_POINTS);
  for (let i = 0; i < ENTRY_POINT_DEFS.length; i++) {
    entryPoints[i] = createEntryPointState(ENTRY_POINT_DEFS[i]);
  }
  // Start Front Door locked for the Delivery keypad sequence on Night 1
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
  const stormIntensity = Math.min(1.0, 0.45 + (nightNumber - 1) * 0.14);

  // Randomized 4-digit Front Door Keypad code (readable inside Phone [P]!)
  const frontDoorCode = String(1000 + Math.floor(nextRandom(rng) * 9000));

  // Randomized SMS lockdown trigger during PHASE_DISHES (10–30s or 35–95% dish progress)
  const dishesTextTimer = 10 + nextRandom(rng) * 20;
  const dishesTriggerProgress = 0.35 + nextRandom(rng) * 0.6;

  return {
    phase: PHASE_TITLE,
    nightNumber,
    maxStoryNights: MAX_STORY_NIGHTS,
    simTime: 0,
    stormTime: 0,
    tickCount: 0,
    nightProgress: 0,

    // Finalized Opening Flow: PHASE_DELIVERY -> PHASE_DISHES -> 60s PHASE_PREP -> PHASE_PLAYING
    chores,
    choresCompletedCount: 0,
    deliveryAccepted: false,
    frontDoorUnlockedForDelivery: false,
    dishesCompleted: false,
    dishesComposureBonus: false,
    dishesTextTimer,
    dishesTriggerProgress,
    waterRunning: false,

    // Sleek toggleable Phone UI [P] with SMS thread
    phoneOpen: false,
    phoneMessages: [
      {
        sender: 'MUM',
        time: '2:55 AM',
        text: `Late-night delivery should be on the porch. Front door keypad code is ${frontDoorCode}. After you bring it in, wash the dishes in the kitchen.`,
      },
      {
        sender: 'COURIER',
        time: '2:56 AM',
        text: 'Order dropped at your front mat. Stay dry — storm is rolling in hard.',
      },
    ],
    phoneAlert: {
      active: false,
      timer: 0,
      sender: 'MUM',
      text: '',
    },

    // Randomized 4-digit Front Door Keypad
    frontDoorCode,
    keypadOpen: false,
    keypadInput: '',
    keypadErrorTimer: 0,

    // Overhead Ceiling Latch / Attic Hatch (jump + lock bolts in exact order!)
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

    // Prep / planning / scavenge phase before storm hits (3:00 AM -> 3:14 AM)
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
    threatLevel: 0.1,
    houseIntegrity: 100,
    powerOn: true,
    breakerTripTimer: Math.max(18, 30 - nightNumber * 2.4),
    lampFlicker: 1.0,
    lampBlackoutTimer: 0,

    // Heavy storm state
    stormIntensity,
    lightningFlash: 0,
    nextLightningTimer: 7.5,
    pendingThunderDelay: 0,
    nextCreakTimer: 6.5,

    // Clock / metronome (faster escalating BPM curve)
    clockBpm: 52,
    clockTempo: 52 / 60,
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

    // Multiplayer-ready flat players array
    localPlayerId: 0,
    players,

    // Interactive house systems, interior doors, moveable furniture, acoustic pings & 5 mimics
    entryPoints,
    interiorDoors,
    furniture,
    noisePings: [],
    monsters,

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
      globalCooldown: 5.0,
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
  const fresh = createGameState(seed, nightNumber);
  fresh.muted = keepMuted;
  fresh.photosensitiveMode = keepPhoto;
  fresh.cameraMode = keepCam;
  fresh.minimapVisible = keepMap;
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

export function getClockLabel(nightProgress, prepActive = false, prepTimer = 0, prepDuration = 60, isOpening = false) {
  if (isOpening) return '2:56 AM';
  let totalMinutes;
  if (prepActive && prepDuration > 0) {
    const p = 1 - Math.max(0, Math.min(1, prepTimer / prepDuration));
    totalMinutes = Math.floor(PREP_START_MINUTES + p * (NIGHT_START_MINUTES - PREP_START_MINUTES));
  } else {
    const clamped = Math.min(1, Math.max(0, nightProgress));
    totalMinutes = Math.floor(NIGHT_START_MINUTES + clamped * (NIGHT_END_MINUTES - NIGHT_START_MINUTES));
  }
  const hour24 = Math.floor(totalMinutes / 60);
  const min = totalMinutes % 60;
  const mm = min < 10 ? `0${min}` : `${min}`;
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
