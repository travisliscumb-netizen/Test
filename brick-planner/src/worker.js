// Runs the search-heavy planning off the main thread so the UI never freezes.
// Protocol: { id, kind: 'plan' | 'fit' | 'gallery' | 'ideas' | 'feed', args } -> { id, ok, result }
//           args: { inventory, stock? (bricks by size and colour, see stock.js), ... }
//           'feed' args add { seed, batch, seen } (see ideas.js)
//           progress for 'gallery' and 'ideas': { id, progress: [done, total] }

import { runPlannerJob } from './jobs.js';

self.onmessage = (event) => {
  const { id, kind, args } = event.data || {};
  try {
    const result = runPlannerJob(kind, args, (d, t) => self.postMessage({ id, progress: [d, t] }));
    self.postMessage({ id, ok: true, result });
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err && err.message || err) });
  }
};
