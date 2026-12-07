// Space. Rockets and landers are square in plan: the brick grid has no
// round shapes, so a rocket is a 4x4 column with a stepped nose.

import { model } from '../kit.js';

export const SPACE = [
  model({
    id: 'b100-astronaut', name: 'Astronaut', category: 'space', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A chunky astronaut in a white suit with a grey backpack and a gold visor, with a flag to plant on the Moon.',
    play: ['Plant the flag on the Moon'], fixed: [],
  }, (c) => {
    const m = c.module('astronaut', 'Astronaut', 'main');
    m.box(0, 1, 0, 4, 2, 3, 'White');
    m.box(0, 0, 3, 4, 4, 3, 'White');
    m.paint(0, 3, 4, 4, 1, 2, 'Grey');
    m.paint(1, 0, 4, 2, 1, 1, 'Red');
    m.box(0, 0, 6, 4, 4, 3, 'White');
    m.paint(0, 0, 7, 4, 1, 1, 'Yellow');
    const flag = c.module('flag', 'Flag', 'separate', [6, 0, 0]);
    flag.box(0, 0, 0, 2, 2, 1, 'Grey').box(0, 0, 1, 1, 1, 3, 'White').box(0, 0, 4, 2, 1, 1, 'Red').box(0, 0, 5, 2, 1, 1, 'Blue');
  }),

  model({
    id: 'b100-alien', name: 'Friendly alien', category: 'space', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A green alien with two eyes on top of its head, a red smile and a purple antenna.',
    play: ['Take me to your leader'], fixed: [],
  }, (c) => {
    const m = c.module('alien', 'Alien', 'main');
    m.box(0, 0, 0, 2, 4, 2, 'Green').box(4, 0, 0, 2, 4, 2, 'Green');
    m.box(0, 0, 2, 6, 4, 3, 'Green');
    m.paint(2, 0, 3, 2, 1, 1, 'Red');
    m.box(0, 0, 5, 6, 4, 2, 'Green');
    m.box(0, 1, 7, 2, 2, 1, 'White').box(4, 1, 7, 2, 2, 1, 'White');
    m.paint(0, 1, 7, 1, 1, 1, 'Black').paint(5, 1, 7, 1, 1, 1, 'Black');
    m.box(2, 1, 7, 2, 2, 1, 'Purple');
    m.box(2, 1, 8, 2, 2, 1, 'Purple');
  }),

  model({
    id: 'b100-ufo', name: 'Flying saucer', category: 'space', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A wide grey flying saucer standing on a landing column, with a see-through dome on top and four glowing yellow lights around the rim.',
    play: ['Beam up the farm animals'], fixed: [],
  }, (c) => {
    const m = c.module('ufo', 'Flying saucer', 'main');
    m.box(4, 4, 0, 4, 4, 1, 'Grey');
    m.box(3, 3, 1, 6, 6, 1, 'Grey');
    m.box(2, 2, 2, 8, 8, 1, 'Grey');
    m.box(1, 1, 3, 10, 10, 1, 'Grey');
    m.box(3, 3, 4, 6, 6, 1, 'Grey');
    for (const [x, y] of [[1, 5], [9, 5], [5, 1], [5, 9]]) m.box(x, y, 4, 2, 2, 1, 'TYellow');
    m.box(4, 4, 5, 4, 4, 2, 'Clear');
    m.box(5, 5, 7, 2, 2, 1, 'Clear');
  }),

  model({
    id: 'b100-satellite', name: 'Satellite', category: 'space', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A gold satellite on a grey display stand, with two long blue solar wings and a white dish on top.',
    play: ['Send messages home'], fixed: ['It sits on a display stand.'],
  }, (c) => {
    const m = c.module('sat', 'Satellite', 'main');
    m.box(0, 0, 0, 6, 4, 1, 'Grey');
    m.box(2, 1, 1, 2, 2, 2, 'Grey');
    m.box(1, 0, 3, 4, 4, 4, 'Yellow');
    m.box(-3, 1, 7, 8, 2, 1, 'Blue');
    m.box(1, 1, 8, 8, 2, 1, 'Blue');
    m.box(2, 1, 9, 2, 2, 1, 'White');
  }),

  model({
    id: 'b100-lunar-lander', name: 'Moon lander', category: 'space', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A moon lander on four grey legs, with a gold descent stage, a grey crew cabin with a black hatch and windows, and an antenna.',
    play: ['Land it on the Moon', 'Climb out through the hatch'], fixed: ['The hatch is printed on: it does not open.'],
  }, (c) => {
    const m = c.module('lander', 'Lander', 'main');
    for (const [x, y] of [[0, 0], [6, 0], [0, 6], [6, 6]]) m.box(x, y, 0, 2, 2, 2, 'Grey');
    m.box(0, 0, 2, 8, 2, 1, 'Grey').box(0, 6, 2, 8, 2, 1, 'Grey');
    m.box(0, 0, 3, 8, 8, 3, 'Yellow');
    m.box(1, 1, 6, 6, 6, 4, 'Grey');
    m.paint(3, 1, 6, 2, 1, 2, 'Black');
    m.paint(1, 1, 8, 1, 1, 1, 'Black').paint(6, 1, 8, 1, 1, 1, 'Black');
    m.box(2, 2, 10, 4, 4, 1, 'Grey');
    m.box(5, 5, 11, 1, 1, 2, 'White');
  }),

  model({
    id: 'b100-star-fighter', name: 'Delta-wing star fighter', category: 'space', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A white star fighter with wide grey delta wings, red wing tips, a see-through cockpit and two red engines at the back, on landing skids.',
    play: ['Race through the asteroid field'], fixed: [],
  }, (c) => {
    const m = c.module('fighter', 'Fighter', 'main');
    for (const x of [1, 5, 9, 13]) m.box(x, 1, 0, 2, 2, 2, 'Black');
    m.box(0, 0, 2, 16, 4, 1, 'White');
    m.box(0, -2, 3, 12, 8, 1, 'White').box(12, 0, 3, 4, 4, 1, 'White');
    m.box(2, -4, 4, 8, 4, 1, 'Grey').box(2, 4, 4, 8, 4, 1, 'Grey');
    m.box(0, 0, 4, 14, 4, 1, 'White');
    m.box(2, -4, 5, 4, 2, 1, 'Red').box(2, 6, 5, 4, 2, 1, 'Red');
    m.box(0, 0, 5, 2, 4, 1, 'Red');
    m.box(9, 1, 5, 4, 2, 1, 'Clear');
  }),

  model({
    id: 'b100-rocket-pad', name: 'Rocket on its launch pad', category: 'space', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A tall white rocket with two boosters and a red nose, standing on a grey launch pad over a black flame pit, next to a red-and-white service tower, two orange fuel tanks and a small control bunker. The rocket lifts off the pad.',
    play: ['Count down and lift the rocket off the pad', 'Run the launch from the bunker'], fixed: ['The rocket is lifted off by hand.'],
  }, (c) => {
    const m = c.module('pad', 'Launch pad and tower', 'main');
    m.box(0, 0, 0, 16, 14, 2, 'Grey');
    m.paint(4, 4, 1, 6, 6, 1, 'Black');
    for (let z = 2; z <= 19; z++) m.box(12, 9, z, 2, 2, 1, Math.floor(z / 2) % 2 ? 'White' : 'Red');
    m.box(10, 9, 16, 4, 2, 1, 'Grey');
    m.box(0, 10, 2, 8, 4, 4, 'White');
    m.paint(1, 10, 4, 4, 1, 1, 'Black');
    m.box(0, 10, 6, 8, 4, 1, 'Grey');
    m.paint(6, 10, 2, 2, 1, 3, 'Black');
    for (const y of [1, 4]) { m.box(13, y, 2, 2, 2, 8, 'Orange'); m.box(13, y, 10, 2, 2, 1, 'White'); }
    const r = c.module('rocket', 'Rocket', 'separate', [3, 4, 2]);
    r.box(2, 1, 0, 4, 4, 16, 'White');
    r.box(0, 2, 0, 2, 2, 9, 'White').box(6, 2, 0, 2, 2, 9, 'White');
    r.box(0, 2, 9, 2, 2, 1, 'Red').box(6, 2, 9, 2, 2, 1, 'Red');
    r.paint(2, 1, 4, 4, 1, 1, 'Red').paint(2, 1, 12, 4, 1, 1, 'Black');
    r.box(2, 1, 16, 4, 4, 1, 'Red').box(3, 2, 17, 2, 2, 2, 'Red');
  }),
  model({
    id: 'b100-moon-base', name: 'Moon base', category: 'space', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A grey moon surface with craters, a white habitat with a door, a window and a see-through dome on a roof that lifts off, a black landing pad with a yellow H, a tall comms tower with a white dish, and a yellow moon rover.',
    play: ['Land on the pad and drive the rover', 'Lift the roof off to sleep in the habitat'], fixed: ['The rover\'s wheels are black bricks and do not turn.'],
  }, (c) => {
    const m = c.module('base', 'Moon base', 'main');
    m.box(0, 0, 0, 24, 16, 2, 'Grey');
    m.clear(3, 4, 1, 2, 2, 1).clear(9, 2, 1, 2, 2, 1);
    m.walls(2, 8, 2, 10, 8, 5, 2, 'White');
    m.door('hab-door', 6, 8, 2, 2, 4, 'x', 2, { label: 'Habitat door' });
    m.window('hab-window', 2, 11, 3, 2, 2, 'y', 2);
    m.room('habitat', 4, 10, 2, 6, 4, 4, 'hab-door', 'Habitat');
    m.box(14, 2, 2, 8, 8, 1, 'Black');
    m.paint(16, 4, 2, 1, 4, 1, 'Yellow').paint(19, 4, 2, 1, 4, 1, 'Yellow').paint(17, 5, 2, 2, 1, 1, 'Yellow');
    m.box(20, 12, 2, 2, 2, 10, 'Grey');
    m.box(19, 11, 12, 4, 4, 1, 'White');
    const roof = c.module('roof', 'Habitat roof and dome', 'liftoff', [2, 8, 7]);
    roof.box(0, 0, 0, 10, 8, 2, 'White');
    roof.box(3, 2, 2, 4, 4, 2, 'Clear');
    const rover = c.module('rover', 'Moon rover', 'separate', [3, 1, 2]);
    rover.box(0, 0, 0, 2, 4, 1, 'Black').box(4, 0, 0, 2, 4, 1, 'Black');
    rover.box(0, 0, 1, 6, 4, 1, 'Yellow').box(4, 1, 2, 2, 2, 1, 'Blue');
  }),
  model({
    id: 'b100-observatory', name: 'Observatory', category: 'space', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A square white observatory with a grey footing on a grey plinth, with a door, a grey stepped dome with a slot that lifts off, and a blue telescope on a black mount pointing up through the slot.',
    play: ['Look for planets at night', 'Lift the dome off to adjust the telescope'], fixed: ['The dome does not turn and the slot is always open.'],
  }, (c) => {
    const m = c.module('building', 'Observatory', 'main');
    m.box(0, 0, 0, 16, 16, 2, 'Grey');
    m.walls(2, 2, 2, 12, 12, 2, 2, 'Grey').walls(2, 2, 4, 12, 12, 6, 2, 'White');
    m.door('door', 7, 2, 2, 2, 4, 'x', 2, { label: 'Door' });
    m.room('telescope-room', 4, 4, 2, 8, 8, 6, 'door', 'Telescope room');
    const dome = c.module('dome', 'Dome', 'liftoff', [2, 2, 10]);
    [[0, 12], [1, 10], [2, 8], [3, 6], [4, 4]].forEach(([k, s], z) => dome.box(k, k, z, s, s, 1, 'Grey'));
    for (let z = 0; z < 5; z++) dome.clear(6, 0, z, 2, 6, 1);
    const t = c.module('telescope', 'Telescope', 'separate', [8, 8, 2]);
    t.box(0, 0, 0, 2, 2, 3, 'Black');
    [[-1, 3], [-2, 4], [-2, 5], [-3, 6], [-3, 7], [-4, 8], [-4, 9], [-5, 10]].forEach(([dy, z]) => t.box(0, 2 + dy, z, 2, 2, 1, 'Blue'));
  }),
];
