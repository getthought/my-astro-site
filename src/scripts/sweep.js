// Clear and Dry, made to look like something happening to the paper.
// The paint itself changes at once. These lay a picture of how it was on top and take that away from left to right,
// so painting, undo and saving never have to wait for them.

const CLEAR = 450,
  DRY = 600,
  FADE = 150; // for people who ask for less motion
const inOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export function mountSweep(root, canvas) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let sheet = null,
    turn = 0;
  function end() {
    cancelAnimationFrame(turn);
    sheet?.remove();
    sheet = null;
  }

  /** Call it before the paint changes, with the painting on screen. Then call what it returns. */
  function ready(kind) {
    end();
    const before = document.createElement('canvas'),
      { width: w, height: h } = canvas;
    before.width = w;
    before.height = h;
    before.getContext('2d').drawImage(canvas, 0, 0);
    return () => {
      sheet = document.createElement('canvas');
      sheet.width = w;
      sheet.height = h;
      sheet.ariaHidden = 'true';
      Object.assign(sheet.style, {
        position: 'absolute',
        left: `${canvas.offsetLeft}px`,
        top: `${canvas.offsetTop}px`,
        width: `${canvas.clientWidth}px`,
        height: `${canvas.clientHeight}px`,
        pointerEvents: 'none',
      });
      const c = sheet.getContext('2d'),
        streak = document.createElement('canvas'),
        px = w / canvas.clientWidth;
      c.drawImage(before, 0, 0);
      root.querySelector('.dock').before(sheet);
      if (calm.matches) {
        const mine = sheet;
        mine.animate({ opacity: [1, 0] }, { duration: FADE, fill: 'forwards' }).finished.then(() => mine === sheet && end(), () => {});
        return;
      }
      const draw = kind === 'clear' ? scrape : warm,
        lasts = kind === 'clear' ? CLEAR : DRY;
      let began = 0;
      const frame = (now) => {
        began ||= now;
        const t = (now - began) / lasts;
        if (t >= 1) return end();
        c.globalCompositeOperation = 'source-over';
        c.clearRect(0, 0, w, h);
        draw(c, before, inOut(t), w, h, px, streak);
        turn = requestAnimationFrame(frame);
      };
      turn = requestAnimationFrame(frame);
    };
  }
  return { ready, end };
}

/** A wide knife pulls the paint off, leaving a thin smear that runs out behind it. */
function scrape(c, before, s, w, h, px, streak) {
  const blade = 30 * px,
    smear = 150 * px,
    edge = Math.round(-blade + s * (w + blade * 2 + smear)); // the blade's front
  if (edge < w) c.drawImage(before, Math.max(0, edge), 0, w - Math.max(0, edge), h, Math.max(0, edge), 0, w - Math.max(0, edge), h);
  // What the blade is dragging along, stretched out and thinner the further back it is.
  const from = Math.min(w - 3, Math.max(0, edge)),
    back = edge - blade - smear;
  streak.width = Math.ceil(smear);
  streak.height = h;
  const k = streak.getContext('2d');
  k.drawImage(before, from, 0, 3, h, 0, 0, streak.width, h);
  k.globalCompositeOperation = 'destination-in';
  const thin = k.createLinearGradient(0, 0, streak.width, 0);
  thin.addColorStop(0, 'rgb(0 0 0 / 0)');
  thin.addColorStop(0.6, 'rgb(0 0 0 / 0.22)');
  thin.addColorStop(1, 'rgb(0 0 0 / 0.65)');
  k.fillStyle = thin;
  k.fillRect(0, 0, streak.width, h);
  c.drawImage(streak, back, 0);
  const steel = c.createLinearGradient(edge - blade, 0, edge, 0);
  steel.addColorStop(0, '#83868d');
  steel.addColorStop(0.35, '#e9ebee');
  steel.addColorStop(0.8, '#b4b7bd');
  steel.addColorStop(1, '#6d7077');
  c.fillStyle = 'rgb(23 23 26 / 0.16)'; // its shadow on the paint ahead
  c.fillRect(edge, 0, 5 * px, h);
  c.fillStyle = steel;
  c.fillRect(edge - blade, 0, blade, h);
  // The neck and handle trail behind the middle of the blade.
  const mid = h * 0.45;
  c.fillStyle = '#8d9097';
  c.beginPath();
  c.moveTo(edge - blade + 1, mid - 46 * px);
  c.quadraticCurveTo(edge - blade - 20 * px, mid - 8 * px, edge - blade - 60 * px, mid - 7 * px);
  c.lineTo(edge - blade - 60 * px, mid + 7 * px);
  c.quadraticCurveTo(edge - blade - 20 * px, mid + 8 * px, edge - blade + 1, mid + 46 * px);
  c.fill();
  c.fillStyle = '#c9a36b';
  c.beginPath();
  c.roundRect(edge - blade - 190 * px, mid - 14 * px, 134 * px, 28 * px, 13 * px);
  c.fill();
}

/** Warm light passes over, and the shine is gone behind it. */
function warm(c, before, s, w, h, px) {
  const half = Math.min(150 * px, w * 0.3),
    x = -half + s * (w + half * 2);
  c.drawImage(before, 0, 0);
  c.globalCompositeOperation = 'destination-out';
  const gone = c.createLinearGradient(x - half, 0, x + half * 0.4, 0);
  gone.addColorStop(0, '#000');
  gone.addColorStop(1, 'rgb(0 0 0 / 0)');
  c.fillStyle = gone;
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'source-over';
  const light = c.createLinearGradient(x - half, 0, x + half, 0);
  light.addColorStop(0, 'rgb(255 196 112 / 0)');
  light.addColorStop(0.5, 'rgb(255 205 130 / 0.42)');
  light.addColorStop(1, 'rgb(255 196 112 / 0)');
  c.fillStyle = light;
  c.fillRect(0, 0, w, h);
}
