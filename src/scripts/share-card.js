// A picture of what a visitor achieved in the color games, made in the browser for them to post, and the dialog that offers it.
import { MOST } from './mixer-titles.js';
import { canCopy, copyPicture, postTo } from './places.js';

const WIDTH = 1080,
  HEIGHT = 1350, // the tallest shape Instagram shows whole
  EDGE = 72;
const PAPER = '#f7f7f5',
  INK = '#17171a',
  MUTED = '#5d5d63',
  LINE = '#cfcfca',
  ORANGE = '#ea5f2f';

function star(context, x, y, r, full) {
  context.beginPath();
  for (let i = 0; i < 10; i++) {
    const far = i % 2 ? r * 0.45 : r,
      turn = (i * Math.PI) / 5 - Math.PI / 2;
    context.lineTo(x + Math.cos(turn) * far, y + Math.sin(turn) * far);
  }
  context.closePath();
  context.fillStyle = full ? ORANGE : LINE;
  context.fill();
}

/** Text on one line, made smaller if it would not fit. Returns its size. */
function write(context, text, x, y, size, { weight = 400, color = INK, width = WIDTH - 2 * EDGE, align = 'left' } = {}) {
  const font = (px) => `${weight} ${px}px "Archivo Variable", system-ui, sans-serif`;
  context.font = font(size);
  context.letterSpacing = weight > 500 ? `${-0.02 * size}px` : '0px';
  const fits = Math.min(size, (size * width) / context.measureText(text).width);
  context.font = font(fits);
  context.textAlign = align;
  context.fillStyle = color;
  context.fillText(text, x, y);
  context.letterSpacing = '0px';
}

/**
 * card has { title, line } and one of:
 *   picture and results: a painting, and its colors as { amounts, stars }
 *   chart: a column for each painting, of amounts, or null where a color is still to be matched
 *   dab: { amounts, stars, trail, badge }, a big dab of one color. All but the amounts are optional.
 * dab(canvas, amounts, width, height, seed, scale) paints a dab of a mix.
 */
async function drawCard(card, dab) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  await Promise.all([400, 650].map((weight) => document.fonts.load(`${weight} 40px "Archivo Variable"`))).catch(() => {});
  context.fillStyle = PAPER;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  const paint = (amounts, x, y, size, seed, scale, zoom = 1) => {
    const dish = document.createElement('canvas');
    const total = amounts.reduce((sum, v) => sum + v, 0);
    dab(dish, amounts.map((v) => (v / total) * 1.2), size / zoom, size / zoom, seed, scale / zoom);
    context.drawImage(dish, x - size / 2, y - size / 2, size, size);
  };

  if (card.picture) {
    const image = new Image();
    image.src = card.picture;
    await image.decode();
    // Whole, never cropped. A tall one has its colors down the side, a wide one underneath.
    const tall = image.naturalWidth < 0.85 * image.naturalHeight,
      room = tall ? [740, 880] : [WIDTH - 2 * EDGE, 690];
    const fit = Math.min(room[0] / image.naturalWidth, room[1] / image.naturalHeight);
    const width = image.naturalWidth * fit,
      height = image.naturalHeight * fit;
    context.drawImage(image, EDGE, EDGE + room[1] - height, width, height);
    const base = EDGE + room[1];
    write(context, card.title, EDGE, base + 134, 116, { weight: 650 });
    write(context, card.line, EDGE, base + 196, 42);
    const count = card.results.length;
    card.results.forEach(({ amounts, stars }, i) => {
      const x = tall ? (EDGE + width + WIDTH) / 2 : EDGE + ((WIDTH - 2 * EDGE) / count) * (i + 0.5),
        y = tall ? base - height + (height / count) * (i + 0.5) - 20 : 1080;
      paint(amounts, x, y, 170, i * 1.7 + 0.4, tall ? 1.7 : 1.9);
      for (let k = 0; k < MOST; k++) star(context, x + (k - 1) * 40, y + (tall ? 82 : 110), 17, k < stars);
    });
  } else if (card.chart) {
    write(context, card.title, EDGE, 210, 168, { weight: 650 });
    write(context, card.line, EDGE, 286, 42);
    const step = (WIDTH - 2 * EDGE) / 10;
    // Two paintings to a row of ten, so the dabs are big enough to enjoy.
    card.chart.flat().forEach((amounts, i) => {
      const x = EDGE + step * ((i % 10) + 0.5),
        y = 400 + step * 1.12 * Math.floor(i / 10);
      if (amounts) return paint(amounts, x, y, step, i * 1.7 + 0.4, 1.05);
      context.beginPath();
      context.arc(x, y, 9, 0, 2 * Math.PI);
      context.fillStyle = LINE;
      context.fill();
    });
  } else {
    const { amounts, stars = 0, trail = [], badge } = card.dab;
    paint(amounts, WIDTH / 2, 430, 760, 2.2, 9, 3); // enlarged, since the knife's ridges flatten out on a very big dab
    write(context, card.title, EDGE, 920, 116, { weight: 650 });
    write(context, card.line, EDGE, 982, 42);
    for (let k = 0; stars && k < MOST; k++) star(context, EDGE + 30 + k * 76, 1062, 32, k < stars);
    if (badge) {
      const x = EDGE + (stars ? MOST * 76 + 12 : 0);
      context.font = '650 38px "Archivo Variable", system-ui, sans-serif';
      context.fillStyle = INK;
      context.beginPath();
      context.roundRect(x, 1026, context.measureText(badge).width + 56, 72, 36);
      context.fill();
      write(context, badge, x + 28, 1076, 38, { weight: 650, color: '#fff' });
    }
    const colors = { '🟩': '#3f9b57', '🟨': '#e8c02f', '🟧': '#e58a35', '⬜': LINE };
    trail.forEach((square, i) => {
      context.fillStyle = colors[square];
      context.beginPath();
      context.roundRect(EDGE + i * 64, 1130, 54, 54, 8);
      context.fill();
    });
  }
  write(context, 'Paint mixer', EDGE, HEIGHT - 64, 36, { weight: 650 });
  write(context, 'getthought.com', WIDTH - EDGE, HEIGHT - 64, 36, { color: MUTED, align: 'right' });
  return new Promise((done) => canvas.toBlob(done, 'image/png'));
}

