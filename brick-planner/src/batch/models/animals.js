// Animals not already in the catalogue (it has dog, cat, horse, cow, pig,
// sheep, elephant, giraffe, penguin, duck, owl, chicken).

import { model, beast } from '../kit.js';

export const ANIMALS = [
  model({
    id: 'b100-turtle', name: 'Turtle', category: 'animals', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A green-shelled turtle on four stubby yellow legs, with its head poking out at the front.',
    play: ['Race it against the snail'], fixed: [],
  }, (c) => {
    const m = c.module('turtle', 'Turtle', 'main');
    beast(m, { x: 0, len: 8, wid: 6, legXs: [1, 5], legH: 1, f: 'Green', legF: 'Yellow', belly: 'Yellow', bodyH: 0 });
    m.box(0, 0, 2, 8, 6, 1, 'Green').box(8, 2, 2, 2, 2, 1, 'Green');
    m.box(1, 1, 3, 6, 4, 1, 'Green').box(2, 2, 4, 4, 2, 1, 'Green');
    m.box(8, 2, 0, 2, 2, 2, 'Yellow');
    m.box(9, 2, 3, 1, 2, 1, 'Black');
  }),

  model({
    id: 'b100-frog', name: 'Frog', category: 'animals', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A crouching green frog with big white eyes on top of its head and a red smile.',
    play: ['Make it hop across the table'], fixed: [],
  }, (c) => {
    const m = c.module('frog', 'Frog', 'main');
    m.box(0, 0, 0, 6, 6, 1, 'Green');
    m.box(0, 0, 1, 6, 6, 1, 'Green');
    m.box(1, 0, 2, 4, 6, 1, 'Green');
    m.paint(2, 0, 2, 2, 1, 1, 'Red');
    m.box(1, 1, 3, 4, 4, 1, 'Green');
    m.box(0, 0, 3, 2, 2, 1, 'White').box(4, 0, 3, 2, 2, 1, 'White');
    m.cell(1, 0, 4, 'Black').cell(4, 0, 4, 'Black');
  }),

  model({
    id: 'b100-snail', name: 'Snail', category: 'animals', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A yellow snail sliding along with a tall orange shell with a brown swirl, and two black eye stalks.',
    play: ['Very, very slow races'], fixed: [],
  }, (c) => {
    const m = c.module('snail', 'Snail', 'main');
    m.box(0, 1, 0, 10, 2, 1, 'Yellow');
    m.box(8, 1, 1, 2, 2, 2, 'Yellow');
    m.cell(9, 1, 3, 'Black').cell(9, 2, 3, 'Black');
    m.box(2, 0, 1, 4, 4, 1, 'Orange');
    m.box(1, 0, 2, 6, 4, 3, 'Orange');
    m.box(2, 0, 5, 4, 4, 1, 'Orange');
    m.paint(2, 0, 4, 4, 1, 1, 'Brown').paint(2, 0, 3, 1, 1, 1, 'Brown').paint(4, 0, 3, 1, 1, 1, 'Brown');
  }),

  model({
    id: 'b100-rabbit', name: 'Rabbit', category: 'animals', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A white rabbit sitting up, with tall ears, a pink nose and a little white tail.',
    play: ['Hide it in the garden'], fixed: [],
  }, (c) => {
    const m = c.module('rabbit', 'Rabbit', 'main');
    m.box(0, 0, 0, 6, 4, 1, 'White');
    m.box(0, 0, 1, 5, 4, 2, 'White');
    m.box(1, 0, 3, 5, 4, 2, 'White');
    m.paint(5, 1, 4, 1, 2, 1, 'Pink');
    m.cell(5, 0, 4, 'Black').cell(5, 3, 4, 'Black');
    m.box(2, 0, 5, 2, 1, 3, 'White').box(2, 3, 5, 2, 1, 3, 'White');
  }),

  model({
    id: 'b100-goldfish', name: 'Goldfish on a wave', category: 'animals', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'An orange goldfish with a forked yellow tail, leaping up from a blue wave.',
    play: ['A fish that never needs feeding'], fixed: [],
  }, (c) => {
    const m = c.module('fish', 'Goldfish', 'main');
    m.box(2, 0, 0, 6, 4, 1, 'Blue').box(3, 1, 1, 4, 2, 1, 'Blue');
    m.box(3, 1, 2, 4, 2, 1, 'Orange');
    m.box(2, 1, 3, 6, 2, 1, 'Orange');
    m.box(1, 1, 4, 7, 2, 1, 'Orange');
    m.box(0, 1, 5, 2, 2, 1, 'Orange').box(3, 1, 5, 4, 2, 1, 'Orange');
    m.box(4, 1, 6, 2, 2, 1, 'Yellow');
    m.paint(6, 1, 4, 1, 1, 1, 'Black');
  }),

  model({
    id: 'b100-crocodile', name: 'Crocodile', category: 'animals', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A long, low green crocodile lying flat, with a bumpy back, splayed legs, yellow eyes and a long snout.',
    play: ['Snap at the boats'], fixed: [],
  }, (c) => {
    const m = c.module('croc', 'Crocodile', 'main');
    m.box(0, 2, 0, 6, 2, 1, 'Green');
    m.box(6, 1, 0, 12, 4, 1, 'Green');
    m.box(18, 2, 0, 6, 2, 1, 'Green');
    for (const x of [7, 14]) { m.box(x, 0, 0, 2, 1, 1, 'Green'); m.box(x, 5, 0, 2, 1, 1, 'Green'); }
    m.box(4, 2, 1, 16, 2, 1, 'Green').box(6, 1, 1, 12, 4, 1, 'Green');
    m.box(18, 2, 1, 4, 2, 1, 'Green');
    m.cell(17, 1, 2, 'Yellow').cell(17, 4, 2, 'Yellow');
    for (const x of [8, 11, 14]) m.box(x, 2, 2, 2, 2, 1, 'Green');
  }),

  model({
    id: 'b100-lion', name: 'Lion', category: 'animals', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A yellow lion with a big orange mane, ears, a black nose and a tail with a tuft on the end.',
    play: ['King of the toy box'], fixed: [],
  }, (c) => {
    const m = c.module('lion', 'Lion', 'main');
    const top = beast(m, { x: 2, len: 14, wid: 6, legXs: [4, 8, 12], legH: 3, f: 'Yellow', bodyH: 2 });
    m.box(0, 2, 5, 4, 2, 1, 'Yellow').box(0, 2, 6, 2, 2, 1, 'Orange');
    m.box(11, -1, top, 2, 8, 4, 'Orange');
    m.box(11, 0, top + 4, 2, 2, 1, 'Orange').box(11, 4, top + 4, 2, 2, 1, 'Orange');
    m.box(13, 1, top, 3, 4, 3, 'Yellow');
    m.paint(15, 2, top, 1, 2, 1, 'Black');
    m.paint(15, 1, top + 2, 1, 1, 1, 'Black').paint(15, 4, top + 2, 1, 1, 1, 'Black');
  }),

  model({
    id: 'b100-panda', name: 'Giant panda', category: 'animals', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A black-and-white panda on four black legs, with black ears, eye patches and nose.',
    play: ['Give it some green bamboo bricks'], fixed: [],
  }, (c) => {
    const m = c.module('panda', 'Panda', 'main');
    const top = beast(m, { x: 0, len: 10, wid: 6, legXs: [1, 7], legH: 3, f: 'White', legF: 'Black', belly: 'Black', bodyH: 2 });
    m.box(8, 0, top, 4, 6, 3, 'White');
    m.paint(11, 2, top + 1, 1, 2, 1, 'Black');
    m.paint(11, 1, top + 2, 1, 1, 1, 'Black').paint(11, 4, top + 2, 1, 1, 1, 'Black');
    m.box(8, 0, top + 3, 2, 1, 1, 'Black').box(8, 5, top + 3, 2, 1, 1, 'Black');
  }),

  model({
    id: 'b100-whale', name: 'Blue whale', category: 'animals', size: 'medium', difficulty: 'medium', who: 'together',
    blurb: 'A huge blue whale with a white belly, a tail fluke raised at the back and a clear water spout on top.',
    play: ['Spray water from the spout'], fixed: [],
  }, (c) => {
    const m = c.module('whale', 'Whale', 'main');
    const X = 6;
    m.box(X + 2, 1, 0, 16, 4, 1, 'White');
    m.box(X, 0, 1, 20, 6, 1, 'White');
    m.walls(X - 1, 0, 2, 22, 6, 3, 2, 'Blue');
    m.box(X, 0, 5, 20, 6, 1, 'Blue');
    m.box(X + 2, 1, 6, 15, 4, 1, 'Blue');
    m.paint(X + 18, 0, 3, 1, 1, 1, 'Black').paint(X + 18, 5, 3, 1, 1, 1, 'Black');
    m.box(X - 3, 2, 4, 2, 2, 1, 'Blue').box(X - 5, 2, 5, 4, 2, 1, 'Blue');
    m.box(X - 5, 1, 6, 4, 4, 1, 'Blue').box(X - 6, 0, 7, 4, 6, 1, 'Blue');
    m.box(X + 13, 2, 7, 2, 2, 2, 'Clear');
  }),

  model({
    id: 'b100-octopus', name: 'Octopus', category: 'animals', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A big red octopus with a round head and eight curling arms spread out on the sea floor, and a little brown treasure chest with a gold lid to hide under them.',
    play: ['Hide treasure under its arms'], fixed: [],
  }, (c) => {
    const m = c.module('octo', 'Octopus', 'main');
    m.box(3, 3, 0, 6, 6, 1, 'Red');
    for (const [x, y, w, d] of [[0, 4, 3, 2], [9, 6, 3, 2], [6, 0, 2, 3], [4, 9, 2, 3], [1, 1, 2, 2], [9, 1, 2, 2], [1, 9, 2, 2], [9, 9, 2, 2]]) m.box(x, y, 0, w, d, 1, 'Red');
    m.box(1, 2, 0, 2, 2, 1, 'Red').box(2, 2, 0, 1, 1, 1, 'Red');
    m.box(2, 2, 1, 8, 8, 1, 'Red');
    m.box(2, 2, 2, 8, 8, 2, 'Red');
    m.box(3, 3, 4, 6, 6, 1, 'Red').box(4, 4, 5, 4, 4, 1, 'Red');
    m.paint(4, 2, 3, 1, 1, 1, 'White').paint(7, 2, 3, 1, 1, 1, 'White');
    m.paint(4, 2, 2, 1, 1, 1, 'Black').paint(7, 2, 2, 1, 1, 1, 'Black');
    const chest = c.module('chest', 'Treasure chest', 'separate', [13, 5, 0]);
    chest.box(0, 0, 0, 4, 2, 2, 'Brown').paint(1, 0, 1, 2, 1, 1, 'Yellow').box(0, 0, 2, 4, 2, 1, 'Yellow');
  }),
  model({
    id: 'b100-zoo', name: 'Little zoo', category: 'animals', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A zoo with grey paths and three grassy pens behind white fences: a giraffe, an elephant and a penguin pool with two penguins, plus a red ticket booth, a green-and-yellow entrance arch and a water trough for the elephant.',
    play: ['Feed the animals', 'Sell tickets at the booth'], fixed: [],
  }, (c) => {
    const m = c.module('zoo', 'Paths, pens and booth', 'main');
    m.box(0, 0, 0, 24, 16, 1, 'Grey');
    m.box(0, 0, 1, 24, 16, 1, 'Grey');
    const pens = [[1, 8, 10, 7], [13, 8, 10, 7], [13, 1, 10, 5]];
    for (const [x, y, w, d] of pens) {
      m.paint(x, y, 1, w, d, 1, 'Green');
      m.walls(x, y, 2, w, d, 1, 1, 'White');
      m.clear(x + 4, y, 2, 2, 1, 1);
    }
    m.box(17, 2, 2, 4, 3, 1, 'Blue');
    m.walls(2, 1, 2, 6, 4, 4, 1, 'Red');
    m.clear(4, 1, 2, 2, 1, 1);
    m.box(2, 1, 6, 6, 4, 1, 'Yellow');
    m.box(8, 0, 2, 2, 2, 5, 'Grey').box(12, 0, 2, 2, 2, 5, 'Grey').box(8, 0, 7, 6, 2, 1, 'Green').box(9, 0, 8, 4, 2, 1, 'Yellow');
    m.box(19, 9, 2, 2, 2, 1, 'Blue');
    const giraffe = c.module('giraffe', 'Giraffe', 'separate', [4, 11, 2]);
    giraffe.box(0, 0, 0, 1, 2, 2, 'Yellow').box(3, 0, 0, 1, 2, 2, 'Yellow').box(0, 0, 2, 4, 2, 1, 'Yellow').box(2, 0, 3, 2, 2, 3, 'Yellow').box(2, 0, 6, 3, 2, 1, 'Yellow');
    giraffe.paint(2, 0, 3, 1, 1, 1, 'Brown').paint(3, 1, 5, 1, 1, 1, 'Brown');
    const elephant = c.module('elephant', 'Elephant', 'separate', [16, 11, 2]);
    elephant.box(0, 0, 0, 1, 2, 1, 'Grey').box(3, 0, 0, 1, 2, 1, 'Grey').box(0, 0, 1, 4, 2, 2, 'Grey').box(3, 0, 3, 3, 2, 1, 'Grey');
    for (const [k, x] of [[1, 14], [2, 21]]) {
      const p = c.module(`penguin${k}`, `Penguin ${k}`, 'separate', [x, 2, 2]);
      p.box(0, 0, 0, 1, 2, 2, 'Black').box(0, 0, 2, 1, 2, 1, 'White').paint(0, 0, 1, 1, 1, 1, 'White');
    }
  }),
];
