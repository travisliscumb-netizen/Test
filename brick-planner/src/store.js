// Local persistence. Everything lives in this browser's localStorage under one
// versioned key; a corrupt or foreign value is ignored rather than trusted.

import { PART_IDS } from './bricks.js';

const KEY_NAME = 'brick-planner:v1';
export const COLOR_MODES = ['white', 'solid', 'role', 'type'];

export function emptyInventory() {
  return Object.fromEntries(PART_IDS.map((id) => [id, 0]));
}

export function cleanInventory(raw) {
  const inv = emptyInventory();
  if (raw && typeof raw === 'object') {
    for (const id of PART_IDS) {
      const n = Math.floor(Number(raw[id]));
      inv[id] = Number.isFinite(n) && n > 0 ? Math.min(n, 99999) : 0;
    }
  }
  return inv;
}

export function load(storage = globalThis.localStorage) {
  const fallback = { inventory: emptyInventory(), params: {}, colorMode: 'white', solidColor: '#c91a09', lastBuild: 'house' };
  try {
    const data = JSON.parse(storage.getItem(KEY_NAME) || 'null');
    if (!data || typeof data !== 'object') return fallback;
    return {
      inventory: cleanInventory(data.inventory),
      params: data.params && typeof data.params === 'object' ? data.params : {},
      colorMode: COLOR_MODES.includes(data.colorMode) ? data.colorMode : 'white',
      solidColor: /^#[0-9a-f]{6}$/i.test(data.solidColor) ? data.solidColor : '#c91a09',
      lastBuild: typeof data.lastBuild === 'string' ? data.lastBuild : 'house',
    };
  } catch {
    return fallback;
  }
}

export function save(state, storage = globalThis.localStorage) {
  try {
    storage.setItem(KEY_NAME, JSON.stringify({
      inventory: state.inventory, params: state.params, colorMode: state.colorMode, solidColor: state.solidColor, lastBuild: state.lastBuild,
    }));
    return true;
  } catch {
    return false; // private mode or quota: the app keeps working, just unsaved
  }
}
