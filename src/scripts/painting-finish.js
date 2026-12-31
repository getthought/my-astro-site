// The show when a painting's last color is in: each mix sweeps its color back over the gray picture,
// then the picture settles into its frame and the stars and the list follow. A press skips to the end.
import { LEVELS, shares } from './color-reveal.js';

const STROKE = 500; // ms for one color to cross the picture
const APART = 250; // ms between the starts of two strokes
const REST = 700; // ms to look at it before it is framed
const WET = 0.09; // how much of the picture's width the leading edge covers
const WIDEST = 640;

/** Get a picture ready: its pixels, and how much of each color is in each of them. */
async function load(canvas, url, colors) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const shrink = Math.min(1, WIDEST / image.naturalWidth);
  canvas.width = Math.round(image.naturalWidth * shrink);
  canvas.height = Math.round(image.naturalHeight * shrink);
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const level = (v) => Math.round((v / 255) * (LEVELS - 1));
  const shade = new Uint16Array(canvas.width * canvas.height);
  const seen = new Uint32Array(LEVELS ** 3);
  for (let i = 0; i < shade.length; i++) {
    shade[i] = (level(data[4 * i]) * LEVELS + level(data[4 * i + 1])) * LEVELS + level(data[4 * i + 2]);
    seen[shade[i]]++;
  }
  return { context, data, shade, table: shares(colors, seen), out: context.createImageData(canvas.width, canvas.height) };
}

/** Paint the picture with each stroke as far along as fronts says, where 1 is all the way across. */
function paint({ context, data, shade, table, out }, colors, fronts, ragged) {
  const { width, height } = out;
  const count = colors.length;
  const to = out.data;
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      const p = i * 4;
      let back = 0,
        wet = 0,
        whose = 0;
      for (let k = 0; k < count; k++) {
        const along = k % 2 ? 1 - x / width : x / width; // every other stroke comes from the right
        const past = fronts[k] - along - ragged[k][y];
        if (past <= 0) continue;
        back += table[shade[i] * count + k] * Math.min(1, past / WET);
        if (past < WET) {
          wet = 1 - past / WET;
          whose = k;
        }
      }
      const gray = 46 + 0.76 * (0.3 * data[p] + 0.59 * data[p + 1] + 0.11 * data[p + 2]);
      for (let c = 0; c < 3; c++) {
        const v = gray + (data[p + c] - gray) * back;
        to[p + c] = v + (colors[whose][c] - v) * wet * 0.8;
      }
      to[p + 3] = 255;
    }
  }
  context.putImageData(out, 0, 0);
}

export function mountFinish(dialog, calm) {
  const frame = dialog.querySelector('[data-won-frame]'),
    canvas = dialog.querySelector('[data-won-paint]');
  let turn = 0;

  const stage = (name) => (dialog.dataset.stage = name);
  function end() {
    turn++;
    frame.style.transform = '';
    stage('done');
  }

  // The press that skips the show shouldn't also press what is under it.
  dialog.addEventListener(
    'click',
    (event) => {
      if (dialog.dataset.stage === 'done') return;
      event.stopPropagation();
      event.preventDefault();
      end();
    },
    true,
  );
  dialog.addEventListener('keydown', (event) => {
    if (dialog.dataset.stage === 'done' || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    end();
  });
  dialog.addEventListener('close', end);

  /** Move the framed picture so that it fills the dialog. */
  function enlarge() {
    const room = dialog.getBoundingClientRect(),
      box = frame.getBoundingClientRect();
    const scale = Math.min((room.width * 0.94) / box.width, (room.height * 0.94) / box.height);
    const x = room.left + room.width / 2 - (box.left + box.width / 2),
      y = room.top + room.height / 2 - (box.top + box.height / 2);
    frame.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
  }

  return {
    async play(url, colors) {
      const mine = ++turn;
      frame.style.transform = '';
      if (calm.matches) return stage('done');
      stage('paint');
      let picture;
      try {
        [picture] = await Promise.all([load(canvas, url, colors), dialog.querySelector('[data-won-picture]').decode()]);
      } catch {
        if (mine === turn) end(); // without its picture there is nothing to show
        return;
      }
      if (mine !== turn) return;
      enlarge();
      // The bristles' uneven front, different for each stroke.
      const ragged = colors.map((_, k) =>
        Float32Array.from({ length: canvas.height }, (_, y) => 0.05 + 0.03 * Math.sin(y * 0.09 + k * 2) + 0.02 * Math.sin(y * 0.71 + k)),
      );
      const reach = 1.1 + WET; // far enough for the slowest bristle to clear the far side
      const total = STROKE + APART * (colors.length - 1);
      const began = performance.now();
      const step = () => {
        if (mine !== turn) return;
        const t = performance.now() - began;
        paint(
          picture,
          colors,
          colors.map((_, k) => {
            const along = Math.min(1, Math.max(0, (t - k * APART) / STROKE));
            return along * (2 - along) * reach;
          }),
          ragged,
        );
        if (t < total) return requestAnimationFrame(step);
        setTimeout(() => {
          if (mine !== turn) return;
          frame.style.transform = '';
          stage('frame');
          // The stars and the list come in with CSS, once the picture is in its place.
          setTimeout(() => mine === turn && end(), 3200);
        }, REST);
      };
      step();
    },
  };
}
