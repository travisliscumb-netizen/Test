// Robots. Every limb stands on something below it: there are no hanging
// arms, because a brick can only be pressed down onto studs.

import { model, beast } from '../kit.js';

export const ROBOTS = [
  model({
    id: 'b100-robot-dog', name: 'Robot dog', category: 'robots', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A grey robot dog on four black legs, with a square head, a black visor, pointy ears and a red power light on its back.',
    play: ['Teach it to sit and fetch'], fixed: [],
  }, (c) => {
    const m = c.module('dog', 'Robot dog', 'main');
    const top = beast(m, { x: 0, len: 10, wid: 6, legXs: [1, 7], legH: 3, f: 'Grey', legF: 'Black', belly: 'Grey', bodyH: 3 });
    m.box(7, 1, top, 4, 4, 3, 'Grey');
    m.paint(10, 1, top + 1, 1, 4, 1, 'Black');
    m.box(7, 1, top + 3, 2, 1, 1, 'Grey').box(7, 4, top + 3, 2, 1, 1, 'Grey');
    m.box(1, 2, top, 2, 2, 1, 'Red');
    m.box(-1, 2, top - 1, 1, 2, 1, 'Grey');
  }),

  model({
    id: 'b100-tracked-robot', name: 'Tracked rover robot', category: 'robots', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A robot on two black caterpillar tracks, with a blue body, both arms raised, grey hands and a black visor.',
    play: ['Send it exploring under the sofa'], fixed: ['The tracks are black bricks and do not move.'],
  }, (c) => {
    const m = c.module('robot', 'Robot', 'main');
    m.box(0, 0, 0, 2, 8, 2, 'Black').box(6, 0, 0, 2, 8, 2, 'Black');
    m.box(3, 2, 0, 2, 4, 2, 'Grey');
    m.box(0, 0, 2, 8, 8, 1, 'Grey');
    m.box(2, 1, 3, 4, 4, 3, 'Blue');
    m.paint(3, 1, 4, 2, 1, 1, 'Yellow');
    m.box(0, 2, 6, 8, 2, 1, 'Blue');
    m.box(0, 2, 7, 2, 2, 1, 'Grey').box(6, 2, 7, 2, 2, 1, 'Grey');
    m.box(2, 1, 7, 4, 4, 2, 'Grey');
    m.paint(2, 1, 8, 4, 1, 1, 'Black');
    m.box(3, 2, 9, 1, 2, 1, 'Red');
  }),

  model({
    id: 'b100-robot-arm', name: 'Factory robot arm', category: 'robots', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A yellow factory robot arm on a turning base, reaching out over a black conveyor belt with a brown parcel waiting on it.',
    play: ['Load parcels onto the belt'], fixed: ['The arm is fixed in one pose: it does not turn or bend.'],
  }, (c) => {
    const m = c.module('arm', 'Robot arm', 'main');
    m.box(0, 0, 0, 8, 8, 1, 'Grey');
    m.box(1, 1, 1, 6, 6, 1, 'Yellow');
    m.box(2, 2, 2, 4, 4, 2, 'Yellow');
    m.box(3, 3, 4, 2, 2, 6, 'Yellow');
    m.box(3, 3, 10, 8, 2, 1, 'Yellow');
    m.box(3, 3, 11, 2, 2, 1, 'Black');
    m.box(9, 2, 11, 2, 4, 1, 'Grey');
    m.box(9, 2, 12, 2, 1, 1, 'Red').box(9, 5, 12, 2, 1, 1, 'Red');
    const belt = c.module('belt', 'Conveyor belt', 'separate', [9, 0, 0]);
    belt.box(0, 0, 0, 2, 2, 2, 'Grey').box(0, 4, 0, 2, 2, 2, 'Grey');
    belt.box(0, 0, 2, 2, 6, 1, 'Black');
    belt.box(0, 2, 3, 2, 2, 2, 'Brown');
  }),

  model({
    id: 'b100-giant-robot', name: 'Giant robot', category: 'robots', size: 'medium', difficulty: 'medium', who: 'together',
    blurb: 'A tall standing robot with big black feet, a blue chest with a yellow panel, wide grey shoulders, both fists raised and a white head with a black visor.',
    play: ['Robot versus dinosaur'], fixed: ['The arms are fixed in the raised pose.'],
  }, (c) => {
    const m = c.module('robot', 'Giant robot', 'main');
    m.box(0, 0, 0, 4, 6, 1, 'Black').box(6, 0, 0, 4, 6, 1, 'Black');
    m.box(0, 1, 1, 4, 4, 6, 'Grey').box(6, 1, 1, 4, 4, 6, 'Grey');
    m.box(0, 1, 7, 10, 4, 1, 'Grey');
    m.box(0, 0, 8, 10, 6, 5, 'Blue');
    m.paint(3, 0, 10, 4, 1, 2, 'Yellow');
    m.box(-2, 1, 13, 14, 4, 1, 'Grey');
    m.box(-2, 1, 14, 2, 4, 3, 'Grey').box(10, 1, 14, 2, 4, 3, 'Grey');
    m.box(-2, 1, 17, 2, 4, 1, 'Red').box(10, 1, 17, 2, 4, 1, 'Red');
    m.box(3, 2, 14, 4, 2, 1, 'Grey');
    m.box(2, 1, 15, 6, 4, 3, 'White');
    m.paint(3, 1, 16, 4, 1, 1, 'Black');
    m.box(4, 2, 18, 2, 1, 1, 'Red');
  }),

  model({
    id: 'b100-bug-bot', name: 'Six-legged bug bot', category: 'robots', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A grey walking robot with six black legs bent at the knee, a red head with yellow eyes and a see-through power core on its back.',
    play: ['Creep it across the floor'], fixed: ['The legs do not bend or walk.'],
  }, (c) => {
    const m = c.module('bug', 'Bug bot', 'main');
    m.box(4, 2, 0, 4, 6, 2, 'Grey');
    m.box(2, 1, 2, 8, 8, 2, 'Grey');
    for (const y of [1, 4, 7]) {
      m.box(0, y, 0, 2, 2, 4, 'Black').box(10, y, 0, 2, 2, 4, 'Black');
      m.box(0, y, 4, 4, 2, 1, 'Grey').box(8, y, 4, 4, 2, 1, 'Grey');
    }
    m.box(4, 0, 4, 4, 4, 2, 'Red');
    m.paint(4, 0, 5, 1, 1, 1, 'Yellow').paint(7, 0, 5, 1, 1, 1, 'Yellow');
    m.box(5, 6, 4, 2, 2, 1, 'Clear');
  }),

  model({
    id: 'b100-tiny-bot', name: 'Tiny helper bot', category: 'robots', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A little white robot on two blue feet, with a red heart on its chest, grey arms and a round-eyed head.',
    play: ['A pocket-sized helper'], fixed: [],
  }, (c) => {
    const m = c.module('bot', 'Tiny bot', 'main');
    m.box(0, 0, 0, 2, 4, 1, 'Blue').box(4, 0, 0, 2, 4, 1, 'Blue');
    m.box(0, 1, 1, 6, 2, 1, 'White');
    m.box(0, 0, 2, 6, 4, 3, 'White');
    m.paint(2, 0, 3, 2, 1, 1, 'Red');
    m.box(-1, 1, 4, 8, 2, 1, 'Grey');
    m.box(1, 0, 5, 4, 4, 2, 'White');
    m.paint(1, 0, 6, 1, 1, 1, 'Black').paint(4, 0, 6, 1, 1, 1, 'Black');
    m.box(2, 1, 7, 2, 2, 1, 'Yellow');
  }),

  model({
    id: 'b100-drone', name: 'Camera drone', category: 'robots', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A four-rotor drone with crossed red arms, black motors, see-through rotor discs and a grey camera pod, parked on its stand.',
    play: ['Fly it over the town'], fixed: ['The rotors do not spin.'],
  }, (c) => {
    const m = c.module('drone', 'Drone', 'main');
    m.box(4, 4, 0, 2, 2, 1, 'Black');
    m.box(0, 4, 1, 10, 2, 1, 'Red');
    m.box(4, 0, 2, 2, 10, 1, 'Red');
    m.box(0, 4, 2, 2, 2, 1, 'Black').box(8, 4, 2, 2, 2, 1, 'Black');
    m.box(4, 0, 3, 2, 2, 1, 'Black').box(4, 8, 3, 2, 2, 1, 'Black');
    m.box(0, 4, 3, 2, 2, 1, 'Clear').box(8, 4, 3, 2, 2, 1, 'Clear');
    m.box(4, 0, 4, 2, 2, 1, 'Clear').box(4, 8, 4, 2, 2, 1, 'Clear');
    m.box(4, 4, 3, 2, 2, 1, 'Grey');
  }),
  model({
    id: 'b100-robot-factory', name: 'Robot factory', category: 'robots', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A blue factory with a wide loading door and windows, a conveyor belt and a yellow robot arm inside, two finished robots ready to go, and a grey roof with three ridges of see-through skylights that lifts off.',
    play: ['Build robots on the line', 'Drive them out of the loading door'], fixed: ['The door is an opening.', 'The arm and belt do not move.'],
  }, (c) => {
    const W = 20, D = 12;
    const m = c.module('factory', 'Factory', 'main');
    m.walls(0, 0, 0, W, D, 6, 2, 'Blue');
    m.door('loading-door', 4, 0, 0, 6, 4, 'x', 2, { label: 'Loading door' });
    m.window('w1', 14, 0, 2, 2, 2, 'x', 2).window('w2', 0, 5, 2, 2, 2, 'y', 2).window('w3', W - 2, 5, 2, 2, 2, 'y', 2);
    m.room('floor', 2, 2, 0, W - 4, D - 4, 5, 'loading-door', 'Factory floor');
    const belt = c.module('belt', 'Conveyor belt', 'separate', [3, 8, 0]);
    for (const x of [0, 5, 10]) belt.box(x, 0, 0, 2, 2, 2, 'Grey');
    belt.box(0, 0, 2, 12, 2, 1, 'Black');
    belt.box(2, 0, 3, 2, 2, 1, 'White').box(7, 0, 3, 2, 2, 1, 'Red');
    const arm = c.module('arm', 'Robot arm', 'separate', [15, 6, 0]);
    arm.box(0, 0, 0, 2, 2, 4, 'Yellow').box(-2, 0, 4, 4, 2, 1, 'Yellow').box(-2, 0, 5, 1, 2, 1, 'Black');
    for (const [k, x, f] of [[1, 4, 'White'], [2, 9, 'Red']]) {
      const r = c.module(`robot${k}`, `Finished robot ${k}`, 'separate', [x, 3, 0]);
      r.box(0, 0, 0, 2, 2, 2, f).box(0, 0, 2, 2, 2, 1, 'Grey');
      r.paint(0, 0, 2, 2, 1, 1, 'Black');
    }
    const roof = c.module('roof', 'Skylight roof', 'liftoff', [0, 0, 6]);
    roof.box(0, 0, 0, W, D, 2, 'Grey');
    for (const y of [1, 5, 9]) {
      roof.box(2, y, 2, 16, 2, 1, 'Grey');
      for (let x = 2; x < 18; x += 4) roof.box(x, y, 3, 2, 2, 1, 'Clear').box(x + 2, y, 3, 2, 2, 1, 'Grey');
    }
  }),
];
