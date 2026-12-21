// Three.js scene setup & sync for "DON'T LET THEM IN".
// Realistic lighting (HemisphereLight, ACESFilmic, soft shadows, rain & dust motes),
// live moveable furniture sync, and GPU vertex-shader animation for the Shadow Intruder STL.

import * as THREE from 'three';
import {
  PHASE_TITLE,
  PHASE_WIN,
  PHASE_NIGHT_CLEAR,
  PHASE_LOSE,
  PHASE_CHORES,
  PHASE_DELIVERY,
  PHASE_DISHES,
  PHASE_FIRST_SIGNS,
  MAX_FOOTPRINTS,
  CAM_OVER_SHOULDER,
  ENTRY_WINDOW,
  ENTRY_BREAKER,
  MSTATE_STALKING,
  MSTATE_APPROACHING,
  MSTATE_LURING,
  MSTATE_ATTACKING,
  MSTATE_DISGUISED,
  MSTATE_CHASING,
  MSTATE_TRAPPED,
  SCARE_BREACH_KILL,
  SCARE_OPENED_DOOR,
  SCARE_HALLWAY_SILHOUETTE,
} from './constants.js';
import { LAMP_DEF, PHONE_OUTLETS } from './houseLayout.js';
import { createTextureBundle } from './textures.js';
import {
  buildHouseAndYard,
  buildEntryPointMeshes,
  buildInteriorDoorMeshes,
  buildMoveableFurnitureMeshes,
  buildPickupMeshes,
  buildChoreMarkers,
  buildCeilingHatchMesh,
  buildPlayerRig,
  buildEyelessRig,
  buildShadowRig,
  buildClownRig,
  buildWendigoRig,
  buildNeighborRig,
  buildSerpentRig,
  buildPhoneOutletMeshes,
} from './models.js';
import { isEntrySecured } from './state.js';

