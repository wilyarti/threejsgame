// Multi-part realistic house geometry, moveable furniture silhouettes, mimic rigs,
// and the animated 4-armed Shadow Intruder STL rig.

import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { ENTRY_DOOR, ENTRY_WINDOW, ENTRY_HATCH, ENTRY_BREAKER, PICKUP_KEY } from './constants.js';
import {
  WALL_SEGMENTS,
  STATIC_FURNITURE,
  ROOMS,
  TREE_POSITIONS,
  WALL_HEIGHT,
  HOUSE_MIN_X,
  HOUSE_MAX_X,
  HOUSE_MIN_Z,
  HOUSE_MAX_Z,
  ROOM_KEY_COLORS,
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

        float breathWave = sin(uTime * 2.1) * uBreath;
        p.y += breathWave * h * 1.15;
        p.x *= 1.0 + breathWave * 0.45 * sin(h * 3.14159);

        float h2 = h * h;
        p.x += sin(uTime * 1.15) * uSway * h2;
        p.z += h2 * uHunch;

        float armMask = smoothstep(0.28, 0.85, abs(p.x)) * smoothstep(0.22, 0.72, h);
        float armSide = sign(p.x);
        p.y += sin(uTime * 3.2 + p.y * 2.4 + armSide) * uArmWave * armMask;
        p.z += cos(uTime * 2.5 + p.x * 3.1) * uArmWave * 0.85 * armMask;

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

        vec3 coreColor = vec3(0.02, 0.024, 0.036);
        vec3 moonRim = vec3(0.36, 0.54, 0.86);
        vec3 lightningRim = vec3(0.9, 0.96, 1.0);
        vec3 scareRim = vec3(0.95, 0.2, 0.24);

        vec3 rimColor = mix(moonRim, lightningRim, clamp(uLightning, 0.0, 1.0));
        rimColor = mix(rimColor, scareRim, clamp(uScare, 0.0, 1.0));

        float rimStrength = 0.65 + uLightning * 1.45 + uScare * 1.0;
        vec3 color = coreColor + rimColor * fresnel * rimStrength;
        color += rimColor * (vHeight * 0.04 + uLightning * 0.14);

        gl_FragColor = vec4(color, 1.0);
      }
    `,
    side: THREE.FrontSide,
  });
}

export function buildShadowRig() {
  const root = new THREE.Group();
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

  const loader = new STLLoader();
  loader.load(
    './assets/shadow_intruder.stl',
    (rawGeo) => {
      rawGeo.rotateX(-Math.PI / 2);
      rawGeo.computeBoundingBox();
      const box = rawGeo.boundingBox;
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const scale = size.y > 0.0001 ? 3.4 / size.y : 1.0;
      rawGeo.translate(-center.x, -box.min.y, -center.z);
      rawGeo.scale(scale, scale, scale);
      rawGeo.computeVertexNormals();

      const mesh = new THREE.Mesh(rawGeo, shadowMat);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;

      root.add(mesh);
      fallbackGroup.visible = false;
      rig.stlMesh = mesh;
      rig.stlLoaded = true;
    },
    undefined,
    () => {
      fallbackGroup.visible = true;
    }
  );

  return rig;
}

export function buildClownRig(textures) {
  const root = new THREE.Group();
  const suitMat = new THREE.MeshStandardMaterial({ color: 0xc9c4c2, roughness: 0.72 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf2eef0, roughness: 0.55 });
  const faceMat = new THREE.MeshStandardMaterial({ map: textures.clownFace, emissive: 0x301010, emissiveIntensity: 0.5, roughness: 0.48 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xc81628, emissive: 0x3a0508, emissiveIntensity: 0.35, roughness: 0.42 });
  const ruffMat = new THREE.MeshStandardMaterial({ color: 0xe6e0dd, roughness: 0.8 });
  const balloonMat = new THREE.MeshStandardMaterial({ color: 0xd91122, emissive: 0x50040a, emissiveIntensity: 0.45, roughness: 0.16 });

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

  const hairL = makeBox(0.28, 0.48, 0.58, redMat); hairL.position.set(-0.46, 2.42, -0.05);
  const hairR = makeBox(0.28, 0.48, 0.58, redMat); hairR.position.set(0.46, 2.42, -0.05);
  const hairBack = makeBox(0.76, 0.42, 0.28, redMat); hairBack.position.set(0, 2.45, -0.34);
  root.add(hairL, hairR, hairBack);

  const eyeGlow = new THREE.PointLight(0xffaa33, 2.0, 4.2);
  eyeGlow.position.set(0, 2.38, 0.52);
  root.add(eyeGlow);

  const leftArmPivot = new THREE.Group(); leftArmPivot.position.set(-0.68, 1.82, 0);
  const leftArm = makeBox(0.36, 1.05, 0.36, suitMat); leftArm.position.y = -0.45; leftArmPivot.add(leftArm);
  const leftHand = makeBox(0.3, 0.26, 0.3, skinMat); leftHand.position.y = -1.0; leftArmPivot.add(leftHand);
  root.add(leftArmPivot);

  const rightArmPivot = new THREE.Group(); rightArmPivot.position.set(0.68, 1.82, 0);
  const rightArm = makeBox(0.36, 1.05, 0.36, suitMat); rightArm.position.y = -0.45; rightArmPivot.add(rightArm);
  const rightHand = makeBox(0.3, 0.26, 0.3, skinMat); rightHand.position.y = -1.0; rightArmPivot.add(rightHand);
  const stringMesh = makeBox(0.02, 1.4, 0.02, new THREE.MeshBasicMaterial({ color: 0xe8e8e8 }), false, false);
  stringMesh.position.set(0.1, -0.3, 0.22); rightArmPivot.add(stringMesh);
  const balloon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), balloonMat);
  balloon.position.set(0.12, 0.55, 0.24); balloon.scale.set(0.95, 1.12, 0.95); rightArmPivot.add(balloon);
  root.add(rightArmPivot);

  const leftLegPivot = new THREE.Group(); leftLegPivot.position.set(-0.24, 0.9, 0);
  const leftLeg = makeBox(0.4, 0.9, 0.42, suitMat); leftLeg.position.y = -0.45; leftLegPivot.add(leftLeg); root.add(leftLegPivot);
  const rightLegPivot = new THREE.Group(); rightLegPivot.position.set(0.24, 0.9, 0);
  const rightLeg = makeBox(0.4, 0.9, 0.42, suitMat); rightLeg.position.y = -0.45; rightLegPivot.add(rightLeg); root.add(rightLegPivot);

  return { root, head, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot, balloon, faceY: 2.34 };
}

export function buildWendigoRig() {
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3b302a, roughness: 0.9 });
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xc2b9a8, roughness: 0.72 });
  const antlerMat = new THREE.MeshStandardMaterial({ color: 0x261c17, roughness: 0.92 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xbff4ff });

  const torso = makeBox(0.76, 1.48, 0.44, bodyMat); torso.position.y = 2.02; root.add(torso);
  for (let i = 0; i < 4; i++) {
    const rib = makeBox(0.68, 0.08, 0.48, boneMat); rib.position.y = 2.38 - i * 0.22; root.add(rib);
  }
  const head = makeBox(0.56, 0.68, 0.72, boneMat); head.position.set(0, 3.04, 0.14); root.add(head);
  const eyeL = makeBox(0.12, 0.12, 0.08, eyeMat, false, false); eyeL.position.set(-0.15, 3.12, 0.49);
  const eyeR = eyeL.clone(); eyeR.position.x = 0.15; root.add(eyeL, eyeR);
  const eyeGlow = new THREE.PointLight(0x88e5ff, 2.0, 4.8); eyeGlow.position.set(0, 3.1, 0.65); root.add(eyeGlow);

  for (const side of [-1, 1]) {
    const main = makeBox(0.1, 1.15, 0.1, antlerMat); main.position.set(side * 0.36, 3.72, 0.02); main.rotation.z = side * -0.42; root.add(main);
    const branch1 = makeBox(0.08, 0.65, 0.08, antlerMat); branch1.position.set(side * 0.66, 3.92, 0.08); branch1.rotation.z = side * -0.82; branch1.rotation.x = 0.28; root.add(branch1);
    const branch2 = makeBox(0.08, 0.55, 0.08, antlerMat); branch2.position.set(side * 0.48, 4.24, -0.08); branch2.rotation.z = side * 0.18; root.add(branch2);
  }

  const leftArmPivot = new THREE.Group(); leftArmPivot.position.set(-0.56, 2.66, 0);
  const leftArm = makeBox(0.24, 1.68, 0.24, bodyMat); leftArm.position.y = -0.8; leftArmPivot.add(leftArm);
  const leftClaw = makeBox(0.28, 0.26, 0.32, boneMat); leftClaw.position.set(0, -1.68, 0.08); leftArmPivot.add(leftClaw); root.add(leftArmPivot);
  const rightArmPivot = new THREE.Group(); rightArmPivot.position.set(0.56, 2.66, 0);
  const rightArm = makeBox(0.24, 1.68, 0.24, bodyMat); rightArm.position.y = -0.8; rightArmPivot.add(rightArm);
  const rightClaw = makeBox(0.28, 0.26, 0.32, boneMat); rightClaw.position.set(0, -1.68, 0.08); rightArmPivot.add(rightClaw); root.add(rightArmPivot);
  const leftLegPivot = new THREE.Group(); leftLegPivot.position.set(-0.22, 1.32, 0);
  const leftLeg = makeBox(0.26, 1.32, 0.28, bodyMat); leftLeg.position.y = -0.66; leftLegPivot.add(leftLeg); root.add(leftLegPivot);
  const rightLegPivot = new THREE.Group(); rightLegPivot.position.set(0.22, 1.32, 0);
  const rightLeg = makeBox(0.26, 1.32, 0.28, bodyMat); rightLeg.position.y = -0.66; rightLegPivot.add(rightLeg); root.add(rightLegPivot);

  return { root, head, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot, faceY: 3.04 };
}

export function buildNeighborRig() {
  const root = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: 0xb59c40, roughness: 0.45 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9cbb8, roughness: 0.65 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.8 });

  const torso = makeBox(0.92, 1.12, 0.52, coatMat); torso.position.y = 1.36; root.add(torso);
  const hood = makeBox(0.7, 0.68, 0.66, coatMat); hood.position.set(0, 2.22, -0.05); root.add(hood);
  const head = makeBox(0.5, 0.52, 0.48, skinMat); head.position.set(0, 2.18, 0.08); root.add(head);
  const eyeL = makeBox(0.08, 0.05, 0.04, darkMat, false, false); eyeL.position.set(-0.12, 2.24, 0.33);
  const eyeR = eyeL.clone(); eyeR.position.x = 0.12;
  const mouth = makeBox(0.22, 0.04, 0.04, darkMat, false, false); mouth.position.set(0, 2.04, 0.33);
  root.add(eyeL, eyeR, mouth);

  const leftArmPivot = new THREE.Group(); leftArmPivot.position.set(-0.66, 1.82, 0);
  const leftArm = makeBox(0.36, 0.96, 0.36, coatMat); leftArm.position.y = -0.44; leftArmPivot.add(leftArm); root.add(leftArmPivot);
  const rightArmPivot = new THREE.Group(); rightArmPivot.position.set(0.66, 1.82, 0);
  const rightArm = makeBox(0.36, 0.96, 0.36, coatMat); rightArm.position.y = -0.44; rightArmPivot.add(rightArm); root.add(rightArmPivot);
  const leftLegPivot = new THREE.Group(); leftLegPivot.position.set(-0.24, 0.82, 0);
  const leftLeg = makeBox(0.38, 0.82, 0.4, darkMat); leftLeg.position.y = -0.41; leftLegPivot.add(leftLeg); root.add(leftLegPivot);
  const rightLegPivot = new THREE.Group(); rightLegPivot.position.set(0.24, 0.82, 0);
  const rightLeg = makeBox(0.38, 0.82, 0.4, darkMat); rightLeg.position.y = -0.41; rightLegPivot.add(rightLeg); root.add(rightLegPivot);

  return { root, head, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot, faceY: 2.18 };
}

export function buildMoveableFurnitureMeshes(scene, furnitureList, textures) {
  const handles = [];
  const legMat = new THREE.MeshStandardMaterial({ color: 0x2a1c13, roughness: 0.72 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a24b, metalness: 0.82, roughness: 0.28 });

  for (let i = 0; i < furnitureList.length; i++) {
    const f = furnitureList[i];
    const g = new THREE.Group();
    g.position.set(f.x, 0, f.z);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: f.color,
      map: f.kind === 'cabinet' ? null : textures.woodBoard,
      bumpMap: f.kind === 'cabinet' ? null : textures.woodDoorBump,
      bumpScale: 0.02,
      roughness: f.kind === 'cabinet' ? 0.38 : f.kind === 'sofa' || f.kind === 'armchair' ? 0.88 : 0.65,
      metalness: f.kind === 'cabinet' ? 0.65 : 0.05,
    });

    if (f.kind === 'sofa' || f.kind === 'armchair') {
      const seat = makeBox(f.w, 0.36, f.d, bodyMat);
      seat.position.y = 0.28;
      const back = makeBox(f.w, 0.48, 0.22, bodyMat);
      back.position.set(0, 0.62, -f.d * 0.5 + 0.11);
      const armL = makeBox(0.2, 0.42, f.d - 0.04, bodyMat);
      armL.position.set(-f.w * 0.5 + 0.1, 0.48, 0);
      const armR = armL.clone();
      armR.position.x = f.w * 0.5 - 0.1;
      g.add(seat, back, armL, armR);
      for (const lx of [-f.w * 0.42, f.w * 0.42]) {
        for (const lz of [-f.d * 0.38, f.d * 0.38]) {
          const leg = makeBox(0.1, 0.12, 0.1, legMat);
          leg.position.set(lx, 0.06, lz);
          g.add(leg);
        }
      }
    } else if (f.kind === 'bookshelf') {
      const frameL = makeBox(0.1, f.h, f.d, bodyMat); frameL.position.set(-f.w * 0.5 + 0.05, f.h * 0.5, 0);
      const frameR = frameL.clone(); frameR.position.x = f.w * 0.5 - 0.05;
      const back = makeBox(f.w, f.h, 0.06, bodyMat); back.position.set(0, f.h * 0.5, -f.d * 0.5 + 0.03);
      g.add(frameL, frameR, back);
      const bookColors = [0x7a2a2a, 0x2a4a6e, 0x3b5e3d, 0x7d6230, 0x4c375c];
      for (let s = 0; s < 4; s++) {
        const sy = 0.25 + s * 0.46;
        const shelf = makeBox(f.w - 0.08, 0.06, f.d - 0.04, bodyMat);
        shelf.position.set(0, sy, 0);
        g.add(shelf);
        if (s < 3) {
          for (let b = 0; b < 5; b++) {
            const book = makeBox(0.12, 0.26 + (b % 2) * 0.06, f.d * 0.58, new THREE.MeshStandardMaterial({ color: bookColors[(b + s) % bookColors.length], roughness: 0.78 }));
            book.position.set(-f.w * 0.32 + b * 0.16, sy + 0.16, 0.04);
            g.add(book);
          }
        }
      }
    } else if (f.kind === 'dresser') {
      const body = makeBox(f.w, f.h - 0.1, f.d, bodyMat);
      body.position.y = 0.1 + (f.h - 0.1) * 0.5;
      g.add(body);
      for (let d = 0; d < 3; d++) {
        const dy = 0.28 + d * 0.28;
        const drawer = makeBox(f.w * 0.86, 0.2, 0.04, legMat);
        drawer.position.set(0, dy, f.d * 0.5 + 0.01);
        const pullL = makeBox(0.08, 0.03, 0.05, brassMat, false, false);
        pullL.position.set(-f.w * 0.18, dy, f.d * 0.5 + 0.04);
        const pullR = pullL.clone();
        pullR.position.x = f.w * 0.18;
        g.add(drawer, pullL, pullR);
      }
    } else if (f.kind === 'cabinet') {
      const body = makeBox(f.w, f.h, f.d, bodyMat);
      body.position.y = f.h * 0.5;
      const seam = makeBox(0.03, f.h * 0.88, 0.04, legMat, false, false);
      seam.position.set(0, f.h * 0.5, f.d * 0.5 + 0.01);
      const hL = makeBox(0.04, 0.18, 0.06, brassMat, false, false);
      hL.position.set(-0.08, f.h * 0.52, f.d * 0.5 + 0.03);
      const hR = hL.clone();
      hR.position.x = 0.08;
      g.add(body, seam, hL, hR);
    } else {
      // Multi-part wooden table / console with top slab, apron, and 4 legs
      const top = makeBox(f.w, 0.09, f.d, bodyMat);
      top.position.y = f.h - 0.045;
      const apron = makeBox(f.w - 0.18, 0.08, f.d - 0.18, legMat);
      apron.position.y = f.h - 0.12;
      g.add(top, apron);
      for (const lx of [-f.w * 0.42, f.w * 0.42]) {
        for (const lz of [-f.d * 0.4, f.d * 0.4]) {
          const leg = makeBox(0.09, f.h - 0.09, 0.09, legMat);
          leg.position.set(lx, (f.h - 0.09) * 0.5, lz);
          g.add(leg);
        }
      }
    }

    scene.add(g);
    handles.push({ id: f.id, group: g, bodyMat, baseColor: f.color });
  }

  return handles;
}

export function buildHouseAndYard(scene, textures) {
  // Damp reflective exterior ground plane
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(78, 78),
    new THREE.MeshStandardMaterial({
      map: textures.grass,
      bumpMap: textures.grassBump,
      bumpScale: 0.08,
      roughness: 0.52, // wet rain sheen
      metalness: 0.12,
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  scene.add(ground);

  // Room floors with PBR bump maps & subtle sheen
  for (let i = 0; i < ROOMS.length; i++) {
    const r = ROOMS[i];
    const w = r.maxX - r.minX;
    const d = r.maxZ - r.minZ;
    const useTile = r.id === 'kitchen' || r.id === 'utility';
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshStandardMaterial({
        map: useTile ? textures.floorTile : textures.floorWood,
        bumpMap: useTile ? textures.floorTileBump : textures.floorWoodBump,
        bumpScale: 0.035,
        color: r.floorColor,
        roughness: useTile ? 0.55 : 0.62,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set((r.minX + r.maxX) * 0.5, 0.01, (r.minZ + r.maxZ) * 0.5);
    floor.receiveShadow = true;
    scene.add(floor);
  }

  // Woven area rugs for grounded realism
  const rugMat = new THREE.MeshStandardMaterial({ map: textures.rug, roughness: 0.96 });
  const livingRug = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 2.8), rugMat);
  livingRug.rotation.x = -Math.PI / 2;
  livingRug.position.set(-5.0, 0.025, 2.85);
  livingRug.receiveShadow = true;
  scene.add(livingRug);

  const hallRunner = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 8.6), rugMat);
  hallRunner.rotation.x = -Math.PI / 2;
  hallRunner.position.set(0.0, 0.025, 0.1);
  hallRunner.receiveShadow = true;
  scene.add(hallRunner);

  // Ceiling + exposed wooden beams
  const ceilMat = new THREE.MeshStandardMaterial({ map: textures.ceiling, roughness: 0.92 });
  const ceil = makeBox(HOUSE_MAX_X - HOUSE_MIN_X + 0.8, 0.26, HOUSE_MAX_Z - HOUSE_MIN_Z + 0.8, ceilMat, true, true);
  ceil.position.set(0, WALL_HEIGHT + 0.13, 0);
  scene.add(ceil);

  const beamMat = new THREE.MeshStandardMaterial({ color: 0x241913, roughness: 0.85 });
  for (let bz = -4.2; bz <= 4.4; bz += 2.8) {
    const beam = makeBox(HOUSE_MAX_X - HOUSE_MIN_X, 0.18, 0.22, beamMat, false, true);
    beam.position.set(0, WALL_HEIGHT - 0.09, bz);
    scene.add(beam);
  }

  const roofMat = new THREE.MeshStandardMaterial({ color: 0x1b1c22, roughness: 0.72 });
  const roofMid = makeBox(HOUSE_MAX_X - HOUSE_MIN_X + 1.4, 1.3, HOUSE_MAX_Z - HOUSE_MIN_Z - 1.2, roofMat, false, false);
  roofMid.position.set(0, WALL_HEIGHT + 0.9, 0);
  scene.add(roofMid);

  // Porch deck + awning + railings
  const porchMat = new THREE.MeshStandardMaterial({
    map: textures.floorWood,
    bumpMap: textures.floorWoodBump,
    bumpScale: 0.04,
    color: 0x453124,
    roughness: 0.45, // damp porch wood
  });
  const porch = makeBox(9.0, 0.22, 3.2, porchMat, false, true);
  porch.position.set(0, -0.05, 7.6);
  scene.add(porch);

  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xd4d0c8, roughness: 0.65 });
  for (const px of [-4.2, -1.6, 1.6, 4.2]) {
    const p = makeBox(0.24, 3.1, 0.24, pillarMat);
    p.position.set(px, 1.55, 8.95);
    scene.add(p);
  }
  const railL = makeBox(2.5, 0.1, 0.1, pillarMat); railL.position.set(-2.9, 0.95, 8.95);
  const railR = makeBox(2.5, 0.1, 0.1, pillarMat); railR.position.set(2.9, 0.95, 8.95);
  scene.add(railL, railR);
  const awning = makeBox(9.2, 0.25, 3.4, roofMat, true, true);
  awning.position.set(0, 3.15, 7.65);
  scene.add(awning);

  // Walls with PBR bump maps + baseboards
  const wallExtMat = new THREE.MeshStandardMaterial({
    map: textures.wallExterior,
    bumpMap: textures.wallExteriorBump,
    bumpScale: 0.045,
    roughness: 0.72,
  });
  const wallIntMat = new THREE.MeshStandardMaterial({
    map: textures.wallInterior,
    bumpMap: textures.wallInteriorBump,
    bumpScale: 0.03,
    roughness: 0.86,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x241c17, roughness: 0.68 });

  for (let i = 0; i < WALL_SEGMENTS.length; i++) {
    const w = WALL_SEGMENTS[i];
    if (w.kind === 'doorBlock') continue;
    const sx = w.maxX - w.minX;
    const sz = w.maxZ - w.minZ;
    const mat = w.kind === 'ext' ? wallExtMat : w.kind === 'sill' ? trimMat : wallIntMat;
    const mesh = makeBox(sx, w.h, sz, mat, true, true);
    mesh.position.set((w.minX + w.maxX) * 0.5, w.h * 0.5, (w.minZ + w.maxZ) * 0.5);
    scene.add(mesh);

    if (w.kind === 'int' || w.kind === 'ext') {
      const baseTrim = makeBox(sx + 0.04, 0.16, sz + 0.04, trimMat, false, true);
      baseTrim.position.set((w.minX + w.maxX) * 0.5, 0.08, (w.minZ + w.maxZ) * 0.5);
      scene.add(baseTrim);
    }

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

  // Subtle framed wall art in Hallway & Living Room
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x2a1f16, roughness: 0.65 });
  const canvasMat = new THREE.MeshStandardMaterial({ color: 0x2f3b4a, roughness: 0.9 });
  const art1 = makeBox(0.06, 0.78, 1.05, frameMat, false, true);
  art1.position.set(-1.84, 1.85, -0.1);
  const art1Inner = makeBox(0.07, 0.64, 0.9, canvasMat, false, false);
  art1Inner.position.set(-1.84, 1.85, -0.1);
  scene.add(art1, art1Inner);

  // Static built-in fixtures
  for (let i = 0; i < STATIC_FURNITURE.length; i++) {
    const f = STATIC_FURNITURE[i];
    const mat = new THREE.MeshStandardMaterial({
      color: f.color,
      roughness: f.id === 'fridge' ? 0.28 : 0.72,
      metalness: f.id === 'fridge' ? 0.45 : 0.08,
    });
    const mesh = makeBox(f.w, f.h, f.d, mat, true, true);
    mesh.position.set(f.x, f.h * 0.5, f.z);
    scene.add(mesh);

    if (f.id === 'bed') {
      const pillow = makeBox(1.8, 0.22, 0.55, new THREE.MeshStandardMaterial({ color: 0xe6e4de, roughness: 0.9 }));
      pillow.position.set(f.x, f.h + 0.11, f.z + 0.62);
      const headboard = makeBox(f.w, 0.75, 0.14, new THREE.MeshStandardMaterial({ color: 0x3b2619, roughness: 0.7 }));
      headboard.position.set(f.x, f.h + 0.35, f.z + f.d * 0.5 - 0.07);
      scene.add(pillow, headboard);
    } else if (f.id === 'clock') {
      const face = makeBox(0.42, 0.42, 0.06, new THREE.MeshStandardMaterial({ color: 0xe8ddc2, emissive: 0x2a2012 }));
      face.position.set(f.x, 1.92, f.z + 0.23);
      scene.add(face);
    }
  }

  // Yard fence & trees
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
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x152219, roughness: 0.92 });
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
  const doorMat = new THREE.MeshStandardMaterial({ map: textures.woodDoor, bumpMap: textures.woodDoorBump, bumpScale: 0.04, roughness: 0.68 });
  const boardMat = new THREE.MeshStandardMaterial({ map: textures.woodBoard, roughness: 0.85 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x5c6470, metalness: 0.72, roughness: 0.32 });
  const shutterMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.8 });
  const mullionMat = new THREE.MeshStandardMaterial({ color: 0x1e1814, roughness: 0.75 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x8cb8d8, transparent: true, opacity: 0.28, roughness: 0.08, metalness: 0.2 });
  const crackMat = new THREE.MeshBasicMaterial({ map: textures.crackedGlass, transparent: true, opacity: 0.92, side: THREE.DoubleSide });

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
      const mV = makeBox(0.06, 1.68, 0.09, mullionMat, false, false); mV.position.set(0, 1.84, 0);
      const mH = makeBox(1.78, 0.06, 0.09, mullionMat, false, false); mH.position.set(0, 1.84, 0);
      group.add(glass, mV, mH);
      crackMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.6), crackMat);
      crackMesh.position.set(0, 1.84, -0.05);
      crackMesh.rotation.y = Math.PI;
      crackMesh.visible = false;
      group.add(crackMesh);
      shutterL = makeBox(0.9, 1.72, 0.1, shutterMat); shutterL.position.set(-1.32, 1.84, -0.11);
      shutterR = makeBox(0.9, 1.72, 0.1, shutterMat); shutterR.position.set(1.32, 1.84, -0.11);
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
      const frame = makeBox(1.8, 0.14, 1.5, metalMat); frame.position.y = 0.07;
      const lid = makeBox(1.62, 0.12, 1.32, doorMat); lid.position.y = 0.16;
      group.add(frame, lid);
      lockMesh = makeBox(0.32, 0.16, 0.28, metalMat); lockMesh.position.set(0, 0.24, 0.52); group.add(lockMesh);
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
      const box = makeBox(0.86, 1.08, 0.24, metalMat); box.position.y = 1.48; group.add(box);
      breakerLever = makeBox(0.16, 0.42, 0.14, new THREE.MeshStandardMaterial({ color: 0xe63946 }));
      breakerLever.position.set(0, 1.48, 0.18); group.add(breakerLever);
      statusLed = makeBox(0.16, 0.16, 0.08, new THREE.MeshBasicMaterial({ color: 0x34c759 }), false, false);
      statusLed.position.set(0, 1.88, 0.14); group.add(statusLed);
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

export function buildPickupMeshes(scene, pickups) {
  const handles = [];
  for (let i = 0; i < pickups.length; i++) {
    const p = pickups[i];
    const group = new THREE.Group();
    group.position.set(p.x, 0.92, p.z);

    let mainColor = 0xfacc15;
    let emissiveColor = 0x713f12;
    if (p.kind === 1) { // Hammer & Nails
      mainColor = 0xfb923c;
      emissiveColor = 0x7c2d12;
      const handle = makeBox(0.08, 0.42, 0.08, new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.72 }));
      const head = makeBox(0.28, 0.12, 0.12, new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.7, roughness: 0.35, emissive: emissiveColor, emissiveIntensity: 0.55 }));
      head.position.y = 0.2;
      group.add(handle, head);
    } else if (p.kind === 2) { // Boarding Planks
      mainColor = 0xc69c6d;
      emissiveColor = 0x5c3d1e;
      const pMat = new THREE.MeshStandardMaterial({ color: mainColor, roughness: 0.78, emissive: emissiveColor, emissiveIntensity: 0.45 });
      const b1 = makeBox(0.58, 0.08, 0.18, pMat); b1.position.y = -0.06;
      const b2 = makeBox(0.58, 0.08, 0.18, pMat); b2.position.set(0.05, 0.03, 0.03); b2.rotation.y = 0.25;
      group.add(b1, b2);
    } else if (p.kind === 3) { // Home-Defense Gun
      mainColor = 0xef4444;
      emissiveColor = 0x7f1d1d;
      const stock = makeBox(0.1, 0.12, 0.36, new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.7 }));
      stock.position.z = -0.18;
      const barrel = makeBox(0.08, 0.08, 0.48, new THREE.MeshStandardMaterial({ color: 0x22262e, metalness: 0.85, roughness: 0.28, emissive: emissiveColor, emissiveIntensity: 0.6 }));
      barrel.position.set(0, 0.04, 0.18);
      group.add(stock, barrel);
    } else if (p.kind === 4) { // Shells / Ammo
      mainColor = 0xf87171;
      emissiveColor = 0x7f1d1d;
      const box = makeBox(0.28, 0.2, 0.22, new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.55, emissive: emissiveColor, emissiveIntensity: 0.6 }));
      const stripe = makeBox(0.29, 0.05, 0.23, new THREE.MeshStandardMaterial({ color: 0xfde047 }), false, false);
      group.add(box, stripe);
    } else if (p.kind === PICKUP_KEY) { // Room Key (deadlocks ALL doors of that room)
      mainColor = ROOM_KEY_COLORS[p.roomKey] || 0xfde047;
      emissiveColor = mainColor;
      const kMat = new THREE.MeshStandardMaterial({ color: mainColor, metalness: 0.78, roughness: 0.25, emissive: emissiveColor, emissiveIntensity: 0.6 });
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 8, 16), kMat);
      bow.position.set(0, 0.14, 0);
      const shaft = makeBox(0.05, 0.3, 0.04, kMat);
      shaft.position.set(0, -0.06, 0);
      const tooth1 = makeBox(0.1, 0.04, 0.04, kMat);
      tooth1.position.set(0.06, -0.14, 0);
      const tooth2 = makeBox(0.08, 0.04, 0.04, kMat);
      tooth2.position.set(0.05, -0.07, 0);
      group.add(bow, shaft, tooth1, tooth2);
    } else { // Batteries
      const batMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.3, roughness: 0.4, emissive: emissiveColor, emissiveIntensity: 0.65 });
      const body = makeBox(0.22, 0.28, 0.18, batMat);
      const cap = makeBox(0.12, 0.06, 0.12, new THREE.MeshStandardMaterial({ color: 0xe5e7eb, metalness: 0.8 }), false, false);
      cap.position.y = 0.17;
      group.add(body, cap);
    }

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.38, 18),
      new THREE.MeshBasicMaterial({ color: mainColor, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.84;
    group.add(halo);

    scene.add(group);
    handles.push({ id: p.id, group, baseY: 0.92, halo });
  }
  return handles;
}

export function buildChoreMarkers(scene, chores) {
  const handles = [];
  for (let i = 0; i < chores.length; i++) {
    const c = chores[i];
    const group = new THREE.Group();
    group.position.set(c.x, 0.04, c.z);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.36, 0.52, 20),
      new THREE.MeshBasicMaterial({ color: 0xffe066, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
    );
    ring.rotation.x = -Math.PI / 2;
    group.add(ring);

    const diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 0),
      new THREE.MeshBasicMaterial({ color: 0xffd166 })
    );
    diamond.position.y = 1.25;
    group.add(diamond);

    // Cardboard late-night delivery box at the front door chore
    let box = null;
    if (c.key === 'delivery') {
      box = makeBox(0.56, 0.38, 0.44, new THREE.MeshStandardMaterial({ color: 0xb6895b, roughness: 0.9 }));
      box.position.y = 0.19;
      group.add(box);
    }

    scene.add(group);
    handles.push({ id: c.id, key: c.key, group, ring, diamond, box });
  }
  return handles;
}

export function buildCeilingHatchMesh(scene, hatch) {
  const group = new THREE.Group();
  group.position.set(hatch.x, hatch.y, hatch.z);

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.72 });
  const panelMat = new THREE.MeshStandardMaterial({ color: 0x563c28, roughness: 0.78 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.85, roughness: 0.3 });

  const frame = makeBox(hatch.w + 0.16, 0.14, hatch.d + 0.16, frameMat);
  const panel = makeBox(hatch.w - 0.04, 0.08, hatch.d - 0.04, panelMat);
  panel.position.y = -0.05;
  group.add(frame, panel);

  // Pull ring hanging slightly below attic door
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 8, 16), metalMat);
  ring.position.set(0, -0.22, hatch.d * 0.25);
  ring.rotation.x = Math.PI * 0.5;
  group.add(ring);

  // 3 glowing lock bolts (L=0, C=1, R=2)
  const bolts = [];
  const xs = [-0.42, 0.0, 0.42];
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xc084fc });
    const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.18), mat);
    bolt.position.set(xs[i], -0.13, -0.15);
    group.add(bolt);
    bolts.push(bolt);
  }

  scene.add(group);
  return { group, bolts };
}

export function buildInteriorDoorMeshes(scene, interiorDoors, textures) {
  const handles = [];
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x261a12, roughness: 0.8 });
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x5c3d28,
    map: textures.woodBoard,
    bumpMap: textures.woodDoorBump,
    bumpScale: 0.025,
    roughness: 0.68,
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.85, roughness: 0.28 });

  for (let i = 0; i < interiorDoors.length; i++) {
    const d = interiorDoors[i];
    const group = new THREE.Group();
    group.position.set(d.x, 0, d.z);
    if (d.axis === 'z') {
      group.rotation.y = Math.PI * 0.5;
    }

    const doorH = 2.45;
    const header = makeBox(d.width + 0.16, WALL_HEIGHT - doorH, 0.32, frameMat);
    header.position.y = doorH + (WALL_HEIGHT - doorH) * 0.5;
    const jambL = makeBox(0.12, doorH, 0.32, frameMat);
    jambL.position.set(-d.width * 0.5, doorH * 0.5, 0);
    const jambR = jambL.clone();
    jambR.position.x = d.width * 0.5;
    group.add(header, jambL, jambR);

    // Hinged door leaf pivot at left edge
    const pivot = new THREE.Group();
    pivot.position.set(-d.width * 0.5 + 0.06, 0, 0);
    const leafW = d.width - 0.12;
    const leaf = makeBox(leafW, doorH - 0.04, 0.1, leafMat);
    leaf.position.set(leafW * 0.5, (doorH - 0.04) * 0.5, 0);
    const handleF = makeBox(0.12, 0.06, 0.18, brassMat, false, false);
    handleF.position.set(leafW - 0.2, 1.05, 0);
    const bolt = makeBox(0.22, 0.08, 0.15, new THREE.MeshStandardMaterial({ color: 0x34c759, metalness: 0.6 }), false, false);
    bolt.position.set(leafW - 0.24, 1.32, 0);
    pivot.add(leaf, handleF, bolt);
    group.add(pivot);

    // Status LED on doorway header showing open/closed/deadlocked state
    const ledColor = ROOM_KEY_COLORS[d.roomId] || 0xfacc15;
    const statusLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.09, 0.36),
      new THREE.MeshBasicMaterial({ color: ledColor })
    );
    statusLed.position.set(0, doorH + 0.16, 0);
    group.add(statusLed);

    scene.add(group);
    handles.push({ id: d.id, group, pivot, bolt, statusLed, hingeDir: d.hingeDir || 1 });
  }
  return handles;
}

// Procedural 3D Floating Serpent (MONSTER_SERPENT):
// Long undulating segmented body hovering mid-air with an eerie pale human-ish face & trailing shadow tendrils.
export function buildSerpentRig() {
  const root = new THREE.Group();

  const paleFaceMat = new THREE.MeshStandardMaterial({
    color: 0xe9e6df,
    emissive: 0x2a2f3d,
    emissiveIntensity: 0.42,
    roughness: 0.38,
  });
  const hollowMat = new THREE.MeshBasicMaterial({ color: 0x050609 });
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x161a22,
    emissive: 0x0c1018,
    emissiveIntensity: 0.3,
    roughness: 0.42,
    metalness: 0.18,
  });
  const ribMat = new THREE.MeshStandardMaterial({
    color: 0x3b4252,
    roughness: 0.55,
  });
  const tendrilMat = new THREE.MeshBasicMaterial({
    color: 0x090b10,
    transparent: true,
    opacity: 0.72,
  });

  // Pale human-ish staring head/face hovering at eye height
  const head = new THREE.Group();
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 14), paleFaceMat);
  skull.scale.set(0.88, 1.18, 0.78);
  head.add(skull);

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), hollowMat);
  eyeL.position.set(-0.1, 0.06, 0.22);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.1;

  const glintL = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  glintL.position.set(-0.095, 0.075, 0.275);
  const glintR = glintL.clone();
  glintR.position.x = 0.105;

  const mouth = makeBox(0.16, 0.028, 0.04, hollowMat, false, false);
  mouth.position.set(0, -0.14, 0.23);

  const jawHood = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.48, 10), bodyMat);
  jawHood.rotation.x = Math.PI;
  jawHood.position.set(0, -0.22, -0.05);

  const faceGlow = new THREE.PointLight(0xd2e2ff, 1.6, 4.2);
  faceGlow.position.set(0, 0.05, 0.55);

  head.add(eyeL, eyeR, glintL, glintR, mouth, jawHood, faceGlow);
  root.add(head);

  // 10 undulating trailing body segments
  const segments = [];
  for (let i = 0; i < 10; i++) {
    const t = (i + 1) / 10;
    const radius = 0.24 * (1 - t * 0.65);
    const segGroup = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 10), bodyMat);
    core.scale.set(1.0, 0.85, 1.55);
    segGroup.add(core);
    if (i % 2 === 0) {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.92, radius * 0.16, 6, 10), ribMat);
      collar.rotation.x = Math.PI * 0.5;
      segGroup.add(collar);
    }
    segGroup.position.set(0, -t * 0.22, -(i + 1) * 0.42);
    root.add(segGroup);
    segments.push(segGroup);
  }

  // Trailing dark shadow tendrils
  const tendrils = [];
  for (let i = 0; i < 4; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const td = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.95, 6), tendrilMat);
    td.rotation.x = -Math.PI * 0.5;
    td.position.set(side * (0.2 + Math.floor(i / 2) * 0.14), -0.15 - Math.floor(i / 2) * 0.16, -0.55 - i * 0.25);
    root.add(td);
    tendrils.push(td);
  }

  // Dummy pivots so shared renderer rig helpers remain safe
  const dummy = new THREE.Group();
  return {
    root,
    head,
    segments,
    tendrils,
    leftArmPivot: dummy,
    rightArmPivot: dummy,
    leftLegPivot: dummy,
    rightLegPivot: dummy,
    faceY: 1.55,
    isSerpent: true,
  };
}

export function buildPhoneOutletMeshes(scene, outlets) {
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 });
  const slotMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  const ledMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  for (let i = 0; i < outlets.length; i++) {
    const o = outlets[i];
    const group = new THREE.Group();
    group.position.set(o.x, 0.85, o.z);
    const plate = makeBox(0.22, 0.28, 0.06, plateMat, false, false);
    const s1 = makeBox(0.06, 0.06, 0.08, slotMat, false, false);
    s1.position.set(-0.04, 0, 0);
    const s2 = s1.clone();
    s2.position.x = 0.04;
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), ledMat);
    led.position.set(0, 0.18, 0.03);
    group.add(plate, s1, s2, led);
    scene.add(group);
  }
}
