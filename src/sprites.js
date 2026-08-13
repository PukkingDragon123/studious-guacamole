// Procedural pixel art.
//
// House style: every solid form carries a 1px black contour, bodies are shaded
// in four tiers (highlight / light / base / shadow), and eyes get a bright
// lavender glint over a navy pupil.
//
// Nothing is loaded from disk. Machine chassis, belt tiles and UI icons are
// baked once into offscreen canvases; only the living parts (eels, cogs,
// flames, gauge needles) are painted per frame.

import { BUILDINGS } from './buildings.js';
import { TAU, hash2 } from './util.js';

export const TILE = 16;
export const MACHINE_PX = 48; // 3 tiles
export const OUTLINE = '#080b11';

export const px = (ctx, x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x | 0, y | 0, w | 0, h | 0); };

function newCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  return [c, g];
}

/** Lighten (>0) or darken (<0) a #rrggbb string. */
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
}

/** Draw a list of [x,y,w,h,color] rects with an automatic 1px black contour. */
export function outlined(ctx, rects, ox = 0, oy = 0, ink = OUTLINE) {
  ctx.fillStyle = ink;
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    ctx.fillRect(ox + r[0] - 1, oy + r[1] - 1, r[2] + 2, r[3] + 2);
  }
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    ctx.fillStyle = r[4];
    ctx.fillRect(ox + r[0], oy + r[1], r[2], r[3]);
  }
}

/** Window cut-out where live contents (eels, flames, tools) are drawn. */
export function windowRect(def) {
  switch (def.art) {
    case 'gen': return { x: 5, y: 14, w: 38, h: 21 };
    case 'tank': return { x: 5, y: 10, w: 38, h: 25 };
    case 'furnace': return { x: 7, y: 17, w: 21, h: 17 };
    case 'shop': return { x: 6, y: 13, w: 22, h: 21 };
    case 'bench': return { x: 5, y: 11, w: 26, h: 17 };
    case 'dock': return { x: 4, y: 24, w: 24, h: 13 };
    case 'vault': return { x: 8, y: 13, w: 24, h: 22 };
    default: return { x: 6, y: 11, w: 24, h: 21 };
  }
}

/** Where the animated pressure gauge sits, if this chassis has one. */
export function gaugePos(def) {
  switch (def.art) {
    case 'furnace': return { x: 36, y: 39 };
    case 'shop': return { x: 38, y: 40 };
    case 'bench': return { x: 39, y: 34 };
    case 'tank': return { x: 40, y: 40 };
    case 'gen': return { x: 40, y: 40 };
    default: return null;
  }
}

// ============================================================== the eel

/**
 * A wiggling eel built from a spine of columns: black contour pass first, then
 * four-tier shading, then outlined fins and a detailed head. `facing` +1 points
 * the head east. Each eel carries its own `phase` so a bank of tanks never
 * animates in lockstep.
 */
