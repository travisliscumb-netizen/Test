// Furniture, built big: each piece is a model on its own, at the scale of
// the bricks rather than of a minifigure.

import { model } from '../kit.js';

export const FURNITURE = [
  model({
    id: 'b100-armchair', name: 'Armchair', category: 'furniture', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A comfy red armchair on four black feet, with wide arms, a tall back and a white cushion.',
    play: ['A throne for teddy'], fixed: [],
  }, (c) => {
    const m = c.module('chair', 'Armchair', 'main');
    for (const [x, y] of [[0, 0], [6, 0], [0, 4], [6, 4]]) m.box(x, y, 0, 2, 2, 1, 'Black');
    m.box(0, 0, 1, 8, 6, 1, 'Red');
    m.box(2, 0, 2, 4, 4, 1, 'White');
    m.box(0, 0, 2, 2, 6, 2, 'Red').box(6, 0, 2, 2, 6, 2, 'Red');
    m.box(2, 4, 2, 4, 2, 4, 'Red');
    m.box(0, 4, 4, 8, 2, 2, 'Red');
  }),

  model({
    id: 'b100-bunk-bed', name: 'Bunk bed', category: 'furniture', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A white bunk bed with a brown base, blue mattresses and white pillows. The red top bunk lifts off the corner posts.',
    play: ['Lift off the top bunk to make the beds'], fixed: ['There is no ladder.'],
  }, (c) => {
    const m = c.module('lower', 'Bottom bunk and posts', 'main');
    for (const x of [0, 5, 10]) for (const y of [0, 4]) m.box(x, y, 0, 2, 2, 1, 'White');
    m.box(0, 0, 1, 12, 6, 1, 'Brown');
    m.box(2, 0, 2, 8, 6, 1, 'Blue');
    m.box(0, 0, 2, 2, 6, 2, 'White').box(10, 0, 2, 2, 6, 2, 'White');
    m.box(2, 1, 3, 2, 4, 1, 'White');
    for (const [x, y] of [[0, 0], [10, 0], [0, 4], [10, 4]]) m.box(x, y, 4, 2, 2, 3, 'White');
    const up = c.module('upper', 'Top bunk', 'liftoff', [0, 0, 7]);
    up.box(0, 0, 0, 12, 6, 1, 'Red');
    up.box(2, 0, 1, 8, 6, 1, 'Blue');
    up.box(0, 0, 1, 2, 6, 2, 'Red').box(10, 0, 1, 2, 6, 2, 'Red');
    up.box(2, 1, 2, 2, 4, 1, 'White');
  }),

  model({
    id: 'b100-piano', name: 'Upright piano and stool', category: 'furniture', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A tall black piano with a white keyboard and black keys, and a black-and-red stool to sit on.',
    play: ['Give a concert'], fixed: ['The keys do not press down.'],
  }, (c) => {
    const m = c.module('piano', 'Piano', 'main');
    m.box(0, 0, 0, 2, 4, 3, 'Black').box(8, 0, 0, 2, 4, 3, 'Black').box(2, 2, 0, 6, 2, 3, 'Black');
    m.box(0, -2, 3, 10, 6, 1, 'Black');
    m.box(0, -2, 4, 10, 2, 1, 'White');
    for (const x of [1, 2, 4, 5, 6, 8]) m.cell(x, -1, 5, 'Black');
    m.box(0, 0, 4, 10, 4, 6, 'Black');
    m.box(0, 0, 10, 10, 4, 1, 'Black');
    const stool = c.module('stool', 'Stool', 'separate', [3, -6, 0]);
    stool.box(1, 0, 0, 2, 2, 2, 'Black').box(0, 0, 2, 4, 2, 1, 'Red');
  }),

  model({
    id: 'b100-kitchen', name: 'Kitchen with fridge', category: 'furniture', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A run of white kitchen cupboards with a grey worktop, a sink with a tap, a black hob, an oven door, a tall white fridge with a handle, and a high shelf cupboard on two white supports.',
    play: ['Cook dinner for the family'], fixed: ['The doors are printed on in colour: they do not open.'],
  }, (c) => {
    const m = c.module('kitchen', 'Kitchen', 'main');
    m.box(0, 0, 0, 12, 4, 4, 'White');
    m.paint(8, 0, 1, 2, 1, 2, 'Black');
    m.box(0, 0, 4, 12, 4, 1, 'Grey');
    m.clear(2, 1, 4, 2, 2, 1);
    m.cell(2, 3, 5, 'Grey').cell(3, 3, 5, 'Grey');
    m.box(8, 1, 5, 2, 2, 1, 'Black');
    m.box(12, 0, 0, 4, 4, 12, 'White');
    m.paint(15, 0, 5, 1, 1, 3, 'Grey');
    m.box(0, 2, 5, 2, 2, 4, 'White').box(6, 2, 5, 2, 2, 4, 'White').box(0, 2, 9, 12, 2, 3, 'White');
  }),

  model({
    id: 'b100-fireplace', name: 'Stone fireplace', category: 'furniture', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A grey stone fireplace with a crackling orange-and-red fire in the hearth, a black hearth stone, a brown mantelpiece with a clock and a candle, and a chimney breast going up.',
    play: ['Hang the stockings'], fixed: ['The fire is built from coloured bricks.'],
  }, (c) => {
    const m = c.module('fireplace', 'Fireplace', 'main');
    m.box(2, -2, 0, 8, 2, 1, 'Black');
    m.box(0, 0, 0, 12, 4, 10, 'Grey');
    m.clear(4, 0, 1, 4, 1, 3);
    m.paint(4, 1, 1, 4, 1, 1, 'Orange').paint(5, 1, 2, 2, 1, 1, 'Red').paint(5, 1, 3, 2, 1, 1, 'Orange');
    m.box(0, -1, 10, 12, 5, 1, 'Brown');
    m.box(2, 0, 11, 8, 4, 6, 'Grey');
    m.box(0, -1, 11, 2, 2, 2, 'White');
    m.cell(10, -1, 11, 'Red').cell(10, -1, 12, 'Yellow');
  }),

  model({
    id: 'b100-bookcase', name: 'Tall bookcase', category: 'furniture', size: 'medium', difficulty: 'easy', who: 'solo',
    blurb: 'A tall white bookcase with four shelves full of books in every colour.',
    play: ['Hide a secret note behind the books'], fixed: [],
  }, (c) => {
    const m = c.module('bookcase', 'Bookcase', 'main');
    const books = [['Red', 'Blue', 'Yellow', 'Green'], ['Orange', 'Purple', 'Red', 'Blue'], ['Green', 'Yellow', 'Pink', 'Black'], ['Blue', 'Red', 'Brown', 'Yellow']];
    m.box(0, 0, 0, 12, 4, 1, 'White');
    for (let s = 0; s < 4; s++) {
      const z = 1 + s * 3;
      m.box(0, 0, z, 2, 4, 2, 'White').box(10, 0, z, 2, 4, 2, 'White');
      books[s].forEach((f, i) => m.box(2 + 2 * i, 0, z, 2, 4, 1, f).box(2 + 2 * i, 1, z + 1, 2, 3, 1, f));
      m.box(0, 0, z + 2, 12, 4, 1, 'White');
    }
  }),
];
