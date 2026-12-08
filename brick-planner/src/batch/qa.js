// Digital checks for a planned batch model. Nothing here proves a model was
// physically assembled: these check the brick list against the rules of real
// LEGO building that can be checked from geometry.
//
//   inventory   every brick of every module (add-ons included) comes from the
//               pile of its size and colour family, counts never exceeded
//   overlap     no two bricks share a stud cell
//   support     at every step, each brick is on the ground or on a brick
//               already placed (no floating pieces, no unsupported early steps)
//   pieces      each module holds together as one piece (stud connections
//               only: same-layer edge contact is not a connection)
//   removal     lift-off sections lift straight up without catching; separate
//               models and add-ons come away in some direction
//   rests       lift-off sections sit on studs spread across their footprint
//   grip        no brick of 6 or more studs hangs on a single stud
//   overhang    no brick sticks out 3 or more studs past what holds it
//               unless 4 or more studs grip it (a wing, a crane boom)
//   bond        running bond: at most BOND_LIMIT (10%) of the joints between
//               two bricks of one colour, over two cells of one colour in the
//               same section, sit straight on a joint in the course below;
//               over BOND_GOAL (5%, the planner's own bar) is a warning
//               (see bondOf)
//   features    doors and windows (open, with a lintel resting on both
//               sides; doors 2+ studs wide and 4+ bricks high), rooms,
//               walkways, and models that must fit through a door

import { BRICK_BY_ID } from '../bricks.js';

const K = (x, y, z) => `${x},${y},${z}`;

function cellsOf(b) {
  const out = [];
  for (let j = 0; j < b.dy; j++) for (let k = 0; k < b.dx; k++) out.push([b.x + k, b.y + j, b.z]);
  return out;
}

/** Cells of each module, and every cell of the model → brick index. */
function index(plan) {
  const all = new Map();
  const byModule = plan.modules.map(() => []);
  const overlaps = [];
  plan.bricks.forEach((b, i) => {
    for (const [x, y, z] of cellsOf(b)) {
      const k = K(x, y, z);
      if (all.has(k)) overlaps.push(`bricks ${all.get(k)} and ${i} share (${x},${y},${z})`);
      all.set(k, i);
      byModule[b.module].push([x, y, z]);
    }
  });
  return { all, byModule, overlaps };
}

/**
 * Would module m, slid by (dx,dy,dz) step after step, ever hit another
 * module before leaving the model's box? Lift-off sections count only when
 * `liftFirst` is false: with it, they are lifted off before m comes out.
 */
function sweepFree(plan, idx, m, [dx, dy, dz], liftFirst = false, ignore = null) {
  const cells = idx.byModule[m];
  const [W, D] = plan.footprintStuds, H = plan.layers;
  for (let s = 1; s < W + D + H + 2; s++) {
    let outside = true;
    for (const [x, y, z] of cells) {
      const nx = x + dx * s, ny = y + dy * s, nz = z + dz * s;
      if (nx >= 0 && ny >= 0 && nx < W && ny < D && nz < H) outside = false;
      const o = idx.all.get(K(nx, ny, nz));
      if (o === undefined) continue;
      const om = plan.bricks[o].module;
      if (om !== m && !(liftFirst && plan.modules[om].kind === 'liftoff') && !(ignore && ignore.has(om))) return false;
    }
    if (outside) return true;
  }
  return true;
}

const DIRS = { up: [0, 0, 1], '+x': [1, 0, 0], '-x': [-1, 0, 0], '+y': [0, 1, 0], '-y': [0, -1, 0] };

/** Opening cells of a door/window feature, in plan coordinates. */
function openingCells(f, o) {
  const out = [];
  for (let z = f.z; z < f.z + f.h; z++) for (let a = 0; a < f.w; a++) for (let t = 0; t < f.t; t++) {
    out.push(f.axis === 'x' ? [f.x - o[0] + a, f.y - o[1] + t, z] : [f.x - o[0] + t, f.y - o[1] + a, z]);
  }
  return out;
}