export function drawEel(ctx, o) {
  const {
    x, y, len = 28, thick = 6, color = '#4f9c3a',
    t = 0, phase = 0, amp = 3, speed = 3, facing = 1, charged = false,
  } = o;

  const base = color;
  const lt = shade(base, 0.24);
  const hi = shade(base, 0.5);
  const dk = shade(base, -0.34);
  const dk2 = shade(base, -0.56);

  // ---- spine: 2px columns from snout (f=0) to tail tip (f=1) ----
  const cols = Math.max(8, Math.round(len / 2));
  const sx = new Array(cols + 1), sy = new Array(cols + 1), half = new Array(cols + 1);
  for (let i = 0; i <= cols; i++) {
    const f = i / cols;
    sx[i] = Math.round(x + facing * (len / 2 - f * len));
    sy[i] = Math.round(y + Math.sin(t * speed + phase - f * 3.1) * amp * (0.15 + f * 0.85));
    // heavy head like the reference, then a long taper into the tail
    const prof = f < 0.16 ? 0.94 + f * 0.5 : 1.02 - Math.pow((f - 0.16) / 0.84, 1.25) * 0.86;
    half[i] = Math.max(1, Math.round((thick * prof) / 2));
  }

  // column spans, so neighbours always share an edge and never leave a gap
  const seg = [];
  for (let i = 0; i < cols; i++) {
    const x0 = Math.min(sx[i], sx[i + 1]);
    const w = Math.abs(sx[i + 1] - sx[i]) + 1;
    seg.push({
      x: x0, w,
      y: Math.round((sy[i] + sy[i + 1]) / 2),
      r: Math.round((half[i] + half[i + 1]) / 2),
      f: i / cols,
    });
  }

  // dorsal ridge height per column: a smooth arc, so the fin reads as one piece
  const finMax = Math.max(2, Math.round(thick * 0.8));
  const finOf = (f) => (f < 0.16 || f > 0.74 ? 0
    : Math.max(1, Math.round(finMax * Math.sin(((f - 0.16) / 0.58) * Math.PI))));

  const analMax = Math.max(1, Math.round(thick * 0.34));
  const analOf = (f) => (f < 0.56 || f > 0.86 ? 0
    : Math.max(1, Math.round(analMax * Math.sin(((f - 0.56) / 0.3) * Math.PI))));

  const tipX = sx[cols], tipY = sy[cols], td = -facing;
  // caudal fin: three columns fanning outward, tallest at the trailing edge
  const tcol = (step, halfH, col) => [
    tipX + td * step + (td > 0 ? 0 : -2), tipY - halfH, 2, halfH * 2 + 1, col,
  ];
  const tail = [
    tcol(0, Math.max(1, Math.round(thick * 0.28)), lt),
    tcol(2, Math.max(2, Math.round(thick * 0.46)), hi),
    tcol(4, Math.max(3, Math.round(thick * 0.72)), lt),
  ];
  const pi = Math.max(1, Math.round(cols * 0.24));
  const pecX = facing > 0 ? sx[pi] - 3 : sx[pi];
  const pecY = sy[pi] + half[pi];
  const pec = [[pecX, pecY, 4, 2, lt], [pecX + (facing > 0 ? -1 : 1), pecY + 2, 3, 2, dk]];

  // ================= pass 1: every black contour, before any fill =================
  ctx.fillStyle = OUTLINE;
  for (const s of seg) ctx.fillRect(s.x - 1, s.y - s.r - 1, s.w + 2, s.r * 2 + 3);
  for (const s of seg) {                       // dorsal
    const h = finOf(s.f);
    if (h) ctx.fillRect(s.x, s.y - s.r - h - 1, s.w, h + 1);
  }
  for (const s of seg) {                       // anal fin, along the rear underside
    const h = analOf(s.f);
    if (h) ctx.fillRect(s.x, s.y + s.r, s.w, h + 1);
  }
  for (const r of [...tail, ...pec]) ctx.fillRect(r[0] - 1, r[1] - 1, r[2] + 2, r[3] + 2);

  // ================= pass 2: fills =================
  for (const r of tail) { ctx.fillStyle = r[4]; ctx.fillRect(r[0], r[1], r[2], r[3]); }
  for (const s of seg) {                       // dorsal fill
    const h = finOf(s.f);
    if (!h) continue;
    ctx.fillStyle = s.f < 0.42 ? hi : lt;
    ctx.fillRect(s.x, s.y - s.r - h, s.w, h);
  }
  for (const s of seg) {                       // anal fin fill
    const h = analOf(s.f);
    if (!h) continue;
    ctx.fillStyle = lt;
    ctx.fillRect(s.x, s.y + s.r, s.w, h);
  }
  for (const s of seg) {                       // body, four shading tiers
    const top = s.y - s.r, h = s.r * 2 + 1;
    ctx.fillStyle = base;
    ctx.fillRect(s.x, top, s.w, h);
    ctx.fillStyle = s.f < 0.5 ? lt : shade(base, 0.12);
    ctx.fillRect(s.x, top, s.w, 1);                                  // lit back
    if (h >= 4) { ctx.fillStyle = dk; ctx.fillRect(s.x, top + h - 1, s.w, 1); }
    if (h >= 5) { ctx.fillStyle = dk2; ctx.fillRect(s.x, top + h - 2, s.w, 1); }
    if (h >= 5 && s.f > 0.1 && s.f < 0.66) {                          // specular line
      ctx.fillStyle = charged ? shade(base, 0.75) : hi;
      ctx.fillRect(s.x, top + 1, s.w, 1);
    }
  }
  for (const r of pec) { ctx.fillStyle = r[4]; ctx.fillRect(r[0], r[1], r[2], r[3]); }

  // ================= pass 3: head details, painted inside the head =================
  // The head occupies the 5px behind the snout tip; anchor every feature there
  // so nothing floats off the front of the body.
  const hy = sy[0], hr = half[0];
  const tip = sx[0];                                   // frontmost body pixel
  const jawX = facing > 0 ? tip - 5 : tip;
  px(ctx, jawX, hy + hr - 1, 6, 1, dk2);                               // jaw line
  px(ctx, tip - facing * 7, hy - hr + 2, 1, Math.max(2, hr * 2 - 2), dk2); // gill slit
  const ex = facing > 0 ? tip - 4 : tip + 2;
  px(ctx, ex, hy - 2, 3, 3, OUTLINE);
  px(ctx, ex, hy - 2, 2, 2, '#1b2a4d');
  px(ctx, ex + (facing > 0 ? 1 : 0), hy - 2, 1, 1, '#cfd6ff');         // lavender glint
  px(ctx, facing > 0 ? tip - 1 : tip, hy + hr - 2, 1, 1, dk2);         // mouth notch

  if (charged && Math.sin(t * 13 + phase) > 0.5) {
    px(ctx, tip + facing * 2, hy - 1, 2, 1, '#dffcff');
    px(ctx, tip + facing * 4, hy - 3, 1, 2, '#9ff0ff');
  }
}

