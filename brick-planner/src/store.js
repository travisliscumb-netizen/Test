// Local persistence. Everything lives in this browser's localStorage under one
// versioned key; a corrupt or foreign value is ignored rather than trusted.

import { PART_IDS } from './bricks.js';
import { DEFAULT_SOLID, nearestSolid } from './colors.js';
import { cleanStock, stockFromSizes, stockTotals } from './stock.js';

const KEY_NAME = 'brick-planner:v1';
export const COLOR_MODES = ['role', 'white', 'solid', 'type'];
// Multicolour (real LEGO colours) is the default. Saves from before the
// default changed carry no colorChosen flag, so they move to it too; once you
// pick a mode yourself, it is remembered.
const DEFAULT_MODE = 'role';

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

/**
 * Brick counts by size, taken from the colour stock so the two always agree;
 * baseplates and wheel sets stay as they are.
 */
export function withTotals(inventory, stock) {
  return { ...inventory, ...stockTotals(stock) };
}

export function load(storage = globalThis.localStorage) {
  const fallback = { inventory: emptyInventory(), stock: stockFromSizes({}), params: {}, colorMode: DEFAULT_MODE, colorChosen: false, solidColor: DEFAULT_SOLID, lastBuild: 'house', debug: false };
  try {
    const data = JSON.parse(storage.getItem(KEY_NAME) || 'null');
    if (!data || typeof data !== 'object') return fallback;
    // Saves from before colours were counted hold sizes only: those bricks
    // keep their counts with the colour not set.
    const inventory = cleanInventory(data.inventory);
    const stock = data.stock && typeof data.stock === 'object' ? cleanStock(data.stock) : stockFromSizes(inventory);
    return {
      inventory: withTotals(inventory, stock),
      stock,
      params: data.params && typeof data.params === 'object' ? data.params : {},
      colorMode: data.colorChosen === true && COLOR_MODES.includes(data.colorMode) ? data.colorMode : DEFAULT_MODE,
      colorChosen: data.colorChosen === true,
      // Any saved colour is snapped to the nearest LEGO palette colour.
      solidColor: nearestSolid(data.solidColor),
      lastBuild: typeof data.lastBuild === 'string' ? data.lastBuild : 'house',
      debug: data.debug === true,
    };
  } catch {
    return fallback;
  }
}

export function save(state, storage = globalThis.localStorage) {
  try {
    storage.setItem(KEY_NAME, JSON.stringify({
      inventory: state.inventory, stock: state.stock, params: state.params, colorMode: state.colorMode, colorChosen: !!state.colorChosen,
      solidColor: state.solidColor, lastBuild: state.lastBuild, debug: !!state.debug,
    }));
    return true;
  } catch {
    return false; // private mode or quota: the app keeps working, just unsaved
  }
}
