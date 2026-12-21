// Procedural Roblox-style blocky 3D model builders.
// Clean primitive BoxGeometry / CylinderGeometry / SphereGeometry rigs — zero external 3D assets.

import * as THREE from 'three';
import { ENTRY_DOOR, ENTRY_WINDOW, ENTRY_HATCH, ENTRY_BREAKER } from './constants.js';
import {
  WALL_SEGMENTS,
  FURNITURE,
  ROOMS,
  TREE_POSITIONS,
  WALL_HEIGHT,
  HOUSE_MIN_X,
  HOUSE_MAX_X,
  HOUSE_MIN_Z,
  HOUSE_MAX_Z,
} from './houseLayout.js';

function makeBox(w, h, d, mat, castShadow = true, receiveShadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  return m;
}

export function buildPlayerRig(textures, shirtColor = 0x2d68c4) {
  const root = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf2c94c, roughness: 0.55 });
  const faceMat = new THREE.MeshStandardMaterial({ map: textures.playerFace, roughness: 0.5 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.6 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x252d3a, roughness: 0.7 });

  const torso = makeBox(0.84, 0.92, 0.44, shirtMat);
  torso.position.y = 1.24;
  root.add(torso);

  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.56, 0.56),
    [skinMat, skinMat, skinMat, skinMat, faceMat, skinMat]
  );
  head.position.y = 2.0;
  head.castShadow = true;
  root.add(head);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.62, 1.62, 0);
  const leftArm = makeBox(0.36, 0.9, 0.36, skinMat);
  leftArm.position.y = -0.36;
  leftArmPivot.add(leftArm);
  root.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.62, 1.62, 0);
  const rightArm = makeBox(0.36, 0.9, 0.36, skinMat);
  rightArm.position.y = -0.36;
  rightArmPivot.add(rightArm);
  root.add(rightArmPivot);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.22, 0.8, 0);
  const leftLeg = makeBox(0.38, 0.8, 0.4, pantsMat);
  leftLeg.position.y = -0.4;
  leftLegPivot.add(leftLeg);
  root.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.22, 0.8, 0);
  const rightLeg = makeBox(0.38, 0.8, 0.4, pantsMat);
  rightLeg.position.y = -0.4;
  rightLegPivot.add(rightLeg);
  root.add(rightLegPivot);

  return { root, head, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot };
}

export function buildClownRig(textures) {
  // Smiling creepy clown ("Pennywise-type") — blocky Roblox style
  const root = new THREE.Group();
  const suitMat = new THREE.MeshStandardMaterial({ color: 0xc9c4c2, roughness: 0.72 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf2eef0, roughness: 0.55 });
  const faceMat = new THREE.MeshStandardMaterial({
    map: textures.clownFace,
    emissive: 0x301010,
    emissiveIntensity: 0.5,
    roughness: 0.48,
  });
  const redMat = new THREE.MeshStandardMaterial({
    color: 0xc81628,
    emissive: 0x3a0508,
    emissiveIntensity: 0.35,
    roughness: 0.42,
  });
  const ruffMat = new THREE.MeshStandardMaterial({ color: 0xe6e0dd, roughness: 0.8 });
  const balloonMat = new THREE.MeshStandardMaterial({
    color: 0xd91122,
    emissive: 0x50040a,
    emissiveIntensity: 0.45,
    roughness: 0.18,
    metalness: 0.1,
  });

  // Torso + red pom-poms
  const torso = makeBox(0.92, 1.05, 0.52, suitMat);
  torso.position.y = 1.38;
  root.add(torso);

  for (let i = 0; i < 3; i++) {
    const pom = makeBox(0.14, 0.14, 0.1, redMat);
    pom.position.set(0, 1.62 - i * 0.24, 0.29);
    root.add(pom);
  }

  // Ruffled blocky collar
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const ruff = makeBox(0.26, 0.18, 0.26, ruffMat);
    ruff.position.set(Math.cos(ang) * 0.38, 1.92, Math.sin(ang) * 0.32);
    ruff.rotation.y = ang;
    root.add(ruff);
  }

  // Oversized blocky chalk-white grinning head
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 0.76, 0.68),
    [skinMat, skinMat, skinMat, skinMat, faceMat, skinMat]
  );
  head.position.y = 2.34;
  head.castShadow = true;
  root.add(head);

  // Puffy red hair tufts on sides & top
  const hairL = makeBox(0.28, 0.48, 0.58, redMat);
  hairL.position.set(-0.46, 2.42, -0.05);
  const hairR = makeBox(0.28, 0.48, 0.58, redMat);
  hairR.position.set(0.46, 2.42, -0.05);
  const hairBack = makeBox(0.76, 0.42, 0.28, redMat);
  hairBack.position.set(0, 2.45, -0.34);
  root.add(hairL, hairR, hairBack);

  // Glowing amber eye point light (subtle eerie glow close-up)
  const eyeGlow = new THREE.PointLight(0xffaa33, 2.2, 4.5);
  eyeGlow.position.set(0, 2.38, 0.52);
  root.add(eyeGlow);

  // Arms
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.68, 1.82, 0);
  const leftArm = makeBox(0.36, 1.05, 0.36, suitMat);
  leftArm.position.y = -0.45;
  leftArmPivot.add(leftArm);
  const leftHand = makeBox(0.3, 0.26, 0.3, skinMat);
  leftHand.position.y = -1.0;
  leftArmPivot.add(leftHand);
  root.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.68, 1.82, 0);
  const rightArm = makeBox(0.36, 1.05, 0.36, suitMat);
  rightArm.position.y = -0.45;
  rightArmPivot.add(rightArm);
  const rightHand = makeBox(0.3, 0.26, 0.3, skinMat);
  rightHand.position.y = -1.0;
  rightArmPivot.add(rightHand);

  // Iconic floating red balloon on a thin string
  const stringMesh = makeBox(0.02, 1.4, 0.02, new THREE.MeshBasicMaterial({ color: 0xe8e8e8 }), false, false);
  stringMesh.position.set(0.1, -0.3, 0.22);
  rightArmPivot.add(stringMesh);
  const balloon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), balloonMat);
  balloon.position.set(0.12, 0.55, 0.24);
  balloon.scale.set(0.95, 1.12, 0.95);
  rightArmPivot.add(balloon);
  root.add(rightArmPivot);

  // Legs
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.24, 0.9, 0);
  const leftLeg = makeBox(0.4, 0.9, 0.42, suitMat);
  leftLeg.position.y = -0.45;
  leftLegPivot.add(leftLeg);
  root.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.24, 0.9, 0);
  const rightLeg = makeBox(0.4, 0.9, 0.42, suitMat);
  rightLeg.position.y = -0.45;
  rightLegPivot.add(rightLeg);
  root.add(rightLegPivot);

  return { root, head, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot, balloon };
}

