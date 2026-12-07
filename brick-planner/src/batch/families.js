// Colour families of the Brick Vault inventory file ("brick-vault-inventory-v1"):
// the file counts bricks by size and by colour family ("Grey", "Red", ...),
// not by exact LEGO colour number, so batch designs ask for families. Each
// family is drawn in one representative LEGO colour.
//
// A batch design's roles ARE these family keys, so the tiler (byColor mode)
// takes every brick from the pile of its own size and family: a plan can
// never use a brick the file doesn't list.

import { COLOR_BY_ID } from '../palette.js';
import { BRICK_BY_ID } from '../bricks.js';

/** key → the name used in the file, and the LEGO colour it is drawn in. */
export const FAMILIES = Object.freeze({
  Grey: { file: 'Grey', lego: 194 },
  White: { file: 'White', lego: 1 },
  Black: { file: 'Black', lego: 26 },
  Red: { file: 'Red', lego: 21 },
  Blue: { file: 'Blue', lego: 23 },
  Green: { file: 'Green', lego: 28 },
  Yellow: { file: 'Yellow', lego: 24 },
  Orange: { file: 'Orange', lego: 106 },
  Brown: { file: 'Brown', lego: 192 },
  Tan: { file: 'Tan', lego: 5 },
  Pink: { file: 'Pink', lego: 222 },
  Purple: { file: 'Purple', lego: 324 },
  Clear: { file: 'Clear', lego: 40 },
  TYellow: { file: 'Translucent yellow', lego: 44 },
});

export const FAMILY_KEYS = Object.freeze(Object.keys(FAMILIES));
const BY_FILE = new Map(FAMILY_KEYS.map((k) => [FAMILIES[k].file.toLowerCase(), k]));

export const familyHex = (k) => COLOR_BY_ID[FAMILIES[k].lego].hex;
export const familyLabel = (k) => FAMILIES[k].file;

/**
 * The pile from an inventory file: { "Red|2x4": 40, ... }, plus anything the
 * file holds that the batch cannot use (unknown sizes or colour names), so a
 * caller can report it rather than drop it silently.
 */
export function poolsFromFile(file) {
  if (!file || file.format !== 'brick-vault-inventory-v1' || typeof file.bricks !== 'object') {
    throw new Error('Not a brick-vault-inventory-v1 file');
  }
  const pools = {};
  const ignored = [];
  for (const [size, row] of Object.entries(file.bricks)) {
    const [a, b] = size.split('x').map(Number).sort((p, q) => p - q);
    const id = `${a}x${b}`;
    for (const [name, n] of Object.entries(row || {})) {
      const fam = BY_FILE.get(String(name).toLowerCase());
      const count = Math.floor(Number(n));
      if (!BRICK_BY_ID[id] || !fam || !(count > 0)) { ignored.push({ size, name, n }); continue; }
      pools[`${fam}|${id}`] = (pools[`${fam}|${id}`] || 0) + count;
    }
  }
  return { pools, ignored };
}

export const poolTotal = (pools) => Object.values(pools).reduce((a, n) => a + n, 0);
