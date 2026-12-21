// Procedural Roblox-style canvas textures (zero external image files required).
// Generates classic plastic stud plates, wood planks, siding, wallpaper, grass, brick, and cracked glass.

import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTexture(canvas, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createStudTexture(baseHex, highlightHex, shadowHex, repeatX = 4, repeatY = 4) {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);

  // Classic Roblox 2x2 stud grid per tile
  for (let gx = 0; gx < 2; gx++) {
    for (let gy = 0; gy < 2; gy++) {
      const cx = gx * 64 + 32;
      const cy = gy * 64 + 32;
      ctx.fillStyle = shadowHex;
      ctx.beginPath();
      ctx.arc(cx + 2, cy + 3, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = baseHex;
      ctx.beginPath();
      ctx.arc(cx, cy, 17, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = highlightHex;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx - 1, cy - 1, 14, Math.PI * 0.9, Math.PI * 1.9);
      ctx.stroke();
    }
  }
  return finalizeTexture(c, repeatX, repeatY);
}

export function createWoodPlankTexture(base = '#5f412c', dark = '#422c1d', repeatX = 3, repeatY = 3) {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  const plankH = 32;
  for (let y = 0; y < 256; y += plankH) {
    ctx.fillStyle = (y / plankH) % 2 === 0 ? base : '#563a27';
    ctx.fillRect(0, y, 256, plankH);

    // Subtle grain streaks
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let g = 0; g < 10; g++) {
      const gy = y + 3 + (g * 3) % (plankH - 4);
      ctx.fillRect(0, gy, 256, 1.5);
    }

    // Plank seam
    ctx.fillStyle = dark;
    ctx.fillRect(0, y, 256, 2);
    const offset = ((y / plankH) % 2) * 128;
    ctx.fillRect((offset + 64) % 256, y, 2, plankH);
    ctx.fillRect((offset + 192) % 256, y, 2, plankH);
  }
  return finalizeTexture(c, repeatX, repeatY);
}

export function createWallpaperTexture(base = '#3a3b42', stripe = '#313239', repeatX = 4, repeatY = 2) {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = stripe;
  for (let x = 0; x < 128; x += 24) {
    ctx.fillRect(x, 0, 10, 128);
  }
  // Subtle damp/aged speckles
  ctx.fillStyle = 'rgba(10,10,14,0.16)';
  for (let i = 0; i < 60; i++) {
    ctx.fillRect((i * 37) % 128, (i * 53) % 128, 3, 2);
  }
  // Wainscot shadow line at bottom
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 112, 128, 16);
  return finalizeTexture(c, repeatX, repeatY);
}

export function createSidingTexture(base = '#2e333c', line = '#1f232a', repeatX = 4, repeatY = 2) {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) {
    ctx.fillStyle = line;
    ctx.fillRect(0, y, 128, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.fillRect(0, y + 3, 128, 2);
  }
  return finalizeTexture(c, repeatX, repeatY);
}

export function createGrassStudTexture() {
  return createStudTexture('#1a2b1e', '#263d2b', '#101b13', 18, 18);
}

export function createCrackedGlassTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(140, 180, 210, 0.22)';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(230, 245, 255, 0.9)';
  ctx.lineWidth = 3;
  const cx = 128;
  const cy = 112;
  const rays = [
    [cx, cy, 20, 10],
    [cx, cy, 185, 8],
    [cx, cy, 246, 130],
    [cx, cy, 200, 244],
    [cx, cy, 40, 232],
    [cx, cy, 8, 122],
    [cx, cy, 118, 250],
  ];
  for (const [x0, y0, x1, y1] of rays) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo((x0 + x1) * 0.5 + 10, (y0 + y1) * 0.5 - 8);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 68, 0.3, Math.PI * 1.4);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createClownFaceTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  // Chalk white base
  ctx.fillStyle = '#f2eef0';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle dark eye sockets
  ctx.fillStyle = '#241c24';
  ctx.beginPath();
  ctx.ellipse(78, 96, 30, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(178, 96, 30, 34, 0, 0, Math.PI * 2);
  ctx.fill();

  // Glowing amber eyes + tiny pupils
  ctx.fillStyle = '#ffbe30';
  ctx.beginPath();
  ctx.arc(78, 96, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(178, 96, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0c080a';
  ctx.beginPath();
  ctx.arc(78, 98, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(178, 98, 5, 0, Math.PI * 2);
  ctx.fill();

  // Red vertical clown nose stripes
  ctx.strokeStyle = '#c81e2c';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(78, 130);
  ctx.lineTo(106, 168);
  ctx.moveTo(178, 130);
  ctx.lineTo(150, 168);
  ctx.stroke();

  // Big round red nose
  ctx.fillStyle = '#d91628';
  ctx.beginPath();
  ctx.arc(128, 138, 20, 0, Math.PI * 2);
  ctx.fill();

  // Huge jagged grinning mouth
  ctx.fillStyle = '#2a0408';
  ctx.beginPath();
  ctx.moveTo(32, 166);
  ctx.quadraticCurveTo(128, 248, 224, 166);
  ctx.quadraticCurveTo(128, 198, 32, 166);
  ctx.fill();

  ctx.strokeStyle = '#d91628';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(30, 166);
  ctx.quadraticCurveTo(128, 250, 226, 166);
  ctx.stroke();

  // Sharp blocky white teeth
  ctx.fillStyle = '#f5f2e8';
  for (let tx = 66; tx <= 182; tx += 18) {
    ctx.fillRect(tx, 178 + (tx === 120 ? 4 : 0), 11, 16);
  }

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
  ctx.beginPath();
  ctx.arc(44, 52, 7, 0, Math.PI * 2);
  ctx.arc(84, 52, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1d1e22';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(64, 78, 18, 0.2, Math.PI - 0.2);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTextureBundle() {
  return {
    grass: createGrassStudTexture(),
    floorWood: createWoodPlankTexture('#5c3e28', '#3c2617', 4, 4),
    floorTile: createStudTexture('#52565c', '#696e75', '#34373c', 5, 5),
    wallInterior: createWallpaperTexture('#3e3f47', '#32333b', 4, 2),
    wallExterior: createSidingTexture('#2c313b', '#1b1e25', 5, 2),
    ceiling: createStudTexture('#2e2b29', '#3d3936', '#1c1a19', 6, 6),
    woodDoor: createWoodPlankTexture('#4d2e1b', '#2e1a0e', 1, 1),
    woodBoard: createWoodPlankTexture('#8c6239', '#5a3d22', 2, 1),
    bark: createWoodPlankTexture('#2a1f18', '#17100c', 1, 2),
    crackedGlass: createCrackedGlassTexture(),
    clownFace: createClownFaceTexture(),
    playerFace: createPlayerFaceTexture(),
  };
}
