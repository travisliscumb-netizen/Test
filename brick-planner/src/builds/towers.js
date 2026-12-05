// Towers: square and round towers, a lighthouse, a skyscraper with setbacks
// and a clock tower with a belfry.

import { Shape, clampInt, ladderOf, battlements, hipRoof, disc, circleRing, roundBattlements, cone, ringCells, flatRoof } from '../geometry.js';

/** Cut 1-wide, 2-tall slits through a round wall at the four compass points. */
function roundSlits(s, cx, cy, D, t, z) {
  const cells = ringCells(cx, cy, D);
  for (const target of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    let best = cells[0], bestD = Infinity;
    for (const c of cells) {
      const d = Math.abs(Math.atan2(Math.sin(c[2] - target), Math.cos(c[2] - target)));
      if (d < bestD) { best = c; bestD = d; }
    }
    const [x, y] = best;
    const sx = Math.round(Math.cos(target)), sy = Math.round(Math.sin(target));
    for (let dz = 0; dz < 2; dz++) for (let j = 0; j < t; j++) s.remove(x - sx * j, y - sy * j, z + dz);
  }
}

export const TOWER_BUILDS = [
  {
    id: 'tower',
    name: 'Square tower',
    group: 'towers',
    blurb: 'A hollow square tower with arrow slits and battlements or a pointed roof. A great way to stack a pile of one brick type high.',
    params: [
      { key: 'size', label: 'Size (studs)', type: 'int', min: 3, max: 24, default: 6 },
      { key: 'height', label: 'Height (bricks)', type: 'int', min: 2, max: 60, default: 12 },
      { key: 'thick', label: 'Wall thickness', type: 'select', options: [[1, '1 stud'], [2, '2 studs']], default: 2 },
      { key: 'top', label: 'Top', type: 'select', options: [['battlements', 'Battlements'], ['roof', 'Pointed roof'], ['none', 'Open']], default: 'battlements' },
      { key: 'windows', label: 'Arrow slits', type: 'bool', default: false },
    ],
    build(p) {
      const n = clampInt(p.size, 3, 24), H = clampInt(p.height, 2, 60), t = Math.min(clampInt(p.thick, 1, 2), Math.floor(n / 2));
      const s = new Shape(n, n);
      for (let z = 0; z < H; z++) s.ring(0, 0, n, n, t, z, 'stone');
      if (p.windows && n >= 4) {
        const m = Math.floor(n / 2);
        for (let z = 3; z + 2 < H; z += 5) for (let dz = 0; dz < 2; dz++) for (let j = 0; j < t; j++) {
          s.remove(m, j, z + dz); s.remove(m, n - 1 - j, z + dz); s.remove(j, m, z + dz); s.remove(n - 1 - j, m, z + dz);
        }
      }
      if (p.top === 'roof') hipRoof(s, 0, 0, n, n, H, 'roof');
      else if (p.top !== 'none') battlements(s, 0, 0, n, n, H, 'crenel');
      return s;
    },
    metrics(p) { const n = clampInt(p.size, 3, 24), t = clampInt(p.thick, 1, 2); return { footprint: [n, n], interior: [Math.max(0, n - 2 * t), Math.max(0, n - 2 * t)] }; },
    ladder(p) { return ladderOf(p, 'height', 2, 60); },
  },
  {
    id: 'roundtower',
    name: 'Round tower',
    group: 'towers',
    blurb: 'A round tower with slit windows, topped with battlements or a tall pointed roof (a wizard’s tower).',
    params: [
      { key: 'diameter', label: 'Diameter (studs)', type: 'int', min: 4, max: 16, default: 8 },
      { key: 'height', label: 'Height (bricks)', type: 'int', min: 3, max: 60, default: 14 },
      { key: 'thick', label: 'Wall thickness', type: 'select', options: [[1, '1 stud'], [2, '2 studs']], default: 2 },
      { key: 'top', label: 'Top', type: 'select', options: [['battlements', 'Battlements'], ['cone', 'Pointed roof'], ['tall', 'Tall wizard roof'], ['none', 'Open']], default: 'cone' },
      { key: 'windows', label: 'Slit windows', type: 'bool', default: true },
    ],
    build(p) {
      const D = clampInt(p.diameter, 4, 16), H = clampInt(p.height, 3, 60), t = Math.min(clampInt(p.thick, 1, 2), Math.floor(D / 3));
      const s = new Shape(D, D);
      const c = D / 2;
      for (let z = 0; z < H; z++) circleRing(s, c, c, D, t, z, 'stone');
      if (p.windows) for (let z = 3; z + 2 < H; z += 5) roundSlits(s, c, c, D, t, z);
      if (p.top === 'cone') cone(s, c, c, D, H, 'roof');
      else if (p.top === 'tall') cone(s, c, c, D, H, 'roof', 2);
      else if (p.top !== 'none') roundBattlements(s, c, c, D, H, 'crenel');
      return s;
    },
    metrics(p) { const D = clampInt(p.diameter, 4, 16), t = clampInt(p.thick, 1, 2); return { footprint: [D, D], interior: [Math.max(0, D - 2 * t), Math.max(0, D - 2 * t)] }; },
    ladder(p) { return ladderOf(p, 'height', 3, 60); },
  },
  {
    id: 'lighthouse',
    name: 'Lighthouse',
    group: 'towers',
    blurb: 'A striped tower that tapers as it rises, with a railed gallery, a glass lantern and a lamp.',
    params: [
      { key: 'diameter', label: 'Base diameter (studs)', type: 'int', min: 8, max: 14, default: 10 },
      { key: 'height', label: 'Tower height (bricks)', type: 'int', min: 9, max: 48, default: 18 },
      { key: 'stripe', label: 'Stripe every (bricks)', type: 'int', min: 1, max: 6, default: 3 },
    ],
    build(p) {
      const D0 = clampInt(p.diameter, 8, 14) & ~1, H = clampInt(p.height, 9, 48), band = clampInt(p.stripe, 1, 6);
      const s = new Shape(D0, D0);
      const c = D0 / 2;
      const steps = (D0 - 6) / 2;             // narrows by 2 studs this many times, down to 6
      const seg = Math.ceil(H / (steps + 1));
      let D = D0;
      for (let z = 0; z < H; z++) {
        D = Math.max(6, D0 - 2 * Math.floor(z / seg));
        circleRing(s, c, c, D, 2, z, Math.floor(z / band) % 2 ? 'stripe' : 'trim');
      }
      for (let z = 0; z < 3; z++) for (let x = c - 1; x < c + 1; x++) for (let y = 0; y < 2; y++) s.remove(x, y, z);
      // Gallery deck with a railing round its edge, the glass lantern and lamp
      // inside, and a cap. (A deck wider than the tower can't be laid on a
      // round wall: its diagonal edge cells have nothing to hold them.)
      disc(s, c, c, D, H, 'slab');
      roundBattlements(s, c, c, D, H + 1, 'metal');
      for (let z = H + 1; z < H + 3; z++) circleRing(s, c, c, D - 2, 1, z, 'glass');
      disc(s, c, c, D - 4, H + 1, 'light');
      cone(s, c, c, D - 2, H + 3, 'roof');
      return s;
    },
    metrics(p) { const D = clampInt(p.diameter, 8, 14) & ~1; return { footprint: [D, D], interior: [D - 4, D - 4] }; },
    ladder(p) { return ladderOf(p, 'height', 9, 48); },
  },
  {
    id: 'skyscraper',
    name: 'Skyscraper',
    group: 'towers',
    blurb: 'A glass tower that steps back as it climbs, with a floor slab at each setback and an antenna on top.',
    params: [
      { key: 'width', label: 'Width (studs)', type: 'int', min: 8, max: 16, default: 12 },
      { key: 'depth', label: 'Depth (studs)', type: 'int', min: 8, max: 16, default: 10 },
      { key: 'tiers', label: 'Setback tiers', type: 'int', min: 1, max: 3, default: 3 },
      { key: 'tierHeight', label: 'Tier height (bricks)', type: 'int', min: 3, max: 24, default: 9 },
      { key: 'glass', label: 'Clear-brick windows (off: open gaps)', type: 'bool', default: true },
    ],
    build(p) {
      const W = clampInt(p.width, 8, 16), Dp = clampInt(p.depth, 8, 16), th = clampInt(p.tierHeight, 3, 24);
      const tiers = Math.min(clampInt(p.tiers, 1, 3), Math.floor((Math.min(W, Dp) - 4) / 4) + 1);
      const s = new Shape(W, Dp);
      let z = 0, x0 = 0, y0 = 0, w = W, d = Dp;
      for (let i = 0; i < tiers; i++) {
        for (let c = 0; c < th; c++, z++) {
          s.ring(x0, y0, w, d, 1, z, 'wall');
          if (c % 3 !== 2) { // two courses of glass between mullions every 4 studs, then a spandrel course
            const pane = (x, y) => (p.glass ? s.paint(x, y, z, 'glass') : s.remove(x, y, z));
            for (let x = x0 + 1; x < x0 + w - 1; x++) if ((x - x0) % 4) for (const y of [y0, y0 + d - 1]) pane(x, y);
            for (let y = y0 + 1; y < y0 + d - 1; y++) if ((y - y0) % 4) for (const x of [x0, x0 + w - 1]) pane(x, y);
          }
        }
        z = flatRoof(s, x0, y0, w, d, z, 'slab') ;
        if (i < tiers - 1) { x0 += 2; y0 += 2; w -= 4; d -= 4; }
      }
      // Lobby door, then the roof parapet and antenna.
      const dx = Math.floor(W / 2) - 1;
      for (let zz = 0; zz < 2; zz++) for (let x = dx; x < dx + 2; x++) s.remove(x, 0, zz);
      s.ring(x0, y0, w, d, 1, z, 'trim');
      const ax = x0 + Math.floor(w / 2) - 1, ay = y0 + Math.floor(d / 2) - 1;
      s.rect(ax, ay, 2, 2, z, 'metal');
      s.rect(ax, ay, 2, 2, z + 1, 'metal');
      for (let k = 2; k < 6; k++) s.add(ax, ay, z + k, 'metal');
      return s;
    },
    metrics(p) { const W = clampInt(p.width, 8, 16), D = clampInt(p.depth, 8, 16); return { footprint: [W, D], interior: [W - 2, D - 2] }; },
    ladder(p) { return ladderOf(p, 'tierHeight', 3, 24); },
  },
  {
    id: 'clocktower',
    name: 'Clock tower',
    group: 'towers',
    blurb: 'A square tower with a clock face on every side, an open belfry with a bell, and a pointed roof.',
    params: [
      { key: 'size', label: 'Size (studs)', type: 'int', min: 6, max: 10, default: 8 },
      { key: 'height', label: 'Height to the belfry (bricks)', type: 'int', min: 8, max: 48, default: 16 },
    ],
    build(p) {
      const n = clampInt(p.size, 6, 10) & ~1, H = clampInt(p.height, 8, 48);
      const s = new Shape(n, n);
      for (let z = 0; z < H; z++) s.ring(0, 0, n, n, 2, z, 'stone');
      for (let z = 0; z < 3; z++) for (let x = n / 2 - 1; x < n / 2 + 1; x++) for (let y = 0; y < 2; y++) s.remove(x, y, z);
      // Clock faces on the outer row of each side, with hands at three o'clock.
      const cw = n - 4, ch = Math.min(4, cw + 1), cz = H - ch - 1, c0 = 2;
      for (let z = cz; z < cz + ch; z++) for (let i = 0; i < cw; i++) {
        s.paint(c0 + i, 0, z, 'clock'); s.paint(c0 + i, n - 1, z, 'clock');
        s.paint(0, c0 + i, z, 'clock'); s.paint(n - 1, c0 + i, z, 'clock');
      }
      if (cw >= 4) {
        const hx = c0 + cw / 2 - 1, hz = cz + Math.floor(ch / 2);
        for (const [x, y] of [[hx, 0], [hx, n - 1]]) { s.paint(x, y, hz, 'hat'); s.paint(x, y, hz + 1, 'hat'); s.paint(x + 1, y, hz, 'hat'); }
        for (const [x, y] of [[0, hx], [n - 1, hx]]) { s.paint(x, y, hz, 'hat'); s.paint(x, y, hz + 1, 'hat'); s.paint(x, y + 1, hz, 'hat'); }
      }
      // Belfry floor (a band right across the tower), bell, open arches for two courses, then the roof.
      s.rect(0, 0, n, n, H - 1, 'slab');
      for (let z = H; z < H + 3; z++) s.ring(0, 0, n, n, 2, z, 'stone');
      for (let z = H; z < H + 2; z++) for (let i = 2; i < n - 2; i++) {
        for (let j = 0; j < 2; j++) { s.remove(i, j, z); s.remove(i, n - 1 - j, z); s.remove(j, i, z); s.remove(n - 1 - j, i, z); }
      }
      s.rect(n / 2 - 1, n / 2 - 1, 2, 2, H, 'light');
      const top = hipRoof(s, 0, 0, n, n, H + 3, 'roof');
      s.rect(n / 2 - 1, n / 2 - 1, 2, 2, top, 'metal');
      s.rect(n / 2 - 1, n / 2 - 1, 2, 2, top + 1, 'metal');
      return s;
    },
    metrics(p) { const n = clampInt(p.size, 6, 10) & ~1; return { footprint: [n, n], interior: [n - 4, n - 4] }; },
    ladder(p) { return ladderOf(p, 'height', 8, 48); },
  },
];
