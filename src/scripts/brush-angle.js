// The angle a flat brush is held at, and the ways to change it: a dial, the scroll wheel, two keys,
// a second finger, or the lean of a pen. The brush explorer and Wet paint share it. The dial is AngleDial.astro.

/** What to do, for each way of turning the brush. */
export const wayHint = (way) =>
  ({
    hold: 'Set the dial, then paint. The brush keeps that angle.',
    turn: matchMedia('(pointer: coarse)').matches ? 'While you paint, slide a second finger around the first to turn the brush.' : 'While you paint, scroll or hold Q or E to turn the brush.',
    pen: 'Lean your pen to turn the brush.',
    follow: 'The brush swings round to follow your stroke, so it always paints broad.',
  })[way];

/**
 * changed: called whenever the brush turns. grabbed: called when someone takes hold of the dial.
 * keys: whether Q and E should turn the brush right now.
 */
export function brushAngle(dial, { changed, grabbed = () => {}, keys }) {
  const input = dial.querySelector('[data-angle]'),
    words = dial.querySelector('[data-degrees]');
  let degrees = 45; // of the brush's edge: 0 is level, 90 is upright

  function turnTo(d) {
    degrees = ((d % 180) + 180) % 180;
    const shown = Math.round(degrees) % 180;
    dial.style.setProperty('--turn', `${-degrees}deg`);
    input.value = shown;
    words.textContent = `${shown}°`;
    changed();
  }

  input.addEventListener('input', () => {
    grabbed();
    turnTo(+input.value);
  });
  let last = null; // where the dial is being dragged, in degrees
  const around = (e) => {
    const box = dial.getBoundingClientRect();
    return (-Math.atan2(e.clientY - box.top - box.height / 2, e.clientX - box.left - box.width / 2) * 180) / Math.PI;
  };
  dial.addEventListener('pointerdown', (e) => {
    dial.setPointerCapture(e.pointerId);
    grabbed();
    last = around(e);
  });
  dial.addEventListener('pointermove', (e) => {
    if (last === null) return;
    const now = around(e);
    turnTo(degrees + ((((now - last) % 360) + 540) % 360) - 180);
    last = now;
  });
  for (const type of ['pointerup', 'pointercancel']) dial.addEventListener(type, () => (last = null));

  // Q and E turn it for as long as they are held down.
  let turning = 0;
  const way = { KeyQ: 1, KeyE: -1 };
  addEventListener('keydown', (e) => {
    if (!way[e.code] || e.repeat || e.metaKey || e.ctrlKey || e.altKey || !keys()) return;
    const idle = !turning;
    turning = way[e.code];
    if (!idle) return;
    let before = performance.now();
    const step = (now) => {
      if (!turning) return;
      turnTo(degrees + turning * Math.max(0, now - before) * 0.13);
      before = now;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  addEventListener('keyup', (e) => {
    if (way[e.code] === turning) turning = 0;
  });
  addEventListener('blur', () => (turning = 0));

  return {
    turnTo,
    get degrees() {
      return degrees;
    },
    /** One turn of the scroll wheel. */
    wheel(e) {
      const by = e.deltaMode ? e.deltaY * 16 : e.deltaY;
      turnTo(degrees + Math.max(-15, Math.min(15, by * 0.2)));
    },
    /** A second finger moved, from one point to another, around the one that paints. Only its own movement counts. */
    twist(from, to, middle) {
      const a = Math.atan2(from.y - middle.y, from.x - middle.x),
        b = Math.atan2(to.y - middle.y, to.x - middle.x);
      turnTo(degrees - (Math.atan2(Math.sin(b - a), Math.cos(b - a)) * 180) / Math.PI);
    },
    /** The brush's edge sits square to the way the pen leans. Returns false if the pen is upright or doesn't say. */
    lean(e, ease = 0.35) {
      let high = e.altitudeAngle,
        about = e.azimuthAngle;
      if (high === undefined || (high === Math.PI / 2 && (e.tiltX || e.tiltY))) {
        const tx = Math.tan((e.tiltX * Math.PI) / 180),
          ty = Math.tan((e.tiltY * Math.PI) / 180);
        high = Math.atan2(1, Math.hypot(tx, ty));
        about = Math.atan2(ty, tx);
      }
      if (!(high < 1.4)) return false; // nearly upright, where the direction jumps about
      const want = 90 - (about * 180) / Math.PI,
        off = ((((want - degrees) % 180) + 270) % 180) - 90;
      turnTo(degrees + off * ease);
      return true;
    },
  };
}
