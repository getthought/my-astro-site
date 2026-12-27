// A painting in progress, kept in this browser so it is still there after a trip to the mixer or a reload.
// Each tab has its own. The painting goes in IndexedDB, and a note of it in sessionStorage,
// which lasts as long as the tab does. Nothing is uploaded.
const NOTE = 'getthought-painting';
const STORE = 'paintings';
const DAY = 24 * 60 * 60 * 1000; // paintings from closed tabs are cleared out after this long

/** What this tab has kept: { id, from, thumb }, or null. from is the page it was painted on. */
export function keptPainting() {
  try {
    const note = JSON.parse(sessionStorage.getItem(NOTE));
    return typeof note?.id === 'string' && /^\/(?!\/)/.test(note.from) ? note : null;
  } catch {
    return null;
  }
}

let opened;
const open = () =>
  (opened ??= new Promise((done, fail) => {
    const ask = indexedDB.open('getthought', 1);
    ask.onupgradeneeded = () => ask.result.createObjectStore(STORE);
    ask.onsuccess = () => done(ask.result);
    ask.onerror = () => fail(ask.error);
  }));

async function use(mode, does) {
  const db = await open();
  return new Promise((done, fail) => {
    const job = db.transaction(STORE, mode),
      ask = does(job.objectStore(STORE));
    job.oncomplete = () => done(ask?.result);
    job.onerror = job.onabort = () => fail(job.error);
  });
}

/** Resolves once the painting is safely stored, and rejects if this browser won't store it. */
export async function keepPainting(painting, thumb) {
  const id = keptPainting()?.id ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  await use('readwrite', (store) => store.put({ ...painting, when: Date.now() }, id));
  sessionStorage.setItem(NOTE, JSON.stringify({ id, from: location.pathname, thumb }));
}

export async function fetchPainting() {
  const note = keptPainting();
  return note && use('readonly', (store) => store.get(note.id));
}

export async function forgetPainting() {
  const note = keptPainting();
  if (!note) return;
  sessionStorage.removeItem(NOTE);
  await use('readwrite', (store) => store.delete(note.id));
}

/** Clear out what closed tabs left behind. */
export async function tidyPaintings() {
  const mine = keptPainting()?.id;
  await use('readwrite', (store) => {
    // The key starts with the time the painting was begun, so there's no need to load the paintings.
    store.getAllKeys().onsuccess = ({ target }) => {
      for (const id of target.result) if (id !== mine && Date.now() - parseInt(id) > DAY) store.delete(id);
    };
  });
}
