// Shared constants and flat numeric enums for "DON'T LET THEM IN" (Don't Open the Door).
// Casey Muratori-style pure ES6 data definitions — zero classes.

export const FIXED_DT = 1 / 60;
export const MAX_FRAME_DT = 0.05;

// Hourly stage timeline: 10 PM -> 11 PM -> 12 AM -> 1 AM -> 2 AM -> 3 AM -> 4 AM -> 5 AM -> 6 AM Dawn
export const HOUR_10PM = 0;
export const HOUR_11PM = 1;
export const HOUR_12AM = 2;
export const HOUR_1AM = 3;
export const HOUR_2AM = 4;
export const HOUR_3AM = 5;
export const HOUR_4AM = 6;
export const HOUR_5AM = 7;
export const HOUR_6AM = 8;

export const HOUR_STAGES = [
  { index: HOUR_10PM, label: '10:00 PM', short: '10 PM', title: 'EVENING', subtitle: 'Check Phone [P] • Accept Delivery • Wash Dishes', startP: -1 },
  { index: HOUR_11PM, label: '11:00 PM', short: '11 PM', title: 'FIRST SIGNS', subtitle: 'Distant thunder rolls across the yard…', startP: -1 },
  { index: HOUR_12AM, label: '12:00 AM', short: '12 AM', title: 'LOCKDOWN', subtitle: '60s to grab room keys, gun, tools & batteries', startP: -1 },
  { index: HOUR_1AM,  label: '1:00 AM',  short: '1 AM',  title: 'TESTING THE HOUSE', subtitle: 'Something circles outside. Keep doors shut.', startP: 0.0 },
  { index: HOUR_2AM,  label: '2:00 AM',  short: '2 AM',  title: 'TESTING THE HOUSE', subtitle: 'They grow bolder. Watch the shadows.', startP: 0.22 },
  { index: HOUR_3AM,  label: '3:00 AM',  short: '3 AM',  title: 'PEAK STORM', subtitle: '3:14 AM approaches. Full mimic roster active.', startP: 0.44 },
  { index: HOUR_4AM,  label: '4:00 AM',  short: '4 AM',  title: 'FALSE CALM', subtitle: 'Uneasy quiet… repair barricades & recharge.', startP: 0.68 },
  { index: HOUR_5AM,  label: '5:00 AM',  short: '5 AM',  title: 'LAST PUSH', subtitle: 'Hold the house until sunrise!', startP: 0.84 },
  { index: HOUR_6AM,  label: '6:00 AM',  short: '6 AM',  title: 'DAWN', subtitle: 'You survived the night.', startP: 1.0 },
];

export const NIGHT_START_MINUTES = 1 * 60;      // 1:00 AM active storm start
export const NIGHT_END_MINUTES = 6 * 60;        // 6:00 AM dawn
export const PREP_START_MINUTES = 0;            // 12:00 AM lockdown start
export const NIGHT_DURATION_SECONDS = 180;      // 3m active survival night across 1 AM -> 6 AM
export const FIRST_SIGNS_DURATION = 10.0;       // 11 PM eerie calm beat before 12 AM SMS lockdown
export const MAX_STORY_NIGHTS = 5;

export function getPrepDurationForNight(nightNumber) {
  return Math.max(35, 60 - (nightNumber - 1) * 6); // 60s, 54s, 48s, 42s, 36s...
}

// Game phases
export const PHASE_TITLE = 0;
export const PHASE_PLAYING = 1;
export const PHASE_NIGHT_CLEAR = 2;
export const PHASE_WIN = 3;
export const PHASE_LOSE = 4;
export const PHASE_CHORES = 5;       // legacy alias kept for compatibility
export const PHASE_PREP = 6;         // 12 AM 60s lockdown scavenge countdown
export const PHASE_DELIVERY = 7;     // 10 PM Part 1: phone code -> keypad -> accept delivery
export const PHASE_DISHES = 8;       // 10 PM Part 2: wash dishes in kitchen sink
export const PHASE_FIRST_SIGNS = 9;  // 11 PM: distant thunder, flicker, stray shadow cue

