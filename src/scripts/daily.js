// The daily color, by the numbers. The page and the leaderboard's server both use this, so they can't disagree.
const FIRST_DAY = Date.UTC(2026, 11, 29) / 864e5; // daily color 1

/** The number of the day that starts at a midnight given in UTC. */
export const dayNumber = (midnight) => midnight / 864e5 - FIRST_DAY + 1;

/** Which of the daily colors a day gets. They come round again when they run out. */
export const pickDaily = (daily, day) => daily[(day - 1) % daily.length];

/** Three for the shortest recipe, two for up to half as many parts again, and a hint costs one. */
export function starsFor(parts, best, hinted) {
  const stars = parts <= best ? 3 : parts <= Math.ceil(best * 1.5) ? 2 : 1;
  return hinted ? Math.min(2, stars) : stars;
}
