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
  ['Zinc white', '#fafcfb'],
  ['Lemon chrome', '#f6e23a'],
  ['Chrome yellow', '#f4b41a'],
  ['Geranium lake', '#cf1a4c'],
  ['Prussian blue', '#14304f'],
  ['Emerald green', '#35a574'],
  ['Azurite', '#3a73a3'],
  ['Verdigris', '#2f8f7f'],
  ['Charcoal black', '#25272b'],
  ['Strontium yellow', '#f3e768'],
  ['Manganese blue', '#168fc0'],
  ['Aluminum', '#a7aaad'],
];

// Every paint above, in the order a visitor picks from: whites, then around the color wheel, then earths and blacks.
export const PICKING_ORDER = [
  'Titanium white',
  'Lead white',
  'Zinc white',
  'Lemon yellow',
  'Lemon chrome',
  'Strontium yellow',
  'Lead-tin yellow',
  'Cadmium yellow',
  'Chrome yellow',
  'Cadmium orange',
  'Orange',
  'Vermilion',
  'Cadmium red',
  'Alizarin crimson',
  'Madder lake',
  'Geranium lake',
  'Pink',
  'Cobalt violet',
  'Violet',
  'Ultramarine',
  'Prussian blue',
  'Azurite',
  'Cobalt blue',
  'Cerulean blue',
  'Manganese blue',
  'Viridian',
  'Verdigris',
  'Emerald green',
  'Green',
  'Sap green',
  'Green earth',
  'Yellow ochre',
  'Red ochre',
  'Burnt sienna',
  'Burnt umber',
  'Cassel earth',
  'Bone black',
  'Charcoal black',
  'Ivory black',
  'Aluminum',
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
  {
    // Ordered from Arles, April 1888: vangoghletters.org/vg/letters/let593/letter.html
    // Found in Field with Irises near Arles: doi.org/10.1186/s40494-018-0181-6
    id: 'van-gogh',
    name: 'Van Gogh',
    note: 'Paints from his years in the south of France. One of the reds faded, and changed his paintings.',
    paints: [
      'Zinc white',
      'Lemon chrome',
      'Chrome yellow',
      'Vermilion',
      'Geranium lake',
      'Ultramarine',
      'Cobalt blue',
      'Prussian blue',
      'Emerald green',
      'Viridian',
    ],
  },
  {
    // Found in the National Gallery's Virgin of the Rocks, Technical Bulletin 32:
    // nationalgallery.org.uk/upload/pdf/keith_roy_morrison_schade2011.pdf
    id: 'leonardo',
    name: 'Leonardo da Vinci',
    note: 'Pigments the National Gallery found in his Virgin of the Rocks.',
    paints: [
      'Lead white',
      'Lead-tin yellow',
      'Vermilion',
      'Madder lake',
      'Azurite',
      'Ultramarine',
      'Verdigris',
      'Cassel earth',
      'Charcoal black',
    ],
  },
  {
    // From two paintings. The Blue Room, 1901: doi.org/10.1186/s40494-017-0126-5
    // Les Demoiselles d'Avignon, 1907: moma.org/research/conservation/demoiselles/analysis_1.html
    id: 'picasso',
    name: 'Picasso',
    note: 'Paints from his early years, found in The Blue Room and Les Demoiselles d’Avignon.',
    paints: [
      'Lead white',
      'Cadmium yellow',
      'Yellow ochre',
      'Red ochre',
      'Vermilion',
      'Prussian blue',
      'Ultramarine',
      'Cobalt blue',
      'Viridian',
      'Bone black',
    ],
  },
  {
    // Found in The Temptation of Saint Anthony, 1946: mdpi.com/2571-9408/9/2/85
    // The study names earths, a chromium green and a carbon black in general terms, so the ones here stand in.
    id: 'dali',
    name: 'Dalí',
    note: 'Based on a study of The Temptation of Saint Anthony: cool blues, earths and a pale yellow.',
    paints: [
      'Lead white',
      'Zinc white',
      'Strontium yellow',
      'Yellow ochre',
      'Red ochre',
      'Burnt umber',
      'Cerulean blue',
      'Cobalt blue',
      'Viridian',
      'Charcoal black',
    ],
  },
  {
    // Found in Number 1A, 1948: doi.org/10.1186/s40494-016-0105-2. Red ochre stands in for its brick red.
    id: 'pollock',
    name: 'Pollock',
    note: 'Colors from Number 1A, 1948, with aluminum paint and a blue that was only identified in 2025.',
    paints: [
      'Titanium white',
      'Cadmium yellow',
      'Cadmium red',
      'Red ochre',
      'Manganese blue',
      'Aluminum',
      'Bone black',
    ],
  },
];

// Palettes that only the lessons in /learn/ put out. The mixer's own menu doesn't list them.
export const LESSON_PALETTES = [
  {
    // Red, yellow and blue as a child's paint set has them, plus white for lighter colors.
    id: 'primaries',
    name: 'Red, yellow, blue and white',
    note: 'The three primaries and white. Every color in this lesson comes from these four.',
    paints: ['Titanium white', 'Lemon yellow', 'Cadmium red', 'Ultramarine'],
  },
];
