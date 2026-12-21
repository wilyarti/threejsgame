// Higher-resolution procedural PBR canvas texture bundle (albedo + bump + roughness maps).
// Elevates lighting response, surface grain, moisture sheen, and architectural realism with zero external image files.

import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTexture(canvas, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createWoodSet(base = '#5b3c27', dark = '#362215', repeatX = 4, repeatY = 4) {
  const c = makeCanvas(512, 512);
  const b = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  const bctx = b.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, 512, 512);

  const plankH = 64;
  for (let y = 0; y < 512; y += plankH) {
    const shade = (y / plankH) % 3 === 0 ? 0.94 : (y / plankH) % 2 === 0 ? 1.0 : 0.88;
    ctx.fillStyle = base;
    ctx.globalAlpha = 1;
    ctx.fillRect(0, y, 512, plankH);
    ctx.fillStyle = shade < 0.95 ? 'rgba(0,0,0,0.12)' : 'rgba(255,215,175,0.04)';
    ctx.fillRect(0, y, 512, plankH);

    // Fine wood grain fibers + subtle knots
    for (let g = 0; g < 26; g++) {
      const gy = y + ((g * 7 + (y * 0.3)) % (plankH - 4));
      ctx.fillStyle = g % 3 === 0 ? 'rgba(25,14,8,0.18)' : 'rgba(255,220,180,0.05)';
      ctx.fillRect(0, gy, 512, 1.5 + (g % 2));
      bctx.fillStyle = g % 3 === 0 ? '#686868' : '#a8a8a8';
      bctx.fillRect(0, gy, 512, 1.5);
    }

    // Plank seam grooves
    ctx.fillStyle = dark;
    ctx.fillRect(0, y, 512, 3);
    bctx.fillStyle = '#252525';
    bctx.fillRect(0, y, 512, 4);

    const off = ((y / plankH) % 2) * 180;
    const j1 = (off + 96) % 512;
    const j2 = (off + 352) % 512;
    ctx.fillRect(j1, y, 3, plankH);
    ctx.fillRect(j2, y, 3, plankH);
    bctx.fillRect(j1, y, 3, plankH);
    bctx.fillRect(j2, y, 3, plankH);
  }

  return {
    map: finalizeTexture(c, repeatX, repeatY, true),
    bumpMap: finalizeTexture(b, repeatX, repeatY, false),
  };
}

function createWallpaperSet(base = '#3f4048', stripe = '#33343c', repeatX = 4, repeatY = 2) {
  const c = makeCanvas(256, 256);
  const b = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  const bctx = b.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);

  // Subtle vertical damask/stripes
  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = stripe;
    ctx.fillRect(x, 0, 12, 256);
    bctx.fillStyle = '#929292';
    bctx.fillRect(x, 0, 12, 256);
  }

  // Aged plaster speckles & moisture staining near floor
  for (let i = 0; i < 180; i++) {
    const sx = (i * 47) % 256;
    const sy = (i * 83) % 256;
    ctx.fillStyle = i % 4 === 0 ? 'rgba(0,0,0,0.16)' : 'rgba(220,215,205,0.03)';
    ctx.fillRect(sx, sy, 3 + (i % 4), 2 + (i % 3));
    bctx.fillStyle = i % 4 === 0 ? '#5e5e5e' : '#969696';
    bctx.fillRect(sx, sy, 3, 2);
  }

  const grad = ctx.createLinearGradient(0, 190, 0, 256);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(10,8,6,0.42)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 190, 256, 66);

  return {
    map: finalizeTexture(c, repeatX, repeatY, true),
    bumpMap: finalizeTexture(b, repeatX, repeatY, false),
  };
}

function createSidingSet(base = '#2b3038', line = '#181b21', repeatX = 5, repeatY = 2) {
  const c = makeCanvas(256, 256);
  const b = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  const bctx = b.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#888888';
  bctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = line;
    ctx.fillRect(0, y, 256, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fillRect(0, y + 4, 256, 3);
    bctx.fillStyle = '#202020';
    bctx.fillRect(0, y, 256, 5);
    bctx.fillStyle = '#b4b4b4';
    bctx.fillRect(0, y + 5, 256, 6);
  }

  return {
    map: finalizeTexture(c, repeatX, repeatY, true),
    bumpMap: finalizeTexture(b, repeatX, repeatY, false),
  };
}

function createGrassSet() {
  const c = makeCanvas(256, 256);
  const b = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  const bctx = b.getContext('2d');
  ctx.fillStyle = '#142218';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#606060';
  bctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 600; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    ctx.fillStyle = i % 3 === 0 ? '#1d3322' : i % 5 === 0 ? '#0d1710' : '#203827';
    ctx.fillRect(x, y, 4, 4);
    bctx.fillStyle = i % 3 === 0 ? '#989898' : '#404040';
    bctx.fillRect(x, y, 4, 4);
  }
  // Subtle damp rain puddle patches
  ctx.fillStyle = 'rgba(40, 65, 95, 0.25)';
  ctx.beginPath();
  ctx.ellipse(90, 140, 46, 28, 0.4, 0, Math.PI * 2);
  ctx.fill();

  return {
    map: finalizeTexture(c, 16, 16, true),
    bumpMap: finalizeTexture(b, 16, 16, false),
  };
}

