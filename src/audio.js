// 100% procedural Web Audio API sound engine for "DON'T LET THEM IN".
// Includes phone SMS vibrate/ping, chore chime, pickup clicks, gunshot boom, wood-scraping
// furniture drag, muffled storm rain, rolling thunder, doorbell, faster escalating clock tick,
// stereo knocks, and layered jump-scare stingers.

import {
  PHASE_PLAYING,
  PHASE_CHORES,
  PHASE_DELIVERY,
  PHASE_DISHES,
  PHASE_PREP,
  PHASE_FIRST_SIGNS,
  AUDIO_LOCK,
  AUDIO_BARRICADE,
  AUDIO_SHUTTER,
  AUDIO_BREAKER_TRIP,
  AUDIO_BREAKER_ON,
  AUDIO_KNOCK,
  AUDIO_SCRAPE,
  AUDIO_CREAK,
  AUDIO_FOOTSTEP,
  AUDIO_SCARE_STINGER,
  AUDIO_SCARE_SOFT,
  AUDIO_CLOWN_LAUGH,
  AUDIO_GLASS_CRACK,
  AUDIO_BREACH,
  AUDIO_WIN_DAWN,
  AUDIO_PEEP,
  AUDIO_DOORBELL,
  AUDIO_THUNDER,
  AUDIO_DOOR_CREAK_OPEN,
  AUDIO_FURNITURE_DRAG,
  AUDIO_PHONE_BUZZ,
  AUDIO_CHORE_DONE,
  AUDIO_PICKUP,
  AUDIO_GUNSHOT,
  AUDIO_GUN_EMPTY,
  AUDIO_KEYPAD_BEEP,
  AUDIO_KEYPAD_OK,
  AUDIO_KEYPAD_ERR,
  AUDIO_HATCH_CLATTER,
  AUDIO_DOOR_TOGGLE,
  AUDIO_DEADLOCK,
  AUDIO_ROOM_SEALED,
  AUDIO_MIMIC_ERUPT,
  AUDIO_WATER_RUN,
  AUDIO_HOUR_CHIME,
  AUDIO_SERPENT_HISS,
  AUDIO_SERPENT_STARE,
} from './constants.js';

export function createAudioEngine() {
  return {
    ctx: null,
    masterGain: null,
    windGain: null,
    rainGain: null,
    humGain: null,
    noiseBuffer: null,
    unlocked: false,
    tickAccum: 0,
    tickToggle: false,
  };
}

function makeNoiseBuffer(ctx, seconds = 2.0) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

export function unlockAudio(engine) {
  if (engine.unlocked && engine.ctx) {
    if (engine.ctx.state === 'suspended') engine.ctx.resume().catch(() => {});
    return;
  }
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  const ctx = new AudioCtx();
  const masterGain = ctx.createGain();
  masterGain.gain.value = 0.72;
  masterGain.connect(ctx.destination);

  const noiseBuffer = makeNoiseBuffer(ctx, 2.5);

  const windSrc = ctx.createBufferSource();
  windSrc.buffer = noiseBuffer;
  windSrc.loop = true;
  const windFilter = ctx.createBiquadFilter();
  windFilter.type = 'bandpass';
  windFilter.frequency.value = 240;
  windFilter.Q.value = 2.2;
  const windGain = ctx.createGain();
  windGain.gain.value = 0.035;
  windSrc.connect(windFilter);
  windFilter.connect(windGain);
  windGain.connect(masterGain);
  windSrc.start();

  const rainSrc = ctx.createBufferSource();
  rainSrc.buffer = noiseBuffer;
  rainSrc.loop = true;
  const rainFilter = ctx.createBiquadFilter();
  rainFilter.type = 'lowpass';
  rainFilter.frequency.value = 680;
  const rainGain = ctx.createGain();
  rainGain.gain.value = 0.04;
  rainSrc.connect(rainFilter);
  rainFilter.connect(rainGain);
  rainGain.connect(masterGain);
  rainSrc.start();

  const humOsc = ctx.createOscillator();
  humOsc.type = 'sawtooth';
  humOsc.frequency.value = 60;
  const humFilter = ctx.createBiquadFilter();
  humFilter.type = 'lowpass';
  humFilter.frequency.value = 140;
  const humGain = ctx.createGain();
  humGain.gain.value = 0.0;
  humOsc.connect(humFilter);
  humFilter.connect(humGain);
  humGain.connect(masterGain);
  humOsc.start();

  engine.ctx = ctx;
  engine.masterGain = masterGain;
  engine.windGain = windGain;
  engine.rainGain = rainGain;
  engine.humGain = humGain;
  engine.noiseBuffer = noiseBuffer;
  engine.unlocked = true;
}

