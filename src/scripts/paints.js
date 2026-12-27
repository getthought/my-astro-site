// The site's paints, shared by the wet paint toy and the paint mixer.
// The basics of an artist's palette, light to dark along each row of nine, plus the site's orange and a pink.
export const PAINTS = [
  ['Titanium white', '#ffffff'],
  ['Lemon yellow', '#f9ec4f'],
  ['Cadmium yellow', '#f8cf1c'],
  ['Yellow ochre', '#c98f2e'],
  ['Orange', '#ea5f2f'],
  ['Cadmium red', '#d3222a'],
  ['Alizarin crimson', '#8e1734'],
  ['Pink', '#f08db4'],
  ['Violet', '#5f3290'],
  ['Cerulean blue', '#2f95c8'],
  ['Cobalt blue', '#1f55c4'],
  ['Ultramarine', '#22298f'],
  ['Viridian', '#13705f'],
  ['Green', '#2f8a57'],
  ['Sap green', '#64802a'],
  ['Burnt sienna', '#a04a2a'],
  ['Burnt umber', '#523525'],
  ['Ivory black', '#1c1b20'],
];

// Paints only the mixer has, for the painters' palettes below. The colors are chosen by eye.
export const RARE_PAINTS = [
  ['Lead white', '#f8f3e6'],
  ['Lead-tin yellow', '#f0d768'],
  ['Cadmium orange', '#f0781f'],
  ['Vermilion', '#dc3a24'],
  ['Madder lake', '#9f2140'],
  ['Red ochre', '#9a4530'],
  ['Green earth', '#7b8f6c'],
  ['Cobalt violet', '#7e4a9c'],
  ['Cassel earth', '#40301f'],
  ['Bone black', '#211f1d'],
];

// Every paint above, in the order a visitor picks from: whites, then around the color wheel, then earths and blacks.
export const PICKING_ORDER = [
  'Titanium white',
  'Lead white',
  'Lemon yellow',
  'Lead-tin yellow',
  'Cadmium yellow',
  'Cadmium orange',
  'Orange',
  'Vermilion',
  'Cadmium red',
  'Alizarin crimson',
  'Madder lake',
  'Pink',
  'Cobalt violet',
  'Violet',
  'Ultramarine',
  'Cobalt blue',
  'Cerulean blue',
  'Viridian',
  'Green',
  'Sap green',
  'Green earth',
  'Yellow ochre',
  'Red ochre',
  'Burnt sienna',
  'Burnt umber',
  'Cassel earth',
  'Bone black',
  'Ivory black',
];

// The palettes the mixer offers. Any name from the lists above works here.
export const PALETTES = [
  {
    // White, a warm and a cool version of each primary (a split-primary palette), and three earths and darks.
    id: 'starter',
    name: 'Starter set',
    note: 'A warm and a cool version of each primary, plus white, two earths and black.',
    paints: [
      'Titanium white',
      'Lemon yellow',
      'Cadmium yellow',
      'Cadmium red',
      'Alizarin crimson',
      'Cerulean blue',
      'Ultramarine',
      'Yellow ochre',
      'Burnt umber',
      'Ivory black',
    ],
  },
  {
    // naturalpigments.com/artist-materials/zorn-palette-four-colors
    id: 'zorn',
    name: "Anders Zorn's four",
    note: 'Four paints and no blue. Black does the job instead.',
    paints: ['Lead white', 'Yellow ochre', 'Vermilion', 'Ivory black'],
  },
  {
    // nationalgallery.org.uk: The Meaning of Making, Vermeer's palette
    id: 'vermeer',
    name: 'Vermeer',
    note: 'Pigments the National Gallery found in four of his paintings, ultramarine included.',
    paints: [
      'Lead white',
      'Lead-tin yellow',
      'Yellow ochre',
      'Vermilion',
      'Madder lake',
      'Red ochre',
      'Green earth',
      'Ultramarine',
      'Bone black',
    ],
  },
  {
    // naturalpigments.com/artist-materials/rembrandt-van-rijn-color-palette
    id: 'rembrandt',
    name: 'Rembrandt',
    note: 'Mostly earths, with vermilion and lead-tin yellow for accents.',
    paints: [
      'Lead white',
      'Lead-tin yellow',
      'Yellow ochre',
      'Vermilion',
      'Red ochre',
      'Burnt sienna',
      'Burnt umber',
      'Cassel earth',
      'Bone black',
    ],
  },
  {
    // National Gallery Technical Bulletin 28: Monet's palette in the twentieth century
    id: 'monet',
    name: "Monet's Water Lilies",
    note: 'Bright paints and no black, from a late Water Lilies the National Gallery studied.',
    paints: [
      'Lead white',
      'Lemon yellow',
      'Cadmium yellow',
      'Cadmium orange',
      'Vermilion',
      'Cobalt violet',
      'Cobalt blue',
      'Ultramarine',
      'Viridian',
    ],
  },
];
