// DOM interface: HUD, hotbar, inspector, research tree, stats, help, toasts.
// The world is canvas; the chrome is DOM so text stays sharp at any zoom.

import { BUILDINGS, CATEGORIES, HOTBAR, costText, tierCost, TIER_COUNT, TIER_SPEED, TIER_DRAW } from './buildings.js';
import { ITEMS, itemIconEl } from './items.js';
import { thumbEl, uiIconEl } from './sprites.js';
import { TECH, TIER_NAMES, techAvailable } from './research.js';
import { fmtNum, fmtRate, fmtTime } from './util.js';
import { audio, sfx } from './audio.js';

const $ = (sel) => document.querySelector(sel);

const CAT_ICONS = {
  logistics: 'logistics', power: 'power', eels: 'eel', refine: 'refine', assembly: 'assembly',
};

export class UI {
  constructor(game) {
    this.game = game;
    this.input = null; // wired up by main
    this.cat = 'logistics';
    this.modalOpen = null;
    this.el = {
      money: $('#res-money b'), gear: $('#res-gear b'), part: $('#res-part b'), core: $('#res-core b'),
      rate: $('#rate-money'), pwrFill: $('#pwr-fill'), pwrTxt: $('#pwr-txt'),
      cats: $('#hotbar-cats'), items: $('#hotbar-items'), inspector: $('#inspector'),
      tooltip: $('#tooltip'), modalWrap: $('#modal-wrap'), modal: $('#modal'),
      toasts: $('#toasts'), quests: $('#q-list'), speed: $('#btn-speed'), sound: $('#btn-sound'),
    };
    this.mountIcons();
    this.buildCats();
    this.refreshHotbar();
    this.refreshQuests();
    this.bindChrome();
    this.refreshSound();
    this.refreshSpeed();

    game.bus.on('toast', ({ text, kind }) => this.toast(text, kind));
    game.bus.on('quests', () => this.refreshQuests());
    game.bus.on('resources', () => this.refreshHotbar());
    game.bus.on('research', () => { this.refreshHotbar(); if (this.modalOpen === 'tech') this.openModal('tech'); });
  }

  /** Replace every [data-icon] placeholder with a baked pixel-art canvas. */
  mountIcons() {
    for (const el of document.querySelectorAll('[data-icon]')) {
      if (el.dataset.iconMounted) continue;      // never stack on repeat calls
      el.dataset.iconMounted = '1';
      const icon = uiIconEl(el.dataset.icon, 1);
      if (el.tagName === 'I') el.replaceChildren(icon);
      else el.insertBefore(icon, el.firstChild);
    }
  }

  bindChrome() {
    $('#btn-tech').onclick = () => this.toggleModal('tech');
    $('#btn-stats').onclick = () => this.toggleModal('stats');
    $('#btn-help').onclick = () => this.toggleModal('help');
    $('#btn-sound').onclick = () => this.toggleSound();
    $('#btn-speed').onclick = () => this.cycleSpeed();
    $('#q-toggle').onclick = (e) => {
      const list = this.el.quests;
      const hidden = list.style.display === 'none';
      list.style.display = hidden ? '' : 'none';
      e.target.textContent = hidden ? '–' : '+';
    };
    this.el.modalWrap.addEventListener('mousedown', (e) => {
      if (e.target === this.el.modalWrap) this.closeModal();
    });
  }

  // -------------------------------------------------------------------- HUD

  refreshHUD() {
    const g = this.game;
    this.setRes(this.el.money, fmtNum(g.money));
    this.setRes(this.el.gear, fmtNum(g.gear));
    this.setRes(this.el.part, fmtNum(g.part));
    this.setRes(this.el.core, fmtNum(g.core));
    this.el.rate.textContent = '+' + fmtRate(g.moneyRate) + '/S';

    const { powerCap, powerDraw } = g.world;
    const pct = powerCap <= 0 ? (powerDraw > 0 ? 100 : 0) : Math.min(100, (powerDraw / powerCap) * 100);
    this.el.pwrFill.style.width = pct + '%';
    this.el.pwrFill.classList.toggle('over', powerDraw > powerCap + 0.01);
    this.el.pwrTxt.textContent = `${Math.round(powerDraw)} / ${Math.round(powerCap)} EW`;
  }

