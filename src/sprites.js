// Procedural pixel art. Nothing is loaded from disk: machine chassis are baked
// once into 48x48 offscreen canvases, and the living parts (eels, gears, glow,
// belt treads) are painted per frame on top.

import { BUILDINGS } from './buildings.js';
import { TAU, hash2 } from './util.js';

export const TILE = 16;
export const MACHINE_PX = 48; // 3 tiles

export const px = (ctx, x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x | 0, y | 0, w | 0, h | 0); };

function newCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  return [c, g];
}

/** Window cut-out where live contents (eels, flames, tools) are drawn. */
export function windowRect(def) {
  switch (def.art) {
    case 'gen': return { x: 5, y: 13, w: 38, h: 22 };
    case 'tank': return { x: 5, y: 9, w: 38, h: 26 };
    case 'furnace': return { x: 8, y: 16, w: 20, h: 18 };
    case 'shop': return { x: 6, y: 12, w: 22, h: 22 };
    case 'bench': return { x: 5, y: 10, w: 26, h: 18 };
    case 'dock': return { x: 4, y: 24, w: 24, h: 14 };
    case 'vault': return { x: 8, y: 12, w: 24, h: 24 };
    default: return { x: 6, y: 10, w: 24, h: 22 };
  }
}

// -------------------------------------------------------------- chassis parts

function bevelPanel(g, x, y, w, h, lt, md, dk) {
  px(g, x, y, w, h, md);
  px(g, x, y, w, 1, lt);
  px(g, x, y, 1, h, lt);
  px(g, x, y + h - 1, w, 1, dk);
  px(g, x + w - 1, y, 1, h, dk);
}

function rivets(g, x, y, w, h, lt, dk) {
  const spots = [[x + 2, y + 2], [x + w - 4, y + 2], [x + 2, y + h - 4], [x + w - 4, y + h - 4]];
  for (const [rx, ry] of spots) { px(g, rx, ry, 2, 2, dk); px(g, rx, ry, 1, 1, lt); }
}

function glassFrame(g, r, lt, dk, tank) {
  px(g, r.x - 1, r.y - 1, r.w + 2, r.h + 2, dk);
  px(g, r.x, r.y, r.w, r.h, tank);
  // water shading + two diagonal glare streaks
  px(g, r.x, r.y, r.w, 2, '#ffffff14');
  px(g, r.x, r.y + r.h - 3, r.w, 3, '#00000038');
  for (let i = 0; i < 7; i++) {
    px(g, r.x + 4 + i, r.y + 3 + i, 2, 1, '#ffffff22');
    px(g, r.x + 11 + i, r.y + 3 + i, 1, 1, '#ffffff18');
  }
  px(g, r.x - 1, r.y - 1, r.w + 2, 1, lt);
}

/** Small cog painted at 1:1; used both baked and live (rotating). */
export function drawCog(ctx, cx, cy, radius, angle, lt, md, dk) {
  const teeth = 8;
  for (let i = 0; i < teeth; i++) {
    const a = angle + (i / teeth) * TAU;
    const tx = Math.round(cx + Math.cos(a) * radius);
    const ty = Math.round(cy + Math.sin(a) * radius);
    px(ctx, tx - 1, ty - 1, 3, 3, md);
  }
  for (let dy = -radius + 1; dy <= radius - 1; dy++) {
    const half = Math.floor(Math.sqrt(Math.max(0, (radius - 1) ** 2 - dy * dy)));
    px(ctx, cx - half, cy + dy, half * 2 + 1, 1, dy < 0 ? lt : md);
  }
  px(ctx, cx - 1, cy - 1, 3, 3, dk);
  px(ctx, cx - radius + 2, cy - radius + 2, 2, 1, '#ffffff40');
}

// ------------------------------------------------------------------ the baker

const spriteCache = new Map();

