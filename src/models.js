// Procedural Roblox-style blocky 3D model builders + animated STL Shadow Intruder rig.
// Flat builder functions — zero deep OOP hierarchies.

import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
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

  return { root, head, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot, faceY: 2.0 };
}

export function buildEyelessRig() {
  // 1) Pale Eyeless Creature — iconic blank pale humanoid with no eyes & long arms
  const root = new THREE.Group();
  const paleMat = new THREE.MeshStandardMaterial({
    color: 0xe6e8eb,
    emissive: 0x1e222a,
    emissiveIntensity: 0.35,
    roughness: 0.45,
  });
  const socketMat = new THREE.MeshStandardMaterial({ color: 0xc8ccd4, roughness: 0.8 });

  const torso = makeBox(0.76, 1.38, 0.42, paleMat);
  torso.position.y = 1.68;
  root.add(torso);

  const head = makeBox(0.62, 0.72, 0.56, paleMat);
  head.position.y = 2.72;
  root.add(head);

  const dimpleL = makeBox(0.14, 0.1, 0.04, socketMat, false, false);
  dimpleL.position.set(-0.14, 2.78, 0.27);
  const dimpleR = dimpleL.clone();
  dimpleR.position.x = 0.14;
  root.add(dimpleL, dimpleR);

  const subtleGlow = new THREE.PointLight(0xdce6f5, 1.4, 3.8);
  subtleGlow.position.set(0, 2.65, 0.48);
  root.add(subtleGlow);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.56, 2.25, 0);
  const leftArm = makeBox(0.28, 1.45, 0.28, paleMat);
  leftArm.position.y = -0.68;
  leftArmPivot.add(leftArm);
  root.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.56, 2.25, 0);
  const rightArm = makeBox(0.28, 1.45, 0.28, paleMat);
  rightArm.position.y = -0.68;
  rightArmPivot.add(rightArm);
  root.add(rightArmPivot);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.22, 1.0, 0);
  const leftLeg = makeBox(0.3, 1.0, 0.32, paleMat);
  leftLeg.position.y = -0.5;
  leftLegPivot.add(leftLeg);
  root.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.22, 1.0, 0);
  const rightLeg = makeBox(0.3, 1.0, 0.32, paleMat);
  rightLeg.position.y = -0.5;
  rightLegPivot.add(rightLeg);
  root.add(rightLegPivot);

  return { root, head, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot, faceY: 2.72 };
}

function createShadowShaderMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBreath: { value: 0.025 },
      uSway: { value: 0.06 },
      uHunch: { value: 0.08 },
      uArmWave: { value: 0.07 },
      uTwitch: { value: 0.0 },
      uLightning: { value: 0.0 },
      uScare: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uBreath;
      uniform float uSway;
      uniform float uHunch;
      uniform float uArmWave;
      uniform float uTwitch;
      uniform float uScare;

      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      varying float vHeight;

      void main() {
        vec3 p = position;
        float h = clamp(p.y / 3.4, 0.0, 1.0);
        vHeight = h;

        // Breathing stretch concentrated in torso/upper chest
        float breathWave = sin(uTime * 2.1) * uBreath;
        p.y += breathWave * h * 1.15;
        p.x *= 1.0 + breathWave * 0.45 * sin(h * 3.14159);

        // Slow unnatural side-to-side sway (weighted strongly toward upper body & head)
        float h2 = h * h;
        p.x += sin(uTime * 1.15) * uSway * h2;

        // Predatory forward hunch toward +Z (stronger while stalking / peeking)
        p.z += h2 * uHunch;

        // Independent eerie wave/twitch on all four outstretched arms
        float armMask = smoothstep(0.28, 0.85, abs(p.x)) * smoothstep(0.22, 0.72, h);
        float armSide = sign(p.x);
        p.y += sin(uTime * 3.2 + p.y * 2.4 + armSide) * uArmWave * armMask;
        p.z += cos(uTime * 2.5 + p.x * 3.1) * uArmWave * 0.85 * armMask;

        // Head twitch & jerky spasm impulses (peaks on scares / erratic idle)
        float headMask = smoothstep(0.76, 0.96, h);
        float spasm = sin(uTime * 37.0) * cos(uTime * 19.0);
        p.x += spasm * (uTwitch * 0.075 * headMask + uScare * 0.095 * h);
        p.z += sin(uTime * 43.0) * (uTwitch * 0.04 * headMask + uScare * 0.08 * h);

        vec4 worldPos = modelMatrix * vec4(p, 1.0);
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);

        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uLightning;
      uniform float uScare;
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      varying float vHeight;

      void main() {
        vec3 n = normalize(vNormalWorld);
        vec3 v = normalize(vViewDir);
        float ndotv = clamp(dot(n, v), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 2.6);

        // Deep matte void/charcoal core with subtle cold storm rim lighting
        vec3 coreColor = vec3(0.025, 0.028, 0.042);
        vec3 moonRim = vec3(0.32, 0.48, 0.78);
        vec3 lightningRim = vec3(0.85, 0.93, 1.0);
        vec3 scareRim = vec3(0.95, 0.2, 0.24);

        vec3 rimColor = mix(moonRim, lightningRim, clamp(uLightning, 0.0, 1.0));
        rimColor = mix(rimColor, scareRim, clamp(uScare, 0.0, 1.0));

        float rimStrength = 0.55 + uLightning * 1.4 + uScare * 0.95;
        vec3 color = coreColor + rimColor * fresnel * rimStrength;

        // Slight top silhouette lift so the gaping jaw & 4 arms stay readable in fog
        color += rimColor * (vHeight * 0.04 + uLightning * 0.14);

        gl_FragColor = vec4(color, 1.0);
      }
    `,
    side: THREE.FrontSide,
  });
}

export function buildShadowRig() {
  // 2) Shadow Intruder — loads custom 4-armed STL (assets/shadow_intruder.stl) with
  // GPU vertex-shader organic animation + Fresnel rim glow, plus procedural fallback.
  const root = new THREE.Group();

  // Procedural fallback group (shown while STL loads or if loading fails)
  const fallbackGroup = new THREE.Group();
  const voidMat = new THREE.MeshBasicMaterial({ color: 0x050508 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xf4f7ff });

  const torso = makeBox(0.74, 1.56, 0.34, voidMat, false, false);
  torso.position.y = 1.88;
  fallbackGroup.add(torso);

  const head = makeBox(0.56, 0.64, 0.44, voidMat, false, false);
  head.position.y = 2.98;
  fallbackGroup.add(head);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.52, 2.52, 0);
  const leftArm = makeBox(0.22, 1.55, 0.22, voidMat, false, false);
  leftArm.position.y = -0.75;
  leftArmPivot.add(leftArm);
  fallbackGroup.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.52, 2.52, 0);
  const rightArm = makeBox(0.22, 1.55, 0.22, voidMat, false, false);
  rightArm.position.y = -0.75;
  rightArmPivot.add(rightArm);
  fallbackGroup.add(rightArmPivot);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.2, 1.12, 0);
  const leftLeg = makeBox(0.24, 1.12, 0.24, voidMat, false, false);
  leftLeg.position.y = -0.56;
  leftLegPivot.add(leftLeg);
  fallbackGroup.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.2, 1.12, 0);
  const rightLeg = makeBox(0.24, 1.12, 0.24, voidMat, false, false);
  rightLeg.position.y = -0.56;
  rightLegPivot.add(rightLeg);
  fallbackGroup.add(rightLegPivot);

  root.add(fallbackGroup);

  // Pinprick glowing white eyes (shared with STL once loaded)
  const eyeGroup = new THREE.Group();
  const eyeL = makeBox(0.06, 0.045, 0.04, eyeMat, false, false);
  eyeL.position.set(-0.09, 3.16, 0.24);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.09;
  eyeGroup.add(eyeL, eyeR);
  root.add(eyeGroup);

  const shadowMat = createShadowShaderMaterial();
  const rig = {
    root,
    head,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    faceY: 3.12,
    isShadowSTL: true,
    stlMesh: null,
    fallbackGroup,
    eyeGroup,
    shadowUniforms: shadowMat.uniforms,
    stlLoaded: false,
  };

  // Async load assets/shadow_intruder.stl (binary 40k tri model, ~1.91 MB)
  const loader = new STLLoader();
  loader.load(
    './assets/shadow_intruder.stl',
    (rawGeo) => {
      // Rotate from Blender Z-up (-Y front) -> Three.js Y-up (+Z front)
      rawGeo.rotateX(-Math.PI / 2);
      rawGeo.computeBoundingBox();
      const box = rawGeo.boundingBox;
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      // Center X/Z, place feet at Y = 0, normalize height to 3.40 units
      const targetHeight = 3.4;
      const scale = size.y > 0.0001 ? targetHeight / size.y : 1.0;
      rawGeo.translate(-center.x, -box.min.y, -center.z);
      rawGeo.scale(scale, scale, scale);
      rawGeo.computeVertexNormals();

      const mesh = new THREE.Mesh(rawGeo, shadowMat);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false; // prevent clipping under vertex-shader lunge

      root.add(mesh);
      fallbackGroup.visible = false;
      rig.stlMesh = mesh;
      rig.stlLoaded = true;
    },
    undefined,
    () => {
      // Silent graceful fallback to procedural silhouette rig if STL fails to load
      fallbackGroup.visible = true;
    }
  );

  return rig;
}

export function buildClownRig(textures) {
  // 3) The Mimic Clown — chalk-white grinning mimic with red hair, ruffled collar, red balloon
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
  });

  const torso = makeBox(0.92, 1.05, 0.52, suitMat);
  torso.position.y = 1.38;
  root.add(torso);

  for (let i = 0; i < 3; i++) {
    const pom = makeBox(0.14, 0.14, 0.1, redMat);
    pom.position.set(0, 1.62 - i * 0.24, 0.29);
    root.add(pom);
  }

  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const ruff = makeBox(0.26, 0.18, 0.26, ruffMat);
    ruff.position.set(Math.cos(ang) * 0.38, 1.92, Math.sin(ang) * 0.32);
    ruff.rotation.y = ang;
    root.add(ruff);
  }

  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 0.76, 0.68),
    [skinMat, skinMat, skinMat, skinMat, faceMat, skinMat]
  );
  head.position.y = 2.34;
  head.castShadow = true;
  root.add(head);

  const hairL = makeBox(0.28, 0.48, 0.58, redMat);
  hairL.position.set(-0.46, 2.42, -0.05);
  const hairR = makeBox(0.28, 0.48, 0.58, redMat);
  hairR.position.set(0.46, 2.42, -0.05);
  const hairBack = makeBox(0.76, 0.42, 0.28, redMat);
  hairBack.position.set(0, 2.45, -0.34);
  root.add(hairL, hairR, hairBack);

  const eyeGlow = new THREE.PointLight(0xffaa33, 2.0, 4.2);
  eyeGlow.position.set(0, 2.38, 0.52);
  root.add(eyeGlow);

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

  const stringMesh = makeBox(0.02, 1.4, 0.02, new THREE.MeshBasicMaterial({ color: 0xe8e8e8 }), false, false);
  stringMesh.position.set(0.1, -0.3, 0.22);
  rightArmPivot.add(stringMesh);
  const balloon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), balloonMat);
  balloon.position.set(0.12, 0.55, 0.24);
  balloon.scale.set(0.95, 1.12, 0.95);
  rightArmPivot.add(balloon);
  root.add(rightArmPivot);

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

  return { root, head, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot, balloon, faceY: 2.34 };
}

export function buildWendigoRig() {
  // 4) The Antlered Mimic — tall gaunt dark-brown stalker with branching antlers
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3b302a, roughness: 0.9 });
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xc2b9a8, roughness: 0.72 });
  const antlerMat = new THREE.MeshStandardMaterial({ color: 0x261c17, roughness: 0.92 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xbff4ff });

  const torso = makeBox(0.76, 1.48, 0.44, bodyMat);
  torso.position.y = 2.02;
  root.add(torso);

  for (let i = 0; i < 4; i++) {
    const rib = makeBox(0.68, 0.08, 0.48, boneMat);
    rib.position.y = 2.38 - i * 0.22;
    root.add(rib);
  }

  const head = makeBox(0.56, 0.68, 0.72, boneMat);
  head.position.set(0, 3.04, 0.14);
  root.add(head);

  const eyeL = makeBox(0.12, 0.12, 0.08, eyeMat, false, false);
  eyeL.position.set(-0.15, 3.12, 0.49);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.15;
  root.add(eyeL, eyeR);

  const eyeGlow = new THREE.PointLight(0x88e5ff, 2.0, 4.8);
  eyeGlow.position.set(0, 3.1, 0.65);
  root.add(eyeGlow);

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
  }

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

  return { root, head, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot, faceY: 3.04 };
}

export function buildNeighborRig() {
  // 5) The Neighbor / Doorstep Mimic — deceptively normal figure in a raincoat/hood
  const root = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: 0xb59c40, roughness: 0.55 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9cbb8, roughness: 0.65 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.8 });

  const torso = makeBox(0.92, 1.12, 0.52, coatMat);
  torso.position.y = 1.36;
  root.add(torso);

  const hood = makeBox(0.7, 0.68, 0.66, coatMat);
  hood.position.set(0, 2.22, -0.05);
  root.add(hood);

  const head = makeBox(0.5, 0.52, 0.48, skinMat);
  head.position.set(0, 2.18, 0.08);
  root.add(head);

  const eyeL = makeBox(0.08, 0.05, 0.04, darkMat, false, false);
  eyeL.position.set(-0.12, 2.24, 0.33);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.12;
  const mouth = makeBox(0.22, 0.04, 0.04, darkMat, false, false);
  mouth.position.set(0, 2.04, 0.33);
  root.add(eyeL, eyeR, mouth);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.66, 1.82, 0);
  const leftArm = makeBox(0.36, 0.96, 0.36, coatMat);
  leftArm.position.y = -0.44;
  leftArmPivot.add(leftArm);
  root.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.66, 1.82, 0);
  const rightArm = makeBox(0.36, 0.96, 0.36, coatMat);
  rightArm.position.y = -0.44;
  rightArmPivot.add(rightArm);
  root.add(rightArmPivot);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.24, 0.82, 0);
  const leftLeg = makeBox(0.38, 0.82, 0.4, darkMat);
  leftLeg.position.y = -0.41;
  leftLegPivot.add(leftLeg);
  root.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.24, 0.82, 0);
  const rightLeg = makeBox(0.38, 0.82, 0.4, darkMat);
  rightLeg.position.y = -0.41;
  rightLegPivot.add(rightLeg);
  root.add(rightLegPivot);

  return { root, head, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot, faceY: 2.18 };
}

export function buildHouseAndYard(scene, textures) {
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(76, 76),
    new THREE.MeshStandardMaterial({ map: textures.grass, roughness: 0.92 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  scene.add(ground);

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

  const ceilMat = new THREE.MeshStandardMaterial({ map: textures.ceiling, roughness: 0.95 });
  const ceil = makeBox(HOUSE_MAX_X - HOUSE_MIN_X + 0.8, 0.26, HOUSE_MAX_Z - HOUSE_MIN_Z + 0.8, ceilMat, true, true);
  ceil.position.set(0, WALL_HEIGHT + 0.13, 0);
  scene.add(ceil);

  const roofMat = new THREE.MeshStandardMaterial({ color: 0x1d1e24, roughness: 0.88 });
  const roofMid = makeBox(HOUSE_MAX_X - HOUSE_MIN_X + 1.4, 1.3, HOUSE_MAX_Z - HOUSE_MIN_Z - 1.2, roofMat, false, false);
  roofMid.position.set(0, WALL_HEIGHT + 0.9, 0);
  scene.add(roofMid);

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

  const wallExtMat = new THREE.MeshStandardMaterial({ map: textures.wallExterior, roughness: 0.86 });
  const wallIntMat = new THREE.MeshStandardMaterial({ map: textures.wallInterior, roughness: 0.85 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x262120, roughness: 0.8 });

  for (let i = 0; i < WALL_SEGMENTS.length; i++) {
    const w = WALL_SEGMENTS[i];
    if (w.kind === 'doorBlock') continue;
    const sx = w.maxX - w.minX;
    const sz = w.maxZ - w.minZ;
    const mat = w.kind === 'ext' ? wallExtMat : w.kind === 'sill' ? trimMat : wallIntMat;
    const mesh = makeBox(sx, w.h, sz, mat, true, true);
    mesh.position.set((w.minX + w.maxX) * 0.5, w.h * 0.5, (w.minZ + w.maxZ) * 0.5);
    scene.add(mesh);

    if (w.kind === 'sill') {
      const top = makeBox(sx, 0.7, sz, wallExtMat, true, true);
      top.position.set((w.minX + w.maxX) * 0.5, WALL_HEIGHT - 0.35, (w.minZ + w.maxZ) * 0.5);
      scene.add(top);
    }
  }

  for (const dz of [6.0, -6.0]) {
    const lintel = makeBox(1.85, 0.95, 0.3, wallExtMat, true, true);
    lintel.position.set(0, WALL_HEIGHT - 0.475, dz);
    scene.add(lintel);
  }

  for (let i = 0; i < FURNITURE.length; i++) {
    const f = FURNITURE[i];
    const mat = new THREE.MeshStandardMaterial({ color: f.color, roughness: 0.74 });
    const mesh = makeBox(f.w, f.h, f.d, mat, true, true);
    mesh.position.set(f.x, f.h * 0.5, f.z);
    scene.add(mesh);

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
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x8cb8d8, transparent: true, opacity: 0.32, roughness: 0.15 });
  const crackMat = new THREE.MeshBasicMaterial({ map: textures.crackedGlass, transparent: true, opacity: 0.9, side: THREE.DoubleSide });

  const handles = [];
  for (let i = 0; i < entryPoints.length; i++) {
    const e = entryPoints[i];
    const group = new THREE.Group();
    group.position.set(e.x, 0, e.z);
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
