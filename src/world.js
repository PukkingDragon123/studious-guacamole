// The factory floor: tile grid, conveyor transport, machine processing and the
// global power bus.
//
// Coordinates: tile (x,y) with x growing east. The grid is allocated at full
// size up front; `unlockedW` is how much of it you have leased so far, which is
// what makes the side-scroll grow as you progress.

import { BUILDINGS, TIER_SPEED, TIER_DRAW } from './buildings.js';
import { ITEMS, BANKABLE } from './items.js';
import { DIRS } from './util.js';

export const START_W = 34;
export const BAY_W = 22;
export const MAX_BAYS = 5;
export const GRID_W = START_W + BAY_W * MAX_BAYS;
export const GRID_H = 15;
export const FLOOR_Y = GRID_H - 1; // solid foundation, not buildable

const SPACING = 0.34;   // minimum gap between items on a belt, in tiles
const IN_CAP = 12;      // per-ingredient input buffer
const OUT_CAP = 8;      // finished goods waiting to be pushed onto a belt
const BASE_BELT_SPEED = 1.6; // tiles/second before research

let nextId = 1;

export class World {
  constructor(game) {
    this.game = game;
    this.w = GRID_W;
    this.h = GRID_H;
    this.grid = new Array(GRID_W * GRID_H).fill(null);
    this.entities = [];        // machines, generators, sinks
    this.belts = [];
    this.unlockedW = START_W;
    this.frame = 0;
    this.powerCap = 0;
    this.powerDraw = 0;
    this.powerRatio = 1;
  }