export function machineSprite(defId) {
  if (spriteCache.has(defId)) return spriteCache.get(defId);
  const def = BUILDINGS[defId];
  const [c, g] = newCanvas(MACHINE_PX, MACHINE_PX);
  const [lt, md, dk] = def.frame;
  const r = windowRect(def);

  // shadow + foundation
  px(g, 2, MACHINE_PX - 3, MACHINE_PX - 4, 3, '#00000055');
  bevelPanel(g, 1, 2, MACHINE_PX - 2, MACHINE_PX - 4, lt, md, dk);
  rivets(g, 1, 2, MACHINE_PX - 2, MACHINE_PX - 4, '#ffffff70', dk);
  // legs
  px(g, 4, MACHINE_PX - 4, 6, 3, dk);
  px(g, MACHINE_PX - 10, MACHINE_PX - 4, 6, 3, dk);
  // base grille
  for (let i = 0; i < 5; i++) px(g, 14 + i * 4, MACHINE_PX - 8, 2, 4, '#00000055');

  switch (def.art) {
    case 'tank': {
      glassFrame(g, r, lt, dk, def.tank || '#123a4d');
      // feed pipe on the left flank + valve wheel top-right
      px(g, 0, 20, 4, 6, md); px(g, 0, 20, 4, 1, lt); px(g, 0, 25, 4, 1, dk);
      px(g, MACHINE_PX - 12, 3, 8, 5, dk); px(g, MACHINE_PX - 11, 4, 6, 3, lt);
      px(g, 5, 3, 12, 4, dk); px(g, 6, 4, 10, 2, def.eel || lt);
      if (def.drill) { // drill head poking out of the floor plate
        px(g, 20, MACHINE_PX - 9, 8, 4, '#3a3a44');
        px(g, 22, MACHINE_PX - 6, 4, 3, '#9aa2ad');
        px(g, 23, MACHINE_PX - 4, 2, 2, '#d7dde5');
      }
      break;
    }
    case 'gen': {
      glassFrame(g, r, lt, dk, def.tank || '#0f3d50');
      // coil towers on the roof, capped with electrodes
      for (const cx of [10, 24, 38]) {
        px(g, cx - 3, 3, 6, 9, dk);
        for (let i = 0; i < 4; i++) px(g, cx - 4, 4 + i * 2, 8, 1, '#c98b3a');
        px(g, cx - 2, 1, 4, 2, '#cfe9f5');
        px(g, cx - 1, 0, 2, 1, '#ffffff');
      }
      // bus bar under the coils
      px(g, 3, 11, MACHINE_PX - 6, 2, '#7a5a20');
      if (def.big) { px(g, 2, 36, MACHINE_PX - 4, 3, '#00000040'); px(g, 4, 37, 6, 1, '#ffe066'); }
      break;
    }
    case 'furnace': {
      px(g, r.x - 2, r.y - 2, r.w + 4, r.h + 4, dk);
      px(g, r.x, r.y, r.w, r.h, '#160c08');
      px(g, r.x, r.y, r.w, 1, '#00000090');
      // chimney + heat vents
      px(g, 33, 0, 10, 14, dk); px(g, 34, 1, 8, 12, md); px(g, 35, 0, 6, 2, '#00000070');
      for (let i = 0; i < 3; i++) px(g, 32, 20 + i * 5, 12, 3, '#00000055');
      px(g, 30, 18, 2, 20, lt);
      // fuel hopper
      px(g, 6, 4, 20, 6, dk); px(g, 7, 5, 18, 4, md); px(g, 8, 6, 6, 2, lt);
      break;
    }
    case 'shop': {
      px(g, r.x - 2, r.y - 2, r.w + 4, r.h + 4, dk);
      px(g, r.x, r.y, r.w, r.h, '#101b24');
      // tool rack on the right flank
      px(g, 32, 8, 13, 30, dk);
      px(g, 33, 9, 11, 28, '#0e1a22');
      for (let i = 0; i < 4; i++) { px(g, 35 + (i % 2) * 5, 11 + i * 6, 2, 5, '#9aa7b3'); px(g, 35 + (i % 2) * 5, 11 + i * 6, 2, 1, '#e2ecf4'); }
      px(g, 4, 4, 26, 5, dk); px(g, 5, 5, 24, 3, md);
      px(g, 6, 6, 5, 1, lt);
      break;
    }
    case 'bench': {
      // worktop with a status screen and a bolted arm mount
      px(g, r.x - 2, r.y - 2, r.w + 4, r.h + 4, dk);
      px(g, r.x, r.y, r.w, r.h, '#0b1a22');
      px(g, 3, 30, MACHINE_PX - 6, 5, dk);
      px(g, 3, 30, MACHINE_PX - 6, 1, lt);
      px(g, 34, 8, 11, 18, dk); px(g, 35, 9, 9, 16, '#08222c');
      for (let i = 0; i < 3; i++) px(g, 36, 11 + i * 5, 7, 1, '#2f6b7d');
      px(g, 6, 4, 22, 4, dk); px(g, 7, 5, 20, 2, md);
      px(g, 38, 30, 6, 8, md); px(g, 38, 30, 6, 1, lt);
      break;
    }
    case 'dock': {
      // waterline crate bay, crane mast and boom, gold trim
      px(g, 1, 22, MACHINE_PX - 2, 2, '#2b6b7d');
      px(g, r.x - 1, r.y - 1, r.w + 2, r.h + 2, dk);
      px(g, r.x, r.y, r.w, r.h, '#0c2029');
      px(g, 34, 6, 5, 32, dk); px(g, 35, 7, 3, 30, md);
      px(g, 14, 6, 26, 4, dk); px(g, 15, 7, 24, 2, md);
      px(g, 16, 10, 2, 8, '#5d6f7e');
      px(g, 13, 17, 8, 6, '#8a5a1d'); px(g, 14, 18, 6, 4, '#c58a3a'); px(g, 14, 18, 6, 1, '#f0c070');
      px(g, 1, 2, MACHINE_PX - 2, 2, '#f0c070');
      break;
    }
    case 'vault': {
      px(g, r.x - 2, r.y - 2, r.w + 4, r.h + 4, dk);
      bevelPanel(g, r.x, r.y, r.w, r.h, lt, md, dk);
      px(g, r.x + 2, r.y + 2, r.w - 4, r.h - 4, '#16303f');
      rivets(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2, '#ffffff60', '#0a1a22');
      px(g, 6, 4, MACHINE_PX - 12, 5, dk); px(g, 7, 5, MACHINE_PX - 14, 3, '#c9a34a');
      px(g, 36, 20, 8, 3, dk); px(g, 37, 21, 6, 1, lt); // handle
      break;
    }
  }
  spriteCache.set(defId, c);
  return c;
}