  /** Write a resource value, pulsing the chip when it actually changes. */
  setRes(el, text) {
    if (el.textContent === text) return;
    el.textContent = text;
    const chip = el.parentElement;
    chip.classList.remove('flash');
    void chip.offsetWidth;   // restart the CSS animation
    chip.classList.add('flash');
  }

  // ----------------------------------------------------------------- hotbar

  buildCats() {
    this.el.cats.innerHTML = '';
    for (const c of CATEGORIES) {
      const b = document.createElement('button');
      b.className = 'cat' + (c.id === this.cat ? ' on' : '');
      b.appendChild(uiIconEl(CAT_ICONS[c.id] || 'help', 1));
      b.appendChild(document.createTextNode(c.name));
      b.onclick = () => { this.cat = c.id; this.buildCats(); this.refreshHotbar(); };
      this.el.cats.appendChild(b);
    }
  }

  cycleCategory(d) {
    const i = CATEGORIES.findIndex((c) => c.id === this.cat);
    this.cat = CATEGORIES[(i + d + CATEGORIES.length) % CATEGORIES.length].id;
    this.buildCats();
    this.refreshHotbar();
  }

  currentSlots() { return HOTBAR[this.cat] || []; }

  pickSlot(i) {
    const ids = this.currentSlots();
    if (i < 0 || i >= ids.length) return;
    const id = ids[i];
    const def = BUILDINGS[id];
    if (def.unlock && !this.game.owned.has(def.unlock)) { sfx('error'); this.toast('Locked — research ' + def.name, 'bad'); return; }
    this.input.setTool(this.input.tool === id ? null : id);
  }

  refreshHotbar() {
    const wrap = this.el.items;
    // rebuilding removes the hovered slot without firing mouseleave, which
    // would otherwise strand the tooltip on screen
    this.hideTooltip();
    wrap.innerHTML = '';
    const ids = this.currentSlots();
    ids.forEach((id, i) => {
      const def = BUILDINGS[id];
      const locked = def.unlock && !this.game.owned.has(def.unlock);
      const poor = !locked && !this.game.canAfford(def.cost);
      const el = document.createElement('div');
      el.className = 'slot' + (this.input && this.input.tool === id ? ' on' : '') + (locked ? ' locked' : poor ? ' poor' : '');
      el.appendChild(Object.assign(document.createElement('span'), { className: 'key', textContent: i + 1 }));
      el.appendChild(thumbEl(id, 30));
      el.appendChild(Object.assign(document.createElement('span'), { className: 'nm', textContent: def.name }));
      el.onclick = () => this.pickSlot(i);
      el.onmouseenter = (e) => this.showTooltip(this.buildingTooltip(def, locked), e.currentTarget);
      el.onmouseleave = () => this.hideTooltip();
      wrap.appendChild(el);
    });
  }

  buildingTooltip(def, locked) {
    const g = this.game;
    const div = document.createElement('div');
    const head = document.createElement('div');
    head.className = 'tt-head';
    head.appendChild(thumbEl(def.id, 24));
    head.appendChild(Object.assign(document.createElement('h4'), { textContent: def.name }));
    div.appendChild(head);
    div.appendChild(Object.assign(document.createElement('div'), { className: 'desc', textContent: def.desc || '' }));

    const line = (k, v) => {
      const d = document.createElement('div');
      d.className = 'line';
      d.innerHTML = `<span>${k}</span><span>${v}</span>`;
      return d;
    };
    if (def.kind === 'generator') div.appendChild(line('Output', `+${-def.power} EW`));
    else if (def.power) div.appendChild(line('Power draw', `${def.power} EW`));
    if (def.w > 1) div.appendChild(line('Footprint', `${def.w}x${def.h}`));

    if (def.recipe) {
      div.appendChild(line('Cycle', def.recipe.time + 's'));
      const r = document.createElement('div');
      r.className = 'recipe';
      const ins = Object.entries(def.recipe.in);
      if (ins.length === 0) r.appendChild(Object.assign(document.createElement('span'), { textContent: 'HARVEST' }));
      ins.forEach(([id, n], i) => {
        if (i) r.appendChild(Object.assign(document.createElement('span'), { textContent: '+' }));
        r.appendChild(itemIconEl(id, 2));
        r.appendChild(Object.assign(document.createElement('span'), { textContent: 'x' + n }));
      });
      r.appendChild(Object.assign(document.createElement('span'), { textContent: '>' }));
      for (const [id, n] of Object.entries(def.recipe.out)) {
        r.appendChild(itemIconEl(id, 2));
        r.appendChild(Object.assign(document.createElement('span'), { textContent: `x${n} ($${ITEMS[id].value})` }));
      }
      div.appendChild(r);
    }

    const cost = document.createElement('div');
    cost.className = 'cost';
    if (locked) {
      cost.innerHTML = `<span class="no">LOCKED — RESEARCH REQUIRED</span>`;
    } else {
      const ok = g.canAfford(def.cost);
      cost.innerHTML = `<span class="${ok ? 'ok' : 'no'}">COST: ${costText(def.cost)}</span>`;
    }
    div.appendChild(cost);
    if (def.kind === 'belt') div.appendChild(Object.assign(document.createElement('div'), { className: 'hint', textContent: 'Drag to lay a run · R rotates' }));
    return div;
  }

