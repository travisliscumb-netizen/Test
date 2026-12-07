// Registry of every build generator. Each build returns a voxel Shape (see
// geometry.js) that the tiler turns into bricks. The generators live in
// src/builds/, one module per group.
//
// Orientation: the front of every build is the y = 0 side, which faces the
// viewer in the 3D view and the thumbnails. Vehicles point towards +x.

import { HOUSE_BUILDS, houseLot } from './builds/houses.js';
import { CASTLE_BUILDS } from './builds/castles.js';
import { TOWER_BUILDS } from './builds/towers.js';
import { VEHICLE_BUILDS } from './builds/vehicles.js';
import { NATURE_BUILDS, TREE_SIZES, addTree } from './builds/nature.js';
import { FUN_BUILDS, cleanSignText } from './builds/fun.js';
import { TOWN_BUILDS } from './builds/town.js';
import { SPACE_BUILDS } from './builds/space.js';
import { ANIMAL_BUILDS } from './builds/animals.js';
import { MORE_BUILDS } from './builds/more.js';
import { Shape, clampInt } from './geometry.js';

export const BUILDS = [...HOUSE_BUILDS, ...CASTLE_BUILDS, ...TOWER_BUILDS, ...VEHICLE_BUILDS, ...NATURE_BUILDS, ...FUN_BUILDS,
  ...TOWN_BUILDS, ...SPACE_BUILDS, ...ANIMAL_BUILDS, ...MORE_BUILDS];

export const BUILD_BY_ID = Object.fromEntries(BUILDS.map((b) => [b.id, b]));

export function defaultParams(build) {
  return Object.fromEntries(build.params.map((p) => [p.key, p.default]));
}

/** Coerce user input into a valid parameter set for a build. */
export function sanitizeParams(build, raw = {}) {
  const out = {};
  for (const p of build.params) {
    const v = raw[p.key];
    if (p.type === 'int') out[p.key] = v === undefined || v === '' ? p.default : clampInt(v, p.min, p.max);
    else if (p.type === 'bool') out[p.key] = v === undefined ? p.default : v === true || v === 'true' || v === 1;
    else if (p.type === 'text') out[p.key] = v === undefined ? p.default : cleanSignText(v);
    else if (p.type === 'select') {
      // Older saves stored the house door as a checkbox.
      const legacy = typeof v === 'boolean' && p.key === 'door' ? (v ? 'single' : 'none') : v;
      const hit = p.options.find(([val]) => String(val) === String(legacy));
      out[p.key] = hit ? hit[0] : p.default;
    }
  }
  return out;
}

export { Shape, houseLot, TREE_SIZES, addTree };
