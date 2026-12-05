// How bricks are coloured on screen. The default is plain white, so the plan
// shows shape only and you pick your own colours. You can also preview the
// whole model in one colour, colour it by part of the build (walls, roof,
// leaves...), or by brick size, which helps when following a layer plan.

import { TYPE_COLORS } from './bricks.js';

export const WHITE = '#f2f3f4';
export const BASEPLATE_COLOR = '#3e8e41';

export const COLOR_MODE_LABELS = Object.freeze({
  white: 'White',
  solid: 'One colour',
  role: 'Multicolour',
  type: 'By brick size',
});

// Classic brick colours offered for the one-colour preview.
export const SWATCHES = Object.freeze([
  ['#f2f3f4', 'White'], ['#c91a09', 'Red'], ['#0055bf', 'Blue'], ['#f2cd37', 'Yellow'],
  ['#237841', 'Green'], ['#05131d', 'Black'], ['#a0a5a9', 'Light grey'], ['#6c6e68', 'Dark grey'],
  ['#e4cd9e', 'Tan'], ['#582a12', 'Brown'], ['#fe8a18', 'Orange'], ['#c870a0', 'Pink'],
]);

// Default colours for the multicolour view, close to real brick colours.
export const ROLE_COLORS = Object.freeze({
  // buildings
  wall: '#e8dfc8', brick: '#b4482f', stone: '#a7adb3', barn: '#a5251c', log: '#8a5a33', log2: '#6f4526',
  timber: '#4a3222', trim: '#f4f4f1', roof: '#a83d2b', chimney: '#7d3c2c', floor: '#6c7178', slab: '#5b6168',
  glass: '#9fd3ef',
  // castles
  tower: '#8d949b', crenel: '#6f767d',
  // vehicles
  chassis: '#3a3f45', body: '#d22b1f', body2: '#1f5fb4', body3: '#f2c21b', body4: '#2e8b3d',
  boiler: '#22303d', metal: '#a9b0b7', seat: '#2b2b2b', light: '#ffd84a', stripe: '#c91a09',
  crate: '#a8773f', hull: '#6b4226', deck: '#b98b56', sail: '#f7f5ee',
  // nature
  trunk: '#6b4423', leaves: '#2f8a3e', path: '#9b9a96', water: '#3c8dd6', flower: '#e8569a', flower2: '#f7c531',
  // fun
  sand: '#d9b86c', snow: '#fbfcfd', hat: '#1d1d1f', carrot: '#f07f1c', star: '#ffcf2e', letter: '#1b2a4a', sign: '#f2cd37', clock: '#f7f2df',
  'm-red': '#c91a09', 'm-orange': '#fe8a18', 'm-yellow': '#f5cd2f', 'm-green': '#4b9f4a', 'm-blue': '#1e5aa8',
  'm-purple': '#81007b', 'm-pink': '#e4879f', 'm-black': '#1b1b1b',
});

export const ROLE_LABELS = Object.freeze({
  wall: 'Walls', brick: 'Red-brick walls', stone: 'Stone', barn: 'Barn walls', log: 'Logs', log2: 'Logs (dark)',
  timber: 'Timber beams', trim: 'Trim', roof: 'Roof', chimney: 'Chimney', floor: 'Floor', slab: 'Floor slabs',
  glass: 'Clear bricks (windows)',
  tower: 'Towers', crenel: 'Battlements & railings',
  chassis: 'Chassis', body: 'Paint', body2: 'Second paint', body3: 'Yellow paint', body4: 'Green paint',
  boiler: 'Boiler', metal: 'Metal', seat: 'Seats', light: 'Lights', stripe: 'Red stripes & lights',
  crate: 'Crates', hull: 'Hull', deck: 'Deck', sail: 'Sail',
  trunk: 'Tree trunks', leaves: 'Leaves', path: 'Path', water: 'Water', flower: 'Pink flowers', flower2: 'Yellow flowers',
  sand: 'Sandstone', snow: 'Snow', hat: 'Black', carrot: 'Carrot', star: 'Star', letter: 'Letters', sign: 'Sign', clock: 'Clock face',
  'm-red': 'Red', 'm-orange': 'Orange', 'm-yellow': 'Yellow', 'm-green': 'Green', 'm-blue': 'Blue',
  'm-purple': 'Purple', 'm-pink': 'Pink', 'm-black': 'Black',
});

/** mode: 'white' | 'solid' | 'role' | 'type'; solid is the hex used in 'solid' mode. */
export function colorFor(brick, mode, solid = WHITE) {
  if (mode === 'role') return ROLE_COLORS[brick.role] || WHITE;
  if (mode === 'type') return TYPE_COLORS[brick.type] || WHITE;
  if (mode === 'solid') return solid;
  return WHITE;
}
