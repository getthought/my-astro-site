import { getCollection, type CollectionEntry } from 'astro:content';

// Home art lessons, for families who homeschool. Grade bands hold units, and units hold lessons.
// A unit is ready once it has lessons in src/content/learn/<band>/<unit>/. Until then it shows as coming soon.

export type Lesson = CollectionEntry<'learn'>;

export interface Band {
  id: string;
  name: string;
  ages: string;
  // What art at this age usually covers, in a sentence, for the band's page.
  covers: string;
}

export interface Unit {
  id: string;
  band: string;
  title: string;
  summary: string;
  // The tool the unit is built on, in words.
  tool: string;
  // What goes in the portfolio by the end of the unit.
  keeps: string;
}

export const BANDS: Band[] = [
  {
    id: 'k-2',
    name: 'Grades K to 2',
    ages: 'Ages 5 to 8',
    covers: 'Mixing the primaries into new colors, warm and cool, light and dark, and choosing favorite pieces to keep.',
  },
  {
    id: '3-5',
    name: 'Grades 3 to 5',
    ages: 'Ages 8 to 11',
    covers: 'Tints and shades, color schemes, near and far in a picture, and writing a label for each piece.',
  },
  {
    id: '6-8',
    name: 'Grades 6 to 8',
    ages: 'Ages 11 to 14',
    covers: 'The full color wheel, shading for volume, perspective and the proportions of a figure.',
  },
  {
    id: '9-12',
    name: 'Grades 9 to 12',
    ages: 'Ages 14 to 18',
    covers: 'Working from a real painter’s palette, observational drawing and a portfolio built toward credit.',
  },
];

export const UNITS: Unit[] = [
  {
    id: 'mix-a-rainbow',
    band: 'k-2',
    title: 'Mix a rainbow',
    summary: 'Start with red, yellow, blue and white, and mix every color of the rainbow from them.',
    tool: 'Paint mixer',
    keeps: 'A recipe for each color of the rainbow, and a photo of a rainbow painted on paper.',
  },
  {
    id: 'warm-or-cool',
    band: 'k-2',
    title: 'Warm or cool hunt',
    summary: 'Find the warm and the cool colors hiding in a painting of a jungle.',
    tool: 'Pink elephant painting',
    keeps: 'The colors they found, sorted into warm and cool.',
  },
  {
    id: 'tint-and-shade',
    band: '3-5',
    title: 'Tint and shade ladder',
    summary: 'Add white and black a part at a time to make a five-step scale of one color.',
    tool: 'Paint mixer',
    keeps: 'A five-step value strip for each color, with its recipes.',
  },
  {
    id: 'near-and-far',
    band: '3-5',
    title: 'Near and far landscape',
    summary: 'Paint a landscape whose colors fade and cool as the hills get farther away.',
    tool: 'Paint mixer',
    keeps: 'The painting and a short artist statement.',
  },
  {
    id: 'a-masters-palette',
    band: '6-8',
    title: 'Steal a master’s palette',
    summary: 'Take one painter’s paints and match colors from one of their paintings by mixing.',
    tool: 'Paint mixer',
    keeps: 'The painter’s palette beside the recipes they mixed.',
  },
  {
    id: 'perspective-street',
    band: '6-8',
    title: 'Perspective street',
    summary: 'Draw a street with one vanishing point, then two.',
    tool: 'Perspective tool, in the works',
    keeps: 'The drawing with its vanishing points shown.',
  },
  {
    id: 'figure-in-eight-heads',
    band: '6-8',
    title: 'Figure in eight heads',
    summary: 'Pose a 3D figure and draw it, measuring the body in head lengths.',
    tool: '3D figure model, in the works',
    keeps: 'Timed gesture drawings and one finished figure.',
  },
  {
    id: 'limited-palette-study',
    band: '9-12',
    title: 'Limited palette study',
    summary: 'Paint a study with a real painter’s handful of paints, and explain each color choice.',
    tool: 'Paint mixer',
    keeps: 'A recipe book, the painting and the hours spent, toward a half credit.',
  },
  {
    id: 'figure-in-eight-heads',
    band: '9-12',
    title: 'Figure in eight heads',
    summary: 'Pose a 3D figure, draw it from several angles and work up one finished study.',
    tool: '3D figure model, in the works',
    keeps: 'Gesture sheets and a finished figure study.',
  },
];

const byOrder = (a: Lesson, b: Lesson) => a.data.order - b.data.order || a.id.localeCompare(b.id);

/** Every lesson that is ready to be seen, in order. */
export async function getLessons(): Promise<Lesson[]> {
  return (await getCollection('learn', ({ data }) => !data.draft)).sort(byOrder);
}

/** A lesson's place: its id in the collection is band/unit/lesson. */
export function placeOf(lesson: Lesson) {
  const [band, unit, id] = lesson.id.split('/');
  return { band, unit, id };
}

export const lessonsIn = (lessons: Lesson[], band: string, unit: string) =>
  lessons.filter((lesson) => {
    const at = placeOf(lesson);
    return at.band === band && at.unit === unit;
  });

export const bandPath = (band: string) => `/learn/${band}/`;
export const unitPath = (band: string, unit: string) => `/learn/${band}/${unit}/`;
export const lessonPath = (lesson: Lesson) => {
  const { band, unit, id } = placeOf(lesson);
  return `/learn/${band}/${unit}/${id}/`;
};

/** Units with lessons in them can be opened. The rest show as coming soon. */
export async function getUnits() {
  const lessons = await getLessons();
  return UNITS.map((unit) => ({ ...unit, lessons: lessonsIn(lessons, unit.band, unit.id) }));
}

export const portfolioPath = '/learn/portfolio/';
