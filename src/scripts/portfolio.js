// The home art portfolio: a dated log of the lessons saved in /learn/, kept in this browser.
// Each entry is { id, date, learner, lesson: { path, title, unit, band, standard }, minutes, note, mixes, photo },
// where mixes are { hex, name } from the paint mixer and photo is a small JPEG as a data URL, or null.
const STORE = 'getthought-portfolio';
const LEARNER = 'getthought-learner';

const isEntry = (entry) =>
  typeof entry?.id === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(entry.date) &&
  typeof entry.lesson?.title === 'string' &&
  Number.isFinite(entry.minutes) &&
  Array.isArray(entry.mixes);

export function readPortfolio() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORE) ?? '[]');
    return Array.isArray(stored) ? stored.filter(isEntry) : [];
  } catch {
    return [];
  }
}

/** Returns false when the browser refuses, which is usually a full store or private browsing. */
export function writePortfolio(entries) {
  try {
    localStorage.setItem(STORE, JSON.stringify(entries));
    return true;
  } catch {
    return false;
  }
}

/** Newest date first, then the one saved last. */
export const inOrder = (entries) =>
  [...entries].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

export function readLearner() {
  try {
    return localStorage.getItem(LEARNER) ?? '';
  } catch {
    return '';
  }
}

export function writeLearner(name) {
  try {
    if (name) localStorage.setItem(LEARNER, name);
    else localStorage.removeItem(LEARNER);
  } catch {
    // Not worth a message. The name just won't be filled in next time.
  }
}

/** Today in the visitor's own time zone, as YYYY-MM-DD. */
export function today() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** A date as it reads in a sentence, in the visitor's language. */
export const inWordsDate = (date) =>
  new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });

/** A photo of the work, made small enough to keep many in the browser. */
export async function photoFrom(file, longest = 900, quality = 0.72) {
  const bitmap = await createImageBitmap(file);
  const k = Math.min(1, longest / Math.max(bitmap.width, bitmap.height));
  const sheet = document.createElement('canvas');
  sheet.width = Math.max(1, Math.round(bitmap.width * k));
  sheet.height = Math.max(1, Math.round(bitmap.height * k));
  const c = sheet.getContext('2d');
  c.imageSmoothingQuality = 'high';
  c.drawImage(bitmap, 0, 0, sheet.width, sheet.height);
  bitmap.close?.();
  return sheet.toDataURL('image/jpeg', quality);
}

/** The log as a spreadsheet file, one row per lesson. */
export function toCsv(entries) {
  const cell = (v) => `"${String(v ?? '').replaceAll('"', '""')}"`;
  const rows = [
    ['Date', 'Learner', 'Grade band', 'Unit', 'Lesson', 'Standard', 'Minutes', 'Note', 'Recipes', 'Photo'],
    ...inOrder(entries).map((e) => [
      e.date,
      e.learner,
      e.lesson.band,
      e.lesson.unit,
      e.lesson.title,
      e.lesson.standard,
      e.minutes,
      e.note,
      e.mixes.map(({ name }) => name).join('; '),
      e.photo ? 'Yes, in the printed portfolio' : '',
    ]),
  ];
  return rows.map((row) => row.map(cell).join(',')).join('\r\n');
}