export function buildWendigoRig() {
  // Tall, gaunt, dark-brown/ashy blocky stalker with glowing pale eyes & branching antlers
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3b302a, roughness: 0.9 });
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xc2b9a8, roughness: 0.72 });
  const antlerMat = new THREE.MeshStandardMaterial({ color: 0x261c17, roughness: 0.92 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xbff4ff });

  // Tall gaunt torso
  const torso = makeBox(0.76, 1.48, 0.44, bodyMat);
  torso.position.y = 2.02;
  root.add(torso);

  // Exposed pale rib stripes
  for (let i = 0; i < 4; i++) {
    const rib = makeBox(0.68, 0.08, 0.48, boneMat);
    rib.position.y = 2.38 - i * 0.22;
    root.add(rib);
  }

  // Hunched skull-like blocky head
  const head = makeBox(0.56, 0.68, 0.72, boneMat);
  head.position.set(0, 3.04, 0.14);
  root.add(head);

  // Piercing glowing pale eyes
  const eyeL = makeBox(0.12, 0.12, 0.08, eyeMat, false, false);
  eyeL.position.set(-0.15, 3.12, 0.49);
  const eyeR = makeBox(0.12, 0.12, 0.08, eyeMat, false, false);
  eyeR.position.set(0.15, 3.12, 0.49);
  root.add(eyeL, eyeR);

  const eyeGlow = new THREE.PointLight(0x88e5ff, 2.0, 4.8);
  eyeGlow.position.set(0, 3.1, 0.65);
  root.add(eyeGlow);

  // Oversized branching blocky antlers
  for (const side of [-1, 1]) {
    const main = makeBox(0.1, 1.15, 0.1, antlerMat);
    main.position.set(side * 0.36, 3.72, 0.02);
    main.rotation.z = side * -0.42;
    root.add(main);

    const branch1 = makeBox(0.08, 0.65, 0.08, antlerMat);
    branch1.position.set(side * 0.66, 3.92, 0.08);
    branch1.rotation.z = side * -0.82;
    branch1.rotation.x = 0.28;
    root.add(branch1);

    const branch2 = makeBox(0.08, 0.55, 0.08, antlerMat);
    branch2.position.set(side * 0.48, 4.24, -0.08);
    branch2.rotation.z = side * 0.18;
    root.add(branch2);

    const branch3 = makeBox(0.07, 0.42, 0.07, antlerMat);
    branch3.position.set(side * 0.85, 4.2, 0.14);
    branch3.rotation.z = side * -0.15;
    root.add(branch3);
  }

  // Long gaunt articulated arms + claws
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.56, 2.66, 0);
  const leftArm = makeBox(0.24, 1.68, 0.24, bodyMat);
  leftArm.position.y = -0.8;
  leftArmPivot.add(leftArm);
  const leftClaw = makeBox(0.28, 0.26, 0.32, boneMat);
  leftClaw.position.set(0, -1.68, 0.08);
  leftArmPivot.add(leftClaw);
  root.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.56, 2.66, 0);
  const rightArm = makeBox(0.24, 1.68, 0.24, bodyMat);
  rightArm.position.y = -0.8;
  rightArmPivot.add(rightArm);
  const rightClaw = makeBox(0.28, 0.26, 0.32, boneMat);
  rightClaw.position.set(0, -1.68, 0.08);
  rightArmPivot.add(rightClaw);
  root.add(rightArmPivot);

  // Tall thin legs
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.22, 1.32, 0);
  const leftLeg = makeBox(0.26, 1.32, 0.28, bodyMat);
  leftLeg.position.y = -0.66;
  leftLegPivot.add(leftLeg);
  root.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.22, 1.32, 0);
  const rightLeg = makeBox(0.26, 1.32, 0.28, bodyMat);
  rightLeg.position.y = -0.66;
  rightLegPivot.add(rightLeg);
  root.add(rightLegPivot);

  return { root, head, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot };
}

