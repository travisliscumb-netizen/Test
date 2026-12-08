// Planning a batch model: each module (the main build, a lift-off floor, a
// separate vehicle, an optional add-on) is tiled on its own from what is
// left of the pile after the modules before it, so the combined bill of
// materials never uses a brick twice. Every brick comes from the pile of its
// own size and colour family (tiler byColor mode): nothing is bought and no
// colour is swapped. A model either plans exactly from the file or fails.

import { BRICKS, BRICK_BY_ID, stackHeightMM, areaFromStuds } from '../bricks.js';
import { tile, validate, components } from '../tiler.js';
import { familyHex } from './families.js';

export const MODULE_KINDS = Object.freeze({
  main: 'Main build',
  liftoff: 'Lift-off section',
  separate: 'Separate model',
  addon: 'Optional add-on',
});

const SIZE_ORDER = new Map(BRICKS.map((b, i) => [b.id, i]));

/** Steps of at most `max` bricks: each layer of each module, cut into neighbouring groups. */
function makeSteps(bricks, max) {
  const steps = [];
  const ordered = [];
  const groups = new Map(); // "module|z" → bricks, in module then layer order
  for (const b of bricks) {
    const k = `${b.module}|${b.lz}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(b);
  }
  const keys = [...groups.keys()].sort((p, q) => {
    const [ma, za] = p.split('|').map(Number), [mb, zb] = q.split('|').map(Number);
    return ma - mb || za - zb;
  });
  for (const k of keys) {
    const g = groups.get(k);
    // Neighbouring bricks together: sweep round the layer's centre, so a
    // step is one stretch of wall rather than bricks scattered everywhere.
    let cx = 0, cy = 0;
    for (const b of g) { cx += b.x + b.dx / 2; cy += b.y + b.dy / 2; }
    cx /= g.length; cy /= g.length;
    const ang = (b) => Math.atan2(b.y + b.dy / 2 - cy, b.x + b.dx / 2 - cx);
    g.sort((p, q) => ang(p) - ang(q) || p.y - q.y || p.x - q.x);
    const parts = Math.ceil(g.length / max);
    const per = Math.ceil(g.length / parts);
    for (let i = 0; i < g.length; i += per) {
      const chunk = g.slice(i, i + per);
      const start = ordered.length;
      ordered.push(...chunk);
      steps.push({ start, end: ordered.length, module: chunk[0].module, z: chunk[0].z, lz: chunk[0].lz });
    }
  }
  return { ordered, steps };
}

/** Parts of a set of bricks: { "Red|2x4": n }. */
export function bomOf(bricks) {
  const out = {};
  for (const b of bricks) { const k = `${b.role}|${b.type}`; out[k] = (out[k] || 0) + 1; }
  return out;
}

/** BOM keys in a stable reading order: by size (catalogue order), then colour. */
export function bomRows(bom) {
  return Object.entries(bom).map(([k, n]) => { const [fam, type] = k.split('|'); return { fam, type, n }; })
    .sort((a, b) => SIZE_ORDER.get(a.type) - SIZE_ORDER.get(b.type) || a.fam.localeCompare(b.fam));
}

/**
 * Plan a model from a pile ({ "Red|2x4": 40, ... }).
 * @returns {{ok: true, ...} | {ok: false, reason: string, module?: string}}
 */
/**
 * Tile every module in turn from what the ones before it left. Modules
 * before `plainBefore` take the first arrangement that works (plain `tile`);
 * the rest take the best-bonded one (`bestBond`).
 */
function tileModules(mods, pools, plainBefore, order = mods.map((_, i) => i)) {
  const remaining = { ...pools };
  const tiled = [];
  for (const mi of order) {
    const m = mods[mi];
    if (!MODULE_KINDS[m.kind]) return { ok: false, at: mi, reason: `Module ${m.id}: unknown kind ${m.kind}` };
    const shape = m.shape;
    if (!shape.cellCount()) return { ok: false, at: mi, reason: `Module ${m.id} is empty` };
    const res = tile(shape, remaining, { connected: true, byColor: true, overhang: 30, bestBond: mi >= plainBefore, pins: m.pins || [] });
    const fail = (reason) => ({ ok: false, at: mi, module: m.id, reason: `Module ${m.id}: ${reason}` });
    if (!res.ok) return fail(`no arrangement from the pile at layer ${res.layer + 1}${res.pin ? ' (pinned span)' : ''}`);
    const errs = validate(shape, res, remaining, { byColor: true });
    if (errs.length) return fail(errs[0]);
    if (Object.keys(res.bought).length) return fail(`short of ${Object.keys(res.bought).join(', ')}`);
    const pieces = components(shape, res.bricks);
    if (pieces !== 1) return { ok: false, at: mi, module: m.id, reason: `Module ${m.id} comes apart into ${pieces} pieces` };
    for (const [k, n] of Object.entries(res.used)) remaining[k] -= n;
    tiled[mi] = res;
  }
  return { ok: true, tiled, remaining };
}

export function planModel(model, pools, { maxStep } = {}) {
  const built = model.build();
  const mods = built.modules;
  // Best bond everywhere first. A well-bonded module can use up bricks a
  // later one needs: then the modules are tiled last to first (the small
  // ones, usually, claim their bricks first); failing that, the modules
  // before the one that failed take their first working arrangement, and as
  // a last resort every module does. Positions never change, only which
  // module gets which of the pile's bricks.
  let t = tileModules(mods, pools, 0);
  if (!t.ok && mods.length > 1) {
    const back = tileModules(mods, pools, 0, mods.map((_, i) => mods.length - 1 - i));
    if (back.ok) t = back;
  }
  if (!t.ok && t.at > 0) t = tileModules(mods, pools, t.at);
  if (!t.ok) t = tileModules(mods, pools, mods.length);
  if (!t.ok) {
    const { at, ...failure } = t;
    return failure;
  }
  const { remaining } = t;
  const world = [];
  const modules = [];
  for (let mi = 0; mi < mods.length; mi++) {
    const m = mods[mi];
    const res = t.tiled[mi];
    const [ax, ay, oz] = m.at || [0, 0, 0];
    const ox = ax - (m.off || 0), oy = ay - (m.off || 0);
    for (const b of res.bricks) {
      world.push({ ...b, x: b.x + ox, y: b.y + oy, z: b.z + oz, lz: b.z, module: mi, color: familyHex(b.role) });
    }
    modules.push({ id: m.id, name: m.name, kind: m.kind, at: [ax, ay, oz], note: m.note || '', bricks: res.bricks.length, used: res.used });
  }
  // Normalise to the origin (designs may leave a margin).
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = 0;
  for (const b of world) {
    minX = Math.min(minX, b.x); minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.dx); maxY = Math.max(maxY, b.y + b.dy); maxZ = Math.max(maxZ, b.z + 1);
  }
  for (const b of world) { b.x -= minX; b.y -= minY; }
  for (const m of modules) { m.at = [m.at[0] - minX, m.at[1] - minY, m.at[2]]; }
  const max = maxStep || (model.size === 'quick' ? 6 : 8);
  const { ordered, steps } = makeSteps(world, max);
  const W = maxX - minX, D = maxY - minY;
  const bom = bomOf(ordered);
  const core = ordered.filter((b) => mods[b.module].kind !== 'addon');
  return {
    ok: true,
    buildId: model.id,
    batch: true,
    origin: [minX, minY],
    bricks: ordered,
    steps,
    modules,
    footprintStuds: [W, D],
    footprint: areaFromStuds(W, D),
    layers: maxZ,
    heightMM: stackHeightMM(maxZ, true),
    baseplate: null,
    wheels: null,
    bom,
    bomCore: bomOf(core),
    usedCount: ordered.length,
    coreCount: core.length,
    remaining,
    features: built.features || [],
  };
}

/** World cells of a plan: Map "x,y,z" → brick index. */
export function cellMap(bricks, upto = bricks.length) {
  const m = new Map();
  for (let i = 0; i < upto; i++) {
    const b = bricks[i];
    for (let j = 0; j < b.dy; j++) for (let k = 0; k < b.dx; k++) m.set(`${b.x + k},${b.y + j},${b.z}`, i);
  }
  return m;
}

export const brickName = (type) => { const t = BRICK_BY_ID[type]; return `${t.w}×${t.l}`; };
