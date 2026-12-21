// Single source of truth for house geometry, wall AABBs, rooms, interior doors,
// static & moveable furniture, flickering lamps, entry points, chores, supply pickups, and yard layout.
// Consumed identically by physics collision, Three.js rendering, and the 2D floor plan minimap.

import {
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
} from './constants.js';

export const HOUSE_MIN_X = -7.5;
export const HOUSE_MAX_X = 7.5;
export const HOUSE_MIN_Z = -6.0;
export const HOUSE_MAX_Z = 6.0;
export const WALL_HEIGHT = 3.4;
export const WALL_THICKNESS = 0.28;

export const ROOMS = [
  { id: 'hallway', name: 'Hallway', short: 'HALL', minX: -2.0, maxX: 2.0, minZ: -6.0, maxZ: 6.0, floorColor: 0x624531 },
  { id: 'living', name: 'Living Room', short: 'LIVING', minX: -7.5, maxX: -2.0, minZ: -0.5, maxZ: 6.0, floorColor: 0x705038 },
  { id: 'kitchen', name: 'Kitchen', short: 'KITCHEN', minX: -7.5, maxX: -2.0, minZ: -6.0, maxZ: -0.5, floorColor: 0x6b6f72 },
  { id: 'bedroom', name: 'Bedroom', short: 'BEDROOM', minX: 2.0, maxX: 7.5, minZ: -0.5, maxZ: 6.0, floorColor: 0x5c4438 },
  { id: 'utility', name: 'Switchboard Room', short: 'SWITCH', minX: 2.0, maxX: 7.5, minZ: -6.0, maxZ: -0.5, floorColor: 0x4b4f56 },
];

export const WALL_SEGMENTS = [
  // Exterior South Wall (z = +6.0)
  { minX: -7.64, maxX: -5.7, minZ: 5.86, maxZ: 6.14, h: WALL_HEIGHT, kind: 'ext' },
  { minX: -3.9, maxX: -0.9, minZ: 5.86, maxZ: 6.14, h: WALL_HEIGHT, kind: 'ext' },
  { minX: 0.9, maxX: 7.64, minZ: 5.86, maxZ: 6.14, h: WALL_HEIGHT, kind: 'ext' },
  { minX: -5.7, maxX: -3.9, minZ: 5.86, maxZ: 6.14, h: 1.0, kind: 'sill' },
  { minX: -0.9, maxX: 0.9, minZ: 5.86, maxZ: 6.14, h: 2.4, kind: 'doorBlock' },

  // Exterior North Wall (z = -6.0)
  { minX: -7.64, maxX: -0.9, minZ: -6.14, maxZ: -5.86, h: WALL_HEIGHT, kind: 'ext' },
  { minX: 0.9, maxX: 7.64, minZ: -6.14, maxZ: -5.86, h: WALL_HEIGHT, kind: 'ext' },
  { minX: -0.9, maxX: 0.9, minZ: -6.14, maxZ: -5.86, h: 2.4, kind: 'doorBlock' },

  // Exterior West Wall (x = -7.5)
  { minX: -7.64, maxX: -7.36, minZ: -6.14, maxZ: -4.1, h: WALL_HEIGHT, kind: 'ext' },
  { minX: -7.64, maxX: -7.36, minZ: -2.3, maxZ: 2.1, h: WALL_HEIGHT, kind: 'ext' },
  { minX: -7.64, maxX: -7.36, minZ: 3.9, maxZ: 6.14, h: WALL_HEIGHT, kind: 'ext' },
  { minX: -7.64, maxX: -7.36, minZ: -4.1, maxZ: -2.3, h: 1.0, kind: 'sill' },
  { minX: -7.64, maxX: -7.36, minZ: 2.1, maxZ: 3.9, h: 1.0, kind: 'sill' },

  // Exterior East Wall (x = +7.5)
  { minX: 7.36, maxX: 7.64, minZ: -6.14, maxZ: 2.1, h: WALL_HEIGHT, kind: 'ext' },
  { minX: 7.36, maxX: 7.64, minZ: 3.9, maxZ: 6.14, h: WALL_HEIGHT, kind: 'ext' },
  { minX: 7.36, maxX: 7.64, minZ: 2.1, maxZ: 3.9, h: 1.0, kind: 'sill' },

  // Interior West Hallway Wall (x = -2.0)
  { minX: -2.14, maxX: -1.86, minZ: -6.0, maxZ: -4.2, h: WALL_HEIGHT, kind: 'int' },
  { minX: -2.14, maxX: -1.86, minZ: -1.8, maxZ: 1.6, h: WALL_HEIGHT, kind: 'int' },
  { minX: -2.14, maxX: -1.86, minZ: 4.0, maxZ: 6.0, h: WALL_HEIGHT, kind: 'int' },

  // Interior East Hallway Wall (x = +2.0)
  { minX: 1.86, maxX: 2.14, minZ: -6.0, maxZ: -4.2, h: WALL_HEIGHT, kind: 'int' },
  { minX: 1.86, maxX: 2.14, minZ: -1.8, maxZ: 1.6, h: WALL_HEIGHT, kind: 'int' },
  { minX: 1.86, maxX: 2.14, minZ: 4.0, maxZ: 6.0, h: WALL_HEIGHT, kind: 'int' },

  // Living / Kitchen Divider (z = -0.5)
  { minX: -7.5, maxX: -5.6, minZ: -0.64, maxZ: -0.36, h: WALL_HEIGHT, kind: 'int' },
  { minX: -3.4, maxX: -2.0, minZ: -0.64, maxZ: -0.36, h: WALL_HEIGHT, kind: 'int' },

  // Bedroom / Utility Divider (z = -0.5)
  { minX: 2.0, maxX: 3.6, minZ: -0.64, maxZ: -0.36, h: WALL_HEIGHT, kind: 'int' },
  { minX: 5.6, maxX: 7.5, minZ: -0.64, maxZ: -0.36, h: WALL_HEIGHT, kind: 'int' },
];