// ------------------------------------------------------------------ live bits

/**
 * A wiggling eel drawn as a chain of pixel segments along a travelling sine.
 * `t` is seconds; each eel gets its own `phase` so a bank of tanks never
 * animates in lockstep.
 */
export function drawEel(ctx, opts) {
  const {
    x, y, len = 26, thick = 4, color = '#7bd66a', dark = null,
    t = 0, phase = 0, amp = 3, speed = 3, facing = 1, wave = 0.55,
  } = opts;
  const segs = Math.max(3, Math.round(len / 3));
  const step = len / segs;
  const dk = dark || shade(color, -0.42);
  const lt = shade(color, 0.34);

  let hx = 0, hy = 0;
  for (let i = 0; i <= segs; i++) {
    const f = i / segs;
    const sx = Math.round(x + facing * (i * step - len / 2));
    const sy = Math.round(y + Math.sin(t * speed + phase - i * wave) * amp * (0.35 + f * 0.65));
    const th = Math.max(1, Math.round(thick * (1 - f * 0.62)));
    px(ctx, sx, sy - (th >> 1), Math.ceil(step) + 1, th, i % 2 ? color : lt);
    px(ctx, sx, sy + (th >> 1) - 1, Math.ceil(step) + 1, 1, dk);
    if (i === 0) { hx = sx; hy = sy; }
  }
  // head: blunt snout, eye, and a fin ridge
  px(ctx, hx - facing * 3, hy - (thick >> 1) - 1, 4, thick + 2, color);
  px(ctx, hx - facing * 3, hy - (thick >> 1) - 1, 4, 1, lt);
  px(ctx, hx - facing * 2, hy - 1, 2, 2, '#0a0f14');
  px(ctx, hx - facing * 2, hy - 1, 1, 1, '#ffffff');
  px(ctx, hx + facing * 2, hy - (thick >> 1) - 2, 3, 1, lt);
}

/** Lighten (>0) or darken (<0) a #rrggbb string. */
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const f = (v) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  r = f(r); g = f(g); b = f(b);
  return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
}

