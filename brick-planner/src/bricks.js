// Brick catalog and the physical measurements of the stud-and-tube system.
//
// All lengths are in millimetres unless a name says otherwise. The nominal
// grid values are the ones the system is designed around; measured values
// (stud pitch 7.985 mm, brick height 9.582 mm) are within a few hundredths of
// a millimetre and are listed in REFERENCE for completeness.

import { COLOR_BY_ID } from './palette.js';

export const SYSTEM = Object.freeze({
  studPitch: 8.0,        // centre-to-centre distance between studs
  clearance: 0.1,        // removed from each outer face, so parts sit 0.2 mm apart
  brickHeight: 9.6,      // body height, stud excluded
  plateHeight: 3.2,      // one third of a brick
  studDiameter: 4.8,     // nominal; measured studs come out at 4.87–4.90
  studHeight: 1.7,       // references give 1.6–1.8
  ldu: 0.4,              // LDraw unit: stud = 20 LDU, brick = 24 LDU, plate = 8 LDU
});

// Outer diameter of the round tubes under 2-wide bricks. The tube sits in the
// gap between four studs and touches all of them, so it is fixed by geometry:
// diagonal stud spacing minus one stud diameter.
export const TUBE_OUTER_DIAMETER = SYSTEM.studPitch * Math.SQRT2 - SYSTEM.studDiameter;

const MM_PER_INCH = 25.4;
const MM2_PER_FT2 = (12 * MM_PER_INCH) ** 2;

// Full-height bricks, ordered from small to large. `w` is the short side and
// `l` the long side, in studs. Part numbers are the design IDs used by
// BrickLink, Rebrickable and the LDraw library.
export const BRICKS = Object.freeze([
  { id: '1x1', w: 1, l: 1, part: '3005', name: 'Brick 1 × 1' },
  { id: '1x2', w: 1, l: 2, part: '3004', name: 'Brick 1 × 2' },
  { id: '1x3', w: 1, l: 3, part: '3622', name: 'Brick 1 × 3' },
  { id: '1x4', w: 1, l: 4, part: '3010', name: 'Brick 1 × 4' },
  { id: '1x6', w: 1, l: 6, part: '3009', name: 'Brick 1 × 6' },
  { id: '1x8', w: 1, l: 8, part: '3008', name: 'Brick 1 × 8' },
  { id: '1x10', w: 1, l: 10, part: '6111', name: 'Brick 1 × 10' },
  { id: '1x12', w: 1, l: 12, part: '6112', name: 'Brick 1 × 12' },
  { id: '1x16', w: 1, l: 16, part: '2465', name: 'Brick 1 × 16' },
  { id: '2x2', w: 2, l: 2, part: '3003', name: 'Brick 2 × 2' },
  { id: '2x3', w: 2, l: 3, part: '3002', name: 'Brick 2 × 3' },
  { id: '2x4', w: 2, l: 4, part: '3001', name: 'Brick 2 × 4' },
  { id: '2x6', w: 2, l: 6, part: '2456', name: 'Brick 2 × 6' },
  { id: '2x8', w: 2, l: 8, part: '3007', name: 'Brick 2 × 8' },
  { id: '2x10', w: 2, l: 10, part: '3006', name: 'Brick 2 × 10' },
].map((b) => Object.freeze({ ...b, studs: b.w * b.l })));

export const BRICK_BY_ID = Object.freeze(Object.fromEntries(BRICKS.map((b) => [b.id, b])));

// Baseplates: thin plates with studs on top, used as the ground under a
// build (a yard, a garden). Design IDs as listed by BrickLink and Brick Architect.
// Colours vary by set; the app draws them green.
export const BASEPLATES = Object.freeze([
  { id: 'bp16', size: 16, part: '3867', name: 'Baseplate 16 × 16' },
  { id: 'bp32', size: 32, part: '3811', name: 'Baseplate 32 × 32' },
  { id: 'bp48', size: 48, part: '4186', name: 'Baseplate 48 × 48' },
].map(Object.freeze));
export const BASEPLATE_BY_ID = Object.freeze(Object.fromEntries(BASEPLATES.map((b) => [b.id, b])));
export const BASEPLATE_BY_SIZE = Object.freeze(Object.fromEntries(BASEPLATES.map((b) => [b.size, b])));

// Wheels are counted as sets: one axle with a wheel on each end, clipped under
// a vehicle's chassis. Any wheel set works; the classic one is a 2 × 2 plate
// with wheel holders (part 4600) with two wheels.
export const WHEEL_SET = Object.freeze({ id: 'wheels', part: '4600', name: 'Wheel set (axle with 2 wheels)' });

export const BRICK_IDS = Object.freeze(BRICKS.map((b) => b.id));
export const PART_IDS = Object.freeze([...BRICK_IDS, ...BASEPLATES.map((b) => b.id), WHEEL_SET.id]);

// One LEGO colour per brick size, so a step in the instructions can say
// "the yellow ones are 1 × 1". LEGO colour numbers, chosen to stay distinct.
export const TYPE_LEGO = Object.freeze({
  '1x1': 24, '1x2': 106, '1x3': 119, '1x4': 37, '1x6': 322, '1x8': 23, '1x10': 268, '1x12': 107, '1x16': 154,
  '2x2': 21, '2x3': 221, '2x4': 5, '2x6': 194, '2x8': 192, '2x10': 141,
});
export const TYPE_COLORS = Object.freeze(Object.fromEntries(Object.entries(TYPE_LEGO).map(([t, id]) => [t, COLOR_BY_ID[id].hex])));