// 6 hinged interior doors connecting every room to the hallway and adjacent rooms.
// Every room has 2 doors; collecting that room's SINGLE key lets you deadlock BOTH doors of that room!
export const INTERIOR_DOOR_DEFS = [
  {
    id: 0,
    key: 'door_living_hall',
    label: 'Living Room Door (Hall)',
    roomId: 'living',
    roomIds: ['living'],
    x: -2.0,
    z: 2.8,
    width: 2.4,
    axis: 'z', // spans along Z axis
    hingeDir: 1,
  },
  {
    id: 1,
    key: 'door_living_kitchen',
    label: 'Kitchen–Living Door',
    roomId: 'living',
    roomIds: ['living', 'kitchen'],
    x: -4.5,
    z: -0.5,
    width: 2.2,
    axis: 'x', // spans along X axis
    hingeDir: 1,
  },
  {
    id: 2,
    key: 'door_kitchen_hall',
    label: 'Kitchen Door (Hall)',
    roomId: 'kitchen',
    roomIds: ['kitchen'],
    x: -2.0,
    z: -3.0,
    width: 2.4,
    axis: 'z',
    hingeDir: 1,
  },
  {
    id: 3,
    key: 'door_bedroom_hall',
    label: 'Bedroom Door (Hall)',
    roomId: 'bedroom',
    roomIds: ['bedroom'],
    x: 2.0,
    z: 2.8,
    width: 2.4,
    axis: 'z',
    hingeDir: -1,
  },
  {
    id: 4,
    key: 'door_bedroom_utility',
    label: 'Switchboard–Bedroom Door',
    roomId: 'utility',
    roomIds: ['bedroom', 'utility'],
    x: 4.6,
    z: -0.5,
    width: 2.0,
    axis: 'x',
    hingeDir: -1,
  },
  {
    id: 5,
    key: 'door_utility_hall',
    label: 'Switchboard Door (Hall)',
    roomId: 'utility',
    roomIds: ['utility'],
    x: 2.0,
    z: -3.0,
    width: 2.4,
    axis: 'z',
    hingeDir: -1,
  },
];

