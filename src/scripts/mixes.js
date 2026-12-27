// The visitor's saved mixes, kept in this browser. The mixer writes them and the wet paint toy reads them.
// Each is { code, hex, name }: the recipe as it appears in links, its color, and the recipe in words.
const STORE = 'getthought-mixes';

export function readMixes() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORE) ?? '[]');
    if (!Array.isArray(stored)) return [];
    return stored.filter((mix) => typeof mix?.code === 'string' && typeof mix.name === 'string' && /^#[0-9a-f]{6}$/.test(mix.hex));
  } catch {
    return [];
  }
}

export function writeMixes(mixes) {
  try {
    localStorage.setItem(STORE, JSON.stringify(mixes));
  } catch {
    // Private browsing can refuse. The list still works until the page closes.
  }
}

/** The name of a tab with a painting in it that opened the mixer, so the mixer can send colors back to it. */
export const PAINT_TAB = 'getthought-paint';

/** Run something when another tab changes the mixes. */
export const onMixes = (does) => addEventListener('storage', (event) => event.key === STORE && does());
