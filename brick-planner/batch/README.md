# The 100-build batch

102 new 3D builds for Brick Planner's **Models** tab: 32 quick, 40 medium and
30 big, in 12 categories. Each one is planned brick for brick from your
inventory file and checked by `tools/check-batch.mjs`. All of them are
additions: none replaces or changes an existing design.

The full list by type and size is in [CATALOGUE.md](CATALOGUE.md). There are
pictures of every model, one sheet per category, in [sheets/](sheets/).

## Delivery: a branch, nothing live

- Everything is on the branch `claude/brick-batch-100`, which has not been
  merged into anything.
- Nothing has been published. The live Brick Vault artifact was not
  republished, and no Vercel deploy was made from this branch.
- Untouched:
  - the app's inventory screens, files and storage;
  - the inventory file itself;
  - the existing designs, gallery (its Christmas tree designs included),
    ideas feed and planner. The tiler gained an opt-in mode for the batch
    (below); every gallery and planner plan is byte-for-byte the same as
    before, which was checked by hashing all 128 of them with the old and
    new tiler.
- Brick Planner has no sharing feature, so there was nothing to touch.
- Brick Vault's Christmas and Town Builder screens are not in this
  repository, so nothing here touches them.

## Baseline

The batch was planned against the app as it stood at commit `6ee92b2`, the
last commit before this work (v8, part 2: the endless ideas feed).

Its catalogue was 124 gallery designs (`src/planner.js`, `GALLERY`). The
duplicate check compares every new model against each of them.

| Item | Value |
|---|---|
| Inventory file | `batch/inventory-source.json`: your Dropbox `brick-vault-inventory.json`, dated 2026-12-06, 1,462 bricks |
| sha256 | `fbcc11385f979f27327aab995a994c6107958438ace08b272201a1f91980c877` |
| Excluded | Christmas boxes, baseplates, wheel sets and specialty assemblies. They are listed in the file but no design uses them. |

## The pile the builds are planned from

The inventory file is the source of truth: no design uses more of any size
and colour than the file lists.

The app's **My collection** (`src/collection.js`) is the same file, but with
the 2 × 4 bricks re-counted from a photo in exact colours. The two disagree
on six 2 × 4 colours:

| 2 × 4 colour | File | Photo count | Planned with |
|---|---:|---:|---:|
| Grey | 75 | 69 | 69 |
| Green | 33 | 31 | 31 |
| Yellow | 30 | 20 | 20 |
| Orange | 15 | 13 | 13 |
| Tan | 15 | 12 | 12 |
| Brown | 5 | 3 | 3 |

A build must work whichever count is right, so the planning pile takes the
smaller number for every size and colour family (`tools/pile.mjs`). That
gives 1,437 bricks.

When the batch was first planned from the file alone, 14 builds needed more
of these 2 × 4 colours than the photo count has. Re-planned from the
smaller pile, ten of them fit with other bricks and no design change. Four
designs were changed to fit: the building site, bunk bed, treasure chest and
treehouse (the details are in the git history).

## Using it in Brick Planner

Check out the branch, test it and run it:

```bash
git fetch origin claude/brick-batch-100
git checkout claude/brick-batch-100
cd brick-planner
npm test                 # 101 logic tests, including the model pack checks
npm run smoke            # 29 end-to-end checks in headless Chromium, including the Models tab
npm run serve            # then open the address it prints
```

1. Open **My bricks** and press **Load my collection**, or import your
   inventory file. The Models tab can only check builds against a pile that
   has colours.
2. Open **Models**. Every card shows one of three badges:
   - **Build now**: your pile on this device has every brick in its size
     and colour family. The check runs against whatever is on the device,
     so it updates when your counts change.
   - **Short N bricks**: something is missing, and the model's page says
     what.
   - **Fits your inventory file**: the pile on this device has no colours,
     so all that can be said is that the plan fits the file it was made
     from.
3. Tap a picture. The model opens finished, in 3D, seen from its entrance:
   drag to turn it, pinch or scroll to zoom.
