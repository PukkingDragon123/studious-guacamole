// localStorage persistence.

import { Game, SAVE_KEY } from './game.js';

export function saveGame(game) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(game.toJSON()));
    return true;
  } catch (err) {
    console.warn('Eel.co: save failed', err);
    return false;
  }
}

export function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || data.v !== 2) return null;
    return Game.fromJSON(data);
  } catch (err) {
    console.warn('Eel.co: save corrupt, starting fresh', err);
    return null;
  }
}

export function hasSave() {
  try { return !!localStorage.getItem(SAVE_KEY); } catch { return false; }
}

export function wipeSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
}