// ============================================================== hardware

function bevelPanel(g, x, y, w, h, lt, md, dk) {
  px(g, x, y, w, h, md);
  px(g, x, y, w, 1, lt);
  px(g, x, y, 1, h, lt);
  px(g, x, y + h - 1, w, 1, dk);
  px(g, x + w - 1, y, 1, h, dk);
}

function rivets(g, x, y, w, h, lt, dk) {
  for (const [rx, ry] of [[x + 2, y + 2], [x + w - 4, y + 2], [x + 2, y + h - 4], [x + w - 4, y + h - 4]]) {
    px(g, rx, ry, 2, 2, dk);
    px(g, rx, ry, 1, 1, lt);
  }
}

/** Glass tank: black frame, water body, glare streaks. */
function glassFrame(g, r, lt, dk, tank) {
  px(g, r.x - 2, r.y - 2, r.w + 4, r.h + 4, OUTLINE);
  px(g, r.x - 1, r.y - 1, r.w + 2, r.h + 2, dk);
  px(g, r.x, r.y, r.w, r.h, tank);
  px(g, r.x, r.y, r.w, 2, shade(tank, 0.18));
  px(g, r.x, r.y + r.h - 3, r.w, 3, shade(tank, -0.4));
  for (let i = 0; i < 8; i++) {
    px(g, r.x + 3 + i, r.y + 2 + i, 2, 1, '#ffffff20');
    px(g, r.x + 12 + i, r.y + 2 + i, 1, 1, '#ffffff16');
  }
  // corner brackets
  for (const [cx, cy] of [[r.x, r.y], [r.x + r.w - 3, r.y], [r.x, r.y + r.h - 3], [r.x + r.w - 3, r.y + r.h - 3]])
    px(g, cx, cy, 3, 3, lt);
}

/** Cog painted at 1:1, used baked and live (rotating). */
export function drawCog(ctx, cx, cy, radius, angle, lt, md, dk) {
  const teeth = 8;
  ctx.fillStyle = OUTLINE;
  for (let i = 0; i < teeth; i++) {
    const a = angle + (i / teeth) * TAU;
    ctx.fillRect(Math.round(cx + Math.cos(a) * radius) - 2, Math.round(cy + Math.sin(a) * radius) - 2, 5, 5);
  }
  for (let dy = -radius; dy <= radius; dy++) {
    const half = Math.floor(Math.sqrt(Math.max(0, radius * radius - dy * dy)));
    ctx.fillRect(cx - half - 1, cy + dy, half * 2 + 3, 1);
  }
  for (let i = 0; i < teeth; i++) {
    const a = angle + (i / teeth) * TAU;
    px(ctx, Math.round(cx + Math.cos(a) * radius) - 1, Math.round(cy + Math.sin(a) * radius) - 1, 3, 3, md);
  }
  for (let dy = -radius + 1; dy <= radius - 1; dy++) {
    const half = Math.floor(Math.sqrt(Math.max(0, (radius - 1) ** 2 - dy * dy)));
    px(ctx, cx - half, cy + dy, half * 2 + 1, 1, dy < 0 ? lt : md);
  }
  px(ctx, cx - 1, cy - 1, 3, 3, OUTLINE);
  px(ctx, cx - radius + 2, cy - radius + 2, 2, 1, '#ffffff50');
}

