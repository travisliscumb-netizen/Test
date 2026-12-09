# Brick Planner

Tell it what bricks you have. It shows you what you can build, then how to
build it, one layer at a time, with a 3D model.

A static, offline-capable PWA. No server, no account, no build step. Your
brick counts are stored in this browser only.

## What it does

- **My bricks**: count 15 full-height bricks (1×1, 1×2, 1×3, 1×4, 1×6,
  1×8, 1×10, 1×12, 1×16, 2×2, 2×3, 2×4, 2×6, 2×8, 2×10) by size and
  colour, plus your wheel sets (an axle with a wheel on each end) and your
  baseplates (16×16, 32×32, 48×48). Each size row shows the part number,
  the real size and its colours. A colour is an exact LEGO colour, a
  *mixed pile* of one family (Grey, Blue, Red, Green, Yellow, Orange,
  Brown, Tan, Purple, Pink) whose shades you haven't sorted, or *colour not
  set* for a quick count. A table shows every brick by colour and size.
  Inventory files (`brick-vault-inventory-v1` JSON) can be imported and
  exported, and so can ownership files (`brick-vault-owned-inventory-v1`).
  *Load my collection* loads the collection as counted on 8 December 2026:
  2,498 bricks, the 976 from the two Creative gift boxes included, in their
  exact colours (`src/collection.js`, generated from the inventory file).
  Quick-fill piles help you try it.
- **Ideas**: an endless feed of things to build, every one made from
  bricks you own with nothing to buy, and holding together in one piece. It draws random variations of every
  design (sizes, styles, colours, extras; sizes drawn together so the
  proportions stay sensible), checks each against your pile, shrinks a
  draw that doesn't fit to the biggest size that does, and never shows the
  same model twice. Each batch puts the builds that use most of your pile
  first and says how much of it each one uses. Scroll for more, press
  *More ideas*, or *Shuffle* for a fresh mix; tap an idea to open its plan.
  For example, with the collection in `src/collection.js`, 15 batches of
  one shuffle gave 180 different ideas across 54 kinds of design, at about
  1½ seconds a batch and about 2½ seconds at most (in Node, on the
  development machine). A draw that takes more than 1½ seconds to plan is given up, so
  a batch never stalls on a design too big for your pile; a batch that
  runs out of time holds fewer than 12 ideas.
- **Models**: 102 designed builds (32 quick, 40 medium, 30 big, in 12
  categories), each planned brick for brick from the inventory file and
  frozen in a checked model pack (`batch/brick-batch-100.json`). Every model
  opens finished in 3D, seen from its entrance. **Build** then steps through
  it: earlier bricks grey, new ones outlined, the step's parts alongside, in
  3D or as flat pages. Lift-off floors and roofs can be shown raised. Each
  card says whether the pile on this device has every brick. See
  [batch/README.md](batch/README.md).
- **Gallery**: 124 designs in nine groups, each with a picture, checked
  against your pile: "Ready to build", or exactly what it still needs
  (bricks, a baseplate, wheel sets). When the full size is out of reach,
  another size that fits your bricks is offered. Search by name, filter by
  group, or show only what you can build now.
  - *Houses*: cottages, brick, stone, log and timber-frame houses, a barn
    with a gambrel roof, garages, chimneys, 1–3 storeys, flat, hip and gable
    roofs, modern villas, row houses, and houses on a baseplate with a yard,
    trees and a path.
  - *Castles*: square or round towers, battlements or cone roofs, a keep,
    ruins, a fortress keep with turrets, gatehouses.
  - *Towers*: watchtowers, spires, round and wizard's towers, lighthouses,
    skyscrapers, a clock tower.
  - *Vehicles*: hatchback, sedan, pickup, van, race car, convertible, box,
    flatbed and tanker trucks, a fire engine, single and double-decker buses,
    a tractor, a steam train, planes, boats and rockets.
  - *Gardens & nature*: trees (round, big, pine, palm, bush), gardens, a
    park with a pond, a forest, an orchard, Christmas trees.
    Also a container ship, a cruise liner and a yellow submarine.
  - *Gardens & nature*, also: an igloo, toadstools, a potted cactus and a
    volcano with lava streams.
  - *Fun & more*: pyramids, an arch bridge, stairs, a snowman, a wishing
    well, a name sign with your own text, mosaics, a heart sculpture, giant
    chess pieces, a trophy, vases and a tent.
  - *Town & landmarks*: a windmill, a corner shop with flats above, a
    fountain, street lamps, a market stall, a block of flats, a village
    church and an amphitheatre.
  - *Space & robots*: robots (small or big), a flying saucer, a radio
    telescope, a moon base and a six-wheeled moon rover.
  - *Animals*: a dog, cat, horse, cow, pig, sheep, elephant, giraffe and a
    long-necked dinosaur, and a penguin, duck, owl and chicken, each small
    or big.