  // -------------------------------------------------------------- inspector

  showInspector(e) {
    const box = this.el.inspector;
    if (!e) { box.classList.add('hidden'); box.innerHTML = ''; return; }
    const def = BUILDINGS[e.defId];
    const g = this.game;
    box.classList.remove('hidden');
    box.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'ins-head';
    head.appendChild(thumbEl(def.id, 28));
    const ht = document.createElement('div');
    ht.innerHTML = `<h3>${def.name}${e.tier ? ' MK ' + 'I'.repeat(e.tier + 1) : ''}</h3>
      <div class="sub">${def.desc || ''}</div>`;
    head.appendChild(ht);
    box.appendChild(head);

    const row = (k, v, cls = '') => {
      const d = document.createElement('div');
      d.className = 'row';
      d.innerHTML = `<span>${k}</span><b class="${cls}">${v}</b>`;
      box.appendChild(d);
      return d;
    };

    const statusText = {
      run: 'RUNNING', starved: 'WAITING FOR INPUT', full: 'OUTPUT BLOCKED', brownout: 'BROWNOUT', idle: 'IDLE',
    }[e.status] || 'IDLE';
    row('Status', statusText, e.status === 'run' ? '' : 'warn');

    if (e.kind === 'generator') {
      row('Output', `+${Math.round(-def.power * g.mods.power * TIER_SPEED[e.tier])} EW`);
    } else if (def.power) {
      row('Draw', `${(def.power * g.mods.draw * TIER_DRAW[e.tier] * (e.over ? 2 : 1)).toFixed(1)} EW`);
    }

    if (def.recipe) {
      const perMin = (60 / def.recipe.time) * g.mods.speed * TIER_SPEED[e.tier] * (e.over ? 1.65 : 1);
      row('Rate', `${perMin.toFixed(1)} / MIN`);
      row('Produced', fmtNum(e.produced));

      const bar = document.createElement('div');
      bar.className = 'bar';
      bar.innerHTML = `<div style="width:${Math.round(e.progress * 100)}%"></div>`;
      box.appendChild(bar);

      const ins = Object.entries(def.recipe.in);
      if (ins.length) {
        const sec = document.createElement('div');
        sec.className = 'sec';
        sec.innerHTML = '<div class="row"><span>Input buffer</span></div>';
        const buf = document.createElement('div');
        buf.className = 'buf';
        for (const [id, n] of ins) {
          const chip = document.createElement('span');
          chip.className = 'chip';
          chip.appendChild(itemIconEl(id, 2));
          chip.appendChild(document.createTextNode(`${e.inBuf[id] || 0}/${n}`));
          buf.appendChild(chip);
        }
        sec.appendChild(buf);
        box.appendChild(sec);
      }
      const outSec = document.createElement('div');
      outSec.className = 'sec';
      outSec.innerHTML = '<div class="row"><span>Output queue</span><b>' + e.outBuf.length + '/8</b></div>';
      box.appendChild(outSec);
    }

    if (e.kind === 'sink') {
      const stat = def.sink === 'sell'
        ? `$${fmtNum(g.stats.earned)} lifetime`
        : `${g.stats.banked.gear} gear · ${g.stats.banked.part} part · ${g.stats.banked.core} core`;
      row('Delivered', stat);
    }

    // --- actions ---
    const acts = document.createElement('div');
    acts.className = 'sec';
    box.appendChild(acts);

    if (e.kind !== 'sink' && e.tier < TIER_COUNT - 1) {
      const cost = tierCost(def, e.tier);
      const btn = document.createElement('button');
      btn.className = 'btn';
      btn.textContent = `UPGRADE TO MK ${'I'.repeat(e.tier + 2)} — ${costText(cost)}`;
      btn.disabled = !g.canAfford(cost);
      btn.onclick = () => { g.upgradeMachine(e); this.showInspector(e); };
      acts.appendChild(btn);
      const note = document.createElement('div');
      note.className = 'row';
      note.innerHTML = `<span>Mk ${'I'.repeat(e.tier + 2)}</span><b>+${Math.round((TIER_SPEED[e.tier + 1] / TIER_SPEED[e.tier] - 1) * 100)}% SPEED</b>`;
      acts.appendChild(note);
    }

    if (e.kind === 'machine') {
      const oc = document.createElement('button');
      oc.className = 'btn' + (e.over ? ' on' : '');
      oc.textContent = e.over ? 'OVERCLOCK: ON (2X POWER)' : 'OVERCLOCK: OFF';
      oc.disabled = !g.owned.has('overclock');
      oc.onclick = () => { g.toggleOverclock(e); this.showInspector(e); };
      acts.appendChild(oc);
    }

    const del = document.createElement('button');
    del.className = 'btn warn';
    del.textContent = 'DEMOLISH (X) — 50% BACK';
    del.onclick = () => {
      g.demolish(e.x, e.y);
      if (this.input) this.input.selected = null;
      this.showInspector(null);
    };
    acts.appendChild(del);

    if (e.status === 'brownout') {
      acts.appendChild(Object.assign(document.createElement('div'), { className: 'warnline', textContent: '! GRID OVERLOADED — BUILD MORE VOLT TANKS' }));
    }
  }

