// Main entry point: fixed-timestep loop connecting flat state, input, simulation,
// procedural Web Audio, Three.js renderer, and lightweight DOM HUD.

import {
  FIXED_DT,
  MAX_FRAME_DT,
  PHASE_TITLE,
  PHASE_PLAYING,
  PHASE_WIN,
  PHASE_LOSE,
  ENTRY_BREAKER,
} from './constants.js';
import {
  createGameState,
  createInputState,
  resetGameState,
  getClockLabel,
  isEntrySecured,
} from './state.js';
import { stepSimulation, getInteractPrompt } from './simulation.js';
import { createRendererContext, renderScene } from './renderer.js';
import { createAudioEngine, unlockAudio, updateAudio } from './audio.js';
import { bindInputListeners, clearInputFrameDeltas } from './input.js';
import { createNetAdapter } from './netAdapter.js';

const canvas = document.getElementById('game-canvas');
const titleOverlay = document.getElementById('title-overlay');
const endOverlay = document.getElementById('end-overlay');
const endTitle = document.getElementById('end-title');
const endSubtitle = document.getElementById('end-subtitle');
const hud = document.getElementById('hud');
const clockEl = document.getElementById('hud-clock');
const roomEl = document.getElementById('hud-room');
const integrityEl = document.getElementById('hud-integrity');
const securedEl = document.getElementById('hud-secured');
const batteryBar = document.getElementById('bar-battery');
const staminaBar = document.getElementById('bar-stamina');
const sanityBar = document.getElementById('bar-sanity');
const threatBar = document.getElementById('bar-threat');
const powerBadge = document.getElementById('hud-power');
const statusToast = document.getElementById('status-toast');
const interactPrompt = document.getElementById('interact-prompt');
const interactText = document.getElementById('interact-text');
const interactFill = document.getElementById('interact-fill');
const scareFlash = document.getElementById('scare-flash');
const btnStart = document.getElementById('btn-start');
const btnRestart = document.getElementById('btn-restart');
const btnMute = document.getElementById('btn-mute');
const btnPhoto = document.getElementById('btn-photo');
const btnCam = document.getElementById('btn-cam');
const pointerHint = document.getElementById('pointer-hint');

const state = createGameState();
const input = createInputState();
const audio = createAudioEngine();
const net = createNetAdapter({ mode: 'local' });
const rendererCtx = createRendererContext(canvas, state);

function startGame() {
  unlockAudio(audio);
  resetGameState(state);
  state.phase = PHASE_PLAYING;
  titleOverlay.classList.add('hidden');
  endOverlay.classList.add('hidden');
  hud.classList.remove('hidden');
  try {
    if (canvas.requestPointerLock) {
      const p = canvas.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  } catch {
    // Fallback drag-to-look works automatically
  }
}

function toggleMute() {
  state.muted = !state.muted;
  btnMute.textContent = state.muted ? 'Sound: OFF [M]' : 'Sound: ON [M]';
}

function togglePhotosensitive() {
  state.photosensitiveMode = !state.photosensitiveMode;
  btnPhoto.textContent = state.photosensitiveMode ? 'Safe Flash: ON' : 'Safe Flash: OFF';
}

function toggleCamera() {
  input.cameraJustToggled = true;
}

btnStart.addEventListener('click', startGame);
btnRestart.addEventListener('click', startGame);
btnMute.addEventListener('click', toggleMute);
btnPhoto.addEventListener('click', togglePhotosensitive);
btnCam.addEventListener('click', toggleCamera);

bindInputListeners(canvas, input, {
  onUserGesture: () => unlockAudio(audio),
  onToggleMute: toggleMute,
  onRestart: () => {
    if (state.phase === PHASE_WIN || state.phase === PHASE_LOSE) startGame();
  },
});

function updateHUD() {
  if (state.phase === PHASE_TITLE) {
    hud.classList.add('hidden');
    titleOverlay.classList.remove('hidden');
    endOverlay.classList.add('hidden');
    return;
  }

  const player = state.players[state.localPlayerId];
  clockEl.textContent = getClockLabel(state.nightProgress);
  roomEl.textContent = player.roomName;
  integrityEl.textContent = `${Math.round(state.houseIntegrity)}%`;

  let securedCount = 0;
  for (let i = 0; i < 7; i++) {
    if (isEntrySecured(state.entryPoints[i])) securedCount++;
  }
  securedEl.textContent = `${securedCount}/7`;

  batteryBar.style.width = `${Math.round(player.battery)}%`;
  staminaBar.style.width = `${Math.round(player.stamina)}%`;
  sanityBar.style.width = `${Math.round(player.sanity)}%`;
  threatBar.style.width = `${Math.round(state.threatLevel * 100)}%`;

  powerBadge.textContent = state.powerOn ? 'POWER ON' : 'POWER OUT';
  powerBadge.className = state.powerOn ? 'badge badge-ok' : 'badge badge-danger';

  if (state.statusMessage) {
    statusToast.textContent = state.statusMessage;
    statusToast.classList.remove('hidden');
  } else {
    statusToast.classList.add('hidden');
  }

  const lookId = player.lookingAtEntryId;
  if (state.phase === PHASE_PLAYING && lookId >= 0) {
    const e = state.entryPoints[lookId];
    const peepSuffix = e.kind !== ENTRY_BREAKER && e.kind !== 2 ? ' • [Q] Peek' : '';
    interactText.textContent = getInteractPrompt(e) + peepSuffix;
    interactFill.style.width = `${Math.round(player.interactHoldProgress * 100)}%`;
    interactPrompt.classList.remove('hidden');
  } else {
    interactPrompt.classList.add('hidden');
  }

  pointerHint.classList.toggle('hidden', input.pointerLocked || state.phase !== PHASE_PLAYING);

  // Jump scare flash vignette
  if (state.scareState.flashAlpha > 0.02) {
    scareFlash.style.opacity = state.scareState.flashAlpha.toFixed(2);
  } else {
    scareFlash.style.opacity = '0';
  }

  if (state.phase === PHASE_WIN) {
    endTitle.textContent = '6:00 AM — YOU SURVIVED';
    endTitle.className = 'end-win';
    endSubtitle.textContent = `House Integrity: ${Math.round(state.houseIntegrity)}% • Scares Endured: ${state.scareTelemetry.totalScaresTriggered}`;
    endOverlay.classList.remove('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  } else if (state.phase === PHASE_LOSE) {
    endTitle.textContent = 'BREACHED';
    endTitle.className = 'end-lose';
    endSubtitle.textContent = `${state.loseReason} Survived until ${getClockLabel(state.nightProgress)}.`;
    endOverlay.classList.remove('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  }
}

// Fixed-timestep game loop (accumulator pattern)
let lastTime = performance.now();
let accumulator = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const frameDt = Math.min(MAX_FRAME_DT, Math.max(0, (now - lastTime) * 0.001));
  lastTime = now;
  accumulator += frameDt;

  while (accumulator >= FIXED_DT) {
    net.sendInput(state.localPlayerId, input);
    stepSimulation(state, input, FIXED_DT);
    clearInputFrameDeltas(input);
    accumulator -= FIXED_DT;
  }

  updateAudio(audio, state, frameDt);
  renderScene(rendererCtx, state, frameDt);
  updateHUD();
}

requestAnimationFrame(frame);
