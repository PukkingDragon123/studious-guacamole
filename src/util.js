// Small shared helpers.

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;

/** Deterministic per-coordinate noise in [0,1) — used for backdrop detail. */
export function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 1234567 -> "1.23M". Keeps HUD width stable as the factory scales. */
export function fmtNum(n) {
  n = Math.floor(n);
  const abs = Math.abs(n);
  if (abs >= 1e12) return (n / 1e12).toFixed(2) + 'T';
  if (abs >= 1e9) return (n / 1e9).toFixed(2) + 'B';
  if (abs >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (abs >= 10000) return (n / 1000).toFixed(1) + 'K';
  return String(n);
}

export function fmtRate(n) {
  if (n === 0) return '0';
  if (Math.abs(n) < 10) return n.toFixed(1);
  return fmtNum(n);
}

export function fmtTime(sec) {
  sec = Math.floor(sec);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const p = (v) => String(v).padStart(2, '0');
  return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
}

/** Minimal pub/sub so systems can talk without importing each other. */
export class Emitter {
  constructor() { this.map = new Map(); }
  on(evt, fn) {
    if (!this.map.has(evt)) this.map.set(evt, new Set());
    this.map.get(evt).add(fn);
    return () => this.map.get(evt).delete(fn);
  }
  emit(evt, payload) {
    const set = this.map.get(evt);
    if (set) for (const fn of set) fn(payload);
  }
}

export const DIRS = [
  { dx: 1, dy: 0, name: 'RIGHT' },
  { dx: 0, dy: 1, name: 'DOWN' },
  { dx: -1, dy: 0, name: 'LEFT' },
  { dx: 0, dy: -1, name: 'UP' },
];
