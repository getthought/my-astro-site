// A painter's whole setup for the wet paint toy: paints, mixes, brushes, canvas, and drawings of their paintings.
// Links look like /experiments/wet-paint/#setup=van-gogh&drawing=sunflowers. Leave the drawing out for the first one,
// or use drawing=blank for a bare canvas. Only draw from paintings that are out of copyright.
import type { ImageMetadata } from 'astro';
import { getImage } from 'astro:assets';
import impressionPainting from '../assets/painters/monet-impression-sunrise.jpg';
import stacksPainting from '../assets/painters/monet-stacks-of-wheat.jpg';
import waterLiliesPainting from '../assets/painters/monet-water-lilies-1906.jpg';
import bedroomPainting from '../assets/painters/van-gogh-bedroom.jpg';
import starryNightPainting from '../assets/painters/van-gogh-starry-night.jpg';
import sunflowersPainting from '../assets/painters/van-gogh-sunflowers-vase.jpg';
import dancePainting from '../assets/painters/zorn-midsummer-dance.jpg';
import mrsBaconPainting from '../assets/painters/zorn-mrs-bacon.jpg';
import selfPortraitPainting from '../assets/painters/zorn-self-portrait-model.jpg';
import bedroom from '../assets/setups/bedroom.svg?url';
import impression from '../assets/setups/impression-sunrise.svg?url';
import dance from '../assets/setups/midsummer-dance.svg?url';
import mrsBacon from '../assets/setups/mrs-bacon.svg?url';
import selfPortrait from '../assets/setups/self-portrait.svg?url';
import stacks from '../assets/setups/stacks-of-wheat.svg?url';
import starryNight from '../assets/setups/starry-night.svg?url';
import sunflowers from '../assets/setups/sunflowers.svg?url';
import waterLilies from '../assets/setups/water-lilies.svg?url';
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
  /** Where the picture came from, if not Wikimedia Commons. */
  credit?: string;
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
  {
    id: 'monet',
    whose: 'Monet’s',
    ground: 'Primed canvas',
    // Flat brushes about 1.5 to 3 cm wide, on canvases about a meter wide.
    brushes: [
      { name: 'Separate touches', tip: 'Flat', width: 20, body: 'Thick' },
      { name: 'Stiff ridges', tip: 'Flat', width: 26, body: 'Impasto' },
      { name: 'Fluid strokes', tip: 'Flat', width: 40, body: 'Thin' },
    ],
    drawings: [
      {
        id: 'water-lilies',
        name: 'Water Lilies',
        details: '1906, Art Institute of Chicago',
        alt: 'Lily pads and flowers on a pond that reflects the sky and trees',
        src: waterLilies,
        size: [1280, 1228],
        painting: waterLiliesPainting,
        source: 'https://www.artic.edu/artworks/16568/water-lilies',
        credit: 'from the Art Institute of Chicago',
        mixes: {
          'Open water': { 'Lead white': 3, 'Cobalt blue': 3, 'Cobalt violet': 1, Viridian: 1 },
          'Deep water': { Ultramarine: 2, Viridian: 2 },
          'Violet reflection': { 'Lead white': 3, 'Cobalt violet': 2, 'Cobalt blue': 1 },
          'Lily pad': { 'Lead white': 2, Viridian: 3, 'Cadmium yellow': 2, Vermilion: 1 },
          'Sunlit pad': { 'Lead white': 5, 'Lemon yellow': 2, Viridian: 2, Vermilion: 1 },
          'Pink flower': { 'Lead white': 6, Vermilion: 1, 'Cobalt violet': 1 },
        },
      },
      {
        id: 'impression-sunrise',
        name: 'Impression, Sunrise',
        details: '1872, Musée Marmottan Monet, Paris',
        alt: 'A small orange sun over a misty harbor, with rowing boats in front',
        src: impression,
        size: [1280, 993],
        painting: impressionPainting,
        source: 'https://commons.wikimedia.org/wiki/File:Monet_-_Impression,_Sunrise.jpg',
        mixes: {
          Mist: { 'Lead white': 6, 'Cobalt blue': 1, Viridian: 1, Vermilion: 1 },
          'Harbor blue': { 'Lead white': 3, 'Cobalt blue': 4, Viridian: 1, Vermilion: 1 },
          'Dawn sky': { 'Lead white': 9, 'Cadmium orange': 1, Vermilion: 1, 'Cobalt violet': 1 },
          Sun: { 'Cadmium orange': 1, Vermilion: 2 },
          'Sun on the water': { 'Lead white': 1, 'Cadmium orange': 3, Vermilion: 1 },
          Boats: { Ultramarine: 2, Viridian: 1, Vermilion: 1 },
        },
      },
      {
        id: 'stacks-of-wheat',
        name: 'Stacks of Wheat',
        details: '1890 to 1891, Art Institute of Chicago',
        alt: 'Two stacks of wheat in a field at the end of summer, with trees and hills behind',
        src: stacks,
        size: [1280, 758],
        painting: stacksPainting,
        source: 'https://commons.wikimedia.org/wiki/File:Claude_Monet_-_Stacks_of_Wheat_(End_of_Summer)_-_1985.1103_-_Art_Institute_of_Chicago.jpg',
        mixes: {
          'Pale sky': { 'Lead white': 12, 'Lemon yellow': 1, 'Cobalt violet': 1 },
          'Far hills': { 'Lead white': 4, 'Cobalt blue': 2, 'Cobalt violet': 1 },
          Trees: { 'Lead white': 1, Viridian: 2, 'Cadmium yellow': 1, Vermilion: 1 },
          'Stubble field': { 'Lead white': 7, 'Cadmium yellow': 1, Vermilion: 1 },
          'Sunlit straw': { 'Lead white': 3, 'Cadmium orange': 2, Vermilion: 1, 'Cobalt violet': 2 },
          'Stack in shade': { 'Cadmium orange': 2, Vermilion: 3, 'Cobalt violet': 2, Ultramarine: 1 },
          'Violet shadow': { 'Lead white': 2, 'Cobalt violet': 1, Ultramarine: 1 },
        },
      },
    ],
  },
  {
    id: 'zorn',
    whose: 'Zorn’s',
    ground: 'White priming',
    // He began with thin dark washes, so that brush is on hand first.
    brushes: [
      { name: 'Dark washes', tip: 'Flat', width: 56, body: 'Wash' },
      { name: 'Hog bristle', tip: 'Flat', width: 32, body: 'Regular' },
      { name: 'Soft sable', tip: 'Round', width: 10, body: 'Thin' },
    ],
    drawings: [
      {
        id: 'midsummer-dance',
        name: 'Midsummer Dance',
        details: '1897, Nationalmuseum, Stockholm',
        alt: 'Couples dancing on the grass between wooden houses on a summer evening',
        src: dance,
        size: [1280, 1744],
        painting: dancePainting,
        source: 'https://commons.wikimedia.org/wiki/File:Anders_Zorn_-_Midsummer_Dance_-_Google_Art_Project.jpg',
        mixes: {
          Grass: { 'Lead white': 1, 'Yellow ochre': 3, 'Ivory black': 3 },
          'Dark grass': { 'Yellow ochre': 3, 'Ivory black': 7 },
          'White sleeves': { 'Lead white': 16, 'Yellow ochre': 1, 'Ivory black': 1 },
          'Evening sky': { 'Lead white': 4, 'Ivory black': 1 },
          'Red house': { 'Yellow ochre': 1, Vermilion: 2, 'Ivory black': 1 },
          'Dark cloth': { Vermilion: 1, 'Ivory black': 9 },
          'Warm skin': { 'Lead white': 8, 'Yellow ochre': 2, Vermilion: 1 },
        },
      },
      {
        id: 'mrs-bacon',
        name: 'Mrs. Walter Rathbone Bacon',
        details: '1897, The Met, New York',
        alt: 'A seated woman in a pale evening dress with one arm around a collie',
        src: mrsBacon,
        size: [1280, 2010],
        painting: mrsBaconPainting,
        source: 'https://www.metmuseum.org/art/collection/search/437966',
        credit: 'from The Met',
        mixes: {
          'Light skin': { 'Lead white': 16, 'Yellow ochre': 2, Vermilion: 1 },
          'Skin in shadow': { 'Lead white': 4, 'Yellow ochre': 1, Vermilion: 1, 'Ivory black': 1 },
          'Satin dress': { 'Lead white': 14, 'Yellow ochre': 1 },
          'Dress in shadow': { 'Lead white': 8, 'Yellow ochre': 1, 'Ivory black': 1 },
          'Blue-looking gray': { 'Lead white': 1, 'Ivory black': 2 },
          'Collie brown': { 'Yellow ochre': 2, Vermilion: 1, 'Ivory black': 2 },
        },
      },
      {
        id: 'self-portrait',
        name: 'Self-Portrait with a Model',
        details: '1896, Nationalmuseum, Stockholm',
        alt: 'Zorn in a loose white painting coat, holding a palette and brushes',
        src: selfPortrait,
        size: [1280, 1650],
        painting: selfPortraitPainting,
        source: 'https://commons.wikimedia.org/wiki/File:Self-portrait_(Anders_Zorn)_-_Nationalmuseum_-_18513.tif',
        mixes: {
          'Lit skin': { 'Lead white': 9, 'Yellow ochre': 2, Vermilion: 1 },
          'Skin in shadow': { 'Lead white': 1, 'Yellow ochre': 2, Vermilion: 2, 'Ivory black': 3 },
          'Lit coat': { 'Lead white': 16, 'Yellow ochre': 1, 'Ivory black': 1 },
          'Coat in shadow': { 'Lead white': 2, 'Yellow ochre': 1, 'Ivory black': 3 },
          'Dark studio': { 'Yellow ochre': 1, Vermilion: 1, 'Ivory black': 12 },
          'Wooden floor': { 'Yellow ochre': 3, Vermilion: 1, 'Ivory black': 5 },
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
            thumb: (await getImage({ src: painting, width: 240 })).src,
            mixes: Object.entries(mixes).map(([title, amounts]) => {
              const { hex, parts, link } = recipe(title, amounts);
              return { hex, title: `${title}: ${parts}`, name: parts, code: link.split('&mix=')[1] };
            }),
          })),
        ),
      };
    }),
  );
