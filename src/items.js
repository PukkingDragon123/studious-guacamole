// Item catalogue + 10x10 pixel icons.
//
// Every icon is a list of [x,y,w,h,color] rects rendered with an automatic 1px
// black contour, matching the house style. Icons are baked once into offscreen
// canvases so drawing an item on a belt costs a single drawImage.

import { outlined, OUTLINE } from './sprites.js';

export const ITEMS = {
  // --- raw, pulled from the reef by worker eels ---
  pearl:    { name: 'Pearl',         value: 6,   shape: 'orb',      col: ['#fff6fb', '#e9c8dd', '#9d7b95'] },
  ore:      { name: 'Nickel Ore',    value: 3,   shape: 'rock',     col: ['#a89684', '#75634f', '#463a2d'] },
  kelp:     { name: 'Kelp',          value: 2,   shape: 'leaf',     col: ['#9ee06a', '#4f9c3a', '#2c5d21'] },
  silica:   { name: 'Silica Sand',   value: 2,   shape: 'grain',    col: ['#f2dfa6', '#c7a95f', '#8a7233'] },
  crystal:  { name: 'Abyss Crystal', value: 26,  shape: 'gem',      col: ['#e6c6ff', '#a463f0', '#59259c'] },

  // --- refined ---
  ingot:    { name: 'Nickel Ingot',  value: 10,  shape: 'bar',      col: ['#dfe9f2', '#8fa3b5', '#4d5c69'] },
  fiber:    { name: 'Kelp Fiber',    value: 8,   shape: 'spool',    col: ['#cbe8a0', '#7cae52', '#42642c'] },
  glass:    { name: 'Sea Glass',     value: 9,   shape: 'pane',     col: ['#c8f6ff', '#63c3d8', '#2a7285'] },
  wire:     { name: 'Copper Wire',   value: 7,   shape: 'coil',     col: ['#ffbe7d', '#d1763a', '#7d3f19'] },

  // --- components (gears & parts double as build currency at the Vault) ---
  gear:     { name: 'Gear',          value: 30,  shape: 'gear',     col: ['#f3cd7e', '#c08d33', '#6f4d14'] },
  circuit:  { name: 'Circuit',       value: 55,  shape: 'board',    col: ['#8ff0a8', '#2f9a56', '#14472b'] },
  part:     { name: 'Machine Part',  value: 88,  shape: 'part',     col: ['#e4eef7', '#93a7ba', '#3f4d5a'] },

  // --- finished goods, shipped for money ---
  necklace: { name: 'Pearl Necklace', value: 58,  shape: 'necklace', col: ['#fff6fb', '#f0d27a', '#a97f24'] },
  drive:    { name: 'Eel Drive',      value: 420, shape: 'drive',    col: ['#9ff5ff', '#2b9ec2', '#12495e'] },
  core:     { name: 'Volt Core',      value: 900, shape: 'core',     col: ['#f0dcff', '#a86bff', '#4c1f96'] },
};

/** Items the Vault can bank as build/research currency. */
export const BANKABLE = { gear: 'gear', part: 'part', core: 'core' };

for (const [id, it] of Object.entries(ITEMS)) it.id = id;

export const ICON = 10; // icon canvas size; art lives in the inner 8x8

