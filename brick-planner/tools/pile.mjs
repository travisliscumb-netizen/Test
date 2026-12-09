// The pile the batch is planned and checked against, for the batch tools.
//
// The source of truth is the inventory file, batch/inventory-source.json
// (the Dropbox /LEGO Inventory/brick-vault-inventory-2026-12-08.json,
// unchanged). The pile is everything the file lists as owned
// (ownedCatalogued.bricks): the everyday bricks and the two gift boxes,
// which are counted as available now at the owner's request.
//
// The app's "My collection" (src/collection.js) is generated from the same
// file by tools/make-collection.mjs. For safety the pile still takes the
// smaller of the two for every size and colour family, so it never holds
// more than either; today they are equal, and any difference is listed in
// `capped`. Neither source is edited.

import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { poolsFromFile, poolTotal } from '../src/batch/families.js';
import { poolsFromStock } from '../src/batch/pack.js';
import { parseInventory } from '../src/importer.js';
import { MY_COLLECTION } from '../src/collection.js';

export const INVENTORY_FILE = 'batch/inventory-source.json';

export function planningPile() {
  const raw = readFileSync(INVENTORY_FILE);
  const file = JSON.parse(raw);
  const { pools: filePools, ignored } = poolsFromFile(file, { owned: true });
  const { pools: collection, unknown } = poolsFromStock(parseInventory(MY_COLLECTION).stock);
  const pools = {};
  const capped = [];
  for (const [k, n] of Object.entries(filePools)) {
    const c = collection[k] || 0;
    pools[k] = Math.min(n, c);
    if (c < n) capped.push({ key: k, file: n, collection: c });
  }
  return {
    pools,
    file,
    ignored,
    capped,
    sha256: createHash('sha256').update(raw).digest('hex'),
    summary: {
      file: INVENTORY_FILE,
      asOf: file.asOf || '',
      sha256: createHash('sha256').update(raw).digest('hex'),
      fileBricks: poolTotal(filePools),
      planningBricks: poolTotal(pools),
      rule: 'Everything the inventory file lists as owned (ownedCatalogued.bricks: everyday bricks and both gift boxes, counted as available now), capped for every size and colour family by the app\'s My collection, which is generated from the same file.',
      capped,
      collectionUncoloured: unknown,
    },
  };
}
