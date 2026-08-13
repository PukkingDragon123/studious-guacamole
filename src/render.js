// Renderer. Everything is painted into a low-resolution offscreen buffer at
// 1 world pixel = 1 buffer pixel, then blitted to the visible canvas with
// nearest-neighbour scaling. That is what keeps the pixel art honest: no
// half-pixel seams, no smoothing, at any zoom level.

import { TILE, machineSprite, windowRect, drawEel, drawBelt, drawCog, drawBolt, drawNeedle,
         gaugePos, outlined, px, shade, OUTLINE } from './sprites.js';
import { BUILDINGS, TIER_SPEED } from './buildings.js';
import { drawItem, ITEMS } from './items.js';
import { drawText } from './font.js';
import { GRID_H, FLOOR_Y, START_W, BAY_W } from './world.js';
import { DIRS, clamp, hash2, TAU } from './util.js';

const WORLD_TOP = -96;     // open water above the factory
const SEABED = GRID_H * TILE;

export class Renderer {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.game = game;
    this.buf = document.createElement('canvas');
    this.g = this.buf.getContext('2d', { alpha: false });
    this.scale = 3;
    this.cam = { x: 0, y: 0 };
    this.bgGrad = null;
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = window.innerWidth, cssH = window.innerHeight;
    this.canvas.width = Math.floor(cssW * dpr);
    this.canvas.height = Math.floor(cssH * dpr);
    this.canvas.style.width = cssW + 'px';
    this.canvas.style.height = cssH + 'px';
    this.dpr = dpr;
    this.viewW = Math.ceil(cssW / this.scale);
    this.viewH = Math.ceil(cssH / this.scale);
    this.buf.width = this.viewW;
    this.buf.height = this.viewH;
    this.g.imageSmoothingEnabled = false;
    this.ctx.imageSmoothingEnabled = false;
    this.bgGrad = null;
    this.clampCam();
  }

  setScale(s) {
    this.scale = clamp(s, 2, 5);
    this.resize();
  }

  clampCam() {
    // the extra margin lets you peer at the unleased reef you are about to buy
    const worldW = this.game.world.unlockedW * TILE + 300;
    const maxX = Math.max(-60, worldW - this.viewW);
    this.cam.x = clamp(this.cam.x, -60, maxX);
    const bottom = SEABED + 30; // a sliver of seabed under the foundation
    const worldH = bottom - WORLD_TOP;
    if (this.viewH >= worldH) this.cam.y = WORLD_TOP - (this.viewH - worldH) / 2;
    else this.cam.y = clamp(this.cam.y, WORLD_TOP, bottom - this.viewH);
  }

  /** Frame the factory floor: the useful part of the world, bottom-anchored. */
  focusFloor() {
    this.cam.y = SEABED + 30 - this.viewH;
    this.clampCam();
  }

  screenToWorld(sx, sy) {
    return { x: sx / this.scale + this.cam.x, y: sy / this.scale + this.cam.y };
  }

  worldToTile(wx, wy) {
    return { x: Math.floor(wx / TILE), y: Math.floor(wy / TILE) };
  }

  render(t, view) {
    const g = this.g;
    const { world } = this.game;
    this.clampCam();
    const camX = Math.round(this.cam.x), camY = Math.round(this.cam.y);

    this.drawBackground(g, t, camX, camY);

    g.save();
    g.translate(-camX, -camY);

    const x0 = Math.floor(camX / TILE) - 4, x1 = Math.ceil((camX + this.viewW) / TILE) + 4;

    this.drawBackWall(g, t, x0, x1);
    this.drawFloor(g, t, x0, x1);
    if (view.showGrid) this.drawGrid(g, x0, x1);
    this.drawBelts(g, t, camX);
    this.drawEntities(g, t, camX, view);
    this.drawItems(g, camX);
    this.drawPowerArcs(g, t, camX);
    this.drawParticles(g);
    this.drawFloatText(g);
    if (view.preview) this.drawPreview(g, view.preview, t);
    if (view.hover && !view.preview) this.outline(g, view.hover, '#7ef7ff', 0.5 + Math.sin(t * 6) * 0.2);
    if (view.selected) this.outline(g, view.selected, '#ffc447', 1);

    g.restore();

    this.drawBrownout(g, t);
    this.drawMinimap(g, view);
    this.blit();
  }

  blit() {
    const c = this.ctx;
    c.imageSmoothingEnabled = false;
    c.drawImage(this.buf, 0, 0, this.buf.width, this.buf.height,
      0, 0, this.canvas.width, this.canvas.height);
  }

  // ------------------------------------------------------------- backdrop

  drawBackground(g, t, camX, camY) {
    if (!this.bgGrad) {
      const grad = g.createLinearGradient(0, 0, 0, this.viewH);
      grad.addColorStop(0, '#06283a');
      grad.addColorStop(0.45, '#052033');
      grad.addColorStop(1, '#03121e');
      this.bgGrad = grad;
    }
    g.fillStyle = this.bgGrad;
    g.fillRect(0, 0, this.viewW, this.viewH);

    // god rays slanting down through the water
    g.save();
    g.globalAlpha = 0.05;
    g.fillStyle = '#9fe8ff';
    for (let i = 0; i < 7; i++) {
      const bx = ((i * 137 - camX * 0.15 + t * 3) % (this.viewW + 260)) - 130;
      g.beginPath();
      g.moveTo(bx, 0);
      g.lineTo(bx + 26, 0);
      g.lineTo(bx + 96 + Math.sin(t * 0.3 + i) * 10, this.viewH);
      g.lineTo(bx + 44 + Math.sin(t * 0.3 + i) * 10, this.viewH);
      g.closePath();
      g.fill();
    }
    g.restore();

    // parallax layers of kelp + rock silhouettes, visible over the wild reef
    this.drawParallax(g, t, camX, camY, 0.25, '#08293a', 78, 1);
    this.drawParallax(g, t, camX, camY, 0.45, '#0b3547', 56, 2);
    this.drawFish(g, t, camX, camY);

    // marine snow drifting through the whole column
    g.fillStyle = '#bfe9ff';
    for (let i = 0; i < 90; i++) {
      const sx = (hash2(i, 3) * 2000 - camX * 0.55) % (this.viewW + 20);
      const drift = Math.sin(t * 0.6 + i) * 4;
      const sy = (hash2(i, 9) * this.viewH + t * (6 + hash2(i, 11) * 10)) % this.viewH;
      g.globalAlpha = 0.12 + hash2(i, 5) * 0.22;
      g.fillRect(Math.round((sx + this.viewW + 20) % (this.viewW + 20) + drift), Math.round(sy), 1, 1);
    }
    g.globalAlpha = 1;
  }

  /** Small shoals drifting through the open water beyond the leased bay. */
  drawFish(g, t, camX, camY) {
    const groundY = SEABED - camY;
    for (let i = 0; i < 12; i++) {
      const speed = 7 + hash2(i, 21) * 11;
      const dirRight = hash2(i, 31) > 0.5;
      const span = this.viewW + 80;
      let fx = (hash2(i, 41) * span + t * speed * (dirRight ? 1 : -1) - camX * 0.5) % span;
      if (fx < 0) fx += span;
      fx -= 40;
      const fy = groundY - 30 - hash2(i, 51) * 150 + Math.sin(t * 1.4 + i) * 5;
      if (fy < 0 || fy > this.viewH) continue;
      const s = hash2(i, 61) > 0.75 ? 2 : 1;
      const col = hash2(i, 71) > 0.6 ? '#0d3a4c' : '#0b3040';
      const x = Math.round(fx), y = Math.round(fy);
      px(g, x, y, 4 * s, 2 * s, col);
      px(g, x + (dirRight ? -1 : 4) * s, y - s, 2 * s, 1 * s, col); // tail fin
      px(g, x + (dirRight ? -1 : 4) * s, y + 2 * s, 2 * s, 1 * s, col);
    }
  }

  drawParallax(g, t, camX, camY, depth, color, baseH, layer) {
    const groundY = Math.round(SEABED - camY + 20) - layer * 6;
    g.fillStyle = color;
    const off = camX * depth;
    for (let i = -2; i < this.viewW / 22 + 4; i++) {
      const wx = i * 22 + Math.floor(-off % 22);
      const seed = Math.floor((i * 22 + off) / 22);
      const h = baseH * (0.5 + hash2(seed, layer) * 0.9);
      const sway = Math.sin(t * 0.7 + seed * 0.6) * (3 + layer);
      // kelp stalk
      for (let s = 0; s < h; s += 4) {
        const w = 3 + (layer === 1 ? 1 : 0);
        const bend = (s / h) * sway;
        g.fillRect(Math.round(wx + bend), Math.round(groundY - s), w, 4);
        if (s % 12 === 0) g.fillRect(Math.round(wx + bend - 3), Math.round(groundY - s), 3, 2);
      }
    }
    // rocky ridge along the bottom of each layer
    for (let i = -1; i < this.viewW / 14 + 2; i++) {
      const wx = i * 14 + Math.floor(-off % 14);
      const seed = Math.floor((i * 14 + off) / 14);
      const h = 6 + hash2(seed, 40 + layer) * 16;
      g.fillRect(Math.round(wx), Math.round(groundY - h), 15, Math.round(h + 30));
      // bioluminescent anemones clinging to the rocks
      if (layer === 2 && hash2(seed, 90) > 0.82) {
        const gx = Math.round(wx + 5), gy = Math.round(groundY - h - 3);
        const pulse = 0.35 + Math.abs(Math.sin(t * 1.6 + seed)) * 0.5;
        g.fillStyle = '#2f9ab0';
        g.globalAlpha = pulse;
        g.fillRect(gx, gy, 2, 3);
        g.fillRect(gx - 1, gy - 1, 4, 1);
        g.globalAlpha = 1;
        g.fillStyle = color;
      }
    }
  }

  // -------------------------------------------------------------- structure

  /**
   * The leased floor gets a riveted factory wall; everything east of the lease
   * stays wild open reef, so buying a bay visibly industrialises the ocean.
   */
  drawBackWall(g, t, x0, x1) {
    const world = this.game.world;
    const wallTop = -TILE * 3;
    const wallBot = FLOOR_Y * TILE;
    const a = Math.max(0, x0);
    const b = Math.min(x1, world.unlockedW);
    if (b <= a) { this.drawLeaseSign(g, t, x0, x1); return; }
    const wpx = (b - a) * TILE;

    // 1 — base plate
    px(g, a * TILE, wallTop, wpx, wallBot - wallTop, '#08202f');

    // 2 — 32px panels with seams, bolts and weathering
    for (let tx = a - (a % 2); tx < b; tx += 2) {
      for (let ty = -3; ty < FLOOR_Y; ty += 2) {
        const n = hash2(tx, ty);
        const base = n > 0.88 ? '#0b2c3e' : n > 0.5 ? '#092637' : '#082130';
        px(g, tx * TILE, ty * TILE, TILE * 2, TILE * 2, base);
        px(g, tx * TILE, ty * TILE, TILE * 2, 1, '#0e3446');
        px(g, tx * TILE, ty * TILE, 1, TILE * 2, '#0c2d3f');
        px(g, tx * TILE + TILE * 2 - 1, ty * TILE, 1, TILE * 2, '#051622');
        px(g, tx * TILE, ty * TILE + TILE * 2 - 1, TILE * 2, 1, '#051622');
        // bolts
        px(g, tx * TILE + 2, ty * TILE + 2, 2, 2, '#0f394c');
        px(g, tx * TILE + TILE * 2 - 4, ty * TILE + 2, 2, 2, '#0f394c');
        // rust / algae creep
        if (n > 0.93) px(g, tx * TILE + 3, ty * TILE + TILE, 9, 3, '#0d3a2f');
        if (n < 0.06) px(g, tx * TILE + TILE, ty * TILE + 4, 5, 8, '#0a2a3a');
      }
    }

    // 3 — hanging cable loops
    for (let tx = a - (a % 5); tx < b; tx += 5) {
      const x = tx * TILE, sag = 5 + hash2(tx, 3) * 4;
      for (let i = 0; i <= TILE * 5; i += 2) {
        const f = i / (TILE * 5);
        const y = -TILE * 2 + Math.sin(f * Math.PI) * sag;
        px(g, x + i, Math.round(y), 2, 1, '#061c27');
      }
    }

    // 4 — support columns every 6 tiles
    for (let tx = a - (a % 6); tx < b; tx += 6) {
      px(g, tx * TILE + 6, wallTop, 4, wallBot - wallTop, '#0b2735');
      px(g, tx * TILE + 6, wallTop, 1, wallBot - wallTop, '#164a61');
      for (let ty = wallTop; ty < wallBot; ty += 24) px(g, tx * TILE + 4, ty, 8, 3, '#0d2f40');
    }

    // 5 — wall lamps with pixel light cones
    for (let tx = a - (a % 11); tx < b; tx += 11) {
      const lx = tx * TILE + 8, ly = -TILE * 2 + 6;
      px(g, lx - 3, ly, 6, 4, '#123b4d');
      px(g, lx - 2, ly + 4, 4, 2, '#ffd98a');
      g.globalAlpha = 0.05;
      g.fillStyle = '#ffe9b0';
      for (let s = 0; s < 3; s++) {
        const h = 46 + s * 46, w = 6 + s * 16;
        g.beginPath();
        g.moveTo(lx - 3, ly + 6); g.lineTo(lx + 3, ly + 6);
        g.lineTo(lx + w, ly + 6 + h); g.lineTo(lx - w, ly + 6 + h);
        g.closePath(); g.fill();
      }
      g.globalAlpha = 1;
    }

    // 6 — ceiling gantry + power bus with insulators
    px(g, a * TILE, wallTop - 10, wpx, 7, '#0e2c3c');
    px(g, a * TILE, wallTop - 10, wpx, 1, '#2b6b80');
    px(g, a * TILE, wallTop - 3, wpx, 2, '#051822');
    for (let tx = a; tx < b; tx += 3) {
      px(g, tx * TILE + 6, wallTop - 2, 3, 5, '#7a5a20');
      px(g, tx * TILE + 5, wallTop + 3, 5, 2, '#c98b3a');
    }

    // 7 — pipe run hugging the floor, behind everything
    const py = wallBot - 9;
    px(g, a * TILE, py, wpx, 6, '#123a2c');
    px(g, a * TILE, py, wpx, 1, '#1f6b4c');
    px(g, a * TILE, py + 5, wpx, 1, '#061a12');
    for (let tx = a - (a % 4); tx < b; tx += 4) px(g, tx * TILE, py - 1, 3, 8, '#1a4a38');

    // 8 — hazard stripe along the top of the foundation
    for (let x = a * TILE; x < b * TILE; x += 8) {
      px(g, x, wallBot - 3, 4, 3, '#d8b23a');
      px(g, x + 4, wallBot - 3, 4, 3, '#1b2b36');
    }

    this.drawLeaseSign(g, t, x0, x1);
  }

  /** Hazard fence and signage at the eastern edge of the lease. */
  drawLeaseSign(g, t, x0, x1) {
    const world = this.game.world;
    if (world.unlockedW >= world.w) return;
    const bx = world.unlockedW * TILE;
    if (bx < x0 * TILE - 120 || bx > x1 * TILE + 120) return;
    const wallBot = FLOOR_Y * TILE;
    for (let ty = -TILE * 3; ty < wallBot; ty += 8)
      px(g, bx - 3, ty, 6, 4, (Math.floor(ty / 8) % 2 === 0) ? '#d8b23a' : '#22323c');

    const bay = Math.floor((world.unlockedW - START_W) / BAY_W) + 2;
    const cy = (FLOOR_Y - 5) * TILE;
    px(g, bx + 10, cy, 88, 24, '#08202c');
    px(g, bx + 10, cy, 88, 1, '#1d5a72');
    px(g, bx + 10, cy + 23, 88, 1, '#03101a');
    px(g, bx + 12, cy + 2, 84, 20, '#061a24');
    drawText(g, 'BAY ' + 'I'.repeat(Math.min(bay, 5)), bx + 15, cy + 5, { color: '#ffc447', shadow: '#000' });
    drawText(g, 'UNLEASED REEF', bx + 15, cy + 14, { color: '#5f8ba3' });
    // survey post sunk into the seabed
    px(g, bx + 50, cy + 24, 3, (FLOOR_Y * TILE) - (cy + 24), '#12303c');
  }

  drawFloor(g, t, x0, x1) {
    const y = FLOOR_Y * TILE;
    const lease = this.game.world.unlockedW;
    for (let tx = x0; tx < x1; tx++) {
      const x = tx * TILE;
      if (tx < lease) {
        // engineered steel foundation
        px(g, x, y, TILE, TILE, '#153241');
        px(g, x, y, TILE, 2, '#2e6c85');
        px(g, x, y + TILE - 3, TILE, 3, '#071722');
        px(g, x, y + 2, 1, TILE - 5, '#0d2634');
        px(g, x + 3, y + 5, 2, 2, '#3d7f99');
        px(g, x + 11, y + 5, 2, 2, '#3d7f99');
      } else {
        // wild seabed: sand, pebbles, the odd anemone
        px(g, x, y, TILE, TILE, '#123041');
        px(g, x, y, TILE, 2 + Math.round(hash2(tx, 5) * 2), '#1b4356');
        const n = hash2(tx, 13);
        if (n > 0.7) px(g, x + 4, y + 5, 4, 3, '#0d2534');
        if (n < 0.12) {
          px(g, x + 6, y - 4, 3, 5, '#1c4a3c');
          px(g, x + 5, y - 6, 5, 3, '#2f7d63');
        }
      }
    }
    // sediment below the foundation
    const w = (x1 - x0) * TILE;
    px(g, x0 * TILE, y + TILE, w, 60, '#0a1a25');
    for (let tx = x0; tx < x1; tx++) {
      const h = 2 + hash2(tx, 77) * 5;
      px(g, tx * TILE, y + TILE, TILE, h, '#122a38');
    }
  }

  drawGrid(g, x0, x1) {
    const world = this.game.world;
    g.globalAlpha = 0.16;
    g.fillStyle = '#7ef7ff';
    for (let tx = Math.max(0, x0); tx < Math.min(x1, world.unlockedW + 1); tx++)
      g.fillRect(tx * TILE, -TILE * 2, 1, (FLOOR_Y + 2) * TILE);
    for (let ty = -2; ty <= FLOOR_Y; ty++)
      g.fillRect(Math.max(0, x0) * TILE, ty * TILE, (Math.min(x1, world.unlockedW) - Math.max(0, x0)) * TILE, 1);
    g.globalAlpha = 1;
  }

  // ------------------------------------------------------------------ belts

  drawBelts(g, t, camX) {
    const world = this.game.world;
    const scroll = t * 12 * this.game.mods.belt * (this.game.paused ? 0 : 1);
    for (const b of world.belts) {
      const wx = b.x * TILE, wy = b.y * TILE;
      if (wx < camX - TILE || wx > camX + this.viewW) continue;
      drawBelt(g, wx, wy, b.dir, scroll, '#8fb6cc');
    }
  }

  drawItems(g, camX) {
    const world = this.game.world;
    for (const b of world.belts) {
      if (!b.items.length) continue;
      const wx = b.x * TILE, wy = b.y * TILE;
      if (wx < camX - TILE * 2 || wx > camX + this.viewW + TILE) continue;
      const d = DIRS[b.dir];
      for (const it of b.items) {
        // items travel from the entry edge to the exit edge along the belt axis
        let fx, fy;
        if (d.dx === 1) { fx = wx + it.t * TILE - 5; fy = wy + 3; }
        else if (d.dx === -1) { fx = wx + (1 - it.t) * TILE - 5; fy = wy + 3; }
        else if (d.dy === 1) { fx = wx + 3; fy = wy + it.t * TILE - 5; }
        else { fx = wx + 3; fy = wy + (1 - it.t) * TILE - 5; }
        px(g, Math.round(fx) + 2, Math.round(fy) + 9, 7, 1, '#00000055');
        drawItem(g, it.id, Math.round(fx), Math.round(fy));
      }
    }
  }

  // --------------------------------------------------------------- machines

  drawEntities(g, t, camX, view) {
    const world = this.game.world;
    for (const e of world.entities) {
      const wx = e.x * TILE, wy = e.y * TILE;
      if (wx + e.w * TILE < camX - 16 || wx > camX + this.viewW + 16) continue;
      const def = BUILDINGS[e.defId];
      g.drawImage(machineSprite(e.defId), wx, wy);
      this.drawLive(g, e, def, wx, wy, t);
      this.drawMachineFx(g, e, def, wx, wy, t);
      this.drawStatus(g, e, def, wx, wy, t);
    }
  }

  /** The animated contents of a machine: eels, flames, cogs, cranes. */
  drawLive(g, e, def, wx, wy, t) {
    const r = windowRect(def);
    const rx = wx + r.x, ry = wy + r.y;
    const anim = e.anim;
    const powered = this.game.world.powerRatio > 0.01;

    g.save();
    g.beginPath();
    g.rect(rx, ry, r.w, r.h);
    g.clip();

    switch (def.art) {
      case 'gen': {
        // bubbles + a coiled eel that flashes when the grid is live
        this.tankBubbles(g, e, rx, ry, r, anim);
        const flick = 0.55 + Math.abs(Math.sin(anim * 7 + e.phase)) * 0.45;
        drawEel(g, {
          x: rx + r.w / 2, y: ry + r.h / 2 + Math.sin(anim * 1.3 + e.phase) * 2,
          len: def.big ? 34 : 28, thick: def.big ? 7 : 6,
          color: shade(def.eel || '#f2e35c', flick * 0.24 - 0.08),
          t: anim, phase: e.phase, amp: 3, speed: 3.4,
          facing: Math.cos(anim * 0.7 + e.phase) > 0 ? 1 : -1, charged: powered,
        });
        if (def.big) drawEel(g, { x: rx + r.w / 2 - 4, y: ry + 5, len: 22, thick: 4, color: shade(def.eel, -0.15), t: anim, phase: e.phase + 2, amp: 2, speed: 4, facing: -1, charged: powered });
        // internal arcs
        for (let i = 0; i < 2; i++) {
          if ((Math.sin(anim * 9 + i * 2 + e.phase) > 0.72)) {
            drawBolt(g, rx + 4 + i * 14, ry + 3, rx + 12 + i * 14, ry + r.h - 4, '#dffcff', e.id + i, 5);
          }
        }
        break;
      }
      case 'tank': {
        this.tankBubbles(g, e, rx, ry, r, anim);
        const swim = Math.sin(anim * 0.9 + e.phase);
        const facing = Math.cos(anim * 0.9 + e.phase) > 0 ? 1 : -1;
        drawEel(g, {
          x: rx + r.w / 2 + swim * (r.w / 2 - 13), y: ry + r.h / 2 + 1 + Math.sin(anim * 1.7 + e.phase) * 3,
          len: 28, thick: 6, color: def.eel || '#7bd66a',
          t: anim, phase: e.phase, amp: 3, speed: 3, facing,
        });
        const swim2 = Math.sin(anim * 1.2 + e.phase + 2);
        drawEel(g, {
          x: rx + r.w / 2 - swim2 * (r.w / 2 - 10), y: ry + 6 + Math.cos(anim * 1.2 + e.phase) * 2,
          len: 17, thick: 4, color: shade(def.eel || '#7bd66a', -0.18),
          t: anim, phase: e.phase + 1.5, amp: 2, speed: 3.6,
          facing: Math.cos(anim * 1.2 + e.phase + 2) > 0 ? -1 : 1,
        });
        break;
      }
      case 'furnace': {
        const heat = e.active ? 1 : 0.22;
        const glow = def.glow || '#ff9a3c';
        px(g, rx, ry, r.w, r.h, '#160c08');
        // bed of coals
        g.globalAlpha = heat;
        px(g, rx + 1, ry + r.h - 4, r.w - 2, 3, shade(glow, -0.35));
        px(g, rx + 2, ry + r.h - 3, r.w - 4, 1, glow);
        // flame tongues licking upward, each with its own beat
        for (let i = 0; i < 5; i++) {
          const beat = Math.sin(anim * 9 + i * 1.7 + e.phase);
          const h = Math.round((3 + beat * 2.4 + (i % 2)) * heat) + 2;
          const fx = rx + 2 + i * 4;
          const top = ry + r.h - 4 - h;
          px(g, fx, top, 3, h, glow);
          px(g, fx, top, 3, 1, shade(glow, 0.45));
          px(g, fx + 1, top - 1, 1, 1, shade(glow, 0.6));
        }
        // embers drifting up the flue
        for (let i = 0; i < 3; i++) {
          const fy = ry + r.h - 6 - ((anim * 20 + i * 11) % (r.h - 3));
          g.globalAlpha = heat * 0.8;
          px(g, rx + 4 + i * 6, Math.round(fy), 1, 1, shade(glow, 0.55));
        }
        g.globalAlpha = 1;
        break;
      }
      case 'shop': {
        px(g, rx, ry, r.w, r.h, '#101b24');
        const spin = e.active ? anim * 2.2 : anim * 0.15;
        drawCog(g, rx + 11, ry + 11, 8, spin, '#cfd9e2', '#8b9aa8', '#3b4753');
        drawCog(g, rx + 11 + 13, ry + 11 + 9, 5, -spin * 1.6 + 0.4, '#e2b56a', '#a97f34', '#4d3714');
        // sparks when it is actually cutting
        if (e.active && Math.sin(anim * 14) > 0.5) {
          px(g, rx + 18, ry + 16, 2, 1, '#fff3c4');
          px(g, rx + 21, ry + 18, 1, 1, '#ffd76a');
        }
        break;
      }
      case 'bench': {
        px(g, rx, ry, r.w, r.h, '#0b1a22');
        // work light + a shuttling assembly arm
        const armX = rx + 4 + (Math.sin(anim * (e.active ? 3.4 : 0.5)) * 0.5 + 0.5) * (r.w - 12);
        px(g, rx + 2, ry + r.h - 4, r.w - 4, 3, '#16323f');
        px(g, Math.round(armX), ry + 2, 3, r.h - 8, '#7d8b98');
        px(g, Math.round(armX) - 1, ry + r.h - 8, 5, 3, '#c3cfda');
        if (e.active) px(g, Math.round(armX), ry + r.h - 6, 3, 2, '#ffe066');
        for (let i = 0; i < 3; i++) {
          const on = e.active && ((anim * 4 + i) % 3) < 1;
          px(g, rx + 2 + i * 4, ry + 2, 3, 2, on ? '#7ef7ff' : '#123845');
        }
        break;
      }
      case 'dock': {
        px(g, rx, ry, r.w, r.h, '#0c2029');
        const bob = Math.sin(anim * 1.6) * 2;
        px(g, rx + 6, ry + 2 + bob, 12, 9, '#8a5a1d');
        px(g, rx + 7, ry + 3 + bob, 10, 7, '#c58a3a');
        px(g, rx + 7, ry + 3 + bob, 10, 1, '#f0c070');
        px(g, rx + 11, ry - 6 + bob, 2, 8, '#5d6f7e');
        // waterline ripple
        for (let i = 0; i < r.w; i += 4) px(g, rx + i, ry + r.h - 3 + Math.round(Math.sin(anim * 3 + i) * 1), 3, 1, '#2b6b7d');
        break;
      }
      case 'vault': {
        const spin = anim * 0.8;
        const cx = rx + r.w / 2, cy = ry + r.h / 2;
        px(g, cx - 7, cy - 7, 14, 14, '#0d2432');
        drawCog(g, Math.round(cx), Math.round(cy), 6, spin, '#dfe9f2', '#9fb4c4', '#3c4c58');
        px(g, Math.round(cx + Math.cos(spin) * 4) - 1, Math.round(cy + Math.sin(spin) * 4) - 1, 2, 2, '#ffc447');
        break;
      }
    }
    g.restore();

    // glass sheen over inhabited tanks, drawn outside the clip for a clean edge
    if (def.art === 'tank' || def.art === 'gen') {
      g.globalAlpha = 0.10;
      px(g, rx + 1, ry + 1, r.w - 2, 2, '#ffffff');
      g.globalAlpha = 1;
    }
  }

  /**
   * Effects that live outside the machine window: exhaust bubbles, hot glow,
   * delivery sparks. Drawn unclipped so they spill into the water.
   */
  drawMachineFx(g, e, def, wx, wy, t) {
    const anim = e.anim;
    if (def.art === 'furnace' && e.active) {
      // exhaust bubbles rising out of the chimney and wobbling as they climb
      for (let i = 0; i < 5; i++) {
        const life = ((anim * 16 + i * 11) % 34);
        const bx = wx + 38 + Math.sin((life + i * 3) * 0.25) * 3;
        const by = wy - life;
        const s = life < 8 ? 1 : life < 20 ? 2 : 3;
        g.globalAlpha = clamp(1 - life / 34, 0, 1) * 0.5;
        px(g, Math.round(bx), Math.round(by), s, s, '#bfe9ff');
        g.globalAlpha = 1;
      }
      // heat spill under the fire door
      const flick = 0.25 + Math.abs(Math.sin(anim * 9)) * 0.2;
      g.globalAlpha = flick;
      px(g, wx + 6, wy + 34, 24, 2, def.glow || '#ff9a3c');
      g.globalAlpha = 1;
    }
    if (def.art === 'tank' && def.drill && e.active) {
      // grit kicked up by the drill head
      for (let i = 0; i < 3; i++) {
        const life = (anim * 9 + i * 5) % 7;
        g.globalAlpha = 1 - life / 7;
        px(g, wx + 20 + i * 4 - Math.round(life), wy + 46 + Math.round(life * 0.6), 2, 1, '#6f6350');
        g.globalAlpha = 1;
      }
    }
    if (e.over) {
      // overclock: crackle around the housing
      if (Math.sin(anim * 11 + e.phase) > 0.6) {
        const sx = wx + 2 + Math.floor(hash2(e.id, Math.floor(anim * 8)) * (e.w * TILE - 4));
        drawBolt(g, sx, wy - 2, sx + 5, wy + 6, '#ffe066', e.id + 3, 4);
      }
    }
    if (e.kind === 'sink' && e.anim && BUILDINGS[e.defId].sink === 'sell') {
      // beacon on the dock mast
      const on = Math.sin(anim * 3) > 0;
      px(g, wx + 35, wy + 4, 3, 3, on ? '#ff6b5f' : '#5c2a26');
      if (on) { g.globalAlpha = 0.3; px(g, wx + 33, wy + 2, 7, 7, '#ff6b5f'); g.globalAlpha = 1; }
    }
  }

  tankBubbles(g, e, rx, ry, r, anim) {
    for (let i = 0; i < 6; i++) {
      const bx = rx + 3 + hash2(e.id, i) * (r.w - 6);
      const by = ry + r.h - ((anim * (9 + i * 3) + i * 17) % (r.h - 2));
      const s = i % 3 === 0 ? 2 : 1;
      px(g, Math.round(bx), Math.round(by), s, s, '#bfeaff55');
    }
  }

  /** Progress bar, tier pips, and the stall warning above each machine. */
  drawStatus(g, e, def, wx, wy, t) {
    const w = e.w * TILE;
    if (def.recipe) {
      const bw = w - 10;
      const by = wy + e.h * TILE - 7;
      outlined(g, [[wx + 5, by, bw, 4, '#061520']]);
      const col = e.status === 'run' ? '#7bd66a' : e.status === 'brownout' ? '#ffc447' : '#3f6d80';
      const fill = Math.max(0, Math.round(bw * clamp(e.progress, 0, 1)));
      if (fill > 0) {
        px(g, wx + 5, by, fill, 4, col);
        px(g, wx + 5, by, fill, 1, shade(col, 0.4));
        px(g, wx + 5, by + 3, fill, 1, shade(col, -0.35));
      }
    }
    // pressure gauge needle sweeps with the work cycle
    const gp = gaugePos(def);
    if (gp) {
      const load = def.recipe ? clamp(e.progress, 0, 1) : (e.kind === 'generator' ? 0.8 : 0.5);
      const swing = -2.4 + load * 1.9 + Math.sin(t * 6 + e.phase) * (e.active ? 0.12 : 0.02);
      drawNeedle(g, wx + gp.x, wy + gp.y, swing, e.status === 'brownout' ? '#ff6b5f' : '#ffc447');
    }
    // Mk pips
    if (e.tier > 0) {
      for (let i = 0; i <= e.tier; i++) px(g, wx + w - 5 - i * 3, wy + 3, 2, 4, '#7ef7ff');
    }
    if (e.over) {
      px(g, wx + 3, wy + 3, 3, 5, '#ffe066');
      px(g, wx + 4, wy + 5, 3, 4, '#ff9a3c');
    }
    // stall badge
    if (e.kind === 'machine' && e.status !== 'run') {
      const blink = Math.sin(t * 6) > -0.2;
      if (blink) {
        const bx = wx + w / 2 - 5, by = wy - 11;
        px(g, bx, by, 10, 10, '#0a1a24');
        px(g, bx, by, 10, 1, '#1d5a72');
        if (e.status === 'starved') {
          const need = Object.keys(def.recipe.in).find((k) => (e.inBuf[k] || 0) < def.recipe.in[k]);
          if (need) { g.save(); g.translate(bx + 1, by + 1); drawItem(g, need, 0, 0); g.restore(); }
          px(g, bx + 7, by + 1, 2, 5, '#ff5f5f');
          px(g, bx + 7, by + 7, 2, 2, '#ff5f5f');
        } else if (e.status === 'full') {
          drawText(g, 'F', bx + 3, by + 2, { color: '#ffc447' });
        } else if (e.status === 'brownout') {
          px(g, bx + 5, by + 1, 2, 4, '#ffe066');
          px(g, bx + 3, by + 4, 4, 2, '#ffe066');
          px(g, bx + 3, by + 5, 2, 4, '#ffe066');
        }
      }
    }
  }

  /** Arcs leaping off every generator into a wall tap — the power fantasy. */
  drawPowerArcs(g, t, camX) {
    const world = this.game.world;
    const busY = -TILE * 3 - 6;
    for (const e of world.entities) {
      if (e.kind !== 'generator') continue;
      const wx = e.x * TILE;
      if (wx < camX - 60 || wx > camX + this.viewW + 60) continue;
      const cx = wx + (e.w * TILE) / 2;
      const topY = e.y * TILE - 2;
      // arcs jump a short way to a wall tap rather than stretching to the roof,
      // which keeps them reading as lightning instead of straight beams
      const tapY = topY - 26;
      if (Math.sin(t * 5 + e.phase * 3) > 0.2) {
        const flare = 0.45 + Math.abs(Math.sin(t * 9 + e.phase)) * 0.55;
        g.globalAlpha = flare;
        drawBolt(g, cx, topY, cx + Math.sin(t * 2 + e.phase) * 5, tapY, '#dffcff', e.id, 9);
        g.globalAlpha = flare * 0.5;
        drawBolt(g, cx - 3, topY, cx + 4, tapY + 6, '#7ef7ff', e.id + 91, 7);
        g.globalAlpha = 1;
      }
      // wall tap: insulator cap with a pulsing charge light
      const pulse = 0.5 + Math.abs(Math.sin(t * 4 + e.phase)) * 0.5;
      outlined(g, [[Math.round(cx) - 4, tapY - 3, 9, 5, '#123b4d']]);
      px(g, Math.round(cx) - 3, tapY - 2, 7, 1, '#2b6b80');
      g.globalAlpha = pulse;
      px(g, Math.round(cx) - 2, tapY - 1, 5, 2, '#7ef7ff');
      g.globalAlpha = 1;
      // and a matching glow where the bus carries it away
      px(g, Math.round(cx) - 3, busY + 4, 6, 2, '#5fd8ef');
    }
  }

  drawParticles(g) {
    for (const p of this.game.particles) {
      const f = clamp(p.life / p.max, 0, 1);
      g.globalAlpha = f;
      if (p.kind === 'ring') {
        // expanding pixel ring: 8 points stepped around the circle
        const rad = (1 - f) * p.size;
        g.fillStyle = p.color;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU;
          g.fillRect(Math.round(p.x + Math.cos(a) * rad), Math.round(p.y + Math.sin(a) * rad), 1, 1);
        }
      } else if (p.kind === 'spark') {
        px(g, Math.round(p.x), Math.round(p.y), p.size, p.size, p.color);
        g.globalAlpha = f * 0.4;
        px(g, Math.round(p.x) - 1, Math.round(p.y) - 1, p.size + 2, p.size + 2, p.color);
      } else {
        px(g, Math.round(p.x), Math.round(p.y), p.size, p.size, p.color);
      }
    }
    g.globalAlpha = 1;
  }

  /** Full-screen tint that pulses while the grid is over capacity. */
  drawBrownout(g, t) {
    const ratio = this.game.world.powerRatio;
    if (ratio >= 0.999) return;
    const sev = 1 - ratio;
    const flicker = Math.sin(t * 17) > 0.75 ? 0.06 : 0;
    g.globalAlpha = Math.min(0.42, sev * 0.34 + flicker);
    g.fillStyle = '#04121c';
    g.fillRect(0, 0, this.viewW, this.viewH);
    g.globalAlpha = 1;
    // warning strobe along the top edge
    if (Math.sin(t * 5) > 0) {
      g.globalAlpha = 0.5;
      px(g, 0, 0, this.viewW, 1, '#ff6b5f');
      px(g, 0, this.viewH - 1, this.viewW, 1, '#ff6b5f');
      g.globalAlpha = 1;
    }
  }

  drawFloatText(g) {
    for (const f of this.game.effects) {
      g.globalAlpha = clamp(f.life, 0, 1);
      drawText(g, f.text, Math.round(f.x), Math.round(f.y), { color: f.color, align: 'center', shadow: '#05121b' });
    }
    g.globalAlpha = 1;
  }

  // --------------------------------------------------------- build preview

  drawPreview(g, preview, t) {
    const { defId, cells } = preview;
    const def = BUILDINGS[defId];
    for (const c of cells) {
      const wx = c.x * TILE, wy = c.y * TILE;
      g.globalAlpha = 0.55 + Math.sin(t * 8) * 0.1;
      if (def.kind === 'belt') {
        drawBelt(g, wx, wy, c.dir, t * 12, c.valid ? '#7bd66a' : '#ff5f5f');
      } else {
        g.drawImage(machineSprite(defId), wx, wy);
      }
      g.globalAlpha = 0.30;
      px(g, wx, wy, (def.w || 1) * TILE, (def.h || 1) * TILE, c.valid ? '#7bd66a' : '#ff5f5f');
      g.globalAlpha = 1;
      // corner ticks
      const col = c.valid ? '#9dffb0' : '#ff8a8a';
      const w = (def.w || 1) * TILE, h = (def.h || 1) * TILE;
      px(g, wx, wy, 3, 1, col); px(g, wx, wy, 1, 3, col);
      px(g, wx + w - 3, wy, 3, 1, col); px(g, wx + w - 1, wy, 1, 3, col);
      px(g, wx, wy + h - 1, 3, 1, col); px(g, wx, wy + h - 3, 1, 3, col);
      px(g, wx + w - 3, wy + h - 1, 3, 1, col); px(g, wx + w - 1, wy + h - 3, 1, 3, col);
    }
  }

  outline(g, e, color, alpha) {
    const w = (e.w || 1) * TILE, h = (e.h || 1) * TILE;
    const x = e.x * TILE, y = e.y * TILE;
    g.globalAlpha = alpha;
    px(g, x - 1, y - 1, w + 2, 1, color);
    px(g, x - 1, y + h, w + 2, 1, color);
    px(g, x - 1, y - 1, 1, h + 2, color);
    px(g, x + w, y - 1, 1, h + 2, color);
    g.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- minimap

  drawMinimap(g, view) {
    const world = this.game.world;
    // sized in CSS pixels so the map stays the same physical size at any zoom
    const mw = Math.round(clamp(330 / this.scale, 62, this.viewW * 0.5));
    const head = 9;
    const mh = Math.round(clamp(104 / this.scale, 24, 42)) + head;
    const mx = 6, my = this.viewH - mh - 6;
    px(g, mx - 1, my - 1, mw + 2, mh + 2, '#04121c');
    px(g, mx - 1, my - 1, mw + 2, 1, '#1d5a72');
    px(g, mx, my, mw, head, '#0a2433');
    drawText(g, 'BAY MAP', mx + 2, my + 1, { color: '#5f8ba3' });
    px(g, mx, my + head, mw, mh - head, '#061c28');

    const sx = mw / (world.unlockedW * TILE);
    const sy = (mh - head - 4) / (FLOOR_Y * TILE);
    for (const b of world.belts)
      px(g, mx + b.x * TILE * sx, my + head + 2 + b.y * TILE * sy, 1, 1, '#3f6d80');
    for (const e of world.entities) {
      const def = BUILDINGS[e.defId];
      const col = e.kind === 'generator' ? '#ffe066'
        : e.kind === 'sink' ? (def.sink === 'sell' ? '#ffc447' : '#c9d6e2')
        : def.cat === 'eels' ? '#7bd66a' : def.cat === 'refine' ? '#ff9a3c' : '#7ef7ff';
      px(g, mx + e.x * TILE * sx, my + head + 2 + e.y * TILE * sy, Math.max(2, e.w * TILE * sx), Math.max(2, e.h * TILE * sy), col);
    }
    // camera window
    const vx = mx + this.cam.x * sx, vw = this.viewW * sx;
    const top = my + head, boxH = mh - head;
    g.globalAlpha = 0.85;
    px(g, clamp(vx, mx, mx + mw - 1), top, 1, boxH, '#7ef7ff');
    px(g, clamp(vx + vw, mx, mx + mw - 1), top, 1, boxH, '#7ef7ff');
    g.globalAlpha = 0.12;
    px(g, Math.max(mx, vx), top, Math.min(vw, mw), boxH, '#7ef7ff');
    g.globalAlpha = 1;
  }
}