/** Shape definitions: rects are laid out on a 1..9 grid so the contour fits. */
function shapeRects(shape, [lt, md, dk]) {
  switch (shape) {
    case 'orb': return [
      [3, 1, 4, 1, md], [2, 2, 6, 4, md], [3, 6, 4, 1, md],
      [3, 2, 2, 2, lt], [3, 2, 1, 1, '#ffffff'], [5, 5, 3, 1, dk], [6, 3, 1, 2, dk],
    ];
    case 'rock': return [
      [2, 3, 6, 4, md], [3, 1, 4, 2, md],
      [3, 2, 2, 2, lt], [5, 4, 3, 2, dk], [2, 6, 6, 1, dk], [3, 2, 1, 1, '#d8cbbc'],
    ];
    case 'leaf': return [
      [4, 1, 2, 6, md], [2, 2, 2, 3, md], [6, 3, 2, 3, md],
      [4, 1, 1, 4, lt], [2, 3, 1, 1, lt], [5, 5, 1, 2, dk], [6, 4, 2, 1, dk],
    ];
    case 'grain': return [
      [2, 5, 6, 2, md], [3, 3, 4, 2, md], [4, 2, 2, 1, lt],
      [2, 6, 6, 1, dk], [3, 4, 1, 1, lt], [6, 5, 2, 1, dk],
    ];
    case 'gem': return [
      [4, 1, 2, 1, lt], [3, 2, 4, 4, md], [4, 6, 2, 1, dk],
      [4, 2, 1, 4, lt], [6, 3, 1, 3, dk], [4, 2, 1, 1, '#ffffff'],
    ];
    case 'bar': return [
      [2, 4, 6, 3, md], [3, 2, 5, 2, md],
      [3, 2, 5, 1, lt], [2, 4, 5, 1, lt], [2, 6, 6, 1, dk], [7, 4, 1, 2, dk],
    ];
    case 'spool': return [
      [2, 2, 6, 5, md], [2, 2, 6, 1, lt],
      [3, 3, 1, 4, lt], [5, 3, 1, 4, dk], [2, 6, 6, 1, dk], [6, 3, 1, 3, lt],
    ];
    case 'pane': return [
      [2, 1, 6, 6, md], [3, 2, 2, 2, lt], [3, 2, 1, 1, '#ffffff'],
      [2, 1, 6, 1, lt], [2, 6, 6, 1, dk], [7, 2, 1, 4, dk],
    ];
    case 'coil': return [
      [2, 2, 6, 1, md], [2, 4, 6, 1, md], [2, 6, 6, 1, md],
      [2, 2, 2, 1, lt], [5, 4, 2, 1, lt], [7, 2, 1, 2, dk], [2, 5, 1, 1, dk],
    ];
    case 'gear': return [
      [3, 1, 4, 6, md], [1, 3, 8, 2, md], [2, 2, 6, 4, md],
      [3, 2, 2, 1, lt], [2, 3, 1, 2, lt], [6, 5, 2, 1, dk], [4, 3, 2, 2, dk],
    ];
    case 'board': return [
      [2, 1, 6, 6, md], [3, 2, 2, 2, lt], [6, 2, 1, 1, lt],
      [3, 5, 4, 1, dk], [6, 4, 1, 2, lt], [2, 6, 6, 1, dk], [3, 4, 2, 1, dk],
    ];
    case 'part': return [
      [2, 3, 6, 3, md], [4, 1, 2, 6, md],
      [4, 3, 2, 2, dk], [2, 3, 3, 1, lt], [5, 5, 3, 1, dk], [4, 1, 1, 2, lt],
    ];
    case 'necklace': return [
      [2, 2, 1, 3, md], [7, 2, 1, 3, md], [3, 1, 4, 1, md], [3, 5, 4, 1, md],
      [4, 6, 2, 1, lt], [3, 4, 1, 1, lt], [6, 4, 1, 1, lt], [4, 1, 2, 1, lt], [4, 6, 1, 1, '#ffffff'],
    ];
    case 'drive': return [
      [2, 2, 6, 5, dk], [3, 3, 4, 3, md], [1, 3, 1, 3, md], [8, 3, 1, 3, md],
      [3, 3, 2, 1, lt], [4, 4, 2, 1, lt], [3, 3, 1, 1, '#ffffff'],
    ];
    case 'core': return [
      [4, 1, 2, 7, md], [1, 3, 7, 2, md],
      [3, 2, 4, 4, lt], [4, 3, 2, 2, '#ffffff'],
    ];
    default: return [[3, 3, 4, 4, md]];
  }
}

// ------------------------------------------------------------------- baking

const baked = new Map();

/** Icon baked at 1:1 (10x10). Used for world rendering — one blit per item. */
export function itemIconCanvas(id, scale = 1) {
  const key = id + '@' + scale;
  if (baked.has(key)) return baked.get(key);
  const it = ITEMS[id];
  const c = document.createElement('canvas');
  c.width = ICON * scale;
  c.height = ICON * scale;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.scale(scale, scale);
  if (it) outlined(g, shapeRects(it.shape, it.col), 0, 0, OUTLINE);
  baked.set(key, c);
  return c;
}

/** Blit an item icon with its top-left at (x,y) in world pixels. */
export function drawItem(ctx, id, x, y) {
  const c = itemIconCanvas(id, 1);
  if (c) ctx.drawImage(c, x | 0, y | 0);
}

/** Clone of a cached icon canvas, safe to insert into the DOM repeatedly. */
export function itemIconEl(id, scale = 2) {
  const src = itemIconCanvas(id, scale);
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  c.className = 'pxi';
  c.style.width = ICON * scale + 'px';
  c.style.height = ICON * scale + 'px';
  c.getContext('2d').drawImage(src, 0, 0);
  return c;
}
