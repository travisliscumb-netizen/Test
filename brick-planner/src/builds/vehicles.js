// Vehicles. Every vehicle runs along x with its front at the high-x end.
// Layer 0 is the chassis; wheels are not bricks, so each axle is recorded on
// the shape (`addWheel`) and counted as one wheel set from your inventory:
// one axle with a wheel on each end, clipped under the chassis (for example
// a 2 × 2 wheel-holder plate with two wheels). The viewer lifts the model
// onto its wheels.

import { Shape, clampInt, ladderOf, circleRing, cone, ringCells } from '../geometry.js';

/** Closed cabin over x in [c0, c1): glass ring with corner pillars, then a roof. */
function cabin(s, c0, c1, W, z, role, { courses = 1, roof = true } = {}) {
  for (let k = 0; k < courses; k++) {
    s.ring(c0, 0, c1 - c0, W, 1, z + k, k === 0 ? 'glass' : role);
    for (const [x, y] of [[c0, 0], [c1 - 1, 0], [c0, W - 1], [c1 - 1, W - 1]]) s.paint(x, y, z + k, role);
  }
  if (roof) s.rect(c0, 0, c1 - c0, W, z + courses, role);
  return z + courses + (roof ? 1 : 0);
}

function lights(s, L, W, z) {
  s.paint(L - 1, 0, z, 'light'); s.paint(L - 1, W - 1, z, 'light');
  s.paint(0, 0, z, 'stripe'); s.paint(0, W - 1, z, 'stripe');
}

const CAR_STYLES = [
  ['hatchback', 'Hatchback'], ['sedan', 'Sedan'], ['pickup', 'Pickup'], ['van', 'Van'], ['race', 'Race car'], ['convertible', 'Convertible'],
];

