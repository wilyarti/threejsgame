// Shared constants and flat enum values for Lockdown Night (Roblox-style 3D horror).
// Zero classes — plain immutable objects and numeric IDs for cache-friendly flat state.

export const FIXED_DT = 1 / 60;
export const MAX_FRAME_DT = 0.05;

// Survival night duration: 12:00 AM (0.0) to 6:00 AM (1.0) in 210 real seconds (3m 30s)
export const NIGHT_DURATION_SECONDS = 210;
export const START_HOUR = 0; // 12:00 AM
export const END_HOUR = 6;   // 6:00 AM

// Game phases
export const PHASE_TITLE = 0;
export const PHASE_PLAYING = 1;
export const PHASE_WIN = 2;
export const PHASE_LOSE = 3;

// Camera modes
export const CAM_FIRST_PERSON = 0;
export const CAM_OVER_SHOULDER = 1;

// Player physics
export const PLAYER_RADIUS = 0.42;
export const PLAYER_EYE_HEIGHT = 1.62;
export const PLAYER_WALK_SPEED = 4.6;
export const PLAYER_SPRINT_SPEED = 7.4;
export const PLAYER_MAX_STAMINA = 100;
export const PLAYER_STAMINA_DRAIN = 28; // per second while sprinting
export const PLAYER_STAMINA_REGEN = 18; // per second while resting
export const INTERACT_RANGE = 3.2;

// Entry point kinds
export const ENTRY_DOOR = 0;
export const ENTRY_WINDOW = 1;
export const ENTRY_HATCH = 2;
export const ENTRY_BREAKER = 3;

// Monster kinds
export const MONSTER_CLOWN = 0;
export const MONSTER_WENDIGO = 1;

// Monster AI states
export const MSTATE_IDLE = 0;
export const MSTATE_STALKING = 1;
export const MSTATE_APPROACHING = 2;
export const MSTATE_PEEKING = 3;
export const MSTATE_ATTACKING = 4;
export const MSTATE_RETREATING = 5;

// Jump-scare event types
export const SCARE_NONE = 0;
export const SCARE_CLOWN_WINDOW = 1;
export const SCARE_CLOWN_BEHIND = 2;
export const SCARE_WENDIGO_SLAM = 3;
export const SCARE_HALLWAY_SILHOUETTE = 4;
export const SCARE_CLOCK_STOP_STARE = 5;
export const SCARE_FALSE_KNOCK = 6;
export const SCARE_BREACH_KILL = 7;

export const SCARE_NAMES = [
  'NONE',
  'CLOWN_WINDOW',
  'CLOWN_BEHIND',
  'WENDIGO_SLAM',
  'HALLWAY_SILHOUETTE',
  'CLOCK_STOP_STARE',
  'FALSE_KNOCK',
  'BREACH_KILL',
];

// Audio event types pushed into state.pendingAudioEvents ring buffer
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

// Limits for flat arrays
export const MAX_PLAYERS = 4;
export const MAX_AUDIO_EVENTS = 24;
export const MAX_ENTRY_POINTS = 8;
export const MAX_MONSTERS = 2;
export const MAX_THREAT_LOGS = 6;
