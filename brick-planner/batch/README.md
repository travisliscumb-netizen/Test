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
  - the inventory file itself: `batch/inventory-source.json` is a byte-for-byte
    copy of your Dropbox file;
  - the existing designs and gallery, its Christmas tree designs included.
- Changed outside the batch, by the 8 December inventory update:
  - **My collection** (`src/collection.js`) is now generated from the
    inventory file by `tools/make-collection.mjs` (below);
  - the importer also reads ownership files
    (`brick-vault-owned-inventory-v1`), the file's verified baseplate, and the
    translucent light blue and dark pink of the gift boxes;
  - the tiler's last-resort repair for a plan that comes apart may now re-lay
    two neighbouring bricks with up to 4 bricks instead of 3. With the new
    pile, the 3-brick limit left an amphitheatre in the ideas feed in two
    pieces: the only 3-brick covers needed a 1 × 3 or 1 × 6, and every one
    was in use. Only plans that come apart are affected. Of 250 gallery
    plans (with a pile of 500 of every brick, and with My collection), 249
    are byte-for-byte the same as before; the other, the round tower with
    My collection, took a different path through the repair and is still
    one piece;
  - the ideas feed no longer offers an idea that comes apart. It tries a
    smaller size, or another idea, instead. The gallery still shows such a
    plan, with its note saying how many pieces it comes in;
  - the ideas feed gives each draw 1½ seconds to plan (`tile` now takes a
    `deadline`). With the bigger pile, a draw too big for it could take 15
    seconds to fail; a batch now takes about 1½ seconds, about 2½ at most, and
    a batch whose draws ran out of time is never called the end of the
    feed. Without a deadline, `tile` behaves exactly as before;
  - the smoke test's feed check, and its failure message (below).
- Brick Planner has no sharing feature, so there was nothing to touch.
- Brick Vault's Christmas and Town Builder screens are not in this
  repository, so nothing here touches them.

## Baseline

The batch was first planned against the app as it stood at commit `6ee92b2`,
the last commit before this work (v8, part 2: the endless ideas feed).

Its catalogue was 124 gallery designs (`src/planner.js`, `GALLERY`). The
duplicate check compares every new model against each of them.

| Item | Value |
|---|---|
| Inventory file | `batch/inventory-source.json`: your Dropbox `brick-vault-inventory.json`, dated 2026-12-08 |
| sha256 | `58007794da373b8af741491461a54f6c9c9b850b438a7a68c85792e859974104` |
| Bricks | 2,498: 1,522 everyday bricks and 976 from the two sealed Creative gift boxes (11045 Creative Colorful Bricks and 11044 Creative Build-and-Play Box) |
| Excluded | Baseplates, wheel sets, specialty assemblies and photo-only items. They are listed in the file but no design uses them. |

The previous file (2026-12-06, 1,462 bricks, sha256 `fbcc1138…`) was
replaced by this one. Since then the file gained 60 everyday bricks found on
8 December (40 2 × 4 and 20 2 × 2) and the gift boxes' parts lists.

## The pile the builds are planned from

The inventory file is the source of truth: no design uses more of any size
and colour than the file's owned total (`ownedCatalogued.bricks`: the
everyday bricks plus the gift boxes).

- **The gift boxes count as available now**, at your request, although the
  file notes they are sealed until 25 December. Their bricks are planned
  from the parts lists in the file; nobody has opened the boxes and counted
  them.
- **The 2 × 4 photo recount is retired**, also at your request. The 8
  December file is used as it stands. (The photo had, for example, 78 grey
  2 × 4s with the found bricks; the file says 84.)
- The gift boxes bring colours the file had no family for. Each has its own
  family, so a design that asks for Green never gets Lime: Lime, Dark Pink,
  Dark Azure, Medium Azure, Nougat (Medium Nougat), Light Orange (Bright
  Light Orange), Lavender, Translucent Light Blue and Translucent Dark Pink.
  Their Black, White, Red, Yellow and Translucent Yellow join the existing
  families.
- **My collection** is generated from the same file
  (`node tools/make-collection.mjs`), with the gift-box bricks in their
  exact LEGO colours. The tool refuses to write it unless it holds exactly
  the file's bricks in every size and colour family. `tools/pile.mjs` still
  caps the planning pile by My collection, which now changes nothing (0 of
  159 piles capped), so the two can't drift apart unnoticed.

That gives 2,498 bricks to plan from.

The bigger pile has more long bricks, so the same shapes now take fewer
bricks, and six models fell under their size class, 1 to 9 bricks short.
Relabelling them would have left 38 medium builds, under the 40 you asked
for, so each gained a feature it lacked instead:

- the pirate ship, a crow's nest on the middle mast;
- the family house, a fireplace against the back wall with a chimney above
  it;