4. Press **Build** to start at step 1. Each step shows:
   - the earlier steps in pale grey;
   - the step's new bricks in colour with an outline;
   - the step's parts beside the picture, as "3×", the brick, then its size
     and colour.
5. Use the step controls:
   - **3D** and **Pages** switch between the turnable model and flat
     instruction pages. Both are drawn from the same steps.
   - **Lift off sections** shows lift-off floors and roofs raised apart.
   - The left and right arrow keys step through the build.

The page also lists the play notes, the fixed display parts, the sections,
the openings, the full parts list against your pile, and how the model was
checked.

The app reads the frozen pack at `batch/brick-batch-100.json` and never
re-plans it, so what you see is exactly what passed the checks. The pack is
cached for offline use.

## Importing the pack elsewhere

`batch/brick-batch-100.json` (format `brick-planner-model-pack-v1`, about
430 KB) stands on its own: any app can import it.

Top level:

| Field | Contents |
|---|---|
| `inventory` | File, date, sha256, and the planning-pile rule with the capped piles |
| `baseline` | What the duplicate check compared against |
| `checks` | The tool, the date, `digitalOnly: true` and a note |
| `families` | Colour family → file name, LEGO colour number and hex |
| `categories`, `sizes` | Labels, and the size classes by brick count |
| `summary` | Totals by size, category and who builds |

Each model has these fields:

| Field | Contents |
|---|---|
| `id` | Stable and unique, `b100-…` |
| `name`, `category`, `size`, `difficulty`, `who` | `who` is `solo` or `together` |
| `blurb`, `play`, `fixed` | `fixed` lists the parts that are solid display pieces and don't move |
| `footprint` | `[W, D]` in studs |
| `layers`, `heightMM` | Height in bricks, and in millimetres |
| `coreBricks`, `totalBricks` | Bricks without and with the optional add-ons |
| `facing` | Which side the entrance is on: the camera and the pictures start there |
| `modules[]` | Sections: `main`, `liftoff`, `separate` or `addon`, with `at`, `note`, the brick count, and for lift-offs `cargoFirst` (loose models to take off first) |
| `features[]` | Doors, windows, rooms, walkways and fits, in plan coordinates |
| `bricks[]` | `[x, y, z, dx, dy, family, module]`; see below |
| `steps[]` | `[start, end)` ranges into `bricks`, in building order, at most 8 bricks each |
| `bom`, `bomCore` | `{ "Family\|WxL": count }`, with and without add-ons |
| `qa` | Stats, warnings, the canonical geometry key, and the nearest existing design |

In `bricks`, the origin is the front-left corner on the table. `y` runs from
front to back and `z` counts brick layers.

To check the pack against another catalogue, for example one another agent
is building in parallel, run:

```bash
node tools/check-batch.mjs --catalogue other-catalogue.json
```

It fails on any id clash, or on a model whose geometry matches one of the
other catalogue's after turning or mirroring, or shares 80% or more of its
cells with one. The format it reads is the same as `batch/geometry.json`:
`{ "models": [{ "id", "cells": [[x, y, z], …] }] }`.

## Rerunnable checks

```bash
node tools/check-batch.mjs        # plan + QA every model; writes qa-report.json and geometry.json
node tools/make-pack.mjs          # re-plan, re-check, write brick-batch-100.json and CATALOGUE.md (refuses if any model fails)
node tools/make-sheets.mjs        # contact sheets in sheets/
node tools/check-batch.mjs b100-tugboat b100-t-rex    # just these models
```

`check-batch` checks every model at every stage:

- **Inventory**: the whole parts list, add-ons included, fits the planning
  pile, by size and colour family. No colour is ever swapped and nothing is
  bought.
- **Overlaps and legal connections**:
  - no two bricks share a cell;
  - each layer is tiled exactly with real brick sizes;
  - bricks of different colours join only by stacking;
  - each section is one connected piece.
- **Running bond (staggered joints)**: see the section below. Over 5% of a
  model's joints stacked is a warning; over 10% fails it.