/** Round gauge face; the needle is drawn live by the renderer. */
function gaugeFace(g, x, y) {
  outlined(g, [[x - 3, y - 3, 7, 7, '#0c2836']]);
  px(g, x - 2, y - 3, 5, 1, '#17465c');
  px(g, x - 3, y - 2, 1, 5, '#17465c');
  px(g, x - 2, y + 3, 5, 1, '#061620');
  px(g, x - 2, y - 2, 2, 1, '#3d7f99');
}

export function drawNeedle(ctx, x, y, angle, color = '#ffc447') {
  const nx = Math.round(x + Math.cos(angle) * 2.4);
  const ny = Math.round(y + Math.sin(angle) * 2.4);
  px(ctx, x, y, 1, 1, color);
  px(ctx, nx, ny, 1, 1, color);
  px(ctx, Math.round((x + nx) / 2), Math.round((y + ny) / 2), 1, 1, color);
}

// -------------------------------------------------------------- the baker

const spriteCache = new Map();

export function machineSprite(defId) {
  if (spriteCache.has(defId)) return spriteCache.get(defId);
  const def = BUILDINGS[defId];
  const [c, g] = newCanvas(MACHINE_PX, MACHINE_PX);
  const [lt, md, dk] = def.frame;
  const r = windowRect(def);
  const W = MACHINE_PX;

  // drop shadow, then a black silhouette the chassis sits inside of
  px(g, 3, W - 3, W - 6, 3, '#00000055');
  px(g, 1, 1, W - 2, W - 4, OUTLINE);
  bevelPanel(g, 2, 2, W - 4, W - 6, lt, md, dk);
  rivets(g, 2, 2, W - 4, W - 6, '#ffffff70', OUTLINE);

  // legs + floor grille
  outlined(g, [[5, W - 5, 6, 3, dk], [W - 11, W - 5, 6, 3, dk]]);
  for (let i = 0; i < 5; i++) px(g, 15 + i * 4, W - 9, 2, 4, '#00000066');

  // nameplate strip across the top, tinted per category
  const plate = def.kind === 'generator' ? '#c98b3a' : def.kind === 'sink' ? '#c9a34a' : shade(lt, 0.2);
  outlined(g, [[6, 4, W - 12, 4, '#08202c']]);
  px(g, 7, 5, W - 14, 2, plate);

  switch (def.art) {
    case 'tank': {
      glassFrame(g, r, lt, dk, def.tank || '#123a4d');
      outlined(g, [[0, 21, 5, 6, md]]);                       // feed pipe, left flank
      px(g, 1, 22, 4, 1, lt);
      outlined(g, [[W - 12, 9, 8, 4, dk]]);                   // valve block
      px(g, W - 11, 10, 6, 2, lt);
      if (def.drill) {
        outlined(g, [[20, W - 10, 8, 4, '#3a4450'], [22, W - 7, 4, 3, '#9aa2ad']]);
        px(g, 23, W - 5, 2, 2, '#e2ecf4');
      }
      break;
    }
    case 'gen': {
      glassFrame(g, r, lt, dk, def.tank || '#0f3d50');
      // coil towers with electrode caps
      for (const cx of [10, 24, 38]) {
        outlined(g, [[cx - 3, 4, 6, 9, dk]]);
        for (let i = 0; i < 4; i++) px(g, cx - 4, 5 + i * 2, 8, 1, '#c98b3a');
        outlined(g, [[cx - 2, 1, 4, 3, '#cfe9f5']]);
        px(g, cx - 1, 1, 2, 1, '#ffffff');
      }
      outlined(g, [[3, 12, W - 6, 2, '#7a5a20']]);            // bus bar
      if (def.big) { px(g, 4, 37, 6, 1, '#ffe066'); px(g, W - 10, 37, 6, 1, '#ffe066'); }
      break;
    }
    case 'furnace': {
      outlined(g, [[r.x, r.y, r.w, r.h, '#160c08']]);
      px(g, r.x, r.y, r.w, 1, '#00000090');
      for (let i = 0; i < 3; i++) px(g, r.x - 1, r.y + 4 + i * 5, r.w + 2, 1, OUTLINE); // grate bars
      outlined(g, [[33, 0, 10, 15, md]]);                     // chimney
      px(g, 34, 1, 8, 1, lt);
      px(g, 34, 2, 8, 13, shade(md, -0.18));
      outlined(g, [[31, 19, 13, 3, '#00000066'], [31, 25, 13, 3, '#00000066'], [31, 31, 13, 3, '#00000066']]);
      outlined(g, [[6, 10, 20, 5, dk]]);                      // fuel hopper
      px(g, 7, 11, 18, 2, md);
      break;
    }
    case 'shop': {
      outlined(g, [[r.x, r.y, r.w, r.h, '#101b24']]);
      outlined(g, [[32, 11, 12, 26, '#0e1a22']]);             // tool rack
      for (let i = 0; i < 4; i++) {
        outlined(g, [[35 + (i % 2) * 4, 13 + i * 6, 2, 4, '#9aa7b3']]);
        px(g, 35 + (i % 2) * 4, 13 + i * 6, 2, 1, '#e2ecf4');
      }
      outlined(g, [[5, 9, 24, 3, md]]);
      break;
    }
    case 'bench': {
      outlined(g, [[r.x, r.y, r.w, r.h, '#0b1a22']]);
      outlined(g, [[3, 30, W - 6, 5, dk]]);                   // worktop
      px(g, 4, 31, W - 8, 1, lt);
      outlined(g, [[34, 11, 10, 16, '#08222c']]);             // status screen
      for (let i = 0; i < 3; i++) px(g, 36, 13 + i * 5, 6, 1, '#2f6b7d');
      outlined(g, [[38, 36, 6, 6, md]]);
      break;
    }
    case 'dock': {
      px(g, 2, 22, W - 4, 2, '#2b6b7d');                      // waterline
      outlined(g, [[r.x, r.y, r.w, r.h, '#0c2029']]);
      outlined(g, [[34, 7, 5, 30, md]]);                      // crane mast
      outlined(g, [[15, 7, 24, 4, md]]);                      // boom
      px(g, 16, 8, 22, 1, lt);
      outlined(g, [[13, 17, 8, 6, '#8a5a1d']]);               // crate
      px(g, 14, 18, 6, 4, '#c58a3a');
      px(g, 14, 18, 6, 1, '#f0c070');
      break;
    }
    case 'vault': {
      outlined(g, [[r.x, r.y, r.w, r.h, md]]);                // safe door
      px(g, r.x + 1, r.y + 1, r.w - 2, 1, lt);
      px(g, r.x + 2, r.y + 2, r.w - 4, r.h - 4, '#16303f');
      rivets(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2, '#ffffff60', OUTLINE);
      outlined(g, [[35, 22, 8, 3, dk]]);                      // handle
      px(g, 36, 23, 6, 1, lt);
      break;
    }
  }

  const gp = gaugePos(def);
  if (gp) gaugeFace(g, gp.x, gp.y);

  spriteCache.set(defId, c);
  return c;
}