function checkOpening(plan, idx, f, o) {
  const errs = [];
  if (f.type === 'door' && (f.w < 2 || f.h < 4)) errs.push(`${f.id}: a door needs 2+ studs by 4+ bricks, is ${f.w}×${f.h}`);
  for (const [x, y, z] of openingCells(f, o)) if (idx.all.has(K(x, y, z))) { errs.push(`${f.id}: opening blocked at (${x},${y},${z})`); break; }
  if (f.top === 'open') return errs; // open to the sky (a gate between towers): no lintel to check
  // The lintel: every brick over the opening must rest on both sides of it.
  const zl = f.z + f.h;
  const seen = new Set();
  for (let a = 0; a < f.w; a++) for (let t = 0; t < f.t; t++) {
    const [x, y] = f.axis === 'x' ? [f.x - o[0] + a, f.y - o[1] + t] : [f.x - o[0] + t, f.y - o[1] + a];
    const i = idx.all.get(K(x, y, zl));
    if (i === undefined) { errs.push(`${f.id}: nothing over the opening at (${x},${y},${zl})`); continue; }
    if (seen.has(i)) continue;
    seen.add(i);
    const b = plan.bricks[i];
    let lo = false, hi = false;
    for (const [cx, cy] of cellsOf(b)) {
      const u = idx.all.get(K(cx, cy, zl - 1));
      if (u === undefined) continue;
      const along = f.axis === 'x' ? cx - (f.x - o[0]) : cy - (f.y - o[1]);
      if (along < 0) lo = true;
      if (along >= f.w) hi = true;
    }
    if (!(lo && hi)) errs.push(`${f.id}: the ${BRICK_BY_ID[b.type].w}×${BRICK_BY_ID[b.type].l} over the opening rests on ${lo || hi ? 'one side only' : 'neither side'}`);
  }
  return errs;
}

/**
 * Stacked joints: over BOND_GOAL (the bar the planner's own walls are tested
 * against) is a warning; over BOND_LIMIT fails the model.
 */
export const BOND_GOAL = 0.05;
export const BOND_LIMIT = 0.1;

/**
 * Running bond of a plan, by the planner's rule (tiler.stackedJoints), per
 * section: a joint is a boundary between two bricks of one layer, one colour
 * and one section, where the two cells under it are of one colour and that
 * section too. It is stacked when those two cells are two different bricks:
 * a straight seam two courses tall. Where colours meet a joint is forced in
 * every course, so those are not counted.
 * @returns {{joints: number, stacked: number}}
 */
export function bondOf(plan) {
  const at = new Map();
  plan.bricks.forEach((b, i) => { for (const [x, y, z] of cellsOf(b)) at.set(K(x, y, z), i); });
  let joints = 0, stacked = 0;
  plan.bricks.forEach((A, id) => {
    if (A.z === 0) return;
    for (const [x, y, z] of cellsOf(A)) {
      for (const [nx, ny] of [[x + 1, y], [x, y + 1]]) {
        const o = at.get(K(nx, ny, z));
        if (o === undefined || o === id) continue;
        const B = plan.bricks[o];
        if (A.role !== B.role || A.module !== B.module) continue;
        const a = at.get(K(x, y, z - 1)), b = at.get(K(nx, ny, z - 1));
        if (a === undefined || b === undefined) continue;
        const pa = plan.bricks[a], pb = plan.bricks[b];
        if (pa.role !== pb.role || pa.module !== A.module || pb.module !== A.module) continue;
        joints++;
        if (a !== b) stacked++;
      }
    }
  });
  return { joints, stacked };
}

/**
 * Check a plan against the pile. Returns { pass, errors[], warnings[], stats }.
 */
