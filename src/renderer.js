// Three.js scene setup and state->visual synchronization.
// Strictly reads from state struct and drives camera, lights, monsters, player rig, and scare FX.

import * as THREE from 'three';
import {
  PHASE_TITLE,
  PHASE_WIN,
  PHASE_LOSE,
  CAM_OVER_SHOULDER,
  MONSTER_CLOWN,
  ENTRY_WINDOW,
  ENTRY_BREAKER,
  SCARE_BREACH_KILL,
} from './constants.js';
import { LAMP_DEF } from './houseLayout.js';
import { createTextureBundle } from './textures.js';
import {
  buildHouseAndYard,
  buildEntryPointMeshes,
  buildPlayerRig,
  buildClownRig,
  buildWendigoRig,
} from './models.js';
import { isEntrySecured } from './state.js';

export function createRendererContext(canvas, state) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070a14);
  scene.fog = new THREE.FogExp2(0x070a14, 0.048);

  const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 90);
  const textures = createTextureBundle();

  // Build world geometry
  buildHouseAndYard(scene, textures);
  const entryHandles = buildEntryPointMeshes(scene, state.entryPoints, textures);

  // Ambient + cold moonlight directional light
  const ambientLight = new THREE.AmbientLight(0x283654, 0.55);
  scene.add(ambientLight);

  const moonLight = new THREE.DirectionalLight(0x88aaff, 1.15);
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

  // Emergency red utility glow when breaker trips
  const emergencyLight = new THREE.PointLight(0xff2218, 0, 12);
  emergencyLight.position.set(6.5, 2.4, -4.0);
  scene.add(emergencyLight);

  // Flickering interior warm lamps
  const lamps = [];
  for (let i = 0; i < LAMP_DEF.length; i++) {
    const d = LAMP_DEF[i];
    const light = new THREE.PointLight(d.color, d.intensity, d.distance, 1.6);
    light.position.set(d.x, d.y, d.z);
    scene.add(light);

    const bulb = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.14, 0.28),
      new THREE.MeshBasicMaterial({ color: d.color })
    );
    bulb.position.set(d.x, d.y + 0.12, d.z);
    scene.add(bulb);

    lamps.push({ light, bulb, baseIntensity: d.intensity, baseColor: d.color });
  }

  // Player flashlight cone
  const flashlight = new THREE.SpotLight(0xfff1d4, 26, 20, Math.PI / 5.8, 0.55, 1.25);
  flashlight.castShadow = true;
  flashlight.shadow.mapSize.set(512, 512);
  scene.add(flashlight);
  scene.add(flashlight.target);

  // Articulated Roblox player rig (visible in Over-Shoulder view)
  const playerRig = buildPlayerRig(textures, state.players[0].shirtColor);
  scene.add(playerRig.root);

  // Monsters
  const clownRig = buildClownRig(textures);
  const wendigoRig = buildWendigoRig();
  scene.add(clownRig.root);
  scene.add(wendigoRig.root);

  // Hallway silhouette flash figure (spooky tall dark Roblox cutout)
  const silhouetteMat = new THREE.MeshBasicMaterial({ color: 0x050508 });
  const silhouette = new THREE.Group();
  const sBody = new THREE.Mesh(new THREE.BoxGeometry(0.72, 2.55, 0.36), silhouetteMat);
  sBody.position.y = 1.28;
  const sHead = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.54, 0.42), silhouetteMat);
  sHead.position.y = 2.82;
  const sEyeL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.06), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  sEyeL.position.set(-0.12, 2.86, 0.22);
  const sEyeR = sEyeL.clone();
  sEyeR.position.x = 0.12;
  silhouette.add(sBody, sHead, sEyeL, sEyeR);
  silhouette.visible = false;
  scene.add(silhouette);

  function handleResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  }
  window.addEventListener('resize', handleResize);

  return {
    renderer,
    scene,
    camera,
    ambientLight,
    moonLight,
    emergencyLight,
    lamps,
    flashlight,
    entryHandles,
    playerRig,
    monsterRigs: [clownRig, wendigoRig],
    silhouette,
    dispose() {
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
    },
  };
}

