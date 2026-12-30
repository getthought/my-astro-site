// House players: made up by us, marked as such on the board, so an early visitor has someone to beat.
// They are never stored or counted as players, and a real player wins any tie with them.
// To remove them for good, delete this file and its uses in index.js.
export const HOUSE_UNTIL = 10; // they leave a day's board once it has this many real players

// stars, then the fewest and most tries and seconds they take. The best of them is well short of a perfect round.
const HOUSE = [
  { name: 'Pink Elephant', stars: 3, tries: [8, 11], seconds: [260, 400] },
  { name: 'Muddy Knife', stars: 2, tries: [5, 7], seconds: [180, 300] },
  { name: 'Oily Rag', stars: 2, tries: [9, 12], seconds: [240, 420] },
  { name: 'Wobbly Easel', stars: 1, tries: [7, 10], seconds: [200, 380] },
  { name: 'Drip', stars: 1, tries: [12, 16], seconds: [360, 600] },
];

export const HOUSE_NAMES = HOUSE.map(({ name }) => name);

/** The same every time for a given day, and a little different from one day to the next. */
export function housePlayers(day) {
  return HOUSE.map(({ name, stars, tries, seconds }, i) => {
    const pick = ([low, high], salt) => {
      const wave = Math.sin(day * 12.9898 + i * 78.233 + salt * 37.719) * 43758.5453;
      return low + Math.floor((wave - Math.floor(wave)) * (high - low + 1));
    };
    return { name, stars, tries: pick(tries, 1), ms: pick(seconds, 2) * 1000, house: true };
  });
}
