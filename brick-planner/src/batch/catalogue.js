// The 100-build batch: every model, its category and its size class.
// Ids are stable and unique ("b100-" + a slug): the app, the import bundle
// and the duplicate checker all key on them.

import { BOATS } from './models/boats.js';
import { VEHICLES } from './models/vehicles.js';
import { DINOSAURS } from './models/dinos.js';
import { ANIMALS } from './models/animals.js';
import { HOUSES } from './models/houses.js';
import { CASTLES } from './models/castles.js';
import { ROBOTS } from './models/robots.js';
import { SPACE } from './models/space.js';
import { SHOPS } from './models/shops.js';
import { FURNITURE } from './models/furniture.js';
import { SPORTS } from './models/sports.js';
import { ADVENTURE } from './models/adventure.js';

export const CATEGORIES = Object.freeze({
  boats: 'Boats',
  vehicles: 'Vehicles',
  dinosaurs: 'Dinosaurs',
  animals: 'Animals',
  robots: 'Robots',
  space: 'Space',
  castles: 'Castles',
  houses: 'Houses',
  shops: 'Shops',
  furniture: 'Furniture',
  sports: 'Sports',
  adventure: 'Adventure',
});

/** Size classes by brick count (add-ons not counted). */
export const SIZES = Object.freeze({
  quick: { label: 'Quick build', min: 6, max: 50 },
  medium: { label: 'Medium build', min: 51, max: 180 },
  big: { label: 'Big build', min: 181, max: 1200 },
});

export const BATCH = Object.freeze([...BOATS, ...VEHICLES, ...DINOSAURS, ...ANIMALS, ...HOUSES, ...CASTLES, ...ROBOTS, ...SPACE, ...SHOPS, ...FURNITURE, ...SPORTS, ...ADVENTURE]);
export const BATCH_BY_ID = Object.freeze(Object.fromEntries(BATCH.map((m) => [m.id, m])));
