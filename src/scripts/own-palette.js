// The visitor's own palette for the mixer: the dialog that picks its paints, and a copy kept in this browser.
import { PICKING_ORDER } from './paints.js';

const STORE = 'getthought-palette';
const FEWEST = 2; // it takes two to mix
const MOST = 10; // as many as fit on the shelf, in two rows on a phone

/** The kept palette as { paints: names, chosen: whether it was the one in use }, or null. */
export function readOwn() {
  try {
    const { paints, chosen } = JSON.parse(localStorage.getItem(STORE));
    const known = PICKING_ORDER.filter((name) => paints.includes(name)).slice(0, MOST);
    return known.length < FEWEST ? null : { paints: known, chosen: chosen === true };
  } catch {
    return null; // nothing kept yet, or nothing readable
  }
}

export function writeOwn(own) {
  try {
    localStorage.setItem(STORE, JSON.stringify(own));
  } catch {
    // Private browsing can refuse. The palette still works until the page closes.
  }
}

/**
 * Set up the dialog. `drawPaint` paints a named dab on a canvas, and `use` gets the chosen names.
 * Returns a function that opens it with some paints already picked.
 */
export function mountOwnPalette(dialog, drawPaint, use) {
  const $ = (s) => dialog.querySelector(s);
  const list = $('[data-own-list]'),
    count = $('[data-own-count]'),
    done = $('[data-own-done]');
  let boxes = [];

  const picked = () => boxes.filter((box) => box.checked).map((box) => box.value);

  function refresh() {
    const n = picked().length;
    count.textContent = n === MOST ? `All ${n} picked` : n ? `${n} picked` : 'None picked yet';
    for (const box of boxes) box.disabled = n === MOST && !box.checked;
    done.disabled = n < FEWEST;
  }

  function fill() {
    list.replaceChildren(
      ...PICKING_ORDER.map((name) => {
        const item = $('[data-own-card]').content.cloneNode(true).firstElementChild;
        item.querySelector('input').value = name;
        item.querySelector('[data-own-name]').textContent = name;
        drawPaint(item.querySelector('canvas'), name);
        return item;
      }),
    );
    boxes = [...list.querySelectorAll('input')];
  }

  list.addEventListener('change', refresh);
  $('[data-own-cancel]').addEventListener('click', () => dialog.close());
  done.addEventListener('click', () => {
    dialog.close();
    use(picked());
  });
  // A press on the backdrop lands on the dialog itself.
  dialog.addEventListener('click', (event) => event.target === dialog && dialog.close());
  // Escape closes the dialog. Keep it from also emptying the knife.
  dialog.addEventListener('keydown', (event) => event.key === 'Escape' && event.stopPropagation());

  return (paints = []) => {
    if (!boxes.length) fill();
    for (const box of boxes) box.checked = paints.includes(box.value);
    refresh();
    dialog.showModal();
    list.scrollTop = 0;
  };
}