- the supermarket, an air-conditioning unit on the roof;
- the dragon's lair, a rocky peak on the mountain top;
- the hovercraft, a red rudder behind each fan. Re-planned, its deck took a
  2 × 8 held only by the 4 studs at its far end, with 6 studs out over the
  hollow skirt: within the grip rule, but weak where you press the cabin
  on. A black keel now runs down the middle of the skirt, so the deck is
  held across its width (longest overhang now 1 stud);
- the octopus, a little treasure chest to hide under its arms (its play
  note already promised treasure).

## Using it in Brick Planner

Check out the branch, test it and run it:

```bash
git fetch origin claude/brick-batch-100
git checkout claude/brick-batch-100
cd brick-planner
npm test                 # 105 logic tests, including the model pack checks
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

### QA results (2026-12-09, against the 8 December file)

**All 102 of 102 models pass.** Three carry a running-bond warning (see
below); there are no other warnings.

| | Quick | Medium | Big | Total |
|---|---:|---:|---:|---:|
| Models | 32 | 40 | 30 | 102 |

- Categories: boats 10, vehicles 14, dinosaurs 9, animals 11, robots 8,
  space 9, castles 8, houses 5, shops 7, furniture 6, sports 6,
  adventure 9.
- 65 are built on your own and 37 together.
- 31 have lift-off sections, 36 have separate models and 8 have optional
  add-ons.
- Duplicates: none. The closest pairs share 62% (rabbit and the gallery
  penguin), 58% (monster truck and hovercraft) and 56% (robot dog and the
  gallery cow) of their cells.
- `npm test` passes 105 of 105. The pack checks re-derive the following from
  the frozen pack, independently of the planner:
  - sizes and steps;
  - overlaps;
  - parts lists within both the file and the collection;
  - support at every step;
  - running bond, per model and across the batch;
  - a picture for every model.
- `npm run smoke` passes 29 of 29 in Chromium with the production content
  policy and no console errors, in 12 of 12 runs after the fix below.
  - **A correction.** This file used to say an occasional failure (2 of 11
    runs) was the model-book check timing out on its first pictures. It
    was not: the harness printed the failing check's number one too high,
    and the check that failed was the **ideas feed**. During this update it
    failed 4 times in 15 runs, and the wait that timed out was found: the
    check required a full batch of 12 ideas, but the feed rightly ends a
    batch early when its time budget runs out, which in the test browser
    sometimes left 10.
  - The check now waits for a batch to finish, whatever its size, and
    recognises the fresh feed after Shuffle by the old cards being gone.
    Each of its waits names itself, and the feed's state, if it times out,
    and the failure message names the check.
  - The model book's first-screen pictures, drawn at once since the wrong
    diagnosis, stay as they are: it is harmless and shows them sooner.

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

Result, planned from the 8 December file: **175 of 19,602 joints stacked
(0.9%)**, and 99 of the 102 models at or under 5%. (From the 6 December file
it was 295 of 20,143, 1.5%, with six models over 5%: the bigger pile has
more long bricks to stagger with.) Three are over 5%, and the QA report and
pack flag each one:

| Model | Stacked | Where the stacked seams are |
|---|---:|---|
| UFO | 9 of 102 (8.8%) | The clear dome. Clear bricks come only as 2 × 2s and two 1 × 2s, so its courses can't overlap |
| Trawler | 6 of 85 (7.1%) | Four along the third course of the narrow blue bow, and two in the white wheelhouse. It is a small model, so six joints is 7% |
| Gatehouse | 22 of 433 (5.1%) | Spread through the thick grey walls, one to three a course |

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
  only the bricks inside were re-laid;
- after the 8 December inventory update, all sheets were regenerated, and
  the boats, animals, houses, shops and adventure sheets were looked at for
  the crow's nest, rudders, treasure chest, chimney, air-conditioning unit
  and rocky peak. The fireplace
  is inside the house and does not show on the sheet; the checks cover it
  (support, the room being clear, the parts list).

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
   - The file says the everyday bricks are "visible photo counts", not a
     census.
   - Colours are grouped into families: Grey covers light and dark bluish
     grey, and so on. A model planned in Grey may come out two-tone.
   - If a count is high, the live **Build now** check on your device is
     only as good as that count.
2. **The gift boxes are sealed.** 976 of the 2,498 bricks are the parts
   lists of two sealed boxes, counted as available now at your request.
   Nobody has checked the boxes' contents against those lists, and the file
   says they are for 25 December.

   **47 of the 102 builds need bricks from the boxes**: more of some size
   and colour than the 1,522 everyday bricks have. Most need white, red or
   black 2 × 6s, red 2 × 8s, or small red, white and black bricks. Until
   the boxes are open, these can't be built:

   - quick (4): forklift, hatching dinosaur egg, tiny helper bot, armchair;
   - medium (19): canal houseboat, hovercraft, cement mixer truck, monster
     truck, steam train, car transporter lorry, blue whale, octopus,
     jousting tournament ground, giant robot, six-legged bug bot,
     delta-wing star fighter, pizzeria, ice-cream kiosk, bunk bed, upright
     piano, kitchen, tall bookcase, basketball court;
   - big (24): paddle steamer, car ferry, pirate ship, harbour, fire
     station, little zoo, family house, apartment block, bungalow, school,
     barn, four-tower castle, castle gatehouse, rocket on its launch pad,
     moon base, observatory, corner bakery, toy shop, petrol station,
     supermarket, football stadium, swimming pool, haunted house,
     lighthouse island.

   The other 55 fit the everyday bricks alone. The app does not mark which
   is which, as you asked; the list above is from
   `poolsFromFile(file)` (everyday bricks) against each model's parts list.
3. **Long arms held by stud grip.** They pass the grip rule (4 or more
   studs under anything that sticks out 3 or more), but real clutch on a
   long lever is untested:
   - harbour, 7 studs;
   - helicopter rotor, 6;
   - building-site crane jib, 6;
   - robot arm, 6;
   - ankylosaurus, spinosaurus, catapult, piano, kitchen, hangar, drone,
     satellite, lunar lander and swimming pool, 4 each.

   Build these together and support the arm while you press it down.
4. **Small bricks on one stud.** These are allowed for bricks under 6
   studs, but they can twist:
   - treehouse 4;
   - go-kart, forklift, T. rex, lion, barn, siege tower and star fighter,
     2 each;
   - eleven others with 1.
5. **Moving parts that don't move.**
   - No specialty parts are used: no wheels, hinges, plates, slopes or
     windows. Every model is plain rectangular bricks.
   - Wheels, rotors, cranes, lids and doors are fixed bricks or openings,
     and each model's *Fixed display parts* list says which.
6. **Many builds take the last brick of a kind.** Each build fits the pile
   on its own, but the planner uses whatever fits, and many piles hold only
   one or two: there is one white 2 × 8, one white 2 × 10, one grey 2 × 10,
   one white 1 × 3, two red 2 × 10s and two clear 1 × 2s, among others.
   25 builds use the only white 2 × 8, and 40 the only grey 2 × 10. So two
   builds standing at once will often need the same brick. The live check
   on your device counts what is in use only if you take it off your pile.

## The five best builds

1. **Apartment block with lift-off floors** (`b100-apartments`). Big,
   built together, 272 bricks and a 3-brick kitchen add-on.
   - A yellow ground floor has the entrance and a flat with a kitchen
     counter.
   - Two furnished blue floors and a grey roof lift off one at a time.
   - It is the one that best shows off Lift off sections.
2. **Four-tower castle** (`b100-four-tower-castle`). Big, built together,
   203 bricks and a 5-brick flag add-on.
   - Four square corner towers are joined by thick walls, with wall-walks
     behind the battlements.
   - It has a front gateway and a courtyard with a white keep that lifts
     out.
   - A flag can go on a tower as an add-on.
3. **Fire station with fire engine** (`b100-fire-station`). Big, built
   together, 222 bricks.
   - The fire engine drives in and out of a tall engine bay; the fit is
     checked.
   - There is an office with its own door and window, and a hose tower.
   - The roof lifts off and carries a warning light.
4. **Car ferry** (`b100-car-ferry`). Big, built together, 255 bricks.
   - A green car drives aboard through a wide stern door, into an enclosed
     car deck.
   - The passenger deck lifts off, with its bridge, funnel and lifeboats.
5. **T. rex** (`b100-t-rex`). Medium, 74 bricks: the best one to build on
   your own, and the only one of the five that needs nothing from the gift
   boxes.
   - It stands on two strong legs with its tail held up.
   - It has tiny arms and an open mouth full of white teeth.

Runner-up: the **Dragon's lair** (`b100-dragon-lair`). A mountain with a lift-off top and a
rocky peak, a gold hoard and a dragon guarding the cave.

## Files

| Path | Purpose |
|---|---|
| `batch/inventory-source.json` | The inventory file the batch is planned from (unchanged copy of the Dropbox file, 8 December) |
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
| `tools/pile.mjs` | The planning pile (the file's owned total, capped by My collection) |
| `tools/make-collection.mjs` | Generates My collection (`src/collection.js`) from the inventory file |
| `tools/check-batch.mjs`, `tools/make-pack.mjs`, `tools/make-sheets.mjs` | Checks and generators |
