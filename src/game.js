// Game state: economy, research, directives (quests), effects and the fixed
// timestep simulation loop.

import { World, START_W, MAX_BAYS } from './world.js';
import { BUILDINGS, tierCost, TIER_COUNT } from './buildings.js';
import { ITEMS } from './items.js';
import { TECH_BY_ID, computeMods, techAvailable } from './research.js';
import { Emitter, clamp, mulberry32 } from './util.js';
import { TILE } from './sprites.js';
import { sfx } from './audio.js';

export const SAVE_KEY = 'eelco.save.v2';
const TICK = 1 / 60;
const MAX_STEPS = 6; // catch-up cap so a background tab can't freeze the page

export const QUESTS = [
  { id: 'q_volt', text: 'Rig a Volt Tank to start the grid', reward: { money: 120 },
    check: (g) => g.world.countOf('volt') >= 1 },
  { id: 'q_rig', text: 'Build a Burrow Rig to mine ore', reward: { money: 120 },
    check: (g) => g.world.countOf('burrow_rig') >= 1 },
  { id: 'q_belt', text: 'Lay 6 conveyor tiles', reward: { money: 90 },
    check: (g) => g.world.belts.length >= 6 },
  { id: 'q_dock', text: 'Build a Shipping Dock and connect it', reward: { money: 160 },
    check: (g) => g.world.countOf('dock') >= 1 },
  { id: 'q_ship', text: 'Ship 25 items', reward: { money: 260 },
    check: (g) => g.stats.shipped >= 25 },
  { id: 'q_smelt', text: 'Smelt 10 nickel ingots', reward: { money: 320 },
    check: (g) => (g.stats.produced.ingot || 0) >= 10 },
  { id: 'q_research', text: 'Complete any research', reward: { money: 300 },
    check: (g) => g.owned.size >= 1 },
  { id: 'q_gear', text: 'Cut 15 gears', reward: { money: 450 },
    check: (g) => (g.stats.produced.gear || 0) >= 15 },
  { id: 'q_vault', text: 'Build a Vault and bank 10 gears', reward: { money: 600 },
    check: (g) => (g.stats.banked.gear || 0) >= 10 },
  { id: 'q_necklace', text: 'String your first Pearl Necklace', reward: { money: 900 },
    check: (g) => (g.stats.produced.necklace || 0) >= 1 },
  { id: 'q_scale', text: 'Run 12 machines at once', reward: { money: 1400 },
    check: (g) => g.world.entities.filter((e) => e.kind === 'machine').length >= 12 },
  { id: 'q_earn', text: 'Earn $25,000 in total sales', reward: { gear: 8 },
    check: (g) => g.stats.earned >= 25000 },
  { id: 'q_part', text: 'Assemble 5 Machine Parts', reward: { money: 2500 },
    check: (g) => (g.stats.produced.part || 0) >= 5 },
  { id: 'q_bay3', text: 'Lease Bay III', reward: { money: 3200 },
    check: (g) => g.owned.has('bay3') },
  { id: 'q_mk3', text: 'Upgrade a machine to Mk III', reward: { part: 5 },
    check: (g) => g.world.entities.some((e) => e.tier >= 2) },
  { id: 'q_drive', text: 'Build your first Eel Drive', reward: { part: 10 },
    check: (g) => (g.stats.produced.drive || 0) >= 1 },
  { id: 'q_core', text: 'Forge a Volt Core', reward: { money: 30000 },
    check: (g) => (g.stats.produced.core || 0) >= 1 },
];

export class Game {
  constructor() {
    this.bus = new Emitter();
    this.money = 500;
    this.gear = 0;
    this.part = 0;
    this.core = 0;
    this.owned = new Set();
    this.mods = computeMods(this.owned);
    this.world = new World(this);
    this.speed = 1;
    this.paused = false;
    this.time = 0;
    this.acc = 0;
    this.rand = mulberry32(0xee1c0);

    this.stats = {
      earned: 0, spent: 0, shipped: 0, playtime: 0,
      produced: {}, banked: { gear: 0, part: 0, core: 0 }, sold: {},
    };
    this.quests = QUESTS.map((q) => ({ ...q, done: false }));
    this.effects = [];   // floating text
    this.particles = [];
    this.rateWindow = [];
    this.moneyRate = 0;
  }

  // ------------------------------------------------------------------ economy

