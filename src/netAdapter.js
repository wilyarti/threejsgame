// Optional multiplayer-ready networking adapter hook.
// Default mode is 'local' (zero server required, solo play works immediately).
// Plugs straight into state.players[] so WebRTC/PeerJS or Socket.IO can synchronize
// flat player structs and entry-point state with zero changes to simulation.js.

import { createPlayerEntity } from './state.js';

export function createNetAdapter(options = {}) {
  const mode = options.mode || 'local'; // 'local' | 'webrtc' | 'socketio'
  const roomId = options.roomId || 'default-house';
  let connected = mode === 'local';
  const remoteInputs = new Map();

  return {
    mode,
    roomId,
    isConnected() {
      return connected;
    },

    async connect(state, endpointUrl = '') {
      if (mode === 'local') {
        connected = true;
        return { ok: true, mode: 'local', playerId: state.localPlayerId };
      }
      // Extension point for PeerJS/WebRTC data channels or Socket.IO room socket:
      // 1. Join room `roomId` at `endpointUrl`
      // 2. Receive assigned player index -> state.localPlayerId
      // 3. On remote input packet -> remoteInputs.set(playerId, flatInput)
      // 4. On snapshot packet -> applySnapshot(state, snapshot)
      console.info(`[netAdapter] '${mode}' stub initialized for room '${roomId}' (${endpointUrl || 'no endpoint'}). Falling back to local.`);
      connected = false;
      return { ok: false, mode, reason: 'stub_only_connect_transport' };
    },

    sendInput(_playerId, _flatInput) {
      if (mode === 'local' || !connected) return;
      // Serialize flat input struct over WebRTC DataChannel or socket.emit('input', ...)
    },

    pollRemoteInputs() {
      return remoteInputs;
    },

    createSnapshot(state) {
      return {
        tickCount: state.tickCount,
        nightProgress: state.nightProgress,
        powerOn: state.powerOn,
        players: state.players.map((p) => ({
          id: p.id,
          active: p.active,
          x: p.x,
          z: p.z,
          yaw: p.yaw,
          pitch: p.pitch,
          isMoving: p.isMoving,
          flashlightOn: p.flashlightOn,
          shirtColor: p.shirtColor,
        })),
        entries: state.entryPoints.map((e) => ({
          id: e.id,
          locked: e.locked,
          shuttersClosed: e.shuttersClosed,
          boards: e.boards,
          integrity: e.integrity,
          powerOn: e.powerOn,
          breached: e.breached,
        })),
      };
    },

    applySnapshot(state, snapshot) {
      if (!snapshot) return;
      for (const sp of snapshot.players || []) {
        if (!state.players[sp.id]) {
          state.players[sp.id] = createPlayerEntity(sp.id, sp.x, sp.z);
        }
        if (sp.id === state.localPlayerId) continue; // Keep local prediction authoritative
        const p = state.players[sp.id];
        p.active = sp.active;
        p.x = sp.x;
        p.z = sp.z;
        p.yaw = sp.yaw;
        p.pitch = sp.pitch;
        p.isMoving = sp.isMoving;
        p.flashlightOn = sp.flashlightOn;
        p.shirtColor = sp.shirtColor;
      }
      for (const se of snapshot.entries || []) {
        const e = state.entryPoints[se.id];
        if (!e) continue;
        e.locked = se.locked;
        e.shuttersClosed = se.shuttersClosed;
        e.boards = se.boards;
        e.integrity = se.integrity;
        e.powerOn = se.powerOn;
        e.breached = se.breached;
      }
    },

    disconnect() {
      remoteInputs.clear();
      connected = false;
    },
  };
}