- **Real LEGO colours**: every colour on screen is from the current LEGO
  palette (53 colours, `src/palette.js`), with LEGO's own colour number and
  name and the common BrickLink name, e.g. "Medium Stone Grey (194) · Light
  Bluish Gray". Multicolour (the default) shows each part of a build in the
  LEGO colour it would usually be: tan walls, Bright Red roofs, clear windows,
  trans-yellow lamps. Switch to White (shape only), any one solid LEGO
  colour, or one colour per brick size to follow the layer plans. A brick
  never spans two colours, so a multicolour plan can be built as shown.
  Transparent colours are drawn see-through. Each plan lists the bricks you
  need by size and LEGO colour, and each layer's step list names the colour.
  The Reference tab has the whole palette.
- **Build**: pick any design and set its options, or press *Biggest that
  fits my bricks*. You get:
  - the parts list compared with what you own, and a shopping list
    (bricks, baseplate, wheel sets) for anything you're short;
  - footprint and area in studs, cm², in² and ft²; for a yard, the lot,
    the house footprint and the yard area; interior floor area;
  - a 3D model with shadows that you can orbit, and step-by-step layer
    plans with the front of the build at the bottom.
- **Dimensions**: the measurements of the stud-and-tube system, every
  brick and every baseplate, with sources.
- Light and dark themes follow your system setting.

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
3. **Strength**: joints are staggered (running bond). Under 5% of
   same-colour joints sit directly on a joint below, and the test suite
   enforces that.
4. **Colour**: a brick covers cells of one colour role only.
5. **One piece**: builds without a baseplate must hold together. Bricks
   are joined only by the bricks laid across them, so a ground brick that
   nothing sits on is a loose piece: ground bricks prefer to reach the
   layer above, and a tiling that still comes apart is tried again with
   that made a rule. If it still splits, the tiler re-cuts pairs of bricks
   across the split (a 1×4 + 1×4 becomes a 1×2 + 1×6), merges them (a
   1×1 + 1×3 becomes a 1×4), or lays two neighbouring bricks' cells again
   from scratch, until it joins.

Some shapes cannot be laid under these rules, and the designs avoid them.
A round course one stud wider all round than the round course below it is
one: at each diagonal step, two overhanging studs and the corner between
them all need the same two held studs. A square that grows works (its
corner is one 2×2 on the held diagonal stud), so `lathe()` lays a course
that grows, and the course under it, square. The same holds upside down
for the ground: a round ground course with a smaller one on it has rim
studs nothing can hold, so such designs lay their ground course twice.
Painted details (spots, lights, patches) only go on studs with a stud
under them.

Search is depth-first over the first uncovered cell. That cell must be the
top-left corner of whichever brick covers it, so the branching stays small.
Scan direction alternates on alternate layers, which makes corners interlock.
When a later layer runs out of a type, the whole build is retried with a
different weighting (save small bricks, use what you have most of, compact).
The search is a heuristic. "Doesn't fit" means none of the four strategies
found an arrangement, not a proof that none exists.

Plans use only your bricks when that is possible, and fall back to buying
only when it isn't. Every plan is checked by an independent validator
(`validate()`) before it is shown.

### Colours

Sizes are planned from your size totals (all colours together). Then every
brick gets a colour from your bricks (`assignColors()` in `src/stock.js`),
in this order, each step for every brick before the next:

1. **Exact**: the LEGO colour the part of the design asks for.
2. **Mixed pile**: a pile of that colour's family (a red roof from "Red,
   mixed shades").
3. **Colour not set**: bricks whose colour you didn't record.
4. **Stand-in**: the closest colour you still have of that size, by
   distance in CIE L\*a\*b\*; see-through and solid count as further
   apart, so windows prefer glass. Closest pairs are matched first.
5. **Buy**: none of that size left. These are exactly the size shortage,
   and the shopping list gives each one in the colour the design asks for.

Multicolour shows the matched colours, so the 3D view and layer plans show
the bricks you will actually use. The Colours panel lists every stand-in,
and *Bricks by colour* becomes a pick list by pile.

Size-only saves from older versions load with every brick as colour not set.

Build generators live in `src/builds/` (one module per group) on top of the
shared voxel primitives in `src/geometry.js` (rings, discs, cones, roofs,
battlements).

## Run it

```bash
cd brick-planner
node tools/serve.mjs          # http://localhost:8124
```

The dev server sends the same security headers as production (read from
`vercel.json`), so CSP problems show up locally.

## Debug mode

Off by default. Turn it on with the switch under **Developer tools** on the
Reference tab, or open the app with `?debug=1` (`?debug=0` turns it off). It is
remembered on the device, and its code (`src/debug.js`) only loads while it is
on. Every plan then gets a debug panel under the 3D view:

