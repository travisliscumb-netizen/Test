// Shops. Each has a door you can walk a minifigure through, a shop floor
// kept clear for the counters and shelves that come with it, and a roof or
// canopy that lifts off to play inside.

import { model, fixedWheels } from '../kit.js';

export const SHOPS = [
  model({
    id: 'b100-bakery', name: 'Corner bakery', category: 'shops', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A yellow bakery on a grey base, with two big shop windows under a red-and-white striped awning, a shop door, a cake counter and a bread oven inside, and a red roof that lifts off.',
    play: ['Bake and sell cakes', 'Lift the roof off to serve customers inside'],
    fixed: ['The door is an opening: there is no door part.'],
  }, (c) => {
    const W = 20, D = 12;
    const m = c.module('shop', 'Bakery', 'main');
    m.walls(0, 0, 0, W, D, 3, 2, 'Grey');
    m.walls(0, 0, 3, W, D, 5, 2, 'Yellow');
    m.door('door', 9, 0, 0, 2, 4, 'x', 2, { label: 'Shop door' });
    m.window('w-left', 2, 0, 1, 4, 3, 'x', 2, { lf: 'Red', label: 'Shop window' });
    m.window('w-right', 14, 0, 1, 4, 3, 'x', 2, { lf: 'Red', label: 'Shop window' });
    m.window('w-side-l', 0, 5, 2, 2, 2, 'y', 2).window('w-side-r', W - 2, 5, 2, 2, 2, 'y', 2);
    m.window('w-back', 9, D - 2, 2, 2, 2, 'x', 2);
    for (let x = 2; x < 18; x += 2) m.box(x, -2, 5, 2, 4, 1, (x / 2) % 2 ? 'White' : 'Red');
    m.room('shop-floor', 2, 2, 0, W - 4, D - 4, 5, 'door', 'Shop floor');
    const counter = c.module('counter', 'Cake counter', 'separate', [4, 7, 0]);
    counter.box(0, 0, 0, 6, 2, 2, 'Tan').box(0, 0, 2, 6, 2, 1, 'White').box(1, 0, 3, 2, 2, 1, 'Pink').box(4, 0, 3, 1, 2, 1, 'Brown');
    const oven = c.module('oven', 'Bread oven', 'separate', [13, 7, 0]);
    oven.box(0, 0, 0, 4, 2, 3, 'Grey').paint(1, 0, 1, 2, 1, 1, 'Orange').box(0, 0, 3, 4, 2, 1, 'Black');
    const roof = c.module('roof', 'Roof', 'liftoff', [0, 0, 8]);
    roof.gable(0, 0, 0, W, D, 'Red', 'x', 'Red');
  }),

  model({
    id: 'b100-toy-shop', name: 'Toy shop with a teddy on the roof', category: 'shops', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A blue toy shop with a wide display window full of toys, a shop door, shelves of coloured toys along the back, and a flat white roof with a red rim and a giant brown teddy bear sitting on top. The roof lifts off.',
    play: ['Run the toy shop', 'Lift the roof off to restock the shelves'],
    fixed: ['The door is an opening: there is no door part.'],
  }, (c) => {
    const W = 16, D = 12;
    const m = c.module('shop', 'Toy shop', 'main');
    m.walls(0, 0, 0, W, D, 7, 2, 'Blue');
    m.window('display', 2, 0, 1, 6, 3, 'x', 2, { label: 'Display window' });
    m.door('door', 11, 0, 0, 2, 4, 'x', 2, { label: 'Shop door' });
    m.window('w-side-l', 0, 5, 2, 2, 2, 'y', 2).window('w-side-r', W - 2, 5, 2, 2, 2, 'y', 2);
    m.window('w-back', 7, D - 2, 2, 2, 2, 'x', 2);
    m.room('shop-floor', 2, 2, 0, W - 4, D - 4, 6, 'door', 'Shop floor');
    const shelf = c.module('shelves', 'Toy shelves', 'separate', [2, 8, 0]);
    shelf.box(0, 0, 0, 8, 2, 1, 'White');
    ['Red', 'Yellow', 'Green', 'Purple'].forEach((f, i) => shelf.box(2 * i, 0, 1, 2, 2, 1, f));
    shelf.box(0, 0, 2, 8, 2, 1, 'White');
    ['Orange', 'Blue', 'Pink', 'Red'].forEach((f, i) => shelf.box(2 * i, 0, 3, 2, 2, 1, f));
    shelf.box(0, 0, 4, 8, 2, 1, 'White');
    const disp = c.module('display-toys', 'Toys in the window', 'separate', [3, 2, 0]);
    disp.box(0, 0, 0, 4, 2, 1, 'White').box(0, 0, 1, 2, 2, 3, 'Red').box(2, 0, 1, 2, 2, 1, 'Yellow');
    const roof = c.module('roof', 'Roof with teddy', 'liftoff', [0, 0, 7]);
    roof.box(0, 0, 0, W, D, 2, 'White');
    roof.walls(0, 0, 2, W, D, 1, 1, 'Red');
    roof.box(6, 4, 2, 4, 4, 3, 'Brown');
    roof.paint(7, 4, 3, 2, 1, 1, 'Tan');
    roof.box(6, 4, 5, 4, 4, 2, 'Brown');
    roof.paint(7, 4, 5, 2, 1, 1, 'Tan');
    roof.paint(6, 4, 6, 1, 1, 1, 'Black').paint(9, 4, 6, 1, 1, 1, 'Black');
    roof.cell(6, 5, 7, 'Brown').cell(9, 5, 7, 'Brown');
  }),

  model({
    id: 'b100-petrol-station', name: 'Petrol station with car', category: 'shops', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A forecourt with a red-and-white canopy on four white pillars over two pumps, a white kiosk with a door and window, a tall yellow-and-red price sign, and a blue car that parks under the canopy. The canopy and kiosk roof lift off.',
    play: ['Fill up the car at the pumps', 'Pay inside the kiosk'],
    fixed: ['The pumps are bricks with no moving hoses.', 'The wheels are black bricks and do not turn.'],
  }, (c) => {
    const m = c.module('forecourt', 'Forecourt and kiosk', 'main');
    m.box(0, 0, 0, 24, 14, 2, 'Grey');
    for (const [x, y] of [[0, 0], [14, 0], [0, 10], [14, 10]]) m.box(x, y, 2, 2, 2, 7, 'White');
    m.box(3, 5, 2, 10, 2, 1, 'Grey');
    for (const x of [4, 10]) { m.box(x, 5, 3, 2, 2, 3, 'Red'); m.paint(x, 5, 4, 2, 1, 1, 'Black'); m.box(x, 5, 6, 2, 2, 1, 'White'); }
    m.walls(16, 6, 2, 8, 8, 5, 2, 'White');
    m.door('kiosk-door', 19, 6, 2, 2, 4, 'x', 2, { label: 'Kiosk door' });
    m.window('kiosk-window', 16, 9, 3, 2, 2, 'y', 2);
    m.room('kiosk', 18, 8, 2, 4, 4, 4, 'kiosk-door', 'Kiosk');
    m.box(20, 0, 2, 2, 2, 8, 'Grey');
    m.box(18, 0, 10, 6, 2, 1, 'Yellow').box(18, 0, 11, 6, 2, 1, 'Red');
    const canopy = c.module('canopy', 'Canopy', 'liftoff', [0, 0, 9]);
    canopy.box(0, 0, 0, 16, 12, 1, 'White').box(0, 0, 1, 16, 12, 1, 'Red');
    const kr = c.module('kiosk-roof', 'Kiosk roof', 'liftoff', [16, 6, 7]);
    kr.box(0, 0, 0, 8, 8, 1, 'Red').box(0, 0, 1, 8, 8, 1, 'White');
    const car = c.module('car', 'Blue car', 'separate', [4, 1, 2]);
    fixedWheels(car, 0, 0, 8, 4, 'Black');
    car.box(0, 0, 1, 8, 4, 2, 'Blue');
    car.box(2, 0, 3, 4, 4, 1, 'Clear');
    car.box(2, 0, 4, 4, 4, 1, 'Blue');
  }),

  model({
    id: 'b100-pizzeria', name: 'Pizzeria with a wood oven', category: 'shops', size: 'medium', difficulty: 'medium', who: 'together',
    blurb: 'A white pizzeria with a green, white and red stripe across the front, a door and two windows, a red brick pizza oven inside, a black roof with a chimney that lifts off, and two tables to set outside.',
    play: ['Make pizzas in the oven', 'Serve customers at the outside tables'],
    fixed: ['The door is an opening: there is no door part.'],
  }, (c) => {
    const W = 14, D = 10;
    const m = c.module('shop', 'Pizzeria', 'main');
    m.walls(0, 0, 0, W, D, 6, 2, 'White');
    m.door('door', 6, 0, 0, 2, 4, 'x', 2, { label: 'Door' });
    m.window('w1', 2, 0, 2, 2, 2, 'x', 2).window('w2', 10, 0, 2, 2, 2, 'x', 2);
    m.window('w-side', 0, 4, 2, 2, 2, 'y', 2);
    m.paint(0, 0, 5, 4, 1, 1, 'Green').paint(10, 0, 5, 4, 1, 1, 'Red');
    m.room('dining', 2, 2, 0, W - 4, D - 4, 5, 'door', 'Dining room');
    const oven = c.module('oven', 'Pizza oven', 'separate', [8, 6, 0]);
    oven.box(0, 0, 0, 4, 2, 3, 'Red').paint(1, 0, 0, 2, 1, 2, 'Black').box(1, 0, 3, 2, 2, 1, 'Red');
    const roof = c.module('roof', 'Roof and chimney', 'liftoff', [0, 0, 6]);
    roof.box(0, 0, 0, W, D, 2, 'Black');
    roof.box(9, 7, 2, 2, 2, 3, 'Grey');
    for (const [k, x] of [[1, 1], [2, 8]]) {
      const t = c.module(`table${k}`, `Outside table ${k}`, 'addon', [x, -6, 0]);
      t.box(1, 0, 0, 2, 2, 2, 'Black').box(0, 0, 2, 4, 2, 1, 'Red');
    }
  }),

  model({
    id: 'b100-ice-cream-kiosk', name: 'Ice-cream kiosk', category: 'shops', size: 'medium', difficulty: 'easy', who: 'solo',
    blurb: 'A little white kiosk with a serving hatch at the front, a back door, a pink-and-white roof and a giant ice-cream cone on top with a cherry.',
    play: ['Sell ice creams through the hatch'], fixed: ['The door is an opening.'],
  }, (c) => {
    const m = c.module('kiosk', 'Kiosk', 'main');
    m.walls(0, 0, 0, 8, 6, 5, 2, 'White');
    m.window('hatch', 2, 0, 2, 4, 2, 'x', 2, { label: 'Serving hatch' });
    m.door('back-door', 3, 4, 0, 2, 4, 'x', 2, { label: 'Back door' });
    m.room('inside', 2, 2, 0, 4, 2, 4, 'back-door', 'Inside the kiosk');
    const roof = c.module('roof', 'Roof and cone', 'liftoff', [0, 0, 5]);
    roof.box(0, 0, 0, 8, 6, 1, 'White').box(0, 0, 1, 8, 6, 1, 'Pink');
    roof.box(3, 2, 2, 2, 2, 2, 'Tan');
    roof.box(2, 1, 4, 4, 4, 1, 'Tan');
    roof.box(2, 1, 5, 4, 4, 1, 'Pink').box(3, 2, 6, 2, 2, 1, 'White').box(3, 2, 7, 1, 1, 1, 'Red');
  }),

  model({
    id: 'b100-market-stalls', name: 'Market stalls', category: 'shops', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A row of three market stalls on a grey square, each with a counter of goods and its own striped awning on two posts: a fruit stall, a toy stall and a flower stall.',
    play: ['Go shopping at the market'], fixed: [],
  }, (c) => {
    const m = c.module('market', 'Market square', 'main');
    m.box(0, 0, 0, 22, 8, 2, 'Grey');
    const stalls = [
      [1, 'Brown', 'Red', ['Red', 'Yellow', 'Orange']],
      [8, 'White', 'Blue', ['Purple', 'Green', 'Red']],
      [15, 'Tan', 'Green', ['Pink', 'Yellow', 'Purple']],
    ];
    for (const [x, counter, awning, goods] of stalls) {
      m.box(x, 1, 2, 6, 2, 2, counter);
      goods.forEach((f, i) => m.box(x + 2 * i, 1, 4, 2, 2, 1, f));
      m.box(x, 5, 2, 2, 2, 5, 'Grey').box(x + 4, 5, 2, 2, 2, 5, 'Grey');
      m.box(x, 5, 7, 6, 2, 1, awning);
      for (let i = 0; i < 3; i++) m.box(x + 2 * i, 3, 8, 2, 4, 1, i % 2 ? 'White' : awning);
    }
  }),
  model({
    id: 'b100-supermarket', name: 'Supermarket', category: 'shops', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A wide green supermarket on a grey base with two big shop windows, double doors, two aisles of shelves, a freezer along the back wall, a checkout and two trolleys, under a flat grey roof with a red-and-yellow sign and a white air-conditioning unit that lifts off.',
    play: ['Do the weekly shop', 'Scan the shopping at the checkout'], fixed: ['The doors are an opening: they do not slide.'],
  }, (c) => {
    const W = 24, D = 12;
    const m = c.module('shop', 'Supermarket', 'main');
    m.walls(0, 0, 0, W, D, 2, 2, 'Grey');
    m.walls(0, 0, 2, W, D, 4, 2, 'Green');
    m.door('doors', 10, 0, 0, 4, 4, 'x', 2, { label: 'Double doors' });
    m.window('w-left', 2, 0, 1, 6, 3, 'x', 2, { lf: 'Red', label: 'Shop window' });
    m.window('w-right', 16, 0, 1, 6, 3, 'x', 2, { lf: 'Red', label: 'Shop window' });
    m.window('w-side-l', 0, 5, 2, 2, 2, 'y', 2).window('w-side-r', W - 2, 5, 2, 2, 2, 'y', 2);
    m.room('shop-floor', 2, 2, 0, W - 4, D - 4, 5, 'doors', 'Shop floor');
    for (const [k, x, goods] of [[1, 4, ['Red', 'Yellow', 'Orange']], [2, 13, ['Blue', 'Green', 'Pink']]]) {
      const s = c.module(`aisle${k}`, `Aisle ${k}`, 'separate', [x, 6, 0]);
      s.box(0, 0, 0, 6, 2, 3, 'White');
      goods.forEach((f, i) => s.box(2 * i, 0, 3, 2, 2, 1, f));
    }
    const freezer = c.module('freezer', 'Freezer', 'separate', [2, 8, 0]);
    freezer.box(0, 0, 0, 8, 2, 2, 'White').box(0, 0, 2, 8, 2, 1, 'Blue');
    const till = c.module('checkout', 'Checkout', 'separate', [16, 3, 0]);
    till.box(0, 0, 0, 4, 2, 2, 'Grey').box(0, 0, 2, 4, 1, 1, 'Black').box(0, 1, 2, 2, 1, 1, 'Grey');
    for (const [k, x] of [[1, 1], [2, 4]]) {
      const t = c.module(`trolley${k}`, `Trolley ${k}`, 'addon', [x, D + 1, 0]);
      t.box(0, 0, 0, 2, 2, 1, 'Black').box(0, 0, 1, 2, 2, 1, 'Grey');
    }
    const roof = c.module('roof', 'Roof and sign', 'liftoff', [0, 0, 6]);
    roof.box(0, 0, 0, W, D, 2, 'Grey');
    roof.box(8, 0, 2, 8, 2, 2, 'Red');
    roof.paint(9, 0, 3, 6, 1, 1, 'Yellow');
    roof.box(18, 6, 2, 4, 4, 2, 'White').box(19, 7, 4, 2, 2, 1, 'Black');
  }),
];
