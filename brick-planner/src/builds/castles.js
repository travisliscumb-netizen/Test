// Castles: curtain-walled castles with square or round towers, an optional
// keep and a ruined look; a standalone fortress keep; a gatehouse.
//
// Towers and walls are different colours (roles), and one brick never spans
// two roles. To lock them together anyway, every other course of wall runs
// into the tower's footprint ("keyed" joints, as masons bond a corner), so the
// wall bricks above and below overlap tower bricks.

import { Shape, clampInt, ladderOf, hash3, battlements, circleRing, roundBattlements, cone, inDisc } from '../geometry.js';


/** On odd courses, give tower cells inside the wall band back to the wall. */
function keyJoints(s, inWall, zMax, wallRole = 'stone', towerRole = 'tower') {
  for (let z = 1; z < Math.min(zMax, s.height); z += 2) {
    for (const [k, role] of s.layers[z]) {
      if (role !== towerRole) continue;
      const x = k % 4096, y = Math.floor(k / 4096);
      if (inWall(x, y)) s.layers[z].set(k, wallRole);
    }
  }
}

/**
 * Crumble the top of every wall column by a fixed pseudo-random amount, and
 * add ivy. Columns where a wall meets a tower (`keep(x, y)` true) are left
 * whole: their keyed courses are what hold the towers to the walls.
 */
function ruin(s, seed = 1, keep = () => false) {
  const tops = new Map();
  s.layers.forEach((l, z) => { for (const k of l.keys()) tops.set(k, z); });
  for (const [k, top] of tops) {
    const x = k % 4096, y = Math.floor(k / 4096);
    if (keep(x, y)) continue;
    const h = hash3(Math.floor(x / 2), Math.floor(y / 2), 0, seed);
    const cut = h < 0.55 ? 1 + Math.floor(hash3(Math.floor(x / 2), Math.floor(y / 2), 1, seed) * 4) : 0;
    for (let z = top; z > top - cut && z > 0; z--) s.layers[z].delete(k);
  }
  s.trim();
  s.layers.forEach((l, z) => {
    if (z === 0) return;
    for (const [k, role] of l) {
      const x = k % 4096, y = Math.floor(k / 4096);
      if (role === 'stone' && !keep(x, y) && hash3(x, y, z, seed + 9) < 0.07) l.set(k, 'leaves');
    }
  });
}

