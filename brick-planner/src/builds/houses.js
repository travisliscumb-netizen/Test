// Houses: the configurable house (storeys, wall styles, roofs, chimney,
// garage, yard), a modern flat-roofed villa, and a terrace of row houses.

import { Shape, clampInt, ladderOf, hipRoof, gableRoof, flatRoof } from '../geometry.js';
import { TREE_SIZES, TREE_TYPES, plantTrees } from './nature.js';

const STYLES = [['plain', 'Plain'], ['brick', 'Red brick'], ['stone', 'Stone'], ['log', 'Log cabin'], ['timber', 'Timber frame'], ['barn', 'Barn red']];
const ROOFS = [['gable', 'Gable (stepped)'], ['hip', 'Hip (stepped)'], ['gambrel', 'Barn (gambrel)'], ['flat', 'Flat with parapet'], ['none', 'None (open top)']];
const GARAGE_W = 8;

function windowRows(H) {
  const z0 = Math.max(1, Math.round(H / 2) - 1);
  return z0 + 2 <= H - 1 ? [z0, z0 + 2] : null;
}

/** Window start positions (each 2 wide) along a wall of `len` studs. */
function windowSlots(len, t) {
  const usable = len - 2 * (t + 1);
  const count = Math.floor((usable + 4) / 6);
  if (count <= 0) return [];
  const pitch = usable / count;
  const out = [];
  for (let i = 0; i < count; i++) out.push(Math.round(t + 1 + pitch * (i + 0.5) - 1));
  return out;
}

function wallRoleFor(style, z) {
  if (style === 'brick') return 'brick';
  if (style === 'stone') return 'stone';
  if (style === 'barn') return 'barn';
  if (style === 'log') return z % 2 ? 'log2' : 'log';
  return 'wall';
}

export function houseDims(p) {
  const w = clampInt(p.width, 4, 64), d = clampInt(p.depth, 4, 64), t = clampInt(p.thick, 1, 2);
  const garage = Boolean(p.garage) && d >= 8;
  return { w, d, t, garage, footW: w + (garage ? GARAGE_W - t : 0) };
}

/**
 * Walls, door, windows, roof, chimney and garage of a house whose front-left
 * corner is at (ox, oy). The front is the y = oy side. Returns the door's
 * x position (absolute) or -1.
 */
