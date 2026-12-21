// Single source of truth for house geometry, wall AABBs, rooms, static & moveable furniture,
// flickering lamps, entry points, and yard layout.
// Consumed identically by physics collision, Three.js rendering, and the 2D floor plan minimap.

import { ENTRY_DOOR, ENTRY_WINDOW, ENTRY_HATCH, ENTRY_BREAKER } from './constants.js';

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
  { id: 'utility', name: 'Utility Room', short: 'UTILITY', minX: 2.0, maxX: 7.5, minZ: -6.0, maxZ: -0.5, floorColor: 0x4b4f56 },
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

// Static built-in fixtures (never move)
export const STATIC_FURNITURE = [
  { id: 'counter_n', x: -4.8, z: -5.35, w: 3.8, d: 0.85, h: 0.96, color: 0x3b4048, collide: true },
  { id: 'fridge', x: -6.85, z: -5.1, w: 0.98, d: 0.98, h: 2.1, color: 0xd0d7de, collide: true },
  { id: 'bed', x: 5.3, z: 4.65, w: 2.1, d: 1.95, h: 0.72, color: 0x354b6e, collide: true },
  { id: 'clock', x: 1.5, z: -0.6, w: 0.64, d: 0.44, h: 2.45, color: 0x462b1c, collide: true },
  { id: 'shelf_u', x: 3.1, z: -5.45, w: 1.8, d: 0.56, h: 2.0, color: 0x444952, collide: true },
];

// 8 moveable furniture pieces promoted into live flat state (`state.furniture[]`)
// Players can grab/slide these with [G] to barricade doors and windows!
export const MOVEABLE_FURNITURE_DEFS = [
  { id: 'sofa', label: 'Living Sofa', kind: 'sofa', x: -5.0, z: 1.0, w: 2.2, d: 0.92, h: 0.92, mass: 3.0, color: 0x613230 },
  { id: 'armchair', label: 'Armchair', kind: 'armchair', x: -3.0, z: 4.7, w: 0.95, d: 0.92, h: 0.9, mass: 1.6, color: 0x4b4338 },
  { id: 'coffee_table', label: 'Coffee Table', kind: 'table', x: -5.0, z: 2.85, w: 1.45, d: 0.78, h: 0.48, mass: 1.4, color: 0x563925 },
  { id: 'bookshelf', label: 'Bookshelf', kind: 'bookshelf', x: -2.58, z: 0.3, w: 1.15, d: 0.5, h: 1.95, mass: 2.8, color: 0x462d1c },
  { id: 'kitchen_table', label: 'Kitchen Table', kind: 'table', x: -4.6, z: -3.2, w: 1.38, d: 0.98, h: 0.78, mass: 2.0, color: 0x6e4c30 },
  { id: 'cabinet_u', label: 'Steel Cabinet', kind: 'cabinet', x: 6.45, z: -1.65, w: 0.9, d: 0.55, h: 1.55, mass: 2.5, color: 0x4b535e },
  { id: 'dresser', label: 'Wood Dresser', kind: 'dresser', x: 3.0, z: 5.25, w: 1.35, d: 0.62, h: 1.05, mass: 2.2, color: 0x5a3a26 },
  { id: 'console_hall', label: 'Hall Console', kind: 'console', x: -1.35, z: -2.2, w: 0.92, d: 0.48, h: 0.85, mass: 1.8, color: 0x4e3524 },
];

// Keep backward-compatible FURNITURE alias (static only)
export const FURNITURE = STATIC_FURNITURE;

export const LAMP_DEF = [
  { id: 'lamp_hall_s', x: 0.0, y: 3.1, z: 2.8, color: 0xffc87c, intensity: 9.5, distance: 11 },
  { id: 'lamp_hall_n', x: 0.0, y: 3.1, z: -3.2, color: 0xffc070, intensity: 8.5, distance: 10 },
  { id: 'lamp_living', x: -5.2, y: 2.9, z: 3.2, color: 0xffb366, intensity: 10.5, distance: 11 },
  { id: 'lamp_kitchen', x: -4.8, y: 3.1, z: -3.2, color: 0xd9e8ff, intensity: 9.0, distance: 10 },
  { id: 'lamp_bedroom', x: 4.8, y: 3.0, z: 2.8, color: 0xffc278, intensity: 9.0, distance: 10 },
  { id: 'lamp_utility', x: 5.2, y: 3.0, z: -3.2, color: 0xffd599, intensity: 7.5, distance: 9 },
];

export const ENTRY_POINT_DEFS = [
  { id: 0, key: 'front_door', label: 'Front Door', room: 'Hallway', kind: ENTRY_DOOR, x: 0.0, y: 1.2, z: 5.95, nx: 0, nz: 1, outsideX: 0.0, outsideZ: 8.8, maxBoards: 2, width: 1.8 },
  { id: 1, key: 'back_door', label: 'Back Door', room: 'Hallway', kind: ENTRY_DOOR, x: 0.0, y: 1.2, z: -5.95, nx: 0, nz: -1, outsideX: 0.0, outsideZ: -9.0, maxBoards: 2, width: 1.8 },
  { id: 2, key: 'living_window', label: 'Living Room Window', room: 'Living Room', kind: ENTRY_WINDOW, x: -7.45, y: 1.7, z: 3.0, nx: -1, nz: 0, outsideX: -9.3, outsideZ: 3.0, maxBoards: 2, width: 1.8 },
  { id: 3, key: 'kitchen_window', label: 'Kitchen Window', room: 'Kitchen', kind: ENTRY_WINDOW, x: -7.45, y: 1.7, z: -3.2, nx: -1, nz: 0, outsideX: -9.3, outsideZ: -3.2, maxBoards: 2, width: 1.8 },
  { id: 4, key: 'bedroom_window', label: 'Bedroom Window', room: 'Bedroom', kind: ENTRY_WINDOW, x: 7.45, y: 1.7, z: 3.0, nx: 1, nz: 0, outsideX: 9.3, outsideZ: 3.0, maxBoards: 2, width: 1.8 },
  { id: 5, key: 'hallway_window', label: 'Porch Window', room: 'Living Room', kind: ENTRY_WINDOW, x: -4.8, y: 1.7, z: 5.95, nx: 0, nz: 1, outsideX: -4.8, outsideZ: 7.8, maxBoards: 2, width: 1.8 },
  { id: 6, key: 'basement_hatch', label: 'Basement Hatch', room: 'Utility Room', kind: ENTRY_HATCH, x: 4.8, y: 0.15, z: -2.6, nx: 0, nz: -1, outsideX: 4.8, outsideZ: -2.6, maxBoards: 2, width: 1.6 },
  { id: 7, key: 'power_breaker', label: 'Power Breaker', room: 'Utility Room', kind: ENTRY_BREAKER, x: 7.25, y: 1.45, z: -4.4, nx: -1, nz: 0, outsideX: 7.25, outsideZ: -4.4, maxBoards: 0, width: 0.8 },
];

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
