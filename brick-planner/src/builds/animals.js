// Animals: four-legged animals built from one recipe with a table of
// proportions, and birds. Every animal faces +x (its head at the right).
//
// The body stands on four corner legs, so its first course is a frame: rails
// along each side over the legs and cross-pieces over the front and back
// legs, every brick resting on a leg. The next course is solid, each brick
// spanning the frame from side to side. Patches, tusks and the like start on
// that solid course, so every painted stud has a stud under it. Everything
// else steps out one stud at a time.

import { Shape, hash3, scaleShape } from '../geometry.js';

// L × W body on legs `leg` bricks tall; `body` bricks deep; a neck `neck`
// bricks tall at the front (0: the head sits on the body), and a head
// hl long × hw wide × hh tall that reaches one stud past the body's front.
const SPECIES = {
  dog: { name: 'Dog', L: 8, W: 4, leg: 3, body: 3, neck: 1, hl: 3, hw: 4, hh: 3, ears: true, tail: 2, role: 'a-dog' },
  cat: { name: 'Cat', L: 7, W: 4, leg: 2, body: 3, neck: 1, hl: 3, hw: 4, hh: 2, ears: true, tail: 4, role: 'a-cat' },
  horse: { name: 'Horse', L: 10, W: 4, leg: 5, body: 3, neck: 3, hl: 4, hw: 4, hh: 2, ears: true, tail: 2, role: 'a-horse' },
  cow: { name: 'Cow', L: 10, W: 6, leg: 4, body: 4, neck: 0, hl: 3, hw: 4, hh: 3, ears: true, tail: 1, role: 'a-cow', spots: 'a-spot' },
  pig: { name: 'Pig', L: 8, W: 6, leg: 2, body: 4, neck: 0, hl: 3, hw: 4, hh: 3, ears: true, tail: 1, role: 'a-pig', snout: 'a-snout' },
  sheep: { name: 'Sheep', L: 8, W: 6, leg: 3, body: 4, neck: 0, hl: 3, hw: 4, hh: 3, ears: false, tail: 1, role: 'a-sheep', head: 'a-face' },
  elephant: { name: 'Elephant', L: 10, W: 6, leg: 5, body: 5, neck: 0, hl: 3, hw: 8, hh: 4, ears: false, tail: 1, role: 'a-elephant', trunk: true },
  giraffe: { name: 'Giraffe', L: 8, W: 4, leg: 6, body: 3, neck: 7, hl: 4, hw: 4, hh: 2, ears: true, tail: 1, role: 'a-giraffe', spots: 'a-spot2' },
  dinosaur: { name: 'Long-necked dinosaur', L: 10, W: 4, leg: 4, body: 4, neck: 6, hl: 3, hw: 4, hh: 2, ears: false, tail: 'ground', role: 'a-dino', diagonal: true },
};
export const SPECIES_NAMES = Object.keys(SPECIES);
export const SPECIES_LABEL = Object.fromEntries(SPECIES_NAMES.map((k) => [k, SPECIES[k].name]));