// ---------------------------------------------------------------- effects

/** Jagged 1px lightning bolt between two points. */
export function drawBolt(ctx, x1, y1, x2, y2, color, seed = 0, spread = 4) {
  const steps = 7;
  let cx = x1, cy = y1;
  ctx.fillStyle = color;
  for (let i = 1; i <= steps; i++) {
    const f = i / steps;
    const nx = x1 + (x2 - x1) * f + (hash2(seed + i, i * 7) - 0.5) * spread * (1 - Math.abs(f - 0.5) * 2);
    const ny = y1 + (y2 - y1) * f + (hash2(i * 13, seed + i) - 0.5) * spread * (1 - Math.abs(f - 0.5) * 2);
    const dx = nx - cx, dy = ny - cy;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
    for (let s = 0; s <= n; s++) ctx.fillRect(Math.round(cx + (dx * s) / n), Math.round(cy + (dy * s) / n), 1, 1);
    cx = nx; cy = ny;
  }
}

// ------------------------------------------------------------------ belts

// Belt tiles are baked per direction and tread phase, so a screen full of
// conveyors costs one drawImage each instead of a dozen fillRects.
const beltCache = [];
function bakeBelt(dir, phase) {
  const [c, g] = newCanvas(TILE, TILE);
  const T = TILE;
  const horiz = dir === 0 || dir === 2;
  px(g, 0, 0, T, T, OUTLINE);
  if (horiz) {
    px(g, 0, 1, T, T - 3, '#2b3d4c');
    px(g, 0, 1, T, 1, '#54748c');
    px(g, 0, T - 3, T, 1, '#16232e');
  } else {
    px(g, 1, 0, T - 3, T, '#2b3d4c');
    px(g, 1, 0, 1, T, '#54748c');
    px(g, T - 3, 0, 1, T, '#16232e');
  }
  // side rails
  if (horiz) { px(g, 0, 0, T, 1, OUTLINE); px(g, 0, T - 2, T, 2, OUTLINE); }
  else { px(g, 0, 0, 1, T, OUTLINE); px(g, T - 2, 0, 2, T, OUTLINE); }

  const sign = dir === 0 || dir === 1 ? 1 : -1;
  const off = ((phase * sign) % 4 + 4) % 4;
  g.fillStyle = '#607d94';
  for (let i = -4; i < T + 4; i += 4) {
    const p = i + off;
    if (p < 1 || p >= T - 1) continue;
    if (horiz) g.fillRect(p, 2, 1, T - 5);
    else g.fillRect(2, p, T - 5, 1);
  }
  // direction chevron
  const cx = 8, cy = 8;
  for (let i = 0; i < 3; i++) {
    const col = i === 1 ? '#a8ccdf' : '#7ba0b8';
    if (horiz) {
      const dx = (dir === 0 ? 1 : -1) * (i - 1);
      px(g, cx + dx * 2 - 1, cy - 3 + i * 2, 2, 2, col);
      px(g, cx + dx * 2 - 1, cy + 1 - i * 2, 2, 2, col);
    } else {
      const dy = (dir === 1 ? 1 : -1) * (i - 1);
      px(g, cx - 3 + i * 2, cy + dy * 2 - 1, 2, 2, col);
      px(g, cx + 1 - i * 2, cy + dy * 2 - 1, 2, 2, col);
    }
  }
  return c;
}

