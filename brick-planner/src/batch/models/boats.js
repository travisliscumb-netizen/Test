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
  model({
    id: 'b100-car-ferry', name: 'Car ferry', category: 'boats', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A red-hulled car ferry with an enclosed white car deck, a wide loading door at the stern, a blue passenger deck with a bridge, a funnel and two orange lifeboats that lifts off, and a green car that drives aboard.',
    play: ['Drive the car on through the stern door', 'Lift the top deck off to park it'],
    fixed: ['The stern door is an opening: there is no ramp.', 'The wheels are black bricks and do not turn.'],
  }, (c) => {
    const m = c.module('hull', 'Hull and car deck', 'main');
    hull(m, 0, 0, 0, 30, 10, 2, 'Red', { hollow: false, bowLen: 4 });
    m.box(0, 0, 2, 24, 2, 5, 'White').box(0, 8, 2, 24, 2, 5, 'White');
    m.box(22, 2, 2, 2, 6, 5, 'White').box(0, 2, 2, 2, 6, 5, 'White');
    m.door('stern-door', 0, 2, 2, 6, 4, 'y', 2, { lf: 'Blue', label: 'Stern loading door' });
    m.room('car-deck', 2, 2, 2, 20, 6, 4, 'stern-door', 'Car deck');
    const top = c.module('top', 'Passenger deck', 'liftoff', [0, 0, 7]);
    top.box(0, 0, 0, 24, 10, 2, 'Blue');
    top.box(14, 2, 2, 6, 6, 3, 'White');
    top.paint(19, 3, 3, 1, 4, 1, 'Black');
    top.box(13, 1, 5, 8, 8, 1, 'Blue');
    top.box(6, 4, 2, 2, 2, 4, 'Red').box(6, 4, 6, 2, 2, 1, 'Black');
    top.box(2, 0, 2, 4, 2, 1, 'Orange').box(2, 8, 2, 4, 2, 1, 'Orange');
    const car = c.module('car', 'Green car', 'separate', [4, 3, 2]);
    car.box(0, 0, 0, 2, 4, 1, 'Black').box(4, 0, 0, 2, 4, 1, 'Black');
    car.box(0, 0, 1, 6, 4, 2, 'Green').box(1, 0, 3, 4, 4, 1, 'Green');
    car.paint(4, 0, 3, 1, 4, 1, 'Clear');
    c.fits('car-fits', 'car', 'stern-door', '-x');
  }),

  model({
    id: 'b100-pirate-ship', name: 'Pirate ship', category: 'boats', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A black pirate ship with a red deck, a brown captain\'s cabin at the stern with yellow lit windows, and three black masts each carrying a white sail between blue and grey spars, with a black flag on top, and a brown crow\'s nest on the middle mast.',
    play: ['Hunt for treasure', 'Fight off the navy'], fixed: ['The sails are fixed bricks.'],
  }, (c) => {
    const m = c.module('ship', 'Pirate ship', 'main');
    hull(m, 0, 0, 0, 30, 8, 2, 'Black', { hollow: false, bowLen: 3, deck: 'Red' });
    m.box(0, 0, 3, 6, 8, 3, 'Brown');
    m.paint(0, 2, 4, 1, 4, 1, 'Yellow');
    for (const x of [9, 16, 23]) {
      m.box(x, 3, 3, 2, 2, 4, 'Black');
      m.box(x, 0, 7, 2, 8, 1, 'Blue');
      m.box(x, 0, 8, 2, 8, 5, 'White');
      m.box(x, 0, 13, 2, 8, 1, 'Grey');
      if (x === 16) {
        // Crow's nest: a solid platform on the spar, a two-high rail round
        // the mast, and the mast and flag rising out of it.
        m.box(x - 1, 2, 14, 4, 4, 1, 'Brown');
        m.walls(x - 1, 2, 15, 4, 4, 2, 1, 'Brown');
        m.box(x, 3, 15, 2, 2, 3, 'Black');
        m.box(x, 3, 18, 2, 2, 1, 'Black');
      } else {
        m.box(x, 3, 14, 2, 2, 2, 'Black');
        m.box(x, 3, 16, 2, 2, 1, 'Black');
      }
    }
  }),
  model({
    id: 'b100-harbour', name: 'Harbour', category: 'boats', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A grey stone quay with a brown wooden pier running out over the water, a blue boathouse with a red roof that lifts off, a yellow crane with a long arm, black bollards, cargo crates, and a little red rowing boat and blue motor boat to moor up.',
    play: ['Unload the cargo with the crane', 'Moor the boats along the pier'], fixed: ['The crane does not turn.', 'The boathouse door is an opening.'],
  }, (c) => {
    const m = c.module('quay', 'Quay, pier and boathouse', 'main');
    m.box(0, 8, 0, 28, 8, 3, 'Grey');
    for (const y of [0, 4]) m.box(14, y, 0, 4, 2, 2, 'Grey');
    m.box(14, 0, 2, 4, 10, 1, 'Brown');
    m.walls(1, 9, 3, 12, 7, 6, 2, 'Blue');
    m.door('boathouse-door', 6, 9, 3, 2, 4, 'x', 2, { label: 'Boathouse door' });
    m.window('bh-window', 1, 12, 4, 2, 2, 'y', 2);
    m.room('boathouse', 3, 11, 3, 8, 3, 4, 'boathouse-door', 'Boathouse');
    m.box(24, 12, 3, 2, 2, 10, 'Yellow');
    m.box(17, 12, 13, 10, 2, 1, 'Red');
    m.box(24, 12, 14, 2, 2, 1, 'Grey');
    for (const x of [20, 23, 26]) m.cell(x, 8, 3, 'Black');
    const roof = c.module('roof', 'Boathouse roof', 'liftoff', [1, 9, 9]);
    roof.box(0, 0, 0, 12, 7, 1, 'Red').box(1, 1, 1, 10, 5, 1, 'Red').box(2, 2, 2, 8, 3, 1, 'Red');
    for (const [k, x, f] of [[1, 19, 'Brown'], [2, 21, 'Red']]) {
      const cr = c.module(`crate${k}`, `Cargo crate ${k}`, 'separate', [x, 10, 3]);
      cr.box(0, 0, 0, 2, 2, 2, f);
    }
    const row = c.module('rowing-boat', 'Rowing boat', 'separate', [8, 1, 0]);
    row.box(0, 0, 0, 6, 4, 1, 'Red').walls(0, 0, 1, 6, 4, 1, 1, 'Red').box(2, 1, 1, 2, 2, 1, 'Brown');
    const mot = c.module('motor-boat', 'Motor boat', 'separate', [19, 1, 0]);
    mot.box(0, 0, 0, 8, 4, 1, 'Blue').box(0, 0, 1, 8, 4, 1, 'White').box(3, 0, 2, 2, 4, 1, 'Clear').box(0, 1, 2, 2, 2, 1, 'Black');
  }),

  model({
    id: 'b100-hovercraft', name: 'Hovercraft', category: 'boats', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A yellow hovercraft on a black skirt, with a red cabin and windscreen at the front and two big grey fan ducts with black fans at the back, each with a red rudder behind it.',
    play: ['Skim across the water and up the beach'], fixed: ['The fans do not turn.', 'The rudders do not turn.'],
  }, (c) => {
    const m = c.module('hover', 'Hovercraft', 'main');
    m.walls(0, 0, 0, 12, 8, 2, 2, 'Black');
    // A keel down the middle of the hollow skirt, so the deck is held across
    // its width and no deck brick hangs out over the hollow.
    m.box(2, 3, 0, 8, 2, 2, 'Black');
    m.box(0, 0, 2, 12, 8, 1, 'Yellow');
    m.box(5, 1, 3, 6, 6, 3, 'Red');
    m.paint(10, 2, 5, 1, 4, 1, 'Clear');
    m.box(5, 1, 6, 6, 6, 1, 'White');
    for (const y of [0, 4]) { m.box(1, y, 3, 2, 4, 4, 'Grey'); m.box(1, y + 1, 7, 2, 2, 1, 'Black'); }
    // A rudder behind each fan, standing on the deck at the stern.
    for (const y of [1, 5]) m.box(0, y, 3, 1, 2, 3, 'Red');
  }),
];

