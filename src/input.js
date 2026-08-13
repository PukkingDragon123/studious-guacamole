// Mouse + keyboard: camera control, build placement, belt drag-laying,
// selection and demolition.

import { BUILDINGS } from './buildings.js';
import { TILE } from './sprites.js';
import { DIRS, clamp } from './util.js';
import { unlockAudio } from './audio.js';

export class Input {
  constructor(canvas, game, renderer, ui) {
    this.canvas = canvas;
    this.game = game;
    this.r = renderer;
    this.ui = ui;

    this.tool = null;        // building id currently held, or null for select
    this.dir = 0;            // belt direction
    this.mouse = { x: 0, y: 0, inside: false };
    this.tile = { x: 0, y: 0 };
    this.dragStart = null;   // belt drag origin
    this.panning = null;
    this.demolishing = false;
    this.selected = null;
    this.hover = null;
    this.keys = new Set();
    this.showGrid = false;

    this.bind();
  }

  setTool(defId) {
    this.tool = defId;
    this.showGrid = !!defId;
    this.selected = null;
    this.ui.refreshHotbar();
    this.ui.showInspector(null);
  }

  bind() {
    const c = this.canvas;
    c.addEventListener('contextmenu', (e) => e.preventDefault());

    c.addEventListener('mouseenter', () => this.ui.hideTooltip());

    c.addEventListener('mousemove', (e) => {
      const rect = c.getBoundingClientRect();
      this.mouse.x = e.clientX - rect.left;
      this.mouse.y = e.clientY - rect.top;
      this.mouse.inside = true;
      this.updateTile();
      if (this.panning) {
        this.r.cam.x = this.panning.camX - (e.clientX - this.panning.sx) / this.r.scale;
        this.r.cam.y = this.panning.camY - (e.clientY - this.panning.sy) / this.r.scale;
        this.r.clampCam();
      }
      if (this.demolishing) this.demolishAt(this.tile.x, this.tile.y);
    });

    c.addEventListener('mouseleave', () => { this.mouse.inside = false; });

    c.addEventListener('mousedown', (e) => {
      unlockAudio();
      this.updateTile();
      if (e.button === 1 || (e.button === 0 && this.keys.has('Space'))) {
        this.panning = { sx: e.clientX, sy: e.clientY, camX: this.r.cam.x, camY: this.r.cam.y };
        e.preventDefault();
        return;
      }
      if (e.button === 2) {
        // right-drag demolishes
        this.demolishing = true;
        this.demolishAt(this.tile.x, this.tile.y);
        return;
      }
      if (e.button !== 0) return;

      if (this.tool) {
        const def = BUILDINGS[this.tool];
        if (def.kind === 'belt') {
          this.dragStart = { x: this.tile.x, y: this.tile.y };
        } else {
          this.placeMachine(this.tile.x, this.tile.y);
        }
      } else {
        this.selectAt(this.tile.x, this.tile.y);
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (this.panning) { this.panning = null; return; }
      this.demolishing = false;
      if (this.dragStart && this.tool) {
        for (const cell of this.beltPath()) this.game.build('belt', cell.x, cell.y, cell.dir);
        this.dragStart = null;
        this.ui.refreshHotbar();
      }
    });

    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const before = this.r.screenToWorld(this.mouse.x, this.mouse.y);
      this.r.setScale(this.r.scale + (e.deltaY < 0 ? 1 : -1));
      const after = this.r.screenToWorld(this.mouse.x, this.mouse.y);
      this.r.cam.x += before.x - after.x;
      this.r.cam.y += before.y - after.y;
      this.r.clampCam();
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      this.keys.add(e.code);
      this.onKey(e);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  onKey(e) {
    const g = this.game;
    switch (e.code) {
      case 'Escape':
        if (this.ui.modalOpen) this.ui.closeModal();
        else if (this.tool) this.setTool(null);
        else { this.selected = null; this.ui.showInspector(null); }
        break;
      case 'KeyR':
        this.dir = (this.dir + (e.shiftKey ? 3 : 1)) % 4;
        break;
      case 'KeyQ': this.setTool(null); break;
      case 'KeyG': this.showGrid = !this.showGrid; break;
      case 'KeyT': this.ui.toggleModal('tech'); break;
      case 'KeyV': this.ui.toggleModal('stats'); break;
      case 'KeyH': this.ui.toggleModal('help'); break;
      case 'KeyM': this.ui.toggleSound(); break;
      case 'KeyX':
        if (this.selected) { g.demolish(this.selected.x, this.selected.y); this.selected = null; this.ui.showInspector(null); }
        break;
      case 'KeyU': if (this.selected) { g.upgradeMachine(this.selected); this.ui.showInspector(this.selected); } break;
      case 'KeyO': if (this.selected) { g.toggleOverclock(this.selected); this.ui.showInspector(this.selected); } break;
      case 'Space':
        if (!this.panning) { g.paused = !g.paused; this.ui.refreshSpeed(); }
        e.preventDefault();
        break;
      case 'Digit1': case 'Digit2': case 'Digit3': case 'Digit4': case 'Digit5':
      case 'Digit6': case 'Digit7': case 'Digit8': case 'Digit9':
        this.ui.pickSlot(+e.code.slice(5) - 1);
        break;
      case 'Tab':
        this.ui.cycleCategory(e.shiftKey ? -1 : 1);
        e.preventDefault();
        break;
    }
  }

  updateTile() {
    const w = this.r.screenToWorld(this.mouse.x, this.mouse.y);
    this.tile = { x: Math.floor(w.x / TILE), y: Math.floor(w.y / TILE) };
  }

  placeMachine(x, y) {
    const def = BUILDINGS[this.tool];
    // centre 3x3 machines on the cursor so placement feels natural
    const ax = x - ((def.w / 2) | 0), ay = y - ((def.h / 2) | 0);
    const res = this.game.build(this.tool, ax, ay, this.dir);
    if (!res.ok) this.game.toast(res.why, 'bad');
    // the tool stays in hand so a bank of machines can be laid down in a row
    this.ui.refreshHotbar();
  }

  selectAt(x, y) {
    const e = this.game.world.at(x, y);
    this.selected = e && e.kind !== 'belt' ? e : null;
    this.ui.showInspector(this.selected);
  }

  demolishAt(x, y) {
    if (this.game.world.at(x, y)) {
      if (this.selected && this.game.world.occupiedBy(this.selected, x, y)) {
        this.selected = null;
        this.ui.showInspector(null);
      }
      this.game.demolish(x, y);
      this.ui.refreshHotbar();
    }
  }

  /** L-shaped run of belt tiles from the drag origin to the cursor. */
  beltPath() {
    if (!this.dragStart) return [];
    const a = this.dragStart, b = this.tile;
    const cells = [];
    const dx = b.x - a.x, dy = b.y - a.y;
    const ok = (x, y) => this.game.world.canPlace(BUILDINGS.belt, x, y);
    if (dx === 0 && dy === 0) return [{ x: a.x, y: a.y, dir: this.dir, valid: ok(a.x, a.y) }];

    const horizFirst = Math.abs(dx) >= Math.abs(dy);
    const stepX = Math.sign(dx), stepY = Math.sign(dy);
    let cx = a.x, cy = a.y;
    const push = (x, y, dir) => cells.push({ x, y, dir, valid: ok(x, y) });

    if (horizFirst) {
      for (let i = 0; i < Math.abs(dx); i++) { push(cx, cy, stepX > 0 ? 0 : 2); cx += stepX; }
      for (let i = 0; i < Math.abs(dy); i++) { push(cx, cy, stepY > 0 ? 1 : 3); cy += stepY; }
    } else {
      for (let i = 0; i < Math.abs(dy); i++) { push(cx, cy, stepY > 0 ? 1 : 3); cy += stepY; }
      for (let i = 0; i < Math.abs(dx); i++) { push(cx, cy, stepX > 0 ? 0 : 2); cx += stepX; }
    }
    // final tile keeps the direction of the last leg
    const lastDir = cells.length ? cells[cells.length - 1].dir : this.dir;
    push(b.x, b.y, lastDir);
    return cells;
  }

  /** Everything the renderer needs to know about the current interaction. */
  viewState() {
    const world = this.game.world;
    let preview = null;
    if (this.tool && this.mouse.inside && !this.panning) {
      const def = BUILDINGS[this.tool];
      if (def.kind === 'belt') {
        const cells = this.dragStart
          ? this.beltPath()
          : [{ x: this.tile.x, y: this.tile.y, dir: this.dir, valid: world.canPlace(def, this.tile.x, this.tile.y) }];
        preview = { defId: this.tool, cells };
      } else {
        const ax = this.tile.x - ((def.w / 2) | 0), ay = this.tile.y - ((def.h / 2) | 0);
        preview = { defId: this.tool, cells: [{ x: ax, y: ay, dir: this.dir, valid: world.canPlace(def, ax, ay) && this.game.canAfford(def.cost) }] };
      }
    }
    const hoverEnt = this.mouse.inside ? world.at(this.tile.x, this.tile.y) : null;
    return {
      preview,
      hover: hoverEnt && hoverEnt.kind !== 'belt' ? hoverEnt : null,
      selected: this.selected,
      showGrid: this.showGrid,
    };
  }

  /** Keyboard camera panning, called every frame. */
  updateCamera(dt) {
    const sp = (this.keys.has('ShiftLeft') ? 620 : 320) * dt;
    let dx = 0, dy = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= sp;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += sp;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dy -= sp;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dy += sp;
    if (dx || dy) {
      this.r.cam.x += dx;
      this.r.cam.y += dy;
      this.r.clampCam();
      this.updateTile();
    }
  }
}