  /** Live-refresh the numbers in an open inspector without rebuilding it. */
  tickInspector(e) {
    if (!e || this.el.inspector.classList.contains('hidden')) return;
    const bar = this.el.inspector.querySelector('.bar > div');
    if (bar) bar.style.width = Math.round(e.progress * 100) + '%';
  }

  // ---------------------------------------------------------------- quests

  refreshQuests() {
    const { done, total, todo } = this.game.activeQuests(4);
    const list = this.el.quests;
    list.innerHTML = '';
    const head = document.querySelector('.q-head span');
    head.textContent = `DIRECTIVES ${done}/${total}`;
    todo.forEach((q, i) => {
      const li = document.createElement('li');
      li.className = i === 0 ? 'active' : '';
      const rw = [];
      if (q.reward.money) rw.push('$' + q.reward.money);
      if (q.reward.gear) rw.push(q.reward.gear + ' gear');
      if (q.reward.part) rw.push(q.reward.part + ' part');
      li.innerHTML = `${q.text} <i>[${rw.join(' ')}]</i>`;
      list.appendChild(li);
    });
    if (!todo.length) {
      const li = document.createElement('li');
      li.className = 'done';
      li.textContent = 'ALL DIRECTIVES COMPLETE — THE REEF IS YOURS';
      list.appendChild(li);
    }
  }

  // ---------------------------------------------------------------- modals

  toggleModal(name) {
    if (this.modalOpen === name) this.closeModal();
    else this.openModal(name);
  }

  closeModal() {
    this.modalOpen = null;
    this.el.modalWrap.classList.add('hidden');
  }

  openModal(name) {
    this.modalOpen = name;
    const m = this.el.modal;
    m.innerHTML = '';
    const close = document.createElement('button');
    close.className = 'btn close';
    close.textContent = 'X';
    close.onclick = () => this.closeModal();
    m.appendChild(close);
    if (name === 'tech') this.renderTech(m);
    else if (name === 'stats') this.renderStats(m);
    else this.renderHelp(m);
    this.el.modalWrap.classList.remove('hidden');
  }

