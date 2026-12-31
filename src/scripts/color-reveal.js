// A painting that starts in gray and gets its colors back as they are matched.
import { toLab } from './pigment.js';

const WIDEST = 560; // pixels
const SOFT = 0.035; // how gently one color's share of the picture gives way to the next
const ROUNDS = 10; // passes at sharing the picture out more evenly
export const LEVELS = 32; // steps of red, green and blue that get their own answer, which keeps this fast

/**
 * Each shade's share for each color. Hue counts for more than lightness, so a dark blue still goes with the blues.
 * seen says how much of the picture is each shade. Colors that would bring back most of it at once give some up.
 */
export function shares(colors, seen) {
  const place = (rgb) => {
    const [l, a, b] = toLab(rgb);
    return [0.6 * l, 2 * a, 2 * b];
  };
  const centers = colors.map(place);
  const count = colors.length;
  const far = new Float32Array(LEVELS ** 3 * count);
  const step = 255 / (LEVELS - 1);
  for (let shade = 0; shade < LEVELS ** 3; shade++) {
    if (!seen[shade]) continue;
    const here = place([Math.floor(shade / LEVELS ** 2) * step, (Math.floor(shade / LEVELS) % LEVELS) * step, (shade % LEVELS) * step]);
    centers.forEach((c, k) => (far[shade * count + k] = Math.hypot(c[0] - here[0], c[1] - here[1], c[2] - here[2])));
  }
  const table = new Float32Array(far.length);
  const edge = colors.map(() => 0); // a head start for the colors with little of the picture
  for (let round = 0; round < ROUNDS; round++) {
    const area = colors.map(() => 0);
    let all = 0;
    for (let shade = 0; shade < LEVELS ** 3; shade++) {
      if (!seen[shade]) continue;
      const at = shade * count;
      let near = Infinity,
        total = 0;
      for (let k = 0; k < count; k++) near = Math.min(near, far[at + k] - edge[k]);
      for (let k = 0; k < count; k++) total += table[at + k] = Math.exp((near - far[at + k] + edge[k]) / SOFT);
      for (let k = 0; k < count; k++) area[k] += seen[shade] * (table[at + k] /= total);
      all += seen[shade];
    }
    if (round < ROUNDS - 1) area.forEach((v, k) => (edge[k] += 0.12 * (1 / count - v / all)));
  }
  return table;
}

/** Returns { open, show }: open loads a picture, and show says which colors are back and which spot to ring. */
export function mountReveal(canvas, calm) {
  const context = canvas.getContext('2d');
  let source = null, // the picture's own pixels
    out,
    shade, // each pixel's row in the table
    table,
    count = 0;
  let now = [],
    goal = [],
    spot = null,
    frame = 0,
    turn = 0;

  function draw() {
    if (!source) return;
    const color = new Float32Array(LEVELS ** 3);
    for (let i = 0; i < color.length; i++) for (let k = 0; k < count; k++) color[i] += table[i * count + k] * now[k];
    const from = source.data,
      to = out.data;
    for (let i = 0, p = 0; i < shade.length; i++, p += 4) {
      const back = color[shade[i]];
      const gray = 46 + 0.76 * (0.3 * from[p] + 0.59 * from[p + 1] + 0.11 * from[p + 2]);
      to[p] = gray + (from[p] - gray) * back;
      to[p + 1] = gray + (from[p + 1] - gray) * back;
      to[p + 2] = gray + (from[p + 2] - gray) * back;
      to[p + 3] = 255;
    }
    context.putImageData(out, 0, 0);
    if (!spot) return;
    // Sized for the screen, since the picture is shown small on a phone.
    const scale = canvas.width / (canvas.clientWidth || canvas.width);
    const x = spot.at[0] * canvas.width,
      y = spot.at[1] * canvas.height;
    context.beginPath();
    context.arc(x, y, 9 * scale, 0, 2 * Math.PI);
    context.fillStyle = `rgb(${spot.rgb})`;
    context.fill();
    context.lineWidth = 5 * scale;
    context.strokeStyle = '#17171a';
    context.stroke();
    context.lineWidth = 2.5 * scale;
    context.strokeStyle = '#fff';
    context.stroke();
  }

  function run() {
    cancelAnimationFrame(frame);
    if (calm.matches) now = [...goal];
    const start = [...now];
    let since = null;
    const step = (time) => {
      since ??= time;
      const t = Math.min(1, (time - since) / 1100);
      const eased = 1 - (1 - t) ** 3;
      now = goal.map((v, k) => start[k] + (v - start[k]) * eased);
      draw();
      if (t < 1) frame = requestAnimationFrame(step);
    };
    if (now.some((v, k) => v !== goal[k])) frame = requestAnimationFrame(step);
    else draw();
  }

  return {
    async open(url, colors, back) {
      const mine = ++turn;
      cancelAnimationFrame(frame);
      source = null;
      context.clearRect(0, 0, canvas.width, canvas.height);
      count = colors.length;
      goal = back.map(Number);
      now = [...goal];
      const image = new Image();
      image.src = url;
      try {
        await image.decode();
      } catch {
        return; // the game works without its picture
      }
      if (mine !== turn) return;
      const shrink = Math.min(1, WIDEST / image.naturalWidth);
      canvas.width = Math.round(image.naturalWidth * shrink);
      canvas.height = Math.round(image.naturalHeight * shrink);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      source = context.getImageData(0, 0, canvas.width, canvas.height);
      out = context.createImageData(canvas.width, canvas.height);
      shade = new Uint16Array(canvas.width * canvas.height);
      const { data } = source;
      const level = (v) => Math.round((v / 255) * (LEVELS - 1));
      for (let i = 0; i < shade.length; i++) shade[i] = (level(data[4 * i]) * LEVELS + level(data[4 * i + 1])) * LEVELS + level(data[4 * i + 2]);
      const seen = new Uint32Array(LEVELS ** 3);
      for (const one of shade) seen[one]++;
      table = shares(colors, seen);
      now = [...goal];
      draw();
    },
    show(back, ring) {
      goal = back.map(Number);
      spot = ring;
      if (source) run();
      else now = [...goal];
    },
    draw,
  };
}
