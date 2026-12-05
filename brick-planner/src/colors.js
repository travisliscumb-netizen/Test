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

export const ROLE_COLORS = Object.freeze({
  wall: '#e6dcc6',
  roof: '#a83d2b',
  floor: '#6c7178',
  stone: '#a7adb3',
  tower: '#8d949b',
  crenel: '#6f767d',
  sand: '#d9b86c',
  deck: '#8d5a32',
  trunk: '#6b4423',
  leaves: '#2f8a3e',
  path: '#9b9a96',
});

export const ROLE_LABELS = Object.freeze({
  wall: 'Walls', roof: 'Roof', floor: 'Floor', stone: 'Stone', tower: 'Towers',
  crenel: 'Battlements & railings', sand: 'Sandstone', deck: 'Deck',
  trunk: 'Tree trunks', leaves: 'Leaves', path: 'Path',
});

/** mode: 'white' | 'solid' | 'role' | 'type'; solid is the hex used in 'solid' mode. */
export function colorFor(brick, mode, solid = WHITE) {
  if (mode === 'role') return ROLE_COLORS[brick.role] || WHITE;
  if (mode === 'type') return TYPE_COLORS[brick.type] || WHITE;
  if (mode === 'solid') return solid;
  return WHITE;
}
