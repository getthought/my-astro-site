// Picking a color to match: from a picture on the page, the visitor's own picture, or at random.
// Pictures are opened in the browser and never uploaded.
import { paintSurface } from './paint-surface.js';

const LONGEST = 1000; // pictures are shrunk to this many pixels on their longer side

/** onPick(rgb, done) runs as the visitor points at colors; done is true once they let go. */
export function mountPicker(root, picture, onPick) {
  const $ = (s) => root.querySelector(s);
  const canvas = $('[data-picture]'),
    loupe = $('[data-loupe]'),
    file = $('[data-file]'),
    note = $('[data-picture-note]');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  paintSurface(canvas);
  let spot = null,
    started = false,
    choice = 0;

  function show(image, width, height) {
    const shrink = Math.min(1, LONGEST / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * shrink));
    canvas.height = Math.max(1, Math.round(height * shrink));
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    spot = null;
    loupe.hidden = true;
  }

  /** Load the starting picture the first time the panel opens. */
  async function open() {
    if (started) return;
    started = true;
    const mine = choice;
    const image = new Image();
    image.src = picture;
    try {
      await image.decode();
      if (mine === choice) show(image, image.naturalWidth, image.naturalHeight);
    } catch {
      note.textContent = "The picture didn't load. Use one of your own, or try a random color.";
    }
  }

  async function use(chosen) {
    if (!chosen) return;
    const mine = ++choice;
    try {
      const image = await createImageBitmap(chosen);
      if (mine !== choice) return;
      show(image, image.width, image.height);
      image.close();
      note.textContent = 'Your picture stays on this device.';
    } catch {
      note.textContent = "This browser can't open that file. Try a JPEG or PNG.";
    }
  }

  function pick(x, y, done) {
    spot = [Math.min(canvas.width - 1, Math.max(0, Math.round(x))), Math.min(canvas.height - 1, Math.max(0, Math.round(y)))];
    // Average a small patch, so one stray pixel doesn't decide it.
    const around = Math.max(1, Math.round(canvas.width / 250));
    const { data } = context.getImageData(spot[0] - around, spot[1] - around, 2 * around + 1, 2 * around + 1);
    const sum = [0, 0, 0];
    let seen = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue; // past the edge, or see-through
      seen++;
      for (let c = 0; c < 3; c++) sum[c] += data[i + c];
    }
    if (!seen) return;
    const rgb = sum.map((v) => Math.round(v / seen));
    loupe.hidden = false;
    loupe.style.left = `${((spot[0] + 0.5) / canvas.width) * 100}%`;
    loupe.style.top = `${((spot[1] + 0.5) / canvas.height) * 100}%`;
    loupe.style.background = `rgb(${rgb})`;
    onPick(rgb, done);
  }

  let held = null;
  const at = (event) => {
    const box = canvas.getBoundingClientRect();
    return [((event.clientX - box.left) / box.width) * canvas.width, ((event.clientY - box.top) / box.height) * canvas.height];
  };
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button) return;
    held = event.pointerId;
    canvas.setPointerCapture(held);
    pick(...at(event), false);
  });
  canvas.addEventListener('pointermove', (event) => event.pointerId === held && pick(...at(event), false));
  canvas.addEventListener('pointerup', (event) => {
    if (event.pointerId !== held) return;
    held = null;
    pick(...at(event), true);
  });
  canvas.addEventListener('pointercancel', () => (held = null));
  canvas.addEventListener('keydown', (event) => {
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], Enter: [0, 0] }[event.key];
    if (!move) return;
    event.preventDefault();
    const step = canvas.width / (event.shiftKey ? 12 : 60);
    const [x, y] = spot ?? [canvas.width / 2, canvas.height / 2];
    pick(x + move[0] * step, y + move[1] * step, event.key === 'Enter');
  });

  file.addEventListener('change', () => {
    use(file.files[0]);
    file.value = '';
  });
  root.addEventListener('dragover', (event) => event.preventDefault());
  root.addEventListener('drop', (event) => {
    event.preventDefault();
    use(event.dataTransfer.files[0]);
  });

  return {
    open,
    forget() {
      spot = null;
      loupe.hidden = true;
    },
  };
}