export function buildHouseAndYard(scene, textures) {
  // Ground grass stud plate
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(76, 76),
    new THREE.MeshStandardMaterial({ map: textures.grass, roughness: 0.92 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  scene.add(ground);

  // Room floors
  for (let i = 0; i < ROOMS.length; i++) {
    const r = ROOMS[i];
    const w = r.maxX - r.minX;
    const d = r.maxZ - r.minZ;
    const useTile = r.id === 'kitchen' || r.id === 'utility';
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshStandardMaterial({
        map: useTile ? textures.floorTile : textures.floorWood,
        color: r.floorColor,
        roughness: 0.78,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set((r.minX + r.maxX) * 0.5, 0.01, (r.minZ + r.maxZ) * 0.5);
    floor.receiveShadow = true;
    scene.add(floor);
  }

  // Ceiling + roof slab
  const ceilMat = new THREE.MeshStandardMaterial({ map: textures.ceiling, roughness: 0.95 });
  const ceil = makeBox(HOUSE_MAX_X - HOUSE_MIN_X + 0.8, 0.26, HOUSE_MAX_Z - HOUSE_MIN_Z + 0.8, ceilMat, true, true);
  ceil.position.set(0, WALL_HEIGHT + 0.13, 0);
  scene.add(ceil);

  // Pitched dark Roblox roof block cap
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x1d1e24, roughness: 0.88 });
  const roofMid = makeBox(HOUSE_MAX_X - HOUSE_MIN_X + 1.4, 1.3, HOUSE_MAX_Z - HOUSE_MIN_Z - 1.2, roofMat, false, false);
  roofMid.position.set(0, WALL_HEIGHT + 0.9, 0);
  scene.add(roofMid);

  // Front Porch deck + awning pillars
  const porchMat = new THREE.MeshStandardMaterial({ map: textures.floorWood, color: 0x4b3526, roughness: 0.85 });
  const porch = makeBox(9.0, 0.22, 3.2, porchMat, false, true);
  porch.position.set(0, -0.05, 7.6);
  scene.add(porch);

  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xd8d5ce, roughness: 0.7 });
  for (const px of [-4.2, -1.6, 1.6, 4.2]) {
    const p = makeBox(0.24, 3.1, 0.24, pillarMat);
    p.position.set(px, 1.55, 8.95);
    scene.add(p);
  }
  const awning = makeBox(9.2, 0.25, 3.4, roofMat, true, true);
  awning.position.set(0, 3.15, 7.65);
  scene.add(awning);

  // Wall segments from single-source-of-truth houseLayout
  const wallExtMat = new THREE.MeshStandardMaterial({ map: textures.wallExterior, roughness: 0.86 });
  const wallIntMat = new THREE.MeshStandardMaterial({ map: textures.wallInterior, roughness: 0.85 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x262120, roughness: 0.8 });

  for (let i = 0; i < WALL_SEGMENTS.length; i++) {
    const w = WALL_SEGMENTS[i];
    if (w.kind === 'doorBlock') continue; // Rendered as interactive entry door mesh
    const sx = w.maxX - w.minX;
    const sz = w.maxZ - w.minZ;
    const mat = w.kind === 'ext' ? wallExtMat : w.kind === 'sill' ? trimMat : wallIntMat;
    const mesh = makeBox(sx, w.h, sz, mat, true, true);
    mesh.position.set((w.minX + w.maxX) * 0.5, w.h * 0.5, (w.minZ + w.maxZ) * 0.5);
    scene.add(mesh);

    // Header lintel above doors/windows so walls look solid
    if (w.kind === 'sill') {
      const top = makeBox(sx, 0.7, sz, wallExtMat, true, true);
      top.position.set((w.minX + w.maxX) * 0.5, WALL_HEIGHT - 0.35, (w.minZ + w.maxZ) * 0.5);
      scene.add(top);
    }
  }

  // Door lintels above front & back doors
  for (const dz of [6.0, -6.0]) {
    const lintel = makeBox(1.85, 0.95, 0.3, wallExtMat, true, true);
    lintel.position.set(0, WALL_HEIGHT - 0.475, dz);
    scene.add(lintel);
  }

  // Solid blocky furniture
  for (let i = 0; i < FURNITURE.length; i++) {
    const f = FURNITURE[i];
    const mat = new THREE.MeshStandardMaterial({ color: f.color, roughness: 0.74 });
    const mesh = makeBox(f.w, f.h, f.d, mat, true, true);
    mesh.position.set(f.x, f.h * 0.5, f.z);
    scene.add(mesh);

    // Add cute Roblox accent detail to bed & clock
    if (f.id === 'bed') {
      const pillow = makeBox(1.8, 0.22, 0.55, new THREE.MeshStandardMaterial({ color: 0xe6e4de }));
      pillow.position.set(f.x, f.h + 0.11, f.z + 0.62);
      scene.add(pillow);
    } else if (f.id === 'clock') {
      const face = makeBox(0.42, 0.42, 0.06, new THREE.MeshStandardMaterial({ color: 0xe8ddc2, emissive: 0x221b10 }));
      face.position.set(f.x, 1.92, f.z + 0.23);
      scene.add(face);
    }
  }

  // Yard perimeter dark picket fence
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x231e1b, roughness: 0.9 });
  for (let x = -22; x <= 22; x += 2.2) {
    for (const fz of [-20, 21]) {
      const post = makeBox(0.24, 1.6, 0.18, fenceMat, false, true);
      post.position.set(x, 0.8, fz);
      scene.add(post);
    }
  }
  for (let z = -20; z <= 21; z += 2.2) {
    for (const fx of [-22, 22]) {
      const post = makeBox(0.18, 1.6, 0.24, fenceMat, false, true);
      post.position.set(fx, 0.8, z);
      scene.add(post);
    }
  }

  // Gnarled blocky Roblox trees
  const barkMat = new THREE.MeshStandardMaterial({ map: textures.bark, roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x16241b, roughness: 0.92 });
  for (let i = 0; i < TREE_POSITIONS.length; i++) {
    const [tx, tz, sc] = TREE_POSITIONS[i];
    const g = new THREE.Group();
    g.position.set(tx, 0, tz);
    g.scale.setScalar(sc);
    const trunk = makeBox(0.85, 3.6, 0.85, barkMat);
    trunk.position.y = 1.8;
    const crown1 = makeBox(3.4, 2.2, 3.4, leafMat);
    crown1.position.y = 4.2;
    const crown2 = makeBox(2.2, 1.8, 2.2, leafMat);
    crown2.position.y = 5.6;
    g.add(trunk, crown1, crown2);
    scene.add(g);
  }
}