// Static built-in fixtures (never move)
export const STATIC_FURNITURE = [
  { id: 'counter_n', x: -4.8, z: -5.35, w: 3.8, d: 0.85, h: 0.96, color: 0x3b4048, collide: true },
  { id: 'fridge', x: -6.85, z: -5.1, w: 0.98, d: 0.98, h: 2.1, color: 0xd0d7de, collide: true },
  { id: 'bed', x: 5.3, z: 4.65, w: 2.1, d: 1.95, h: 0.72, color: 0x354b6e, collide: true },
  { id: 'clock', x: 1.5, z: -0.6, w: 0.64, d: 0.44, h: 2.45, color: 0x462b1c, collide: true },
  { id: 'shelf_u', x: 3.1, z: -5.45, w: 1.8, d: 0.56, h: 2.0, color: 0x444952, collide: true },
];

// 8 moveable furniture pieces promoted into live flat state (`state.furniture[]`)
export const MOVEABLE_FURNITURE_DEFS = [
  { id: 'sofa', label: 'Living Sofa', kind: 'sofa', x: -5.0, z: 1.0, w: 2.2, d: 0.92, h: 0.92, mass: 3.0, weightClass: 'heavy', moveSpeedMult: 0.50, strength: 3.2, color: 0x613230 },
  { id: 'armchair', label: 'Armchair', kind: 'armchair', x: -3.0, z: 4.7, w: 0.95, d: 0.92, h: 0.9, mass: 1.4, weightClass: 'light', moveSpeedMult: 0.58, strength: 1.1, color: 0x4b4338 },
  { id: 'coffee_table', label: 'Coffee Table', kind: 'table', x: -5.0, z: 2.85, w: 1.45, d: 0.78, h: 0.48, mass: 1.2, weightClass: 'light', moveSpeedMult: 0.60, strength: 0.9, color: 0x563925 },
  { id: 'bookshelf', label: 'Bookshelf', kind: 'bookshelf', x: -2.58, z: 0.3, w: 1.15, d: 0.5, h: 1.95, mass: 2.8, weightClass: 'heavy', moveSpeedMult: 0.48, strength: 3.0, color: 0x462d1c },
  { id: 'kitchen_table', label: 'Kitchen Table', kind: 'table', x: -4.6, z: -3.2, w: 1.38, d: 0.98, h: 0.78, mass: 2.0, weightClass: 'medium', moveSpeedMult: 0.62, strength: 1.9, color: 0x6e4c30 },
  { id: 'cabinet_u', label: 'Steel Cabinet', kind: 'cabinet', x: 6.45, z: -1.65, w: 0.9, d: 0.55, h: 1.55, mass: 2.6, weightClass: 'heavy', moveSpeedMult: 0.52, strength: 2.8, color: 0x4b535e },
  { id: 'dresser', label: 'Wood Dresser', kind: 'dresser', x: 3.0, z: 5.25, w: 1.35, d: 0.62, h: 1.05, mass: 2.2, weightClass: 'medium', moveSpeedMult: 0.58, strength: 2.1, color: 0x5a3a26 },
  { id: 'console_hall', label: 'Hall Console', kind: 'console', x: -1.35, z: -2.2, w: 0.92, d: 0.48, h: 0.85, mass: 1.3, weightClass: 'light', moveSpeedMult: 0.56, strength: 1.0, color: 0x4e3524 },
];

export const FURNITURE = STATIC_FURNITURE;

export const LAMP_DEF = [
  { id: 'lamp_hall_s', x: 0.0, y: 3.1, z: 2.8, color: 0xffc87c, intensity: 9.5, distance: 11 },
  { id: 'lamp_hall_n', x: 0.0, y: 3.1, z: -3.2, color: 0xffc070, intensity: 8.5, distance: 10 },
  { id: 'lamp_living', x: -5.2, y: 2.9, z: 3.2, color: 0xffb366, intensity: 10.5, distance: 11 },
  { id: 'lamp_kitchen', x: -4.8, y: 3.1, z: -3.2, color: 0xd9e8ff, intensity: 9.0, distance: 10 },
  { id: 'lamp_bedroom', x: 4.8, y: 3.0, z: 2.8, color: 0xffc278, intensity: 9.0, distance: 10 },
  { id: 'lamp_utility', x: 5.2, y: 3.0, z: -3.2, color: 0xffd599, intensity: 7.5, distance: 9 },
];