export function addHouse(s, p, ox, oy) {
  const { w, d, t, garage } = houseDims(p);
  const wh = clampInt(p.wallHeight, 2, 12);
  const storeys = clampInt(p.storeys ?? 1, 1, 3);
  const H = wh * storeys;
  const style = STYLES.some(([k]) => k === p.style) ? p.style : 'plain';
  const base = p.floor ? 1 : 0;

  // Garage first, so the house's own walls overwrite the shared wall.
  if (garage) {
    const gx = ox + w - t, gd = Math.max(6, d - 2), gh = Math.max(3, wh - 1);
    if (p.floor) s.rect(gx, oy, GARAGE_W, gd, 0, 'floor');
    for (let z = 0; z < gh; z++) s.ring(gx, oy, GARAGE_W, gd, t, base + z, wallRoleFor(style, base + z));
    // Door across the whole inside width. The course above is the lintel; it
    // stays wall-coloured so one long brick can run into the house wall.
    const doorH = gh - 1;
    for (let z = 0; z < doorH; z++) for (let x = gx + t; x < gx + GARAGE_W - t; x++) for (let y = 0; y < t; y++) s.remove(x, oy + y, base + z);
    flatRoof(s, gx, oy, GARAGE_W, gd, base + gh, 'roof');
  }

  if (p.floor) s.rect(ox, oy, w, d, 0, 'floor');
  for (let z = 0; z < H; z++) s.ring(ox, oy, w, d, t, base + z, wallRoleFor(style, base + z));
  if (style === 'timber') {
    // Dark posts at the corners and a beam at every floor line and the top.
    for (let z = 0; z < H; z++) for (const [cx, cy] of [[0, 0], [w - t, 0], [0, d - t], [w - t, d - t]]) {
      for (let j = 0; j < t; j++) for (let i = 0; i < t; i++) s.paint(ox + cx + i, oy + cy + j, base + z, 'timber');
    }
    for (let k = 1; k <= storeys; k++) {
      const z = base + k * wh - 1;
      for (let y = oy; y < oy + d; y++) for (let x = ox; x < ox + w; x++) s.paint(x, y, z, 'timber');
    }
  }

  // Doors: 2 wide (single) or 4 wide (double), with a trim lintel above.
  const doorKind = p.door === true ? 'single' : p.door === false ? 'none' : String(p.door ?? 'single');
  const doorW = doorKind === 'double' ? 4 : doorKind === 'single' ? 2 : 0;
  const doorX = Math.floor(w / 2) - doorW / 2;
  const hasDoor = doorW > 0 && wh >= 2 && w >= 2 * t + doorW + 2;
  const doorH = wh >= 4 ? wh - 2 : wh - 1;
  const lintel = (x0, len, z, far, alongX) => {
    for (let i = -1; i <= len; i++) for (let j = 0; j < t; j++) {
      if (alongX) s.paint(ox + x0 + i, oy + (far ? d - 1 - j : j), z, 'trim');
      else s.paint(ox + (far ? w - 1 - j : j), oy + x0 + i, z, 'trim');
    }
  };
  if (hasDoor) {
    for (let z = 0; z < doorH; z++) for (let x = doorX; x < doorX + doorW; x++) for (let y = 0; y < t; y++) s.remove(ox + x, oy + y, base + z);
    lintel(doorX, doorW, base + doorH, false, true);
  }

  // Windows: 2 × 2 openings through the wall, with a sill and a lintel.
  const rows = p.windows ? windowRows(wh) : null;
  if (rows) {
    for (let k = 0; k < storeys; k++) {
      const z0 = base + k * wh;
      const cut = (len, alongX, far, isFront) => {
        for (const a of windowSlots(len, t)) {
          if (isFront && k === 0 && hasDoor && a + 2 > doorX - 1 && a < doorX + doorW + 1) continue;
          if (garage && alongX === false && far) continue; // the garage covers the right wall
          if (p.sideWindows === false && !alongX) continue; // shared walls in a terrace
          for (let z = rows[0]; z < rows[1]; z++) for (let i = 0; i < 2; i++) for (let j = 0; j < t; j++) {
            if (alongX) s.remove(ox + a + i, oy + (far ? d - 1 - j : j), z0 + z);
            else s.remove(ox + (far ? w - 1 - j : j), oy + a + i, z0 + z);
          }
          lintel(a, 2, z0 + rows[1], far, alongX);
          if (rows[0] > 0) lintel(a, 2, z0 + rows[0] - 1, far, alongX);
        }
      };
      cut(w, true, false, true);
      cut(w, true, true, false);
      cut(d, false, false, false);
      cut(d, false, true, false);
    }
  }

  const top = base + H;
  let roof = ROOFS.some(([k]) => k === p.roof) ? p.roof : 'gable';
  if (roof === 'flat' && Math.min(w, d) > 16) roof = 'hip'; // a brick from each wall reaches 8 studs in
  let roofTop = top;
  if (roof === 'hip') roofTop = hipRoof(s, ox, oy, w, d, top, 'roof');
  else if (roof === 'gable') roofTop = gableRoof(s, ox, oy, w, d, t, top, 'roof', wallRoleFor(style, top));
  else if (roof === 'gambrel') roofTop = gableRoof(s, ox, oy, w, d, t, top, 'roof', wallRoleFor(style, top), 2);
  else if (roof === 'flat') roofTop = flatRoof(s, ox, oy, w, d, top, 'roof', 'trim');

  // Chimney: a 2 × 2 stack two courses tall on the roof's top course, towards
  // the right-hand end. Standing on the ridge keeps every roof course whole.
  if (p.chimney && roof !== 'none' && roofTop > top) {
    const z = roofTop - 1;
    let best = null;
    for (let y = oy; y < oy + d - 1; y++) for (let x = ox; x < ox + w - 1; x++) {
      if (![[0, 0], [1, 0], [0, 1], [1, 1]].every(([i, j]) => s.get(x + i, y + j, z) === 'roof')) continue;
      const score = x * 4 - Math.abs(y + 1 - (oy + d / 2)) * 3 - (x > ox + w - 4 ? 100 : 0);
      if (!best || score > best[2]) best = [x, y, score];
    }
    if (best) for (let k = 0; k < 2; k++) s.rect(best[0], best[1], 2, 2, roofTop + k, 'chimney');
  }
  return hasDoor ? ox + doorX : -1;
}

const PLATE_SIZES = [16, 32, 48];

/**
 * Where a house sits on its baseplate: centred left to right, near the back,
 * leaving the front for the yard. Returns null for no yard, or when the house
 * is too big for the chosen plate (the caller then builds it without one).
 */