function animal(sp) {
  const ox = sp.tail === 'ground' ? sp.leg : 1; // room for the tail at the back
  const oy = sp.hw > sp.W ? (sp.hw - sp.W) / 2 : 0; // room for wide ears
  const reach = sp.diagonal ? sp.neck + 2 : 1; // how far the head reaches past the body
  const s = new Shape(ox + sp.L + reach, Math.max(sp.W, sp.hw));
  const { L, W, role } = sp;
  const top = sp.leg + sp.body - 1; // top layer of the body
  // Legs: 2 × 1 posts at the four corners.
  for (let z = 0; z < sp.leg; z++) {
    for (const x of [ox, ox + L - 2]) for (const y of [oy, oy + W - 1]) { s.add(x, y, z, role); s.add(x + 1, y, z, role); }
  }
  s.ring(ox, oy, L, W, 1, sp.leg, role);
  for (let z = sp.leg + 1; z <= top; z++) s.rect(ox, oy, L, W, z, role);
  if (sp.spots) {
    for (let z = sp.leg + 1; z <= top; z++) for (let x = ox; x < ox + L; x++) for (const y of [oy, oy + W - 1]) {
      if (hash3(x, y, z, 11) < 0.3) s.paint(x, y, z, sp.spots);
    }
  }
  const headRole = sp.head || role;
  let hz, hx; // head's bottom layer and its front x
  if (sp.diagonal) {
    // A long neck rising one stud forward per layer, 2 studs wide.
    for (let k = 1; k <= sp.neck; k++) s.rect(ox + L - 2 + k, oy + W / 2 - 1, 2, 2, top + k, role);
    hz = top + sp.neck + 1;
    hx = ox + L + sp.neck;
  } else {
    // The neck is as wide as the head, so the head only overhangs front and
    // back (a doubled-up animal would otherwise overhang two studs a side).
    const ny = (Math.max(sp.W, sp.hw) - sp.hw) / 2;
    for (let k = 1; k <= sp.neck; k++) s.rect(ox + L - 2, ny, 2, sp.hw, top + k, role);
    hz = sp.neck ? top + sp.neck + 1 : top;
    hx = ox + L;
  }
  const hy = (Math.max(sp.W, sp.hw) - sp.hw) / 2;
  for (let z = hz; z < hz + sp.hh; z++) s.rect(hx - sp.hl + 1, hy, sp.hl, sp.hw, z, headRole);
  const eyeZ = hz + sp.hh - 1;
  s.paint(hx - 1, hy, eyeZ, 'eye'); s.paint(hx - 1, hy + sp.hw - 1, eyeZ, 'eye');
  if (sp.snout) { const my = hy + sp.hw / 2 - 1; s.paint(hx, my, hz + 1, sp.snout); s.paint(hx, my + 1, hz + 1, sp.snout); }
  if (sp.ears) { s.add(hx - sp.hl + 1, hy, hz + sp.hh, headRole); s.add(hx - sp.hl + 1, hy + sp.hw - 1, hz + sp.hh, headRole); }
  if (sp.trunk) {
    // A trunk down to the ground, two studs side by side under the head's front.
    const my = oy + W / 2 - 1;
    for (let z = 0; z < hz; z++) { s.add(hx, my, z, role); s.add(hx, my + 1, z, role); }
    s.paint(hx - 1, oy, sp.leg + 1, 'trim'); s.paint(hx - 1, oy + W - 1, sp.leg + 1, 'trim');
  }
  const ty = oy + W / 2 - 1;
  if (sp.tail === 'ground') {
    // A tail sloping down to the ground, one stud back per layer. Its top
    // course reaches one stud under the body, so the body's frame sits on it.
    for (let z = 0; z < sp.leg; z++) { const x = ox - (sp.leg - z); s.add(x, ty, z, role); s.add(x + 1, ty, z, role); s.add(x, ty + 1, z, role); s.add(x + 1, ty + 1, z, role); }
  } else {
    s.add(ox - 1, ty, top, role); s.add(ox - 1, ty + 1, top, role);
    for (let k = 1; k < sp.tail; k++) { s.add(ox - 1, ty, top + k, role); s.add(ox - 1, ty + 1, top + k, role); }
  }
  return s.trim();
}

