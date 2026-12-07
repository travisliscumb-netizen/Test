// Castles. Walls and towers share one colour so their bricks bond at every
// corner; battlements sit on top in a second colour.

import { model } from '../kit.js';

export const CASTLES = [
  model({
    id: 'b100-four-tower-castle', name: 'Four-tower castle', category: 'castles', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'A grey castle with a square tower on each corner joined by thick walls, a gateway in the front wall, a walkway behind the battlements and a courtyard in the middle with a white keep that lifts out.',
    play: ['March knights along the wall-walk', 'Hold the courtyard'],
    fixed: ['The gate is an open gateway: there is no door or portcullis part.', 'The keep is a solid block with no rooms inside.'],
  }, (c) => {
    const m = c.module('castle', 'Castle', 'main');
    const S = 20, T = 4, H = 6;
    for (const [x, y] of [[0, 0], [S - T, 0], [0, S - T], [S - T, S - T]]) {
      m.box(x, y, 0, T, T, H + 3, 'Grey');
      m.crenel(x, y, H + 3, T, T, 'Grey');
    }
    m.box(T, 0, 0, S - 2 * T, 2, H, 'Grey').box(T, S - 2, 0, S - 2 * T, 2, H, 'Grey');
    m.box(0, T, 0, 2, S - 2 * T, H, 'Grey').box(S - 2, T, 0, 2, S - 2 * T, H, 'Grey');
    for (const k of [T + 1, T + 5, T + 9]) {
      m.box(k, 0, H, 2, 1, 1, 'Grey').box(k, S - 1, H, 2, 1, 1, 'Grey');
      m.box(0, k, H, 1, 2, 1, 'Grey').box(S - 1, k, H, 1, 2, 1, 'Grey');
    }
    m.door('gate', 8, 0, 0, 4, 4, 'x', 2, { label: 'Gateway' });
    m.walk('walk-front', T, 1, H, S - 2 * T, 1, 3, 'Wall-walk (front)');
    m.walk('walk-back', T, S - 2, H, S - 2 * T, 1, 3, 'Wall-walk (back)');
    m.walk('walk-left', 1, T, H, 1, S - 2 * T, 3, 'Wall-walk (left)');
    m.walk('walk-right', S - 2, T, H, 1, S - 2 * T, 3, 'Wall-walk (right)');
    m.room('courtyard', T, 2, 0, S - 2 * T, 9, H, 'gate', 'Courtyard');
    const keep = c.module('keep', 'Keep (lifts out)', 'separate', [T + 2, 12, 0]);
    keep.box(0, 0, 0, 8, 5, 5, 'White').box(0, 0, 5, 8, 5, 1, 'Red').box(1, 1, 6, 6, 3, 1, 'Red').box(2, 2, 7, 4, 1, 1, 'Red');
    const flag = c.module('flag', 'Flag for a tower top', 'addon', [0, 0, H + 3]);
    flag.box(1, 1, 0, 2, 2, 1, 'Black').box(1, 1, 1, 1, 1, 2, 'Black').box(1, 1, 3, 2, 1, 2, 'Red');
  }),

  model({
    id: 'b100-siege-tower', name: 'Siege tower', category: 'castles', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A tall brown-and-tan siege tower on black block wheels, with an open front for climbing and a fighting platform on top behind a wall.',
    play: ['Roll it up to the castle walls'], fixed: ['The wheels are black bricks and do not turn.'],
  }, (c) => {
    const m = c.module('tower', 'Siege tower', 'main');
    for (const [x, y] of [[0, 0], [4, 0], [0, 4], [4, 4]]) m.box(x, y, 0, 2, 2, 1, 'Black');
    m.box(0, 0, 1, 6, 6, 1, 'Brown');
    m.walls(0, 0, 2, 6, 6, 7, 1, 'Grey');
    m.door('climb', 2, 0, 2, 2, 5, 'x', 1, { label: 'Climbing hole' });
    m.box(0, 0, 9, 6, 6, 1, 'Tan');
    m.walls(0, 0, 10, 6, 6, 2, 1, 'Grey');
    m.walk('platform', 1, 1, 10, 4, 4, 2, 'Fighting platform');
  }),

  model({
    id: 'b100-prison-tower', name: 'Round prison tower', category: 'castles', size: 'medium', difficulty: 'medium', who: 'solo',
    blurb: 'A round-cornered dark tower with a doorway, a barred-window slit and a red pointed roof that lifts off to put a prisoner inside.',
    play: ['Lock up the troublemakers', 'Lift the roof off to rescue them'], fixed: ['The doorway is an opening.'],
  }, (c) => {
    const m = c.module('tower', 'Tower', 'main');
    const cut = (z) => { for (const [x, y] of [[0, 0], [7, 0], [0, 7], [7, 7]]) m.clear(x, y, z, 1, 1, 1); };
    m.box(0, 0, 0, 8, 8, 1, 'Grey'); cut(0);
    for (let z = 1; z <= 9; z++) { m.walls(0, 0, z, 8, 8, 1, 2, 'Grey'); cut(z); }
    m.door('door', 3, 0, 1, 2, 4, 'x', 2, { label: 'Doorway' });
    m.window('slit', 6, 3, 5, 2, 2, 'y', 2);
    m.room('cell', 2, 2, 1, 4, 4, 6, 'door', 'Cell');
    const roof = c.module('roof', 'Pointed roof', 'liftoff', [0, 0, 10]);
    roof.box(1, 1, 0, 6, 6, 1, 'Red').box(2, 2, 1, 4, 4, 1, 'Red').box(3, 3, 2, 2, 2, 2, 'Red');
  }),

  model({
    id: 'b100-catapult', name: 'Catapult', category: 'castles', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A brown wooden catapult on black block wheels, with a long grey throwing arm across the top and a black stone loaded at the end.',
    play: ['Aim it at the castle'], fixed: ['The arm is fixed: it does not swing.'],
  }, (c) => {
    const m = c.module('catapult', 'Catapult', 'main');
    m.box(0, 0, 0, 2, 4, 1, 'Black').box(6, 0, 0, 2, 4, 1, 'Black');
    m.box(0, 0, 1, 8, 4, 1, 'Brown');
    m.box(4, 0, 2, 2, 4, 2, 'Brown');
    m.box(0, 1, 4, 8, 2, 1, 'Grey');
    m.box(0, 1, 5, 2, 2, 1, 'Black');
  }),

  model({
    id: 'b100-throne', name: 'King\'s throne', category: 'castles', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A golden-yellow throne with a tall back, arm rests and a red cushion, on a grey stone step.',
    play: ['Crown a king or queen'], fixed: [],
  }, (c) => {
    const m = c.module('throne', 'Throne', 'main');
    m.box(0, 0, 0, 8, 6, 1, 'Grey');
    m.box(1, 1, 1, 6, 4, 1, 'Yellow');
    m.box(2, 1, 2, 4, 3, 1, 'Red');
    m.box(1, 1, 2, 1, 4, 2, 'Yellow').box(6, 1, 2, 1, 4, 2, 'Yellow');
    m.box(2, 4, 2, 4, 1, 5, 'Yellow');
    m.box(3, 4, 7, 2, 1, 1, 'Red');
  }),

  model({
    id: 'b100-battering-ram', name: 'Battering ram', category: 'castles', size: 'quick', difficulty: 'easy', who: 'solo',
    blurb: 'A long brown log with a grey iron cap, sliding between brown side walls under a covered tan cart on black block wheels so the crew stay safe.',
    play: ['Knock on the castle gate'], fixed: ['The log is fixed and the wheels do not turn.'],
  }, (c) => {
    const m = c.module('ram', 'Battering ram', 'main');
    m.box(0, 0, 0, 2, 6, 1, 'Black').box(6, 0, 0, 2, 6, 1, 'Black');
    m.box(0, 0, 1, 8, 6, 1, 'Tan');
    m.box(0, 0, 2, 2, 6, 2, 'Brown').box(6, 0, 2, 2, 6, 2, 'Brown');
    m.box(-2, 2, 2, 12, 2, 1, 'Brown');
    m.box(-2, 2, 3, 2, 2, 1, 'Grey');
    m.box(0, 0, 4, 8, 6, 1, 'Tan');
  }),

  model({
    id: 'b100-joust-arena', name: 'Jousting tournament ground', category: 'castles', size: 'medium', difficulty: 'hard', who: 'together',
    blurb: 'A tournament ground with a long red-and-white jousting barrier on a strip of grass, a covered grey royal stand with a blue roof behind it, and two striped tents for the knights that stand on their own at each end.',
    play: ['Hold a joust down the barrier', 'The royal family watch from the stand'], fixed: [],
  }, (c) => {
    const m = c.module('ground', 'Barrier and stand', 'main');
    m.box(2, 6, 0, 24, 6, 1, 'Green');
    for (let x = 2; x < 26; x += 2) m.box(x, 6, 1, 2, 2, 1, x % 4 ? 'White' : 'Red');
    m.box(2, 6, 2, 24, 2, 1, 'Red');
    m.box(2, 8, 1, 24, 4, 1, 'Grey').box(2, 10, 2, 24, 2, 4, 'Grey');
    m.box(2, 8, 6, 24, 4, 1, 'Blue').box(4, 9, 7, 20, 2, 1, 'Yellow');
    const t1 = c.module('tent1', 'Red knight\'s tent', 'separate', [0, 0, 0]);
    const t2 = c.module('tent2', 'Blue knight\'s tent', 'separate', [23, 0, 0]);
    for (const [t, f] of [[t1, 'Red'], [t2, 'Blue']]) {
      t.box(0, 0, 0, 5, 4, 1, f).box(0, 0, 1, 5, 4, 1, 'White').box(1, 0, 2, 3, 4, 1, f).box(2, 0, 3, 1, 4, 1, 'White');
    }
  }),
  model({
    id: 'b100-gatehouse', name: 'Castle gatehouse', category: 'castles', size: 'big', difficulty: 'hard', who: 'together',
    blurb: 'Two tall square grey towers with red banners, joined by a gate passage with an archway at the front and back, a guard chamber with an arrow slit above the gate, battlements on top, and stubs of wall on both sides.',
    play: ['Guard the gate', 'Lower knights into the guard chamber'], fixed: ['The gateway is open: there is no portcullis.'],
  }, (c) => {
    const m = c.module('gatehouse', 'Gatehouse', 'main');
    for (const x of [6, 16]) {
      m.walls(x, 0, 0, 6, 6, 15, 2, 'Grey');
      m.crenel(x, 0, 15, 6, 6, 'Grey');
      m.paint(x + 2, 0, 8, 2, 1, 4, 'Red');
    }
    m.box(12, 0, 0, 4, 2, 11, 'Grey').box(12, 4, 0, 4, 2, 11, 'Grey');
    m.door('gate-front', 12, 0, 0, 4, 5, 'x', 2, { label: 'Front arch' });
    m.door('gate-back', 12, 4, 0, 4, 5, 'x', 2, { label: 'Back arch' });
    m.box(12, 0, 6, 4, 6, 1, 'Grey');
    m.window('slit', 13, 0, 7, 2, 2, 'x', 2, { label: 'Arrow slit' });
    m.room('chamber', 12, 2, 7, 4, 2, 4, null, 'Guard chamber');
    m.box(12, 0, 11, 4, 6, 1, 'Grey');
    m.crenel(12, 0, 12, 4, 6, 'Grey');
    m.box(0, 2, 0, 7, 2, 6, 'Grey').box(21, 2, 0, 7, 2, 6, 'Grey');
  }),
];