- **Render passes:** shaded, base colour (unlit), clay, normals, linear depth,
  wireframe, X-ray, and analysis colours: by layer, each brick, support (how
  many studs hold each brick), seams (joints stacked on joints) and pieces.
- **Overlays:** outlines, studs, shadows, reflections, baseplate and wheels,
  bounding box, axes, stud grid, tone mapping.
- **Scene and camera:** exploded layers, exposure, pixel ratio; front, back,
  left, right, top and 3/4 views; auto-rotate.
- **Renderer stats, live:** CPU frame time, draw calls, triangles, instances,
  GPU memory (geometries, textures, shaders), canvas size, GPU and context.
- **Inspector:** click a brick in the 3D view for its size, position, role,
  LEGO colour, studs held above and below, joints and piece.
- **Plan checks:** an independent check of the plan (`src/analysis.js`):
  overlaps, floating bricks, pieces against the planner's count, bigger bricks
  hanging on one stud, stacked joints, and a bricks-per-layer chart.
- **Tools:** screenshot (PNG), a 60-frame benchmark, and the plan as JSON.

## Test it

```bash
node tests/run.mjs            # logic: dimensions, tiler, every build option, planner, wheels, svg, storage,
                              # colour stock and matching, inventory files, new designs built from the
                              # real collection, the ideas feed, plan analysis, the model pack (sizes,
                              # steps, overlaps, parts, support, running bond), offline shell, colour contrast
node tests/smoke.mjs          # headless Chromium end-to-end: ideas feed, model book, gallery, plans,
                              # debug panel, accessibility; screenshots in .shots/
node tools/check-batch.mjs    # re-plan and QA every model of the batch (about 2½ minutes)
```

## Deploy

```bash
cd brick-planner
npx vercel deploy --prod
```

## LEGO colour palette

`src/palette.js` is generated, not hand-written. LEGO colour numbers, names
and RGB values come from the LDraw colour table (LDConfig.ldr, which takes
them from LEGO Digital Designer); common names and production years from
Rebrickable's colour list. Colours last seen in a set in 2025 or later, on at
least 3,000 parts, are kept. To refresh it:

```bash
node tools/palette.mjs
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
| `src/shapes.js` | Registry of every build, parameter sanitising |
| `src/geometry.js` | Voxel shape and primitives: rings, discs, cones, roofs, battlements |
| `src/builds/*.js` | Build generators: houses, castles, towers, vehicles, nature, fun, town, space, animals and more |
| `src/ideas.js` | The endless ideas feed: random buildable variations, ranked by share of your pile |
| `src/jobs.js` | The planning jobs by name, for the worker and the no-worker fallback |
| `src/palette.js` | The LEGO colour palette (generated by `tools/palette.mjs` from LDraw and Rebrickable) |
| `src/colors.js` | Colour modes; the LEGO colour of every part of every build |
| `src/tiler.js` | Exact-cover layer tiler and validator; `bestBond` and `improveBond` for running bond (used by the batch only) |
| `src/planner.js` | Plan with a shopping list, biggest-that-fits (a halving search along the size ladder), the gallery |
| `src/stock.js` | Bricks by size and colour: colour keys, mixed piles, colour matching |
| `src/importer.js` | Read and write inventory files (`brick-vault-inventory-v1`); read ownership files (`brick-vault-owned-inventory-v1`) |
| `src/collection.js` | The collection counted on 8 December 2026 (generated by `tools/make-collection.mjs`) |
| `src/worker.js` | Runs planning off the main thread |
| `src/view3d.js` | Instanced three.js renderer with shadows and wheels, on-demand rendering, debug passes and picking |
| `src/analysis.js` | Structural checks on a plan: support, overlaps, joints, pieces |
| `src/debug.js` | The debug panel (loaded only in debug mode) |
| `src/svg.js` | Brick icons, layer plans, isometric pictures with studs and wheels |
| `src/app.js` | UI controller |
| `src/modelbook.js` | The Models tab: list, filters, the finished model, Build steps, pages, parts |
| `src/batch/*.js` | The 102 designs, their design kit, planning, QA, duplicate check, and reading the pack |
| `batch/` | The model pack, the inventory file it was planned from, QA report, catalogue and contact sheets ([batch/README.md](batch/README.md)) |
| `tools/make-collection.mjs` | Writes `src/collection.js` from `batch/inventory-source.json`, and refuses unless the two hold the same bricks |
| `tools/pile.mjs`, `tools/check-batch.mjs`, `tools/make-pack.mjs`, `tools/make-sheets.mjs` | The planning pile, batch checks, and the pack, catalogue and sheet generators |

Not affiliated with or endorsed by the LEGO Group. LEGO® is a trademark of
the LEGO Group.
