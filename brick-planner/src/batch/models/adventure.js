// Adventure scenes: treasure, mines, camps, cliffs, temples and towers.

import { model, beast } from '../kit.js';

export const ADVENTURE = [
  model({
    id: 'b100-treasure-chest', name: 'Treasure chest', category: 'adventure', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A brown treasure chest on a black base, with a gold lock and a gold-rimmed lid that lifts off to show two piles of treasure inside.',
    play: ['Bury it and draw a map'], fixed: ['The lid lifts off: it has no hinge.'],
  }, (c) => {
    const m = c.module('chest', 'Chest', 'main');
    m.box(0, 0, 0, 8, 6, 1, 'Black');
    m.walls(0, 0, 1, 8, 6, 2, 2, 'Brown');
    m.paint(3, 0, 1, 2, 1, 1, 'Yellow');
    m.room('inside', 2, 2, 1, 4, 2, 2, null, 'Treasure space');
    const lid = c.module('lid', 'Lid', 'liftoff', [0, 0, 3]);
    lid.box(0, 0, 0, 8, 6, 1, 'Yellow').box(1, 0, 1, 6, 6, 1, 'Brown');
    const t1 = c.module('gold', 'Gold', 'separate', [2, 2, 1]);
    t1.box(0, 0, 0, 2, 2, 1, 'Yellow').box(0, 0, 1, 2, 2, 1, 'TYellow');
    const t2 = c.module('gems', 'Gems', 'separate', [4, 2, 1]);
    t2.box(0, 0, 0, 2, 2, 1, 'Red').box(0, 0, 1, 2, 2, 1, 'Clear');
  }),

  model({
    id: 'b100-gold-mine', name: 'Gold mine with cart', category: 'adventure', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A grey rock with a mine tunnel framed by brown posts and a black beam, and a mossy top, a track of grey rails on brown sleepers running up to it, and a mine cart full of gold that fits through the tunnel.',
    play: ['Push the cart into the mine', 'Bring out the gold'], fixed: ['The cart has no wheels and slides on the rails.'],
  }, (c) => {
    const m = c.module('mine', 'Rock and track', 'main');
    for (const x of [0, 4, 8]) m.box(x, 2, 0, 2, 4, 1, 'Brown');
    m.box(0, 2, 1, 14, 1, 1, 'Grey').box(0, 5, 1, 14, 1, 1, 'Grey');
    m.walls(12, 0, 0, 6, 8, 7, 2, 'Grey');
    m.door('tunnel', 12, 2, 2, 4, 4, 'y', 2, { lf: 'Black', label: 'Mine tunnel' });
    m.paint(12, 1, 2, 1, 1, 4, 'Brown').paint(12, 6, 2, 1, 1, 4, 'Brown');
    m.box(12, 0, 7, 6, 8, 1, 'Grey');
    m.box(14, 2, 8, 2, 2, 1, 'Green').box(13, 4, 8, 4, 2, 1, 'Green');
    const cart = c.module('cart', 'Mine cart', 'separate', [2, 2, 2]);
    cart.box(0, 0, 0, 4, 4, 1, 'Black');
    cart.walls(0, 0, 1, 4, 4, 2, 1, 'Grey');
    cart.box(1, 1, 1, 2, 2, 1, 'Orange').box(1, 1, 2, 2, 2, 1, 'Yellow');
    c.fits('cart-fits', 'cart', 'tunnel', '-x');
  }),

  model({
    id: 'b100-campsite', name: 'Campsite', category: 'adventure', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A grassy campsite with a blue tent, a campfire in a ring of stones, two log seats and a tall tree.',
    play: ['Tell stories round the fire', 'Sleep out under the stars'], fixed: ['The flames are coloured bricks.'],
  }, (c) => {
    const m = c.module('camp', 'Campsite', 'main');
    m.box(0, 0, 0, 16, 12, 2, 'Green');
    m.gable(1, 5, 2, 6, 6, 'Blue', 'y');
    m.walls(9, 2, 2, 4, 4, 1, 1, 'Grey');
    m.box(10, 3, 2, 2, 2, 1, 'Orange').box(10, 3, 3, 2, 2, 1, 'Red').box(10, 3, 4, 2, 2, 1, 'TYellow');
    m.box(8, 0, 2, 4, 1, 1, 'Brown').box(14, 2, 2, 1, 4, 1, 'Brown');
    m.box(12, 8, 2, 2, 2, 4, 'Brown');
    m.box(11, 7, 6, 4, 4, 1, 'Green').box(10, 6, 7, 6, 6, 1, 'Green').box(11, 7, 8, 4, 4, 1, 'Green').box(12, 8, 9, 2, 2, 1, 'Green');
  }),

  model({
    id: 'b100-canyon-bridge', name: 'Canyon bridge', category: 'adventure', size: 'medium', difficulty: 'medium', who: 'together',
    blurb: 'Two tall grey cliffs with grassy tops, joined by a bridge of long grey beams and brown planks, with a blue river section that slots in underneath.',
    play: ['Cross the bridge before it is too late'], fixed: [],
  }, (c) => {
    const m = c.module('cliffs', 'Cliffs and bridge', 'main');
    m.box(0, 0, 0, 6, 8, 8, 'Grey').box(12, 0, 0, 6, 8, 8, 'Grey');
    m.box(4, 2, 8, 10, 4, 1, 'Grey');
    for (const x of [6, 8, 10]) m.box(x, 2, 9, 2, 4, 1, 'Brown');
    m.box(0, 0, 8, 4, 2, 1, 'Green').box(0, 6, 8, 4, 2, 1, 'Green').box(14, 0, 8, 4, 2, 1, 'Green').box(14, 6, 8, 4, 2, 1, 'Green');
    const river = c.module('river', 'River', 'separate', [6, 0, 0]);
    river.box(0, 0, 0, 6, 8, 2, 'Blue');
  }),
  model({
    id: 'b100-jungle-temple', name: 'Jungle temple', category: 'adventure', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A stepped grey temple pyramid with mossy green patches, steps cut up the front guarded by two green serpent statues with yellow eyes, topped by a shrine with a doorway, green vines and a green roof that lifts off to reveal a golden idol inside.',
    play: ['Climb to the shrine', 'Grab the idol before the temple wakes up'], fixed: ['The doorway is an opening.'],
  }, (c) => {
    const m = c.module('temple', 'Temple', 'main');
    m.walls(0, 0, 0, 18, 18, 2, 4, 'Grey');
    m.walls(2, 2, 2, 14, 14, 2, 4, 'Grey');
    m.walls(4, 4, 4, 10, 10, 2, 4, 'Grey');
    m.box(6, 6, 6, 6, 6, 2, 'Grey');
    for (let k = 0; k < 4; k++) m.clear(7, 2 * k, 2 * k + 1, 4, 1, 1);
    for (const [x, y] of [[0, 0], [16, 0], [0, 16], [16, 16], [2, 14], [14, 2]]) m.paint(x, y, x === 2 || x === 14 ? 3 : 1, 2, 2, 1, 'Green');
    m.box(3, 0, 2, 2, 2, 3, 'Green').box(13, 0, 2, 2, 2, 3, 'Green');
    m.paint(3, 0, 4, 1, 1, 1, 'Yellow').paint(14, 0, 4, 1, 1, 1, 'Yellow');
    m.walls(6, 6, 8, 6, 6, 5, 2, 'Grey');
    m.door('shrine-door', 8, 6, 8, 2, 4, 'x', 2, { label: 'Shrine door' });
    m.paint(6, 6, 9, 1, 1, 3, 'Green').paint(11, 6, 9, 1, 1, 3, 'Green');
    m.room('shrine', 8, 8, 8, 2, 2, 4, 'shrine-door', 'Shrine');
    const idol = c.module('idol', 'Golden idol', 'separate', [8, 8, 8]);
    idol.box(0, 0, 0, 2, 2, 1, 'Yellow').box(0, 0, 1, 2, 2, 1, 'TYellow');
    const roof = c.module('roof', 'Shrine roof', 'liftoff', [6, 6, 13]);
    roof.box(0, 0, 0, 6, 6, 1, 'Green').box(1, 1, 1, 4, 4, 1, 'Green').box(2, 2, 2, 2, 2, 1, 'Green');
  }),

  model({
    id: 'b100-haunted-house', name: 'Haunted house', category: 'adventure', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A spooky black house on a grey foundation, with a front door, four window openings, a grey roof that lifts off, a tall grey tower with a lookout window and a purple pointed cap, a white ghost with purple eyes inside and three gravestones for the front yard.',
    play: ['Lift the roof and find the ghost', 'Set out the gravestones'], fixed: ['The door is an opening.'],
  }, (c) => {
    const W = 18, D = 12;
    const m = c.module('house', 'House and tower', 'main');
    m.walls(0, 0, 0, W, D, 1, 2, 'Grey');
    m.walls(0, 0, 1, W, D, 6, 2, 'Black');
    m.door('front-door', 8, 0, 0, 2, 5, 'x', 2, { label: 'Front door' });
    m.window('w1', 2, 0, 2, 2, 2, 'x', 2).window('w2', 14, 0, 2, 2, 2, 'x', 2);
    m.window('w3', 0, 5, 2, 2, 2, 'y', 2).window('w4', W - 2, 5, 2, 2, 2, 'y', 2);
    m.room('hall', 2, 2, 0, W - 4, D - 4, 5, 'front-door', 'Haunted hall');
    m.box(W, 0, 0, 4, 4, 15, 'Grey');
    m.window('tower-window', W + 1, 0, 9, 2, 2, 'x', 2);
    m.box(W, 0, 15, 4, 4, 1, 'Purple').box(W + 1, 1, 16, 2, 2, 2, 'Purple');
    const roof = c.module('roof', 'Roof', 'liftoff', [0, 0, 7]);
    roof.gable(0, 0, 0, W, D, 'Grey', 'x', 'Grey');
    const ghost = c.module('ghost', 'Ghost', 'separate', [7, 5, 0]);
    ghost.box(0, 0, 0, 2, 2, 3, 'White').paint(0, 0, 2, 1, 1, 1, 'Purple').paint(1, 0, 2, 1, 1, 1, 'Purple');
    for (const [k, x] of [[1, 1], [2, 5], [3, 11]]) {
      const g = c.module(`grave${k}`, `Gravestone ${k}`, 'addon', [x, -4, 0]);
      g.box(0, 0, 0, 2, 1, 2, 'Grey');
    }
  }),

  model({
    id: 'b100-lighthouse', name: 'Lighthouse island', category: 'adventure', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A tall red-and-white striped lighthouse on a grey rocky island, with a door at the bottom, a black gallery, a see-through lantern and a red cap, next to the keeper\'s white cottage with a blue roof that lifts off.',
    play: ['Keep the light shining for the ships', 'Visit the keeper in the cottage'], fixed: ['The lamp does not light up.'],
  }, (c) => {
    const m = c.module('island', 'Island, lighthouse and cottage', 'main');
    m.box(0, 0, 0, 18, 14, 2, 'Grey');
    for (let z = 2; z < 22; z++) m.walls(2, 4, z, 6, 6, 1, 2, Math.floor((z - 2) / 4) % 2 ? 'White' : 'Red');
    m.door('door', 4, 4, 2, 2, 4, 'x', 2, { label: 'Lighthouse door' });
    m.room('stairwell', 4, 6, 2, 2, 2, 4, 'door', 'Inside the tower');
    m.box(1, 3, 22, 8, 8, 1, 'Black');
    m.box(3, 5, 23, 4, 4, 2, 'Clear');
    m.box(3, 5, 25, 4, 4, 1, 'Red').box(4, 6, 26, 2, 2, 1, 'Red');
    m.walls(10, 2, 2, 8, 8, 5, 2, 'White');
    m.door('cottage-door', 13, 2, 2, 2, 4, 'x', 2, { label: 'Cottage door' });
    m.window('cottage-window', 16, 5, 3, 2, 2, 'y', 2);
    m.room('cottage', 12, 4, 2, 4, 4, 4, 'cottage-door', 'Keeper\'s cottage');
    const roof = c.module('roof', 'Cottage roof', 'liftoff', [10, 2, 7]);
    roof.gable(0, 0, 0, 8, 8, 'Blue', 'x', 'Blue');
  }),
  model({
    id: 'b100-dragon-lair', name: 'Dragon\'s lair', category: 'adventure', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A grey rock mountain with a wide cave mouth, a mossy stepped top with a rocky peak that lifts off, a hoard of gold inside, and a red dragon with orange wings and yellow eyes guarding the entrance.',
    play: ['Sneak past the dragon', 'Lift the mountain top to find the gold'], fixed: ['The wings are fixed open.', 'The cave mouth is an opening.'],
  }, (c) => {
    const m = c.module('mountain', 'Mountain', 'main');
    m.walls(0, 8, 0, 16, 12, 8, 2, 'Grey');
    m.door('cave', 5, 8, 0, 6, 5, 'x', 2, { label: 'Cave mouth' });
    m.room('lair', 2, 10, 0, 12, 8, 7, 'cave', 'Lair');
    const top = c.module('top', 'Mountain top', 'liftoff', [0, 8, 8]);
    top.box(0, 0, 0, 16, 12, 1, 'Grey').box(1, 1, 1, 14, 10, 1, 'Grey').box(2, 2, 2, 12, 8, 1, 'Grey').box(3, 3, 3, 10, 6, 1, 'Green');
    top.box(4, 4, 4, 8, 4, 1, 'Green').box(5, 5, 5, 6, 2, 1, 'Grey');
    const gold = c.module('gold', 'Gold hoard', 'separate', [10, 15, 0]);
    gold.box(0, 0, 0, 2, 2, 1, 'Yellow').box(0, 0, 1, 2, 2, 1, 'TYellow');
    const d = c.module('dragon', 'Dragon', 'separate', [1, 0, 0]);
    const t = beast(d, { x: 2, y: 2, len: 10, wid: 4, legXs: [3, 9], legH: 2, f: 'Red', bodyH: 2 });
    d.box(0, 3, t - 1, 4, 2, 1, 'Red');
    d.box(3, 0, t, 6, 8, 1, 'Orange');
    d.box(9, 2, t, 4, 4, 2, 'Red');
    d.paint(12, 2, t + 1, 1, 1, 1, 'Yellow').paint(12, 5, t + 1, 1, 1, 1, 'Yellow');
  }),

  model({
    id: 'b100-treehouse', name: 'Treehouse', category: 'adventure', size: 'medium', difficulty: 'medium', who: 'together',
    blurb: 'A brown tree trunk with yellow climbing rungs on a patch of grass, spreading out into a tan and orange platform with a blue hut on top, a door and a green leafy roof that lifts off.',
    play: ['Climb up to the secret den', 'Lift the roof off to play inside'], fixed: ['The door is an opening.'],
  }, (c) => {
    const m = c.module('tree', 'Tree and hut', 'main');
    m.box(0, 0, 0, 12, 12, 2, 'Green');
    m.box(4, 4, 2, 4, 4, 7, 'Brown');
    for (const z of [3, 5, 7]) m.box(5, 3, z, 1, 2, 1, 'Yellow');
    m.box(3, 3, 9, 6, 6, 1, 'Brown');
    m.box(2, 2, 10, 8, 8, 1, 'Tan');
    m.box(1, 1, 11, 10, 10, 1, 'Orange');
    m.walls(2, 3, 12, 8, 6, 5, 2, 'Blue');
    m.door('den-door', 5, 3, 12, 2, 4, 'x', 2, { label: 'Den door' });
    m.room('den', 4, 5, 12, 4, 2, 4, 'den-door', 'Den');
    const roof = c.module('roof', 'Leafy roof', 'liftoff', [2, 3, 17]);
    roof.gable(0, 0, 0, 8, 6, 'Green', 'x');
  }),
];
