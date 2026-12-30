// The brush or palette knife in the visitor's hand. It is drawn as if held over the page:
// the working edge sits exactly where the paint lands, and the handle leans away from it.

const LEAN = 52; // degrees below the horizontal, toward a right hand
const LEAN_TOUCH = -128; // up and away, so a finger doesn't cover it

// How far the head and the ferrule run back from the tip. long: extra hair, for brushes with more or less of it.
const headLength = (tip, r) => Math.max(14, 8 + r * (tip.knife ? 2.7 : 1.7) + (tip.long ?? 0));
/** Where the handle starts, in CSS pixels from the tip. */
export const cuffEnd = (tip, r) => headLength(tip, r) + 12 + r * 0.7;
/** A knife's handle is short, unless it has to leave room for a hand. */
export const handleLength = (tip, r, byHandle) => (tip.knife ? (byHandle ? 120 : 85) + r * 0.8 : 120 + r * 1.2);

const points = (list) => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

/** The outline a rubber band would make around some points. */
function around(list) {
  const sorted = [...list].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (from) => {
    const out = [];
    for (const p of from) {
      while (out.length > 1) {
        const [a, b] = out.slice(-2);
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

/**
 * Bind the drawing in WetPaint.astro. Coordinates are CSS pixels from the top left of the page.
 * The box around the drawing is what moves. Moving the svg itself seems to go unnoticed by Safari on an iPhone.
 */
export function heldTool(box) {
  const svg = box.querySelector('svg');
  const $ = (name) => svg.querySelector(`[data-${name}]`);
  const leans = svg.querySelectorAll('[data-lean]'),
    handles = svg.querySelectorAll('[data-handle]'),
    shadow = $('body-shadow'),
    head = $('head'),
    loaded = $('loaded-paint'),
    hairs = $('hairs'),
    ferrule = $('ferrule'),
    neck = $('neck'),
    band = $('band'),
    print = $('print');

  return {
    /**
     * axis: the direction of the tip's wide edge on screen.
     * lean and reach: set when the brush is held by its handle, for the handle's angle and how far up the hand goes.
     */
    show({ x, y, tip, radius: r, color, axis, touch, lean, reach: hand }) {
      const degrees = lean ?? (touch ? LEAN_TOUCH : LEAN),
        a = (degrees * Math.PI) / 180;
      box.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      for (const part of leans) part.setAttribute('transform', `rotate(${degrees})`);
      // From here on, x runs up the handle and y across it.
      const along = axis[0] * Math.cos(a) + axis[1] * Math.sin(a),
        across = axis[1] * Math.cos(a) - axis[0] * Math.sin(a);
      const wide = r * tip.wide,
        deep = r * tip.deep;
      const edge = [];
      for (let i = 0; i < 24; i++) {
        const t = (i / 24) * Math.PI * 2,
          bend = (v) => Math.sign(v) * Math.abs(v) ** (2 / tip.power);
        const w = bend(Math.cos(t)) * wide,
          d = bend(Math.sin(t)) * deep;
        edge.push([w * along - d * across, w * across + d * along]);
      }

      // A flat brush looks narrow when it is turned side on.
      const reach = headLength(tip, r);
      const grip = 2.6 + r * 0.13;
      const cuff = tip.knife ? 1.2 + r * 0.05 : Math.max(grip, Math.hypot(wide * across, deep * along) * (tip.cuff ?? 0.72));
      const back = [
        [reach, -cuff],
        [reach, cuff],
      ];
      head.setAttribute('points', points(around([...edge, ...back])));
      head.setAttribute('fill', tip.knife ? 'url(#held-steel)' : '#b98d5a');
      // The paint covers the working end and stops partway up.
      // Held by the handle, a flat edge wears less of it, so its shape stands out against the bristles.
      const byHandle = hand !== undefined,
        shaped = byHandle && tip.power > 2;
      const part = tip.knife ? 0.3 : shaped ? 0.34 : 0.62;
      const half = Math.max(...edge.map(([, v]) => Math.abs(v)));
      const upTo = half + (cuff - half) * part;
      loaded.setAttribute(
        'points',
        points(
          around([
            ...edge,
            [reach * part, -upTo * 0.9],
            [reach * (part + 0.08), 0],
            [reach * part, upTo * 0.9],
          ]),
        ),
      );
      loaded.setAttribute('fill', color);
      hairs.setAttribute(
        'd',
        tip.knife
          ? ''
          : [-0.6, -0.2, 0.2, 0.6].map((k) => `M${(reach * 0.12).toFixed(1)} ${(k * half).toFixed(1)}L${reach.toFixed(1)} ${(k * cuff).toFixed(1)}`).join(''),
      );

      const start = cuffEnd(tip, r);
      ferrule.setAttribute(
        'points',
        points([
          [reach - 1, -cuff],
          [start, -grip],
          [start, grip],
          [reach - 1, cuff],
        ]),
      );
      ferrule.style.display = tip.knife ? 'none' : '';
      neck.style.display = tip.knife ? '' : 'none';
      neck.setAttribute('d', `M${reach - 2} 0H${start + 2}`);
      neck.setAttribute('stroke-width', 2.4 + r * 0.1);
      // The handle is 100 long and 2 wide before scaling.
      const long = handleLength(tip, r, byHandle) / 100,
        thick = tip.knife ? grip * 1.5 : grip;
      for (const part of handles) part.setAttribute('transform', `translate(${start} 0) scale(${long} ${thick})`);
      // The band shows where to hold. An outline marks the edge that touches the paper, at its true size and angle.
      // A round brush needs none: its end is already the shape it paints.
      band.style.display = byHandle ? '' : 'none';
      print.style.display = shaped ? '' : 'none';
      if (shaped) for (const line of print.children) line.setAttribute('points', points(edge));
      if (byHandle) {
        const half = thick * 1.6 + 2;
        band.setAttribute('x', hand - 17);
        band.setAttribute('y', -half);
        band.setAttribute('height', half * 2);
      }
      const end = tip.knife ? 1.2 + r * 0.05 : grip;
      shadow.setAttribute('points', points(around([...edge, ...back, [start, -end], [start, end]])));
      box.classList.add('held');
    },
    hide() {
      box.classList.remove('held');
    },
  };
}
