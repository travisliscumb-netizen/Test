// Houses. Openings are carved from ordinary bricks with a single brick over
// each one (no door, window or arch parts). Lift-off roofs and floors sit on
// the wall tops and come straight up.

import { model } from '../kit.js';

export const HOUSES = [
  model({
    id: 'b100-family-house', name: 'Family house with furniture', category: 'houses', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A white house on a grey base, with four walls, a front door, six window openings and a red gable roof that lifts off. Inside there is room for the bed, table and sofa that come with it.',
    play: ['Lift the roof off to play inside', 'Move the bed, table and sofa around'],
    fixed: ['The door is an opening: there is no door part to open and close.'],
  }, (c) => {
    const m = c.module('walls', 'House walls', 'main');
    m.walls(0, 0, 0, 20, 14, 2, 2, 'Grey');
    m.walls(0, 0, 2, 20, 14, 5, 2, 'White');
    m.door('front-door', 9, 0, 0, 2, 4, 'x', 2, { label: 'Front door' });
    m.window('w-front-l', 3, 0, 2, 4, 2, 'x', 2);
    m.window('w-front-r', 13, 0, 2, 4, 2, 'x', 2);
    m.window('w-left', 0, 6, 2, 2, 2, 'y', 2);
    m.window('w-right', 18, 6, 2, 2, 2, 'y', 2);
    m.window('w-back-l', 4, 12, 2, 2, 2, 'x', 2);
    m.window('w-back-r', 14, 12, 2, 2, 2, 'x', 2);
    m.room('inside', 2, 2, 0, 16, 10, 6, 'front-door', 'One big room');
    const roof = c.module('roof', 'Roof', 'liftoff', [0, 0, 7]);
    roof.gable(0, 0, 0, 20, 14, 'Red', 'x', 'Red');
    const bed = c.module('bed', 'Bed', 'addon', [14, 7, 0]);
    bed.box(0, 0, 0, 2, 4, 1, 'Blue').box(0, 0, 1, 2, 3, 1, 'Blue').box(0, 3, 1, 2, 1, 1, 'White').box(0, 3, 2, 2, 1, 1, 'Blue');
    const table = c.module('table', 'Table and stools', 'addon', [4, 8, 0]);
    table.box(0, 0, 0, 2, 2, 1, 'Brown').box(0, 0, 1, 4, 2, 1, 'Brown').box(2, 0, 0, 2, 2, 1, 'Brown');
    const sofa = c.module('sofa', 'Sofa', 'addon', [3, 3, 0]);
    sofa.box(0, 0, 0, 4, 2, 1, 'Green').box(0, 1, 1, 4, 1, 1, 'Green');
  }),

  model({
    id: 'b100-apartments', name: 'Apartment block with lift-off floors', category: 'houses', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A three-storey block of flats: a yellow ground floor with the entrance, and two blue upper floors that lift off one at a time to show the furnished flats inside, under a flat grey roof.',
    play: ['Lift off each floor to play inside the flat below', 'Every floor has its own bed and table'],
    fixed: ['The stairs are not modelled: each floor is reached by lifting the one above.'],
  }, (c) => {
    const W = 14, D = 10;
    const g = c.module('ground', 'Ground floor', 'main');
    g.walls(0, 0, 0, W, D, 5, 2, 'Yellow');
    g.door('entrance', 6, 0, 0, 2, 4, 'x', 2, { label: 'Entrance' });
    g.window('g-w1', 2, 0, 2, 2, 2, 'x', 2).window('g-w2', 10, 0, 2, 2, 2, 'x', 2);
    g.window('g-w3', 0, 4, 2, 2, 2, 'y', 2).window('g-w4', 12, 4, 2, 2, 2, 'y', 2);
    g.room('lobby', 2, 2, 0, 10, 6, 5, 'entrance', 'Ground-floor flat');
    const kit = c.module('kitchen', 'Ground-floor kitchen counter', 'addon', [8, 6, 0]);
    kit.box(0, 0, 0, 4, 2, 2, 'White').box(0, 0, 2, 4, 2, 1, 'Black');
    for (const [k, f] of [[1, 'Blue'], [2, 'White']]) {
      const z = 5 + (k - 1) * 7;
      const fl = c.module(`floor${k}`, `Floor ${k + 1}`, 'liftoff', [0, 0, z]);
      fl.box(0, 0, 0, W, D, 2, 'Grey');
      fl.walls(0, 0, 2, W, D, 5, 2, f);
      fl.window(`f${k}-w1`, 2, 0, 3, 2, 2, 'x', 2).window(`f${k}-w2`, 6, 0, 3, 2, 2, 'x', 2).window(`f${k}-w3`, 10, 0, 3, 2, 2, 'x', 2);
      fl.window(`f${k}-w4`, 4, D - 2, 3, 2, 2, 'x', 2).window(`f${k}-w5`, 8, D - 2, 3, 2, 2, 'x', 2);
      fl.box(2, 5, 2, 2, 3, 1, 'Red').box(2, 7, 3, 2, 1, 1, 'Red');
      fl.box(8, 4, 2, 2, 2, 1, 'Brown').box(7, 4, 3, 4, 2, 1, 'Brown');
      fl.room(`flat${k}`, 4, 2, 2, 3, 6, 4, null, `Flat on floor ${k + 1}`);
    }
    const roof = c.module('roof', 'Roof', 'liftoff', [0, 0, 19]);
    roof.box(0, 0, 0, W, D, 2, 'Grey');
    roof.walls(0, 0, 2, W, D, 1, 1, 'Grey');
    roof.box(2, 2, 2, 2, 2, 2, 'Black');
  }),
  model({
    id: 'b100-bungalow-garage', name: 'Bungalow with garage and car', category: 'houses', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A red bungalow on a grey footing with a front door and window openings, joined to a grey garage with a wide door, under one long blue roof that lifts off. The yellow car drives into the garage.',
    play: ['Park the car in the garage', 'Lift the roof off to play inside'],
    fixed: ['The doors are openings.', 'The wheels are black bricks and do not turn.'],
  }, (c) => {
    const m = c.module('house', 'Bungalow and garage', 'main');
    m.walls(0, 0, 0, 20, 12, 1, 2, 'Grey');
    m.walls(0, 0, 1, 20, 12, 5, 2, 'Red');
    m.walls(18, 0, 0, 10, 12, 6, 2, 'Grey');
    m.door('front-door', 8, 0, 0, 2, 4, 'x', 2, { label: 'Front door' });
    m.window('w1', 2, 0, 2, 2, 2, 'x', 2).window('w2', 13, 0, 2, 2, 2, 'x', 2);
    m.window('w3', 0, 5, 2, 2, 2, 'y', 2).window('w4', 8, 10, 2, 2, 2, 'x', 2);
    m.door('garage-door', 20, 0, 0, 6, 4, 'x', 2, { label: 'Garage door' });
    m.room('living', 2, 2, 0, 16, 8, 5, 'front-door', 'Living room');
    m.room('garage', 20, 2, 0, 6, 8, 5, 'garage-door', 'Garage');
    const roof = c.module('roof', 'Roof', 'liftoff', [0, 0, 6]);
    roof.gable(0, 0, 0, 28, 12, 'Blue', 'x', 'Blue');
    const car = c.module('car', 'Yellow car', 'separate', [21, 3, 0]);
    car.box(0, 0, 0, 4, 2, 1, 'Black').box(0, 4, 0, 4, 2, 1, 'Black');
    car.box(0, 0, 1, 4, 6, 2, 'Yellow');
    car.box(0, 1, 3, 4, 4, 1, 'Yellow');
    car.paint(0, 1, 3, 4, 1, 1, 'Clear');
    c.fits('car-fits', 'car', 'garage-door', '-y');
  }),
];
