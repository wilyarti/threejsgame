// Shared constants and flat numeric enums for "DON'T LET THEM IN" (Don't Open the Door).
// Casey Muratori-style pure ES6 data definitions — zero classes.

export const FIXED_DT = 1 / 60;
export const MAX_FRAME_DT = 0.05;

// Night clock: Prep phase runs 3:00 AM -> 3:14 AM, then Storm/Survival runs 3:14 AM -> 6:00 AM
export const PREP_START_MINUTES = 3 * 60;       // 3:00 AM = 180
export const NIGHT_START_MINUTES = 3 * 60 + 14; // 3:14 AM = 194
export const NIGHT_END_MINUTES = 6 * 60;        // 6:00 AM = 360
export const NIGHT_DURATION_SECONDS = 165;      // 2m 45s per active storm night
export const MAX_STORY_NIGHTS = 5;

export function getPrepDurationForNight(nightNumber) {
  return Math.max(30, 60 - (nightNumber - 1) * 7); // 60s, 53s, 46s, 39s, 32s...
}

// Game phases
export const PHASE_TITLE = 0;
export const PHASE_PLAYING = 1;
export const PHASE_NIGHT_CLEAR = 2;
export const PHASE_WIN = 3;
export const PHASE_LOSE = 4;
export const PHASE_CHORES = 5;     // legacy alias kept for compatibility
export const PHASE_PREP = 6;       // 60s lockdown scavenge countdown
export const PHASE_DELIVERY = 7;   // Part 1: gated start until phone code unlocked & delivery accepted
export const PHASE_DISHES = 8;     // Part 2: wash the dishes until randomized SMS alert triggers lockdown

// Camera modes
export const CAM_FIRST_PERSON = 0;
export const CAM_OVER_SHOULDER = 1;

// Player physics
export const PLAYER_RADIUS = 0.42;
export const PLAYER_EYE_HEIGHT = 1.62;
export const PLAYER_JUMP_VELOCITY = 6.2;
export const PLAYER_GRAVITY = 18.0;
export const CEILING_HATCH_RANGE = 2.45;
export const PLAYER_WALK_SPEED = 4.6;
export const PLAYER_SPRINT_SPEED = 7.4;
export const PLAYER_MAX_STAMINA = 100;
export const PLAYER_STAMINA_DRAIN = 28;
export const PLAYER_STAMINA_REGEN = 18;
export const INTERACT_RANGE = 3.2;
export const INTERIOR_DOOR_RANGE = 2.65;
export const CHORE_RANGE = 2.6;
export const PICKUP_RANGE = 2.5;
export const FURNITURE_GRAB_RANGE = 2.65;
export const FURNITURE_BARRICADE_DIST = 1.75;

// Exterior safety margin keeping non-breaching monsters outside house walls
export const MONSTER_EXT_MARGIN = 0.85;

// Entry point kinds
export const ENTRY_DOOR = 0;
export const ENTRY_WINDOW = 1;
export const ENTRY_HATCH = 2;
export const ENTRY_BREAKER = 3;

// Supply pickup kinds
export const PICKUP_BATTERY = 0;
export const PICKUP_HAMMER = 1;
export const PICKUP_PLANKS = 2;
export const PICKUP_GUN = 3;
export const PICKUP_AMMO = 4;
export const PICKUP_KEY = 5;

// Roster of 5 distinct mimic entity archetypes
export const MONSTER_EYELESS = 0;
export const MONSTER_SHADOW = 1;
export const MONSTER_CLOWN = 2;
export const MONSTER_ANTLERED = 3;
export const MONSTER_NEIGHBOR = 4;
export const MONSTER_COUNT = 5;

