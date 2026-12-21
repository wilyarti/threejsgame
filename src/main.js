// Main entry point for "DON'T LET THEM IN" (Don't Open the Door).
// Fixed-timestep loop connecting flat state, input, simulation, Web Audio, Three.js, minimap, and HUD.

import {
  FIXED_DT,
  MAX_FRAME_DT,
  PHASE_TITLE,
  PHASE_PLAYING,
  PHASE_CHORES,
  PHASE_PREP,
  PHASE_NIGHT_CLEAR,
  PHASE_WIN,
  PHASE_LOSE,
  ENTRY_BREAKER,
  ENTRY_HATCH,
} from './constants.js';
import {
  createGameState,
  createInputState,
  resetForNight,
  getClockLabel,
  isEntrySecured,
  getActiveMimicCount,
} from './state.js';
import {
  stepSimulation,
  getInteractPrompt,
  startNextNight,
  skipChoresPhase,
  skipPrepPhase,
} from './simulation.js';
import { createRendererContext, renderScene } from './renderer.js';
import { renderFloorPlanMinimap } from './minimap.js';
import { createAudioEngine, unlockAudio, updateAudio } from './audio.js';
import { bindInputListeners, clearInputFrameDeltas } from './input.js';
import { createNetAdapter } from './netAdapter.js';

const canvas = document.getElementById('game-canvas');
const minimapCanvas = document.getElementById('minimap-canvas');
const minimapPanel = document.getElementById('minimap-panel');
const choresPanel = document.getElementById('chores-panel');
const choresList = document.getElementById('chores-list');
const btnSkipChores = document.getElementById('btn-skip-chores');
const phoneAlert = document.getElementById('phone-alert');
const phoneSender = document.getElementById('phone-sender');
const phoneText = document.getElementById('phone-text');
const prepBanner = document.getElementById('prep-banner');
const prepText = document.getElementById('prep-text');
const btnSkipPrep = document.getElementById('btn-skip-prep');
const invBattery = document.getElementById('inv-battery');
const invHammer = document.getElementById('inv-hammer');
const invPlanks = document.getElementById('inv-planks');
const invGun = document.getElementById('inv-gun');
const titleOverlay = document.getElementById('title-overlay');
const nightOverlay = document.getElementById('night-overlay');
const nightClearTitle = document.getElementById('night-clear-title');
const nightClearStats = document.getElementById('night-clear-stats');
const btnNextNight = document.getElementById('btn-next-night');
const endOverlay = document.getElementById('end-overlay');
const endTitle = document.getElementById('end-title');
const endSubtitle = document.getElementById('end-subtitle');
const btnEndless = document.getElementById('btn-endless');
const hud = document.getElementById('hud');
const nightBadgeEl = document.getElementById('hud-night');
const clockEl = document.getElementById('hud-clock');
const roomEl = document.getElementById('hud-room');
const integrityEl = document.getElementById('hud-integrity');
const securedEl = document.getElementById('hud-secured');
const mimicsEl = document.getElementById('hud-mimics');
const batteryBar = document.getElementById('bar-battery');
const staminaBar = document.getElementById('bar-stamina');
const sanityBar = document.getElementById('bar-sanity');
const threatBar = document.getElementById('bar-threat');
const powerBadge = document.getElementById('hud-power');
const statusToast = document.getElementById('status-toast');
const interactPrompt = document.getElementById('interact-prompt');
const pleaText = document.getElementById('interact-plea');
const interactText = document.getElementById('interact-text');
const interactFill = document.getElementById('interact-fill');
const scareFlash = document.getElementById('scare-flash');
const btnStart = document.getElementById('btn-start');
const btnRestart = document.getElementById('btn-restart');
const btnMap = document.getElementById('btn-map');
const btnMute = document.getElementById('btn-mute');
const btnPhoto = document.getElementById('btn-photo');
const btnCam = document.getElementById('btn-cam');
const pointerHint = document.getElementById('pointer-hint');

