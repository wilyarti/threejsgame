// Single source of truth for house geometry, wall AABBs, rooms, furniture, and interactive entry points.
// Both simulation collision and Three.js rendering read from these exact flat structs.

import { ENTRY_DOOR, ENTRY_WINDOW, ENTRY_HATCH, ENTRY_BREAKER } from './constants.js';

export const HOUSE_MIN_X = -7.5;
export const HOUSE_MAX_X = 7.5;
export const HOUSE_MIN_Z = -6.0;
export const HOUSE_MAX_Z = 6.0;
export const WALL_HEIGHT = 3.4;
export const WALL_THICKNESS = 0.28;

export const ROOMS = [
  { id: 'hallway', name: 'Hallway', minX: -2.0, maxX: 2.0, minZ: -6.0, maxZ: 6.0, floorColor: 0x5c4230 },
  { id: 'living', name: 'Living Room', minX: -7.5, maxX: -2.0, minZ: -0.5, maxZ: 6.0, floorColor: 0x6b4c35 },
  { id: 'kitchen', name: 'Kitchen', minX: -7.5, maxX: -2.0, minZ: -6.0, maxZ: -0.5, floorColor: 0x6a6e6c },
  { id: 'bedroom', name: 'Bedroom', minX: 2.0, maxX: 7.5, minZ: -0.5, maxZ: 6.0, floorColor: 0x594238 },
  { id: 'utility', name: 'Utility Room', minX: 2.0, maxX: 7.5, minZ: -6.0, maxZ: -0.5, floorColor: 0x4b4e54 },
];

// Each wall segment is a flat AABB box on XZ used for both collision and mesh creation.
// Openings for doors are left open in interior walls; exterior walls leave clean gaps for doors/windows.
export const WALL_SEGMENTS = [
  // === Exterior South Wall (z = +6.0) ===
  // Front window at x=-4.8 (width 1.8), Front door at x=0 (width 1.8)
  { minX: -7.64, maxX: -5.7, minZ: 5.86, maxZ: 6.14, h: WALL_HEIGHT, kind: 'ext' },
  { minX: -3.9, maxX: -0.9, minZ: 5.86, maxZ: 6.14, h: WALL_HEIGHT, kind: 'ext' },
  { minX: 0.9, maxX: 7.64, minZ: 5.86, maxZ: 6.14, h: WALL_HEIGHT, kind: 'ext' },
  // Solid lower sill blockers for windows (so player can't walk through south window)
  { minX: -5.7, maxX: -3.9, minZ: 5.86, maxZ: 6.14, h: 1.0, kind: 'sill' },
  // Front door blocker (collision only when closed, always solid to player walking out)
  { minX: -0.9, maxX: 0.9, minZ: 5.86, maxZ: 6.14, h: 2.4, kind: 'doorBlock' },

  // === Exterior North Wall (z = -6.0) ===
  // Back door at x=0 (width 1.8)
  { minX: -7.64, maxX: -0.9, minZ: -6.14, maxZ: -5.86, h: WALL_HEIGHT, kind: 'ext' },
  { minX: 0.9, maxX: 7.64, minZ: -6.14, maxZ: -5.86, h: WALL_HEIGHT, kind: 'ext' },
  { minX: -0.9, maxX: 0.9, minZ: -6.14, maxZ: -5.86, h: 2.4, kind: 'doorBlock' },

  // === Exterior West Wall (x = -7.5) ===
  // Kitchen window at z=-3.2 (width 1.8), Living window at z=+3.0 (width 1.8)
  { minX: -7.64, maxX: -7.36, minZ: -6.14, maxZ: -4.1, h: WALL_HEIGHT, kind: 'ext' },
  { minX: -7.64, maxX: -7.36, minZ: -2.3, maxZ: 2.1, h: WALL_HEIGHT, kind: 'ext' },
  { minX: -7.64, maxX: -7.36, minZ: 3.9, maxZ: 6.14, h: WALL_HEIGHT, kind: 'ext' },
  { minX: -7.64, maxX: -7.36, minZ: -4.1, maxZ: -2.3, h: 1.0, kind: 'sill' },
  { minX: -7.64, maxX: -7.36, minZ: 2.1, maxZ: 3.9, h: 1.0, kind: 'sill' },

  // === Exterior East Wall (x = +7.5) ===
  // Bedroom window at z=+3.0 (width 1.8)
  { minX: 7.36, maxX: 7.64, minZ: -6.14, maxZ: 2.1, h: WALL_HEIGHT, kind: 'ext' },
  { minX: 7.36, maxX: 7.64, minZ: 3.9, maxZ: 6.14, h: WALL_HEIGHT, kind: 'ext' },
  { minX: 7.36, maxX: 7.64, minZ: 2.1, maxZ: 3.9, h: 1.0, kind: 'sill' },

  // === Interior West Hallway Wall (x = -2.0) ===
  // Doorway to Kitchen z=-4.2..-1.8, Doorway to Living Room z=1.6..4.0
  { minX: -2.14, maxX: -1.86, minZ: -6.0, maxZ: -4.2, h: WALL_HEIGHT, kind: 'int' },
  { minX: -2.14, maxX: -1.86, minZ: -1.8, maxZ: 1.6, h: WALL_HEIGHT, kind: 'int' },
  { minX: -2.14, maxX: -1.86, minZ: 4.0, maxZ: 6.0, h: WALL_HEIGHT, kind: 'int' },

  // === Interior East Hallway Wall (x = +2.0) ===
  // Doorway to Utility z=-4.2..-1.8, Doorway to Bedroom z=1.6..4.0
  { minX: 1.86, maxX: 2.14, minZ: -6.0, maxZ: -4.2, h: WALL_HEIGHT, kind: 'int' },
  { minX: 1.86, maxX: 2.14, minZ: -1.8, maxZ: 1.6, h: WALL_HEIGHT, kind: 'int' },
  { minX: 1.86, maxX: 2.14, minZ: 4.0, maxZ: 6.0, h: WALL_HEIGHT, kind: 'int' },

  // === Living Room / Kitchen Divider (z = -0.5) ===
  // Open archway x = -5.6..-3.4
  { minX: -7.5, maxX: -5.6, minZ: -0.64, maxZ: -0.36, h: WALL_HEIGHT, kind: 'int' },
  { minX: -3.4, maxX: -2.0, minZ: -0.64, maxZ: -0.36, h: WALL_HEIGHT, kind: 'int' },

  // === Bedroom / Utility Divider (z = -0.5) ===
  // Solid divider with doorway x = 3.6..5.6
  { minX: 2.0, maxX: 3.6, minZ: -0.64, maxZ: -0.36, h: WALL_HEIGHT, kind: 'int' },
  { minX: 5.6, maxX: 7.5, minZ: -0.64, maxZ: -0.36, h: WALL_HEIGHT, kind: 'int' },
];