// Camera modes
export const CAM_FIRST_PERSON = 0;
export const CAM_OVER_SHOULDER = 1;

// Player physics (slightly fairer stamina drain)
export const PLAYER_RADIUS = 0.42;
export const PLAYER_EYE_HEIGHT = 1.62;
export const PLAYER_JUMP_VELOCITY = 6.2;
export const PLAYER_GRAVITY = 18.0;
export const CEILING_HATCH_RANGE = 2.45;
export const PLAYER_WALK_SPEED = 4.6;
export const PLAYER_SPRINT_SPEED = 7.4;
export const PLAYER_MAX_STAMINA = 100;
export const PLAYER_STAMINA_DRAIN = 20;
export const PLAYER_STAMINA_REGEN = 22;
export const INTERACT_RANGE = 3.2;
export const INTERIOR_DOOR_RANGE = 2.65;
export const CHORE_RANGE = 2.6;
export const PICKUP_RANGE = 2.5;
export const OUTLET_RANGE = 2.6;
export const FURNITURE_GRAB_RANGE = 2.65;
export const FURNITURE_BARRICADE_DIST = 1.75;

// Front door keypad multi-beep unlock delay
export const KEYPAD_UNLOCK_DELAY = 1.8;
export const KEYPAD_UNLOCK_BEEPS = 4;

// Split switchboard power cap (choose 2 of 4 circuits during storm)
export const CIRCUIT_MAX_ACTIVE = 2;
export const CIRCUIT_KEYS = ['living', 'kitchen', 'hallway', 'exterior'];

// Phone battery drain / recharge
export const PHONE_CAM_DRAIN_RATE = 5.5;
export const PHONE_RECHARGE_RATE = 24.0;

// Quiet lull tension director
export const LULL_MIN_DURATION = 20.0;
export const LULL_MAX_DURATION = 35.0;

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

// Roster of 6 distinct mimic entity archetypes
export const MONSTER_EYELESS = 0;
export const MONSTER_SHADOW = 1;
export const MONSTER_CLOWN = 2;
export const MONSTER_ANTLERED = 3;
export const MONSTER_NEIGHBOR = 4;
export const MONSTER_SERPENT = 5;
export const MONSTER_COUNT = 6;

export const MONSTER_DEFS = [
  {
    kind: MONSTER_EYELESS,
    name: 'Pale Eyeless Creature',
    introNight: 1,
    tell: 'Smooth pale blank face. No eyes.',
    rule: 'Hunts sound & bright light — stay quiet and dim flashlight when it listens.',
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
    rule: 'Freezes on direct stare — shine your beam straight at it before retreating.',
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
    rule: 'Baits window peeks — stare too long and it slams glass. Shutters stop it.',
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
    rule: 'Breaks weak furniture fast — stack heavy pieces (sofa/bookshelf/cabinet).',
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
    rule: 'Verifiable lies — cross-check its claims against your Phone [P] SMS log.',
    pleas: [
      "It's freezing out here, open up!",
      "It's me, I forgot my keys!",
      'Package at the door — just crack it open.',
      'Hey neighbor, can I borrow a flashlight?',
    ],
  },
  {
    kind: MONSTER_SERPENT,
    name: 'The Floating Serpent',
    introNight: 1,
    tell: 'Long floating segmented body with a pale human-ish face.',
    rule: 'Moves ONLY when unobserved — back away keeping eyes on it, then deadlock the room.',
    pleas: [
      'Don’t turn around.',
      'Keep looking at me...',
      'Just blink once.',
      'I’m right behind your shoulder.',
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
export const AUDIO_HOUR_CHIME = 35;
export const AUDIO_SERPENT_HISS = 36;
export const AUDIO_SERPENT_STARE = 37;

// Limits for flat arrays
export const MAX_PLAYERS = 4;
export const MAX_AUDIO_EVENTS = 32;
export const MAX_ENTRY_POINTS = 8;
export const MAX_NOISE_PINGS = 8;
export const MAX_FOOTPRINTS = 48;