- **Support at every step, in building order**: every brick above the
  table rests on a brick placed in an earlier step, either in its own
  section or in the main build.
  - A brick that sticks out 3 or more studs needs at least 4 studs of grip.
  - Bricks of 6 or more studs may not hang on a single stud.
  - Spans over doors and windows rest on both sides.
  - Lift-off sections, separate models and add-ons are checked as built on
    the table.
- **Lift-off sections**:
  - each rests on 4 or more studs, spread over 3 or more corners;
  - it lifts straight up without catching;
  - loose models standing on it (a car on a deck) are taken off first, and
    the model's page says so.
- **Separate models and add-ons** stand on at least 2 studs and slide or
  lift out without snagging.
- **Promised features**:
  - doors and windows are open, with a span over them;
  - rooms are clear and floored, and reachable through their door;
  - wall-walks are clear;
  - every "fits" holds: the plane fits through the hangar door, the engine
    through the fire station's bay, the cars through the garage and the
    ferry door, the cart through the mine tunnel.
- **Size class**: 6–50 bricks for quick, 51–180 for medium, 181–1,200 for
  big. Add-ons don't count.
- **Duplicates**: each model's cells are put in a canonical form over all 8
  turns and mirror images, and compared against the 124 gallery designs and
  every other batch model. A model fails on an exact match, or if it shares
  80% or more of its cells with another (IoU).

### QA results (2026-12-07)

**All 102 of 102 models pass.** Six carry a running-bond warning (see
below); there are no other warnings.

| | Quick | Medium | Big | Total |
|---|---:|---:|---:|---:|
| Models | 32 | 40 | 30 | 102 |

- Categories: boats 10, vehicles 14, dinosaurs 9, animals 11, robots 8,
  space 9, castles 8, houses 5, shops 7, furniture 6, sports 6,
  adventure 9.
- 65 are built on your own and 37 together.
- 31 have lift-off sections, 35 have separate models and 8 have optional
  add-ons.
- Duplicates: none. The closest pairs share 62% (rabbit and the gallery
  penguin), 56% (robot dog and the gallery cow) and 52% (forklift and the
  gallery convertible) of their cells.
- `npm test` passes 101 of 101. The pack checks re-derive the following from
  the frozen pack, independently of the planner:
  - sizes and steps;
  - overlaps;
  - parts lists within both the file and the collection;
  - support at every step;
  - running bond, per model and across the batch;
  - a picture for every model.
- `npm run smoke` passes 29 of 29 in Chromium with the production content
  policy and no console errors.
  - In 2 of 11 runs, the model-book check timed out waiting for the first
    pictures. It did not happen again in 17 further runs, with diagnostics
    in place, and the cause was not found.
  - The first screen of pictures is now drawn at once, without waiting for
    the browser's scroll observer, which was the only asynchronous step in
    that wait. All 4 runs since then have passed.
  - That is evidence, not proof, that the flake is gone.

### Running bond (staggered joints)

A *stacked joint* is a seam between two bricks that sits straight on top of
a seam in the course below, so the wall has a crack two bricks tall. Only
joints between bricks of one colour and section, over cells of one colour
in that section, are counted: where two colours meet, a seam is forced in
every course. This is the same rule the planner's own test holds its walls
to (under 5%).

The first version of this batch did not check it, and measured 7.0% stacked
overall, with 35 models over 5% and the gatehouse at 26%. Three changes
fixed most of it. All are used only by the batch, so the existing planner
is unchanged:

1. **Every strategy, keep the best bond.** The tiler normally returns the
   first arrangement that works. With the batch's `bestBond` option it
   tries all its strategies, plus two that weigh seams more heavily, with
   and without "held ground", and keeps the one with the fewest stacked
   joints that still holds together.
