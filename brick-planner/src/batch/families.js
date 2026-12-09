// Colour families of the Brick Vault inventory file ("brick-vault-inventory-v1"):
// the file counts bricks by size and by colour family ("Grey", "Red", ...),
// not by exact LEGO colour number, so batch designs ask for families. Each
// family is drawn in one representative LEGO colour.
//
// The last nine families are exact LEGO colours that came with the two gift
// boxes (sets 11044 and 11045, catalogued part by part). They are kept as
// families of their own rather than folded into Green, Pink and so on, so a
// design asking for Green never comes out partly lime.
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
  Lime: { file: 'Lime', lego: 119 },
  DarkPink: { file: 'Dark Pink', lego: 221 },
  DarkAzure: { file: 'Dark Azure', lego: 321 },
  MediumAzure: { file: 'Medium Azure', lego: 322 },
  Nougat: { file: 'Medium Nougat', lego: 312 },
  LightOrange: { file: 'Bright Light Orange', lego: 191 },
  Lavender: { file: 'Medium Lavender', lego: 324 },
  TLightBlue: { file: 'Translucent light blue', lego: 42 },
  TDarkPink: { file: 'Translucent dark pink', lego: 113 },
});

/** Families whose bricks are one exact LEGO colour: LEGO colour number → family. */
export const EXACT_FAMILIES = Object.freeze(new Map([
  [1, 'White'], [26, 'Black'], [40, 'Clear'], [44, 'TYellow'],
  [119, 'Lime'], [221, 'DarkPink'], [321, 'DarkAzure'], [322, 'MediumAzure'], [312, 'Nougat'],
  [191, 'LightOrange'], [324, 'Lavender'], [42, 'TLightBlue'], [113, 'TDarkPink'],
]));

export const FAMILY_KEYS = Object.freeze(Object.keys(FAMILIES));
const BY_FILE = new Map(FAMILY_KEYS.map((k) => [FAMILIES[k].file.toLowerCase(), k]));

export const familyHex = (k) => COLOR_BY_ID[FAMILIES[k].lego].hex;
export const familyLabel = (k) => FAMILIES[k].file;

/**
 * The pile from an inventory file: { "Red|2x4": 40, ... }, plus anything the
 * file holds that the batch cannot use (unknown sizes or colour names), so a
 * caller can report it rather than drop it silently.
 *
 * `owned: true` counts everything the file lists as owned, sealed gift boxes
 * included (its `ownedCatalogued.bricks`); otherwise only the top-level
 * bricks the file says are available now. A file with no gift boxes is the
 * same either way. An ownership file ("brick-vault-owned-inventory-v1")
 * lists everything owned at the top level.
 */
export function poolsFromFile(file, { owned = false } = {}) {
  const formats = ['brick-vault-inventory-v1', 'brick-vault-owned-inventory-v1'];
  if (!file || !formats.includes(file.format) || typeof file.bricks !== 'object') {
    throw new Error('Not a brick-vault-inventory-v1 or brick-vault-owned-inventory-v1 file');
  }
  const bricks = owned && file.ownedCatalogued && typeof file.ownedCatalogued.bricks === 'object' ? file.ownedCatalogued.bricks : file.bricks;
  const pools = {};
  const ignored = [];
  for (const [size, row] of Object.entries(bricks)) {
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