  canAfford(cost) {
    return (this.money >= (cost.money || 0)) && (this.gear >= (cost.gear || 0)) &&
           (this.part >= (cost.part || 0)) && (this.core >= (cost.core || 0));
  }

  pay(cost) {
    if (!this.canAfford(cost)) return false;
    this.money -= cost.money || 0;
    this.gear -= cost.gear || 0;
    this.part -= cost.part || 0;
    this.core -= cost.core || 0;
    this.stats.spent += cost.money || 0;
    this.bus.emit('resources');
    return true;
  }

  grant(reward) {
    if (reward.money) { this.money += reward.money; this.stats.earned += reward.money; }
    if (reward.gear) this.gear += reward.gear;
    if (reward.part) this.part += reward.part;
    if (reward.core) this.core += reward.core;
    this.bus.emit('resources');
  }

  /** Called by the world when an item reaches a Shipping Dock. */
  sell(itemId, dock) {
    const item = ITEMS[itemId];
    const value = Math.round(item.value * this.mods.sell);
    this.money += value;
    this.stats.earned += value;
    this.stats.shipped++;
    this.stats.sold[itemId] = (this.stats.sold[itemId] || 0) + 1;
    this.rateWindow.push([this.time, value]);
    this.floatText(dock.x * TILE + 24, dock.y * TILE + 4, '+$' + value, '#ffc447');
    this.coins(dock.x * TILE + 24, dock.y * TILE + 30, value > 100 ? 5 : 3);
    sfx('sell', 0.05);
    this.bus.emit('resources');
  }

  /** Called by the world when a bankable item reaches a Vault. */
  bank(itemId, vault) {
    this[itemId] += 1;
    this.stats.banked[itemId] = (this.stats.banked[itemId] || 0) + 1;
    const col = itemId === 'gear' ? '#f3cd7e' : itemId === 'part' ? '#dfe9f2' : '#c79bff';
    this.floatText(vault.x * TILE + 24, vault.y * TILE + 4, '+1 ' + ITEMS[itemId].name.split(' ').pop(), col);
    this.burst(vault.x * TILE + 24, vault.y * TILE + 22, col, 4, 'spark');
    this.ring(vault.x * TILE + 24, vault.y * TILE + 24, col, 14);
    sfx('bank', 0.08);
    this.bus.emit('resources');
  }

  onProduced(itemId, e) {
    this.stats.produced[itemId] = (this.stats.produced[itemId] || 0) + 1;
    // a small puff of steam each time a craft lands, throttled so a big
    // factory at 4x speed cannot flood the particle buffer
    if (e && this.particles.length < 220) {
      const cx = e.x * TILE + (e.w * TILE) / 2;
      const cy = e.y * TILE + 6;
      this.particles.push({
        x: cx + (this.rand() - 0.5) * 8, y: cy, vx: (this.rand() - 0.5) * 8, vy: -16 - this.rand() * 10,
        life: 0.5, max: 0.5, color: '#bfe9ff', size: 2, kind: 'dust',
      });
    }
  }

  // ----------------------------------------------------------------- building

  build(defId, x, y, dir = 0) {
    const def = BUILDINGS[defId];
    if (def.unlock && !this.owned.has(def.unlock)) return { ok: false, why: 'LOCKED — RESEARCH REQUIRED' };
    if (!this.world.canPlace(def, x, y)) {
      const blocked = this.world.at(x, y);
      return { ok: false, why: x >= this.world.unlockedW ? 'LEASE THE NEXT BAY FIRST' : blocked ? 'SPACE OCCUPIED' : 'CANNOT BUILD HERE' };
    }
    // re-aiming an existing belt is free
    const existing = this.world.at(x, y);
    const isRotate = def.kind === 'belt' && existing && existing.kind === 'belt';
    if (!isRotate) {
      if (!this.canAfford(def.cost)) return { ok: false, why: 'NOT ENOUGH FUNDS' };
      this.pay(def.cost);
    }
    const e = this.world.place(defId, x, y, dir);
    if (!e) return { ok: false, why: 'CANNOT BUILD HERE' };
    if (!isRotate) {
      sfx(def.kind === 'belt' ? 'belt' : 'place', def.kind === 'belt' ? 0.04 : 0.02);
      if (def.kind !== 'belt') {
        const cx = x * TILE + (def.w * TILE) / 2, cy = y * TILE + (def.h * TILE) / 2;
        this.burst(cx, cy, '#9fd8ee', 12);
        this.ring(cx, cy, '#7ef7ff', 30);
      }
    }
    this.bus.emit('built', e);
    return { ok: true, entity: e };
  }

