// How many paintings this visitor had saved when this browser last heard, so the toy can say so without asking the server.
const STORE = 'getthought-saved-paintings';

export function savedCount() {
  try {
    return Number(localStorage.getItem(STORE)) || 0;
  } catch {
    return 0;
  }
}
export function setSavedCount(n) {
  try {
    if (n) localStorage.setItem(STORE, n);
    else localStorage.removeItem(STORE);
  } catch {
    // They are still listed in the panel.
  }
}