// Solid furniture AABBs (collision + rendering)
export const FURNITURE = [
  // Living room couch & coffee table
  { id: 'couch', x: -5.0, z: 1.1, w: 2.6, d: 1.0, h: 0.95, color: 0x5f3232, collide: true },
  { id: 'coffee_table', x: -5.0, z: 2.8, w: 1.6, d: 0.85, h: 0.5, color: 0x4b3120, collide: true },
  { id: 'tv_stand', x: -2.75, z: 0.25, w: 1.1, d: 0.55, h: 0.65, color: 0x2c2e33, collide: true },
  // Kitchen counter & island
  { id: 'counter_n', x: -4.8, z: -5.3, w: 4.0, d: 0.9, h: 1.0, color: 0x3b4048, collide: true },
  { id: 'fridge', x: -6.85, z: -5.1, w: 1.0, d: 1.0, h: 2.1, color: 0xd0d7de, collide: true },
  { id: 'table_k', x: -4.6, z: -3.2, w: 1.4, d: 1.1, h: 0.8, color: 0x6f4d32, collide: true },
  // Bedroom bed & dresser
  { id: 'bed', x: 5.2, z: 4.6, w: 2.2, d: 2.0, h: 0.72, color: 0x354b6e, collide: true },
  { id: 'dresser', x: 3.0, z: 5.3, w: 1.5, d: 0.7, h: 1.1, color: 0x5b3b28, collide: true },
  // Hallway grandfather clock
  { id: 'clock', x: 1.45, z: -0.6, w: 0.68, d: 0.45, h: 2.45, color: 0x462b1c, collide: true },
  // Utility shelving
  { id: 'shelf_u', x: 3.1, z: -5.4, w: 1.8, d: 0.6, h: 2.0, color: 0x444952, collide: true },
];

