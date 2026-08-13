// Building catalogue. Every machine is a 3x3 tile block except conveyors (1x1).
//
//  kind:
//    'belt'      – moves items
//    'generator' – electric eels, adds capacity to the power grid
//    'machine'   – consumes power (+ inputs) and produces an output
//    'sink'      – Dock (sell) / Vault (bank gears, parts, cores)
//
//  art: which chassis the sprite baker draws
//    'tank' (eel habitat) | 'furnace' | 'shop' | 'bench' | 'gen' | 'dock' | 'vault'

export const CATEGORIES = [
  { id: 'logistics', name: 'Logistics' },
  { id: 'power', name: 'Power' },
  { id: 'eels', name: 'Eel Tanks' },
  { id: 'refine', name: 'Refining' },
  { id: 'assembly', name: 'Assembly' },
];

export const BUILDINGS = {
  // ---------------------------------------------------------------- logistics
  belt: {
    name: 'Conveyor', cat: 'logistics', kind: 'belt', w: 1, h: 1,
    cost: { money: 5 }, power: 0,
    desc: 'Carries items one tile at a time. Drag to lay a whole run; press R to flip the direction.',
    frame: ['#5d6f7e', '#38495a', '#1d2a36'],
  },
  dock: {
    name: 'Shipping Dock', cat: 'logistics', kind: 'sink', sink: 'sell', w: 3, h: 3,
    cost: { money: 50 }, power: 2,
    desc: 'Sells anything delivered to it at market price. Your only source of money.',
    art: 'dock', frame: ['#c58a3a', '#8a5a1d', '#4a2f0d'],
  },
  vault: {
    name: 'Vault', cat: 'logistics', kind: 'sink', sink: 'bank', w: 3, h: 3,
    cost: { money: 150 }, power: 3,
    desc: 'Banks Gears, Parts and Volt Cores as construction currency instead of selling them.',
    art: 'vault', frame: ['#9fb4c4', '#5e7284', '#2d3b47'],
  },

  // -------------------------------------------------------------------- power
  volt: {
    name: 'Volt Tank', cat: 'power', kind: 'generator', w: 3, h: 3,
    cost: { money: 120 }, power: -22,
    desc: 'A young electric eel on a coil rig. Feeds 22 EW into the factory grid. Needs no input.',
    art: 'gen', frame: ['#3f7f96', '#245a6d', '#123340'], eel: '#f2e35c', tank: '#123a4d',
  },
  dynamo: {
    name: 'Dynamo Reef', cat: 'power', kind: 'generator', w: 3, h: 3,
    cost: { money: 950, gear: 6 }, power: -95, unlock: 'unlock_dynamo',
    desc: 'A whole colony of adult electric eels wired in series. 95 EW.',
    art: 'gen', frame: ['#4a94ad', '#2b6b80', '#143b4a'], eel: '#ffe066', tank: '#0f4a5e', big: true,
  },

  // ---------------------------------------------------------------- eel tanks
  kelp_grove: {
    name: 'Kelp Grove', cat: 'eels', kind: 'machine', w: 3, h: 3,
    cost: { money: 150 }, power: 4,
    recipe: { in: {}, out: { kelp: 1 }, time: 2.5 },
    desc: 'Grazer eels crop the kelp wall and bundle it.',
    art: 'tank', frame: ['#3f7a52', '#255338', '#12301f'], eel: '#7bd66a', tank: '#123a2a',
  },
  burrow_rig: {
    name: 'Burrow Rig', cat: 'eels', kind: 'machine', w: 3, h: 3,
    cost: { money: 220 }, power: 8,
    recipe: { in: {}, out: { ore: 1 }, time: 2.0 },
    desc: 'A mining eel drills the seabed for nickel ore.',
    art: 'tank', frame: ['#7a6a4a', '#54462c', '#2c2416'], eel: '#c9a06a', tank: '#3a3020', drill: true,
  },
  sifter: {
    name: 'Sand Sifter', cat: 'eels', kind: 'machine', w: 3, h: 3,
    cost: { money: 260 }, power: 5, unlock: 'unlock_sifter',
    recipe: { in: {}, out: { silica: 1 }, time: 2.2 },
    desc: 'Sand eels strain silica out of the dune floor.',
    art: 'tank', frame: ['#a08c5c', '#6f5d38', '#3a301c'], eel: '#f2dfa6', tank: '#3d3620',
  },
  pearl_reef: {
    name: 'Pearl Reef', cat: 'eels', kind: 'machine', w: 3, h: 3,
    cost: { money: 320 }, power: 6,
    recipe: { in: {}, out: { pearl: 1 }, time: 3.5 },
    desc: 'Pearl eels coax oysters open and carry the pearls out.',
    art: 'tank', frame: ['#7d6a86', '#54455e', '#2b2231'], eel: '#f3d6ea', tank: '#332a3d',
  },
  abyss_bore: {
    name: 'Abyss Bore', cat: 'eels', kind: 'machine', w: 3, h: 3,
    cost: { money: 3200, gear: 15, part: 5 }, power: 30, unlock: 'unlock_abyss',
    recipe: { in: {}, out: { crystal: 1 }, time: 6.0 },
    desc: 'A pressure-hardened eel hauls charged crystal from the trench.',
    art: 'tank', frame: ['#5b4a86', '#3a2d5e', '#1e1633'], eel: '#c79bff', tank: '#241a3d', drill: true,
  },

  // ---------------------------------------------------------------- refining
  smelter: {
    name: 'Smelter', cat: 'refine', kind: 'machine', w: 3, h: 3,
    cost: { money: 350 }, power: 12,
    recipe: { in: { ore: 2 }, out: { ingot: 1 }, time: 2.2 },
    desc: 'Thermal vent furnace. Melts ore down into clean nickel ingots.',
    art: 'furnace', frame: ['#8a5a4a', '#5e3a2e', '#301c15'], glow: '#ff9a3c',
  },
  loom: {
    name: 'Kelp Loom', cat: 'refine', kind: 'machine', w: 3, h: 3,
    cost: { money: 280 }, power: 7,
    recipe: { in: { kelp: 2 }, out: { fiber: 1 }, time: 2.0 },
    desc: 'Twists raw kelp into strong fiber cord.',
    art: 'shop', frame: ['#4f7a4a', '#33532e', '#1a2c17'],
  },
  kiln: {
    name: 'Glass Kiln', cat: 'refine', kind: 'machine', w: 3, h: 3,
    cost: { money: 430, gear: 2 }, power: 13, unlock: 'unlock_kiln',
    recipe: { in: { silica: 2 }, out: { glass: 1 }, time: 2.4 },
    desc: 'Fires silica into panes of sea glass.',
    art: 'furnace', frame: ['#4a7a8a', '#2e535e', '#152c33'], glow: '#7ef0ff',
  },
  wire_drawer: {
    name: 'Wire Drawer', cat: 'refine', kind: 'machine', w: 3, h: 3,
    cost: { money: 520, gear: 2 }, power: 11, unlock: 'unlock_wire',
    recipe: { in: { ingot: 1 }, out: { wire: 2 }, time: 2.6 },
    desc: 'Pulls one ingot into two spools of conductive wire.',
    art: 'shop', frame: ['#8a6a3a', '#5e4726', '#302413'],
  },
  machine_shop: {
    name: 'Machine Shop', cat: 'refine', kind: 'machine', w: 3, h: 3,
    cost: { money: 640 }, power: 16,
    recipe: { in: { ingot: 2 }, out: { gear: 1 }, time: 3.0 },
    desc: 'Cuts ingots into gears — the backbone of every upgrade.',
    art: 'shop', frame: ['#8a7a4a', '#5e532e', '#302a17'],
  },

  // ---------------------------------------------------------------- assembly
  jeweler: {
    name: 'Jeweler', cat: 'assembly', kind: 'machine', w: 3, h: 3,
    cost: { money: 720, gear: 4 }, power: 14, unlock: 'unlock_jeweler',
    recipe: { in: { pearl: 2, fiber: 1 }, out: { necklace: 1 }, time: 4.0 },
    desc: 'Strings pearls onto kelp cord. The house product of Eel.co.',
    art: 'bench', frame: ['#9a7f8f', '#6b5563', '#372a33'],
  },
  assembler: {
    name: 'Assembler', cat: 'assembly', kind: 'machine', w: 3, h: 3,
    cost: { money: 1250, gear: 8 }, power: 22, unlock: 'unlock_assembler',
    recipe: { in: { gear: 1, ingot: 1 }, out: { part: 1 }, time: 5.0 },
    desc: 'Bolts gears to housings to make Machine Parts for heavy upgrades.',
    art: 'bench', frame: ['#6d7f8f', '#495763', '#242c33'],
  },
  circuit_bench: {
    name: 'Circuit Bench', cat: 'assembly', kind: 'machine', w: 3, h: 3,
    cost: { money: 1700, gear: 6, part: 2 }, power: 26, unlock: 'unlock_circuit',
    recipe: { in: { glass: 1, wire: 2 }, out: { circuit: 1 }, time: 4.5 },
    desc: 'Etches wire onto glass to print eel-safe circuitry.',
    art: 'bench', frame: ['#4a8a63', '#2e5e42', '#153021'],
  },
  drive_works: {
    name: 'Drive Works', cat: 'assembly', kind: 'machine', w: 3, h: 3,
    cost: { money: 4200, gear: 20, part: 10 }, power: 40, unlock: 'unlock_drive',
    recipe: { in: { circuit: 1, part: 1 }, out: { drive: 1 }, time: 8.0 },
    desc: 'Builds Eel Drives — the highest-margin product on the market.',
    art: 'bench', frame: ['#3f7f96', '#245a6d', '#123340'],
  },
  crystal_lab: {
    name: 'Crystal Lab', cat: 'assembly', kind: 'machine', w: 3, h: 3,
    cost: { money: 6500, gear: 30, part: 20 }, power: 55, unlock: 'unlock_crystal_lab',
    recipe: { in: { crystal: 2, circuit: 1 }, out: { core: 1 }, time: 10.0 },
    desc: 'Cages a charged crystal in circuitry to forge a Volt Core.',
    art: 'bench', frame: ['#6b4a96', '#452d6b', '#221636'],
  },
};