export function buildEntryPointMeshes(scene, entryPoints, textures) {
  const doorMat = new THREE.MeshStandardMaterial({ map: textures.woodDoor, roughness: 0.72 });
  const boardMat = new THREE.MeshStandardMaterial({ map: textures.woodBoard, roughness: 0.85 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x5c6470, metalness: 0.65, roughness: 0.35 });
  const shutterMat = new THREE.MeshStandardMaterial({ color: 0x2a2d34, roughness: 0.8 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x8cb8d8,
    transparent: true,
    opacity: 0.32,
    roughness: 0.15,
  });
  const crackMat = new THREE.MeshBasicMaterial({
    map: textures.crackedGlass,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
  });

  const handles = [];

  for (let i = 0; i < entryPoints.length; i++) {
    const e = entryPoints[i];
    const group = new THREE.Group();
    group.position.set(e.x, 0, e.z);
    // Align local +Z with outward normal
    group.rotation.y = Math.atan2(e.nx, e.nz);

    const boards = [];
    let lockMesh = null;
    let shutterL = null;
    let shutterR = null;
    let crackMesh = null;
    let statusLed = null;
    let breakerLever = null;

    if (e.kind === ENTRY_DOOR) {
      const door = makeBox(1.78, 2.42, 0.14, doorMat);
      door.position.y = 1.21;
      group.add(door);

      // Small glass peephole window strip at eye level
      const peep = makeBox(0.32, 0.24, 0.18, glassMat, false, false);
      peep.position.set(0, 1.66, 0);
      group.add(peep);

      lockMesh = makeBox(0.32, 0.14, 0.2, metalMat);
      lockMesh.position.set(0.55, 1.18, -0.1);
      group.add(lockMesh);

      for (let b = 0; b < 2; b++) {
        const board = makeBox(1.92, 0.22, 0.1, boardMat);
        board.position.set(0, 0.92 + b * 0.52, -0.14);
        board.rotation.z = b === 0 ? 0.08 : -0.1;
        board.visible = false;
        group.add(board);
        boards.push(board);
      }

      statusLed = makeBox(0.14, 0.14, 0.14, new THREE.MeshBasicMaterial({ color: 0xff3b30 }), false, false);
      statusLed.position.set(-0.75, 1.9, -0.14);
      group.add(statusLed);
    } else if (e.kind === ENTRY_WINDOW) {
      const glass = makeBox(1.76, 1.66, 0.06, glassMat, false, false);
      glass.position.y = 1.84;
      group.add(glass);

      crackMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.6), crackMat);
      crackMesh.position.set(0, 1.84, -0.05);
      crackMesh.rotation.y = Math.PI;
      crackMesh.visible = false;
      group.add(crackMesh);

      shutterL = makeBox(0.9, 1.72, 0.1, shutterMat);
      shutterL.position.set(-1.32, 1.84, -0.11);
      shutterR = makeBox(0.9, 1.72, 0.1, shutterMat);
      shutterR.position.set(1.32, 1.84, -0.11);
      group.add(shutterL, shutterR);

      for (let b = 0; b < 2; b++) {
        const board = makeBox(1.94, 0.22, 0.09, boardMat);
        board.position.set(0, 1.56 + b * 0.54, -0.16);
        board.rotation.z = b === 0 ? -0.06 : 0.08;
        board.visible = false;
        group.add(board);
        boards.push(board);
      }

      statusLed = makeBox(0.14, 0.14, 0.14, new THREE.MeshBasicMaterial({ color: 0xff3b30 }), false, false);
      statusLed.position.set(-0.85, 2.55, -0.14);
      group.add(statusLed);
    } else if (e.kind === ENTRY_HATCH) {
      const frame = makeBox(1.8, 0.14, 1.5, metalMat);
      frame.position.y = 0.07;
      const lid = makeBox(1.62, 0.12, 1.32, doorMat);
      lid.position.y = 0.16;
      group.add(frame, lid);

      lockMesh = makeBox(0.32, 0.16, 0.28, metalMat);
      lockMesh.position.set(0, 0.24, 0.52);
      group.add(lockMesh);

      for (let b = 0; b < 2; b++) {
        const board = makeBox(1.88, 0.12, 0.22, boardMat);
        board.position.set(0, 0.28 + b * 0.02, -0.25 + b * 0.5);
        board.rotation.y = b === 0 ? 0.12 : -0.12;
        board.visible = false;
        group.add(board);
        boards.push(board);
      }

      statusLed = makeBox(0.16, 0.16, 0.16, new THREE.MeshBasicMaterial({ color: 0xff3b30 }), false, false);
      statusLed.position.set(-0.78, 0.34, 0.55);
      group.add(statusLed);
    } else if (e.kind === ENTRY_BREAKER) {
      const box = makeBox(0.86, 1.08, 0.24, metalMat);
      box.position.y = 1.48;
      group.add(box);

      breakerLever = makeBox(0.16, 0.42, 0.14, new THREE.MeshStandardMaterial({ color: 0xe63946 }));
      breakerLever.position.set(0, 1.48, 0.18);
      group.add(breakerLever);

      statusLed = makeBox(0.16, 0.16, 0.08, new THREE.MeshBasicMaterial({ color: 0x34c759 }), false, false);
      statusLed.position.set(0, 1.88, 0.14);
      group.add(statusLed);
    }

    scene.add(group);
    handles.push({
      id: e.id,
      group,
      baseX: e.x,
      baseZ: e.z,
      boards,
      lockMesh,
      shutterL,
      shutterR,
      crackMesh,
      statusLed,
      breakerLever,
    });
  }

  return handles;
}
