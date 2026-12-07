// How bricks are coloured on screen, all in real LEGO colours (src/palette.js).
//
// Modes: Multicolour (each part of a build in the LEGO colour it would
// usually be: tan walls, a red roof, clear windows...), White (shape only,
// for building in your own colours), One colour (any solid LEGO colour), and
// By brick size (one colour per brick size, to follow the layer plans).

import { COLOR_BY_ID, SOLID_COLORS, colorByHex } from './palette.js';
import { TYPE_COLORS } from './bricks.js';

const hexOf = (id) => {
  const c = COLOR_BY_ID[id];
  if (!c) throw new Error(`LEGO colour ${id} is not in the palette`);
  return c.hex;
};

export const WHITE = hexOf(1);
// Green baseplates are LEGO "Dark Green" (BrickLink "Green").
export const BASEPLATE_ID = 28;
export const BASEPLATE_COLOR = hexOf(BASEPLATE_ID);
export const DEFAULT_SOLID = hexOf(21); // Bright Red

export const COLOR_MODE_LABELS = Object.freeze({
  role: 'Multicolour',
  white: 'White',
  solid: 'One colour',
  type: 'By brick size',
});

/** One-colour choices: every solid colour in the current LEGO palette, as [hex, label]. */
export const SWATCHES = Object.freeze(SOLID_COLORS.map((c) => [c.hex, `${c.name} (${c.id})`]));

// The LEGO colour (by LEGO colour number) of each part of a build.
export const ROLE_LEGO = Object.freeze({
  // houses and buildings
  wall: 5, brick: 38, stone: 194, barn: 154, log: 192, log2: 308, timber: 308, trim: 1,
  roof: 21, chimney: 154, floor: 194, slab: 199, glass: 40,
  // castles
  tower: 199, crenel: 194,
  // vehicles
  chassis: 26, body: 21, body2: 23, body3: 24, body4: 28, boiler: 140, metal: 194, seat: 199,
  light: 44, stripe: 21, crate: 312, hull: 192, deck: 138, sail: 1,
  // nature
  trunk: 192, leaves: 37, path: 5, water: 42, flower: 221, flower2: 24,
  // fun
  sand: 5, snow: 1, hat: 26, carrot: 106, star: 24, letter: 26, sign: 24, clock: 1,
  'm-red': 21, 'm-orange': 106, 'm-yellow': 24, 'm-green': 37, 'm-blue': 23,
  'm-purple': 268, 'm-pink': 222, 'm-black': 26,
  // town, space and more
  iron: 199, glass2: 42, solar: 140, sub: 24, stem: 5, cap: 21, cactus: 141, pot: 38, rock: 308, lava: 106,
  plinth: 26, heart: 21, 'chess-w': 1, 'chess-b': 26, gold: 191, canvas: 28,
  // animals
  eye: 26, beak: 106, 'a-dog': 312, 'a-cat': 106, 'a-horse': 192, 'a-cow': 1, 'a-spot': 26, 'a-pig': 222,
  'a-snout': 221, 'a-sheep': 1, 'a-face': 26, 'a-elephant': 194, 'a-giraffe': 191, 'a-spot2': 192,
  'a-dino': 37, 'a-penguin': 26, 'a-duck': 24, 'a-owl': 192, 'a-owl2': 5, 'a-hen': 1,
});

export const ROLE_COLORS = Object.freeze(Object.fromEntries(Object.entries(ROLE_LEGO).map(([r, id]) => [r, hexOf(id)])));

