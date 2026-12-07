// The planning jobs, by name: the one place that maps a job to its function,
// used by the worker and by the app when it has to run a job itself (no
// worker). Protocol: kind and args in, the result out; onProgress(done, total)
// for the long jobs.

import { planBuild, fitLargest, buildIdeas, buildGallery } from './planner.js';
import { ideaBatch } from './ideas.js';

export function runPlannerJob(kind, args, onProgress) {
  if (kind === 'plan') return planBuild(args.buildId, args.params, args.inventory, args.stock);
  if (kind === 'fit') return fitLargest(args.buildId, args.params, args.inventory, { stock: args.stock });
  if (kind === 'gallery') return buildGallery(args.inventory, { onProgress, stock: args.stock });
  if (kind === 'ideas') return buildIdeas(args.inventory, { onProgress, stock: args.stock });
  if (kind === 'feed') return ideaBatch(args.inventory, { stock: args.stock, seed: args.seed, batch: args.batch, seen: args.seen });
  throw new Error(`Unknown job: ${kind}`);
}
