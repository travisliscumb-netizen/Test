// Dinosaurs. Display models. Four-legged ones stand on 2×2 legs under a
// belly frame (see beast() in the kit); two-legged ones on 4-stud legs under
// a hip block, with the tail rising in 2-stud steps.

import { model, beast } from '../kit.js';

export const DINOSAURS = [
  model({
    id: 'b100-t-rex', name: 'T. rex', category: 'dinosaurs', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A green T. rex on two strong legs, with its tail held up behind it, tiny arms and an open mouth full of white teeth.',
    play: ['Stands on its own two feet'], fixed: ['The jaw is fixed open.'],
  }, (c) => {
    const m = c.module('rex', 'T. rex', 'main');
    for (const y of [0, 4]) { m.box(8, y, 0, 6, 2, 1, 'Green'); m.box(9, y, 1, 4, 2, 4, 'Green'); m.box(7, y, 5, 8, 2, 1, 'Green'); }
    m.box(5, 1, 6, 12, 4, 3, 'Green');
    m.box(3, 2, 7, 2, 2, 2, 'Green').box(1, 2, 8, 2, 2, 2, 'Green');
    m.box(15, 0, 7, 2, 1, 2, 'Green').box(15, 5, 7, 2, 1, 2, 'Green');
    m.box(13, 1, 9, 6, 4, 1, 'Green');
    m.box(15, 1, 10, 6, 4, 1, 'Green');
    m.box(15, 1, 11, 4, 4, 1, 'Green');
    m.cell(20, 1, 11, 'White').cell(20, 4, 11, 'White');
    m.box(15, 1, 12, 6, 4, 1, 'Green');
    m.box(15, 1, 13, 4, 4, 1, 'Green');
    m.paint(17, 1, 12, 1, 1, 1, 'Yellow').paint(17, 4, 12, 1, 1, 1, 'Yellow');
  }),

  model({
    id: 'b100-triceratops', name: 'Triceratops', category: 'dinosaurs', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A chunky blue plant-eater on four legs, with a wide yellow neck frill, three white horns and a short tail.',
    play: ['Lock horns with the T. rex'], fixed: [],
  }, (c) => {
    const m = c.module('tri', 'Triceratops', 'main');
    const top = beast(m, { x: 0, len: 12, wid: 6, legXs: [2, 8], legH: 3, f: 'Blue', bodyH: 2 });
    m.box(2, 1, top, 8, 4, 1, 'Blue');
    m.box(12, 1, 4, 2, 4, 2, 'Blue').box(14, 1, 5, 2, 4, 1, 'Blue');
    m.box(10, 0, 6, 2, 6, 2, 'Yellow');
    m.box(14, 2, 6, 2, 2, 1, 'White');
    m.cell(12, 1, 6, 'White').cell(12, 4, 6, 'White');
    m.cell(13, 1, 6, 'Black').cell(13, 4, 6, 'Black');
  }),

  model({
    id: 'b100-stegosaurus', name: 'Stegosaurus', category: 'dinosaurs', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A green stegosaurus with a row of tall orange plates down its back, a small head low to the ground and a tail that sweeps down to the floor.',
    play: ['Count the plates on its back'], fixed: [],
  }, (c) => {
    const m = c.module('steg', 'Stegosaurus', 'main');
    const top = beast(m, { x: 2, len: 12, wid: 6, legXs: [4, 10], legH: 3, f: 'Green', bodyH: 2 });
    m.box(3, 1, top, 10, 4, 1, 'Green');
    m.box(14, 2, 0, 2, 2, 5, 'Green').box(16, 2, 0, 1, 2, 1, 'Green');
    m.box(0, 2, 4, 2, 2, 1, 'Green').box(0, 2, 0, 2, 2, 4, 'Green');
    for (const [x, h] of [[4, 2], [7, 3], [10, 2]]) m.box(x, 2, top + 1, 2, 2, h, 'Orange');
  }),

  model({
    id: 'b100-dino-egg', name: 'Hatching dinosaur egg', category: 'dinosaurs', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A big white egg with its top cracked off and a little green dinosaur head peeking out.',
    play: ['Put the cracked-off top back on'], fixed: [],
  }, (c) => {
    const m = c.module('egg', 'Egg', 'main');
    m.box(1, 1, 0, 4, 4, 1, 'White');
    m.box(0, 0, 1, 6, 6, 1, 'White');
    m.walls(0, 0, 2, 6, 6, 1, 1, 'White');
    m.box(2, 2, 2, 2, 2, 2, 'Green');
    m.box(2, 1, 4, 2, 3, 1, 'Green');
    m.cell(2, 1, 5, 'Black').cell(3, 1, 5, 'Black');
    const top = c.module('shell', 'Cracked-off shell top', 'separate', [7, 1, 0]);
    top.box(0, 0, 0, 4, 4, 1, 'White').box(1, 1, 1, 2, 2, 1, 'White');
  }),

  model({
    id: 'b100-ankylosaurus', name: 'Ankylosaurus', category: 'dinosaurs', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A low, wide armoured dinosaur in grey and brown, with a knobbly back and a heavy club on the end of its tail.',
    play: ['Swing the club tail'], fixed: ['The tail does not move.'],
  }, (c) => {
    const m = c.module('anky', 'Ankylosaurus', 'main');
    const top = beast(m, { x: 3, len: 12, wid: 6, legXs: [5, 11], legH: 2, f: 'Grey', bodyH: 1 });
    m.box(15, 1, 0, 3, 4, 4, 'Grey');
    m.cell(17, 1, 3, 'Black').cell(17, 4, 3, 'Black');
    m.box(0, 1, 0, 3, 4, 3, 'Grey').box(1, 2, 3, 2, 2, 1, 'Grey');
    m.box(1, 0, top, 16, 6, 1, 'Brown');
    for (const x of [4, 8, 12]) m.box(x, 1, top + 1, 2, 4, 1, 'Grey');
  }),

  model({
    id: 'b100-spinosaurus', name: 'Spinosaurus', category: 'dinosaurs', size: 'quick', difficulty: 'medium', who: 'solo',
    blurb: 'A long grey dinosaur with a tall red sail along its back, a crocodile snout and a long tail.',
    play: ['Splash through the river'], fixed: [],
  }, (c) => {
    const m = c.module('spino', 'Spinosaurus', 'main');
    for (const y of [0, 4]) { m.box(9, y, 0, 6, 2, 1, 'Grey'); m.box(10, y, 1, 4, 2, 4, 'Grey'); m.box(9, y, 5, 6, 2, 1, 'Grey'); }
    m.box(7, 1, 6, 12, 4, 2, 'Grey');
    m.box(5, 2, 7, 2, 2, 2, 'Grey').box(3, 2, 8, 2, 2, 2, 'Grey').box(1, 2, 9, 2, 2, 1, 'Grey');
    m.box(16, 1, 8, 4, 4, 1, 'Grey').box(18, 2, 9, 4, 2, 1, 'Grey');
    m.box(8, 2, 8, 9, 2, 1, 'Red').box(9, 2, 9, 7, 2, 1, 'Red').box(10, 2, 10, 5, 2, 1, 'Red').box(11, 2, 11, 3, 2, 1, 'Red');
    m.paint(17, 1, 8, 1, 1, 1, 'Yellow').paint(17, 4, 8, 1, 1, 1, 'Yellow');
  }),

  model({
    id: 'b100-pterodactyl', name: 'Pterodactyl on a rock', category: 'dinosaurs', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A flying reptile with wide orange wings swept up in a V, perched on top of a grey rock, with a yellow beak and a red crest.',
    play: ['Lift it off the rock and make it fly'], fixed: [],
  }, (c) => {
    const rock = c.module('rock', 'Rock', 'main');
    rock.box(0, 0, 0, 10, 6, 1, 'Grey').box(1, 1, 1, 8, 4, 2, 'Grey').box(3, 1, 3, 4, 4, 1, 'Grey');
    const p = c.module('ptero', 'Pterodactyl', 'separate', [-1, -1, 4]);
    p.box(6, 0, 0, 2, 8, 1, 'Orange');
    p.box(6, 8, 0, 2, 2, 1, 'Yellow');
    p.box(5, 1, 1, 4, 6, 1, 'Orange').box(6, 7, 1, 2, 2, 1, 'Orange');
    p.box(3, 2, 2, 8, 4, 1, 'Orange');
    p.box(1, 3, 3, 12, 2, 1, 'Orange');
    p.box(6, 7, 2, 2, 2, 1, 'Red');
  }),
  model({
    id: 'b100-dino-park-gate', name: 'Dinosaur park gate', category: 'dinosaurs', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A huge grey park entrance with two tall towers under green leafy caps, flaming torches on top, a wide gateway with a red beam and a yellow sign above it, and grey fences with green tops on both sides. A jeep can drive right through.',
    play: ['Drive through the gate into the park', 'Keep the dinosaurs inside'], fixed: ['The gateway is open: there are no gate doors.', 'The torch flames are coloured bricks.'],
  }, (c) => {
    const m = c.module('gate', 'Gate', 'main');
    for (const x of [8, 22]) {
      m.walls(x, 0, 0, 6, 6, 14, 2, 'Grey');
      m.box(x, 0, 14, 6, 6, 1, 'Green').box(x + 1, 1, 15, 4, 4, 1, 'Green').box(x + 2, 2, 16, 2, 2, 1, 'Orange').box(x + 2, 2, 17, 2, 2, 1, 'TYellow');
    }
    m.box(12, 2, 0, 12, 2, 12, 'Grey');
    m.door('gateway', 14, 2, 0, 8, 8, 'x', 2, { lf: 'Red', label: 'Gateway' });
    m.walk('drive', 14, 2, 0, 8, 2, 8, 'Drive-through');
    m.box(13, 2, 12, 10, 2, 2, 'Yellow');
    m.paint(15, 2, 13, 6, 1, 1, 'Red');
    m.box(0, 2, 0, 9, 2, 2, 'Grey').box(27, 2, 0, 9, 2, 2, 'Grey');
    m.box(0, 2, 2, 8, 2, 1, 'Green').box(28, 2, 2, 8, 2, 1, 'Green');
  }),

  model({
    id: 'b100-brachiosaurus', name: 'Brachiosaurus', category: 'dinosaurs', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A tall green long-necked dinosaur on four sturdy legs, its neck stepping up and forward to a small head, with a tail sticking out behind.',
    play: ['Reach the tallest treetops'], fixed: [],
  }, (c) => {
    const m = c.module('brachio', 'Brachiosaurus', 'main');
    const top = beast(m, { x: 4, len: 10, wid: 6, legXs: [5, 11], legH: 5, f: 'Green', bodyH: 3 });
    m.box(2, 2, 7, 2, 2, 1, 'Green').box(0, 2, 8, 4, 2, 1, 'Green');
    for (let k = 0; k < 4; k++) m.box(12 + k, 2, top + 2 * k, 2, 2, 2, 'Green');
    m.box(15, 2, top + 8, 4, 2, 1, 'Green').box(16, 2, top + 9, 2, 2, 1, 'Green');
    m.paint(17, 2, top + 9, 1, 2, 1, 'Black');
  }),
];