  idx(x, y) { return y * this.w + x; }
  inBounds(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  buildable(x, y) { return this.inBounds(x, y) && x < this.unlockedW && y < FLOOR_Y; }
  at(x, y) { return this.inBounds(x, y) ? this.grid[this.idx(x, y)] : null; }

  setBays(bays) {
    this.unlockedW = Math.min(GRID_W, START_W + BAY_W * Math.min(bays, MAX_BAYS));
  }

  // ------------------------------------------------------------- construction

  canPlace(def, x, y) {
    for (let dy = 0; dy < def.h; dy++)
      for (let dx = 0; dx < def.w; dx++) {
        if (!this.buildable(x + dx, y + dy)) return false;
        const cell = this.at(x + dx, y + dy);
        // a belt may be overwritten by another belt (re-routing)
        if (cell && !(def.kind === 'belt' && cell.kind === 'belt')) return false;
      }
    return true;
  }

  place(defId, x, y, dir = 0) {
    const def = BUILDINGS[defId];
    if (!this.canPlace(def, x, y)) return null;

    if (def.kind === 'belt') {
      const existing = this.at(x, y);
      if (existing && existing.kind === 'belt') { existing.dir = dir; return existing; }
      const belt = { id: nextId++, kind: 'belt', defId, x, y, dir, items: [] };
      this.grid[this.idx(x, y)] = belt;
      this.belts.push(belt);
      return belt;
    }

    const e = {
      id: nextId++, kind: def.kind, defId, x, y, w: def.w, h: def.h,
      tier: 0, over: false, progress: 0, inBuf: {}, outBuf: [], outCursor: 0,
      active: false, status: 'idle', phase: (nextId * 1.7) % 6.283, produced: 0, anim: 0,
    };
    if (def.recipe) for (const k of Object.keys(def.recipe.in)) e.inBuf[k] = 0;
    for (let dy = 0; dy < def.h; dy++)
      for (let dx = 0; dx < def.w; dx++) this.grid[this.idx(x + dx, y + dy)] = e;
    e.perimeter = this.perimeterOf(e);
    this.entities.push(e);
    return e;
  }

  perimeterOf(e) {
    const cells = [];
    for (let dx = -1; dx <= e.w; dx++) { cells.push([e.x + dx, e.y - 1]); cells.push([e.x + dx, e.y + e.h]); }
    for (let dy = 0; dy < e.h; dy++) { cells.push([e.x - 1, e.y + dy]); cells.push([e.x + e.w, e.y + dy]); }
    return cells.filter(([cx, cy]) => this.inBounds(cx, cy));
  }

  remove(x, y) {
    const e = this.at(x, y);
    if (!e) return null;
    if (e.kind === 'belt') {
      this.grid[this.idx(e.x, e.y)] = null;
      this.belts.splice(this.belts.indexOf(e), 1);
    } else {
      for (let dy = 0; dy < e.h; dy++)
        for (let dx = 0; dx < e.w; dx++) this.grid[this.idx(e.x + dx, e.y + dy)] = null;
      this.entities.splice(this.entities.indexOf(e), 1);
    }
    return e;
  }

  occupiedBy(e, x, y) {
    return x >= e.x && y >= e.y && x < e.x + (e.w || 1) && y < e.y + (e.h || 1);
  }

  // ----------------------------------------------------------------- the tick

  tick(dt, mods) {
    this.frame++;
    this.updatePower(mods);
    this.tickMachines(dt, mods);
    this.tickBelts(dt, mods);
  }

  updatePower(mods) {
    let cap = 0, draw = 0;
    for (const e of this.entities) {
      const def = BUILDINGS[e.defId];
      if (e.kind === 'generator') {
        cap += -def.power * mods.power * TIER_SPEED[e.tier];
      } else {
        const base = def.power * mods.draw * TIER_DRAW[e.tier] * (e.over ? 2 : 1);
        // idle machines still sip standby power; sinks always draw in full
        draw += e.kind === 'sink' ? def.power : base * (e.active ? 1 : 0.15);
      }
    }
    this.powerCap = cap;
    this.powerDraw = draw;
    this.powerRatio = draw <= 0.001 ? 1 : Math.min(1, cap / draw);
  }

  tickMachines(dt, mods) {
    for (const e of this.entities) {
      const def = BUILDINGS[e.defId];
      if (e.kind === 'generator') { e.active = true; e.status = 'run'; e.anim += dt; continue; }
      if (e.kind === 'sink') { e.active = true; e.status = 'run'; e.anim += dt; this.pushOut(e); continue; }

      const rec = def.recipe;
      let ready = true;
      for (const [k, n] of Object.entries(rec.in)) if ((e.inBuf[k] || 0) < n) { ready = false; break; }
      const outFull = e.outBuf.length >= OUT_CAP;

      e.active = ready && !outFull && this.powerRatio > 0.01;
      e.status = !ready ? 'starved' : outFull ? 'full' : this.powerRatio < 0.999 ? 'brownout' : 'run';

      if (e.active) {
        const rate = (1 / rec.time) * mods.speed * TIER_SPEED[e.tier] * (e.over ? 1.65 : 1) * this.powerRatio;
        e.progress += rate * dt;
        e.anim += dt * (1 + rate);
        if (e.progress >= 1) {
          e.progress -= 1;
          for (const [k, n] of Object.entries(rec.in)) e.inBuf[k] -= n;
          for (const [k, n] of Object.entries(rec.out))
            for (let i = 0; i < n; i++) { e.outBuf.push(k); e.produced++; this.game.onProduced(k, e); }
          if (e.progress > 1) e.progress = 1; // never bank more than one extra craft
        }
      } else {
        e.progress = Math.max(0, e.progress);
        e.anim += dt * 0.25;
      }
      this.pushOut(e);
    }
  }

  /** Feed finished goods from a machine onto any adjacent belt leading away. */
  pushOut(e) {
    if (!e.outBuf.length || !e.perimeter) return;
    const n = e.perimeter.length;
    const start = e.outCursor;
    for (let i = 0; i < n && e.outBuf.length; i++) {
      const [cx, cy] = e.perimeter[(start + i) % n];
      const belt = this.at(cx, cy);
      if (!belt || belt.kind !== 'belt') continue;
      // the belt must be carrying items away from us, not into us
      const d = DIRS[belt.dir];
      if (this.occupiedBy(e, belt.x + d.dx, belt.y + d.dy)) continue;
      if (!this.beltAcceptsAtTail(belt)) continue;
      belt.items.push({ id: e.outBuf.shift(), t: 0, moved: this.frame });
      // round-robin, so a machine spreads its output over every free belt
      e.outCursor = (start + i + 1) % n;
    }
  }

  beltAcceptsAtTail(belt) {
    const items = belt.items;
    return items.length === 0 || items[items.length - 1].t >= SPACING;
  }

  tickBelts(dt, mods) {
    const speed = BASE_BELT_SPEED * mods.belt;
    const step = speed * dt;
    for (const belt of this.belts) {
      const items = belt.items;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.moved === this.frame) continue; // already hopped a tile this tick
        const ahead = i > 0 ? items[i - 1].t - SPACING : 1;
        let target = Math.min(it.t + step, ahead, 1);
        if (i === 0 && it.t + step >= 1) {
          if (this.transfer(belt, it)) { items.shift(); i--; continue; }
          target = 1;
        }
        it.t = Math.max(it.t, target);
      }
    }
  }

  /** Hand the front item of `belt` to whatever is downstream. */
  transfer(belt, item) {
    const d = DIRS[belt.dir];
    const nx = belt.x + d.dx, ny = belt.y + d.dy;
    const next = this.at(nx, ny);
    if (!next) return false;
    if (next.kind === 'belt') {
      if (next === belt || !this.beltAcceptsAtTail(next)) return false;
      item.t = 0;
      item.moved = this.frame;
      next.items.push(item);
      return true;
    }
    return this.deliver(next, item.id);
  }

  /** Try to insert one item into a machine or sink. Returns true if consumed. */
  deliver(e, itemId) {
    const def = BUILDINGS[e.defId];
    if (e.kind === 'sink') {
      if (def.sink === 'sell') { this.game.sell(itemId, e); return true; }
      if (def.sink === 'bank') {
        if (!BANKABLE[itemId]) return false;
        this.game.bank(itemId, e);
        return true;
      }
      return false;
    }
    if (e.kind === 'machine') {
      const need = def.recipe.in[itemId];
      if (!need) return false;
      if ((e.inBuf[itemId] || 0) >= IN_CAP) return false;
      e.inBuf[itemId] = (e.inBuf[itemId] || 0) + 1;
      return true;
    }
    return false;
  }

  // -------------------------------------------------------------------- stats

  countOf(defId) {
    let n = 0;
    if (BUILDINGS[defId].kind === 'belt') return this.belts.length;
    for (const e of this.entities) if (e.defId === defId) n++;
    return n;
  }

  itemsOnBelts() {
    let n = 0;
    for (const b of this.belts) n += b.items.length;
    return n;
  }

  // ------------------------------------------------------------ serialisation

  toJSON() {
    return {
      unlockedW: this.unlockedW,
      belts: this.belts.map((b) => [b.x, b.y, b.dir, b.items.map((i) => [i.id, +i.t.toFixed(3)])]),
      entities: this.entities.map((e) => ({
        d: e.defId, x: e.x, y: e.y, t: e.tier, o: e.over ? 1 : 0,
        p: +e.progress.toFixed(3), i: e.inBuf, b: e.outBuf, n: e.produced,
      })),
    };
  }

  static fromJSON(data, game) {
    const w = new World(game);
    w.unlockedW = data.unlockedW || START_W;
    for (const [x, y, dir, items] of data.belts || []) {
      const b = w.place('belt', x, y, dir);
      if (b) for (const [id, t] of items) if (ITEMS[id]) b.items.push({ id, t, moved: -1 });
    }
    for (const d of data.entities || []) {
      if (!BUILDINGS[d.d]) continue;
      const e = w.place(d.d, d.x, d.y);
      if (!e) continue;
      e.tier = d.t || 0;
      e.over = !!d.o;
      e.progress = d.p || 0;
      e.produced = d.n || 0;
      if (d.i) for (const [k, v] of Object.entries(d.i)) if (k in e.inBuf) e.inBuf[k] = v;
      if (d.b) e.outBuf = d.b.filter((id) => ITEMS[id]);
    }
    return w;
  }
}

export { SPACING, IN_CAP, OUT_CAP, BASE_BELT_SPEED };
