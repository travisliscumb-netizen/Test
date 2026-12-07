// Boats. Display models: hulls stand flat on the table. Hulls are shells of
// ordinary bricks on a solid bottom course, or solid where a cabin stands
// on the deck.

import { model, hull } from '../kit.js';

export const BOATS = [
  model({
    id: 'b100-rowing-boat', name: 'Rowing boat', category: 'boats', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A little open boat with two seats across it.',
    play: ['Two seats for minifigures'], fixed: ['No oars: the brick list has no oar parts.'],
  }, (c) => {
    const m = c.module('boat', 'Rowing boat', 'main');
    hull(m, 0, 0, 0, 10, 4, 2, 'Brown', { bowLen: 2 });
    m.box(2, 1, 1, 1, 2, 1, 'Tan').box(4, 1, 1, 1, 2, 1, 'Tan');
  }),

  model({
    id: 'b100-speedboat', name: 'Speedboat', category: 'boats', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A low white speedboat with a clear windscreen, a red seat and a black outboard motor.',
    play: ['A driver sits behind the windscreen'], fixed: ['The motor is a fixed block.'],
  }, (c) => {
    const m = c.module('boat', 'Speedboat', 'main');
    hull(m, 1, 0, 0, 12, 4, 2, 'White', { bowLen: 2 });
    m.box(7, 1, 1, 2, 2, 1, 'White').box(7, 1, 2, 2, 2, 1, 'Clear');
    m.box(4, 1, 1, 2, 2, 1, 'Red');
    m.box(0, 1, 1, 2, 2, 2, 'Black');
  }),

  model({
    id: 'b100-tugboat', name: 'Tugboat', category: 'boats', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A stubby red tug with a white wheelhouse, a yellow funnel and black bumpers on the bow.',
    play: ['Push the other boats around the harbour'], fixed: [],
  }, (c) => {
    const m = c.module('tug', 'Tugboat', 'main');
    hull(m, 0, 0, 0, 14, 6, 2, 'Red', { hollow: false, bowLen: 2 });
    m.box(12, 2, 2, 2, 2, 1, 'Black'); // bow fender
    m.walls(3, 1, 2, 6, 4, 3, 1, 'White');
    m.window('front', 5, 1, 3, 2, 1, 'x', 1, { label: 'Wheelhouse window' });
    m.window('side', 8, 2, 3, 2, 1, 'y', 1);
    m.box(2, 0, 5, 8, 6, 1, 'Black');
    m.box(4, 2, 6, 2, 2, 3, 'Yellow').box(4, 2, 9, 2, 2, 1, 'Black');
  }),

  model({
    id: 'b100-houseboat', name: 'Canal houseboat', category: 'boats', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A long narrow black boat with a white cabin, windows down both sides, a roof garden and a back deck to steer from.',
    play: ['The roof lifts off to show the cabin inside'], fixed: [],
  }, (c) => {
    const m = c.module('hull', 'Hull and cabin', 'main');
    hull(m, 0, 0, 0, 22, 6, 2, 'Black', { hollow: false, bowLen: 2 });
    m.walls(3, 0, 2, 14, 6, 3, 1, 'White');
    for (const x of [5, 9, 13]) { m.window(`n${x}`, x, 0, 3, 2, 1, 'x', 1); m.window(`s${x}`, x, 5, 3, 2, 1, 'x', 1); }
    m.room('cabin', 4, 1, 2, 12, 4, 3, null, 'Cabin (lift the roof to play inside)');
    const roof = c.module('roof', 'Cabin roof', 'liftoff', [3, 0, 5]);
    roof.box(0, 0, 0, 14, 6, 1, 'Red').box(0, 0, 1, 14, 6, 1, 'Red');
    roof.box(9, 1, 2, 2, 2, 1, 'Brown').box(9, 1, 3, 2, 2, 1, 'Green');
    roof.box(3, 3, 2, 2, 2, 1, 'Brown').box(3, 3, 3, 2, 2, 1, 'Pink');
    m.box(0, 2, 2, 2, 2, 1, 'Brown');
  }),

  model({
    id: 'b100-trawler', name: 'Fishing trawler', category: 'boats', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A blue fishing boat with its wheelhouse at the back, a tall grey crane mast and a hold for the catch.',
    play: ['Load the catch into the hold behind the mast'], fixed: ['The crane arm is fixed.'],
  }, (c) => {
    const m = c.module('boat', 'Trawler', 'main');
    hull(m, 0, 0, 0, 18, 6, 3, 'Blue', { bowLen: 2 });
    m.box(1, 1, 1, 6, 4, 2, 'Blue');
    m.walls(1, 1, 3, 5, 4, 3, 1, 'White');
    m.window('bridge', 6 - 1, 2, 4, 2, 1, 'y', 1);
    m.box(0, 0, 6, 7, 6, 1, 'Red');
    m.box(9, 2, 1, 2, 2, 7, 'Grey');
    m.box(9, 2, 8, 4, 2, 1, 'Grey');
    m.box(13, 2, 1, 2, 2, 2, 'Yellow');
  }),

  model({
    id: 'b100-paddle-steamer', name: 'Paddle steamer', category: 'boats', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A long white river boat with two decks of windows, two tall funnels and big red paddle boxes on each side.',
    play: ['The top deck lifts off to reach the saloon below'],
    fixed: ['The paddle wheels are solid boxes and do not turn.'],
  }, (c) => {
    const m = c.module('hull', 'Hull and saloon', 'main');
    hull(m, 0, 2, 0, 28, 8, 2, 'Red', { hollow: false, bowLen: 3 });
    for (const y of [0, 10]) m.box(11, y, 0, 6, 2, 4, 'Red');
    m.walls(3, 3, 2, 20, 6, 5, 2, 'White');
    for (const x of [6, 12, 18]) { m.window(`n${x}`, x, 3, 3, 2, 2, 'x', 2); m.window(`s${x}`, x, 7, 3, 2, 2, 'x', 2); }
    m.door('gangway', 21, 5, 2, 2, 4, 'y', 2);
    m.room('saloon', 5, 5, 2, 16, 2, 4, 'gangway', 'Saloon');
    const top = c.module('top', 'Top deck', 'liftoff', [3, 3, 7]);
    top.box(0, 0, 0, 20, 6, 1, 'White').box(0, 0, 1, 20, 6, 1, 'White');
    top.walls(4, 1, 2, 10, 4, 2, 1, 'White');
    top.box(3, 0, 4, 12, 6, 1, 'Blue');
    top.box(6, 2, 5, 2, 2, 5, 'Black').box(10, 2, 5, 2, 2, 5, 'Black');
    top.box(6, 2, 10, 2, 2, 1, 'Red').box(10, 2, 10, 2, 2, 1, 'Red');
  }),
];