export function beltTile(dir, phase) {
  const key = dir * 4 + phase;
  if (!beltCache[key]) beltCache[key] = bakeBelt(dir, phase);
  return beltCache[key];
}

export function drawBelt(ctx, x, y, dir, scroll, tint) {
  const phase = ((Math.floor(scroll) % 4) + 4) % 4;
  ctx.drawImage(beltTile(dir, phase), x | 0, y | 0);
  if (tint) {
    const horiz = dir === 0 || dir === 2;
    px(ctx, x + (horiz ? 6 : 6), y + (horiz ? 6 : 6), 4, 4, tint);
  }
}

// ------------------------------------------------------------- UI icons

/** Small pixel icons for the HUD and buttons, drawn in the same house style. */
const UI_ICONS = {
  money: (g) => {
    outlined(g, [[2, 1, 8, 10, '#d79a1c'], [1, 2, 10, 8, '#d79a1c']]);
    px(g, 3, 3, 4, 2, '#ffe58a');
    px(g, 3, 7, 6, 2, '#9a6a0c');
    px(g, 5, 3, 2, 6, '#8a5c08');
    px(g, 4, 3, 1, 6, '#ffe58a');
  },
  gear: (g) => { drawCog(g, 6, 6, 5, 0.2, '#f3cd7e', '#c08d33', '#6f4d14'); },
  part: (g) => {
    outlined(g, [[1, 3, 10, 6, '#93a7ba'], [4, 1, 4, 10, '#93a7ba']]);
    px(g, 2, 4, 8, 1, '#e4eef7');
    px(g, 4, 4, 4, 4, '#3f4d5a');
    px(g, 5, 5, 2, 2, '#6f8091');
  },
  core: (g) => {
    outlined(g, [[5, 0, 3, 12, '#a86bff'], [0, 5, 12, 3, '#a86bff']]);
    px(g, 3, 3, 6, 6, '#c79bff');
    px(g, 4, 4, 4, 4, '#f0dcff');
    px(g, 5, 5, 2, 2, '#ffffff');
  },
  bolt: (g) => {
    outlined(g, [[5, 1, 4, 5, '#ffe066'], [3, 5, 4, 3, '#ffc447'], [2, 7, 4, 5, '#ff9a3c']]);
    px(g, 6, 2, 2, 3, '#fffbe0');
  },
  flask: (g) => {
    outlined(g, [[4, 1, 4, 4, '#9fe8ff'], [2, 5, 8, 6, '#2f9ab0']]);
    px(g, 3, 8, 6, 3, '#7ef7ff');
    px(g, 5, 2, 1, 3, '#ffffff');
  },
  chart: (g) => {
    outlined(g, [[1, 7, 3, 4, '#7bd66a'], [5, 4, 3, 7, '#ffc447'], [9, 1, 3, 10, '#7ef7ff']]);
  },
  speed: (g) => {
    outlined(g, [[2, 1, 3, 10, '#cfeaf5'], [7, 1, 3, 10, '#cfeaf5']]);
  },
  sound: (g) => {
    outlined(g, [[1, 4, 3, 4, '#cfeaf5'], [4, 2, 3, 8, '#cfeaf5']]);
    px(g, 8, 3, 1, 6, '#7ef7ff');
    px(g, 10, 1, 1, 10, '#7ef7ff');
  },
  help: (g) => {
    outlined(g, [[3, 1, 6, 3, '#7ef7ff'], [7, 3, 3, 3, '#7ef7ff'], [5, 5, 3, 3, '#7ef7ff'], [5, 9, 3, 2, '#7ef7ff']]);
  },
  belt: (g) => {
    outlined(g, [[0, 3, 12, 6, '#2b3d4c']]);
    px(g, 1, 4, 10, 1, '#54748c');
    for (let i = 0; i < 3; i++) px(g, 2 + i * 4, 5, 1, 3, '#607d94');
    px(g, 7, 5, 2, 2, '#a8ccdf');
  },
  power: (g) => { UI_ICONS.bolt(g); },
  eel: (g) => {
    outlined(g, [[1, 4, 10, 3, '#7bd66a'], [8, 3, 3, 5, '#7bd66a']]);
    px(g, 2, 5, 8, 1, '#9ee06a');
    px(g, 9, 4, 2, 2, '#1b2a4d');
    px(g, 9, 4, 1, 1, '#cfd6ff');
  },
  refine: (g) => {
    outlined(g, [[2, 5, 8, 6, '#8a5a4a']]);
    px(g, 3, 7, 6, 3, '#ff9a3c');
    px(g, 4, 8, 4, 2, '#ffd76a');
    outlined(g, [[7, 0, 3, 5, '#5e3a2e']]);
  },
  assembly: (g) => {
    outlined(g, [[1, 1, 10, 3, '#6d7f8f'], [5, 4, 2, 4, '#93a7ba'], [2, 8, 8, 3, '#4a5a68']]);
    px(g, 2, 2, 8, 1, '#c3cfda');
  },
  logistics: (g) => { UI_ICONS.belt(g); },
};

