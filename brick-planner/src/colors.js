// Colour schemes for bricks: by brick type (best for instructions: "the
// orange ones are 2 × 4") or by part of the build (best for a finished look).

import { TYPE_COLORS } from './bricks.js';

export const ROLE_COLORS = Object.freeze({
  wall: '#e6dcc6',
  roof: '#a83d2b',
  floor: '#6c7178',
  stone: '#a7adb3',
  tower: '#8d949b',
  crenel: '#6f767d',
  sand: '#d9b86c',
  deck: '#8d5a32',
});

export const ROLE_LABELS = Object.freeze({
  wall: 'Walls', roof: 'Roof', floor: 'Floor', stone: 'Stone', tower: 'Towers',
  crenel: 'Battlements & railings', sand: 'Sandstone', deck: 'Deck',
});

export function colorFor(brick, mode) {
  return mode === 'role' ? (ROLE_COLORS[brick.role] || '#cccccc') : (TYPE_COLORS[brick.type] || '#cccccc');
}
