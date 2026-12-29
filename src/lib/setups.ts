// A painter's whole setup for the wet paint toy: paints, mixes, brushes, canvas, and drawings of their paintings.
// Links look like /experiments/wet-paint/#setup=van-gogh&drawing=sunflowers. Leave the drawing out for the first one,
// or use drawing=blank for a bare canvas. Only draw from paintings that are out of copyright.
import type { ImageMetadata } from 'astro';
import { getImage } from 'astro:assets';
import bedroomPainting from '../assets/painters/van-gogh-bedroom.jpg';
import starryNightPainting from '../assets/painters/van-gogh-starry-night.jpg';
import sunflowersPainting from '../assets/painters/van-gogh-sunflowers-vase.jpg';
import bedroom from '../assets/setups/bedroom.svg?url';
import starryNight from '../assets/setups/starry-night.svg?url';
import sunflowers from '../assets/setups/sunflowers.svg?url';
import { PAINTERS } from './painters';
import { paletteNamed } from './recipes';

interface Drawing {
  id: string;
  name: string;
  details: string;
  alt: string;
  /** The outline, and its width and height. */
  src: string;
  size: [number, number];
  painting: ImageMetadata;
  source: string;
  /** Colors to have ready, as amounts of the painter's own paints. At most eight. */
  mixes: Record<string, Record<string, number>>;
}
interface Setup {
  /** Matches the painter in painters.ts and the palette in paints.js. */
  id: string;
  whose: string;
  /** A name from GROUNDS in wet-paint.js. */
  ground: string;
  /** Tip and thickness go by their names in wet-paint.js. width is in the drawing's own units, so a brush keeps its size beside the picture on any screen. The first is on hand at the start. */
  brushes: { name: string; tip: string; width: number; body: string }[];
  drawings: Drawing[];
}

export const SETUPS: Setup[] = [
  {
    id: 'van-gogh',
    whose: 'Van Gogh’s',
    ground: 'Primed canvas',
    brushes: [
      { name: 'Short strokes', tip: 'Flat', width: 24, body: 'Thick' },
      { name: 'Thick ridges', tip: 'Flat', width: 44, body: 'Impasto' },
      { name: 'Fine lines', tip: 'Round', width: 9, body: 'Regular' },
    ],
    drawings: [
      {
        id: 'starry-night',
        name: 'The Starry Night',
        details: '1889, The Museum of Modern Art, New York',
        alt: 'A swirling night sky over a village, with a tall cypress in front',
        src: starryNight,
        size: [1280, 1014],
        painting: starryNightPainting,
        source: 'https://commons.wikimedia.org/wiki/File:Van_Gogh_-_Starry_Night_-_Google_Art_Project.jpg',
        mixes: {
          'Night blue': { Ultramarine: 3, 'Prussian blue': 1 },
          'Swirling blue': { 'Zinc white': 2, 'Cobalt blue': 3 },
          'Dusky blue': { 'Zinc white': 4, Ultramarine: 2, Viridian: 1 },
          'Pale sky': { 'Zinc white': 8, 'Cobalt blue': 1, 'Emerald green': 1 },
          Starlight: { 'Zinc white': 5, 'Lemon chrome': 3 },
          Moon: { 'Chrome yellow': 6, Vermilion: 1 },
          Cypress: { Viridian: 3, Vermilion: 2, 'Prussian blue': 1 },
        },
      },
      {
        id: 'sunflowers',
        name: 'Sunflowers',
        details: '1888, The National Gallery, London',
        alt: 'A vase of sunflowers on a table, some in full bloom and some gone to seed',
        src: sunflowers,
        size: [1280, 1615],
        painting: sunflowersPainting,
        source: 'https://commons.wikimedia.org/wiki/File:Vincent_Willem_van_Gogh_127.jpg',
        mixes: {
          'Pale wall': { 'Zinc white': 6, 'Lemon chrome': 3 },
          Petals: { 'Chrome yellow': 5, 'Lemon chrome': 2 },
          'Seed heads': { 'Chrome yellow': 10, Vermilion: 2, Viridian: 1 },
          'Orange rings': { 'Chrome yellow': 3, Vermilion: 2 },
          Table: { 'Chrome yellow': 9, 'Lemon chrome': 6, Vermilion: 1, Viridian: 1 },
          Leaves: { 'Emerald green': 3, 'Chrome yellow': 2 },
        },
      },
      {
        id: 'bedroom',
        name: 'The Bedroom',
        details: '1888, Van Gogh Museum, Amsterdam',
        alt: 'A small bedroom with a wide bed, two chairs and a table',
        src: bedroom,
        size: [1280, 1016],
        painting: bedroomPainting,
        source: 'https://commons.wikimedia.org/wiki/File:Vincent_van_Gogh_-_De_slaapkamer_-_Google_Art_Project.jpg',
        mixes: {
          'Pale violet walls': { 'Zinc white': 8, 'Cobalt blue': 2, 'Geranium lake': 1 },
          'Butter yellow bed': { 'Zinc white': 4, 'Chrome yellow': 3 },
          'Scarlet blanket': { Vermilion: 3, 'Geranium lake': 1 },
          'Orange table': { 'Chrome yellow': 2, Vermilion: 1 },
          'Wooden floor': { 'Zinc white': 6, Vermilion: 2, 'Emerald green': 1 },
          'Green window': { Viridian: 2, 'Emerald green': 1 },
        },
      },
    ],
  },
];

export const setupLink = (id: string, drawing?: string) => `/experiments/wet-paint/#setup=${id}${drawing ? `&drawing=${drawing}` : ''}`;

/** What the toy needs to lay the setups out, ready to go in the page as JSON. */
export const setupsForToy = () =>
  Promise.all(
    SETUPS.map(async ({ id, whose, ground, brushes, drawings }) => {
      const { paints, recipe } = paletteNamed(id);
      return {
        id,
        whose,
        ground,
        brushes,
        page: PAINTERS.find((painter) => painter.id === id)!.path,
        paints: paints.map(({ name, hex }) => [name, hex]),
        drawings: await Promise.all(
          drawings.map(async ({ id, name, details, alt, src, size, painting, mixes }) => ({
            id,
            name,
            details,
            alt,
            src,
            size,
            picture: (await getImage({ src: painting, width: 640 })).src,
            mixes: Object.entries(mixes).map(([title, amounts]) => {
              const { hex, parts, link } = recipe(title, amounts);
              return { hex, title: `${title}: ${parts}`, name: parts, code: link.split('&mix=')[1] };
            }),
          })),
        ),
      };
    }),
  );
