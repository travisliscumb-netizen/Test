// Runs the search-heavy planning off the main thread so the UI never freezes.
// Protocol: { id, kind: 'plan' | 'fit' | 'gallery' | 'ideas', args } -> { id, ok, result }
//           args: { inventory, stock? (bricks by size and colour, see stock.js), ... }
//           progress for 'gallery' and 'ideas': { id, progress: [done, total] }

import { planBuild, fitLargest, buildIdeas, buildGallery } from './planner.js';

self.onmessage = (event) => {
  const { id, kind, args } = event.data || {};
  try {
    let result;
    const onProgress = (d, t) => self.postMessage({ id, progress: [d, t] });
    if (kind === 'plan') result = planBuild(args.buildId, args.params, args.inventory, args.stock);
    else if (kind === 'fit') result = fitLargest(args.buildId, args.params, args.inventory, { stock: args.stock });
    else if (kind === 'gallery') result = buildGallery(args.inventory, { onProgress, stock: args.stock });
    else if (kind === 'ideas') result = buildIdeas(args.inventory, { onProgress, stock: args.stock });
    else throw new Error(`Unknown job: ${kind}`);
    self.postMessage({ id, ok: true, result });
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err && err.message || err) });
  }
};