2. **Local improvement** (`improveBond` in `src/tiler.js`). For every brick
   on a stacked joint, it re-lays that brick and one to three neighbours
   of the same colour from the same pile, with the removed bricks put
   back. A change is kept only if:
   - it leaves fewer stacked joints;
   - every new brick rests on a stud below;
   - grip and overhang are no worse than before;
   - the section still holds together.
3. **Module order.** When a well-bonded section uses up bricks a later
   section needs, the sections are tiled in reverse order before falling
   back to plain tiling.

The supermarket gained a freezer along the back wall: better bonding uses
longer bricks, so it had dropped to 178 bricks, under the big class. The
robot dog dropped to 45 bricks and is now a quick build.

Result: **295 of 20,143 joints stacked (1.5%)**, and 96 of the 102 models
at or under 5%. Six are over 5%, and the QA report and pack flag each one:

| Model | Stacked | Where the stacked seams are |
|---|---:|---|
| UFO | 9 of 102 (8.8%) | The clear dome. The file has clear bricks only as 2 × 2s, so its courses can't overlap |
| Gatehouse | 35 of 433 (8.1%) | Where the thick grey walls meet the towers. The model uses most of the 69 grey 2 × 4s, and few long grey bricks are left |
| Fire station | 43 of 532 (8.1%) | Mostly the hose tower, a red column 2 studs wide. 2 × 2s on 2 × 2s can only sit in line there. The fire engine needs some of the same scarce bricks |
| Trawler | 6 of 85 (7.1%) | One seam each at the narrow blue bow and the white wheelhouse. It is a small model, so six joints is 7% |
| Monster truck | 11 of 183 (6.0%) | The black chassis, between its long side bricks and the cross pieces |
| Paddle steamer | 20 of 382 (5.2%) | The second course of the red hull, along its length, and two in the white deckhouse |

This says where the seams are, not that no better arrangement exists. The
search is local, and larger searches were tried and found little more at
many times the cost. If one of these feels weak when built, press those
seams together and say which one, and the design can be changed.

Planning is slower as a result. `check-batch` and `make-pack` each take
about 2½ minutes for the whole batch, against about 50 seconds before. The
app is unaffected: it reads the frozen pack.

### Checked by eye

These were checked by looking at rendered pictures and screenshots, not
with real bricks:

- contact sheets of all 102 models, before and after the fix for parts at
  negative coordinates. Before the fix, parts such as the piano keyboard
  and wings had been dropped silently;
- each model's picture, its first and last steps, and the Build flow, for
  the apartments, the car ferry and the four-tower castle in 3D and in
  pages;
- the phone layout;
- after the running-bond change, the castles and shops sheets again. The
  other sheets were regenerated. Their shapes and colours are unchanged;
  only the bricks inside were re-laid.

## What is digital and what is physical

**Every check above is digital. None of these models has been assembled
with real bricks.** The checks prove the following, given the inventory
file's counts:

- the parts exist;
- no two bricks overlap;
- every brick is held by studs in the order you build;
- the promised openings, rooms and fits work on the grid.

They cannot prove:

- how firmly real bricks grip;
- how much long arms sag;
- whether the counts in the file are right.

Build the first few together and tell me what wobbles.

## Uncertain parts

1. **The inventory is an estimate.**
   - The file says these are "visible photo counts", not a census.
   - Colours are grouped into families: Grey covers light and dark bluish
     grey, and so on. A model planned in Grey may come out two-tone.
   - If a count is high, the live **Build now** check on your device is
     only as good as that count.
2. **2 × 4 counts disagree** between the file and the photo count. The
   builds use the smaller number, so they work with either, but the true
   numbers are unknown.
3. **Long arms held by stud grip.** They pass the grip rule (4 or more
   studs under anything that sticks out 3 or more), but real clutch on a
   long lever is untested:
   - harbour, 7 studs;
   - helicopter rotor, 6;
   - building-site crane jib, 6;
   - robot arm, 6;
   - hovercraft, ankylosaurus, spinosaurus, catapult, piano, hangar,
     drone, satellite, lunar lander and swimming pool, 4 each.

   Build these together and support the arm while you press it down.
