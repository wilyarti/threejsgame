// Main entry point for "DON'T LET THEM IN" (Don't Open the Door).
// Fixed-timestep loop connecting flat state, input, simulation, Web Audio, Three.js, minimap, and HUD.

import {
  FIXED_DT,
  MAX_FRAME_DT,
  PHASE_TITLE,
  PHASE_PLAYING,
  PHASE_CHORES,
  PHASE_DELIVERY,
  PHASE_DISHES,
  PHASE_PREP,
  PHASE_NIGHT_CLEAR,
  PHASE_WIN,
  PHASE_LOSE,
  ENTRY_BREAKER,
  ENTRY_HATCH,
  CEILING_HATCH_RANGE,
  AUDIO_KEYPAD_BEEP,
} from './constants.js';
import {
  createGameState,
  createInputState,
  resetForNight,
  getClockLabel,
  isEntrySecured,
  getActiveMimicCount,
  hasKeyForInteriorDoor,
  pushAudioEvent,
} from './state.js';
import {
  stepSimulation,
  getInteractPrompt,
  startNextNight,
  skipChoresPhase,
  skipPrepPhase,
  submitKeypadCode,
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
const choresTitle = document.getElementById('chores-title');
const choresList = document.getElementById('chores-list');
const btnSkipChores = document.getElementById('btn-skip-chores');
const phoneAlert = document.getElementById('phone-alert');
const phoneSender = document.getElementById('phone-sender');
const phoneText = document.getElementById('phone-text');
const phoneOverlay = document.getElementById('phone-overlay');
const phoneThread = document.getElementById('phone-thread');
const btnPhone = document.getElementById('btn-phone');
const btnPhoneClose = document.getElementById('btn-phone-close');
const prepBanner = document.getElementById('prep-banner');
const prepText = document.getElementById('prep-text');
const btnSkipPrep = document.getElementById('btn-skip-prep');
const invBattery = document.getElementById('inv-battery');
const invHammer = document.getElementById('inv-hammer');
const invPlanks = document.getElementById('inv-planks');
const invGun = document.getElementById('inv-gun');
const invKeyLiv = document.getElementById('inv-key-liv');
const invKeyKit = document.getElementById('inv-key-kit');
const invKeyBed = document.getElementById('inv-key-bed');
const invKeyUtil = document.getElementById('inv-key-util');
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
const tiredTag = document.getElementById('hud-tired');
const keypadOverlay = document.getElementById('keypad-overlay');
const keypadDisplay = document.getElementById('keypad-display');
const btnKeypadClose = document.getElementById('btn-keypad-close');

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
    state.phase = PHASE_DELIVERY;
    state.statusMessage = 'Open Phone [P] to read Mum’s SMS & the 4-digit Front Door code.';
    state.statusMessageTimer = 7.5;
  } else {
    state.phase = PHASE_PREP;
    state.prepActive = true;
    state.prepTimer = state.prepDuration;
    state.statusMessage = `NIGHT ${nightNumber} — 60s LOCKDOWN! Grab keys & supplies!`;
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

function togglePhone() {
  if (state.phase === PHASE_TITLE || state.phase === PHASE_LOSE || state.phase === PHASE_WIN) return;
  state.phoneOpen = !state.phoneOpen;
  if (state.phoneOpen && document.pointerLockElement) {
    document.exitPointerLock();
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

function handleKeypadDigit(key) {
  if (!state.keypadOpen) return;
  if (key === 'CLR') {
    state.keypadInput = '';
    pushAudioEvent(state, AUDIO_KEYPAD_BEEP, 0, 0.35, 0.85);
    return;
  }
  if (key === 'OK') {
    submitKeypadCode(state, state.keypadInput);
    return;
  }
  if (/^[0-9]$/.test(key) && state.keypadInput.length < 4) {
    state.keypadInput += key;
    pushAudioEvent(state, AUDIO_KEYPAD_BEEP, 0, 0.4, 0.95 + state.keypadInput.length * 0.06);
    if (state.keypadInput.length === 4) {
      submitKeypadCode(state, state.keypadInput);
    }
  }
}

keypadOverlay.querySelectorAll('button[data-key]').forEach((btn) => {
  btn.addEventListener('click', () => handleKeypadDigit(btn.dataset.key));
});
btnKeypadClose.addEventListener('click', () => {
  state.keypadOpen = false;
  state.keypadInput = '';
});
btnPhone.addEventListener('click', togglePhone);
btnPhoneClose.addEventListener('click', () => {
  state.phoneOpen = false;
});
window.addEventListener('keydown', (e) => {
  if (state.phoneOpen && e.key === 'Escape') {
    state.phoneOpen = false;
    return;
  }
  if (!state.keypadOpen) return;
  if (e.key >= '0' && e.key <= '9') {
    e.preventDefault();
    handleKeypadDigit(e.key);
  } else if (e.key === 'Backspace') {
    e.preventDefault();
    state.keypadInput = state.keypadInput.slice(0, -1);
  } else if (e.key === 'Enter') {
    e.preventDefault();
    submitKeypadCode(state, state.keypadInput);
  } else if (e.key === 'Escape') {
    state.keypadOpen = false;
    state.keypadInput = '';
  }
});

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
  onTogglePhone: togglePhone,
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

  const isOpening = state.phase === PHASE_DELIVERY || state.phase === PHASE_DISHES || state.phase === PHASE_CHORES;
  const isInWorld = state.phase === PHASE_PLAYING || isOpening || state.phase === PHASE_PREP;
  const player = state.players[state.localPlayerId];
  nightBadgeEl.textContent = state.nightNumber > state.maxStoryNights
    ? `ENDLESS NIGHT ${state.nightNumber}`
    : `NIGHT ${state.nightNumber} / ${state.maxStoryNights}`;
  clockEl.textContent = getClockLabel(
    state.nightProgress,
    state.prepActive || state.phase === PHASE_PREP,
    state.prepTimer,
    state.prepDuration,
    isOpening
  );
  roomEl.textContent = player.roomName;
  integrityEl.textContent = `${Math.round(state.houseIntegrity)}%`;
  mimicsEl.textContent = `${getActiveMimicCount(state)}/5`;

  let securedCount = 0;
  for (let i = 0; i < 7; i++) {
    if (isEntrySecured(state.entryPoints[i])) securedCount++;
  }
  securedEl.textContent = `${securedCount}/7`;

  // Inventory & Room Key badges
  const inv = state.inventory;
  invBattery.textContent = `🔋 ${Math.round(player.battery)}%`;
  invBattery.className = player.battery > 20 ? 'inv-pill' : 'inv-pill inv-missing';
  invHammer.textContent = inv.hasHammer ? `🔨 ${inv.nails} nails` : '🔨 —';
  invHammer.className = inv.hasHammer ? 'inv-pill' : 'inv-pill inv-missing';
  invPlanks.textContent = `🪵 ${inv.planks}`;
  invPlanks.className = inv.planks > 0 ? 'inv-pill' : 'inv-pill inv-missing';
  invGun.textContent = inv.hasGun ? `🔫 ${inv.ammo} [X]` : '🔫 —';
  invGun.className = inv.hasGun ? 'inv-pill' : 'inv-pill inv-missing';

  invKeyLiv.className = inv.keys.living ? 'inv-pill key-liv' : 'inv-pill inv-missing key-liv';
  invKeyKit.className = inv.keys.kitchen ? 'inv-pill key-kit' : 'inv-pill inv-missing key-kit';
  invKeyBed.className = inv.keys.bedroom ? 'inv-pill key-bed' : 'inv-pill inv-missing key-bed';
  invKeyUtil.className = inv.keys.utility ? 'inv-pill key-util' : 'inv-pill inv-missing key-util';

  batteryBar.style.width = `${Math.round(player.battery)}%`;
  staminaBar.style.width = `${Math.min(100, Math.round(player.stamina))}%`;
  if (tiredTag) tiredTag.classList.toggle('hidden', !player.tired);

  // Toggleable Phone UI [P]
  phoneOverlay.classList.toggle('hidden', !state.phoneOpen);
  if (state.phoneOpen) {
    phoneThread.innerHTML = state.phoneMessages
      .map((msg) => {
        const urgent = msg.text.includes('LOCK THE DOORS');
        return `<div class="sms-bubble${urgent ? ' urgent' : ''}"><div class="sms-meta"><span>${msg.sender}</span><span>${msg.time}</span></div><div class="sms-body">${msg.text}</div></div>`;
      })
      .join('');
  }

  keypadOverlay.classList.toggle('hidden', !state.keypadOpen);
  if (state.keypadOpen) {
    if (document.pointerLockElement) document.exitPointerLock();
    const padded = (state.keypadInput + '____').slice(0, 4).split('').join(' ');
    keypadDisplay.textContent = padded;
    keypadDisplay.classList.toggle('error', state.keypadErrorTimer > 0);
  }
  sanityBar.style.width = `${Math.round(player.sanity)}%`;
  threatBar.style.width = `${Math.round(state.threatLevel * 100)}%`;

  powerBadge.textContent = state.powerOn ? 'POWER ON' : 'POWER OUT';
  powerBadge.className = state.powerOn ? 'badge badge-ok' : 'badge badge-danger';

  // Opening Sequence Checklist (Delivery -> Dishes)
  if (isOpening) {
    choresPanel.classList.remove('hidden');
    if (choresTitle) {
      choresTitle.textContent = state.phase === PHASE_DELIVERY ? 'STEP 1: DELIVERY' : 'STEP 2: DISHES';
    }
    choresList.innerHTML = state.chores
      .map((c) => {
        const active = (state.phase === PHASE_DELIVERY && c.key === 'delivery') || (state.phase === PHASE_DISHES && c.key === 'dishes');
        return `<li class="${c.completed ? 'done' : ''}">${c.completed ? '✓' : active ? '▸' : '○'} ${c.label} <span style="opacity:.6">(${c.room})</span></li>`;
      })
      .join('');
  } else {
    choresPanel.classList.add('hidden');
  }

  // Urgent SMS notification toast
  if (state.phoneAlert && state.phoneAlert.active) {
    phoneSender.textContent = state.phoneAlert.sender;
    phoneText.textContent = state.phoneAlert.text;
    phoneAlert.classList.remove('hidden');
  } else {
    phoneAlert.classList.add('hidden');
  }

  // Prominent 60s Lockdown Countdown Banner
  if (state.phase === PHASE_PREP || (state.phase === PHASE_PLAYING && state.prepActive)) {
    prepText.innerHTML = `LOCKDOWN — Storm hits in <strong>${formatCountdown(state.prepTimer)}</strong>`;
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
  const lookIntDoorId = player.lookingAtInteriorDoorId;
  const grabbedId = player.grabbedFurnitureId;
  const lookFurnId = player.lookingAtFurnitureId;
  const lookChoreId = player.lookingAtChoreId;
  const lookPickupId = player.lookingAtPickupId;

  const ch = state.ceilingHatch;
  const nearHatch = ch && !ch.locked && Math.hypot(player.x - ch.x, player.z - ch.z) < CEILING_HATCH_RANGE && player.pitch > 0.35;
  if (isInWorld && grabbedId >= 0) {
    const f = state.furniture[grabbedId];
    pleaText.classList.add('hidden');
    interactText.textContent = `[G] Drop ${f.label} (${f.weightClass}) • [Z]/[C] Rotate • [T] Stack`;
    interactFill.style.width = '0%';
    interactPrompt.classList.remove('hidden');
  } else if (isInWorld && lookChoreId >= 0) {
    const c = state.chores[lookChoreId];
    pleaText.classList.add('hidden');
    interactText.textContent = c.key === 'delivery' && !state.frontDoorUnlockedForDelivery
      ? 'Check Phone [P] for code & unlock Front Door keypad first'
      : `Hold [E] ${c.label}`;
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
    const extra = e.kind === ENTRY_BREAKER || isOpening
      ? ''
      : e.kind === ENTRY_HATCH
        ? ' • [O] Open'
        : ' • [Q] Peek • [O] Open';
    const furnHint = lookFurnId >= 0 ? ` • [G] Grab ${state.furniture[lookFurnId].label}` : '';
    interactText.textContent = getInteractPrompt(e, inv, state) + extra + furnHint;
    interactFill.style.width = `${Math.round(player.interactHoldProgress * 100)}%`;
    interactPrompt.classList.remove('hidden');
  } else if (isInWorld && lookIntDoorId >= 0) {
    const d = state.interiorDoors[lookIntDoorId];
    const hasKey = hasKeyForInteriorDoor(inv, d);
    pleaText.classList.add('hidden');
    if (d.deadlocked) {
      interactText.textContent = `${d.label} [DEADLOCKED] • ${hasKey ? '[K] Unlock Deadlock' : 'Need Room Key'}`;
    } else if (d.open) {
      interactText.textContent = `[E] Close ${d.label}`;
    } else {
      interactText.textContent = `[E] Open ${d.label} • ${hasKey ? '[K] Deadlock' : `Need ${d.roomId.toUpperCase()} Key to deadlock`}`;
    }
    interactFill.style.width = '0%';
    interactPrompt.classList.remove('hidden');
  } else if (isInWorld && nearHatch) {
    pleaText.classList.add('hidden');
    interactText.textContent = `Attic Hatch [${ch.noteText}] — Jump [Space] + [1] L • [2] C • [3] R (${ch.step}/3)`;
    interactFill.style.width = `${Math.round((ch.step / 3) * 100)}%`;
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
      `Mimic tricks resisted: ${state.tricksResisted} • Mimics trapped: ${state.mimicsTrappedCount} • Next: Night ${nextNum} (${nextActive}/5 mimics)`;
    nightOverlay.classList.remove('hidden');
    endOverlay.classList.add('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  } else if (state.phase === PHASE_WIN) {
    endTitle.textContent = 'ALL 5 NIGHTS SURVIVED';
    endTitle.className = 'end-win';
    endSubtitle.textContent = `6:00 AM. You kept them out. Tricks resisted: ${state.tricksResisted} • Mimics trapped: ${state.mimicsTrappedCount} • Scares endured: ${state.scareTelemetry.totalScaresTriggered}`;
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
