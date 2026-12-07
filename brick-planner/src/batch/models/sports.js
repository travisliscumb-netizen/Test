// Sports. Ropes, rings and goal bars are long thin bricks resting on posts at
// both ends; nothing hangs from below.

import { model } from '../kit.js';

export const SPORTS = [
  model({
    id: 'b100-basketball-court', name: 'Basketball court', category: 'sports', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A blue half court with white lines and a hoop on a grey post: a white backboard with a red ring sticking out in front, and an orange ball.',
    play: ['Shoot hoops', 'Play one-on-one'], fixed: [],
  }, (c) => {
    const m = c.module('court', 'Court and hoop', 'main');
    m.box(0, 0, 0, 16, 12, 2, 'Blue');
    m.paint(0, 0, 1, 16, 1, 1, 'White');
    m.paint(5, 5, 1, 1, 6, 1, 'White').paint(10, 5, 1, 1, 6, 1, 'White').paint(6, 5, 1, 4, 1, 1, 'White');
    m.box(7, 10, 2, 2, 2, 8, 'Grey');
    m.box(7, 8, 10, 2, 4, 1, 'Grey');
    m.box(5, 8, 11, 6, 2, 4, 'White');
    m.box(6, 6, 13, 1, 4, 1, 'Red').box(9, 6, 13, 1, 4, 1, 'Red');
    m.box(6, 6, 14, 4, 1, 1, 'Red');
    const ball = c.module('ball', 'Ball', 'separate', [3, 3, 2]);
    ball.box(0, 0, 0, 2, 2, 1, 'Orange').box(0, 0, 1, 2, 2, 1, 'Orange');
  }),

  model({
    id: 'b100-skate-ramp', name: 'Skate half-pipe', category: 'sports', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A grey half-pipe with stepped ramps rising at both ends to red decks at the top.',
    play: ['Roll a skater from deck to deck'], fixed: ['The ramp is stepped, not smooth.'],
  }, (c) => {
    const m = c.module('ramp', 'Half-pipe', 'main');
    m.box(0, 0, 0, 16, 8, 1, 'Grey');
    for (let k = 1; k <= 5; k++) { const w = 7 - k; m.box(0, 0, k, w, 8, 1, 'Grey').box(16 - w, 0, k, w, 8, 1, 'Grey'); }
    m.box(0, 0, 6, 4, 8, 1, 'Red').box(12, 0, 6, 4, 8, 1, 'Red');
  }),

  model({
    id: 'b100-boxing-ring', name: 'Boxing ring', category: 'sports', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A raised blue ring with a red corner, a blue corner and two white corners, two rows of ropes, a step up at the front and a stool for each boxer.',
    play: ['Ding ding: round one!'], fixed: [],
  }, (c) => {
    const m = c.module('ring', 'Ring', 'main');
    m.box(0, 0, 0, 12, 12, 2, 'Blue');
    const posts = [[0, 0, 'Red'], [10, 0, 'White'], [0, 10, 'White'], [10, 10, 'Blue']];
    for (const [x, y, f] of posts) m.box(x, y, 2, 2, 2, 4, f);
    m.box(0, 0, 6, 12, 1, 1, 'Grey').box(0, 11, 6, 12, 1, 1, 'Grey');
    for (const [x, y, f] of posts) m.box(x, y === 0 ? 1 : 10, 6, 2, 1, 1, f);
    m.box(0, 0, 7, 1, 12, 1, 'White').box(11, 0, 7, 1, 12, 1, 'White');
    m.box(4, -2, 0, 4, 4, 1, 'Blue');
    for (const [k, x, y, f] of [[1, 2, 2, 'Red'], [2, 8, 8, 'Blue']]) {
      const s = c.module(`stool${k}`, `Corner stool ${k}`, 'separate', [x, y, 2]);
      s.box(0, 0, 0, 2, 2, 1, f);
    }
  }),

  model({
    id: 'b100-podium', name: 'Winners\' podium', category: 'sports', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A three-step podium in gold, silver and bronze on a grey base, with a gold trophy on the top step.',
    play: ['Hand out the medals'], fixed: [],
  }, (c) => {
    const m = c.module('podium', 'Podium', 'main');
    m.box(0, 0, 0, 12, 4, 1, 'Grey');
    m.box(0, 0, 1, 4, 4, 2, 'Grey').box(4, 0, 1, 4, 4, 4, 'Yellow').box(8, 0, 1, 4, 4, 1, 'Orange');
    m.box(5, 1, 5, 2, 2, 1, 'Yellow').box(5, 1, 6, 2, 2, 1, 'TYellow').box(4, 1, 7, 4, 2, 1, 'Yellow');
  }),

  model({
    id: 'b100-football-stadium', name: 'Football stadium', category: 'sports', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A green pitch with white halfway and goal lines, two white goals, and a big grey grandstand behind it with four rows of coloured seats and a blue roof on posts that lifts off.',
    play: ['Play a cup final', 'Fill the stand with fans'], fixed: [],
  }, (c) => {
    const m = c.module('stadium', 'Pitch and stand', 'main');
    m.box(0, 0, 0, 20, 12, 2, 'Green');
    m.paint(10, 0, 1, 1, 12, 1, 'White').paint(2, 2, 1, 1, 8, 1, 'White').paint(17, 2, 1, 1, 8, 1, 'White');
    m.box(0, 12, 0, 20, 6, 2, 'Grey');
    m.box(0, 10, 2, 20, 8, 2, 'Grey').box(0, 12, 4, 20, 6, 2, 'Grey').box(0, 14, 6, 20, 4, 2, 'Grey').box(0, 16, 8, 20, 2, 2, 'Grey');
    m.paint(0, 10, 3, 20, 1, 1, 'Red').paint(0, 12, 5, 20, 1, 1, 'Blue').paint(0, 14, 7, 20, 1, 1, 'Yellow').paint(0, 16, 9, 20, 1, 1, 'White');
    m.box(0, 12, 6, 2, 2, 8, 'Grey').box(18, 12, 6, 2, 2, 8, 'Grey');
    m.box(0, 16, 10, 2, 2, 4, 'Grey').box(9, 16, 10, 2, 2, 4, 'Grey').box(18, 16, 10, 2, 2, 4, 'Grey');
    const roof = c.module('roof', 'Stand roof', 'liftoff', [0, 10, 14]);
    roof.box(0, 0, 0, 20, 8, 1, 'Blue').box(0, 0, 1, 20, 8, 1, 'White');
    for (const [k, x] of [[1, 0], [2, 18]]) {
      const g = c.module(`goal${k}`, `Goal ${k}`, 'separate', [x, 4, 2]);
      g.box(0, 0, 0, 2, 1, 3, 'White').box(0, 3, 0, 2, 1, 3, 'White').box(0, 0, 3, 2, 4, 1, 'White');
    }
  }),
  model({
    id: 'b100-swimming-pool', name: 'Swimming pool', category: 'sports', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A blue pool sunk into a white surround, with red lane lines, a grey diving tower and red board over the water, a stepped yellow slide with a red top, a blue changing hut with an orange roof that lifts off, and two sunbeds.',
    play: ['Dive off the board', 'Race down the lanes'], fixed: ['The slide is stepped, not smooth.', 'The hut door is an opening.'],
  }, (c) => {
    const m = c.module('pool', 'Pool', 'main');
    m.box(0, 0, 0, 24, 16, 1, 'Blue');
    m.box(0, 0, 1, 24, 16, 2, 'White');
    m.clear(2, 2, 1, 16, 8, 2);
    m.box(2, 2, 1, 16, 8, 1, 'Blue');
    m.paint(2, 4, 1, 16, 1, 1, 'Red').paint(2, 7, 1, 16, 1, 1, 'Red');
    m.box(20, 4, 3, 2, 2, 6, 'Grey');
    m.box(16, 4, 9, 6, 2, 1, 'Red');
    [[12, 1], [14, 2], [16, 3], [18, 4]].forEach(([x, h]) => m.box(x, 10, 3, 2, 2, h, 'Yellow'));
    m.box(20, 10, 3, 2, 2, 5, 'Red');
    m.walls(0, 10, 3, 8, 6, 5, 2, 'Blue');
    m.door('hut-door', 3, 10, 3, 2, 4, 'x', 2, { label: 'Hut door' });
    m.room('changing', 2, 12, 3, 4, 2, 4, 'hut-door', 'Changing room');
    const roof = c.module('roof', 'Hut roof', 'liftoff', [0, 10, 8]);
    roof.box(0, 0, 0, 8, 6, 2, 'Orange');
    for (const [k, x] of [[1, 9], [2, 22]]) {
      const bed = c.module(`sunbed${k}`, `Sunbed ${k}`, 'addon', [x, 12, 3]);
      bed.box(0, 0, 0, 2, 4, 1, 'Orange').box(0, 3, 1, 2, 1, 1, 'Orange');
    }
  }),
];
