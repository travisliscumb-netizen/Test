// The pile the batch is planned and checked against, for the batch tools.
//
// The source of truth is the inventory file, batch/inventory-source.json
// (the Dropbox brick-vault-inventory.json). The app's "My collection"
// (src/collection.js) is the same file with the 2 × 4 bricks re-counted from
// a photo in exact colours, and the two disagree on some 2 × 4 colours. A
// design must be buildable whichever count is right, so the planning pile
// takes the smaller of the two for every size and colour family. It never
// holds more of anything than the file does. Neither source is edited.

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
  const { pools: filePools, ignored } = poolsFromFile(file);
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
      rule: 'For every size and colour family, the smaller of the inventory file and the app\'s My collection (the file with 2x4 bricks re-counted from a photo).',
      capped,
      collectionUncoloured: unknown,
    },
  };
}