const uiIconCache = new Map();
export function uiIcon(name, scale = 1) {
  const key = name + '@' + scale;
  if (uiIconCache.has(key)) return uiIconCache.get(key);
  const [c, g] = newCanvas(12 * scale, 12 * scale);
  g.scale(scale, scale);
  (UI_ICONS[name] || UI_ICONS.help)(g);
  uiIconCache.set(key, c);
  return c;
}

/** Copy of a cached UI icon, safe to insert into the DOM repeatedly. */
export function uiIconEl(name, scale = 1) {
  const src = uiIcon(name, scale);
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  c.className = 'pxi';
  c.style.width = 12 * scale + 'px';
  c.style.height = 12 * scale + 'px';
  c.getContext('2d').drawImage(src, 0, 0);
  return c;
}

// -------------------------------------------------------------- thumbnails

const thumbCache = new Map();
export function buildingThumb(defId, size = 30) {
  const key = defId + '@' + size;
  if (thumbCache.has(key)) return thumbCache.get(key);
  const def = BUILDINGS[defId];
  const [c, g] = newCanvas(size, size);
  if (def.kind === 'belt') {
    const s = Math.max(1, Math.floor(size / TILE));
    g.save();
    g.scale(s, s);
    g.translate(Math.floor((size / s - TILE) / 2), Math.floor((size / s - TILE) / 2));
    drawBelt(g, 0, 0, 0, 0, null);
    g.restore();
  } else {
    g.drawImage(machineSprite(defId), 0, 0, MACHINE_PX, MACHINE_PX, 0, 0, size, size);
    if (def.art === 'tank' || def.art === 'gen') {
      const r = windowRect(def);
      const sc = size / MACHINE_PX;
      g.save();
      g.scale(sc, sc);
      drawEel(g, {
        x: r.x + r.w / 2, y: r.y + r.h / 2, len: 26, thick: 6,
        color: def.eel || '#7bd66a', t: 0.7, charged: def.kind === 'generator',
      });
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
  c.style.width = size + 'px';
  c.style.height = size + 'px';
  c.getContext('2d').drawImage(src, 0, 0);
  return c;
}