function createRainStreaks(scene, count = 460) {
  const positions = new Float32Array(count * 2 * 3);
  for (let i = 0; i < count; i++) {
    let x = (Math.random() - 0.5) * 38;
    let z = (Math.random() - 0.5) * 36;
    if (x > -7.8 && x < 7.8 && z > -6.3 && z < 6.3) x += x < 0 ? -9 : 9;
    const y = Math.random() * 14;
    const len = 0.85 + Math.random() * 0.45;
    const idx = i * 6;
    positions[idx] = x; positions[idx + 1] = y; positions[idx + 2] = z;
    positions[idx + 3] = x - 0.14; positions[idx + 4] = y - len; positions[idx + 5] = z;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.LineBasicMaterial({ color: 0xa4c2e6, transparent: true, opacity: 0.42 });
  const lines = new THREE.LineSegments(geo, mat);
  scene.add(lines);
  return { lines, count, positions };
}

function createInteriorDust(scene, count = 140) {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 14;
    positions[i * 3 + 1] = 0.5 + Math.random() * 2.7;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 11;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({ color: 0xffe8c2, size: 0.035, transparent: true, opacity: 0.35 });
  const points = new THREE.Points(geo, mat);
  scene.add(points);
  return { points, count, positions };
}

function updateRain(rain, dt, intensity) {
  const pos = rain.positions;
  const speed = 15 + intensity * 12;
  for (let i = 0; i < rain.count; i++) {
    const idx = i * 6;
    pos[idx + 1] -= speed * dt;
    pos[idx + 4] -= speed * dt;
    if (pos[idx + 1] < -0.2) {
      const y = 12 + Math.random() * 4;
      const len = 0.85 + Math.random() * 0.45;
      pos[idx + 1] = y;
      pos[idx + 4] = y - len;
    }
  }
  rain.lines.geometry.attributes.position.needsUpdate = true;
  rain.lines.material.opacity = 0.22 + intensity * 0.38;
}

export function createRendererContext(canvas, state) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x060912);
  scene.fog = new THREE.FogExp2(0x060912, 0.05);

  const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 90);
  const textures = createTextureBundle();

  buildHouseAndYard(scene, textures);
  const entryHandles = buildEntryPointMeshes(scene, state.entryPoints, textures);
  const interiorDoorHandles = buildInteriorDoorMeshes(scene, state.interiorDoors, textures);
  const furnitureHandles = buildMoveableFurnitureMeshes(scene, state.furniture, textures);
  const pickupHandles = buildPickupMeshes(scene, state.pickups);
  const choreHandles = buildChoreMarkers(scene, state.chores);
  const ceilingHatchHandle = buildCeilingHatchMesh(scene, state.ceilingHatch);
  const rain = createRainStreaks(scene, 460);
  const dust = createInteriorDust(scene, 140);

  // Soft hemisphere fill for realistic night bounce lighting
  const hemiLight = new THREE.HemisphereLight(0x4f6d9e, 0x261d17, 0.48);
  scene.add(hemiLight);

  const moonLight = new THREE.DirectionalLight(0x90b4ff, 1.2);
  moonLight.position.set(-14, 22, 16);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(1024, 1024);
  moonLight.shadow.camera.near = 2;
  moonLight.shadow.camera.far = 55;
  moonLight.shadow.camera.left = -20;
  moonLight.shadow.camera.right = 20;
  moonLight.shadow.camera.top = 20;
  moonLight.shadow.camera.bottom = -20;
  scene.add(moonLight);

  const gunFlashLight = new THREE.PointLight(0xffd27a, 0, 18);
  scene.add(gunFlashLight);

  const emergencyLight = new THREE.PointLight(0xff2218, 0, 12);
  emergencyLight.position.set(6.5, 2.4, -4.0);
  scene.add(emergencyLight);

  const exteriorFloodLight = new THREE.PointLight(0xdbeafe, 0, 22, 1.4);
  exteriorFloodLight.position.set(0.0, 3.6, 8.6);
  scene.add(exteriorFloodLight);

  const footprintMat = new THREE.MeshBasicMaterial({
    color: 0x1a120b,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });
  const footprintGeo = new THREE.CircleGeometry(0.11, 8);
  footprintGeo.rotateX(-Math.PI * 0.5);
  const footprintMeshes = [];
  for (let i = 0; i < MAX_FOOTPRINTS; i++) {
    const fm = new THREE.Mesh(footprintGeo, footprintMat.clone());
    fm.scale.set(0.72, 1, 1.38);
    fm.visible = false;
    scene.add(fm);
    footprintMeshes.push(fm);
  }

  const lamps = [];
  for (let i = 0; i < LAMP_DEF.length; i++) {
    const d = LAMP_DEF[i];
    const light = new THREE.PointLight(d.color, d.intensity, d.distance, 1.6);
    light.position.set(d.x, d.y, d.z);
    scene.add(light);

    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.34, 0.16, 12, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x2a2622, side: THREE.DoubleSide, roughness: 0.7 })
    );
    shade.position.set(d.x, d.y + 0.16, d.z);
    scene.add(shade);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 10, 8),
      new THREE.MeshBasicMaterial({ color: d.color })
    );
    bulb.position.set(d.x, d.y + 0.12, d.z);
    scene.add(bulb);
    lamps.push({ id: d.id, light, bulb, baseIntensity: d.intensity, baseColor: d.color });
  }

  const flashlight = new THREE.SpotLight(0xfff1d4, 28, 22, Math.PI / 5.6, 0.6, 1.25);
  flashlight.castShadow = true;
  flashlight.shadow.mapSize.set(512, 512);
  scene.add(flashlight);
  scene.add(flashlight.target);

  const playerRig = buildPlayerRig(textures, state.players[0].shirtColor);
  scene.add(playerRig.root);

  const monsterRigs = [
    buildEyelessRig(),
    buildShadowRig(), // Uploaded assets/shadow_intruder.stl with GPU vertex animation
    buildClownRig(textures),
    buildWendigoRig(),
    buildNeighborRig(),
    buildSerpentRig(),
  ];
  for (let i = 0; i < monsterRigs.length; i++) scene.add(monsterRigs[i].root);

  const silhouetteMat = new THREE.MeshBasicMaterial({ color: 0x050508 });
  const silhouette = new THREE.Group();
  const sBody = new THREE.Mesh(new THREE.BoxGeometry(0.72, 2.55, 0.36), silhouetteMat); sBody.position.y = 1.28;
  const sHead = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.54, 0.42), silhouetteMat); sHead.position.y = 2.82;
  const sEyeL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.06), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  sEyeL.position.set(-0.12, 2.86, 0.22);
  const sEyeR = sEyeL.clone(); sEyeR.position.x = 0.12;
  silhouette.add(sBody, sHead, sEyeL, sEyeR);
  silhouette.visible = false;
  scene.add(silhouette);

  function handleResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  }
  window.addEventListener('resize', handleResize);

  // Harmless Glowing-Eyes Entity ("The Watcher") — pale yellow unblinking orb eyes
  const watcherGroup = new THREE.Group();
  const watcherEyeGeo = new THREE.SphereGeometry(0.055, 10, 10);
  const watcherEyeMat = new THREE.MeshBasicMaterial({
    color: 0xfff3a8,
    transparent: true,
    opacity: 0.92,
  });
  const watcherEyeL = new THREE.Mesh(watcherEyeGeo, watcherEyeMat);
  watcherEyeL.position.set(-0.09, 0, 0);
  const watcherEyeR = new THREE.Mesh(watcherEyeGeo, watcherEyeMat);
  watcherEyeR.position.set(0.09, 0, 0);
  watcherGroup.add(watcherEyeL, watcherEyeR);
  watcherGroup.visible = false;
  scene.add(watcherGroup);

  return {
    renderer,
    scene,
    camera,
    hemiLight,
    moonLight,
    emergencyLight,
    exteriorFloodLight,
    footprintMeshes,
    watcherGroup,
    gunFlashLight,
    lamps,
    flashlight,
    entryHandles,
    interiorDoorHandles,
    furnitureHandles,
    pickupHandles,
    choreHandles,
    ceilingHatchHandle,
    rain,
    dust,
    playerRig,
    monsterRigs,
    silhouette,
    dispose() {
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
    },
  };
}