  renderTech(m) {
    const g = this.game;
    m.appendChild(Object.assign(document.createElement('h2'), { textContent: 'R&D — ABYSSAL SCIENCE DIVISION' }));
    m.appendChild(Object.assign(document.createElement('p'), {
      className: 'intro',
      textContent: 'Gears, Parts and Volt Cores must be delivered to a Vault before they can be spent here. Leases widen the factory floor eastward.',
    }));
    for (const tier of [1, 2, 3, 4]) {
      const nodes = TECH.filter((t) => t.tier === tier);
      if (!nodes.length) continue;
      const sec = document.createElement('div');
      sec.className = 'tier';
      sec.appendChild(Object.assign(document.createElement('h3'), { textContent: `TIER ${tier} — ${TIER_NAMES[tier]}` }));
      const grid = document.createElement('div');
      grid.className = 'tech-grid';
      for (const t of nodes) {
        const owned = g.owned.has(t.id);
        const avail = techAvailable(t, g.owned);
        const poor = !g.canAfford(t.cost);
        const el = document.createElement('div');
        el.className = 'tech' + (owned ? ' owned' : !avail ? ' locked' : poor ? ' poor' : '');
        const reqTxt = !avail ? `<div class="t-ds" style="color:#ff8a8a">REQUIRES: ${t.req.map((r) => (TECH.find((x) => x.id === r) || {}).name || r).join(', ')}</div>` : '';
        el.innerHTML = `<div class="t-nm">${t.name}</div>
          <div class="t-ds">${t.desc}</div>${reqTxt}
          <div class="t-cost">${owned ? '<span class="ok">OWNED</span>' : `<span class="${poor ? 'no' : ''}">${costText(t.cost)}</span>`}</div>`;
        if (!owned && avail) el.onclick = () => { if (g.buyTech(t.id)) this.openModal('tech'); };
        grid.appendChild(el);
      }
      sec.appendChild(grid);
      m.appendChild(sec);
    }
  }

  renderStats(m) {
    const g = this.game;
    m.appendChild(Object.assign(document.createElement('h2'), { textContent: 'FACTORY REPORT' }));
    const grid = document.createElement('div');
    grid.className = 'stat-grid';
    const machines = g.world.entities.filter((e) => e.kind === 'machine').length;
    const gens = g.world.entities.filter((e) => e.kind === 'generator').length;
    const rows = [
      ['Net worth', '$' + fmtNum(g.money)],
      ['Income', '$' + fmtRate(g.moneyRate) + '/s'],
      ['Lifetime earnings', '$' + fmtNum(g.stats.earned)],
      ['Items shipped', fmtNum(g.stats.shipped)],
      ['Machines', machines],
      ['Generators', gens],
      ['Conveyor tiles', g.world.belts.length],
      ['Items in transit', g.world.itemsOnBelts()],
      ['Grid load', `${Math.round(g.world.powerDraw)} / ${Math.round(g.world.powerCap)} EW`],
      ['Research owned', `${g.owned.size} / ${TECH.length}`],
      ['Floor leased', `${g.world.unlockedW} tiles`],
      ['Shift time', fmtTime(g.stats.playtime)],
    ];
    for (const [k, v] of rows) {
      const d = document.createElement('div');
      d.className = 'stat';
      d.innerHTML = `<i>${k}</i><b>${v}</b>`;
      grid.appendChild(d);
    }
    m.appendChild(grid);

    const prod = Object.entries(g.stats.produced).sort((a, b) => b[1] - a[1]);
    if (prod.length) {
      const sec = document.createElement('div');
      sec.className = 'tier';
      sec.appendChild(Object.assign(document.createElement('h3'), { textContent: 'PRODUCTION LEDGER' }));
      const grid2 = document.createElement('div');
      grid2.className = 'stat-grid';
      for (const [id, n] of prod) {
        if (!ITEMS[id]) continue;
        const d = document.createElement('div');
        d.className = 'stat';
        d.style.display = 'flex';
        d.style.alignItems = 'center';
        d.style.gap = '6px';
        d.appendChild(itemIconEl(id, 2));
        const txt = document.createElement('div');
        txt.innerHTML = `<i>${ITEMS[id].name}</i><b>${fmtNum(n)}</b>`;
        d.appendChild(txt);
        grid2.appendChild(d);
      }
      sec.appendChild(grid2);
      m.appendChild(sec);
    }
  }

