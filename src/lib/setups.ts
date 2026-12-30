// A painter's whole setup for the wet paint toy: paints, mixes, brushes, canvas, and drawings of their paintings.
// Links look like /experiments/wet-paint/#setup=van-gogh&drawing=sunflowers. Leave the drawing out for the first one,
// or use drawing=blank for a bare canvas. Only draw from paintings that are out of copyright.
import type { ImageMetadata } from 'astro';
import { getImage } from 'astro:assets';
import ginevraPainting from '../assets/painters/leonardo-ginevra.jpg';
import monaLisaPainting from '../assets/painters/leonardo-mona-lisa.jpg';
import virginPainting from '../assets/painters/leonardo-virgin-of-the-rocks.jpg';
import impressionPainting from '../assets/painters/monet-impression-sunrise.jpg';
import stacksPainting from '../assets/painters/monet-stacks-of-wheat.jpg';
import waterLiliesPainting from '../assets/painters/monet-water-lilies-1906.jpg';
import floraPainting from '../assets/painters/rembrandt-flora.jpg';
import nightWatchPainting from '../assets/painters/rembrandt-night-watch-detail.jpg';
import rembrandtPainting from '../assets/painters/rembrandt-self-portrait-1660.jpg';
import bedroomPainting from '../assets/painters/van-gogh-bedroom.jpg';
import starryNightPainting from '../assets/painters/van-gogh-starry-night.jpg';
import sunflowersPainting from '../assets/painters/van-gogh-sunflowers-vase.jpg';
import dancePainting from '../assets/painters/zorn-midsummer-dance.jpg';
import mrsBaconPainting from '../assets/painters/zorn-mrs-bacon.jpg';
import selfPortraitPainting from '../assets/painters/zorn-self-portrait-model.jpg';
import bedroom from '../assets/setups/bedroom.svg?url';
import flora from '../assets/setups/flora.svg?url';
import ginevra from '../assets/setups/ginevra.svg?url';
import impression from '../assets/setups/impression-sunrise.svg?url';
import dance from '../assets/setups/midsummer-dance.svg?url';
import monaLisa from '../assets/setups/mona-lisa.svg?url';
import mrsBacon from '../assets/setups/mrs-bacon.svg?url';
import nightWatch from '../assets/setups/night-watch.svg?url';
import rembrandt from '../assets/setups/rembrandt-self-portrait.svg?url';
import selfPortrait from '../assets/setups/self-portrait.svg?url';
import stacks from '../assets/setups/stacks-of-wheat.svg?url';
import starryNight from '../assets/setups/starry-night.svg?url';
import sunflowers from '../assets/setups/sunflowers.svg?url';
import virgin from '../assets/setups/virgin-of-the-rocks.svg?url';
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
  {
    id: 'rembrandt',
    whose: 'Rembrandt’s',
    ground: 'Brown ground',
    // He drew with a brush and thin dark paint, kept the shadows thin and built the lights up thickly.
    brushes: [
      { name: 'Thin darks', tip: 'Flat', width: 50, body: 'Thin' },
      { name: 'Thick lights', tip: 'Flat', width: 28, body: 'Impasto' },
      { name: 'Fine touches', tip: 'Round', width: 10, body: 'Regular' },
    ],
    drawings: [
      {
        id: 'night-watch',
        name: 'The Night Watch',
        details: 'the middle of the painting, 1642, Rijksmuseum, Amsterdam',
        alt: 'A captain in black with a red sash beside a lieutenant in pale yellow, with a girl lit up behind them',
        src: nightWatch,
        size: [1280, 1145],
        painting: nightWatchPainting,
        source: 'https://commons.wikimedia.org/wiki/File:The_Night_Watch_-_HD.jpg',
        mixes: {
          'Pale yellow coat': { 'Lead white': 10, 'Lead-tin yellow': 1, 'Yellow ochre': 1, 'Burnt umber': 1 },
          'Red sash': { Vermilion: 2, 'Red ochre': 2, 'Burnt umber': 1 },
          'Rust red coat': { 'Red ochre': 2, 'Burnt umber': 2, 'Bone black': 1 },
          'Lit skin': { 'Lead white': 8, 'Yellow ochre': 1, 'Red ochre': 1, 'Burnt umber': 1 },
          'Black suit': { 'Bone black': 6, 'Cassel earth': 2 },
          'Dark wall': { 'Cassel earth': 3, 'Yellow ochre': 1, 'Bone black': 4 },
          'Floor in the light': { 'Lead white': 2, 'Yellow ochre': 1, 'Burnt umber': 2, 'Bone black': 1 },
        },
      },
      {
        id: 'self-portrait',
        name: 'Self-Portrait',
        details: '1660, The Met, New York',
        alt: 'Rembrandt at 54 with gray curls and a wide black beret, looking straight out',
        src: rembrandt,
        size: [1280, 1536],
        painting: rembrandtPainting,
        source: 'https://www.metmuseum.org/art/collection/search/437397',
        credit: 'from The Met',
        mixes: {
          Forehead: { 'Lead white': 12, 'Yellow ochre': 2, 'Red ochre': 2 },
          Cheek: { 'Lead white': 6, 'Yellow ochre': 2, 'Red ochre': 2, 'Burnt umber': 2 },
          'Shadow side': { 'Yellow ochre': 1, 'Red ochre': 1, 'Burnt umber': 3, 'Bone black': 1 },
          'Gray curls': { 'Lead white': 3, 'Burnt umber': 1, 'Bone black': 2 },
          'Black beret': { 'Bone black': 6, 'Cassel earth': 1 },
          'Brown coat': { 'Burnt umber': 2, 'Cassel earth': 3, 'Bone black': 2 },
          Background: { 'Yellow ochre': 1, 'Burnt umber': 2, 'Bone black': 3 },
        },
      },
      {
        id: 'flora',
        name: 'Flora',
        details: 'about 1654, The Met, New York',
        alt: 'A woman in profile with a flowered hat and a full white blouse, holding out a handful of flowers',
        src: flora,
        size: [1280, 1393],
        painting: floraPainting,
        source: 'https://www.metmuseum.org/art/collection/search/437398',
        credit: 'from The Met',
        mixes: {
          'White blouse': { 'Lead white': 14, 'Burnt umber': 1 },
          'Blouse in shadow': { 'Lead white': 5, 'Burnt umber': 1, 'Bone black': 1 },
          'Yellow apron': { 'Lead-tin yellow': 2, 'Yellow ochre': 4, 'Burnt umber': 2 },
          'Light skin': { 'Lead white': 12, 'Yellow ochre': 1, 'Red ochre': 1 },
          'Red-brown hair': { 'Burnt sienna': 1, 'Burnt umber': 2, 'Bone black': 1 },
          Leaves: { 'Yellow ochre': 2, 'Burnt umber': 1, 'Bone black': 3 },
          Background: { 'Burnt umber': 3, 'Bone black': 2 },
        },
      },
    ],
  },
  {
    id: 'leonardo',
    whose: 'Leonardo’s',
    ground: 'Gesso panel',
    // Nobody knows his brushes. These are soft, thin and see-through, to build shading up in layers as he did.
    brushes: [
      { name: 'Soft glaze', tip: 'Round', width: 48, body: 'Wash' },
      { name: 'Soft round', tip: 'Round', width: 24, body: 'Thin' },
      { name: 'Fine round', tip: 'Round', width: 9, body: 'Thin' },
    ],
    drawings: [
      {
        id: 'mona-lisa',
        name: 'Mona Lisa',
        details: 'begun about 1503, Louvre, Paris',
        alt: 'A seated woman with folded hands and a faint smile in front of winding roads, rocks and water',
        src: monaLisa,
        size: [1280, 1907],
        painting: monaLisaPainting,
        source: 'https://commons.wikimedia.org/wiki/File:Mona_Lisa,_by_Leonardo_da_Vinci,_from_C2RMF_retouched.jpg',
        mixes: {
          'Skin in light': { 'Lead white': 4, 'Lead-tin yellow': 8, Vermilion: 1, 'Cassel earth': 2 },
          'Skin in half shadow': { 'Lead white': 1, 'Lead-tin yellow': 6, Vermilion: 1, 'Cassel earth': 5 },
          'Dark hair and dress': { 'Cassel earth': 5, 'Charcoal black': 3 },
          'Golden sleeves': { 'Lead-tin yellow': 4, Vermilion: 1, 'Cassel earth': 7, 'Charcoal black': 1 },
          'Greenish sky': { 'Lead white': 6, 'Lead-tin yellow': 4, Verdigris: 1, 'Cassel earth': 2, 'Charcoal black': 1 },
          'Far mountains': { 'Lead white': 2, 'Lead-tin yellow': 1, Azurite: 2, 'Cassel earth': 2, 'Charcoal black': 1 },
          'Near rocks': { 'Lead-tin yellow': 3, Vermilion: 1, 'Cassel earth': 5 },
        },
      },
      {
        id: 'ginevra',
        name: 'Ginevra de’ Benci',
        details: 'about 1474–78, National Gallery of Art, Washington',
        alt: 'A pale young woman with tight curls in front of a juniper bush, with trees and water behind',
        src: ginevra,
        size: [1280, 1357],
        painting: ginevraPainting,
        source: 'https://commons.wikimedia.org/wiki/File:Leonardo_da_Vinci_-_Ginevra_de%27_Benci_-_Google_Art_Project.jpg',
        mixes: {
          'Pale skin': { 'Lead white': 24, 'Lead-tin yellow': 1, 'Cassel earth': 1 },
          'Skin in shadow': { 'Lead white': 8, 'Lead-tin yellow': 1, 'Cassel earth': 2 },
          'Golden curls': { 'Lead-tin yellow': 5, Vermilion: 1, 'Cassel earth': 6 },
          'Brown dress': { 'Lead white': 2, Vermilion: 1, 'Cassel earth': 5, 'Charcoal black': 1 },
          'Dark juniper': { 'Lead-tin yellow': 1, 'Cassel earth': 6, 'Charcoal black': 4 },
          Sky: { 'Lead white': 8, Azurite: 3 },
          'Blue distance': { 'Lead white': 3, Azurite: 3, Verdigris: 1 },
        },
      },
      {
        id: 'virgin-of-the-rocks',
        name: 'The Virgin of the Rocks',
        details: 'about 1491–1508, National Gallery, London',
        alt: 'Mary, an angel and two small children among tall rocks, with blue mountains in the distance',
        src: virgin,
        size: [1280, 1973],
        painting: virginPainting,
        source: 'https://commons.wikimedia.org/wiki/File:Leonardo_da_Vinci_Virgin_of_the_Rocks_(National_Gallery_London).jpg',
        mixes: {
          'Blue robe': { 'Lead white': 1, Ultramarine: 4, Azurite: 2, 'Charcoal black': 1 },
          'Blue in shadow': { Ultramarine: 2, 'Charcoal black': 3 },
          'Golden lining': { 'Lead-tin yellow': 4, Vermilion: 1, 'Cassel earth': 5 },
          'Pale skin': { 'Lead white': 24, 'Lead-tin yellow': 4, 'Madder lake': 1, 'Cassel earth': 5 },
          'Brown rocks': { 'Lead white': 1, 'Cassel earth': 5, 'Charcoal black': 3 },
          Moss: { 'Lead-tin yellow': 4, Verdigris: 1, 'Cassel earth': 6, 'Charcoal black': 2 },
          'Blue mountains': { 'Lead white': 5, Azurite: 4, Verdigris: 1 },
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
              return { hex, short: title, title: `${title}: ${parts}`, name: parts, code: link.split('&mix=')[1] };
            }),
          })),
        ),
      };
    }),
  );