function animateLimbs(rig, phase, active) {
  const amp = active ? 0.58 : 0.05;
  const s = Math.sin(phase) * amp;
  rig.leftLegPivot.rotation.x = s;
  rig.rightLegPivot.rotation.x = -s;
  rig.leftArmPivot.rotation.x = -s * 0.7;
  rig.rightArmPivot.rotation.x = s * 0.7;
}

export function renderScene(ctx, state, dt) {
  const {
    renderer,
    scene,
    camera,
    ambientLight,
    moonLight,
    emergencyLight,
    lamps,
    flashlight,
    entryHandles,
    playerRig,
    monsterRigs,
    silhouette,
  } = ctx;

  const player = state.players[state.localPlayerId];

  // === Atmosphere & Dawn Sunrise Shift ===
  const dawnFactor = Math.max(0, (state.nightProgress - 0.82) / 0.18);
  const nightColor = new THREE.Color(0x070a14);
  const dawnColor = new THREE.Color(state.phase === PHASE_WIN ? 0xffa86a : 0x2d3556);
  const skyColor = nightColor.clone().lerp(dawnColor, state.phase === PHASE_WIN ? 1.0 : dawnFactor);

  if (state.lightningFlash > 0.05) {
    skyColor.lerp(new THREE.Color(0xbcd8ff), state.lightningFlash * 0.65);
  }
  scene.background = skyColor;
  scene.fog.color.copy(skyColor);
  scene.fog.density = state.phase === PHASE_WIN ? 0.018 : 0.048 - dawnFactor * 0.022;

  moonLight.intensity = 1.15 + state.lightningFlash * 4.5 + dawnFactor * 1.4;
  ambientLight.intensity = state.powerOn ? 0.55 + dawnFactor * 0.45 : 0.24 + dawnFactor * 0.35;
  emergencyLight.intensity = state.powerOn ? 0 : 4.2 + Math.sin(state.simTime * 7.5) * 2.2;

  // Interior warm lamps flicker
  for (let i = 0; i < lamps.length; i++) {
    const l = lamps[i];
    const localFlicker = state.lampFlicker * (0.94 + 0.06 * Math.sin(state.simTime * (8.5 + i * 1.7)));
    l.light.intensity = l.baseIntensity * localFlicker;
    l.bulb.material.color.setHex(l.baseColor).multiplyScalar(Math.max(0.18, localFlicker));
  }

  // === Entry Point Visuals (locks, shutters, boards, cracks, breaker LED) ===
  for (let i = 0; i < state.entryPoints.length; i++) {
    const e = state.entryPoints[i];
    const h = entryHandles[i];

    // Shake / rattle when monster attacks or knocks
    if (e.rattleTimer > 0) {
      const jitter = Math.sin(state.simTime * 58) * 0.06;
      h.group.position.x = h.baseX + jitter * (e.nz !== 0 ? 1 : 0);
      h.group.position.z = h.baseZ + jitter * (e.nx !== 0 ? 1 : 0);
    } else {
      h.group.position.x = h.baseX;
      h.group.position.z = h.baseZ;
    }

    for (let b = 0; b < h.boards.length; b++) {
      h.boards[b].visible = b < e.boards;
    }

    if (h.lockMesh) {
      h.lockMesh.material.color.setHex(e.locked ? 0x34c759 : 0x7a7f88);
    }

    if (e.kind === ENTRY_WINDOW && h.shutterL && h.shutterR) {
      const targetX = e.shuttersClosed ? 0.44 : 1.32;
      h.shutterL.position.x += (-targetX - h.shutterL.position.x) * Math.min(1, dt * 8);
      h.shutterR.position.x += (targetX - h.shutterR.position.x) * Math.min(1, dt * 8);
    }

    if (h.crackMesh) {
      h.crackMesh.visible = e.cracked;
    }

    if (h.breakerLever) {
      h.breakerLever.rotation.x = e.powerOn ? -0.45 : 0.45;
    }

    if (h.statusLed) {
      if (e.kind === ENTRY_BREAKER) {
        h.statusLed.material.color.setHex(e.powerOn ? 0x34c759 : 0xff3b30);
      } else {
        const secured = isEntrySecured(e);
        const underAttack = e.monsterPressure > 0.25;
        h.statusLed.material.color.setHex(underAttack ? 0xff9f0a : secured ? 0x34c759 : 0xff3b30);
      }
    }
  }

  // === Monsters ===
  for (let i = 0; i < state.monsters.length; i++) {
    const m = state.monsters[i];
    const rig = monsterRigs[i];
    if (m.scareOverrideTimer > 0) {
      rig.root.position.set(m.scareX, m.scareY, m.scareZ);
      rig.root.rotation.y = m.scareYaw;
    } else {
      rig.root.position.set(m.x, m.y, m.z);
      rig.root.rotation.y = m.yaw;
    }
    animateLimbs(rig, m.walkPhase, true);
    if (rig.balloon) {
      rig.balloon.position.y = 0.55 + Math.sin(state.simTime * 2.8) * 0.08;
    }
  }

  // Hallway silhouette flash
  if (state.scareState.silhouetteFlash > 0.05) {
    silhouette.visible = true;
    silhouette.position.set(0, 0, state.scareState.silhouetteZ);
    silhouette.rotation.y = state.scareState.silhouetteZ < 0 ? 0 : Math.PI;
  } else {
    silhouette.visible = false;
  }

  // === Camera + Player Rig ===
  if (state.phase === PHASE_TITLE) {
    // Sweeping dramatic title screen view of the house front porch & moonlit yard
    const t = state.simTime * 0.22;
    camera.position.set(Math.sin(t) * 11.5, 4.4, 15.8 + Math.cos(t) * 1.4);
    camera.lookAt(0, 1.8, 3.5);
    flashlight.intensity = 0;
    playerRig.root.visible = false;
  } else if (state.phase === PHASE_LOSE && state.scareState.activeType === SCARE_BREACH_KILL) {
    // Close-up camera-shake jump scare on breach!
    const shake = state.cameraShake * 0.16;
    const monsterRig = monsterRigs[state.breachMonsterKind === MONSTER_CLOWN ? 0 : 1];
    monsterRig.root.position.set(0, 0, 0);
    monsterRig.root.rotation.y = 0;
    const faceY = state.breachMonsterKind === MONSTER_CLOWN ? 2.34 : 3.04;
    camera.position.set(
      (Math.random() - 0.5) * shake,
      faceY + (Math.random() - 0.5) * shake,
      1.15 + Math.sin(state.simTime * 22) * 0.12
    );
    camera.lookAt(0, faceY, 0);
    flashlight.position.copy(camera.position);
    flashlight.target.position.set(0, faceY, 0);
    flashlight.intensity = 32;
    playerRig.root.visible = false;
  } else {
    const shakeAmp = state.cameraShake * 0.12;
    const sx = (Math.random() - 0.5) * shakeAmp;
    const sy = (Math.random() - 0.5) * shakeAmp;
    const bob = player.isMoving ? Math.sin(player.walkPhase) * (player.isSprinting ? 0.08 : 0.045) : 0;

    playerRig.root.position.set(player.x, 0, player.z);
    playerRig.root.rotation.y = player.yaw + Math.PI;
    animateLimbs(playerRig, player.walkPhase, player.isMoving);

    const euler = new THREE.Euler(player.pitch, player.yaw, 0, 'YXZ');
    const lookDir = new THREE.Vector3(0, 0, -1).applyEuler(euler);

    if (state.cameraMode === CAM_OVER_SHOULDER) {
      playerRig.root.visible = true;
      const rightDir = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), player.yaw);
      camera.position
        .set(player.x, 2.35 + bob + sy, player.z)
        .addScaledVector(lookDir, -2.55)
        .addScaledVector(rightDir, 0.72);
      camera.position.x += sx;
      camera.lookAt(
        player.x + lookDir.x * 5,
        1.75 + player.pitch * 3.2,
        player.z + lookDir.z * 5
      );
    } else {
      playerRig.root.visible = false;
      camera.position.set(player.x + sx, 1.62 + bob + sy, player.z);
      camera.lookAt(
        camera.position.x + lookDir.x * 6,
        camera.position.y + lookDir.y * 6,
        camera.position.z + lookDir.z * 6
      );
    }

    // Flashlight follows camera look
    flashlight.position.copy(camera.position);
    flashlight.target.position.copy(camera.position).addScaledVector(lookDir, 6);
    flashlight.intensity = player.flashlightOn ? 26 * (0.45 + 0.55 * (player.battery / 100)) : 0;
  }

  renderer.render(scene, camera);
}