  demolish(x, y) {
    const e = this.world.at(x, y);
    if (!e) return false;
    const def = BUILDINGS[e.defId];
    this.world.remove(x, y);
    const refund = {};
    for (const [k, v] of Object.entries(def.cost)) refund[k] = Math.floor(v * 0.5);
    // Mk upgrades refund half of what was sunk into them too
    for (let t = 0; t < (e.tier || 0); t++)
      for (const [k, v] of Object.entries(tierCost(def, t))) refund[k] = (refund[k] || 0) + Math.floor(v * 0.5);
    this.grant(refund);
    sfx('remove', 0.03);
    this.burst(x * TILE + 8, y * TILE + 8, '#8fa8b8', 10);
    this.burst(x * TILE + 8, y * TILE + 8, '#5b6b78', 6, 'dust');
    this.bus.emit('built', null);
    return true;
  }

  upgradeMachine(e) {
    if (!e || e.kind === 'belt' || e.tier >= TIER_COUNT - 1) return false;
    const def = BUILDINGS[e.defId];
    const cost = tierCost(def, e.tier);
    if (!this.pay(cost)) { sfx('error'); this.toast('Not enough materials', 'bad'); return false; }
    e.tier++;
    sfx('upgrade');
    this.floatText(e.x * TILE + (e.w * TILE) / 2, e.y * TILE, 'MK ' + 'I'.repeat(e.tier + 1), '#7ef7ff');
    this.burst(e.x * TILE + (e.w * TILE) / 2, e.y * TILE + 16, '#7ef7ff', 16, 'spark');
    this.ring(e.x * TILE + (e.w * TILE) / 2, e.y * TILE + 24, '#7ef7ff', 34);
    this.toast(`${def.name} upgraded to Mk ${'I'.repeat(e.tier + 1)}`, 'good');
    this.bus.emit('resources');
    return true;
  }

  toggleOverclock(e) {
    if (!this.owned.has('overclock')) { sfx('error'); this.toast('Research Overclock Rigging first', 'bad'); return false; }
    if (!e || e.kind !== 'machine') return false;
    e.over = !e.over;
    sfx(e.over ? 'zap' : 'belt');
    this.toast(`${BUILDINGS[e.defId].name} overclock ${e.over ? 'ON' : 'OFF'}`, e.over ? 'good' : '');
    return true;
  }

  // ----------------------------------------------------------------- research

  buyTech(id) {
    const t = TECH_BY_ID[id];
    if (!t || this.owned.has(id)) return false;
    if (!techAvailable(t, this.owned)) { sfx('error'); this.toast('Prerequisite missing', 'bad'); return false; }
    if (!this.pay(t.cost)) { sfx('error'); this.toast('Not enough materials', 'bad'); return false; }
    this.owned.add(id);
    this.mods = computeMods(this.owned);
    this.world.setBays(Math.min(this.mods.bays, MAX_BAYS));
    sfx('research');
    this.toast('RESEARCHED: ' + t.name, 'good');
    this.bus.emit('research');
    this.bus.emit('resources');
    return true;
  }

  // ------------------------------------------------------------------ effects

  floatText(x, y, text, color) {
    this.effects.push({ x, y, text, color, life: 1.3, vy: -14 });
    if (this.effects.length > 60) this.effects.shift();
  }

