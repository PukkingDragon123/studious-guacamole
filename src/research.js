// Research tree. Nodes either unlock a building, widen the factory bay, or
// stack a multiplier into state.mods (recomputed from scratch on every buy so
// loading a save can never double-apply an effect).

export const TECH = [
  // ------------------------------------------------------------------ tier 1
  { id: 'unlock_sifter', tier: 1, name: 'Sand Eel Husbandry', cost: { money: 300 },
    desc: 'Unlocks the Sand Sifter, which harvests silica.' },
  { id: 'belts1', tier: 1, name: 'Greased Treads I', cost: { money: 400 },
    desc: 'Conveyors run 50% faster.', mod: { belt: 0.5 } },
  { id: 'vigor1', tier: 1, name: 'Eel Vigor I', cost: { money: 550 },
    desc: 'Every eel and machine works 25% faster.', mod: { speed: 0.25 } },
  { id: 'power1', tier: 1, name: 'Volt Surge I', cost: { money: 480 },
    desc: 'Generators produce 30% more power.', mod: { power: 0.3 } },
  { id: 'unlock_jeweler', tier: 1, name: 'Jewelcraft', cost: { money: 650 },
    desc: 'Unlocks the Jeweler — pearls + fiber into Pearl Necklaces.' },
  { id: 'bay2', tier: 1, name: 'Bay II Lease', cost: { money: 900 },
    desc: 'Extends the factory floor 22 tiles to the east.', bay: 1 },

  // ------------------------------------------------------------------ tier 2
  { id: 'unlock_kiln', tier: 2, name: 'Vent Firing', cost: { money: 1200, gear: 4 }, req: ['unlock_sifter'],
    desc: 'Unlocks the Glass Kiln.' },
  { id: 'unlock_wire', tier: 2, name: 'Wire Drawing', cost: { money: 1300, gear: 4 },
    desc: 'Unlocks the Wire Drawer.' },
  { id: 'unlock_assembler', tier: 2, name: 'Heavy Fitting', cost: { money: 1800, gear: 10 },
    desc: 'Unlocks the Assembler, which produces Machine Parts.' },
  { id: 'market1', tier: 2, name: 'Trade Charter I', cost: { money: 1500, gear: 5 },
    desc: 'All goods sell for 25% more.', mod: { sell: 0.25 } },
  { id: 'belts2', tier: 2, name: 'Greased Treads II', cost: { money: 2500, gear: 10 }, req: ['belts1'],
    desc: 'Conveyors run another 60% faster.', mod: { belt: 0.6 } },
  { id: 'vigor2', tier: 2, name: 'Eel Vigor II', cost: { money: 3000, gear: 12 }, req: ['vigor1'],
    desc: 'Machines work another 35% faster.', mod: { speed: 0.35 } },
  { id: 'power2', tier: 2, name: 'Volt Surge II', cost: { money: 2800, gear: 10 }, req: ['power1'],
    desc: 'Generators produce another 45% power.', mod: { power: 0.45 } },
  { id: 'efficiency1', tier: 2, name: 'Insulated Coils', cost: { money: 2200, gear: 8 },
    desc: 'Machines draw 20% less power.', mod: { draw: -0.2 } },
  { id: 'bay3', tier: 2, name: 'Bay III Lease', cost: { money: 3500, gear: 12 }, req: ['bay2'],
    desc: 'Extends the factory floor another 22 tiles.', bay: 1 },

  // ------------------------------------------------------------------ tier 3
  { id: 'unlock_circuit', tier: 3, name: 'Wet Lithography', cost: { money: 4000, gear: 14, part: 4 },
    req: ['unlock_kiln', 'unlock_wire'], desc: 'Unlocks the Circuit Bench.' },
  { id: 'unlock_dynamo', tier: 3, name: 'Colony Wiring', cost: { money: 3600, gear: 12, part: 4 }, req: ['power2'],
    desc: 'Unlocks the Dynamo Reef: 95 EW from one footprint.' },
  { id: 'overclock', tier: 3, name: 'Overclock Rigging', cost: { money: 3000, gear: 10, part: 4 },
    desc: 'Lets any machine be overclocked: +65% speed for double power draw.' },
  { id: 'market2', tier: 3, name: 'Trade Charter II', cost: { money: 5200, gear: 18, part: 6 }, req: ['market1'],
    desc: 'All goods sell for another 35%.', mod: { sell: 0.35 } },
  { id: 'belts3', tier: 3, name: 'Greased Treads III', cost: { money: 6000, gear: 20, part: 8 }, req: ['belts2'],
    desc: 'Conveyors run another 70% faster.', mod: { belt: 0.7 } },
  { id: 'vigor3', tier: 3, name: 'Eel Vigor III', cost: { money: 7000, gear: 24, part: 10 }, req: ['vigor2'],
    desc: 'Machines work another 45% faster.', mod: { speed: 0.45 } },
  { id: 'efficiency2', tier: 3, name: 'Superconductors', cost: { money: 6500, gear: 22, part: 10 }, req: ['efficiency1'],
    desc: 'Machines draw another 25% less power.', mod: { draw: -0.25 } },
  { id: 'bay4', tier: 3, name: 'Bay IV Lease', cost: { money: 8000, gear: 26, part: 12 }, req: ['bay3'],
    desc: 'Extends the factory floor another 22 tiles.', bay: 1 },

  // ------------------------------------------------------------------ tier 4
  { id: 'unlock_abyss', tier: 4, name: 'Trench Diving', cost: { money: 12000, gear: 40, part: 18 }, req: ['unlock_circuit'],
    desc: 'Unlocks the Abyss Bore, which mines charged crystal.' },
  { id: 'unlock_drive', tier: 4, name: 'Drive Engineering', cost: { money: 15000, gear: 45, part: 22 }, req: ['unlock_circuit'],
    desc: 'Unlocks the Drive Works — Eel Drives at $420 a unit.' },
  { id: 'unlock_crystal_lab', tier: 4, name: 'Core Containment', cost: { money: 26000, gear: 70, part: 35 },
    req: ['unlock_abyss'], desc: 'Unlocks the Crystal Lab, which forges Volt Cores.' },
  { id: 'power3', tier: 4, name: 'Volt Surge III', cost: { money: 18000, gear: 50, part: 25, core: 1 }, req: ['power2'],
    desc: 'Generators produce another 60% power.', mod: { power: 0.6 } },
  { id: 'market3', tier: 4, name: 'Trade Charter III', cost: { money: 30000, gear: 60, part: 30, core: 2 }, req: ['market2'],
    desc: 'All goods sell for another 50%.', mod: { sell: 0.5 } },
  { id: 'vigor4', tier: 4, name: 'Eel Apotheosis', cost: { money: 45000, gear: 90, part: 45, core: 4 }, req: ['vigor3'],
    desc: 'Machines work another 60% faster.', mod: { speed: 0.6 } },
  { id: 'bay5', tier: 4, name: 'Bay V Lease', cost: { money: 22000, gear: 60, part: 30 }, req: ['bay4'],
    desc: 'The final expansion: 22 more tiles of floor.', bay: 1 },
];

export const TECH_BY_ID = Object.fromEntries(TECH.map((t) => [t.id, t]));
export const TIER_NAMES = { 1: 'Tidal Basics', 2: 'Industrial Reef', 3: 'Deep Works', 4: 'Abyssal Science' };

/** Fresh multiplier set with every owned tech folded in. */
export function computeMods(owned) {
  const mods = { belt: 1, speed: 1, power: 1, draw: 1, sell: 1, bays: 0 };
  for (const id of owned) {
    const t = TECH_BY_ID[id];
    if (!t) continue;
    if (t.mod) for (const [k, v] of Object.entries(t.mod)) mods[k] += v;
    if (t.bay) mods.bays += t.bay;
  }
  mods.draw = Math.max(0.2, mods.draw);
  return mods;
}

export function techAvailable(t, owned) {
  return !t.req || t.req.every((r) => owned.has(r));
}