// Birds, each by hand on a small grid, facing +x... except the penguin and
// the owl, which face the viewer (-y).
const BIRDS = {
  penguin: { name: 'Penguin', build() {
    const s = new Shape(6, 5);
    for (let z = 0; z < 6; z++) s.rect(1, 1, 4, 4, z, 'a-penguin');
    for (let z = 1; z < 5; z++) { s.paint(2, 1, z, 'trim'); s.paint(3, 1, z, 'trim'); }
    for (let x = 1; x < 5; x++) s.paint(x, 1, 0, 'beak');
    for (let z = 2; z < 5; z++) { s.add(0, 2, z, 'a-penguin'); s.add(0, 3, z, 'a-penguin'); s.add(5, 2, z, 'a-penguin'); s.add(5, 3, z, 'a-penguin'); }
    for (let z = 6; z < 8; z++) s.rect(1, 1, 4, 4, z, 'a-penguin');
    s.paint(2, 1, 7, 'trim'); s.paint(3, 1, 7, 'trim');
    s.paint(2, 1, 6, 'beak'); s.paint(3, 1, 6, 'beak');
    return s;
  } },
  duck: { name: 'Duck', build() {
    const s = new Shape(8, 4);
    for (let z = 0; z < 3; z++) s.rect(0, 0, 6, 4, z, 'a-duck');
    s.rect(4, 1, 2, 2, 3, 'a-duck');
    for (let z = 4; z < 6; z++) s.rect(3, 0, 4, 4, z, 'a-duck');
    s.paint(6, 1, 5, 'beak'); s.paint(6, 2, 5, 'beak');
    s.paint(5, 0, 5, 'eye'); s.paint(5, 3, 5, 'eye');
    s.add(0, 1, 3, 'a-duck'); s.add(0, 2, 3, 'a-duck');
    return s;
  } },
  owl: { name: 'Owl', build() {
    const s = new Shape(4, 4);
    for (let z = 0; z < 6; z++) s.rect(0, 0, 4, 4, z, 'a-owl');
    for (let x = 0; x < 4; x++) s.paint(x, 0, 0, 'beak');
    for (let z = 1; z < 4; z++) { s.paint(1, 0, z, 'a-owl2'); s.paint(2, 0, z, 'a-owl2'); }
    s.paint(0, 0, 4, 'trim'); s.paint(3, 0, 4, 'trim'); s.paint(1, 0, 4, 'eye'); s.paint(2, 0, 4, 'eye');
    s.paint(1, 0, 3, 'beak'); s.paint(2, 0, 3, 'a-owl');
    s.rect(0, 0, 1, 2, 6, 'a-owl'); s.rect(3, 0, 1, 2, 6, 'a-owl');
    return s;
  } },
  chicken: { name: 'Chicken', build() {
    const s = new Shape(6, 4);
    s.rect(1, 1, 3, 2, 0, 'beak');
    for (let z = 1; z < 4; z++) s.rect(0, 0, 5, 4, z, 'a-hen');
    for (let z = 4; z < 6; z++) s.rect(3, 1, 2, 2, z, 'a-hen');
    s.add(3, 1, 6, 'stripe'); s.add(4, 1, 6, 'stripe');
    s.paint(4, 1, 4, 'beak'); s.paint(4, 2, 4, 'beak');
    s.paint(4, 1, 5, 'eye');
    for (let z = 4; z < 6; z++) { s.add(0, 1, z, 'a-hen'); s.add(0, 2, z, 'a-hen'); }
    return s;
  } },
};
export const BIRD_NAMES = Object.keys(BIRDS);
export const BIRD_LABEL = Object.fromEntries(BIRD_NAMES.map((k) => [k, BIRDS[k].name]));

const SCALES = [[1, 'Small'], [2, 'Big']];
const scaleOf = (p) => (Number(p.scale) === 2 ? 2 : 1);

export const ANIMAL_BUILDS = [
  {
    id: 'animal',
    name: 'Animal',
    group: 'animals',
    blurb: 'Four-legged animals from one recipe: a dog, cat, horse, cow, pig, sheep, elephant, giraffe or long-necked dinosaur. Big doubles every stud.',
    params: [
      { key: 'species', label: 'Animal', type: 'select', options: SPECIES_NAMES.map((k) => [k, SPECIES[k].name]), default: 'dog' },
      { key: 'scale', label: 'Size', type: 'select', options: SCALES, default: 1 },
    ],
    build(p) { return scaleShape(animal(SPECIES[p.species] || SPECIES.dog), scaleOf(p)); },
    metrics(p) { const b = this.build(p).bounds(); return { footprint: [b.w, b.d], interior: [0, 0] }; },
    ladder(p) { return SCALES.map(([k]) => ({ ...p, scale: k })); },
  },
  {
    id: 'bird',
    name: 'Bird',
    group: 'animals',
    blurb: 'A penguin, a duck, an owl or a chicken, with eyes, a beak and feet. Big doubles every stud.',
    params: [
      { key: 'species', label: 'Bird', type: 'select', options: BIRD_NAMES.map((k) => [k, BIRDS[k].name]), default: 'penguin' },
      { key: 'scale', label: 'Size', type: 'select', options: SCALES, default: 1 },
    ],
    build(p) { return scaleShape((BIRDS[p.species] || BIRDS.penguin).build(), scaleOf(p)); },
    metrics(p) { const b = this.build(p).bounds(); return { footprint: [b.w, b.d], interior: [0, 0] }; },
    ladder(p) { return SCALES.map(([k]) => ({ ...p, scale: k })); },
  },
];