/** Set up the share dialog. Returns a function that opens it on a card, which also has { heading, alt, file, text, link, copyText }. */
export function mountShareCard(dialog, dab) {
  const $ = (s) => dialog.querySelector(s);
  const picture = $('[data-card-picture]'),
    menu = $('[data-card-menu]'),
    places = $('[data-card-places]'),
    saveLink = $('[data-card-save]'),
    copyButton = $('[data-card-copy]'),
    textButton = $('[data-card-text]'),
    status = $('[data-card-status]');
  let card = null,
    file = null,
    address = '',
    turn = 0;

  for (const button of places.querySelectorAll('[data-place]'))
    button.addEventListener('click', () => file && postTo(button.dataset.place, { ...card, file, saveLink, status }));
  menu.addEventListener('click', async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file], text: `${card.text} ${card.link}` });
    } catch (e) {
      if (e.name !== 'AbortError') status.textContent = "Sharing didn't work here. Save the picture and send it yourself.";
    }
  });
  const copies = (button, copy, done) =>
    button.addEventListener('click', async () => {
      try {
        await copy();
        status.textContent = done;
      } catch {
        status.textContent = "Copying didn't work here. Save the picture instead.";
      }
    });
  copies(copyButton, () => copyPicture(file), 'Copied. Paste it into a message or post.');
  copies(textButton, () => navigator.clipboard.writeText(card.copyText), 'Copied as text. Paste it anywhere.');

  dialog.addEventListener('close', () => {
    if (dialog.open) return; // already open again on another card
    turn++;
    picture.removeAttribute('src');
    saveLink.removeAttribute('href');
    if (address) URL.revokeObjectURL(address);
    address = '';
    file = null;
  });

  return async (chosen) => {
    const mine = ++turn;
    card = chosen;
    file = null;
    $('[data-card-heading]').textContent = card.heading;
    status.textContent = '';
    menu.hidden = places.hidden = copyButton.hidden = true;
    saveLink.hidden = true;
    textButton.hidden = !card.copyText;
    dialog.showModal();
    const blob = await drawCard(card, dab).catch(() => null);
    if (mine !== turn) return;
    if (!blob) {
      status.textContent = "The picture didn't come out. Close this and try again.";
      return;
    }
    file = new File([blob], card.file, { type: 'image/png' });
    address = URL.createObjectURL(blob);
    picture.src = saveLink.href = address;
    picture.alt = card.alt;
    saveLink.download = card.file;
    // A phone's own share menu reaches every app on it. A computer's rarely includes social sites, so those get buttons.
    const canShare = !!navigator.canShare?.({ files: [file] }),
      phone = matchMedia('(pointer: coarse)').matches;
    menu.hidden = !canShare;
    menu.classList.toggle('main', phone);
    menu.textContent = phone ? 'Share it' : 'Mail, Messages and more';
    places.hidden = canShare && phone;
    copyButton.hidden = !canCopy() || (canShare && phone);
    saveLink.hidden = false;
  };
}