  renderHelp(m) {
    m.appendChild(Object.assign(document.createElement('h2'), { textContent: 'EEL.CO OPERATIONS MANUAL' }));
    const cols = document.createElement('div');
    cols.className = 'help-cols';
    cols.innerHTML = `
      <div>
        <h3>The loop</h3>
        <p><b>1.</b> Build <b>Volt Tanks</b>. Electric eels feed the grid — every other machine drains it. If draw exceeds capacity the whole factory browns out and slows down.</p>
        <p><b>2.</b> Build worker eel tanks: <b>Burrow Rig</b> (ore), <b>Kelp Grove</b> (kelp), <b>Pearl Reef</b> (pearls), <b>Sand Sifter</b> (silica).</p>
        <p><b>3.</b> Run <b>conveyors</b> from a machine to the next. Machines push onto any adjacent belt pointing away, and accept from any belt pointing in.</p>
        <p><b>4.</b> Refine and assemble: ore &gt; ingots &gt; gears &gt; parts; pearls + fiber &gt; <b>Pearl Necklaces</b>.</p>
        <p><b>5.</b> Belt goods into a <b>Shipping Dock</b> for money, or into a <b>Vault</b> to bank gears, parts and cores as build currency.</p>
        <p><b>6.</b> Spend it in <b>Research</b> on speed, power, market rates, new machines and new factory bays.</p>
      </div>
      <div>
        <h3>Controls</h3>
        <p><kbd>1</kbd>–<kbd>9</kbd> pick a building · <kbd>Tab</kbd> next category</p>
        <p><kbd>Click</kbd> place · <kbd>Drag</kbd> lay a belt run · <kbd>R</kbd> rotate belt</p>
        <p><kbd>Right-click</kbd> or <kbd>X</kbd> demolish (50% refund)</p>
        <p><kbd>Click</kbd> a machine to inspect · <kbd>U</kbd> upgrade · <kbd>O</kbd> overclock</p>
        <p><kbd>WASD</kbd>/arrows pan · <kbd>Wheel</kbd> zoom · <kbd>Space</kbd> pause</p>
        <p><kbd>G</kbd> grid · <kbd>T</kbd> research · <kbd>V</kbd> stats · <kbd>M</kbd> sound · <kbd>Esc</kbd> cancel</p>
        <h3>Tips</h3>
        <p>A stalled machine shows a badge: a missing ingredient, <b>F</b> for a blocked output, or a bolt for a brownout.</p>
        <p>Belts back up realistically — a full belt is a sign you need another machine downstream, not another miner.</p>
        <p>Upgrade a single machine to <b>Mk III</b> before building a second one: it costs less floor space and less power than two Mk I.</p>
        <p>The game saves automatically every 15 seconds.</p>
      </div>`;
    m.appendChild(cols);

    const foot = document.createElement('div');
    foot.className = 'tier';
    const reset = document.createElement('button');
    reset.className = 'btn warn';
    reset.textContent = 'WIPE SAVE & START A NEW SHIFT';
    reset.onclick = () => this.onReset && this.onReset();
    foot.appendChild(reset);
    m.appendChild(foot);
  }

  // --------------------------------------------------------------- tooltip

  showTooltip(node, anchor) {
    const tt = this.el.tooltip;
    tt.innerHTML = '';
    tt.appendChild(node);
    tt.classList.remove('hidden');
    const r = anchor.getBoundingClientRect();
    const tr = tt.getBoundingClientRect();
    let x = r.left + r.width / 2 - tr.width / 2;
    x = Math.max(6, Math.min(window.innerWidth - tr.width - 6, x));
    tt.style.left = x + 'px';
    tt.style.top = Math.max(6, r.top - tr.height - 8) + 'px';
  }

  hideTooltip() { this.el.tooltip.classList.add('hidden'); }

  // ---------------------------------------------------------------- chrome

  toast(text, kind = '') {
    const t = document.createElement('div');
    t.className = 'toast ' + kind;
    t.appendChild(uiIconEl(kind === 'bad' ? 'help' : kind === 'good' ? 'flask' : 'bolt', 1));
    t.appendChild(document.createTextNode(text));
    this.el.toasts.appendChild(t);
    setTimeout(() => {
      t.style.transition = 'opacity .3s';
      t.style.opacity = '0';
      setTimeout(() => t.remove(), 320);
    }, 2200);
    while (this.el.toasts.children.length > 4) this.el.toasts.firstChild.remove();
  }

  cycleSpeed() {
    const g = this.game;
    if (g.paused) { g.paused = false; g.speed = 1; }
    else g.speed = g.speed >= 4 ? 1 : g.speed * 2;
    this.refreshSpeed();
  }

  refreshSpeed() {
    const g = this.game;
    this.el.speed.textContent = g.paused ? 'PAUSED' : g.speed + 'X';
    this.el.speed.classList.toggle('on', !g.paused && g.speed > 1);
    this.el.speed.classList.toggle('warn', g.paused);
  }

  toggleSound() {
    audio.enabled = !audio.enabled;
    this.refreshSound();
  }

  refreshSound() {
    this.el.sound.classList.toggle('on', audio.enabled);
    this.el.sound.textContent = audio.enabled ? 'SFX' : 'MUTE';
  }
}