function animateLimbs(rig, phase, active) {
  const amp = active ? 0.55 : 0.05;
  const s = Math.sin(phase) * amp;
  rig.leftLegPivot.rotation.x = s;
  rig.rightLegPivot.rotation.x = -s;
  rig.leftArmPivot.rotation.x = -s * 0.65;
  rig.rightArmPivot.rotation.x = s * 0.65;
}

function updateShadowIntruderAnimation(rig, m, state, isScare) {
  const u = rig.shadowUniforms;
  if (!u) return;

  const t = state.simTime;
  const lightning = state.lightningFlash;
  const isStalking = m.aiState === MSTATE_STALKING || m.aiState === MSTATE_APPROACHING;
  const isPeeking = m.aiState === MSTATE_LURING || m.aiState === MSTATE_ATTACKING;
  const twitchPulse = Math.sin(t * 2.7) * Math.sin(t * 7.3) > 0.72 ? 1.0 : 0.0;

  let breath = 0.025, sway = 0.06, hunch = 0.06, armWave = 0.07;
  let twitch = twitchPulse * 0.55, scareVal = 0.0;
  let yBob = Math.sin(t * 1.9) * 0.03, scalePop = 1.0;

  if (isScare) {
    breath = 0.06; sway = 0.04; hunch = 0.28; armWave = 0.16;
    twitch = 1.0; scareVal = 1.0; yBob = Math.sin(t * 28.0) * 0.05;
    scalePop = 1.07 + Math.sin(t * 24.0) * 0.035;
  } else if (lightning > 0.3) {
    hunch = 0.0; sway = 0.015; armWave = 0.03; twitch = 0.35; yBob = 0.0;
  } else if (isPeeking) {
    hunch = 0.22; sway = 0.085; armWave = 0.11; twitch = 0.4 + twitchPulse * 0.6;
  } else if (isStalking) {
    hunch = 0.15; sway = 0.07; armWave = 0.095; yBob = Math.abs(Math.sin(m.walkPhase)) * 0.1;
  }

  u.uTime.value = t;
  u.uBreath.value = breath;
  u.uSway.value = sway;
  u.uHunch.value = hunch;
  u.uArmWave.value = armWave;
  u.uTwitch.value = twitch;
  u.uLightning.value = lightning;
  u.uScare.value = scareVal;

  rig.root.position.y += yBob;
  rig.root.scale.setScalar(scalePop);
  if (rig.eyeGroup) {
    rig.eyeGroup.position.set(
      Math.sin(t * 1.15) * sway * 0.55,
      Math.sin(t * 2.1) * breath * 0.85,
      hunch * 0.68
    );
  }
}

