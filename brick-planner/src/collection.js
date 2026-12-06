// The collection counted on 6 December 2026, as an inventory file
// (see importer.js), loaded by the "My collection" button.
//
// Every size except 2 × 4 is the Dropbox file /LEGO Inventory/
// brick-vault-inventory.json as it was that day: photo counts with shades
// grouped into families. 2 × 4 is the count from the photo of the tray of
// 2 × 4 bricks, in exact LEGO colours; the "Green", "Brown", "Pink" and
// "Yellow" lines there are bricks whose exact shade the photo could not settle.

export const MY_COLLECTION = Object.freeze({
  format: 'brick-vault-inventory-v1',
  asOf: '2026-12-06',
  notes: 'Visible photo counts. An estimate, not a manufacturer part-ID census. Dark shades are grouped; specialty assemblies count as one item and are not included in the brick total. 2x4 replaced by the tray photo count in exact LEGO colours.',
  bricks: {
    '1x1': { Pink: 11, Grey: 10, Green: 10, Brown: 10, Yellow: 8, White: 7, Black: 6, Purple: 6, Red: 3, Tan: 1, Orange: 1 },
    '1x2': { Grey: 69, Red: 43, Blue: 33, White: 29, Green: 26, Orange: 15, Yellow: 13, Brown: 8, Black: 6, Tan: 5, Pink: 4, Clear: 2, Purple: 1 },
    '1x3': { Tan: 4, Blue: 3, White: 1, Red: 1, Orange: 1, Yellow: 1, Black: 1, Grey: 1 },
    '1x4': { Grey: 22, Yellow: 13, Blue: 10, White: 7, Red: 5, Orange: 4, Brown: 4, Pink: 3, Green: 2, Purple: 2, Tan: 1, Black: 1 },
    '1x6': { Grey: 6, White: 5, Red: 3, Brown: 3, Black: 2, Tan: 2, Orange: 1, Yellow: 1 },
    '1x8': { Grey: 4, White: 3, Blue: 2, Black: 1, Red: 1 },
    '1x10': { Grey: 4, Black: 1 },
    '1x12': { Grey: 2, White: 2, Tan: 1, Yellow: 1 },
    '1x16': { Grey: 1, White: 1 },
    '2x2': { Red: 77, Blue: 51, Grey: 47, Yellow: 45, White: 41, 'Translucent yellow': 31, Green: 29, Clear: 28, Black: 27, Orange: 23, Brown: 23, Pink: 14, Purple: 7, Tan: 2 },
    '2x3': { Blue: 27, Grey: 20, Black: 20, Red: 18, White: 16, Green: 14, Yellow: 14, Brown: 8, Tan: 1 },
    '2x4': {
      'Black (26)': 50, 'Bright Blue (23)': 45, 'Dark Stone Grey (199)': 42, 'White (1)': 39, 'Medium Stone Grey (194)': 27,
      'Bright Red (21)': 27, 'Bright Yellow (24)': 18, 'New Dark Red (154)': 14, 'Bright Orange (106)': 13,
      'Bright Yellowish Green (119)': 13, 'Flame Yellowish Orange (191)': 12, 'Earth Blue (140)': 9, 'Earth Green (141)': 9,
      'Dark Azur (321)': 9, 'Brick Yellow (5)': 8, 'Medium Lilac (268)': 6, 'Sand Yellow (138)': 4, 'Lavender (325)': 3,
      'Medium Azur (322)': 3, Green: 9, Brown: 3, Pink: 3, Yellow: 2,
    },
    '2x6': { Grey: 15, Black: 6, Green: 4, Red: 4, Blue: 3, White: 2, Yellow: 2, Tan: 1 },
    '2x8': { Grey: 3, Blue: 3, Red: 3, White: 1, Yellow: 1 },
    '2x10': { Red: 2, Grey: 1, White: 1 },
  },
  specialty: {
    'Windows, frames and panes': 54, 'Ladders and fence sections': 20, 'Barred and lattice pieces': 17, 'White arches': 13,
    'Wheels and axle assemblies': 10, Doors: 7, 'Red canoes': 2, 'Brown treasure chests': 2, Tree: 1, 'Striped barriers': 2, 'Other accessories': 7,
  },
});