function makePanner(ctx, pan) {
  if (ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    return p;
  }
  return ctx.createGain();
}

function playClockTick(engine, threat, isTock, volumeScale = 1.0) {
  const { ctx, masterGain } = engine;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  const baseFreq = isTock ? 980 : 1280;
  osc.frequency.setValueAtTime(baseFreq * (1 - threat * 0.12), now);
  osc.frequency.exponentialRampToValueAtTime(240, now + 0.038);
  const vol = (0.055 + threat * 0.075) * volumeScale;
  gain.gain.setValueAtTime(vol, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.052);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.058);
}

function playNoiseBurst(engine, pan, volume, freq, q, dur, filterType = 'bandpass') {
  const { ctx, masterGain, noiseBuffer } = engine;
  const now = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
  const panner = makePanner(ctx, pan);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(panner);
  panner.connect(masterGain);
  src.start(now, Math.random() * 1.2, dur);
}

function playThump(engine, pan, volume, startFreq, endFreq, dur) {
  const { ctx, masterGain } = engine;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const panner = makePanner(ctx, pan);
  osc.type = 'sine';
  osc.frequency.setValueAtTime(startFreq, now);
  osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
  osc.connect(gain);
  gain.connect(panner);
  panner.connect(masterGain);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

function playPhoneBuzz(engine, volume) {
  const { ctx, masterGain } = engine;
  const now = ctx.currentTime;
  // Double vibrate buzz
  for (let i = 0; i < 2; i++) {
    const t = now + i * 0.22;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(142, t);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 340;
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume * 0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(f);
    f.connect(g);
    g.connect(masterGain);
    osc.start(t);
    osc.stop(t + 0.17);
  }
  // Urgent SMS alert ping
  [1046.5, 1318.5].forEach((freq, idx) => {
    const t = now + 0.48 + idx * 0.09;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume * 0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(t);
    osc.stop(t + 0.27);
  });
}

function playThunder(engine, pan, volume, pitch) {
  playNoiseBurst(engine, pan, volume * 0.42, 480 * pitch, 0.8, 0.45, 'lowpass');
  playNoiseBurst(engine, pan * 0.5, volume * 0.65, 130 * pitch, 0.6, 2.8, 'lowpass');
  playThump(engine, 0, volume * 0.5, 68 * pitch, 24, 2.2);
}

function playDoorbell(engine, pan, volume) {
  const { ctx, masterGain } = engine;
  const now = ctx.currentTime;
  const panner = makePanner(ctx, pan);
  panner.connect(masterGain);
  [659.25, 523.25].forEach((freq, i) => {
    const t = now + i * 0.42;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(volume * 0.22, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    osc.connect(g);
    g.connect(panner);
    osc.start(t);
    osc.stop(t + 0.95);
  });
}

function playScareStinger(engine, pan, volume, pitch) {
  const { ctx, masterGain } = engine;
  const now = ctx.currentTime;
  const panner = makePanner(ctx, pan);
  panner.connect(masterGain);
  [290, 311, 587, 830].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    osc.type = i % 2 === 0 ? 'sawtooth' : 'square';
    osc.frequency.setValueAtTime(freq * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(freq * pitch * 0.72, now + 0.65);
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume * 0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    osc.connect(g);
    g.connect(panner);
    osc.start(now);
    osc.stop(now + 0.75);
  });
  playThump(engine, 0, volume * 0.62, 118, 28, 0.75);
  playNoiseBurst(engine, pan, volume * 0.45, 2200, 0.7, 0.35);
}

function playClownLaugh(engine, pan, volume, pitch) {
  const { ctx, masterGain } = engine;
  const now = ctx.currentTime;
  const panner = makePanner(ctx, pan);
  panner.connect(masterGain);
  for (let i = 0; i < 4; i++) {
    const t = now + i * 0.14;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime((480 - i * 42) * pitch, t);
    osc.frequency.exponentialRampToValueAtTime((280 - i * 30) * pitch, t + 0.11);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100;
    filter.Q.value = 3.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume * 0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(filter);
    filter.connect(g);
    g.connect(panner);
    osc.start(t);
    osc.stop(t + 0.13);
  }
}

function dispatchAudioEvent(engine, type, pan, volume, pitch) {
  switch (type) {
    case AUDIO_LOCK:
      playThump(engine, pan, volume * 0.35, 360 * pitch, 110, 0.08);
      playNoiseBurst(engine, pan, volume * 0.25, 1900 * pitch, 3.0, 0.06);
      break;
    case AUDIO_BARRICADE:
      playThump(engine, pan, volume * 0.48, 170 * pitch, 55, 0.15);
      playNoiseBurst(engine, pan, volume * 0.32, 720 * pitch, 1.4, 0.12);
      break;
    case AUDIO_FURNITURE_DRAG:
      playNoiseBurst(engine, pan, volume * 0.34, 165 * pitch, 2.2, 0.28, 'lowpass');
      playThump(engine, pan, volume * 0.22, 90 * pitch, 58, 0.22);
      break;
    case AUDIO_PHONE_BUZZ:
      playPhoneBuzz(engine, volume);
      break;
    case AUDIO_CHORE_DONE:
      playThump(engine, 0, volume * 0.28, 440, 660, 0.18);
      break;
    case AUDIO_PICKUP:
      playThump(engine, 0, volume * 0.26, 520 * pitch, 780 * pitch, 0.09);
      playNoiseBurst(engine, 0, volume * 0.16, 2600, 3.0, 0.05);
      break;
    case AUDIO_GUNSHOT:
      playThump(engine, 0, 1.0, 160, 28, 0.32);
      playNoiseBurst(engine, 0, 0.92, 1200, 0.55, 0.42, 'lowpass');
      playNoiseBurst(engine, 0, 0.45, 380, 0.7, 0.85, 'lowpass');
      break;
    case AUDIO_KEYPAD_BEEP:
      playThump(engine, 0, volume * 0.18, 920 * pitch, 880 * pitch, 0.055);
      break;
    case AUDIO_KEYPAD_OK:
      playThump(engine, 0, volume * 0.28, 520, 880, 0.14);
      setTimeout(() => { if (engine.ctx) playThump(engine, 0, volume * 0.26, 780, 1180, 0.16); }, 110);
      break;
    case AUDIO_KEYPAD_ERR:
      playNoiseBurst(engine, 0, volume * 0.42, 220, 2.5, 0.35, 'bandpass');
      playThump(engine, 0, volume * 0.45, 160, 95, 0.34);
      break;
    case AUDIO_HATCH_CLATTER:
      playNoiseBurst(engine, 0, volume * 0.55, 1800, 1.5, 0.28);
      playThump(engine, 0, volume * 0.42, 190, 62, 0.22);
      break;
    case AUDIO_GUN_EMPTY:
      playNoiseBurst(engine, 0, 0.28, 3200, 4.5, 0.04);
      break;
    case AUDIO_SHUTTER:
      playNoiseBurst(engine, pan, volume * 0.3, 900 * pitch, 1.8, 0.24);
      break;
    case AUDIO_PEEP:
      playNoiseBurst(engine, pan, volume * 0.16, 1400, 4.0, 0.1);
      break;
    case AUDIO_FOOTSTEP:
      playThump(engine, pan, volume * 0.24, 125 * pitch, 48, 0.09);
      break;
    case AUDIO_KNOCK:
      playThump(engine, pan, volume * 0.52, 140 * pitch, 42, 0.13);
      setTimeout(() => {
        if (engine.ctx) playThump(engine, pan, volume * 0.42, 132 * pitch, 40, 0.12);
      }, 160);
      break;
    case AUDIO_DOORBELL:
      playDoorbell(engine, pan, volume);
      break;
    case AUDIO_THUNDER:
      playThunder(engine, pan, volume, pitch);
      break;
    case AUDIO_DOOR_CREAK_OPEN:
      playNoiseBurst(engine, pan, volume * 0.34, 340, 8.5, 0.72);
      break;
    case AUDIO_SCRAPE:
      playNoiseBurst(engine, pan, volume * 0.28, 1850 * pitch, 6.0, 0.42);
      break;
    case AUDIO_CREAK:
      playNoiseBurst(engine, pan, volume * 0.22, 420 * pitch, 7.5, 0.55);
      break;
    case AUDIO_GLASS_CRACK:
      playNoiseBurst(engine, pan, volume * 0.48, 4200 * pitch, 1.2, 0.22);
      playThump(engine, pan, volume * 0.45, 220, 48, 0.16);
      break;
    case AUDIO_BREAKER_TRIP:
      playThump(engine, pan, volume * 0.65, 260, 32, 0.35);
      playNoiseBurst(engine, pan, volume * 0.3, 2800, 2.0, 0.18);
      break;
    case AUDIO_BREAKER_ON:
      playThump(engine, pan, volume * 0.48, 180, 380, 0.18);
      break;
    case AUDIO_SCARE_STINGER:
      playScareStinger(engine, pan, volume, pitch);
      break;
    case AUDIO_SCARE_SOFT:
      playThump(engine, pan, volume * 0.5, 92, 34, 0.8);
      playNoiseBurst(engine, pan, volume * 0.22, 650, 2.8, 0.6);
      break;
    case AUDIO_CLOWN_LAUGH:
      playClownLaugh(engine, pan, volume, pitch);
      break;
    case AUDIO_BREACH:
      playScareStinger(engine, pan, 1.0, 0.72);
      playNoiseBurst(engine, pan, 0.55, 650, 0.9, 0.5);
      break;
    case AUDIO_DOOR_TOGGLE:
      playNoiseBurst(engine, pan, volume * 0.25, 420 * pitch, 3.8, 0.16);
      playThump(engine, pan, volume * 0.28, 160 * pitch, 70, 0.12);
      break;
    case AUDIO_DEADLOCK:
      playThump(engine, pan, volume * 0.45, 320 * pitch, 90, 0.12);
      playThump(engine, pan, volume * 0.35, 580 * pitch, 140, 0.08);
      break;
    case AUDIO_ROOM_SEALED:
      playThump(engine, pan, volume * 0.72, 120, 38, 0.55);
      playNoiseBurst(engine, pan, volume * 0.3, 900, 1.8, 0.32);
      break;
    case AUDIO_MIMIC_ERUPT:
      playScareStinger(engine, pan, volume, 1.18);
      playNoiseBurst(engine, pan, volume * 0.5, 1600, 1.2, 0.45);
      break;
    case AUDIO_WATER_RUN:
      playNoiseBurst(engine, pan, volume * 0.12, 1200, 0.8, 0.22);
      break;
    case AUDIO_HOUR_CHIME: {
      const { ctx, masterGain } = engine;
      const now = ctx.currentTime;
      [220.0, 277.18, 164.81].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f * pitch, now + idx * 0.32);
        g.gain.setValueAtTime(0.001, now + idx * 0.32);
        g.gain.linearRampToValueAtTime(volume * 0.13, now + idx * 0.32 + 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.32 + 2.4);
        osc.connect(g);
        g.connect(masterGain);
        osc.start(now + idx * 0.32);
        osc.stop(now + idx * 0.32 + 2.5);
      });
      break;
    }
    case AUDIO_SERPENT_HISS:
      playNoiseBurst(engine, pan, volume * 0.22, 3400 * pitch, 3.2, 0.42, 'bandpass');
      playNoiseBurst(engine, pan, volume * 0.12, 1900 * pitch, 2.2, 0.35, 'highpass');
      break;
    case AUDIO_SERPENT_STARE: {
      const { ctx, masterGain } = engine;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const panner = makePanner(ctx, pan);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1480 * pitch, now);
      osc.frequency.exponentialRampToValueAtTime(1390 * pitch, now + 0.75);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(volume * 0.08, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
      osc.connect(g);
      g.connect(panner);
      panner.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.9);
      break;
    }
    case AUDIO_WIN_DAWN: {
      const { ctx, masterGain } = engine;
      const now = ctx.currentTime;
      [261.6, 329.6, 392.0, 523.2].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = f;
        g.gain.setValueAtTime(0.001, now + idx * 0.12);
        g.gain.linearRampToValueAtTime(0.11, now + idx * 0.12 + 0.15);
        g.gain.exponentialRampToValueAtTime(0.001, now + 2.4);
        osc.connect(g);
        g.connect(masterGain);
        osc.start(now + idx * 0.12);
        osc.stop(now + 2.5);
      });
      break;
    }
    default:
      break;
  }
}