// All exterior approach coordinates sit cleanly OUTSIDE the house exterior walls + margin.
export const ENTRY_POINT_DEFS = [
  { id: 0, key: 'front_door', label: 'Front Door', room: 'Hallway', kind: ENTRY_DOOR, x: 0.0, y: 1.2, z: 5.95, nx: 0, nz: 1, outsideX: 0.0, outsideZ: 8.85, maxBoards: 0, canBoard: false, canFurnitureBarricade: false, hasKeypad: true, width: 1.8 },
  { id: 1, key: 'back_door', label: 'Back Door', room: 'Hallway', kind: ENTRY_DOOR, x: 0.0, y: 1.2, z: -5.95, nx: 0, nz: -1, outsideX: 0.0, outsideZ: -8.95, maxBoards: 2, width: 1.8 },
  { id: 2, key: 'living_window', label: 'Living Room Window', room: 'Living Room', kind: ENTRY_WINDOW, x: -7.45, y: 1.7, z: 3.0, nx: -1, nz: 0, outsideX: -9.45, outsideZ: 3.0, maxBoards: 2, width: 1.8 },
  { id: 3, key: 'kitchen_window', label: 'Kitchen Window', room: 'Kitchen', kind: ENTRY_WINDOW, x: -7.45, y: 1.7, z: -3.2, nx: -1, nz: 0, outsideX: -9.45, outsideZ: -3.2, maxBoards: 2, width: 1.8 },
  { id: 4, key: 'bedroom_window', label: 'Bedroom Window', room: 'Bedroom', kind: ENTRY_WINDOW, x: 7.45, y: 1.7, z: 3.0, nx: 1, nz: 0, outsideX: 9.45, outsideZ: 3.0, maxBoards: 2, width: 1.8 },
  { id: 5, key: 'hallway_window', label: 'Porch Window', room: 'Living Room', kind: ENTRY_WINDOW, x: -4.8, y: 1.7, z: 5.95, nx: 0, nz: 1, outsideX: -4.8, outsideZ: 8.15, maxBoards: 2, width: 1.8 },
  { id: 6, key: 'basement_hatch', label: 'Basement Hatch', room: 'Switchboard Room', kind: ENTRY_HATCH, x: 4.8, y: 0.15, z: -2.6, nx: 1, nz: 0, outsideX: 9.45, outsideZ: -2.6, maxBoards: 2, width: 1.6 },
  { id: 7, key: 'power_breaker', label: 'Power Breaker', room: 'Switchboard Room', kind: ENTRY_BREAKER, x: 7.25, y: 1.45, z: -4.4, nx: -1, nz: 0, outsideX: 9.45, outsideZ: -4.4, maxBoards: 0, width: 0.8 },
];

// Finalized opening sequence: Part 1 Delivery -> Part 2 Dishes (no filler clothes chore)
export const CHORE_DEFS = [
  { id: 0, key: 'delivery', label: 'Accept Late-Night Delivery', room: 'Hallway', x: 0.0, z: 4.95, duration: 0.85, hint: 'Check Phone [P] for code, unlock Front Door keypad, then [E]' },
  { id: 1, key: 'dishes', label: 'Wash the Dishes', room: 'Kitchen', x: -4.8, z: -4.45, duration: 2.6, hint: 'Kitchen sink (grants composure bonus if finished!)' },
];

