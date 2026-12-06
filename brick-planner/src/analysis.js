// Structural analysis of a finished plan, worked out from its bricks alone
// (it does not trust the tiler). Used by the debug panel's checks and its
// support, seam and piece views, and by the tests as an independent check.
//
// Terms:
//   contact  one stud of overlap between a brick and a brick directly above or below it
//   floating a brick above the first layer with no contact below it
//   weak     a brick of two or more studs, above the first layer, held by a single stud below
//            (a 1×1 only has one stud, so one stud holds it completely)
//   joint    a vertical face where two different bricks in one layer meet, one stud long
//   stacked  a joint with the same joint directly below it (the weak spot running bond avoids)
//   piece    bricks joined through contacts; bricks on a baseplate all join through the plate

const KEY = 4096;
const key = (x, y) => y * KEY + x;

/**
 * @param {{bricks: Array<{x:number,y:number,z:number,dx:number,dy:number,type:string,role:string}>, baseplate?: object}} plan
 */
export function analyzePlan(plan) {
  const bricks = plan.bricks || [];
  const n = bricks.length;
  const layerCount = bricks.reduce((m, b) => Math.max(m, b.z + 1), 0);
  const occ = Array.from({ length: layerCount }, () => new Map());
  const overlaps = [];
  bricks.forEach((b, i) => {
    for (let j = 0; j < b.dy; j++) for (let k = 0; k < b.dx; k++) {
      const c = key(b.x + k, b.y + j), other = occ[b.z].get(c);
      if (other !== undefined) overlaps.push([other, i, b.x + k, b.y + j, b.z]);
      else occ[b.z].set(c, i);
    }
  });

  const below = new Int32Array(n), above = new Int32Array(n);
  const parent = Int32Array.from({ length: n + 1 }, (_, i) => i); // n = the baseplate
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const join = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[ra] = rb; };
  bricks.forEach((b, i) => {
    if (b.z === 0) { if (plan.baseplate) join(i, n); return; }
    const under = occ[b.z - 1];
    for (let j = 0; j < b.dy; j++) for (let k = 0; k < b.dx; k++) {
      const o = under.get(key(b.x + k, b.y + j));
      if (o === undefined) continue;
      below[i]++; above[o]++;
      join(i, o);
    }
  });

  // Pieces, numbered 0.. in order of first brick; the baseplate's piece counts once.
  const pieceOf = new Int32Array(n);
  const ids = new Map();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    if (!ids.has(r)) ids.set(r, ids.size);
    pieceOf[i] = ids.get(r);
  }

  // Joints, counted once each from the -x / -y side, and whether they stack.
  const joints = new Int32Array(n), stacked = new Int32Array(n);
  let jointTotal = 0, stackedTotal = 0;
  const jointAt = (z, a, b) => {
    if (z < 0) return false;
    const ia = occ[z].get(a), ib = occ[z].get(b);
    return ia !== undefined && ib !== undefined && ia !== ib;
  };
  for (let z = 0; z < layerCount; z++) {
    for (const [c, i] of occ[z]) {
      for (const d of [1, KEY]) {
        const nb = c + d, o = occ[z].get(nb);
        if (o === undefined || o === i) continue;
        joints[i]++; joints[o]++; jointTotal++;
        if (jointAt(z - 1, c, nb)) { stacked[i]++; stacked[o]++; stackedTotal++; }
      }
    }
  }

  const floating = [], weak = [];
  const perLayer = new Array(layerCount).fill(0);
  bricks.forEach((b, i) => {
    perLayer[b.z]++;
    if (b.z === 0) return;
    if (below[i] === 0) floating.push(i);
    else if (below[i] === 1 && b.dx * b.dy > 1) weak.push(i);
  });

  return {
    bricks: n,
    layers: layerCount,
    perLayer,
    overlaps,
    floating,
    weak,
    pieces: ids.size,
    joints: jointTotal,
    stackedJoints: stackedTotal,
    stackedShare: jointTotal ? stackedTotal / jointTotal : 0,
    below, above, pieceOf, brickJoints: joints, brickStacked: stacked,
  };
}

/** How firmly a brick is held, as a band for the support view: by the share of its studs with a brick under them. */
export function supportBand(a, i, b) {
  if (b.z === 0) return 'ground';
  const held = a.below[i], studs = b.dx * b.dy;
  if (held === 0) return 'floating';
  if (held === 1 && studs > 1) return 'weak';
  return held * 2 >= studs ? 'strong' : 'partial';
}

export const SUPPORT_COLORS = Object.freeze({
  ground: '#1e5aa8', strong: '#00852b', partial: '#fac80a', weak: '#d67923', floating: '#b40000',
});
export const SUPPORT_LABELS = Object.freeze({
  ground: 'First layer', strong: 'Half or more of its studs held', partial: 'Less than half held',
  weak: 'Held by one stud', floating: 'Nothing below',
});
