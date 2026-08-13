// Tiny WebAudio blip synth — no sample files, everything is oscillators.

let ctx = null;
let master = null;
export const audio = { enabled: true };

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.28;
  master.connect(ctx.destination);
  return ctx;
}

/** Browsers require a gesture before audio starts; call from the first click. */
export function unlockAudio() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
}

function blip({ freq = 440, to = null, dur = 0.09, type = 'square', vol = 0.5, delay = 0 }) {
  if (!audio.enabled) return;
  const c = ensure();
  if (!c) return;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + dur);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain); gain.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noise({ dur = 0.12, vol = 0.25, hp = 900 }) {
  if (!audio.enabled) return;
  const c = ensure();
  if (!c) return;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const filt = c.createBiquadFilter();
  filt.type = 'highpass'; filt.frequency.value = hp;
  const gain = c.createGain(); gain.gain.value = vol;
  src.connect(filt); filt.connect(gain); gain.connect(master);
  src.start();
}

const SFX = {
  place:    () => { blip({ freq: 320, to: 520, dur: 0.07, type: 'square', vol: 0.35 }); noise({ dur: 0.06, vol: 0.12 }); },
  belt:     () => blip({ freq: 260, to: 340, dur: 0.04, type: 'square', vol: 0.18 }),
  remove:   () => { blip({ freq: 300, to: 120, dur: 0.09, type: 'sawtooth', vol: 0.3 }); noise({ dur: 0.08, vol: 0.12 }); },
  sell:     () => { blip({ freq: 880, dur: 0.05, type: 'square', vol: 0.16 }); blip({ freq: 1320, dur: 0.05, type: 'square', vol: 0.12, delay: 0.045 }); },
  bank:     () => { blip({ freq: 520, to: 780, dur: 0.07, type: 'triangle', vol: 0.24 }); },
  error:    () => blip({ freq: 150, to: 90, dur: 0.13, type: 'sawtooth', vol: 0.3 }),
  research: () => { [523, 659, 784, 1046].forEach((f, i) => blip({ freq: f, dur: 0.13, type: 'triangle', vol: 0.3, delay: i * 0.075 })); },
  upgrade:  () => { [440, 660].forEach((f, i) => blip({ freq: f, to: f * 1.5, dur: 0.1, type: 'square', vol: 0.26, delay: i * 0.06 })); },
  quest:    () => { [660, 880, 1180].forEach((f, i) => blip({ freq: f, dur: 0.1, type: 'square', vol: 0.24, delay: i * 0.06 })); },
  zap:      () => { blip({ freq: 1600, to: 400, dur: 0.05, type: 'sawtooth', vol: 0.1 }); },
};

let lastAt = new Map();
/** `minGap` throttles high-frequency events (a hundred sales a second). */
export function sfx(name, minGap = 0.03) {
  const fn = SFX[name];
  if (!fn || !audio.enabled) return;
  const now = performance.now() / 1000;
  if (now - (lastAt.get(name) || 0) < minGap) return;
  lastAt.set(name, now);
  fn();
}