  burst(x, y, color, n = 8, kind = 'dust') {
    for (let i = 0; i < n; i++) {
      const a = this.rand() * Math.PI * 2;
      const s = 8 + this.rand() * 34;
      this.particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 12,
        life: 0.4 + this.rand() * 0.5, max: 0.9, color, size: this.rand() < 0.4 ? 2 : 1, kind,
      });
    }
    this.trimParticles();
  }

  /** Expanding pixel ring — used for placements and upgrades. */
  ring(x, y, color, size = 18) {
    this.particles.push({ x, y, vx: 0, vy: 0, life: 0.45, max: 0.45, color, size, kind: 'ring' });
    this.trimParticles();
  }

  /** Coins arcing up out of the Dock on every sale. */
  coins(x, y, n = 3) {
    for (let i = 0; i < n; i++) {
      this.particles.push({
        x: x + (this.rand() - 0.5) * 10, y,
        vx: (this.rand() - 0.5) * 26, vy: -34 - this.rand() * 26,
        life: 0.6 + this.rand() * 0.3, max: 0.9, color: this.rand() < 0.5 ? '#ffe58a' : '#ffc447',
        size: 2, kind: 'spark',
      });
    }
    this.trimParticles();
  }

  trimParticles() {
    if (this.particles.length > 420) this.particles.splice(0, this.particles.length - 420);
  }

  toast(text, kind = '') { this.bus.emit('toast', { text, kind }); }

  // --------------------------------------------------------------- main clock

  update(realDt) {
    const dt = Math.min(realDt, 0.25);
    if (!this.paused) {
      this.acc += dt * this.speed;
      let steps = 0;
      while (this.acc >= TICK && steps < MAX_STEPS) {
        this.step(TICK);
        this.acc -= TICK;
        steps++;
      }
      if (steps === MAX_STEPS) this.acc = 0;
    }
    this.updateEffects(dt); // effects keep animating while paused so the UI feels alive
  }

  step(dt) {
    this.time += dt;
    this.stats.playtime += dt;
    this.world.tick(dt, this.mods);
    this.checkQuests();

    // rolling 6-second income average
    const cutoff = this.time - 6;
    while (this.rateWindow.length && this.rateWindow[0][0] < cutoff) this.rateWindow.shift();
    let sum = 0;
    for (const [, v] of this.rateWindow) sum += v;
    this.moneyRate = sum / 6;

    this.subsidyCheck(dt);
  }

  /**
   * Safety net: a player who spends down to nothing with no working production
   * would otherwise be stuck forever, since every recovery costs money.
   */
  subsidyCheck(dt) {
    this.subsidyTimer = (this.subsidyTimer || 0) + dt;
    if (this.subsidyTimer < 5) return;
    this.subsidyTimer = 0;
    if (this.money >= 130 || this.moneyRate > 0) return;
    const canRecover = this.world.entities.some((e) => e.kind === 'machine' && e.status === 'run')
      && this.world.entities.some((e) => e.kind === 'sink' && BUILDINGS[e.defId].sink === 'sell');
    if (canRecover) return;
    this.grant({ money: 150 });
    this.toast('REEF SUBSIDY GRANTED — $150', 'good');
  }

  updateEffects(dt) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const f = this.effects[i];
      f.life -= dt;
      f.y += f.vy * dt;
      f.vy *= 0.94;
      if (f.life <= 0) this.effects.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 42 * dt;   // buoyant-ish fall
      p.vx *= 0.97;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  checkQuests() {
    for (const q of this.quests) {
      if (q.done) continue;
      if (q.check(this)) {
        q.done = true;
        this.grant(q.reward);
        sfx('quest');
        this.toast('DIRECTIVE COMPLETE: ' + q.text, 'good');
        this.bus.emit('quests');
        break; // one per tick keeps the toasts readable
      }
    }
  }

  activeQuests(n = 4) {
    const done = this.quests.filter((q) => q.done);
    const todo = this.quests.filter((q) => !q.done).slice(0, n);
    return { done: done.length, total: this.quests.length, todo };
  }

  setSpeed(s) { this.speed = clamp(s, 0, 4); }

  // ------------------------------------------------------------------- saving

  toJSON() {
    return {
      v: 2, money: this.money, gear: this.gear, part: this.part, core: this.core,
      owned: [...this.owned], stats: this.stats,
      quests: this.quests.filter((q) => q.done).map((q) => q.id),
      world: this.world.toJSON(), time: this.time,
    };
  }

  static fromJSON(d) {
    const g = new Game();
    g.money = d.money ?? 500;
    g.gear = d.gear || 0;
    g.part = d.part || 0;
    g.core = d.core || 0;
    g.owned = new Set(d.owned || []);
    g.mods = computeMods(g.owned);
    g.time = d.time || 0;
    if (d.stats) g.stats = { ...g.stats, ...d.stats, produced: d.stats.produced || {}, banked: { gear: 0, part: 0, core: 0, ...(d.stats.banked || {}) }, sold: d.stats.sold || {} };
    const doneIds = new Set(d.quests || []);
    for (const q of g.quests) if (doneIds.has(q.id)) q.done = true;
    g.world = World.fromJSON(d.world || { belts: [], entities: [], unlockedW: START_W }, g);
    g.world.setBays(Math.min(g.mods.bays, MAX_BAYS));
    return g;
  }
}