const state = createGameState(Date.now() >>> 0, 1);
const input = createInputState();
const audio = createAudioEngine();
const net = createNetAdapter({ mode: 'local' });
const rendererCtx = createRendererContext(canvas, state);

function lockPointerSafe() {
  try {
    if (canvas.requestPointerLock) {
      const p = canvas.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  } catch {
    // Graceful drag-to-look fallback
  }
}

function startGame(nightNumber = 1) {
  unlockAudio(audio);
  resetForNight(state, nightNumber);
  if (nightNumber === 1) {
    state.phase = PHASE_CHORES;
    state.statusMessage = 'Finish Mum’s chores before bed. [Hold E]';
    state.statusMessageTimer = 4.0;
  } else {
    state.phase = PHASE_PREP;
    state.prepActive = true;
    state.prepTimer = state.prepDuration;
    state.statusMessage = `NIGHT ${nightNumber} — 60s LOCKDOWN! Scavenge & lock down!`;
    state.statusMessageTimer = 4.0;
  }
  titleOverlay.classList.add('hidden');
  nightOverlay.classList.add('hidden');
  endOverlay.classList.add('hidden');
  hud.classList.remove('hidden');
  lockPointerSafe();
}

function advanceNight() {
  if (state.phase !== PHASE_NIGHT_CLEAR && state.phase !== PHASE_WIN) return;
  unlockAudio(audio);
  startNextNight(state);
  nightOverlay.classList.add('hidden');
  endOverlay.classList.add('hidden');
  hud.classList.remove('hidden');
  lockPointerSafe();
}

function toggleMinimap() {
  state.minimapVisible = !state.minimapVisible;
  btnMap.textContent = state.minimapVisible ? 'Map [Tab]' : 'Map OFF [Tab]';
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

btnStart.addEventListener('click', () => startGame(1));
btnNextNight.addEventListener('click', advanceNight);
btnEndless.addEventListener('click', advanceNight);
btnRestart.addEventListener('click', () => startGame(1));
btnMap.addEventListener('click', toggleMinimap);
btnSkipChores.addEventListener('click', () => skipChoresPhase(state));
btnSkipPrep.addEventListener('click', () => skipPrepPhase(state));
btnMute.addEventListener('click', toggleMute);
btnPhoto.addEventListener('click', togglePhotosensitive);
btnCam.addEventListener('click', toggleCamera);

bindInputListeners(canvas, input, {
  onUserGesture: () => unlockAudio(audio),
  onToggleMute: toggleMute,
  onToggleMinimap: toggleMinimap,
  onRestart: () => {
    if (state.phase === PHASE_WIN || state.phase === PHASE_LOSE) startGame(1);
  },
  onNextNight: () => {
    if (state.phase === PHASE_NIGHT_CLEAR) advanceNight();
  },
});

function formatCountdown(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
}

function updateHUD() {
  if (state.phase === PHASE_TITLE) {
    hud.classList.add('hidden');
    titleOverlay.classList.remove('hidden');
    nightOverlay.classList.add('hidden');
    endOverlay.classList.add('hidden');
    return;
  }

  const isInWorld = state.phase === PHASE_PLAYING || state.phase === PHASE_CHORES || state.phase === PHASE_PREP;
  const player = state.players[state.localPlayerId];
  nightBadgeEl.textContent = state.nightNumber > state.maxStoryNights
    ? `ENDLESS NIGHT ${state.nightNumber}`
    : `NIGHT ${state.nightNumber} / ${state.maxStoryNights}`;
  clockEl.textContent = getClockLabel(
    state.nightProgress,
    state.prepActive || state.phase === PHASE_PREP,
    state.prepTimer,
    state.prepDuration,
    state.phase === PHASE_CHORES
  );
  roomEl.textContent = player.roomName;
  integrityEl.textContent = `${Math.round(state.houseIntegrity)}%`;
  mimicsEl.textContent = `${getActiveMimicCount(state)}/5`;

  let securedCount = 0;
  for (let i = 0; i < 7; i++) {
    if (isEntrySecured(state.entryPoints[i])) securedCount++;
  }
  securedEl.textContent = `${securedCount}/7`;

  // Inventory pills
  const inv = state.inventory;
  invBattery.textContent = `🔋 ${Math.round(player.battery)}%`;
  invBattery.className = player.battery > 20 ? 'inv-pill' : 'inv-pill inv-missing';
  invHammer.textContent = inv.hasHammer ? `🔨 ${inv.nails} nails` : '🔨 —';
  invHammer.className = inv.hasHammer ? 'inv-pill' : 'inv-pill inv-missing';
  invPlanks.textContent = `🪵 ${inv.planks}`;
  invPlanks.className = inv.planks > 0 ? 'inv-pill' : 'inv-pill inv-missing';
  invGun.textContent = inv.hasGun ? `🔫 ${inv.ammo} [X]` : '🔫 —';
  invGun.className = inv.hasGun ? 'inv-pill' : 'inv-pill inv-missing';

  batteryBar.style.width = `${Math.round(player.battery)}%`;
  staminaBar.style.width = `${Math.round(player.stamina)}%`;
  sanityBar.style.width = `${Math.round(player.sanity)}%`;
  threatBar.style.width = `${Math.round(state.threatLevel * 100)}%`;

  powerBadge.textContent = state.powerOn ? 'POWER ON' : 'POWER OUT';
  powerBadge.className = state.powerOn ? 'badge badge-ok' : 'badge badge-danger';

  // Mum's Chores Checklist
  if (state.phase === PHASE_CHORES) {
    choresPanel.classList.remove('hidden');
    choresList.innerHTML = state.chores
      .map((c) => `<li class="${c.completed ? 'done' : ''}">${c.completed ? '✓' : '○'} ${c.label} <span style="opacity:.6">(${c.room})</span></li>`)
      .join('');
  } else {
    choresPanel.classList.add('hidden');
  }

  // Urgent SMS notification overlay
  if (state.phoneAlert && state.phoneAlert.active) {
    phoneSender.textContent = state.phoneAlert.sender;
    phoneText.textContent = state.phoneAlert.text;
    phoneAlert.classList.remove('hidden');
  } else {
    phoneAlert.classList.add('hidden');
  }

  // 60s Lockdown Countdown Banner
  if (state.phase === PHASE_PREP || (state.phase === PHASE_PLAYING && state.prepActive)) {
    prepText.textContent = `LOCKDOWN — Storm hits in ${formatCountdown(state.prepTimer)}`;
    prepBanner.classList.remove('hidden');
  } else {
    prepBanner.classList.add('hidden');
  }

  if (state.statusMessage) {
    statusToast.textContent = state.statusMessage;
    statusToast.classList.remove('hidden');
  } else {
    statusToast.classList.add('hidden');
  }

  const lookId = player.lookingAtEntryId;
  const grabbedId = player.grabbedFurnitureId;
  const lookFurnId = player.lookingAtFurnitureId;
  const lookChoreId = player.lookingAtChoreId;
  const lookPickupId = player.lookingAtPickupId;

  if (isInWorld && grabbedId >= 0) {
    const f = state.furniture[grabbedId];
    pleaText.classList.add('hidden');
    interactText.textContent = `[G] Drop ${f.label} — slide against a door or window to barricade`;
    interactFill.style.width = '0%';
    interactPrompt.classList.remove('hidden');
  } else if (isInWorld && lookChoreId >= 0) {
    const c = state.chores[lookChoreId];
    pleaText.classList.add('hidden');
    interactText.textContent = `Hold [E] ${c.label}`;
    interactFill.style.width = `${Math.round(player.choreHoldProgress * 100)}%`;
    interactPrompt.classList.remove('hidden');
  } else if (isInWorld && lookPickupId >= 0) {
    const p = state.pickups[lookPickupId];
    pleaText.classList.add('hidden');
    interactText.textContent = `[E] Pick up ${p.label}`;
    interactFill.style.width = '0%';
    interactPrompt.classList.remove('hidden');
  } else if (isInWorld && lookId >= 0) {
    const e = state.entryPoints[lookId];
    if (e.mimicPleaActive && e.mimicPleaText) {
      pleaText.textContent = e.mimicRevealTimer > 0 && e.mimicTellText
        ? `"${e.mimicPleaText}" — [TELL: ${e.mimicTellText}]`
        : `"${e.mimicPleaText}"`;
      pleaText.classList.remove('hidden');
    } else {
      pleaText.classList.add('hidden');
    }
    const extra = e.kind === ENTRY_BREAKER || state.phase === PHASE_CHORES
      ? ''
      : e.kind === ENTRY_HATCH
        ? ' • [O] Open'
        : ' • [Q] Peek • [O] Open';
    const furnHint = lookFurnId >= 0 ? ` • [G] Grab ${state.furniture[lookFurnId].label}` : '';
    interactText.textContent = getInteractPrompt(e, inv) + extra + furnHint;
    interactFill.style.width = `${Math.round(player.interactHoldProgress * 100)}%`;
    interactPrompt.classList.remove('hidden');
  } else if (isInWorld && lookFurnId >= 0) {
    const f = state.furniture[lookFurnId];
    pleaText.classList.add('hidden');
    interactText.textContent = `[G] Grab ${f.label}`;
    interactFill.style.width = '0%';
    interactPrompt.classList.remove('hidden');
  } else {
    interactPrompt.classList.add('hidden');
    pleaText.classList.add('hidden');
  }

  const showMap = isInWorld && state.minimapVisible;
  minimapPanel.classList.toggle('hidden', !showMap);
  if (showMap) {
    renderFloorPlanMinimap(minimapCanvas, state);
  }

  pointerHint.classList.toggle('hidden', input.pointerLocked || !isInWorld);

  if (state.scareState.flashAlpha > 0.02) {
    scareFlash.style.opacity = state.scareState.flashAlpha.toFixed(2);
  } else {
    scareFlash.style.opacity = '0';
  }

  if (state.phase === PHASE_NIGHT_CLEAR) {
    nightClearTitle.textContent = `NIGHT ${state.nightNumber} SURVIVED — 6:00 AM`;
    const nextNum = state.nightNumber + 1;
    const nextActive = state.monsters.filter((m) => nextNum >= m.introNight).length;
    nightClearStats.textContent =
      `Mimic tricks resisted: ${state.tricksResisted} • House integrity: ${Math.round(state.houseIntegrity)}% • Next: Night ${nextNum} (${nextActive}/5 mimics active)`;
    nightOverlay.classList.remove('hidden');
    endOverlay.classList.add('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  } else if (state.phase === PHASE_WIN) {
    endTitle.textContent = 'ALL 5 NIGHTS SURVIVED';
    endTitle.className = 'end-win';
    endSubtitle.textContent = `6:00 AM. You kept them out. Tricks resisted: ${state.tricksResisted} • Scares endured: ${state.scareTelemetry.totalScaresTriggered}`;
    btnEndless.classList.remove('hidden');
    endOverlay.classList.remove('hidden');
    nightOverlay.classList.add('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  } else if (state.phase === PHASE_LOSE) {
    endTitle.textContent = "YOU LET THEM IN";
    endTitle.className = 'end-lose';
    endSubtitle.textContent = `${state.loseReason} Night ${state.nightNumber} ended at ${getClockLabel(state.nightProgress, state.prepActive, state.prepTimer, state.prepDuration)}.`;
    btnEndless.classList.add('hidden');
    endOverlay.classList.remove('hidden');
    nightOverlay.classList.add('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  }
}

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
