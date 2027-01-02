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

/** saved is the code of a mix just saved, if that is why the list changed. */
export function writeMixes(mixes, saved = null) {
  try {
    localStorage.setItem(STORE, JSON.stringify(mixes));
  } catch {
    // Private browsing can refuse. The list still works until the page closes.
  }
  // Other scripts on this page, such as a lesson's portfolio form, hear about it too.
  dispatchEvent(new CustomEvent(CHANGED, { detail: { mixes, saved } }));
}

/** Fired on this page whenever the mixes are written, with { mixes, saved }: the new list and any mix just saved. */
export const CHANGED = 'getthought-mixes-changed';

/** Run something when another tab changes the mixes. */
export const onMixes = (does) => addEventListener('storage', (event) => event.key === STORE && does());
