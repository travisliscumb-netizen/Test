# Brick Planner

Tell it what bricks you have. It shows you what you can build, then how to
build it, one layer at a time, with a 3D model.

A static, offline-capable PWA. No server, no account, no build step. Your
brick counts are stored in this browser only.

## What it does

- **My bricks**: count 11 common full-height bricks (1×1, 1×2, 1×3, 1×4,
  1×6, 1×8, 2×2, 2×3, 2×4, 2×6, 2×8). Each row shows the part number and the
  real size in millimetres.
- **Ideas**: the largest version of each build your pile can make, ranked by
  how much of the pile it uses. Builds: house (several styles), castle,
  tower, step pyramid, arch bridge, staircase.
- **Build**: size any build yourself, or press *Biggest that fits my bricks*.
  You get:
  - the brick list, compared with what you own;
  - a shopping list for anything you're short (the plan uses your bricks first);
  - the footprint in studs, cm, inches, and its area in cm², in² and ft²,
    plus the interior floor area for houses, castles and towers;
  - a 3D model you can orbit, and step-by-step layer plans (the layer below
    in grey, each new brick labelled with its size).
- **Dimensions**: the measurements of the stud-and-tube system and of every
  brick, with sources.

"Square footage" is the physical area the model covers on your table, not a
scaled real-world house.

## How the planner works

Each build is a parametric voxel shape (layers of 1-stud cells). The tiler
(`src/tiler.js`) covers each layer exactly with real bricks, under three rules:

1. **Inventory**: never more of a type than you have. In plan mode, extra
   bricks are allowed but go on the shopping list.
2. **Support**: every brick above the ground rests on at least one stud of
   the layer below. By induction, the whole model connects to the ground.
   Lintels over doors and windows, corbelled arches and stepped roofs follow
   from this rule.
3. **Strength**: joints are staggered (running bond). Under 5% of joints sit
   directly on a joint below, and the test suite enforces that.

Search is depth-first over the first uncovered cell. That cell must be the
top-left corner of whichever brick covers it, so the branching stays small.
Scan direction alternates on alternate layers, which makes corners interlock.
When a later layer runs out of a type, the whole build is retried with a
different weighting (save small bricks, use what you have most of, compact).
The search is a heuristic. "Doesn't fit" means none of the four strategies
found an arrangement, not a proof that none exists.

Every plan is checked by an independent validator (`validate()`) before it is
shown.

## Run it

```bash
cd brick-planner
node tools/serve.mjs          # http://localhost:8124
```

The dev server sends the same security headers as production (read from
`vercel.json`), so CSP problems show up locally.

## Test it

```bash
node tests/run.mjs            # logic: dimensions, tiler, shapes, planner, svg, storage
node tests/smoke.mjs          # headless Chromium end-to-end, screenshots in .shots/
```

## Deploy

```bash
cd brick-planner
npx vercel deploy --prod
```

## three.js

The 3D view uses three.js, tree-shaken and minified into
`vendor/three.bundle.js` (about 570 KB, MIT licence in
`vendor/LICENSE-three.txt`). It is committed, so the app has no build step. To
change the three.js version, edit `package.json`, then run:

```bash
npm install && node tools/vendor.mjs
```

## Files

| Path | Purpose |
| --- | --- |
| `src/bricks.js` | Catalog, system dimensions, area and height maths, research notes |
| `src/shapes.js` | Build generators (house, castle, tower, pyramid, bridge, stairs) |
| `src/tiler.js` | Exact-cover layer tiler and validator |
| `src/planner.js` | Plan with a shopping list, biggest-that-fits, ranked ideas |
| `src/worker.js` | Runs planning off the main thread |
| `src/view3d.js` | Instanced three.js renderer, on-demand rendering |
| `src/svg.js` | Brick icons, layer plans, isometric thumbnails |
| `src/app.js` | UI controller |

Not affiliated with or endorsed by the LEGO Group. LEGO® is a trademark of
the LEGO Group.
