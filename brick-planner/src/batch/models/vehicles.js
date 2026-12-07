// Vehicles. Wheels are brick-built black blocks: they make the model read as
// a vehicle but they do not turn (the wheel parts in the inventory are
// unverified, so no plan relies on them).

import { model, fixedWheels } from '../kit.js';

const WHEELS = 'The wheels are black bricks and do not turn: push it along as a display model.';

export const VEHICLES = [
  model({
    id: 'b100-go-kart', name: 'Go-kart', category: 'vehicles', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A low red kart with a black seat, a steering wheel and fat wheels sticking out at the corners.',
    play: ['A minifigure fits in the seat'], fixed: [WHEELS],
  }, (c) => {
    const m = c.module('kart', 'Go-kart', 'main');
    fixedWheels(m, 0, 0, 7, 6);
    m.box(0, 1, 1, 7, 4, 1, 'Red');
    m.box(1, 2, 2, 2, 2, 1, 'Black').box(1, 2, 3, 1, 2, 1, 'Black');
    m.box(4, 2, 2, 1, 2, 1, 'Grey');
    m.box(6, 2, 2, 1, 2, 1, 'Yellow');
  }),

  model({
    id: 'b100-motorbike', name: 'Motorbike', category: 'vehicles', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A red road bike with tall black wheels, a seat, a fuel tank and wide grey handlebars.',
    play: ['Stands on its own on both wheels'], fixed: [WHEELS],
  }, (c) => {
    const m = c.module('bike', 'Motorbike', 'main');
    m.box(0, 1, 0, 2, 2, 2, 'Black').box(6, 1, 0, 2, 2, 2, 'Black');
    m.box(1, 1, 2, 6, 2, 1, 'Red');
    m.box(1, 1, 3, 3, 2, 1, 'Black').box(4, 1, 3, 2, 2, 1, 'Red');
    m.box(6, 1, 3, 2, 2, 1, 'Grey');
    m.box(6, 0, 4, 1, 4, 1, 'Grey');
  }),

  model({
    id: 'b100-forklift', name: 'Forklift', category: 'vehicles', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A yellow warehouse forklift with a cage roof, a black counterweight and grey forks on a tall mast.',
    play: ['Slide a brick pallet onto the forks'], fixed: [WHEELS, 'The forks do not go up and down.'],
  }, (c) => {
    const m = c.module('lift', 'Forklift', 'main');
    m.box(0, 0, 0, 2, 4, 1, 'Black').box(4, 0, 0, 2, 4, 1, 'Black');
    m.box(0, 0, 1, 6, 4, 1, 'Yellow');
    m.box(0, 0, 2, 2, 4, 1, 'Black');
    m.box(3, 1, 2, 1, 2, 1, 'Black');
    for (const [x, y] of [[2, 0], [2, 3], [5, 0], [5, 3]]) m.box(x, y, 2, 1, 1, 2, 'Yellow');
    m.box(2, 0, 4, 5, 4, 1, 'Yellow');
    m.box(6, 0, 0, 4, 1, 1, 'Grey').box(6, 3, 0, 4, 1, 1, 'Grey').box(6, 1, 0, 1, 2, 1, 'Grey');
    m.box(6, 0, 1, 1, 4, 3, 'Grey');
  }),

  model({
    id: 'b100-excavator', name: 'Excavator', category: 'vehicles', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A yellow digger on black tracks, with a glass-fronted cab, an engine housing and a long arm reaching down to its bucket.',
    play: ['Scoop up loose bricks with the bucket'], fixed: ['The tracks and the arm are fixed.'],
  }, (c) => {
    const m = c.module('digger', 'Excavator', 'main');
    m.box(0, 0, 0, 10, 2, 2, 'Black').box(0, 6, 0, 10, 2, 2, 'Black');
    m.box(1, 2, 0, 8, 4, 2, 'Grey');
    m.box(1, 0, 2, 8, 8, 1, 'Yellow');
    m.box(1, 0, 3, 4, 8, 2, 'Yellow').box(1, 0, 5, 4, 8, 1, 'Black');
    m.walls(5, 4, 3, 4, 4, 3, 1, 'Yellow');
    m.box(7, 4, 4, 2, 2, 1, 'Clear');
    m.box(5, 4, 6, 4, 4, 1, 'Black');
    for (let k = 0; k < 4; k++) m.box(8 + k, 1, 3 + k, 2, 2, 1, 'Yellow');
    m.box(12, 1, 0, 2, 2, 6, 'Grey');
    m.box(12, 0, 0, 3, 4, 1, 'Grey');
  }),

  model({
    id: 'b100-cement-mixer', name: 'Cement mixer truck', category: 'vehicles', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A red-cabbed lorry carrying a big striped orange and white mixing drum on a grey chassis.',
    play: ['Drive it to the building site'], fixed: [WHEELS, 'The drum does not spin.'],
  }, (c) => {
    const m = c.module('truck', 'Cement mixer', 'main');
    fixedWheels(m, 0, 0, 14, 6, 'Black', [1, 4, 10], 'Grey');
    m.box(0, 0, 1, 14, 6, 1, 'Grey');
    for (let x = 1; x <= 8; x++) {
      const f = (x >> 1) % 2 ? 'White' : 'Orange';
      m.box(x, 1, 2, 1, 4, 1, f).box(x, 0, 3, 1, 6, 3, f).box(x, 1, 6, 1, 4, 1, f).box(x, 2, 7, 1, 2, 1, f);
    }
    m.box(10, 0, 2, 4, 6, 2, 'Red');
    m.box(12, 1, 3, 2, 2, 1, 'Clear').box(12, 3, 3, 2, 2, 1, 'Clear');
    m.box(10, 0, 4, 4, 6, 1, 'Red');
  }),

  model({
    id: 'b100-steamroller', name: 'Steamroller', category: 'vehicles', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'An old green road roller with a big grey front roller, a boiler, a tall black chimney and a cab at the back.',
    play: ['Flatten the road for the other vehicles'], fixed: ['The roller and wheels do not turn.'],
  }, (c) => {
    const m = c.module('roller', 'Steamroller', 'main');
    m.box(10, 0, 0, 2, 6, 1, 'Grey').box(9, 0, 1, 4, 6, 2, 'Grey').box(10, 0, 3, 2, 6, 1, 'Grey');
    m.box(0, 0, 0, 3, 2, 3, 'Black').box(0, 4, 0, 3, 2, 3, 'Black');
    m.box(4, 2, 0, 4, 2, 1, 'Black');
    m.box(3, 1, 1, 6, 4, 3, 'Green');
    m.box(0, 0, 3, 3, 6, 1, 'Green');
    m.box(8, 1, 4, 5, 4, 1, 'Green');
    m.box(3, 1, 4, 5, 4, 1, 'Green');
    m.box(6, 2, 5, 2, 2, 3, 'Black');
    for (const [x, y] of [[0, 0], [0, 5], [2, 0], [2, 5]]) m.box(x, y, 4, 1, 1, 2, 'Green');
    m.box(0, 0, 6, 3, 6, 1, 'Black');
  }),

  model({
    id: 'b100-helicopter', name: 'Rescue helicopter', category: 'vehicles', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A blue helicopter on grey landing skids, with a clear windscreen, a long tail with a fin, and a black rotor on top.',
    play: ['Fly rescue missions'], fixed: ['The rotor does not spin.'],
  }, (c) => {
    const m = c.module('heli', 'Helicopter', 'main');
    m.box(0, 0, 0, 8, 1, 1, 'Grey').box(0, 3, 0, 8, 1, 1, 'Grey');
    m.box(2, 0, 1, 2, 4, 1, 'Grey').box(5, 0, 1, 2, 4, 1, 'Grey');
    m.box(0, 0, 2, 9, 4, 3, 'Blue');
    m.box(7, 1, 4, 2, 2, 1, 'Clear');
    m.box(9, 1, 3, 6, 2, 2, 'Blue');
    m.box(13, 1, 5, 2, 2, 2, 'Red');
    m.box(3, 1, 5, 2, 2, 1, 'Grey');
    m.box(1, 1, 6, 6, 2, 1, 'Black');
  }),

  model({
    id: 'b100-monster-truck', name: 'Monster truck', category: 'vehicles', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A red pickup sitting high on four giant black wheels, with yellow headlights and a clear windscreen.',
    play: ['Climb over a pile of bricks'], fixed: [WHEELS],
  }, (c) => {
    const m = c.module('truck', 'Monster truck', 'main');
    for (const x of [0, 8]) for (const y of [0, 6]) m.box(x, y, 0, 4, 2, 4, 'Black');
    m.box(1, 2, 0, 10, 4, 4, 'Black');
    m.box(0, 1, 4, 12, 6, 1, 'Red');
    m.walls(0, 1, 5, 5, 6, 1, 1, 'Red');
    m.box(5, 1, 5, 4, 6, 2, 'Red');
    m.box(7, 2, 6, 2, 2, 1, 'Clear').box(7, 4, 6, 2, 2, 1, 'Clear');
    m.box(5, 1, 7, 4, 6, 1, 'Red');
    m.box(10, 1, 5, 2, 2, 1, 'TYellow').box(10, 5, 5, 2, 2, 1, 'TYellow');
  }),

  model({
    id: 'b100-garbage-truck', name: 'Bin lorry', category: 'vehicles', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A green rubbish lorry with an open-topped body to fill, a grey loader at the back and a cab with windows.',
    play: ['Fill the back with loose bricks'], fixed: [WHEELS],
  }, (c) => {
    const m = c.module('truck', 'Bin lorry', 'main');
    fixedWheels(m, 0, 0, 16, 6, 'Black', [2, 6, 12], 'Grey');
    m.box(0, 0, 1, 16, 6, 1, 'Grey');
    m.walls(1, 0, 2, 10, 6, 4, 2, 'Green');
    m.box(0, 0, 2, 1, 6, 3, 'Grey');
    m.box(12, 0, 2, 4, 6, 2, 'Green');
    m.box(14, 1, 4, 2, 4, 1, 'Clear').box(12, 0, 4, 2, 6, 1, 'Green').box(14, 0, 4, 2, 1, 1, 'Green').box(14, 5, 4, 2, 1, 1, 'Green');
    m.box(12, 0, 5, 4, 6, 1, 'White');
  }),

  model({
    id: 'b100-fire-station', name: 'Fire station with fire engine', category: 'vehicles', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A red fire station with a tall open engine bay, an office with its own door and window, a hose-drying tower, a grey roof that lifts off with a yellow warning light, and a fire engine that drives in and out of the bay.',
    play: ['Drive the fire engine out of the bay', 'Lift the roof to reach the office'],
    fixed: [WHEELS, 'The bay is an opening: there is no roller door.'],
  }, (c) => {
    const m = c.module('station', 'Fire station', 'main');
    m.walls(0, 0, 0, 16, 12, 7, 2, 'Red');
    m.box(8, 2, 0, 2, 8, 7, 'Red');
    m.door('bay', 2, 0, 0, 6, 6, 'x', 2, { label: 'Engine bay', lf: 'Red' });
    m.door('office-door', 11, 0, 0, 2, 4, 'x', 2, { label: 'Office door' });
    m.window('office-window', 14, 5, 2, 2, 2, 'y', 2);
    m.window('bay-window', 0, 5, 2, 2, 2, 'y', 2);
    m.room('bay-room', 2, 2, 0, 6, 8, 6, 'bay', 'Engine bay');
    m.room('office', 10, 2, 0, 4, 8, 4, 'office-door', 'Office');
    m.box(16, 7, 0, 4, 5, 10, 'Red').walls(16, 7, 10, 4, 5, 1, 1, 'White');
    const roof = c.module('roof', 'Roof', 'liftoff', [0, 0, 7]);
    roof.box(0, 0, 0, 16, 12, 2, 'Grey');
    roof.box(11, 5, 2, 2, 2, 1, 'TYellow');
    const t = c.module('engine', 'Fire engine', 'separate', [3, 2, 0]);
    t.box(0, 1, 0, 4, 2, 1, 'Black').box(0, 5, 0, 4, 2, 1, 'Black');
    t.box(1, 3, 0, 2, 2, 1, 'Grey');
    t.box(0, 0, 1, 4, 8, 1, 'Red');
    t.box(0, 0, 2, 4, 3, 2, 'Red');
    t.box(1, 0, 3, 2, 1, 1, 'Clear');
    t.box(0, 3, 2, 4, 5, 1, 'Red');
    t.box(1, 3, 3, 2, 5, 1, 'Grey');
    t.box(0, 0, 4, 4, 3, 1, 'Red');
    c.fits('engine-out', 'engine', 'bay', '-y');
  }),

  model({
    id: 'b100-hangar', name: 'Aircraft hangar with plane', category: 'vehicles', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A big grey hangar with a 10-stud-wide door, side windows and a stepped blue roof that lifts off, and a white propeller plane with red wings that rolls out through the door.',
    play: ['Push the plane out to the runway', 'Lift the roof off to look inside'],
    fixed: ['The plane\'s propeller and wheels are bricks and do not turn.'],
  }, (c) => {
    const m = c.module('hangar', 'Hangar', 'main');
    m.walls(0, 0, 0, 18, 16, 7, 2, 'Grey');
    m.door('hangar-door', 4, 0, 0, 10, 6, 'x', 2, { label: 'Hangar door' });
    m.window('h-w1', 0, 6, 3, 4, 2, 'y', 2).window('h-w2', 16, 6, 3, 4, 2, 'y', 2);
    m.room('hall', 2, 2, 0, 14, 12, 6, 'hangar-door', 'Hangar floor');
    const roof = c.module('roof', 'Roof', 'liftoff', [0, 0, 7]);
    roof.gable(0, 0, 0, 18, 16, 'Blue', 'y', 'Blue');
    const p = c.module('plane', 'Plane', 'separate', [4, 3, 0]);
    p.box(4, 0, 0, 2, 2, 1, 'Black').box(4, 8, 0, 2, 2, 1, 'Black');
    p.box(4, 0, 1, 2, 10, 2, 'White');
    p.box(0, 3, 2, 10, 2, 1, 'Red');
    p.box(4, 0, 3, 2, 1, 1, 'Grey').box(4, 1, 3, 2, 2, 1, 'Clear').box(4, 3, 3, 2, 2, 1, 'White');
    p.box(2, 8, 3, 6, 2, 1, 'Red').box(4, 9, 4, 2, 1, 1, 'White');
    c.fits('plane-out', 'plane', 'hangar-door', '-y');
  }),
  model({
    id: 'b100-steam-train', name: 'Steam train', category: 'vehicles', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A green steam engine with a black chimney, a yellow dome and a cab, pulling a red coach and a blue coach with yellow windows along a grey track on black sleepers.',
    play: ['All aboard!', 'Uncouple the coaches and shunt them'], fixed: ['The trains slide on the rails: there are no wheels.'],
  }, (c) => {
    const m = c.module('track', 'Track', 'main');
    for (let x = 0; x < 40; x += 4) m.box(x, 1, 0, 2, 4, 1, 'Black');
    m.box(0, 1, 1, 40, 1, 1, 'Grey').box(0, 4, 1, 40, 1, 1, 'Grey');
    const loco = c.module('engine', 'Steam engine', 'separate', [1, 0, 2]);
    loco.box(0, 0, 0, 12, 6, 1, 'Black');
    loco.box(0, 1, 1, 8, 4, 3, 'Green');
    loco.box(1, 2, 4, 2, 2, 3, 'Black').box(1, 2, 7, 2, 2, 1, 'Red');
    loco.box(4, 2, 4, 2, 2, 1, 'Yellow');
    loco.box(8, 0, 1, 4, 6, 4, 'Green');
    loco.paint(9, 0, 3, 2, 1, 1, 'Black').paint(9, 5, 3, 2, 1, 1, 'Black');
    loco.box(7, 0, 5, 6, 6, 1, 'Black');
    for (const [k, x, f] of [[1, 14, 'Red'], [2, 27, 'Blue']]) {
      const coach = c.module(`coach${k}`, `${f} coach`, 'separate', [x, 0, 2]);
      coach.box(0, 0, 0, 11, 6, 1, 'Black');
      coach.box(0, 0, 1, 11, 6, 3, f);
      for (const wx of [1, 4, 7]) coach.paint(wx, 0, 2, 2, 1, 1, 'Yellow').paint(wx, 5, 2, 2, 1, 1, 'Yellow');
      coach.box(0, 0, 4, 11, 6, 1, 'Grey');
    }
  }),

  model({
    id: 'b100-car-transporter', name: 'Car transporter lorry', category: 'vehicles', size: 'medium', difficulty: 'medium', who: 'together',
    blurb: 'A long red-cabbed car transporter with a lower deck and a grey upper deck on posts that lifts off, carrying four little cars.',
    play: ['Deliver the cars to the showroom', 'Lift off the top deck to load the bottom'], fixed: ['The wheels are black bricks and do not turn.'],
  }, (c) => {
    const m = c.module('lorry', 'Lorry and lower deck', 'main');
    fixedWheels(m, 0, 0, 30, 6, 'Black', [2, 8, 14, 20, 26], 'Grey');
    m.box(0, 0, 1, 30, 6, 1, 'Grey');
    m.box(24, 0, 2, 6, 6, 4, 'Red');
    m.paint(29, 1, 4, 1, 4, 1, 'Clear');
    m.box(24, 0, 6, 6, 6, 1, 'White');
    for (const x of [0, 20]) for (const y of [0, 4]) m.box(x, y, 2, 2, 2, 4, 'Grey');
    const deck = c.module('deck', 'Upper deck', 'liftoff', [0, 0, 6]);
    deck.box(0, 0, 0, 22, 6, 2, 'Grey');
    const car = (id, name, kind, at, f) => {
      const k = c.module(id, name, kind, at);
      k.box(0, 0, 0, 2, 4, 1, 'Black').box(4, 0, 0, 2, 4, 1, 'Black');
      k.box(0, 0, 1, 6, 4, 1, f).box(1, 0, 2, 4, 4, 1, f);
    };
    car('car1', 'Yellow car', 'separate', [3, 1, 2], 'Yellow');
    car('car2', 'Blue car', 'separate', [12, 1, 2], 'Blue');
    car('car3', 'Green car', 'separate', [3, 1, 8], 'Green');
    car('car4', 'White car', 'separate', [12, 1, 8], 'White');
  }),
  model({
    id: 'b100-building-site', name: 'Building site with tower crane', category: 'vehicles', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A grey building site with a tall yellow tower crane and a long red jib rising out over the site, a half-built orange house with a white top course and a doorway and grey scaffold poles at its corners, and a yellow dumper truck.',
    play: ['Lift bricks up to the builders', 'Tip the dumper truck'], fixed: ['The crane does not turn.', 'The wheels are black bricks and do not turn.'],
  }, (c) => {
    const m = c.module('site', 'Site and crane', 'main');
    m.box(0, 0, 0, 24, 14, 2, 'Grey');
    m.box(4, 4, 2, 2, 2, 16, 'Yellow');
    m.box(0, 4, 18, 10, 2, 1, 'Red').box(6, 4, 19, 10, 2, 1, 'Red').box(12, 4, 20, 8, 2, 1, 'Red');
    m.box(0, 4, 19, 2, 2, 2, 'Grey');
    m.walls(12, 6, 2, 10, 8, 5, 2, 'Orange');
    m.paint(12, 6, 6, 10, 8, 1, 'White');
    m.door('doorway', 15, 6, 2, 2, 4, 'x', 2, { lf: 'White', label: 'Doorway' });
    m.room('inside', 14, 8, 2, 6, 4, 4, 'doorway', 'Inside the house');
    for (const [x, y] of [[10, 4], [22, 4], [10, 12], [22, 12]]) m.box(x, y, 2, 2, 2, 8, 'Grey');
    const d = c.module('dumper', 'Dumper truck', 'separate', [2, 9, 2]);
    fixedWheels(d, 0, 0, 6, 4, 'Black');
    d.box(0, 0, 1, 6, 4, 1, 'Yellow').walls(0, 0, 2, 4, 4, 2, 1, 'Yellow').box(4, 0, 2, 2, 4, 2, 'Yellow');
  }),
];