/** Jagged 1px lightning bolt between two points. */
export function drawBolt(ctx, x1, y1, x2, y2, color, seed = 0, spread = 4) {
  const steps = 7;
  let px1 = x1, py1 = y1;
  ctx.fillStyle = color;
  for (let i = 1; i <= steps; i++) {
    const f = i / steps;
    const nx = x1 + (x2 - x1) * f + (hash2(seed + i, i * 7) - 0.5) * spread * (1 - Math.abs(f - 0.5) * 2);
    const ny = y1 + (y2 - y1) * f + (hash2(i * 13, seed + i) - 0.5) * spread * (1 - Math.abs(f - 0.5) * 2);
    // Bresenham-ish: step the longer axis a pixel at a time
    const dx = nx - px1, dy = ny - py1;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
    for (let s = 0; s <= n; s++) ctx.fillRect(Math.round(px1 + (dx * s) / n), Math.round(py1 + (dy * s) / n), 1, 1);
    px1 = nx; py1 = ny;
  }
}

/** One conveyor tile: frame, scrolling treads, direction chevron. */
export function drawBelt(ctx, x, y, dir, scroll, tint) {
  const T = TILE;
  px(ctx, x, y, T, T, '#141f28');
  px(ctx, x, y + 1, T, T - 3, '#2b3d4c');
  px(ctx, x, y + 1, T, 1, '#4d6b82');
  px(ctx, x, y + T - 2, T, 2, '#0d151c');

  const horiz = dir === 0 || dir === 2;
  const sign = dir === 0 || dir === 1 ? 1 : -1;
  const off = Math.floor(((scroll * sign) % 4) + 4) % 4;
  ctx.fillStyle = '#587389';
  for (let i = -4; i < T + 4; i += 4) {
    const p = i + off;
    if (p < 0 || p >= T) continue;
    if (horiz) ctx.fillRect(x + p, y + 2, 1, T - 5);
    else ctx.fillRect(x + 2, y + p, T - 5, 1);
  }
  // chevron so flow direction is readable at a glance
  ctx.fillStyle = tint || '#8fb6cc';
  const cx = x + 8, cy = y + 8;
  for (let i = 0; i < 3; i++) {
    if (horiz) {
      const dx = (dir === 0 ? 1 : -1) * (i - 1);
      ctx.fillRect(cx + dx * 2 - 1, cy - 3 + i * 2, 2, 2);
      ctx.fillRect(cx + dx * 2 - 1, cy + 3 - i * 2 - 2, 2, 2);
    } else {
      const dy = (dir === 1 ? 1 : -1) * (i - 1);
      ctx.fillRect(cx - 3 + i * 2, cy + dy * 2 - 1, 2, 2);
      ctx.fillRect(cx + 3 - i * 2 - 2, cy + dy * 2 - 1, 2, 2);
    }
  }
}

/** Hotbar/tooltip thumbnail for a building. */
const thumbCache = new Map();
export function buildingThumb(defId, size = 30) {
  const key = defId + '@' + size;
  if (thumbCache.has(key)) return thumbCache.get(key);
  const def = BUILDINGS[defId];
  const [c, g] = newCanvas(size, size);
  if (def.kind === 'belt') {
    const s = Math.floor(size / TILE) || 1;
    g.save(); g.scale(s, s);
    g.translate(Math.floor((size / s - TILE) / 2), Math.floor((size / s - TILE) / 2));
    drawBelt(g, 0, 0, 0, 0, '#ffc447');
    g.restore();
  } else {
    const src = machineSprite(defId);
    g.drawImage(src, 0, 0, MACHINE_PX, MACHINE_PX, 0, 0, size, size);
    // a token eel so tanks read as inhabited in the menu
    if (def.art === 'tank' || def.art === 'gen') {
      const r = windowRect(def);
      const sc = size / MACHINE_PX;
      g.save(); g.scale(sc, sc);
      drawEel(g, { x: r.x + r.w / 2, y: r.y + r.h / 2, len: 22, thick: 4, color: def.eel || '#7bd66a', t: 0.7 });
      g.restore();
    }
  }
  thumbCache.set(key, c);
  return c;
}

export function thumbEl(defId, size = 30) {
  const src = buildingThumb(defId, size);
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  c.style.width = size + 'px'; c.style.height = size + 'px';
  c.getContext('2d').drawImage(src, 0, 0);
  return c;
}