function createTileSet(base = '#53585e', grout = '#2d3035', repeatX = 5, repeatY = 5) {
  const c = makeCanvas(256, 256);
  const b = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  const bctx = b.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#a0a0a0';
  bctx.fillRect(0, 0, 256, 256);

  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      ctx.fillStyle = (gx + gy) % 2 === 0 ? base : '#45494f';
      ctx.fillRect(gx * 64 + 3, gy * 64 + 3, 58, 58);
      bctx.fillStyle = '#242424';
      bctx.fillRect(gx * 64, gy * 64, 64, 3);
      bctx.fillRect(gx * 64, gy * 64, 3, 64);
    }
  }
  return {
    map: finalizeTexture(c, repeatX, repeatY, true),
    bumpMap: finalizeTexture(b, repeatX, repeatY, false),
  };
}

export function createRugTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4f2226';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#9e7d47';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, 220, 220);
  ctx.strokeStyle = '#2f1316';
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 36, 184, 184);
  ctx.fillStyle = '#3d191c';
  ctx.fillRect(62, 62, 132, 132);
  ctx.strokeStyle = '#c8a96b';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.strokeRect(72 + i * 10, 72 + i * 10, 112 - i * 20, 112 - i * 20);
  }
  return finalizeTexture(c, 1, 1, true);
}

export function createCrackedGlassTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(130, 175, 210, 0.18)';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(235, 245, 255, 0.92)';
  ctx.lineWidth = 3;
  const cx = 128, cy = 112;
  const rays = [[20, 10], [185, 8], [246, 130], [200, 244], [40, 232], [8, 122], [118, 250]];
  for (const [x1, y1] of rays) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo((cx + x1) * 0.5 + 10, (cy + y1) * 0.5 - 8);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 68, 0.3, Math.PI * 1.4); ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createClownFaceTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f2eef0';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#241c24';
  ctx.beginPath(); ctx.ellipse(78, 96, 30, 34, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(178, 96, 30, 34, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffbe30';
  ctx.beginPath(); ctx.arc(78, 96, 17, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(178, 96, 17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0c080a';
  ctx.beginPath(); ctx.arc(78, 98, 5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(178, 98, 5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c81e2c';
  ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(78, 130); ctx.lineTo(106, 168); ctx.moveTo(178, 130); ctx.lineTo(150, 168); ctx.stroke();
  ctx.fillStyle = '#d91628';
  ctx.beginPath(); ctx.arc(128, 138, 20, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2a0408';
  ctx.beginPath(); ctx.moveTo(32, 166); ctx.quadraticCurveTo(128, 248, 224, 166); ctx.quadraticCurveTo(128, 198, 32, 166); ctx.fill();
  ctx.strokeStyle = '#d91628';
  ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(30, 166); ctx.quadraticCurveTo(128, 250, 226, 166); ctx.stroke();
  ctx.fillStyle = '#f5f2e8';
  for (let tx = 66; tx <= 182; tx += 18) ctx.fillRect(tx, 178 + (tx === 120 ? 4 : 0), 11, 16);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPlayerFaceTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f2c94c';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#1d1e22';
  ctx.beginPath(); ctx.arc(44, 52, 7, 0, Math.PI * 2); ctx.arc(84, 52, 7, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#1d1e22';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(64, 78, 18, 0.2, Math.PI - 0.2); ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTextureBundle() {
  const grass = createGrassSet();
  const floorWood = createWoodSet('#5c3e28', '#2e1d12', 4, 4);
  const floorTile = createTileSet('#52565c', '#2b2e33', 5, 5);
  const wallInterior = createWallpaperSet('#41424a', '#34353d', 4, 2);
  const wallExterior = createSidingSet('#2a2f38', '#171a20', 5, 2);
  const ceiling = createWoodSet('#342a24', '#1d1613', 6, 6);
  const woodDoor = createWoodSet('#4f301c', '#2b190d', 1, 1);
  const woodBoard = createWoodSet('#94683c', '#573a1f', 2, 1);
  const bark = createWoodSet('#2c2019', '#140e0a', 1, 2);

  return {
    grass: grass.map,
    grassBump: grass.bumpMap,
    floorWood: floorWood.map,
    floorWoodBump: floorWood.bumpMap,
    floorTile: floorTile.map,
    floorTileBump: floorTile.bumpMap,
    wallInterior: wallInterior.map,
    wallInteriorBump: wallInterior.bumpMap,
    wallExterior: wallExterior.map,
    wallExteriorBump: wallExterior.bumpMap,
    ceiling: ceiling.map,
    woodDoor: woodDoor.map,
    woodDoorBump: woodDoor.bumpMap,
    woodBoard: woodBoard.map,
    bark: bark.map,
    rug: createRugTexture(),
    crackedGlass: createCrackedGlassTexture(),
    clownFace: createClownFaceTexture(),
    playerFace: createPlayerFaceTexture(),
  };
}