export const MONSTER_DEFS = [
  {
    kind: MONSTER_EYELESS,
    name: 'Pale Eyeless Creature',
    introNight: 1,
    tell: 'Smooth pale blank face. No eyes.',
    pleas: [
      'Please... I lost my glasses in the rain.',
      'Open the door. I just want to see you.',
      'It is too dark out here. Let me inside.',
      'Do not leave me standing on the porch.',
    ],
  },
  {
    kind: MONSTER_SHADOW,
    name: 'Shadow Intruder',
    introNight: 2,
    tell: 'Four-armed void silhouette flickering in the dark.',
    pleas: [
      'Look closer at the doorway...',
      'Your hallway light is still on.',
      'I am already inside if you blink.',
      'You forgot to lock something behind you.',
    ],
  },
  {
    kind: MONSTER_CLOWN,
    name: 'The Mimic Clown',
    introNight: 3,
    tell: 'Wide red grin and a floating red balloon.',
    pleas: [
      'You dropped something out on the grass!',
      'Just crack the window — it stopped raining.',
      'Want to see what is smiling on your porch?',
      'Come peek closer... just one second.',
    ],
  },
  {
    kind: MONSTER_ANTLERED,
    name: 'The Antlered Mimic',
    introNight: 4,
    tell: 'Branching antlers and pale glowing eyes in the fog.',
    pleas: [
      'Help... something hit my car in the storm.',
      'Let me warm up by your hallway.',
      'Can you hear me scraping at the glass?',
      'The woods are empty. Open the back door.',
    ],
  },
  {
    kind: MONSTER_NEIGHBOR,
    name: 'The Neighbor Mimic',
    introNight: 1,
    tell: 'Stiff posture in a raincoat. Wrong voice cadence.',
    pleas: [
      "It's freezing out here, open up!",
      "It's me, I forgot my keys!",
      'Package at the door — just crack it open.',
      'Hey neighbor, can I borrow a flashlight?',
    ],
  },
];

// Monster AI states
export const MSTATE_INACTIVE = 0;
export const MSTATE_STALKING = 1;
export const MSTATE_APPROACHING = 2;
export const MSTATE_LURING = 3;
export const MSTATE_ATTACKING = 4;
export const MSTATE_RETREATING = 5;
export const MSTATE_DISGUISED = 6;
export const MSTATE_CHASING = 7;
export const MSTATE_TRAPPED = 8;

// Jump-scare event types
export const SCARE_NONE = 0;
export const SCARE_CLOWN_WINDOW = 1;
export const SCARE_CLOWN_BEHIND = 2;
export const SCARE_ANTLERED_SLAM = 3;
export const SCARE_HALLWAY_SILHOUETTE = 4;
export const SCARE_CLOCK_STOP_STARE = 5;
export const SCARE_FALSE_KNOCK = 6;
export const SCARE_BREACH_KILL = 7;
export const SCARE_OPENED_DOOR = 8;
export const SCARE_LIGHTNING_REVEAL = 9;
export const SCARE_FURNITURE_MIMIC = 10;

// Audio event types pushed into state.audioQueue
export const AUDIO_LOCK = 1;
export const AUDIO_BARRICADE = 2;
export const AUDIO_SHUTTER = 3;
export const AUDIO_BREAKER_TRIP = 4;
export const AUDIO_BREAKER_ON = 5;
export const AUDIO_KNOCK = 6;
export const AUDIO_SCRAPE = 7;
export const AUDIO_CREAK = 8;
export const AUDIO_FOOTSTEP = 9;
export const AUDIO_SCARE_STINGER = 10;
export const AUDIO_SCARE_SOFT = 11;
export const AUDIO_CLOWN_LAUGH = 12;
export const AUDIO_GLASS_CRACK = 13;
export const AUDIO_BREACH = 14;
export const AUDIO_WIN_DAWN = 15;
export const AUDIO_PEEP = 16;
export const AUDIO_DOORBELL = 17;
export const AUDIO_THUNDER = 18;
export const AUDIO_DOOR_CREAK_OPEN = 19;
export const AUDIO_FURNITURE_DRAG = 20;
export const AUDIO_PHONE_BUZZ = 21;
export const AUDIO_CHORE_DONE = 22;
export const AUDIO_PICKUP = 23;
export const AUDIO_GUNSHOT = 24;
export const AUDIO_GUN_EMPTY = 25;
export const AUDIO_KEYPAD_BEEP = 26;
export const AUDIO_KEYPAD_OK = 27;
export const AUDIO_KEYPAD_ERR = 28;
export const AUDIO_HATCH_CLATTER = 29;
export const AUDIO_DOOR_TOGGLE = 30;
export const AUDIO_DEADLOCK = 31;
export const AUDIO_ROOM_SEALED = 32;
export const AUDIO_MIMIC_ERUPT = 33;
export const AUDIO_WATER_RUN = 34;

// Limits for flat arrays
export const MAX_PLAYERS = 4;
export const MAX_AUDIO_EVENTS = 32;
export const MAX_ENTRY_POINTS = 8;
export const MAX_NOISE_PINGS = 8;
