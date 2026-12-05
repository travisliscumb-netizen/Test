// Runs the search-heavy planning off the main thread so the UI never freezes.
// Protocol: { id, kind: 'plan' | 'fit' | 'ideas', args } -> { id, ok, result }
//           progress for 'ideas': { id, progress: [done, total] }

import { planBuild, fitLargest, buildIdeas } from './planner.js';

self.onmessage = (event) => {
  const { id, kind, args } = event.data || {};
  try {
    let result;
    if (kind === 'plan') result = planBuild(args.buildId, args.params, args.inventory);
    else if (kind === 'fit') result = fitLargest(args.buildId, args.params, args.inventory);
    else if (kind === 'ideas') result = buildIdeas(args.inventory, { onProgress: (d, t) => self.postMessage({ id, progress: [d, t] }) });
    else throw new Error(`Unknown job: ${kind}`);
    self.postMessage({ id, ok: true, result });
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err && err.message || err) });
  }
};
