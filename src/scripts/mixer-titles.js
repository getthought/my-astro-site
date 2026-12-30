// What a visitor's stars in the color games add up to: a title overall, one for each painting, and running totals.
export const MOST = 3; // stars for one color

/** Overall titles, by the share of every star on offer, so they keep up when paintings are added. The first star earns the first. */
const TITLES = [
  { name: 'Apprentice', article: 'an', share: 0 },
  { name: 'Color Hand', article: 'a', share: 1 / 15 }, // one painting done perfectly
  { name: 'Colorist', article: 'a', share: 0.25 },
  { name: 'Master Mixer', article: 'a', share: 0.6 },
  { name: 'Old Master', article: 'an', share: 0.9 },
];
/** A painting's title, once all of its colors are matched. */
const PAINTING_TITLES = [
  { name: 'Masterpiece', share: 1 },
  { name: 'Finished', share: 2 / 3 },
  { name: 'Study', share: 0 },
];

export const starsIn = (results) => (results ?? []).reduce((total, result) => total + (result?.stars ?? 0), 0);

export function paintingTitle(results, colors) {
  if (!results || results.filter(Boolean).length < colors) return null;
  return PAINTING_TITLES.find(({ share }) => starsIn(results) >= share * MOST * colors).name;
}

/** The better of two results for one color: more stars, then fewer tries, then less time, then whichever came first. */
export function better(old, one) {
  if (!old) return one;
  const tries = (r) => r.tries ?? Infinity, // results from before these were counted
    ms = (r) => r.ms ?? Infinity;
  if (one.stars !== old.stars) return one.stars > old.stars ? one : old;
  if (tries(one) !== tries(old)) return tries(one) < tries(old) ? one : old;
  return ms(one) < ms(old) ? one : old;
}

/** kept is what color-game.js stores. today is the number of today's color. */
export function standing(kept, paintings, today) {
  const all = paintings.reduce((total, { colors }) => total + MOST * colors.length, 0);
  const best = paintings.map(({ key }) => kept.best[key] ?? []);
  const stars = best.reduce((total, results) => total + starsIn(results), 0);
  const need = ({ share }) => Math.max(1, Math.ceil(share * all));
  const rank = TITLES.findLastIndex((title) => stars >= need(title));
  const next = TITLES[rank + 1];
  return {
    stars,
    all,
    rank, // -1 before the first star
    title: TITLES[rank] ?? null,
    next: next ? { ...next, left: need(next) - stars } : null,
    // How far along the way from this title to the next, from 0 to 1.
    full: next ? (stars - (rank < 0 ? 0 : need(TITLES[rank]))) / (need(next) - (rank < 0 ? 0 : need(TITLES[rank]))) : 1,
    colors: best.flat().filter(Boolean).length + Object.keys(kept.days).length,
    paintings: paintings.filter(({ key, colors }) => paintingTitle(kept.best[key], colors.length)).length,
    streak: kept.streak && kept.streak.last >= today - 1 ? kept.streak.days : 0, // still alive until today's is missed
  };
}

/**
 * Two records of the same player put together, such as a phone's and a computer's: { best, days, streak }.
 * The best result wins for each painting's color. A day's first result stands.
 */
export function mergeProgress(a, b) {
  const best = {};
  for (const key of new Set([...Object.keys(a.best), ...Object.keys(b.best)])) {
    const [one = [], two = []] = [a.best[key], b.best[key]];
    best[key] = Array.from({ length: Math.max(one.length, two.length) }, (_, i) => (two[i] ? better(one[i], two[i]) : (one[i] ?? null)));
  }
  const days = { ...b.days, ...a.days };
  const [one, two] = [a.streak, b.streak];
  const streak = !one || !two ? (one ?? two ?? null) : one.last !== two.last ? (one.last > two.last ? one : two) : one.days >= two.days ? one : two;
  return { best, days, streak };
}