// Physical scavenge supplies + 4 distinct room keys scattered across the house
export const PICKUP_DEFS = [
  { id: 0, key: 'bat_hall', kind: PICKUP_BATTERY, label: 'Batteries', x: -1.15, z: -2.55, value: 55, room: 'Hallway' },
  { id: 1, key: 'bat_living', kind: PICKUP_BATTERY, label: 'Batteries', x: -6.55, z: 4.65, value: 55, room: 'Living Room' },
  { id: 2, key: 'hammer_util', kind: PICKUP_HAMMER, label: 'Hammer & Nails', x: 3.1, z: -4.45, value: 8, room: 'Switchboard Room' },
  { id: 3, key: 'planks_util', kind: PICKUP_PLANKS, label: 'Boarding Planks (+3)', x: 5.5, z: -4.65, value: 3, room: 'Switchboard Room' },
  { id: 4, key: 'planks_hall', kind: PICKUP_PLANKS, label: 'Boarding Planks (+3)', x: 1.25, z: 4.75, value: 3, room: 'Hallway' },
  { id: 5, key: 'planks_kit', kind: PICKUP_PLANKS, label: 'Boarding Planks (+2)', x: -6.35, z: -1.65, value: 2, room: 'Kitchen' },
  { id: 6, key: 'gun_bed', kind: PICKUP_GUN, label: 'Home-Defense Gun (2)', x: 6.4, z: 4.4, value: 2, room: 'Bedroom' },
  { id: 7, key: 'ammo_kit', kind: PICKUP_AMMO, label: 'Shells (+2)', x: -3.45, z: -4.65, value: 2, room: 'Kitchen' },
  { id: 8, key: 'key_living', kind: PICKUP_KEY, roomKey: 'living', label: 'Living Room Key', x: -6.2, z: 0.75, value: 1, room: 'Living Room' },
  { id: 9, key: 'key_kitchen', kind: PICKUP_KEY, roomKey: 'kitchen', label: 'Kitchen Key', x: -6.35, z: -3.95, value: 1, room: 'Kitchen' },
  { id: 10, key: 'key_bedroom', kind: PICKUP_KEY, roomKey: 'bedroom', label: 'Bedroom Key', x: 3.15, z: 3.85, value: 1, room: 'Bedroom' },
  { id: 11, key: 'key_utility', kind: PICKUP_KEY, roomKey: 'utility', label: 'Switchboard Key', x: 4.15, z: -4.65, value: 1, room: 'Switchboard Room' },
];

export const ROOM_KEY_COLORS = {
  living: 0x38bdf8,
  kitchen: 0xfacc15,
  bedroom: 0xc084fc,
  utility: 0xf87171,
};

// Exterior perimeter routing corners strictly outside house walls + MONSTER_EXT_MARGIN
export const EXTERIOR_CORNERS = [
  { x: -9.8, z: -8.6 },
  { x: 9.8, z: -8.6 },
  { x: 9.8, z: 8.6 },
  { x: -9.8, z: 8.6 },
];

export const YARD_WAYPOINTS = [
  { x: 0.0, z: 12.5 },
  { x: -10.5, z: 10.5 },
  { x: -13.0, z: 3.0 },
  { x: -13.0, z: -4.0 },
  { x: -9.8, z: -11.5 },
  { x: 0.0, z: -12.5 },
  { x: 9.8, z: -11.0 },
  { x: 13.0, z: -3.0 },
  { x: 13.0, z: 3.5 },
  { x: 10.5, z: 10.5 },
];

export const TREE_POSITIONS = [
  [-15, 11, 1.1], [-18, 2, 1.3], [-16, -9, 1.0], [-11, -15, 1.2],
  [0, -17, 1.4], [10, -16, 1.1], [16, -10, 1.3], [17, 1, 1.2],
  [15, 10, 1.0], [11, 16, 1.25], [-10, 16, 1.15], [-19, -15, 1.5],
  [19, -14, 1.4], [-21, 13, 1.3], [21, 14, 1.45],
];

export function findRoomName(x, z) {
  for (let i = 0; i < ROOMS.length; i++) {
    const r = ROOMS[i];
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
      return r.name;
    }
  }
  return 'Front Porch';
}

export function findRoomId(x, z) {
  for (let i = 0; i < ROOMS.length; i++) {
    const r = ROOMS[i];
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
      return r.id;
    }
  }
  return '';
}

export const CEILING_HATCH_DEF = { x: 0.0, y: 3.28, z: -1.6, w: 1.35, d: 1.35, room: 'Hallway' };

// Phone charging wall outlets (Kitchen & Bedroom)
export const PHONE_OUTLETS = [
  { id: 'outlet_kitchen', label: 'Kitchen Outlet', room: 'Kitchen', x: -3.2, z: -5.55 },
  { id: 'outlet_bedroom', label: 'Bedroom Outlet', room: 'Bedroom', x: 6.95, z: 1.5 },
];