export function renderScene(ctx, state, dt) {
  const {
    renderer,
    scene,
    camera,
    hemiLight,
    moonLight,
    emergencyLight,
    exteriorFloodLight,
    footprintMeshes,
    watcherGroup,
    gunFlashLight,
    lamps,
    flashlight,
    entryHandles,
    interiorDoorHandles,
    furnitureHandles,
    pickupHandles,
    choreHandles,
    ceilingHatchHandle,
    rain,
    dust,
    playerRig,
    monsterRigs,
    silhouette,
  } = ctx;

  const player = state.players[state.localPlayerId];
  const isDawn = state.phase === PHASE_WIN || state.phase === PHASE_NIGHT_CLEAR;

  rain.lines.visible = !isDawn;
  if (!isDawn) updateRain(rain, dt, (state.prepActive || state.phase === PHASE_DELIVERY || state.phase === PHASE_DISHES || state.phase === PHASE_FIRST_SIGNS) ? 0.2 : state.lullActive ? 0.16 : state.stormIntensity || 0.5);

  // Subtle floating dust motes indoors
  dust.points.rotation.y = state.simTime * 0.015;
  dust.points.position.y = Math.sin(state.simTime * 0.4) * 0.08;

  const dawnFactor = Math.max(0, (state.nightProgress - 0.8) / 0.2);
  const nightColor = new THREE.Color(state.prepActive ? 0x0b101d : 0x060912);
  const dawnColor = new THREE.Color(isDawn ? 0xffa86a : 0x2a3352);
  const skyColor = nightColor.clone().lerp(dawnColor, isDawn ? 1.0 : dawnFactor);

  if (state.lightningFlash > 0.05) {
    skyColor.lerp(new THREE.Color(0xc4dcff), state.lightningFlash * 0.72);
  }
  scene.background = skyColor;
  scene.fog.color.copy(skyColor);
  scene.fog.density = isDawn ? 0.018 : (state.prepActive ? 0.038 : 0.05) - dawnFactor * 0.02;

  moonLight.intensity = 1.2 + state.lightningFlash * 5.2 + dawnFactor * 1.4;
  hemiLight.intensity = state.powerOn ? 0.48 + dawnFactor * 0.42 : 0.24 + dawnFactor * 0.35;
  emergencyLight.intensity = state.powerOn ? 0 : 4.2 + Math.sin(state.simTime * 7.5) * 2.2;
  if (state.inventory && state.inventory.gunFlashTimer > 0) {
    gunFlashLight.position.set(player.x, 1.55, player.z);
    gunFlashLight.intensity = 24 * (state.inventory.gunFlashTimer / 0.14);
  } else {
    gunFlashLight.intensity = 0;
  }

  const circ = state.circuits || { living: true, kitchen: true, hallway: true, exterior: false };
  const isStormActive = !state.prepActive && state.phase === 1;
  exteriorFloodLight.intensity = state.powerOn && circ.exterior ? 22 : 0;

  for (let i = 0; i < lamps.length; i++) {
    const l = lamps[i];
    let circuitOn = true;
    if (isStormActive) {
      if (l.id === 'lamp_living') circuitOn = Boolean(circ.living);
      else if (l.id === 'lamp_kitchen') circuitOn = Boolean(circ.kitchen);
      else if (l.id === 'lamp_hall_s' || l.id === 'lamp_hall_n') circuitOn = Boolean(circ.hallway);
    }
    const localFlicker = circuitOn
      ? state.lampFlicker * (state.lullActive ? 1.0 : (0.94 + 0.06 * Math.sin(state.simTime * (8.5 + i * 1.7))))
      : 0.03;
    l.light.intensity = l.baseIntensity * localFlicker;
    l.bulb.material.color.setHex(l.baseColor).multiplyScalar(Math.max(0.12, localFlicker));
  }

  // Sync harmless glowing-eyes Watcher ("The Watcher")
  if (watcherGroup) {
    const w = state.watcher;
    const showWatcher = Boolean(w && w.visible && !w.blinking);
    watcherGroup.visible = showWatcher;
    if (showWatcher) {
      watcherGroup.position.set(w.x, w.y + Math.sin(state.simTime * 1.4) * 0.03, w.z);
      watcherGroup.lookAt(camera.position.x, w.y, camera.position.z);
    }
  }

  // Sync wet muddy footprint decals leading to disguised furniture
  const fps = state.footprints || [];
  for (let i = 0; i < footprintMeshes.length; i++) {
    const fm = footprintMeshes[i];
    if (i < fps.length) {
      const fp = fps[i];
      fm.visible = true;
      fm.position.set(fp.x, 0.015, fp.z);
      fm.rotation.y = fp.rot || 0;
      const fade = Math.max(0, 1 - fp.age / Math.max(1, fp.maxAge));
      fm.material.opacity = 0.56 * fade;
    } else {
      fm.visible = false;
    }
  }

  // Sync entry points
  for (let i = 0; i < state.entryPoints.length; i++) {
    const e = state.entryPoints[i];
    const h = entryHandles[i];
    if (e.rattleTimer > 0) {
      const jitter = Math.sin(state.simTime * 58) * 0.06;
      h.group.position.x = h.baseX + jitter * (e.nz !== 0 ? 1 : 0);
      h.group.position.z = h.baseZ + jitter * (e.nx !== 0 ? 1 : 0);
    } else {
      h.group.position.x = h.baseX;
      h.group.position.z = h.baseZ;
    }
    for (let b = 0; b < h.boards.length; b++) h.boards[b].visible = b < e.boards;
    if (h.lockMesh) h.lockMesh.material.color.setHex(e.locked ? 0x34c759 : 0x7a7f88);
    if (e.kind === ENTRY_WINDOW && h.shutterL && h.shutterR) {
      const targetX = e.shuttersClosed ? 0.44 : 1.32;
      h.shutterL.position.x += (-targetX - h.shutterL.position.x) * Math.min(1, dt * 8);
      h.shutterR.position.x += (targetX - h.shutterR.position.x) * Math.min(1, dt * 8);
    }
    if (h.crackMesh) h.crackMesh.visible = e.cracked;
    if (h.breakerLever) h.breakerLever.rotation.x = e.powerOn ? -0.45 : 0.45;
    if (h.statusLed) {
      if (e.kind === ENTRY_BREAKER) {
        h.statusLed.material.color.setHex(e.powerOn ? 0x34c759 : 0xff3b30);
      } else {
        const secured = isEntrySecured(e);
        const luring = e.mimicPleaActive || e.monsterPressure > 0.25;
        h.statusLed.material.color.setHex(luring ? 0xff9f0a : e.furnitureBarricaded ? 0x38bdf8 : secured ? 0x34c759 : 0xff3b30);
      }
    }
  }

  // Sync live moveable furniture blocks (position, grab highlight, barricade shake)
  for (let i = 0; i < state.furniture.length; i++) {
    const f = state.furniture[i];
    const h = furnitureHandles[i];
    const jx = f.shakeTimer > 0 ? Math.sin(state.simTime * 55 + i) * 0.05 : 0;
    const jz = f.shakeTimer > 0 ? Math.cos(state.simTime * 48 + i) * 0.05 : 0;
    h.group.position.set(f.x + jx, f.y || 0, f.z + jz);
    h.group.rotation.y = (f.rotSteps || 0) * (Math.PI * 0.5);

    if (f.grabbedBy >= 0) {
      h.bodyMat.emissive.setHex(0x5c4212);
      h.bodyMat.emissiveIntensity = 0.6;
    } else if (f.barricadingEntryId >= 0) {
      h.bodyMat.emissive.setHex(0x0c3c5c);
      h.bodyMat.emissiveIntensity = 0.45;
    } else if (player.lookingAtFurnitureId === f.id) {
      h.bodyMat.emissive.setHex(0x2a241b);
      h.bodyMat.emissiveIntensity = 0.45;
    } else {
      h.bodyMat.emissive.setHex(0x000000);
      h.bodyMat.emissiveIntensity = 0.0;
    }

    // Subtle mimic disguise tell: faint breathing twitch & offset shiver (brightens on lightning!)
    let disguisedMonster = null;
    for (let mi = 0; mi < state.monsters.length; mi++) {
      const m = state.monsters[mi];
      if (m.active && m.aiState === MSTATE_DISGUISED && m.disguisedFurnitureId === f.id) {
        disguisedMonster = m;
        break;
      }
    }
    if (disguisedMonster) {
      const breath = 1.0 + Math.sin(state.simTime * 3.8 + f.id) * 0.018;
      const twitch = Math.sin(state.simTime * 17.5) > 0.94 ? 0.032 : 0;
      h.group.position.x += twitch;
      h.group.scale.set(breath, 1.0 + Math.sin(state.simTime * 3.8 + f.id) * 0.028, breath);
      if (state.lightningFlash > 0.25) {
        h.bodyMat.emissive.setHex(0x3a0e0e);
        h.bodyMat.emissiveIntensity = state.lightningFlash * 0.65;
      }
    } else {
      h.group.scale.set(1, 1, 1);
    }
  }

  // Sync hinged interior room doors (open swing, deadlock bolt, LED, trapped thump)
  if (state.interiorDoors && interiorDoorHandles) {
    for (let i = 0; i < state.interiorDoors.length; i++) {
      const d = state.interiorDoors[i];
      const h = interiorDoorHandles[i];
      if (!h) continue;
      h.pivot.rotation.y = (d.openAngle || 0) * (Math.PI * 0.48) * h.hingeDir;
      h.bolt.visible = d.deadlocked;
      h.bolt.material.color.setHex(d.thumpTimer > 0 ? 0xff4d4d : 0x2dd4bf);
      if (d.deadlocked) h.statusLed.material.color.setHex(0x2dd4bf);
      else if (!d.open) h.statusLed.material.color.setHex(0xfbbf24);
      else h.statusLed.material.color.setHex(0x475569);
      h.group.position.set(
        d.x + (d.thumpTimer > 0 ? Math.sin(state.simTime * 55) * 0.04 : 0),
        0,
        d.z
      );
    }
  }



  // Sync overhead Ceiling Attic Hatch bolts (L/C/R)
  if (state.ceilingHatch && ctx.ceilingHatchHandle) {
    const ch = state.ceilingHatch;
    const hh = ctx.ceilingHatchHandle;
    for (let i = 0; i < 3; i++) {
      const col = ch.locked ? 0x34c759 : ch.boltStates[i] ? 0x38bdf8 : ch.clatterTimer > 0 ? 0xff3b30 : 0xc084fc;
      hh.bolts[i].material.color.setHex(col);
    }
  }

  // Sync 3D scavenge pickups
  for (let i = 0; i < state.pickups.length; i++) {
    const p = state.pickups[i];
    const h = pickupHandles[i];
    h.group.visible = !p.collected;
    if (!p.collected) {
      h.group.position.y = h.baseY + Math.sin(state.simTime * 2.8 + i) * 0.08;
      h.group.rotation.y = state.simTime * 1.15 + i * 0.8;
    }
  }

  // Sync chore objective markers during PHASE_CHORES
  for (let i = 0; i < state.chores.length; i++) {
    const c = state.chores[i];
    const h = choreHandles[i];
    const show = ((state.phase === PHASE_DELIVERY && c.key === 'delivery') || (state.phase === PHASE_DISHES && c.key === 'dishes') || state.phase === PHASE_CHORES) && !c.completed;
    h.group.visible = show || (h.key === 'delivery' && !state.deliveryAccepted);
    if (h.diamond) {
      h.diamond.visible = show;
      h.diamond.position.y = 1.2 + Math.sin(state.simTime * 3.5 + i) * 0.14;
      h.diamond.rotation.y = state.simTime * 1.8;
    }
    if (h.ring) h.ring.visible = show;
    if (h.box) h.box.visible = !state.deliveryAccepted;
  }

  // Sync all 5 mimic rigs
  const isHallwayScare =
    state.scareState.activeType === SCARE_HALLWAY_SILHOUETTE &&
    state.scareState.silhouetteFlash > 0.05;

  for (let i = 0; i < state.monsters.length; i++) {
    const m = state.monsters[i];
    const rig = monsterRigs[i];
    if (!rig) continue;

    const isBreachTarget =
      state.phase === PHASE_LOSE &&
      (state.scareState.activeType === SCARE_BREACH_KILL || state.scareState.activeType === SCARE_OPENED_DOOR) &&
      state.breachMonsterKind === m.kind;

    const showForHallway = rig.isShadowSTL && isHallwayScare;
    const isOpening = state.phase === PHASE_DELIVERY || state.phase === PHASE_DISHES || state.phase === PHASE_FIRST_SIGNS || state.phase === PHASE_CHORES;
    const isHiddenDisguise = m.aiState === MSTATE_DISGUISED;
    rig.root.visible = isBreachTarget || showForHallway || (!isOpening && !state.prepActive && m.active && !m.flickerHidden && !isHiddenDisguise);
    if (!rig.root.visible) continue;

    if (showForHallway) {
      rig.root.position.set(0, 0, state.scareState.silhouetteZ);
      rig.root.rotation.y = state.scareState.silhouetteZ < 0 ? 0 : Math.PI;
    } else if (m.scareOverrideTimer > 0) {
      rig.root.position.set(m.scareX, m.scareY, m.scareZ);
      rig.root.rotation.y = m.scareYaw;
    } else {
      rig.root.position.set(m.x, m.y, m.z);
      rig.root.rotation.y = m.yaw;
    }

    if (rig.isShadowSTL) {
      updateShadowIntruderAnimation(rig, m, state, isBreachTarget || showForHallway);
      if (!rig.stlLoaded) animateLimbs(rig, m.walkPhase, true);
    } else if (rig.isSerpent) {
      rig.root.scale.setScalar(1.0);
      const t = state.simTime;
      if (m.gazeLocked) {
        // Frozen dead still with eerie micro-tremor when stared at
        rig.root.position.y += Math.sin(t * 42) * 0.008;
        rig.head.rotation.z = Math.sin(t * 26) * 0.025;
      } else {
        // Smooth floating slither undulation when moving
        rig.root.position.y += Math.sin(t * 2.8) * 0.1;
        rig.head.rotation.z = Math.sin(t * 3.1) * 0.06;
        for (let si = 0; si < rig.segments.length; si++) {
          const seg = rig.segments[si];
          const phase = t * 5.2 - si * 0.65;
          seg.position.x = Math.sin(phase) * (0.14 + si * 0.02);
          seg.position.y = -(si + 1) * 0.022 + Math.cos(phase * 0.7) * 0.06;
        }
        for (let ti = 0; ti < rig.tendrils.length; ti++) {
          rig.tendrils[ti].rotation.z = Math.sin(t * 4.5 + ti * 1.4) * 0.18;
        }
      }
    } else {
      rig.root.scale.setScalar(1.0);
      animateLimbs(rig, m.walkPhase, true);
      if (rig.balloon) rig.balloon.position.y = 0.55 + Math.sin(state.simTime * 2.8) * 0.08;
    }
  }

  const shadowRig = monsterRigs[1];
  if (isHallwayScare && (!shadowRig || !shadowRig.stlLoaded)) {
    silhouette.visible = true;
    silhouette.position.set(0, 0, state.scareState.silhouetteZ);
    silhouette.rotation.y = state.scareState.silhouetteZ < 0 ? 0 : Math.PI;
  } else {
    silhouette.visible = false;
  }

  if (state.phase === PHASE_TITLE) {
    const t = state.simTime * 0.2;
    camera.position.set(Math.sin(t) * 11.2, 4.1, 15.8 + Math.cos(t) * 1.4);
    camera.lookAt(0, 1.8, 3.8);
    flashlight.intensity = 0;
    playerRig.root.visible = false;
  } else if (
    state.phase === PHASE_LOSE &&
    (state.scareState.activeType === SCARE_BREACH_KILL || state.scareState.activeType === SCARE_OPENED_DOOR)
  ) {
    const shake = state.cameraShake * 0.16;
    const rig = monsterRigs[state.breachMonsterKind] || monsterRigs[0];
    rig.root.visible = true;
    rig.root.position.set(0, 0, 0);
    rig.root.rotation.y = 0;
    if (rig.isShadowSTL) updateShadowIntruderAnimation(rig, state.monsters[1], state, true);
    const faceY = rig.faceY || 2.4;
    camera.position.set(
      (Math.random() - 0.5) * shake,
      faceY + (Math.random() - 0.5) * shake,
      1.18 + Math.sin(state.simTime * 22) * 0.12
    );
    camera.lookAt(0, faceY, 0);
    flashlight.position.copy(camera.position);
    flashlight.target.position.set(0, faceY, 0);
    flashlight.intensity = 34;
    playerRig.root.visible = false;
  } else {
    const shakeAmp = state.cameraShake * 0.12;
    const sx = (Math.random() - 0.5) * shakeAmp;
    const sy = (Math.random() - 0.5) * shakeAmp;
    const bob = player.isMoving ? Math.sin(player.walkPhase) * (player.isSprinting ? 0.08 : 0.045) : 0;

    playerRig.root.position.set(player.x, player.y || 0, player.z);
    playerRig.root.rotation.y = player.yaw + Math.PI;
    animateLimbs(playerRig, player.walkPhase, player.isMoving);

    const euler = new THREE.Euler(player.pitch, player.yaw, 0, 'YXZ');
    const lookDir = new THREE.Vector3(0, 0, -1).applyEuler(euler);

    if (state.cameraMode === CAM_OVER_SHOULDER) {
      playerRig.root.visible = true;
      const rightDir = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), player.yaw);
      camera.position
        .set(player.x, 2.35 + (player.y || 0) + bob + sy, player.z)
        .addScaledVector(lookDir, -2.55)
        .addScaledVector(rightDir, 0.72);
      camera.position.x += sx;
      camera.lookAt(player.x + lookDir.x * 5, 1.75 + player.pitch * 3.2, player.z + lookDir.z * 5);
    } else {
      playerRig.root.visible = false;
      camera.position.set(player.x + sx, 1.62 + (player.y || 0) + bob + sy, player.z);
      camera.lookAt(
        camera.position.x + lookDir.x * 6,
        camera.position.y + lookDir.y * 6,
        camera.position.z + lookDir.z * 6
      );
    }

    flashlight.position.copy(camera.position);
    flashlight.target.position.copy(camera.position).addScaledVector(lookDir, 6);
    flashlight.intensity = player.flashlightOn ? 28 * (0.45 + 0.55 * (player.battery / 100)) : 0;
  }

  renderer.render(scene, camera);
}
