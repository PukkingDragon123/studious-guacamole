// Item catalogue + 8x8 pixel icons drawn procedurally (no image assets).

export const ITEMS = {
  // --- raw, pulled from the reef by worker eels ---
  pearl:    { name: 'Pearl',        value: 6,   shape: 'orb',    col: ['#fff6fb', '#e9c8dd', '#9d7b95'] },
  ore:      { name: 'Nickel Ore',   value: 3,   shape: 'rock',   col: ['#a89684', '#75634f', '#463a2d'] },
  kelp:     { name: 'Kelp',         value: 2,   shape: 'leaf',   col: ['#9ee06a', '#4f9c3a', '#2c5d21'] },
  silica:   { name: 'Silica Sand',  value: 2,   shape: 'grain',  col: ['#f2dfa6', '#c7a95f', '#8a7233'] },
  crystal:  { name: 'Abyss Crystal',value: 26,  shape: 'gem',    col: ['#e6c6ff', '#a463f0', '#59259c'] },

  // --- refined ---
  ingot:    { name: 'Nickel Ingot', value: 10,  shape: 'bar',    col: ['#dfe9f2', '#8fa3b5', '#4d5c69'] },
  fiber:    { name: 'Kelp Fiber',   value: 8,   shape: 'spool',  col: ['#cbe8a0', '#7cae52', '#42642c'] },
  glass:    { name: 'Sea Glass',    value: 9,   shape: 'pane',   col: ['#c8f6ff', '#63c3d8', '#2a7285'] },
  wire:     { name: 'Copper Wire',  value: 7,   shape: 'coil',   col: ['#ffbe7d', '#d1763a', '#7d3f19'] },

  // --- components (gears & parts double as build currency at the Vault) ---
  gear:     { name: 'Gear',         value: 30,  shape: 'gear',   col: ['#f3cd7e', '#c08d33', '#6f4d14'] },
  circuit:  { name: 'Circuit',      value: 55,  shape: 'board',  col: ['#8ff0a8', '#2f9a56', '#14472b'] },
  part:     { name: 'Machine Part', value: 88,  shape: 'part',   col: ['#e4eef7', '#93a7ba', '#3f4d5a'] },

  // --- finished goods, shipped for money ---
  necklace: { name: 'Pearl Necklace', value: 58, shape: 'necklace', col: ['#fff6fb', '#f0d27a', '#a97f24'] },
  drive:    { name: 'Eel Drive',      value: 420, shape: 'drive',   col: ['#9ff5ff', '#2b9ec2', '#12495e'] },
  core:     { name: 'Volt Core',      value: 900, shape: 'core',    col: ['#f0dcff', '#a86bff', '#4c1f96'] },
};

// Items the Vault can bank as build/research currency.
export const BANKABLE = { gear: 'gear', part: 'part', core: 'core' };

for (const [id, it] of Object.entries(ITEMS)) it.id = id;

const px = (ctx, x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };

/**
 * Draw an 8x8 item icon with its top-left at (x,y), in 1:1 pixel space.
 * Shapes are hand-placed rectangles so each item reads at a glance on a belt.
 */
