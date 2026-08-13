// Bootstrap: wire game + renderer + UI + input together and run the frame loop.

import { Game } from './game.js';
import { Renderer } from './render.js';
import { UI } from './ui.js';
import { Input } from './input.js';
import { saveGame, loadGame, hasSave, wipeSave } from './save.js';
import { TILE } from './sprites.js';

const canvas = document.getElementById('screen');

function start(game, fresh) {
  const renderer = new Renderer(canvas, game);
  const ui = new UI(game);
  const input = new Input(canvas, game, renderer, ui);
  ui.input = input;
  ui.onReset = () => {
    if (!confirm('Wipe the factory and start a new shift?')) return;
    wipeSave();
    location.reload();
  };
  ui.refreshHotbar();

  // open on the west end of the floor, foundation in view
  renderer.cam.x = -20;
  renderer.focusFloor();

  window.addEventListener('resize', () => renderer.resize());

  if (fresh) {
    ui.openModal('help');
    ui.toast('WELCOME TO EEL.CO — POWER UP AND START SHIPPING', 'good');
  } else {
    ui.toast('SHIFT RESUMED', 'good');
  }

  let last = performance.now();
  let saveTimer = 0;
  let hudTimer = 0;

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.25);
    last = now;

    input.updateCamera(dt);
    game.update(dt);

    const view = input.viewState();
    renderer.render(game.time, view);

    hudTimer += dt;
    if (hudTimer > 0.1) {
      hudTimer = 0;
      ui.refreshHUD();
      ui.tickInspector(input.selected);
    }

    saveTimer += dt;
    if (saveTimer > 15) { saveTimer = 0; saveGame(game); }

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.addEventListener('beforeunload', () => saveGame(game));
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(game); });

  // Handy for debugging and for the automated smoke test.
  window.EEL = { game, renderer, ui, input, saveGame, wipeSave, TILE };
}

const loaded = hasSave() ? loadGame() : null;
start(loaded || new Game(), !loaded);