4. **Small bricks on one stud.** These are allowed for bricks under 6
   studs, but they can twist:
   - treehouse 5;
   - campsite 4;
   - siege tower 3;
   - battering ram 3;
   - a few others with 1 or 2.
5. **Moving parts that don't move.**
   - No specialty parts are used: no wheels, hinges, plates, slopes or
     windows. Every model is plain rectangular bricks.
   - Wheels, rotors, cranes, lids and doors are fixed bricks or openings,
     and each model's *Fixed display parts* list says which.
6. **Scarce sizes.** The designs keep away from the scarcest parts:
   - Black 1 × 1 and 1 × 2 (6 each);
   - Clear bricks other than 2 × 2;
   - Brown and Tan 2 × 6 and 2 × 8;
   - 2 × 10s.

   A few builds take the last ones there are, and the live check will say
   if you have used them elsewhere.

## The five best builds

1. **Apartment block with lift-off floors** (`b100-apartments`). Big,
   built together, 294 bricks and a 3-brick kitchen add-on.
   - A yellow ground floor has the entrance and a flat with a kitchen
     counter.
   - Two furnished blue floors and a grey roof lift off one at a time.
   - It is the one that best shows off Lift off sections.
2. **Four-tower castle** (`b100-four-tower-castle`). Big, built together,
   206 bricks.
   - Four square corner towers are joined by thick walls, with wall-walks
     behind the battlements.
   - It has a front gateway and a courtyard with a white keep that lifts
     out.
   - A flag can go on a tower as an add-on.
3. **Fire station with fire engine** (`b100-fire-station`). Big, built
   together, 237 bricks.
   - The fire engine drives in and out of a tall engine bay; the fit is
     checked.
   - There is an office with its own door and window, and a hose tower.
   - The roof lifts off and carries a warning light.
   - It carries one of the six running-bond warnings, for its hose tower
     (above). Press that column firmly as you build it.
4. **Car ferry** (`b100-car-ferry`). Big, built together, 288 bricks.
   - A green car drives aboard through a wide stern door, into an enclosed
     car deck.
   - The passenger deck lifts off, with its bridge, funnel and lifeboats.
5. **T. rex** (`b100-t-rex`). Medium, 74 bricks: the best one to build on
   your own.
   - It stands on two strong legs with its tail held up.
   - It has tiny arms and an open mouth full of white teeth.

Runner-up: the **Dragon's lair** (`b100-dragon-lair`). A mountain with a lift-off top, a gold
hoard and a dragon guarding the cave.

## Files

| Path | Purpose |
|---|---|
| `batch/inventory-source.json` | The inventory file the batch is planned from (unchanged copy of the Dropbox file) |
| `batch/brick-batch-100.json` | The model pack: frozen plans, steps, parts lists, QA facts |
| `batch/CATALOGUE.md` | Every model by type and size (generated) |
| `batch/qa-report.json` | Per-model QA results (generated by `check-batch`) |
| `batch/geometry.json` | Cells of every model, for duplicate checks by other catalogues |
| `batch/sheets/*.png` | Contact sheets, one per category (generated) |
| `src/batch/kit.js` | Design kit: sections, boxes, walls, openings, roofs, hulls, animals |
| `src/batch/models/*.js` | The 102 designs, by category |
| `src/batch/catalogue.js` | The batch list, categories and size classes |
| `src/batch/plan.js` | Plans a model section by section from the pile, in colour families |
| `src/batch/qa.js` | The QA checks |
| `src/batch/dupes.js` | Canonical geometry keys and similarity, for the duplicate check |
| `src/batch/families.js` | The inventory file's colour families |
| `src/batch/pack.js` | Reading the pack in the app: plans, entrance side, turning, pile check, step parts, lift-off view |
| `src/modelbook.js` | The Models tab |
| `tools/pile.mjs` | The planning pile (file capped by My collection) |
| `tools/check-batch.mjs`, `tools/make-pack.mjs`, `tools/make-sheets.mjs` | Checks and generators |