export function drawItem(ctx, id, x, y) {
  const it = ITEMS[id];
  if (!it) return;
  const [lt, md, dk] = it.col;
  switch (it.shape) {
    case 'orb':
      px(ctx, x + 2, y + 1, 4, 6, md); px(ctx, x + 1, y + 2, 6, 4, md);
      px(ctx, x + 2, y + 2, 2, 2, lt); px(ctx, x + 3, y + 5, 3, 1, dk); px(ctx, x + 6, y + 3, 1, 2, dk);
      break;
    case 'rock':
      px(ctx, x + 1, y + 3, 6, 4, md); px(ctx, x + 2, y + 1, 4, 3, md);
      px(ctx, x + 2, y + 2, 2, 2, lt); px(ctx, x + 5, y + 4, 2, 2, dk); px(ctx, x + 1, y + 6, 6, 1, dk);
      break;
    case 'leaf':
      px(ctx, x + 3, y + 1, 2, 6, md); px(ctx, x + 1, y + 2, 2, 3, md); px(ctx, x + 5, y + 3, 2, 3, md);
      px(ctx, x + 3, y + 1, 1, 4, lt); px(ctx, x + 4, y + 5, 1, 2, dk);
      break;
    case 'grain':
      px(ctx, x + 1, y + 5, 6, 2, md); px(ctx, x + 2, y + 3, 4, 2, md); px(ctx, x + 3, y + 2, 2, 1, lt);
      px(ctx, x + 1, y + 6, 6, 1, dk); px(ctx, x + 2, y + 4, 1, 1, lt);
      break;
    case 'gem':
      px(ctx, x + 3, y + 0, 2, 1, lt); px(ctx, x + 2, y + 1, 4, 5, md); px(ctx, x + 3, y + 6, 2, 1, dk);
      px(ctx, x + 3, y + 1, 1, 4, lt); px(ctx, x + 5, y + 2, 1, 3, dk);
      break;
    case 'bar':
      px(ctx, x + 1, y + 3, 6, 3, md); px(ctx, x + 1, y + 3, 6, 1, lt); px(ctx, x + 1, y + 5, 6, 1, dk);
      px(ctx, x + 2, y + 2, 4, 1, md);
      break;
    case 'spool':
      px(ctx, x + 1, y + 2, 6, 4, md); px(ctx, x + 1, y + 2, 6, 1, lt);
      px(ctx, x + 2, y + 3, 1, 3, lt); px(ctx, x + 4, y + 3, 1, 3, dk); px(ctx, x + 1, y + 5, 6, 1, dk);
      break;
    case 'pane':
      px(ctx, x + 1, y + 1, 6, 6, md); px(ctx, x + 2, y + 2, 2, 2, lt);
      px(ctx, x + 1, y + 1, 6, 1, lt); px(ctx, x + 1, y + 6, 6, 1, dk); px(ctx, x + 6, y + 2, 1, 4, dk);
      break;
    case 'coil':
      px(ctx, x + 1, y + 2, 6, 1, md); px(ctx, x + 1, y + 4, 6, 1, md); px(ctx, x + 1, y + 6, 6, 1, md);
      px(ctx, x + 1, y + 2, 2, 1, lt); px(ctx, x + 5, y + 4, 2, 1, lt); px(ctx, x + 6, y + 2, 1, 3, dk);
      break;
    case 'gear':
      px(ctx, x + 2, y + 1, 4, 6, md); px(ctx, x + 1, y + 2, 6, 4, md);
      px(ctx, x + 3, y + 3, 2, 2, dk); px(ctx, x + 2, y + 2, 2, 1, lt); px(ctx, x + 1, y + 3, 1, 2, lt);
      px(ctx, x + 5, y + 5, 2, 1, dk); px(ctx, x + 0, y + 3, 1, 2, md); px(ctx, x + 7, y + 3, 1, 2, md);
      break;
    case 'board':
      px(ctx, x + 1, y + 1, 6, 6, md); px(ctx, x + 2, y + 2, 2, 2, lt); px(ctx, x + 5, y + 2, 1, 1, lt);
      px(ctx, x + 2, y + 5, 4, 1, dk); px(ctx, x + 5, y + 4, 1, 2, lt); px(ctx, x + 1, y + 6, 6, 1, dk);
      break;
    case 'part':
      px(ctx, x + 1, y + 2, 6, 4, md); px(ctx, x + 3, y + 1, 2, 6, md);
      px(ctx, x + 3, y + 3, 2, 2, dk); px(ctx, x + 1, y + 2, 3, 1, lt); px(ctx, x + 4, y + 5, 3, 1, dk);
      break;
    case 'necklace':
      px(ctx, x + 1, y + 2, 1, 3, it.col[1]); px(ctx, x + 6, y + 2, 1, 3, it.col[1]);
      px(ctx, x + 2, y + 5, 4, 1, it.col[1]); px(ctx, x + 2, y + 1, 4, 1, it.col[1]);
      px(ctx, x + 3, y + 6, 2, 1, lt); px(ctx, x + 2, y + 4, 1, 1, lt); px(ctx, x + 5, y + 4, 1, 1, lt);
      px(ctx, x + 3, y + 2, 2, 1, lt);
      break;
    case 'drive':
      px(ctx, x + 1, y + 1, 6, 6, it.col[2]); px(ctx, x + 2, y + 2, 4, 4, md);
      px(ctx, x + 3, y + 3, 2, 2, lt); px(ctx, x + 0, y + 3, 1, 2, md); px(ctx, x + 7, y + 3, 1, 2, md);
      px(ctx, x + 2, y + 2, 1, 1, lt);
      break;
    case 'core':
      px(ctx, x + 3, y + 0, 2, 8, md); px(ctx, x + 0, y + 3, 8, 2, md);
      px(ctx, x + 2, y + 2, 4, 4, lt); px(ctx, x + 3, y + 3, 2, 2, '#fff');
      break;
  }
}

/** Icon on its own small canvas — used by DOM widgets (hotbar, tooltips). */
const iconCache = new Map();
export function itemIconCanvas(id, scale = 2) {
  const key = id + '@' + scale;
  if (iconCache.has(key)) return iconCache.get(key);
  const c = document.createElement('canvas');
  c.width = 8 * scale; c.height = 8 * scale;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.scale(scale, scale);
  drawItem(g, id, 0, 0);
  iconCache.set(key, c);
  return c;
}

/** Clone of a cached icon canvas, safe to insert into the DOM repeatedly. */
export function itemIconEl(id, scale = 2) {
  const src = itemIconCanvas(id, scale);
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  c.style.width = src.width + 'px'; c.style.height = src.height + 'px';
  c.getContext('2d').drawImage(src, 0, 0);
  return c;
}