export function houseLot(p) {
  const yard = String(p.yard ?? 'none');
  if (yard === 'none') return null;
  const { d, footW } = houseDims(p);
  const fits = (n) => n - footW >= 2 && n - d >= 4;
  // "Auto" also leaves a front yard deep enough for a tree (its box plus a
  // stud of space each side) when trees were asked for.
  const box = (TREE_SIZES[p.treeSize] || TREE_SIZES.small).box;
  const roomy = (n) => fits(n) && (clampInt(p.trees, 0, 16) === 0 || n - d >= 2 + box + 2);
  const size = yard === 'auto' ? (PLATE_SIZES.find(roomy) || PLATE_SIZES.find(fits)) : Number(yard);
  if (!size || !fits(size)) return null;
  const back = Math.min(2, size - d - 4);
  return { size, ox: Math.floor((size - footW) / 2), oy: size - d - back };
}

const sizeLadder = (p) => {
  const ratio = clampInt(p.depth, 4, 64) / clampInt(p.width, 4, 64);
  const out = [];
  for (let w = 4; w <= 64; w++) out.push({ ...p, width: w, depth: Math.max(4, Math.min(64, Math.round(w * ratio))) });
  return out;
};

export const HOUSE_BUILDS = [
  {
    id: 'house',
    name: 'House',
    group: 'houses',
    blurb: 'Walls, a door, windows with sills and lintels, and a roof. Choose storeys, wall style, roof shape, a chimney and a garage, and put it on a baseplate for a yard with trees.',
    params: [
      { key: 'width', label: 'Width (studs)', type: 'int', min: 4, max: 64, default: 16 },
      { key: 'depth', label: 'Depth (studs)', type: 'int', min: 4, max: 64, default: 12 },
      { key: 'storeys', label: 'Storeys', type: 'int', min: 1, max: 3, default: 1 },
      { key: 'wallHeight', label: 'Height per storey (bricks)', type: 'int', min: 2, max: 12, default: 6 },
      { key: 'thick', label: 'Wall thickness', type: 'select', options: [[1, '1 stud'], [2, '2 studs']], default: 1 },
      { key: 'style', label: 'Wall style', type: 'select', options: STYLES, default: 'plain' },
      { key: 'roof', label: 'Roof', type: 'select', options: ROOFS, default: 'gable' },
      { key: 'door', label: 'Door', type: 'select', options: [['single', 'Single (2 wide)'], ['double', 'Double (4 wide)'], ['none', 'No door']], default: 'single' },
      { key: 'windows', label: 'Windows', type: 'bool', default: true },
      { key: 'chimney', label: 'Chimney', type: 'bool', default: false },
      { key: 'garage', label: 'Garage on the right', type: 'bool', default: false },
      { key: 'floor', label: 'Solid floor layer', type: 'bool', default: false },
      { key: 'yard', label: 'Yard (baseplate)', type: 'select', options: [['none', 'No yard'], ['auto', 'Smallest baseplate that fits'], ['16', '16 × 16 baseplate'], ['32', '32 × 32 baseplate'], ['48', '48 × 48 baseplate']], default: 'none' },
      { key: 'trees', label: 'Trees in the yard', type: 'int', min: 0, max: 16, default: 3 },
      { key: 'treeSize', label: 'Kind of tree', type: 'select', options: [...TREE_TYPES.map((k) => [k, TREE_SIZES[k].label]), ['mixed', 'Mixed']], default: 'small' },
      { key: 'path', label: 'Path to the door', type: 'bool', default: true },
    ],
    build(p) {
      const { w, d, footW } = houseDims(p);
      const lot = houseLot(p);
      if (!lot) {
        const s = new Shape(footW, d);
        addHouse(s, p, 0, 0);
        return s.trim();
      }
      const s = new Shape(lot.size, lot.size);
      s.baseplate = lot.size;
      const doorX = addHouse(s, p, lot.ox, lot.oy);
      const keepOut = [[lot.ox - 1, lot.oy - 1, footW + 2, d + 2]];
      if (p.path && doorX >= 0) {
        const pw = p.door === 'double' ? 4 : 2;
        for (let y = 0; y < lot.oy; y++) for (let x = doorX; x < doorX + pw; x++) s.add(x, y, 0, 'path');
        keepOut.push([doorX - 1, 0, pw + 2, lot.oy]);
      }
      if (houseDims(p).garage) { // driveway from the garage door
        const gx = lot.ox + w - houseDims(p).t;
        for (let y = 0; y < lot.oy; y++) for (let x = gx + 1; x < gx + GARAGE_W - 1; x++) s.add(x, y, 0, 'path');
        keepOut.push([gx, 0, GARAGE_W, lot.oy]);
      }
      s.trees = plantTrees(s, lot.size, clampInt(p.trees, 0, 16), keepOut, String(p.treeSize || 'small')).planted;
      return s.trim();
    },
    metrics(p) {
      const { w, d, t, footW } = houseDims(p);
      const lot = houseLot(p);
      return { footprint: [footW, d], interior: [w - 2 * t, d - 2 * t], lot: lot ? lot.size : 0 };
    },
    // Size ladder for "biggest that fits": scale width, keep the depth ratio.
    ladder: sizeLadder,
  },
  {
    id: 'modern',
    name: 'Modern villa',
    group: 'houses',
    blurb: 'White walls, ribbon windows of clear bricks and flat roofs with parapets. Two levels gives a roof terrace.',
    params: [
      { key: 'width', label: 'Width (studs)', type: 'int', min: 10, max: 16, default: 14 },
      { key: 'depth', label: 'Depth (studs)', type: 'int', min: 8, max: 16, default: 12 },
      { key: 'levels', label: 'Levels', type: 'int', min: 1, max: 2, default: 2 },
      { key: 'glass', label: 'Clear-brick windows (off: open gaps)', type: 'bool', default: true },
    ],
    build(p) {
      const w = clampInt(p.width, 10, 16), d = clampInt(p.depth, 8, 16), levels = clampInt(p.levels, 1, 2);
      const s = new Shape(w, d);
      const glass = (x, y, z) => (p.glass ? s.paint(x, y, z, 'glass') : s.remove(x, y, z));
      const box = (x0, y0, bw, bd, z0, front, right, left) => {
        for (let z = 0; z < 4; z++) s.ring(x0, y0, bw, bd, 1, z0 + z, 'trim');
        // Ribbon windows with a mullion every 4 studs, so the course below
        // the windows is tied to the course above.
        for (let z = z0 + 1; z <= z0 + 2; z++) {
          if (front) for (let x = x0 + 2; x < x0 + bw - 2; x++) if ((x - x0) % 4 !== 1) glass(x, y0, z);
          if (right) for (let y = y0 + 2; y < y0 + bd - 2; y++) if ((y - y0) % 4 !== 1) glass(x0 + bw - 1, y, z);
          if (left) for (let y = y0 + 2; y < y0 + bd - 2; y++) if ((y - y0) % 4 !== 1) glass(x0, y, z);
        }
      };
      box(0, 0, w, d, 0, true, true, true);
      const doorX = Math.floor(w / 2) - 1;
      for (let z = 0; z < 3; z++) for (let x = doorX; x < doorX + 2; x++) s.remove(x, 0, z);
      flatRoof(s, 0, 0, w, d, 4, 'slab');
      if (levels === 2) {
        const w2 = w - 4, d2 = d - 2;
        s.ring(0, 0, w, d, 1, 5, 'trim'); // terrace parapet
        box(0, 2, w2, d2, 5, true, true, false);
        flatRoof(s, 0, 2, w2, d2, 9, 'slab', 'trim');
      } else {
        s.ring(0, 0, w, d, 1, 5, 'trim');
      }
      return s;
    },
    metrics(p) {
      const w = clampInt(p.width, 10, 16), d = clampInt(p.depth, 8, 16);
      return { footprint: [w, d], interior: [w - 2, d - 2] };
    },
    ladder(p) { return ladderOf(p, 'width', 10, 16).map((q) => ({ ...q, depth: Math.max(8, Math.min(16, q.width - 2)) })); },
  },
  {
    id: 'rowhouses',
    name: 'Row houses',
    group: 'houses',
    blurb: 'A terrace of narrow houses sharing their side walls, each in a different wall style.',
    params: [
      { key: 'count', label: 'Houses', type: 'int', min: 2, max: 6, default: 3 },
      { key: 'depth', label: 'Depth (studs)', type: 'int', min: 8, max: 16, default: 10 },
      { key: 'storeys', label: 'Storeys', type: 'int', min: 1, max: 3, default: 2 },
      { key: 'wallHeight', label: 'Height per storey (bricks)', type: 'int', min: 3, max: 8, default: 4 },
    ],
    build(p) {
      const n = clampInt(p.count, 2, 6), d = clampInt(p.depth, 8, 16), st = clampInt(p.storeys, 1, 3), wh = clampInt(p.wallHeight, 3, 8);
      const W = 8;
      const s = new Shape(W + (W - 1) * (n - 1), d);
      const styles = ['brick', 'plain', 'stone', 'timber'];
      for (let i = 0; i < n; i++) {
        addHouse(s, {
          width: W, depth: d, thick: 1, storeys: st, wallHeight: wh, style: styles[i % styles.length],
          roof: 'gable', door: 'single', windows: true, sideWindows: false, chimney: false, floor: false,
        }, i * (W - 1), 0);
      }
      return s.trim();
    },
    metrics(p) {
      const n = clampInt(p.count, 2, 6), d = clampInt(p.depth, 8, 16);
      return { footprint: [8 + 7 * (n - 1), d], interior: [6, d - 2] };
    },
    ladder(p) { return ladderOf(p, 'count', 2, 6); },
  },
];
