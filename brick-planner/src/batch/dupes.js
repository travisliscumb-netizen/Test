// Duplicate geometry: two models are the same if their filled cells match
// after any of the 8 turns and mirror images of the footprint, colour
// ignored. Near-duplicates: models of the same size (after a turn or
// mirror) sharing most of their cells.

const SYMS = [
  (x, y, W, D) => [x, y], (x, y, W, D) => [W - 1 - x, y], (x, y, W, D) => [x, D - 1 - y], (x, y, W, D) => [W - 1 - x, D - 1 - y],
  (x, y, W, D) => [y, x], (x, y, W, D) => [D - 1 - y, x], (x, y, W, D) => [y, W - 1 - x], (x, y, W, D) => [D - 1 - y, W - 1 - x],
];

/** Normalised cells: array of [x,y,z] with min x/y/z at 0. */
export function normCells(cells) {
  let mx = Infinity, my = Infinity, mz = Infinity;
  for (const [x, y, z] of cells) { mx = Math.min(mx, x); my = Math.min(my, y); mz = Math.min(mz, z); }
  return cells.map(([x, y, z]) => [x - mx, y - my, z - mz]);
}

/** Every turn/mirror of a cell set as { dims: "WxDxH", set: Set<string> }. */
export function variants(cells) {
  const n = normCells(cells);
  let W = 0, D = 0, H = 0;
  for (const [x, y, z] of n) { W = Math.max(W, x + 1); D = Math.max(D, y + 1); H = Math.max(H, z + 1); }
  return SYMS.map((f) => {
    const set = new Set();
    let w = 0, d = 0;
    for (const [x, y, z] of n) { const [a, b] = f(x, y, W, D); set.add(`${a},${b},${z}`); w = Math.max(w, a + 1); d = Math.max(d, b + 1); }
    return { dims: `${w}x${d}x${H}`, set };
  });
}

/** A canonical key, the same for every turn and mirror image. */
export function canonicalKey(cells) {
  const keys = variants(cells).map((v) => `${v.dims}|${[...v.set].sort().join(';')}`);
  keys.sort();
  let h = 0x811c9dc5;
  for (let i = 0; i < keys[0].length; i++) h = Math.imul(h ^ keys[0].charCodeAt(i), 0x01000193) >>> 0;
  return `${keys[0].split('|')[0]}:${h.toString(36)}:${cells.length}`;
}

/** Best overlap (intersection over union) between two cell sets over all turns/mirrors of b. */
export function similarity(a, b) {
  const va = variants(a)[0];
  let best = 0;
  for (const vb of variants(b)) {
    if (vb.dims !== va.dims) continue;
    let inter = 0;
    for (const k of vb.set) if (va.set.has(k)) inter++;
    best = Math.max(best, inter / (va.set.size + vb.set.size - inter));
  }
  return best;
}

/** All filled cells of a batch model's modules, at their places. */
export function modelCells(built) {
  const out = [];
  for (const m of built.modules) {
    const [ax, ay, oz] = m.at || [0, 0, 0];
    const ox = ax - (m.off || 0), oy = ay - (m.off || 0);
    m.shape.layers.forEach((layer, z) => {
      for (const k of layer.keys()) out.push([(k % 4096) + ox, Math.floor(k / 4096) + oy, z + oz]);
    });
  }
  return out;
}

/** Cells of a classic (gallery) shape. */
export function shapeCells(shape) {
  const out = [];
  shape.layers.forEach((layer, z) => { for (const k of layer.keys()) out.push([k % 4096, Math.floor(k / 4096), z]); });
  return out;
}
