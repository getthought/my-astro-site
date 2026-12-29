// Recipes for the pages about painters' palettes, worked out by the paint mixer's own pigment model.
import { PALETTES } from '../scripts/paints.js';
import { closest, describe, fromCode, mixHex, toCode, tubeNamed, TUBES } from '../scripts/pigment.js';

/** A recipe's color, its parts in words, and a link that lays its paints out in the mixer with the palette it came from. */
const card = (palette: string, name: string, parts: number[]) => ({
  name,
  hex: mixHex(parts),
  parts: describe(parts),
  link: `/experiments/paint-mixer/#palette=${palette}&mix=${toCode(parts)}`,
});

/** One of the mixer's palettes, with ways to mix from it. */
export function paletteNamed(id: string) {
  const { paints } = PALETTES.find((palette) => palette.id === id)!;
  const tubes = paints.map(tubeNamed);
  return {
    paints: tubes.map((k) => TUBES[k]),
    /** Amounts by paint name, such as { 'Zinc white': 4, Vermilion: 1 }. */
    recipe(name: string, amounts: Record<string, number>) {
      const code = Object.entries(amounts).map(([paint, n]) => {
        if (!paints.includes(paint)) throw new Error(`${paint} is not in the ${id} palette`);
        return `${TUBES[tubeNamed(paint)].id}.${n}`;
      });
      return card(id, name, fromCode(code.join(','))!);
    },
    /** The nearest these paints get to a color. */
    nearest(name: string, hex: string) {
      const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      return card(id, name, closest(rgb, tubes).parts);
    },
  };
}
