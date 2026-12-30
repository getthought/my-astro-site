// The words for the brush explorer: what each brush is, what it is for and who used it.
// How each brush paints is in src/scripts/brushes.js, and the strokes it shows are in src/scripts/brush-moves.js.
// Only say that an artist used a brush if a source says so. Where nobody knows, say that.
import type { ImageMetadata } from 'astro';
import hiroshige from '../assets/painters/hiroshige-sudden-shower.jpg';
import homer from '../assets/painters/homer-breaking-storm.jpg';
import huang from '../assets/painters/huang-tingjian-lian-po.jpg';
import seurat from '../assets/painters/seurat-bathers-study.jpg';

interface Picture {
  src: ImageMetadata;
  alt: string;
  title: string;
  details: string;
  source: string;
  credit: string;
}
export interface Brush {
  id: string;
  name: string;
  /** Its shape and hair, in a sentence or two. */
  shape: string;
  /** What to do with it. */
  uses: string[];
  /** Strokes from brush-moves.js, the first being the one it makes when picked up. */
  moves: { id: string; name: string; tip: string }[];
  /** Plain text with links written as [words](address). */
  artists: { who: string; text: string }[];
  picture?: Picture;
}

export const BRUSHES: Brush[] = [
  {
    id: 'round',
    name: 'Round',
    shape: 'A full belly of hair that comes to a point. How hard you press sets the width of the line.',
    uses: ['Lines that go from thin to thick', 'Leaves, petals and other tapered marks', 'Small details, with just the point'],
    moves: [
      { id: 'thin-thick', name: 'Thin to thick', tip: 'One stroke, pressing harder and then easing off.' },
      { id: 'leaves', name: 'Leaves', tip: 'Touch with the point, press down, then lift as you pull away.' },
      { id: 'dots', name: 'Dots', tip: 'Press and lift without dragging. The harder the press, the bigger the dot.' },
    ],
    artists: [
      { who: 'Winslow Homer', text: 'His watercolor brushes were [sable set in a swan quill](https://archive.artic.edu/homer/resource/644), full at the base and tapering to a point. Pressed down, the hairs fanned out and laid a wide, even band.' },
      { who: 'Salvador Dalí', text: 'The Tate found figures in one small panel painted with [a very small brush](https://tate.org.uk/about-us/projects/salvador-dalis-forgotten-horizon) and paint with resin in it.' },
    ],
    picture: {
      src: homer,
      alt: 'A watercolor of gray storm clouds over a green sea, with small black birds and dark red bushes on the shore',
      title: 'Breaking Storm, Coast of Maine',
      details: 'Winslow Homer, 1894, watercolor, The Art Institute of Chicago',
      source: 'https://www.artic.edu/artworks/16779/breaking-storm-coast-of-maine',
      credit: 'Public domain, from the Art Institute of Chicago',
    },
  },
  {
    id: 'flat',
    name: 'Flat',
    shape: 'A square end with fairly long hair, held flat by a metal collar. It is two brushes in one: a wide side and a thin edge.',
    uses: ['Broad, even bands of color', 'Straight edges and crisp corners', 'Thin lines, when you turn it on its edge'],
    moves: [
      { id: 'broad-edge', name: 'Broad, edge and slant', tip: 'The same brush held three ways.' },
      { id: 'crisscross', name: 'Seurat’s crisscross', tip: 'Short strokes that cross, getting smaller toward the horizon.' },
      { id: 'parallel-patches', name: 'Cézanne’s patches', tip: 'Strokes side by side, all leaning the same way, with square ends.' },
      { id: 'dry-brush', name: 'Dry brush', tip: 'Very little paint, so it only catches the high spots of the paper.' },
    ],
    artists: [
      { who: 'Georges Seurat', text: 'The National Gallery says [a new style of flat brush](https://www.nationalgallery.org.uk/upload/pdf/notes_Seurat-Bathers-at-Asniers_2012.pdf) let him develop the crossed strokes, called balayé, in the grass of Bathers at Asnières.' },
      { who: 'Paul Cézanne', text: 'In many of his paintings a flat brush left [squared-off ends on each stroke](https://nelson-atkins.org/fpc/post-impressionism/712/).' },
      { who: 'Claude Monet', text: 'Marks in one of his wheat stack paintings came from [brushes about 1 and 1.5 centimeters wide](https://publications.artic.edu/node/135599). There is more on [his page](/experiments/paint-mixer/monet-palette/).' },
    ],
    picture: {
      src: seurat,
      alt: 'A small oil study of boys sitting on a grassy riverbank and bathing, painted in short, separate strokes',
      title: 'Final Study for “Bathers at Asnières”',
      details: 'Georges Seurat, 1883, oil on panel, The Art Institute of Chicago',
      source: 'https://www.artic.edu/artworks/20199/final-study-for-bathers-at-asnieres',
      credit: 'Public domain, from the Art Institute of Chicago',
    },
  },
  {
    id: 'bright',
    name: 'Bright',
    shape: 'A flat with short hair. The short hair makes it stiff, so it pushes thick paint around instead of gliding over it.',
    uses: ['Short, separate touches of thick paint', 'Impasto, where the paint stands up', 'Working close to the canvas with a lot of control'],
    moves: [
      { id: 'touches', name: 'Thick touches', tip: 'Short and firm, one color beside another.' },
      { id: 'bricks', name: 'Blocks', tip: 'It runs out of paint quickly, which suits short marks.' },
      { id: 'dry-brush', name: 'Dry brush', tip: 'With little paint left, the stiff hairs scratch it on.' },
    ],
    artists: [
      { who: 'Hard to tell', text: 'A bright and a flat both leave a square end, so a finished painting rarely shows which was used. We haven’t found a museum study that names one. Art suppliers recommend it for [short, controlled strokes with thick color](https://www.dickblick.com/lp/brush-shape-differences/).' },
    ],
  },
  {
    id: 'filbert',
    name: 'Filbert',
    shape: 'A flat with a rounded end, named after the hazelnut it looks like. It leaves no hard corners.',
    uses: ['Faces, figures and anything with soft edges', 'Petals and leaves in a single press', 'Blending one color into the next'],
    moves: [
      { id: 'flower', name: 'Petals', tip: 'Press, pull toward the middle and lift.' },
      { id: 'soft-form', name: 'Soft edges', tip: 'Four bands of color, then a clean brush up and down across the joins.' },
      { id: 'wave', name: 'One long stroke', tip: 'The start is round, not square.' },
    ],
    artists: [
      { who: 'John Singer Sargent', text: 'Going by the strokes in one portrait, a painting teacher guesses that he used [filberts for the larger areas](https://www.seattleartistleague.com/2018/04/13/looking-closely-js-sargents-portrait-henry-james/) and rounds for the small ones. It is a guess, not a record.' },
      { who: 'Lucian Freud', text: 'Hair can matter as much as shape. In the 1950s he [switched from soft sable to stiff hog hair](https://www.mfa.org/exhibition/lucian-freud-the-self-portraits/explore-the-exhibition), which holds more paint. His outlines loosened and the paint got thicker.' },
    ],
  },
  {
    id: 'angled',
    name: 'Angled',
    shape: 'A flat cut on a slant, so one corner leads. That corner gets into tight places a square brush can’t.',
    uses: ['Tight corners and neat edges', 'Curves that swell and thin', 'Ribbons, petals and lettering'],
    moves: [
      { id: 'ribbon', name: 'Ribbon', tip: 'Keep the brush at one angle. The line changes width as it turns.' },
      { id: 'corners', name: 'Corners', tip: 'The long point goes in first and leaves a clean turn.' },
      { id: 'wave', name: 'One long stroke', tip: 'The start and finish are slanted.' },
    ],
    artists: [
      { who: 'No famous owner', text: 'We looked and didn’t find a well-known painter with a documented angled brush. Suppliers describe it as a brush for [precise strokes, lines and curves](https://www.dickblick.com/lp/brush-shape-differences/).' },
    ],
  },
  {
    id: 'fan',
    name: 'Fan',
    shape: 'A thin spread of hair with gaps in it. It carries little paint and leaves a set of fine lines.',
    uses: ['Trees, grass and fur', 'Softening an edge while the paint is wet', 'Ripples and other light textures'],
    moves: [
      { id: 'evergreen', name: 'Evergreens', tip: 'Zigzag down from the top, wider and heavier as you go.' },
      { id: 'grass', name: 'Grass', tip: 'Flick upward and lift off at the end.' },
      { id: 'blend', name: 'Blend', tip: 'Wet bands of color on the left. On the right, a clean fan has crossed them.' },
    ],
    artists: [
      { who: 'Bob Ross', text: 'His fan brush did more than trees. In Around the Bend he [double-loads it with light and dark paint](https://www.quarto.com/public/dynamic/files/uploadfile/2022/11/20221104153218395_Painting_with_Bob_Ross___Around_the_Bend.pdf) and taps in the evergreen trunks, pushes up the foliage, and swirls white along the water’s edge.' },
    ],
  },
  {
    id: 'rigger',
    name: 'Rigger',
    shape: 'A thin brush with very long hair. The length holds enough thin paint for a line that keeps going, and smooths out a shaky hand.',
    uses: ['Long, fine lines of one width', 'Twigs, wires, whiskers and grass', 'Signing a painting'],
    moves: [
      { id: 'loops', name: 'Loops', tip: 'One load of paint. The long hair trails behind and rounds off the turns.' },
      { id: 'rigging', name: 'Ship’s rigging', tip: 'The job it was named for.' },
      { id: 'twigs', name: 'Twigs', tip: 'Ease off as you go, so each branch ends thinner than it began.' },
    ],
    artists: [
      { who: 'Marine painters', text: 'It got its name from [painting ships’ rigging](https://www.dickblick.com/learning-resources/how-to/surprising-facts-about-brushes/).' },
      { who: 'Willem de Kooning', text: 'He had worked as a sign painter and used the liner, a close relative with a blunt tip, to put on [enamel house paint](https://www.artic.edu/articles/1270/an-introduction-to-willem-de-kooning).' },
      { who: 'Bob Ross', text: 'Small limbs and branches went on with a liner brush and [thinned brown paint](https://www.quarto.com/public/dynamic/files/uploadfile/2022/11/20221104153218395_Painting_with_Bob_Ross___Around_the_Bend.pdf).' },
    ],
  },
  {
    id: 'dagger',
    name: 'Dagger',
    shape: 'Long hair cut to a slanted blade with a sharp point. The point draws a hairline, and pressing brings the rest of the blade down.',
    uses: ['Pinstripes and scrolls', 'Long leaves and blades of grass', 'Sketching with one brush for thick and thin'],
    moves: [
      { id: 'scrolls', name: 'Pinstripe scrolls', tip: 'Mirrored curves that start and end as hairlines.' },
      { id: 'blades', name: 'Long leaves', tip: 'Press in the middle of the stroke, then lift.' },
      { id: 'thin-thick', name: 'Thin to thick', tip: 'The same stroke as the round, for comparison.' },
    ],
    artists: [
      { who: 'Von Dutch', text: 'He is credited with [starting the craze](https://www.hagerty.com/media/?p=456) for pinstriped hot rods. Stripers work with [swords, daggers and flats](https://en.wikipedia.org/wiki/Pinstriping_brush), with hair about two inches long to hold enough paint for a long line.' },
      { who: 'Suhita Shirodkar', text: 'The sketcher says [“just a twist of the hand”](https://blog.rosemaryandco.com/?p=1345) takes her from fine lines to wide strokes.' },
    ],
  },
  {
    id: 'mop',
    name: 'Mop',
    shape: 'A big, round, floppy head of soft hair. It soaks up a lot of water and leaves hardly any brush marks.',
    uses: ['Large watercolor washes', 'Wetting paper before you paint', 'Softening paint that is already down'],
    moves: [
      { id: 'wash', name: 'Fading wash', tip: 'Back and forth down the page, with less color each time.' },
      { id: 'foliage', name: 'Foliage', tip: 'Press and lift. Each watery print shows through the next.' },
      { id: 'blend', name: 'Blend', tip: 'A clean mop, drawn lightly across wet bands of color.' },
    ],
    artists: [
      { who: 'Seventeenth-century painters', text: 'In oil, soft blending was a job for a badger hair brush. It could [blend two areas of wet paint](https://essentialvermeer.com/details/details_blue.html) or spread a clear glaze with no marks. It isn’t a mop, but it does a similar job.' },
    ],
  },
  {
    id: 'hake',
    name: 'Hake',
    shape: 'A wide, thin Japanese brush with soft hair, sewn into a split wooden handle. Say “hah-keh”.',
    uses: ['Skies and other wide, even washes', 'Fading a color out to nothing', 'Dampening paper'],
    moves: [
      { id: 'bokashi', name: 'Sunset fade', tip: 'Each pass has less color in it, from both ends toward the middle.' },
      { id: 'wash', name: 'Wide wash', tip: 'Overlap each band with the last while it is wet.' },
      { id: 'broad-edge', name: 'Broad, edge and slant', tip: 'For all its width, it is very thin on edge.' },
    ],
    artists: [
      { who: 'Utagawa Hiroshige', text: 'His prints were inked by printers, who [brushed color onto the carved block with hake](https://www.britishmuseum.org/blog/how-make-woodblock-print-hiroshige). Water, pigment and a brush made the fades called bokashi, like the dark sky here.' },
    ],
    picture: {
      src: hiroshige,
      alt: 'A woodblock print of people hurrying over a wooden bridge in heavy rain, under a black sky that fades to gray',
      title: 'Sudden Shower over Shin-Ōhashi Bridge and Atake',
      details: 'Utagawa Hiroshige, 1857, woodblock print, The Metropolitan Museum of Art',
      source: 'https://www.metmuseum.org/art/collection/search/36461',
      credit: 'Public domain, from The Met',
    },
  },
  {
    id: 'ink',
    name: 'Ink brush',
    shape: 'The brush of East Asian writing and painting. It has a springy point and a full body, and you usually hold it upright.',
    uses: ['Calligraphy', 'Bamboo, branches and figures in ink', 'Lines that show speed and pressure'],
    moves: [
      { id: 'yong', name: 'Eternal', tip: 'The character 永. It is a classic exercise because it uses so many of the basic strokes.' },
      { id: 'bamboo', name: 'Bamboo', tip: 'Press at each joint of the stem. Each leaf is one press and one lift.' },
      { id: 'thin-thick', name: 'Thin to thick', tip: 'It swells further than the round does.' },
    ],
    artists: [
      { who: 'Huang Tingjian', text: 'His handscroll from about 1095 goes from hairlines to heavy strokes. The Met explains that width depends on [the tip or side of the brush, the speed and the pressure](https://www.metmuseum.org/essays/chinese-calligraphy).' },
      { who: 'Katsushika Hokusai', text: 'For a giant public painting of Daruma he used [a brush of bundled straw, then bamboo brooms](https://www.nippon.com/en/japan-topics/g02634/).' },
    ],
    picture: {
      src: huang,
      alt: 'Part of a paper scroll with columns of flowing Chinese characters in black ink and small red seals',
      title: 'Biographies of Lian Po and Lin Xiangru',
      details: 'Huang Tingjian, about 1095, ink on paper, The Metropolitan Museum of Art',
      source: 'https://www.metmuseum.org/art/collection/search/39918',
      credit: 'Public domain, from The Met',
    },
  },
  {
    id: 'house',
    name: 'House painter’s',
    shape: 'The wide brush from the hardware store. It is thick, coarse and holds a lot of paint.',
    uses: ['Big gestures', 'Priming a canvas', 'Rough edges and streaks'],
    moves: [
      { id: 'bars', name: 'Black bars', tip: 'Fast and wide. The paint runs out before the stroke does.' },
      { id: 'dry-brush', name: 'Dry brush', tip: 'Almost empty, it drags streaks across the paper.' },
      { id: 'wave', name: 'One long stroke', tip: 'Uneven bristles leave uneven stripes.' },
    ],
    artists: [
      { who: 'Franz Kline', text: 'LACMA’s notes on The Ballantine say [a house painter’s brush](https://collections.lacma.org/object/25464) made its loose lines bolder. He often [started from a small sketch](https://www.metmuseum.org/art/collection/search/489060), projected large on the wall.' },
    ],
  },
];

/** Jobs people come with, and the brush that does them. */
export const JOBS: [job: string, brush: string, why: string][] = [
  ['A long, thin line', 'rigger', 'Its long hair holds enough paint to keep going.'],
  ['A line that swells and thins', 'round', 'Press for wide, lift for thin.'],
  ['A straight, clean edge', 'flat', 'Pull it broadside for a band, or on its edge for a line.'],
  ['Thick, textured paint', 'bright', 'Short, stiff hair can push heavy paint.'],
  ['Soft edges in a portrait', 'filbert', 'The rounded end leaves no corners.'],
  ['Trees, grass or fur', 'fan', 'It makes many fine marks at once.'],
  ['Corners and tight curves', 'angled', 'The long point goes in first.'],
  ['A smooth sky', 'hake', 'It covers the whole width in a few passes.'],
  ['A loose watercolor wash', 'mop', 'It holds the most water.'],
];

const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
/** Turn [words](address) into links. */
export const linked = (text: string) => escape(text).replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