/** Size along one grid axis, for `n` studs: n × pitch minus the clearance on both ends. */
export function spanMM(n) {
  return n * SYSTEM.studPitch - 2 * SYSTEM.clearance;
}

/** Physical measurements of one brick type. */
export function brickDimensions(brick) {
  const width = spanMM(brick.w);
  const length = spanMM(brick.l);
  const height = SYSTEM.brickHeight;
  return {
    width, length, height,
    heightWithStuds: height + SYSTEM.studHeight,
    footprintMM2: width * length,
    envelopeMM3: width * length * height,
    studs: brick.studs,
    lengthLDU: brick.l * 20, widthLDU: brick.w * 20, heightLDU: 24,
  };
}

/** Footprint of a W × D stud area, plus the same area in other units. */
export function areaFromStuds(wStuds, dStuds) {
  const w = spanMM(wStuds), d = spanMM(dStuds);
  const mm2 = wStuds > 0 && dStuds > 0 ? w * d : 0;
  return {
    studs: wStuds * dStuds,
    widthMM: wStuds > 0 ? w : 0,
    depthMM: dStuds > 0 ? d : 0,
    cm2: mm2 / 100,
    in2: mm2 / (MM_PER_INCH ** 2),
    ft2: mm2 / MM2_PER_FT2,
  };
}

/**
 * Interior floor area: the grid cells inside the walls. Interior space is
 * bounded by brick faces, so the clearance is added back on both sides.
 */
export function interiorArea(wStuds, dStuds) {
  if (wStuds <= 0 || dStuds <= 0) return { studs: 0, cm2: 0, in2: 0, ft2: 0, widthMM: 0, depthMM: 0 };
  const w = wStuds * SYSTEM.studPitch + 2 * SYSTEM.clearance;
  const d = dStuds * SYSTEM.studPitch + 2 * SYSTEM.clearance;
  const mm2 = w * d;
  return { studs: wStuds * dStuds, widthMM: w, depthMM: d, cm2: mm2 / 100, in2: mm2 / (MM_PER_INCH ** 2), ft2: mm2 / MM2_PER_FT2 };
}

/** Height of `layers` stacked bricks, with or without the top studs. */
export function stackHeightMM(layers, withStuds = true) {
  if (layers <= 0) return 0;
  return layers * SYSTEM.brickHeight + (withStuds ? SYSTEM.studHeight : 0);
}

export const mmToIn = (mm) => mm / MM_PER_INCH;

// Research notes shown on the Reference screen.
export const REFERENCE = Object.freeze({
  facts: [
    ['Stud pitch', '8.0 mm nominal (measured 7.985–7.986 mm)'],
    ['Brick height (no stud)', '9.6 mm nominal (measured 9.582 mm)'],
    ['Plate height', '3.2 mm, so 3 plates = 1 brick (measured 3.194 mm)'],
    ['Stud diameter', '4.8 mm nominal; measured 4.87–4.90 mm; some references round to 5 mm'],
    ['Stud height', '≈ 1.7 mm (references range 1.6–1.8 mm)'],
    ['Clearance', '0.1 mm off every outer face: a 1 × 1 is 7.8 mm wide, a 2 × 4 is 31.8 × 15.8 mm'],
    ['Width : height', '8 : 9.6 = 5 : 6. Five plates stacked (16 mm) equal two studs of width'],
    ['Wall thickness', '≈ 1.5 mm (one reference); sources disagree, 1.2–1.6 mm'],
    ['Bottom tube outer Ø', `${TUBE_OUTER_DIAMETER.toFixed(2)} mm, fixed by geometry (8√2 − 4.8). One reference lists 6.31 mm`],
    ['LDraw unit (LDU)', '0.4 mm: stud pitch 20 LDU, brick 24 LDU, plate 8 LDU'],
    ['Material', 'ABS plastic'],
    ['Combinations', 'Six 2 × 4 bricks of one colour connect in 915,103,765 ways (Eilers & Abrahamsen, 2005)'],
  ],
  sources: [
    ['Brickfact: LEGO brick dimensions', 'https://brickfact.com/blog/guidebooks/lego-brick-dimensions'],
    ['Orion Robots: LEGO specifications', 'https://orionrobots.co.uk/wiki/lego_specifications.html'],
    ['LUGNET FAQ: dimensions', 'https://www.lugnet.com/~330/FAQ/Build/dimensions'],
    ['BrickLink: stud dimensions and standards', 'https://www.bricklink.com/help.asp?helpID=261'],
    ['Søren Eilers: A LEGO counting problem', 'https://web.math.ku.dk/~eilers/lego.html'],
    ['Brick Architect part guide', 'https://brickarchitect.com/parts/3001'],
  ],
});

// Quick-fill piles on the My bricks tab. Shared with the tests, so "Huge
// collection" is checked to build every design in the gallery.
export const INVENTORY_PRESETS = Object.freeze({
  clear: {},
  example: { '2x4': 10, '2x2': 4, '1x1': 8 },
  hundred: { '2x4': 100 },
  tub: { '1x1': 40, '1x2': 80, '1x3': 30, '1x4': 60, '1x6': 30, '1x8': 20, '2x2': 80, '2x3': 40, '2x4': 200, '2x6': 30, '2x8': 20, bp16: 1, bp32: 1, wheels: 4 },
  huge: { '1x1': 400, '1x2': 300, '1x3': 120, '1x4': 250, '1x6': 120, '1x8': 80, '2x2': 300, '2x3': 150, '2x4': 800, '2x6': 120, '2x8': 80, bp16: 2, bp32: 2, bp48: 1, wheels: 8 },
});