// Flickering interior lamp positions
export const LAMP_DEF = [
  { id: 'lamp_hall_s', x: 0.0, y: 3.1, z: 2.8, color: 0xffc87c, intensity: 9.5, distance: 11 },
  { id: 'lamp_hall_n', x: 0.0, y: 3.1, z: -3.2, color: 0xffc070, intensity: 8.5, distance: 10 },
  { id: 'lamp_living', x: -5.2, y: 2.9, z: 3.2, color: 0xffb366, intensity: 10.5, distance: 11 },
  { id: 'lamp_kitchen', x: -4.8, y: 3.1, z: -3.2, color: 0xd9e8ff, intensity: 9.0, distance: 10 },
  { id: 'lamp_bedroom', x: 4.8, y: 3.0, z: 2.8, color: 0xffc278, intensity: 9.0, distance: 10 },
  { id: 'lamp_utility', x: 5.2, y: 3.0, z: -3.2, color: 0xffd599, intensity: 7.5, distance: 9 },
];

// 8 interactive entry points / systems
export const ENTRY_POINT_DEFS = [
  {
    id: 0,
    key: 'front_door',
    label: 'Front Door',
    room: 'Hallway',
    kind: ENTRY_DOOR,
    x: 0.0,
    y: 1.2,
    z: 5.95,
    nx: 0,
    nz: 1,
    outsideX: 0.0,
    outsideZ: 8.8,
    maxBoards: 2,
    width: 1.8,
  },
  {
    id: 1,
    key: 'back_door',
    label: 'Back Door',
    room: 'Hallway',
    kind: ENTRY_DOOR,
    x: 0.0,
    y: 1.2,
    z: -5.95,
    nx: 0,
    nz: -1,
    outsideX: 0.0,
    outsideZ: -9.0,
    maxBoards: 2,
    width: 1.8,
  },
  {
    id: 2,
    key: 'living_window',
    label: 'Living Room Window',
    room: 'Living Room',
    kind: ENTRY_WINDOW,
    x: -7.45,
    y: 1.7,
    z: 3.0,
    nx: -1,
    nz: 0,
    outsideX: -9.3,
    outsideZ: 3.0,
    maxBoards: 2,
    width: 1.8,
  },
  {
    id: 3,
    key: 'kitchen_window',
    label: 'Kitchen Window',
    room: 'Kitchen',
    kind: ENTRY_WINDOW,
    x: -7.45,
    y: 1.7,
    z: -3.2,
    nx: -1,
    nz: 0,
    outsideX: -9.3,
    outsideZ: -3.2,
    maxBoards: 2,
    width: 1.8,
  },
  {
    id: 4,
    key: 'bedroom_window',
    label: 'Bedroom Window',
    room: 'Bedroom',
    kind: ENTRY_WINDOW,
    x: 7.45,
    y: 1.7,
    z: 3.0,
    nx: 1,
    nz: 0,
    outsideX: 9.3,
    outsideZ: 3.0,
    maxBoards: 2,
    width: 1.8,
  },
  {
    id: 5,
    key: 'hallway_window',
    label: 'Porch Window',
    room: 'Living Room',
    kind: ENTRY_WINDOW,
    x: -4.8,
    y: 1.7,
    z: 5.95,
    nx: 0,
    nz: 1,
    outsideX: -4.8,
    outsideZ: 7.8,
    maxBoards: 2,
    width: 1.8,
  },
  {
    id: 6,
    key: 'basement_hatch',
    label: 'Basement Hatch',
    room: 'Utility Room',
    kind: ENTRY_HATCH,
    x: 4.8,
    y: 0.15,
    z: -2.6,
    nx: 0,
    nz: -1,
    outsideX: 4.8,
    outsideZ: -2.6,
    maxBoards: 2,
    width: 1.6,
  },
  {
    id: 7,
    key: 'power_breaker',
    label: 'Power Breaker',
    room: 'Utility Room',
    kind: ENTRY_BREAKER,
    x: 7.25,
    y: 1.45,
    z: -4.4,
    nx: -1,
    nz: 0,
    outsideX: 7.25,
    outsideZ: -4.4,
    maxBoards: 0,
    width: 0.8,
  },
];

// Yard patrol waypoints for monsters stalking outside
export const YARD_WAYPOINTS = [
  { x: 0.0, z: 12.5 },
  { x: -10.5, z: 10.5 },
  { x: -13.0, z: 3.0 },
  { x: -13.0, z: -4.0 },
  { x: -9.5, z: -11.5 },
  { x: 0.0, z: -12.5 },
  { x: 9.5, z: -11.0 },
  { x: 13.0, z: -3.0 },
  { x: 13.0, z: 3.5 },
  { x: 10.5, z: 10.5 },
];

// Decorative blocky tree positions outside the house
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