export function updateAudio(engine, state, dt) {
  if (!engine.unlocked || !engine.ctx) {
    state.audioQueue.count = 0;
    return;
  }

  const now = engine.ctx.currentTime;
  engine.masterGain.gain.setTargetAtTime(state.muted ? 0.0 : 0.72, now, 0.04);

  const isOpening = state.phase === PHASE_DELIVERY || state.phase === PHASE_DISHES || state.phase === PHASE_FIRST_SIGNS || state.phase === PHASE_CHORES;
  const isActivePhase = state.phase === PHASE_PLAYING || isOpening || state.phase === PHASE_PREP;
  const waterMuffle = state.waterRunning ? 0.55 : 1.0;
  const lullMult = state.lullActive ? 0.35 : 1.0;
  const storm = (isOpening ? 0.12 : state.prepActive ? 0.30 : (state.stormIntensity || 0.5)) * waterMuffle * lullMult;
  engine.windGain.gain.setTargetAtTime(0.018 + storm * 0.055, now, 0.25);
  engine.rainGain.gain.setTargetAtTime(0.02 + storm * 0.055, now, 0.25);
  engine.humGain.gain.setTargetAtTime(isActivePhase && state.powerOn ? 0.018 : 0.0, now, 0.15);

  // Faster escalating metronome driven directly by state.clockBpm
  if (isActivePhase && state.clockStoppedTimer <= 0) {
    const bpm = Math.max(40, state.clockBpm || 60);
    const interval = 60.0 / bpm;
    const volScale = (isOpening || state.lullActive) ? 0.5 : state.phase === PHASE_PREP ? 0.88 : 1.04;
    engine.tickAccum += dt;
    if (engine.tickAccum >= interval) {
      engine.tickAccum -= interval;
      if (state.clockSkipNext) state.clockSkipNext = false;
      else {
        engine.tickToggle = !engine.tickToggle;
        playClockTick(engine, state.threatLevel, engine.tickToggle, volScale);
      }
    }
  }

  const q = state.audioQueue;
  for (let i = 0; i < q.count; i++) {
    dispatchAudioEvent(engine, q.types[i], q.pans[i], q.volumes[i], q.pitches[i]);
  }
  q.count = 0;
}