export const CASTLE_BUILDS = [
  {
    id: 'castle',
    name: 'Castle',
    group: 'castles',
    blurb: 'A walled courtyard with four corner towers, battlements and a gate. Pick square or round towers, add a keep, or make it a ruin.',
    params: [
      { key: 'size', label: 'Size (studs)', type: 'int', min: 16, max: 64, default: 24 },
      { key: 'wallHeight', label: 'Wall height (bricks)', type: 'int', min: 3, max: 16, default: 5 },
      { key: 'towerExtra', label: 'Towers taller by', type: 'int', min: 1, max: 10, default: 3 },
      { key: 'towerShape', label: 'Towers', type: 'select', options: [['square', 'Square'], ['round', 'Round']], default: 'square' },
      { key: 'towerTop', label: 'Tower tops', type: 'select', options: [['battlements', 'Battlements'], ['cone', 'Pointed roofs']], default: 'battlements' },
      { key: 'keep', label: 'Keep against the back wall', type: 'bool', default: false },
      { key: 'ruined', label: 'Ruined', type: 'bool', default: false },
    ],
    build(p) {
      const S = clampInt(p.size, 16, 64), H = clampInt(p.wallHeight, 3, 16), E = clampInt(p.towerExtra, 1, 10);
      const round = p.towerShape === 'round';
      const T = round ? (S >= 28 ? 8 : 6) : (S >= 28 ? 6 : 4);
      const tt = T >= 6 ? 2 : 1;
      const s = new Shape(S, S);
      for (let z = 0; z < H; z++) s.ring(0, 0, S, S, 2, z, 'stone');
      const corners = [[0, 0], [S - T, 0], [0, S - T], [S - T, S - T]];
      const top = H + E;
      for (const [tx, ty] of corners) {
        const cx = tx + T / 2, cy = ty + T / 2;
        for (let z = 0; z < top; z++) {
          if (round) circleRing(s, cx, cy, T, tt, z, 'tower');
          else s.ring(tx, ty, T, T, tt, z, 'tower');
        }
        if (p.towerTop === 'cone') cone(s, cx, cy, T, top, 'roof');
        else if (round) roundBattlements(s, cx, cy, T, top, 'crenel');
        else battlements(s, tx, ty, T, T, top, 'crenel');
      }
      // Round towers: drop the corner of the wall that pokes out past the
      // tower on its outer side. The wall on the courtyard side stays and meets the tower.
      if (round) for (const [tx, ty] of corners) {
        const cx = tx + T / 2, cy = ty + T / 2, sx = tx === 0 ? -1 : 1, sy = ty === 0 ? -1 : 1;
        for (let z = 0; z < H; z++) for (let y = ty; y < ty + T; y++) for (let x = tx; x < tx + T; x++) {
          const outside = (x + 0.5 - cx) * sx > 0 && (y + 0.5 - cy) * sy > 0;
          if (outside && s.get(x, y, z) === 'stone' && !inDisc(x, y, cx, cy, T)) s.remove(x, y, z);
        }
      }
      // Keep: a taller square tower set into the middle of the back wall.
      let inKeep = () => false;
      let keepEdge = () => false;
      if (p.keep) {
        const K = S >= 28 ? 10 : 8, kx = Math.floor((S - K) / 2), ky = S - K, kh = top + 2;
        for (let z = 0; z < kh; z++) s.ring(kx, ky, K, K, 2, z, 'tower');
        battlements(s, kx, ky, K, K, kh, 'crenel');
        for (let z = 0; z < 3; z++) for (let x = kx + K / 2 - 1; x < kx + K / 2 + 1; x++) for (let y = ky; y < ky + 2; y++) s.remove(x, y, z);
        inKeep = (x, y) => x >= kx && x < kx + K && y >= ky && y < ky + K;
        keepEdge = (x) => (x >= kx && x < kx + 2) || (x >= kx + K - 2 && x < kx + K);
      }
      // Battlements on the outer row of each wall run between towers.
      const runs = [[T, 0, S - 2 * T, 1], [T, S - 1, S - 2 * T, 1], [0, T, 1, S - 2 * T], [S - 1, T, 1, S - 2 * T]];
      for (const [x0, y0, w, d] of runs) {
        const len = Math.max(w, d);
        for (let i = 0; i < len; i++) {
          const x = x0 + (w > 1 ? i : 0), y = y0 + (d > 1 ? i : 0);
          if (Math.floor(i / 2) % 2 === 0 && !inKeep(x, y)) s.add(x, y, H, 'crenel');
        }
      }
      // Gate: 4 wide, two courses of wall above it as the lintel.
      const gx = Math.floor(S / 2) - 2, gateH = Math.max(1, H - 2);
      for (let z = 0; z < gateH; z++) for (let x = gx; x < gx + 4; x++) for (let y = 0; y < 2; y++) s.remove(x, y, z);
      // Key only where a wall meets a tower: the two studs inside the tower's edge.
      const near = (v) => (v >= T - 2 && v < T) || (v >= S - T && v < S - T + 2);
      const inWallBand = (x, y) => x < 2 || y < 2 || x >= S - 2 || y >= S - 2;
      keyJoints(s, (x, y) => inWallBand(x, y) && (near(x) || near(y) || keepEdge(x)), H);
      // Leave a margin of 2 studs round each joint whole, plus the towers themselves.
      const nearJoint = (v) => (v >= T - 4 && v < T + 2) || (v >= S - T - 2 && v < S - T + 4);
      const inTower = (x, y) => (x < T || x >= S - T) && (y < T || y >= S - T);
      if (p.ruined) ruin(s, S, (x, y) => inTower(x, y) || (inWallBand(x, y) && (nearJoint(x) || nearJoint(y))) || inKeep(x, y));
      return s;
    },
    metrics(p) { const S = clampInt(p.size, 16, 64); return { footprint: [S, S], interior: [S - 4, S - 4] }; },
    ladder(p) { return ladderOf(p, 'size', 16, 64); },
  },
  {
    id: 'keep',
    name: 'Fortress keep',
    group: 'castles',
    blurb: 'A thick-walled square keep with arrow slits, corner turrets and battlements.',
    params: [
      { key: 'size', label: 'Size (studs)', type: 'int', min: 8, max: 20, default: 12 },
      { key: 'height', label: 'Height (bricks)', type: 'int', min: 6, max: 40, default: 14 },
    ],
    build(p) {
      const K = clampInt(p.size, 8, 20), H = clampInt(p.height, 6, 40);
      const s = new Shape(K, K);
      for (let z = 0; z < H; z++) s.ring(0, 0, K, K, 2, z, 'stone');
      // Door at the front, arrow slits (1 × 2) on every side.
      const mid = Math.floor(K / 2) - 1;
      for (let z = 0; z < 3; z++) for (let x = mid; x < mid + 2; x++) for (let y = 0; y < 2; y++) s.remove(x, y, z);
      for (let z = 5; z + 1 < H - 1; z += 4) {
        for (let dz = 0; dz < 2; dz++) for (let j = 0; j < 2; j++) {
          s.remove(mid, j, z + dz); s.remove(mid, K - 1 - j, z + dz);
          s.remove(j, mid, z + dz); s.remove(K - 1 - j, mid, z + dz);
        }
      }
      // Battlements, then corner turrets standing on the wall corners.
      battlements(s, 0, 0, K, K, H, 'crenel');
      for (const [tx, ty] of [[0, 0], [K - 3, 0], [0, K - 3], [K - 3, K - 3]]) {
        for (let z = H; z < H + 3; z++) s.rect(tx, ty, 3, 3, z, 'tower');
        battlements(s, tx, ty, 3, 3, H + 3, 'crenel');
      }
      return s;
    },
    metrics(p) { const K = clampInt(p.size, 8, 20); return { footprint: [K, K], interior: [K - 4, K - 4] }; },
    ladder(p) { return ladderOf(p, 'height', 6, 40); },
  },
  {
    id: 'gatehouse',
    name: 'Gatehouse',
    group: 'castles',
    blurb: 'Two towers either side of an arched gateway, with a battlemented walkway over the arch.',
    params: [
      { key: 'width', label: 'Width (studs)', type: 'int', min: 20, max: 32, default: 20 },
      { key: 'height', label: 'Wall height (bricks)', type: 'int', min: 6, max: 16, default: 8 },
      { key: 'towerShape', label: 'Towers', type: 'select', options: [['square', 'Square'], ['round', 'Round']], default: 'round' },
    ],
    build(p) {
      const W = clampInt(p.width, 20, 32), H = clampInt(p.height, 6, 16), D = 6, T = 6;
      const round = p.towerShape === 'round';
      const s = new Shape(W, D);
      for (let z = 0; z < H; z++) s.rect(0, 0, W, D, z, 'stone');
      // Corbelled arch through the full depth: 4 wide, then 2, then closed.
      const ax = Math.floor(W / 2) - 2;
      for (let z = 0; z < H - 2; z++) {
        const narrow = z >= H - 4 ? 1 : 0;
        for (let x = ax + narrow; x < ax + 4 - narrow; x++) for (let y = 0; y < D; y++) s.remove(x, y, z);
      }
      // Hollow the wall block behind the face to save bricks, keeping a 2-stud skin.
      for (let z = 0; z < H - 1; z++) for (let y = 2; y < D - 2; y++) for (let x = T + 2; x < W - T - 2; x++) {
        if (x < ax - 2 || x >= ax + 6) s.remove(x, y, z);
      }
      const top = H + 4;
      for (const tx of [0, W - T]) {
        const cx = tx + T / 2, cy = D / 2;
        for (let z = 0; z < top; z++) {
          for (let y = 0; y < D; y++) for (let x = tx; x < tx + T; x++) {
            const onRing = round ? inDisc(x, y, cx, cy, T) && !inDisc(x, y, cx, cy, T - 4) : (x < tx + 2 || x >= tx + T - 2 || y < 2 || y >= D - 2);
            if (round && !inDisc(x, y, cx, cy, T)) { s.remove(x, y, z); continue; }
            if (onRing) s.add(x, y, z, 'tower'); else s.remove(x, y, z);
          }
        }
        if (round) roundBattlements(s, cx, cy, T, top, 'crenel'); else battlements(s, tx, 0, T, D, top, 'crenel');
      }
      battlements(s, T, 0, W - 2 * T, D, H, 'crenel');
      keyJoints(s, (x) => (x >= T - 2 && x < T) || (x >= W - T && x < W - T + 2), H);
      return s;
    },
    metrics(p) { return { footprint: [clampInt(p.width, 20, 32), 6], interior: [0, 0] }; },
    ladder(p) { return ladderOf(p, 'width', 20, 32); },
  },
];