export const VEHICLE_BUILDS = [
  {
    id: 'car',
    name: 'Car',
    group: 'vehicles',
    wheeled: true,
    blurb: 'A car on two wheel sets: hatchback, sedan, pickup, van, race car or convertible. Clear bricks make the windows.',
    params: [
      { key: 'style', label: 'Body', type: 'select', options: CAR_STYLES, default: 'hatchback' },
      { key: 'length', label: 'Length (studs)', type: 'int', min: 8, max: 16, default: 10 },
      { key: 'width', label: 'Width (studs)', type: 'select', options: [[4, '4 studs'], [6, '6 studs']], default: 4 },
    ],
    build(p) {
      const L = clampInt(p.length, 8, 16), W = Number(p.width) === 6 ? 6 : 4;
      const style = CAR_STYLES.some(([k]) => k === p.style) ? p.style : 'hatchback';
      const s = new Shape(L, W);
      s.rect(0, 0, L, W, 0, 'chassis');
      s.rect(0, 0, L, W, 1, 'body');
      lights(s, L, W, 1);
      if (style === 'hatchback') cabin(s, 0, L - 3, W, 2, 'body');
      else if (style === 'sedan') cabin(s, 2, L - 3, W, 2, 'body');
      else if (style === 'van') cabin(s, 0, L - 2, W, 2, 'body', { courses: 2 });
      else if (style === 'pickup') {
        const c0 = L - 6;
        cabin(s, c0, L - 3, W, 2, 'body');
        for (let x = 0; x < c0; x++) { s.add(x, 0, 2, 'body'); s.add(x, W - 1, 2, 'body'); }
        for (let y = 0; y < W; y++) s.add(0, y, 2, 'body');
      } else if (style === 'race') {
        const mid = Math.floor(W / 2) - 1;
        for (let x = 0; x < L; x++) for (let y = mid; y < mid + 2; y++) s.paint(x, y, 1, 'stripe');
        const c1 = Math.floor(L / 2) + 2;
        for (let y = 1; y < W - 1; y++) s.add(c1, y, 2, 'glass');
        s.add(c1 - 3, 1, 2, 'seat'); s.add(c1 - 3, W - 2, 2, 'seat');
        s.add(0, 1, 2, 'body'); s.add(0, W - 2, 2, 'body');
        for (let y = 0; y < W; y++) s.add(0, y, 3, 'stripe');
      } else { // convertible: low sides, windscreen, seats
        const c0 = 2, c1 = L - 3;
        for (let x = c0; x < c1; x++) { s.add(x, 0, 2, 'body'); s.add(x, W - 1, 2, 'body'); }
        for (let y = 1; y < W - 1; y++) { s.add(c1 - 1, y, 2, 'glass'); s.add(c1 - 1, y, 3, 'glass'); s.add(c0, y, 2, 'seat'); s.add(c0 + 2, y, 2, 'seat'); }
        s.add(c1 - 1, 0, 3, 'body'); s.add(c1 - 1, W - 1, 3, 'body');
        for (let y = 0; y < W; y++) s.add(c1 - 1, y, 4, 'body');
      }
      s.addWheel(1, 0, W);
      s.addWheel(L - 3, 0, W);
      return s;
    },
    metrics(p) { return { footprint: [clampInt(p.length, 8, 16), Number(p.width) === 6 ? 6 : 4], interior: [0, 0] }; },
    ladder(p) { return ladderOf(p, 'length', 8, 16); },
  },
  {
    id: 'truck',
    name: 'Truck',
    group: 'vehicles',
    wheeled: true,
    blurb: 'A cab with a box van, flatbed or tanker behind it. Long trucks get a second rear axle.',
    params: [
      { key: 'cargo', label: 'Cargo', type: 'select', options: [['box', 'Box van'], ['flatbed', 'Flatbed'], ['tanker', 'Tanker']], default: 'box' },
      { key: 'length', label: 'Length (studs)', type: 'int', min: 12, max: 24, default: 16 },
    ],
    build(p) {
      const L = clampInt(p.length, 12, 24), W = 6;
      const s = new Shape(L, W);
      // Two chassis courses lock together, so the cab and the cargo, which
      // are different colours, are held by one frame.
      s.rect(0, 0, L, W, 0, 'chassis');
      s.rect(0, 0, L, W, 1, 'chassis');
      s.paint(L - 1, 0, 1, 'light'); s.paint(L - 1, W - 1, 1, 'light');
      // Cab: 4 long at the front.
      const cx = L - 4;
      s.rect(cx, 0, 4, W, 2, 'body');
      for (let y = 1; y < W - 1; y++) s.paint(L - 1, y, 2, 'metal');
      cabin(s, cx, L, W, 3, 'body');
      const end = L - 5; // cargo runs over x in [0, end)
      if (p.cargo === 'flatbed') {
        s.rect(0, 0, end, W, 2, 'slab');
        for (const [x, y] of [[0, 0], [0, W - 1], [end - 1, 0], [end - 1, W - 1]]) { s.add(x, y, 3, 'body2'); s.add(x, y, 4, 'body2'); }
        s.rect(2, 1, Math.min(4, end - 4), W - 2, 3, 'crate');
      } else if (p.cargo === 'tanker') {
        s.ring(0, 1, end, W - 2, 1, 2, 'trim');
        s.ring(0, 0, end, W, 2, 3, 'trim');
        s.rect(0, 1, end, W - 2, 4, 'trim');
        for (let y = 1; y < W - 1; y++) s.paint(Math.floor(end / 2), y, 4, 'stripe');
      } else {
        for (let z = 2; z < 6; z++) s.ring(0, 0, end, W, 1, z, z === 3 ? 'trim' : 'body2');
        s.rect(0, 0, end, W, 6, 'body2');
      }
      s.addWheel(1, 0, W);
      if (L >= 16) s.addWheel(4, 0, W);
      s.addWheel(L - 3, 0, W);
      return s;
    },
    metrics(p) { return { footprint: [clampInt(p.length, 12, 24), 6], interior: [0, 0] }; },
    ladder(p) { return ladderOf(p, 'length', 12, 24); },
  },
  {
    id: 'firetruck',
    name: 'Fire engine',
    group: 'vehicles',
    wheeled: true,
    blurb: 'A red fire engine with an equipment body, a white stripe, a light bar and a ladder on top.',
    params: [
      { key: 'length', label: 'Length (studs)', type: 'int', min: 14, max: 24, default: 18 },
    ],
    build(p) {
      const L = clampInt(p.length, 14, 24), W = 6;
      const s = new Shape(L, W);
      s.rect(0, 0, L, W, 0, 'chassis');
      s.rect(0, 0, L, W, 1, 'body');
      s.paint(L - 1, 0, 1, 'light'); s.paint(L - 1, W - 1, 1, 'light');
      for (let y = 1; y < W - 1; y++) s.paint(L - 1, y, 1, 'metal');
      const cx = L - 5;
      s.ring(cx, 0, 5, W, 1, 2, 'trim');
      cabin(s, cx, L, W, 3, 'body');
      s.add(L - 3, 1, 5, 'light'); s.add(L - 3, W - 2, 5, 'body2');
      // Equipment body behind the cab, then the ladder.
      const end = cx - 1;
      for (let z = 2; z < 5; z++) s.ring(0, 0, end, W, 1, z, z === 2 ? 'trim' : 'body');
      s.rect(0, 0, end, W, 5, 'body');
      for (let x = 1; x < end - 1; x++) {
        s.add(x, 1, 6, 'metal'); s.add(x, W - 2, 6, 'metal');
        if (x % 2 === 1) for (let y = 2; y < W - 2; y++) s.add(x, y, 6, 'metal');
      }
      s.addWheel(2, 0, W);
      if (L >= 18) s.addWheel(5, 0, W);
      s.addWheel(L - 4, 0, W);
      return s;
    },
    metrics(p) { return { footprint: [clampInt(p.length, 14, 24), 6], interior: [0, 0] }; },
    ladder(p) { return ladderOf(p, 'length', 14, 24); },
  },
  {
    id: 'bus',
    name: 'Bus',
    group: 'vehicles',
    wheeled: true,
    blurb: 'A city bus or a double-decker: bands of windows, a side door and a destination sign.',
    params: [
      { key: 'length', label: 'Length (studs)', type: 'int', min: 16, max: 32, default: 20 },
      { key: 'decks', label: 'Decks', type: 'int', min: 1, max: 2, default: 1 },
    ],
    build(p) {
      const L = clampInt(p.length, 16, 32), decks = clampInt(p.decks, 1, 2), W = 6;
      const s = new Shape(L, W);
      s.rect(0, 0, L, W, 0, 'chassis');
      s.rect(0, 0, L, W, 1, 'body3');
      lights(s, L, W, 1);
      let z = 2;
      for (let k = 0; k < decks; k++) {
        for (let c = 0; c < 3; c++, z++) {
          s.ring(0, 0, L, W, 1, z, 'body3');
          if (c === 2) continue;
          for (let x = 1; x < L - 1; x++) if (x % 4 !== 0) { s.paint(x, 0, z, 'glass'); s.paint(x, W - 1, z, 'glass'); }
          for (let y = 1; y < W - 1; y++) { s.paint(L - 1, y, z, 'glass'); s.paint(0, y, z, 'glass'); }
        }
      }
      for (let y = 1; y < W - 1; y++) s.paint(L - 1, y, z - 1, 'sign');
      s.rect(0, 0, L, W, z, 'body3');
      for (let zz = 2; zz < 4; zz++) for (let x = L - 4; x < L - 2; x++) s.remove(x, 0, zz); // door, on the side facing the viewer
      s.addWheel(2, 0, W);
      if (L >= 24) s.addWheel(5, 0, W);
      s.addWheel(L - 5, 0, W);
      return s;
    },
    metrics(p) { return { footprint: [clampInt(p.length, 16, 32), 6], interior: [0, 0] }; },
    ladder(p) { return ladderOf(p, 'length', 16, 32); },
  },
  {
    id: 'tractor',
    name: 'Tractor',
    group: 'vehicles',
    wheeled: true,
    blurb: 'A farm tractor: long bonnet with an exhaust stack, an open cab on four posts and a roof.',
    params: [
      { key: 'length', label: 'Length (studs)', type: 'int', min: 8, max: 12, default: 9 },
    ],
    build(p) {
      const L = clampInt(p.length, 8, 12), W = 4;
      const s = new Shape(L, W);
      s.rect(0, 0, L, W, 0, 'chassis');
      s.rect(0, 0, L, W, 1, 'body4');
      s.paint(L - 1, 1, 1, 'metal'); s.paint(L - 1, 2, 1, 'metal');
      s.rect(4, 1, L - 4, 2, 2, 'body4');
      for (let z = 3; z < 6; z++) s.add(L - 3, 1, z, 'metal');
      s.add(1, 1, 2, 'seat'); s.add(1, 2, 2, 'seat');
      for (const [x, y] of [[0, 0], [0, 3], [3, 0], [3, 3]]) { s.add(x, y, 2, 'metal'); s.add(x, y, 3, 'metal'); }
      s.rect(0, 0, 4, 4, 4, 'body4');
      s.addWheel(1, 0, W);
      s.addWheel(L - 3, 0, W);
      return s;
    },
    metrics(p) { return { footprint: [clampInt(p.length, 8, 12), 4], interior: [0, 0] }; },
    ladder(p) { return ladderOf(p, 'length', 8, 12); },
  },
  {
    id: 'train',
    name: 'Steam train',
    group: 'vehicles',
    wheeled: true,
    blurb: 'A steam locomotive: round-topped boiler, chimney and dome, and a cab with windows.',
    params: [
      { key: 'length', label: 'Length (studs)', type: 'int', min: 12, max: 20, default: 14 },
    ],
    build(p) {
      const L = clampInt(p.length, 12, 20), W = 4;
      const s = new Shape(L, W);
      s.rect(0, 0, L, W, 0, 'chassis');
      // Boiler: two full courses and a narrower top, so it reads as round.
      s.rect(5, 0, L - 5, W, 1, 'boiler');
      s.rect(5, 0, L - 5, W, 2, 'boiler');
      s.rect(5, 1, L - 5, 2, 3, 'boiler');
      s.paint(L - 1, 1, 3, 'light');
      s.rect(L - 3, 1, 2, 2, 4, 'metal'); s.rect(L - 3, 1, 2, 2, 5, 'metal');
      s.rect(7, 1, 2, 2, 4, 'light');
      // Cab.
      for (let z = 1; z < 5; z++) s.ring(0, 0, 5, W, 1, z, 'body');
      for (const x of [2, 3]) { s.paint(x, 0, 3, 'glass'); s.paint(x, W - 1, 3, 'glass'); }
      s.paint(0, 1, 3, 'glass'); s.paint(0, 2, 3, 'glass');
      s.rect(0, 0, 5, W, 5, 'roof');
      const axles = [1, Math.floor(L / 2) - 1, L - 4];
      for (let i = 0; i < axles.length; i++) if (i === 0 || axles[i] - axles[i - 1] >= 3) s.addWheel(axles[i], 0, W);
      return s;
    },
    metrics(p) { return { footprint: [clampInt(p.length, 12, 20), 4], interior: [0, 0] }; },
    ladder(p) { return ladderOf(p, 'length', 12, 20); },
  },
  {
    id: 'plane',
    name: 'Plane',
    group: 'vehicles',
    wheeled: true,
    blurb: 'A propeller plane or a jet with swept wings, a cockpit canopy, a tail fin and landing gear.',
    params: [
      { key: 'length', label: 'Length (studs)', type: 'int', min: 14, max: 24, default: 16 },
      { key: 'span', label: 'Wingspan (studs)', type: 'int', min: 12, max: 28, default: 20 },
      { key: 'wings', label: 'Wings', type: 'select', options: [['straight', 'Straight'], ['swept', 'Swept (jet)']], default: 'straight' },
    ],
    build(p) {
      const L = clampInt(p.length, 14, 24), S = clampInt(p.span, 12, 28) & ~1;
      const s = new Shape(L, S);
      const c = S / 2, f0 = c - 2, f1 = c + 2; // fuselage y in [f0, f1)
      const wx = Math.floor(L * 0.45), swept = p.wings === 'swept';
      const wingAt = (x, y) => {
        const out = y < f0 ? f0 - y : y >= f1 ? y - f1 + 1 : 0;
        const back = swept ? Math.floor(out / 2) : 0;
        return x >= wx - back && x < wx - back + 4;
      };
      const tailAt = (x, y) => x < 3 && Math.abs(y + 0.5 - c) < 4;
      for (let z = 0; z < 2; z++) {
        for (let x = 0; x < L; x++) for (let y = f0; y < f1; y++) {
          if (x === L - 1 && z === 1 && (y === f0 || y === f1 - 1)) continue; // rounded nose
          s.add(x, y, z, x === L - 1 && z === 1 ? 'metal' : 'body'); // spinner sits on the nose
        }
        for (let y = 0; y < S; y++) for (let x = 0; x < L; x++) {
          const inFuse = y >= f0 && y < f1;
          if (wingAt(x, y) && (z === 1 || !inFuse)) s.add(x, y, z, 'body2');
          if (tailAt(x, y) && (z === 1 || !inFuse)) s.add(x, y, z, 'body2');
        }
      }
      for (let x = 1; x < L - 1; x++) for (let y = f0; y < f1; y++) s.add(x, y, 2, x >= L - 5 && x <= L - 3 && y > f0 && y < f1 - 1 ? 'glass' : 'body');
      for (let k = 0; k < 3; k++) for (let x = 0; x < 3 - k; x++) for (let y = c - 1; y < c + 1; y++) s.add(x, y, 3 + k, 'body2');
      s.addWheel(wx + 1, f0, 4);
      s.addWheel(L - 4, f0, 4);
      return s;
    },
    metrics(p) { return { footprint: [clampInt(p.length, 14, 24), clampInt(p.span, 12, 28) & ~1], interior: [0, 0] }; },
    ladder(p) { return ladderOf(p, 'length', 14, 24).map((q) => ({ ...q, span: Math.max(12, (Math.round(q.length * 1.25)) & ~1) })); },
  },
  {
    id: 'boat',
    name: 'Boat',
    group: 'vehicles',
    blurb: 'A hull that widens as it rises to a pointed bow, a deck with a white rail, and a cabin or a sail.',
    params: [
      { key: 'length', label: 'Length (studs)', type: 'int', min: 12, max: 32, default: 16 },
      { key: 'width', label: 'Beam (studs)', type: 'int', min: 6, max: 12, default: 8 },
      { key: 'top', label: 'On deck', type: 'select', options: [['cabin', 'Cabin'], ['sail', 'Mast and sail'], ['none', 'Nothing']], default: 'cabin' },
    ],
    build(p) {
      const L = clampInt(p.length, 12, 32), W = clampInt(p.width, 6, 12) & ~1;
      const s = new Shape(L, W);
      // Outline of layer k (0 keel .. 2 deck), shrunk inwards by `inset` more
      // studs. Each layer is one stud wider each side than the one below. The
      // pointed bow is the same V on every layer, so bow cells always have hull
      // underneath (a V that also grew forward would leave cells no brick can hold).
      const inside = (x, y, k, inset = 0) => {
        const shrink = 2 - k + inset;
        const off = Math.abs(y + 0.5 - W / 2);
        return x >= shrink && x < L - inset && off <= W / 2 - shrink - 0.5 + 0.01 && off <= (L - 1 - inset - x) + 0.5 + 0.01;
      };
      for (let y = 0; y < W; y++) for (let x = 0; x < L; x++) {
        if (inside(x, y, 0)) s.add(x, y, 0, 'hull');
        if (inside(x, y, 1) && !inside(x, y, 1, 2)) s.add(x, y, 1, 'hull');
        if (inside(x, y, 2)) s.add(x, y, 2, 'deck');
        if (inside(x, y, 2) && !inside(x, y, 2, 1)) s.add(x, y, 3, 'trim'); // gunwale round the deck edge
      }
      const mid = Math.floor(L / 2) - 2;
      if (p.top === 'cabin') {
        const cl = Math.min(6, L - 8);
        for (let z = 3; z < 5; z++) s.ring(mid - 1, 1, cl, W - 2, 1, z, 'wall');
        for (let x = mid; x < mid + cl - 2; x++) { s.paint(x, 1, 4, 'glass'); s.paint(x, W - 2, 4, 'glass'); }
        s.rect(mid - 1, 1, cl, W - 2, 5, 'roof');
      } else if (p.top === 'sail') {
        const mx = mid + 2, my = W / 2 - 1, M = Math.min(12, Math.floor(L / 2) + 2);
        for (let z = 3; z < 3 + M; z++) s.add(mx, my, z, 'timber');
        for (let z = 3; z < 3 + M - 2; z++) {
          const len = Math.max(1, Math.round((M - 2 - (z - 3)) * (mx - 2) / (M - 2)));
          for (let x = mx - len; x < mx; x++) s.add(x, my, z, 'sail');
        }
      }
      return s;
    },
    metrics(p) { return { footprint: [clampInt(p.length, 12, 32), clampInt(p.width, 6, 12) & ~1], interior: [0, 0] }; },
    ladder(p) { return ladderOf(p, 'length', 12, 32); },
  },
  {
    id: 'rocket',
    name: 'Rocket',
    group: 'vehicles',
    blurb: 'A round rocket standing on four fins, with portholes, red bands and a nose cone.',
    params: [
      { key: 'diameter', label: 'Diameter (studs)', type: 'select', options: [[6, '6 studs'], [8, '8 studs']], default: 6 },
      { key: 'height', label: 'Body height (bricks)', type: 'int', min: 8, max: 40, default: 16 },
    ],
    build(p) {
      const D = Number(p.diameter) === 8 ? 8 : 6, H = clampInt(p.height, 8, 40);
      const N = D + 4, c = N / 2;
      const s = new Shape(N, N);
      const band = (z) => (z % 8 >= 6 ? 'stripe' : 'trim');
      for (let z = 0; z < H; z++) circleRing(s, c, c, D, 2, z, band(z));
      // Fins: 2 studs out for two courses, then 1 for two more. On odd courses
      // the fin takes the body's colour so body bricks run into it and hold it.
      for (let z = 0; z < 4; z++) {
        const out = z < 2 ? 2 : 1, role = z % 2 ? band(z) : 'stripe';
        for (let i = 0; i < out; i++) for (let j = c - 1; j < c + 1; j++) {
          s.add(c + D / 2 + i, j, z, role); s.add(c - D / 2 - 1 - i, j, z, role);
          s.add(j, c + D / 2 + i, z, role); s.add(j, c - D / 2 - 1 - i, z, role);
        }
      }
      // Portholes on the front (-y, facing the viewer).
      const front = ringCells(c, c, D).filter(([, y]) => y === Math.min(...ringCells(c, c, D).map((r) => r[1])));
      for (const z of [H - 4, H - 8]) if (z > 4) for (const [x, y] of front) s.paint(x, y, z, 'glass');
      cone(s, c, c, D, H, 'stripe');
      return s;
    },
    metrics(p) { const N = (Number(p.diameter) === 8 ? 8 : 6) + 4; return { footprint: [N, N], interior: [0, 0] }; },
    ladder(p) { return ladderOf(p, 'height', 8, 40); },
  },
];

