// Diegetic architectural 2D floor plan minimap driven strictly by houseLayout.js and flat state.
// Shows rooms, walls, chores (PHASE_CHORES), scavenge pickups, entry points, moveable furniture,
// player marker + flashlight cone, and acoustic noise pings.
// Does NOT wallhack yard monsters unless revealed by Q peek or a lightning flash!

import {
  ROOMS,
  WALL_SEGMENTS,
  STATIC_FURNITURE,
  HOUSE_MIN_X,
  HOUSE_MAX_X,
  HOUSE_MIN_Z,
  HOUSE_MAX_Z,
} from './houseLayout.js';
import {
  ENTRY_BREAKER,
  PHASE_CHORES,
  PICKUP_BATTERY,
  PICKUP_HAMMER,
  PICKUP_PLANKS,
  PICKUP_GUN,
  PICKUP_AMMO,
} from './constants.js';
import { isEntrySecured } from './state.js';

export function renderFloorPlanMinimap(canvas, state) {
  if (!canvas || !state.minimapVisible) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(8, 12, 20, 0.86)';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(130, 175, 220, 0.08)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx < w; gx += 18) {
    ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
  }
  for (let gy = 0; gy < h; gy += 18) {
    ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
  }

  const pad = 14;
  const worldMinX = HOUSE_MIN_X - 0.8;
  const worldMaxX = HOUSE_MAX_X + 0.8;
  const worldMinZ = HOUSE_MIN_Z - 0.8;
  const worldMaxZ = HOUSE_MAX_Z + 3.4;
  const spanX = worldMaxX - worldMinX;
  const spanZ = worldMaxZ - worldMinZ;
  const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
  const offsetX = (w - spanX * scale) * 0.5;
  const offsetY = (h - spanZ * scale) * 0.5;

  const mx = (wx) => offsetX + (wx - worldMinX) * scale;
  const my = (wz) => offsetY + (wz - worldMinZ) * scale;

  // Front porch deck
  ctx.fillStyle = 'rgba(88, 72, 56, 0.35)';
  ctx.strokeStyle = 'rgba(160, 195, 230, 0.35)';
  ctx.lineWidth = 1;
  const px0 = mx(-4.5);
  const py0 = my(6.0);
  const pw = 9.0 * scale;
  const ph = 3.0 * scale;
  ctx.fillRect(px0, py0, pw, ph);
  ctx.strokeRect(px0, py0, pw, ph);
  ctx.fillStyle = 'rgba(180, 210, 240, 0.45)';
  ctx.font = 'bold 8px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PORCH', mx(0), my(7.85));

  // Rooms & subtle labels
  for (let i = 0; i < ROOMS.length; i++) {
    const r = ROOMS[i];
    const x0 = mx(r.minX);
    const y0 = my(r.minZ);
    const rw = (r.maxX - r.minX) * scale;
    const rh = (r.maxZ - r.minZ) * scale;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(30, 44, 64, 0.52)' : 'rgba(24, 36, 54, 0.52)';
    ctx.fillRect(x0, y0, rw, rh);

    ctx.fillStyle = 'rgba(175, 205, 235, 0.42)';
    ctx.font = 'bold 8px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(r.short, mx((r.minX + r.maxX) * 0.5), my((r.minZ + r.maxZ) * 0.5));
  }

  // Static fixtures
  ctx.fillStyle = 'rgba(110, 125, 145, 0.45)';
  for (let i = 0; i < STATIC_FURNITURE.length; i++) {
    const f = STATIC_FURNITURE[i];
    ctx.fillRect(mx(f.x - f.w * 0.5), my(f.z - f.d * 0.5), f.w * scale, f.d * scale);
  }

  // Live moveable furniture blocks (rotated & stacked!)
  const orderedFurn = state.furniture.slice().sort((a, b) => a.y - b.y);
  for (let i = 0; i < orderedFurn.length; i++) {
    const f = orderedFurn[i];
    const rotated = (f.rotSteps & 1) === 1;
    const effW = rotated ? f.d : f.w;
    const effD = rotated ? f.w : f.d;
    const fx = mx(f.x - effW * 0.5);
    const fy = my(f.z - effD * 0.5);
    const fw = Math.max(4, effW * scale);
    const fd = Math.max(4, effD * scale);
    if (f.grabbedBy >= 0) {
      ctx.fillStyle = '#ffd166';
      ctx.strokeStyle = '#ffffff';
    } else if (f.barricadingEntryId >= 0) {
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#bae6fd';
    } else {
      ctx.fillStyle = f.y > 0.1 ? '#d4a373' : '#b08968';
      ctx.strokeStyle = f.y > 0.1 ? '#fde68a' : 'rgba(255,255,255,0.35)';
    }
    ctx.lineWidth = f.y > 0.1 ? 1.8 : 1;
    ctx.fillRect(fx, fy, fw, fd);
    ctx.strokeRect(fx, fy, fw, fd);
  }

  // Ceiling Attic Hatch marker overhead in Hallway
  if (state.ceilingHatch) {
    const ch = state.ceilingHatch;
    const chx = mx(ch.x);
    const chy = my(ch.z);
    ctx.fillStyle = ch.locked ? '#34c759' : '#c084fc';
    ctx.strokeStyle = '#090d14';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(chx, chy - 5);
    ctx.lineTo(chx + 5, chy + 4);
    ctx.lineTo(chx - 5, chy + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Walls
  ctx.fillStyle = '#cddcf0';
  for (let i = 0; i < WALL_SEGMENTS.length; i++) {
    const wall = WALL_SEGMENTS[i];
    if (wall.kind === 'doorBlock' || wall.kind === 'sill') continue;
    ctx.fillRect(
      mx(wall.minX),
      my(wall.minZ),
      Math.max(1.5, (wall.maxX - wall.minX) * scale),
      Math.max(1.5, (wall.maxZ - wall.minZ) * scale)
    );
  }

  const pulse = 0.5 + 0.5 * Math.sin(state.simTime * 7);

  // Scavenge pickups (glowing tiny color-coded markers)
  for (let i = 0; i < state.pickups.length; i++) {
    const p = state.pickups[i];
    if (p.collected) continue;
    const px = mx(p.x);
    const py = my(p.z);
    let col = '#fde047';
    if (p.kind === PICKUP_BATTERY) col = '#facc15';
    else if (p.kind === PICKUP_HAMMER) col = '#fb923c';
    else if (p.kind === PICKUP_PLANKS) col = '#d4a373';
    else if (p.kind === PICKUP_GUN) col = '#f87171';
    else if (p.kind === PICKUP_AMMO) col = '#fca5a5';
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(px, py, 2.7 + pulse * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle chore objective diamonds during PHASE_CHORES
  if (state.phase === PHASE_CHORES) {
    for (let i = 0; i < state.chores.length; i++) {
      const c = state.chores[i];
      if (c.completed) continue;
      const cx = mx(c.x);
      const cy = my(c.z);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = `rgba(255, 224, 102, ${(0.65 + 0.35 * pulse).toFixed(2)})`;
      ctx.fillRect(-3.6, -3.6, 7.2, 7.2);
      ctx.restore();
    }
  }

  // Acoustic noise ripple pings (knocks, attacks, gunshots)
  for (let i = 0; i < state.noisePings.length; i++) {
    const p = state.noisePings[i];
    const t = p.age / p.maxAge;
    const radius = p.kind === 'gunshot' ? 10 + t * 52 : 6 + t * 24;
    ctx.strokeStyle = p.kind === 'gunshot'
      ? `rgba(255, 255, 255, ${(1 - t).toFixed(2)})`
      : p.kind === 'attack'
        ? `rgba(255, 70, 70, ${(1 - t).toFixed(2)})`
        : `rgba(255, 190, 80, ${(1 - t).toFixed(2)})`;
    ctx.lineWidth = p.kind === 'gunshot' ? 2.6 : 2;
    ctx.beginPath();
    ctx.arc(mx(p.x), my(p.z), radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Entry points color-coded by live security state
  for (let i = 0; i < state.entryPoints.length; i++) {
    const e = state.entryPoints[i];
    const ex = mx(e.x);
    const ey = my(e.z);

    let color = '#ff4d4d';
    if (e.breached) color = '#7f1d1d';
    else if (e.kind === ENTRY_BREAKER) color = e.powerOn ? '#34c759' : '#ff3b30';
    else if (e.furnitureBarricaded) color = '#38bdf8';
    else if (e.boards > 0) color = '#fbbf24';
    else if (isEntrySecured(e) || e.locked || e.shuttersClosed) color = '#34c759';

    if (e.mimicPleaActive || e.monsterPressure > 0.25) {
      ctx.strokeStyle = `rgba(255, 150, 40, ${(0.45 + 0.55 * pulse).toFixed(2)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(ex, ey, 7 + pulse * 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ex, ey, e.kind === ENTRY_BREAKER ? 4.2 : 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#090d14';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (e.mimicRevealTimer > 0 && e.peepMonsterVisible >= 0) {
      ctx.fillStyle = '#ff3b30';
      ctx.beginPath();
      ctx.arc(mx(e.outsideX), my(e.outsideZ), 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Player directional view/flashlight cone + marker
  const player = state.players[state.localPlayerId];
  const plX = mx(player.x);
  const plY = my(player.z);
  const fx = -Math.sin(player.yaw);
  const fz = -Math.cos(player.yaw);
  const angle = Math.atan2(fz, fx);

  ctx.fillStyle = player.flashlightOn
    ? 'rgba(255, 240, 175, 0.24)'
    : 'rgba(180, 210, 255, 0.14)';
  ctx.beginPath();
  ctx.moveTo(plX, plY);
  ctx.arc(plX, plY, player.flashlightOn ? 38 : 20, angle - 0.42, angle + 0.42);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(plX, plY, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0ea5e9';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(160, 200, 245, 0.32)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(0.75, 0.75, w - 1.5, h - 1.5);
  ctx.fillStyle = 'rgba(200, 220, 245, 0.65)';
  ctx.font = '600 9px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('FLOOR PLAN [TAB]', 8, 13);
}
