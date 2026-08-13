# Eel.co — Conveyor Factory Tycoon

A 2D pixel-art, side-scrolling factory tycoon set on the floor of an abyssal reef.

**Electric eels generate the power. Every other eel runs on it.**

Rig **Volt Tanks** to feed the grid, then wire that power into worker-eel habitats —
mining eels, pearl eels, kelp grazers, sand sifters — belt their output through
smelters, looms, kilns and assemblers, and ship the finished goods out through the
Shipping Dock. Bank gears and machine parts in the Vault, spend them on research,
and lease bay after bay of reef until the factory sprawls across the seabed.

![factory](docs/screenshot.png)

## Running it

No build step, no dependencies. It is plain ES modules, so it needs to be served
over HTTP (opening `index.html` off the filesystem will trip CORS):

```bash
python3 -m http.server 8080
# then open http://localhost:8080
```

Any static server works (`npx serve`, `npx http-server`, etc.).

## The loop

1. **Power.** A Volt Tank puts 22 EW on the grid. Every machine draws from it.
   If total draw exceeds capacity the whole factory *browns out* and slows down
   proportionally — the power bar in the HUD turns red and stalled machines flash
   a lightning badge.
2. **Extract.** Eel habitats need power and nothing else: Burrow Rig (nickel ore),
   Kelp Grove (kelp), Pearl Reef (pearls), Sand Sifter (silica), Abyss Bore (charged crystal).
3. **Move.** Conveyors carry one item at a time. A machine pushes finished goods
   onto any adjacent belt pointing *away* from it, and accepts from any belt
   pointing *into* it. Belts back up when the far end jams — a full belt means you
   need more capacity downstream, not more miners.
4. **Refine and assemble.**

   | Machine | Recipe |
   |---|---|
   | Smelter | 2 ore → 1 nickel ingot |
   | Kelp Loom | 2 kelp → 1 fiber |
   | Glass Kiln | 2 silica → 1 sea glass |
   | Wire Drawer | 1 ingot → 2 copper wire |
   | Machine Shop | 2 ingots → 1 gear |
   | Jeweler | 2 pearls + 1 fiber → 1 **Pearl Necklace** |
   | Assembler | 1 gear + 1 ingot → 1 **Machine Part** |
   | Circuit Bench | 1 glass + 2 wire → 1 circuit |
   | Drive Works | 1 circuit + 1 part → 1 **Eel Drive** |
   | Crystal Lab | 2 crystals + 1 circuit → 1 **Volt Core** |

5. **Sell or bank.** Belt anything into a **Shipping Dock** to convert it to money.
   Belt gears, parts and cores into a **Vault** instead and they become construction
   currency — everything expensive is priced in both.
6. **Grow.** Spend money, gears, parts and cores in **Research** on belt speed, eel
   vigor, generator output, power efficiency, market rates, new machines, and *Bay
   Leases* that extend the factory floor 22 tiles further east into wild reef.
   Individual machines upgrade to **Mk II / Mk III** for more speed in the same
   footprint, and once Overclock Rigging is researched any machine can trade double
   power draw for +65% output.

Seventeen **Directives** guide the progression from your first Volt Tank to your
first Volt Core, each paying out on completion.

## Controls

| | |
|---|---|
| `1`–`9` | pick a building · `Tab` cycles category |
| Click | place · **drag** to lay a whole belt run · `R` rotate |
| Right-click / `X` | demolish (50% refund) |
| Click a machine | inspect it · `U` upgrade · `O` overclock |
| `WASD` / arrows | pan · wheel zooms · `Space` pauses |
| `G` grid · `T` research · `V` stats · `M` sound · `Esc` cancel |

The game autosaves to `localStorage` every 15 seconds. *Help → Wipe Save* starts a
new shift.

## How it is built

Vanilla JavaScript, one `<canvas>`, zero dependencies and zero asset files.

* **Every pixel is procedural.** Machine chassis, belt tiles, item icons and UI icons
  are baked once into offscreen canvases (`src/sprites.js`); eels, flames, cogs,
  cranes, gauge needles and lightning are painted live on top each frame. In-world
  text uses a 5×7 bitmap font (`src/font.js`).
* **One house art style.** Every solid form carries a 1px black contour, bodies are
  shaded in four tiers (highlight / light / base / shadow), and eyes get a lavender
  glint over a navy pupil. Eels are built from a spine of columns — contour pass
  first, then shading, then outlined dorsal, anal, pectoral and fan-tail fins — so
  they wriggle without ever breaking silhouette.
* **Honest pixels.** The world renders into a low-resolution buffer at 1 world pixel
  = 1 buffer pixel, then blits to the visible canvas with nearest-neighbour scaling —
  so there are no half-pixel seams or smoothing at any zoom level.
* **Fixed timestep.** The simulation steps at 60 Hz with a catch-up cap, independent
  of render rate, so belts and machines behave identically at any frame rate.
* **Belt transport** models each item's position along its tile with a minimum
  spacing, so congestion, merges and back-pressure emerge rather than being faked.
* **Effects tied to state, not decoration.** Chimneys bubble only while a furnace is
  running, drills kick grit, overclocked machines crackle, coins arc out of the Dock
  on every sale, gauge needles track the work cycle, and the whole screen dims and
  strobes during a brownout.

### Source layout

| File | Role |
|---|---|
| `src/main.js` | bootstrap and frame loop |
| `src/game.js` | economy, research purchases, directives, effects, save format |
| `src/world.js` | tile grid, conveyor physics, machine processing, power grid |
| `src/render.js` | parallax reef, factory backdrop, machines, minimap |
| `src/sprites.js` | procedural pixel-art sprite baker |
| `src/buildings.js` | building catalogue and recipes |
| `src/items.js` | item catalogue and outlined 10×10 icons |
| `src/research.js` | tech tree and multiplier stacking |
| `src/ui.js` | HUD, hotbar, inspector, modals |
| `src/input.js` | camera, placement, belt dragging |
| `src/audio.js` | WebAudio blip synth |
| `src/font.js` | 5×7 bitmap font |