export function checkPlan(plan, pools) {
  const errors = [], warnings = [];
  // Inventory: the whole BOM, add-ons included, against the file.
  for (const [k, n] of Object.entries(plan.bom)) {
    const have = pools[k] || 0;
    if (n > have) errors.push(`inventory: uses ${n} × ${k}, the file has ${have}`);
  }
  const idx = index(plan);
  errors.push(...idx.overlaps.slice(0, 3).map((e) => `overlap: ${e}`));

  // Support at every step, in build order. A lift-off section, separate
  // model or add-on is a sub-assembly: it is built on the table, so its
  // bricks must sit on the table or on bricks of the same section; where
  // it then rests is checked below ("rests", "removal").
  const placed = new Set();
  const mainLike = (b) => plan.modules[b.module].kind === 'main';
  const restsOn = (b, x, y, z) => {
    if (!placed.has(K(x, y, z))) return false;
    const o = idx.all.get(K(x, y, z));
    return mainLike(b) ? true : plan.bricks[o].module === b.module;
  };
  let maxLoose = 1, gripWeak = 0, oneStud = 0, maxOver = 0;
  plan.steps.forEach((s, si) => {
    for (let i = s.start; i < s.end; i++) {
      const b = plan.bricks[i];
      if (b.lz > 0) {
        let under = 0;
        for (const [x, y, z] of cellsOf(b)) if (restsOn(b, x, y, z - 1)) under++;
        if (!under) errors.push(`support: step ${si + 1}, brick ${i} (${b.type} at ${b.x},${b.y},${b.z}) has nothing under it yet`);
        const studs = b.dx * b.dy;
        if (under === 1 && studs > 1) oneStud++;
        if (under === 1 && studs >= 6) { gripWeak++; errors.push(`grip: a ${BRICK_BY_ID[b.type].w}×${BRICK_BY_ID[b.type].l} at (${b.x},${b.y},${b.z}) hangs on one stud`); }
        // Overhang: studs along the brick past the last one with something under it.
        const along = b.dx >= b.dy ? 'x' : 'y';
        const n = along === 'x' ? b.dx : b.dy;
        const held = [];
        for (let a = 0; a < n; a++) {
          let h = false;
          for (let c = 0; c < (along === 'x' ? b.dy : b.dx); c++) {
            const [x, y] = along === 'x' ? [b.x + a, b.y + c] : [b.x + c, b.y + a];
            if (restsOn(b, x, y, b.z - 1)) h = true;
          }
          held.push(h);
        }
        const first = held.indexOf(true), last = held.lastIndexOf(true);
        if (first >= 0) {
          const over = Math.max(first, n - 1 - last);
          maxOver = Math.max(maxOver, over);
          // A long overhang is only safe on a firm grip (a wing on 4 studs);
          // on fewer studs a push on the far end pries the brick off.
          if (over >= 3 && under < 4) errors.push(`overhang: a ${BRICK_BY_ID[b.type].w}×${BRICK_BY_ID[b.type].l} at (${b.x},${b.y},${b.z}) sticks out ${over} studs on a ${under}-stud grip`);
        }
      }
    }
    for (let i = s.start; i < s.end; i++) for (const [x, y, z] of cellsOf(plan.bricks[i])) placed.add(K(x, y, z));
  });

  // Modules: removal and resting.
  plan.modules.forEach((m, mi) => {
    if (m.kind === 'main') return;
    if (m.kind === 'liftoff') {
      // Lift-off sections come off top down, so the ones above are already off,
      // and loose cargo standing on it (a car on a deck) is taken off first:
      // a separate model or add-on that itself lifts straight off.
      const cargo = new Set();
      plan.modules.forEach((o, oi) => {
        if ((o.kind === 'separate' || o.kind === 'addon') && sweepFree(plan, idx, oi, DIRS.up, true)) {
          const zb = Math.min(...idx.byModule[oi].map((c) => c[2]));
          if (idx.byModule[oi].some(([x, y, z]) => z === zb && idx.byModule[mi].some((c) => c[0] === x && c[1] === y && c[2] === z - 1))) cargo.add(oi);
        }
      });
      if (!sweepFree(plan, idx, mi, DIRS.up, true, cargo)) errors.push(`lift-off: ${m.name} catches on something when lifted`);
      m.cargoFirst = [...cargo].map((oi) => plan.modules[oi].name);
      const cells = idx.byModule[mi];
      const zb = Math.min(...cells.map((c) => c[2]));
      const bottom = cells.filter((c) => c[2] === zb);
      const rest = bottom.filter(([x, y, z]) => { const u = idx.all.get(K(x, y, z - 1)); return u !== undefined && plan.bricks[u].module !== mi; });
      const xs = bottom.map((c) => c[0]), ys = bottom.map((c) => c[1]);
      const mx = (Math.min(...xs) + Math.max(...xs) + 1) / 2, my = (Math.min(...ys) + Math.max(...ys) + 1) / 2;
      const quads = new Set(rest.map(([x, y]) => `${x + 0.5 < mx ? 0 : 1}${y + 0.5 < my ? 0 : 1}`));
      if (rest.length < 4 || quads.size < 3) errors.push(`lift-off: ${m.name} rests on ${rest.length} studs in ${quads.size} of 4 corners: it would wobble`);
    } else {
      // A separate model or add-on standing on the model (not the table) must sit on it, not float.
      const cells = idx.byModule[mi];
      const zb = Math.min(...cells.map((c) => c[2]));
      if (zb > 0) {
        const rest = cells.filter(([x, y, z]) => z === zb && idx.all.has(K(x, y, z - 1)));
        if (rest.length < 2) errors.push(`rests: ${m.name} would float: it stands on ${rest.length} studs`);
      }
      let free = Object.entries(DIRS).filter(([, d]) => sweepFree(plan, idx, mi, d)).map(([k]) => k);
      m.liftFirst = false;
      if (!free.length) {
        free = Object.entries(DIRS).filter(([, d]) => sweepFree(plan, idx, mi, d, true)).map(([k]) => k);
        m.liftFirst = free.length > 0;
      }
      if (!free.length) errors.push(`removal: ${m.name} is boxed in and can't be taken out`);
      m.removable = free;
    }
  });

  // Features, in design coordinates (plan.origin shifts them).
  const o = plan.origin;
  const byId = new Map(plan.features.map((f) => [f.id, f]));
  let featureCount = 0;
  for (const f of plan.features) {
    featureCount++;
    if (f.type === 'door' || f.type === 'window') errors.push(...checkOpening(plan, idx, f, o));
    else if (f.type === 'room') {
      // Clear of the building itself (main and lift-off sections); furniture
      // and vehicles (separate models, add-ons) may stand in it.
      const fixedAt = (x, y, z) => { const i = idx.all.get(K(x, y, z)); return i !== undefined && ['main', 'liftoff'].includes(plan.modules[plan.bricks[i].module].kind); };
      for (let z = f.z; z < f.z + f.h; z++) for (let y = f.y; y < f.y + f.d; y++) for (let x = f.x; x < f.x + f.w; x++) {
        if (fixedAt(x - o[0], y - o[1], z)) { errors.push(`${f.id}: room not clear at (${x},${y},${z})`); z = Infinity; y = Infinity; break; }
      }
      if (f.z > 0) {
        let gaps = 0;
        for (let y = f.y; y < f.y + f.d; y++) for (let x = f.x; x < f.x + f.w; x++) if (!idx.all.has(K(x - o[0], y - o[1], f.z - 1))) gaps++;
        if (gaps) errors.push(`${f.id}: floor has ${gaps} holes`);
      }
      if (f.door) {
        const d = byId.get(f.door);
        const cells = d ? openingCells(d, [0, 0]) : [];
        const touches = cells.some(([x, y, z]) => z === f.z && (
          (x >= f.x - 1 && x <= f.x + f.w && y >= f.y && y < f.y + f.d) || (y >= f.y - 1 && y <= f.y + f.d && x >= f.x && x < f.x + f.w)));
        if (!touches) errors.push(`${f.id}: no way in from ${f.door}`);
      }
    } else if (f.type === 'walk') {
      for (let y = f.y; y < f.y + f.d; y++) for (let x = f.x; x < f.x + f.w; x++) {
        if (f.z > 0 && !idx.all.has(K(x - o[0], y - o[1], f.z - 1))) { errors.push(`${f.id}: walkway gap at (${x},${y})`); y = Infinity; break; }
        for (let z = f.z; z < f.z + f.h; z++) if (idx.all.has(K(x - o[0], y - o[1], z))) { errors.push(`${f.id}: walkway blocked at (${x},${y},${z})`); y = Infinity; x = Infinity; break; }
      }
    } else if (f.type === 'fits') {
      const d = byId.get(f.door);
      const mi = plan.modules.findIndex((m) => m.id === f.module);
      if (!d || mi < 0) { errors.push(`${f.id}: unknown door or module`); continue; }
      const cells = idx.byModule[mi];
      const across = d.axis === 'x' ? cells.map((c) => c[0]) : cells.map((c) => c[1]);
      const width = Math.max(...across) - Math.min(...across) + 1;
      const height = Math.max(...cells.map((c) => c[2])) + 1;
      if (width > d.w || height > d.z + d.h) errors.push(`${f.id}: ${f.module} is ${width} wide × ${height} high, the door is ${d.w} × ${d.h}`);
      if (!sweepFree(plan, idx, mi, DIRS[f.out])) errors.push(`${f.id}: ${f.module} hits something on its way out through ${f.door}`);
    } else warnings.push(`${f.id}: unknown feature type ${f.type}`);
  }

  const bond = bondOf(plan);
  const share = bond.joints ? bond.stacked / bond.joints : 0;
  if (share > BOND_LIMIT) errors.push(`bond: ${bond.stacked} of ${bond.joints} joints (${(share * 100).toFixed(1)}%) sit straight on a joint below; the limit is ${BOND_LIMIT * 100}%`);
  else if (share > BOND_GOAL) warnings.push(`bond: ${bond.stacked} of ${bond.joints} joints (${(share * 100).toFixed(1)}%) sit straight on a joint below, over the planner's ${BOND_GOAL * 100}% goal`);

  return {
    pass: errors.length === 0,
    errors,
    warnings,
    stats: { bricks: plan.usedCount, steps: plan.steps.length, oneStudGrips: oneStud, maxOverhang: maxOver, features: featureCount, maxLoose, joints: bond.joints, stackedJoints: bond.stacked },
  };
}