/** What each part of a build is, for the legend. */
export const ROLE_LABELS = Object.freeze({
  wall: 'Walls', brick: 'Brick walls', stone: 'Stone', barn: 'Barn walls', log: 'Logs', log2: 'Dark logs',
  timber: 'Timber beams', trim: 'Trim, sills and lintels', roof: 'Roof', chimney: 'Chimney', floor: 'Floor', slab: 'Floor slabs',
  glass: 'Windows', tower: 'Towers', crenel: 'Battlements and railings',
  chassis: 'Chassis', body: 'Bodywork', body2: 'Blue bodywork', body3: 'Yellow bodywork', body4: 'Green bodywork',
  boiler: 'Boiler', metal: 'Metal parts', seat: 'Seats', light: 'Lights', stripe: 'Red stripes',
  crate: 'Crates', hull: 'Hull', deck: 'Deck', sail: 'Sail',
  trunk: 'Trunks', leaves: 'Leaves', path: 'Path', water: 'Water', flower: 'Pink flowers', flower2: 'Yellow flowers',
  sand: 'Sandstone', snow: 'Snow', hat: 'Hat, eyes and buttons', carrot: 'Carrot nose', star: 'Star', letter: 'Letters',
  sign: 'Sign board', clock: 'Clock faces',
  'm-red': 'Red', 'm-orange': 'Orange', 'm-yellow': 'Yellow', 'm-green': 'Green', 'm-blue': 'Blue',
  'm-purple': 'Purple', 'm-pink': 'Pink', 'm-black': 'Black',
  iron: 'Dark metal', glass2: 'See-through domes', solar: 'Solar panels', sub: 'Submarine hull', stem: 'Stem',
  cap: 'Cap', cactus: 'Cactus', pot: 'Pot', rock: 'Rock', lava: 'Lava', plinth: 'Plinth', heart: 'Heart',
  'chess-w': 'White piece', 'chess-b': 'Black piece', gold: 'Gold', canvas: 'Canvas',
  eye: 'Eyes', beak: 'Beaks and feet', 'a-dog': 'Dog', 'a-cat': 'Cat', 'a-horse': 'Horse', 'a-cow': 'Cow',
  'a-spot': 'Black patches', 'a-pig': 'Pig', 'a-snout': 'Snout', 'a-sheep': 'Wool', 'a-face': 'Face',
  'a-elephant': 'Elephant', 'a-giraffe': 'Giraffe', 'a-spot2': 'Brown patches', 'a-dino': 'Dinosaur',
  'a-penguin': 'Penguin', 'a-duck': 'Duck', 'a-owl': 'Owl', 'a-owl2': 'Owl chest', 'a-hen': 'Hen',
});

/**
 * The colour mode's hex for a brick. mode: 'role' | 'white' | 'solid' | 'type'.
 * Multicolour shows the colour the plan picked from your bricks (`brick.color`,
 * see stock.js), else the part's usual colour.
 */
export function colorFor(brick, mode, solid = DEFAULT_SOLID) {
  if (mode === 'role') return brick.color || ROLE_COLORS[brick.role] || WHITE;
  if (mode === 'type') return TYPE_COLORS[brick.type] || WHITE;
  if (mode === 'solid') return solid;
  return WHITE;
}

/** The LEGO palette entry for a shown colour, if it is one. */
export const legoColor = (hex) => colorByHex(hex);

/** True for transparent LEGO colours (drawn see-through). */
export const isTrans = (hex) => !!(colorByHex(hex) || {}).trans;

/** "Bright Red (21)", with the common name when it differs: "Brick Yellow (5) · Tan". */
export function colorLabel(hex) {
  const c = colorByHex(hex);
  if (!c) return hex;
  return c.common && c.common !== c.name ? `${c.name} (${c.id}) · ${c.common}` : `${c.name} (${c.id})`;
}

/** The closest solid palette colour to any hex: used to carry an old saved colour into the palette. */
export function nearestSolid(hex) {
  const rgb = (h) => { const n = parseInt(String(h).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return DEFAULT_SOLID;
  const [r, g, b] = rgb(hex);
  let best = SOLID_COLORS[0], bestD = Infinity;
  for (const c of SOLID_COLORS) {
    const [R, G, B] = rgb(c.hex);
    const d = (r - R) ** 2 + (g - G) ** 2 + (b - B) ** 2;
    if (d < bestD) { bestD = d; best = c; }
  }
  return best.hex;
}
