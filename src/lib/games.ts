// What the paint mixer's color games need, ready to go in the page as JSON: the paintings, their five colors and the daily ones.
import { getImage } from 'astro:assets';
import { fromCode } from '../scripts/pigment.js';
import { PALETTES } from '../scripts/paints.js';
import { DAILY, MATCHES } from './matches';
import { SETUPS } from './setups';

/** A link that opens the mixer on a painting's five colors. */
export const gameLink = (painter: string, drawing: string) => `/experiments/paint-mixer/#game=${painter}/${drawing}`;

function color({ at, hex, recipe }: { at: [number, number]; hex: string; recipe: string }, painter: string) {
  const { paints } = PALETTES.find(({ id }) => id === painter)!;
  const parts = fromCode(recipe);
  const known = paints.map((name) => name.toLowerCase().replaceAll(' ', '-'));
  if (!parts || !recipe.split(',').every((item) => known.includes(item.split('.')[0]))) throw new Error(`${recipe} is not a ${painter} recipe`);
  return { at, rgb: [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), recipe };
}

export async function gamesForMixer() {
  const paintings = await Promise.all(
    SETUPS.flatMap(({ id: painter, whose, drawings }) =>
      drawings.map(async ({ id, name, details, alt, painting, source, credit = 'via Wikimedia Commons' }) => {
        const key = `${painter}/${id}`;
        return {
          key,
          painter,
          whose,
          name,
          details,
          alt,
          source,
          credit,
          picture: (await getImage({ src: painting, width: 640 })).src,
          thumb: (await getImage({ src: painting, width: 320 })).src,
          colors: MATCHES[key].map((one) => ({ name: one.name, ...color(one, painter) })),
        };
      }),
    ),
  );
  const daily = DAILY.map(({ from, ...one }) => ({ from, ...color(one, from.split('/')[0]) }));
  return { paintings, daily };
}