for (const [id, b] of Object.entries(BUILDINGS)) {
  b.id = id;
  b.art = b.art || 'shop';
  b.frame = b.frame || ['#5d6f7e', '#38495a', '#1d2a36'];
}

/** Build order in the hotbar, per category. */
export const HOTBAR = {
  logistics: ['belt', 'dock', 'vault'],
  power: ['volt', 'dynamo'],
  eels: ['kelp_grove', 'burrow_rig', 'sifter', 'pearl_reef', 'abyss_bore'],
  refine: ['smelter', 'loom', 'kiln', 'wire_drawer', 'machine_shop'],
  assembly: ['jeweler', 'assembler', 'circuit_bench', 'drive_works', 'crystal_lab'],
};

export const TIER_COUNT = 3;
/** Per-machine Mk upgrades: faster, but hungrier. */
export const TIER_SPEED = [1, 1.45, 2.0];
export const TIER_DRAW = [1, 1.2, 1.45];

/** Cost to take a single machine from `tier` to `tier+1`. */
export function tierCost(def, tier) {
  const base = def.cost.money || 100;
  if (tier === 0) return { money: Math.round(base * 0.8), gear: 3 };
  return { money: Math.round(base * 1.6), gear: 8, part: 3 };
}

export function costText(cost) {
  const bits = [];
  if (cost.money) bits.push('$' + cost.money);
  if (cost.gear) bits.push(cost.gear + ' GEAR');
  if (cost.part) bits.push(cost.part + ' PART');
  if (cost.core) bits.push(cost.core + ' CORE');
  return bits.join('  ') || 'FREE';
}
