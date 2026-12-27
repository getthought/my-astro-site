// The brush or palette knife in the visitor's hand. It is drawn as if held over the page:
// the working edge sits exactly where the paint lands, and the handle leans away from it.

const LEAN = 52; // degrees below the horizontal, toward a right hand
const LEAN_TOUCH = -128; // up and away, so a finger doesn't cover it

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

/** Bind the drawing in WetPaint.astro. Coordinates are CSS pixels from the top left of the page. */
export function heldTool(svg) {
  const $ = (name) => svg.querySelector(`[data-${name}]`);
  const leans = svg.querySelectorAll('[data-lean]'),
    handles = svg.querySelectorAll('[data-handle]'),
    shadow = $('body-shadow'),
    head = $('head'),
    loaded = $('loaded-paint'),
    hairs = $('hairs'),
    ferrule = $('ferrule'),
    neck = $('neck');

  return {
    /** axis: the direction of the tip's wide edge on screen. */
    show({ x, y, tip, radius: r, color, axis, touch }) {
      const degrees = touch ? LEAN_TOUCH : LEAN,
        a = (degrees * Math.PI) / 180;
      svg.style.translate = `${x}px ${y}px`;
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
      const reach = 8 + r * (tip.knife ? 2.7 : 1.7);
      const grip = 2.6 + r * 0.13;
      const cuff = tip.knife ? 1.2 + r * 0.05 : Math.max(grip, Math.hypot(wide * across, deep * along) * 0.72);
      const back = [
        [reach, -cuff],
        [reach, cuff],
      ];
      head.setAttribute('points', points(around([...edge, ...back])));
      head.setAttribute('fill', tip.knife ? 'url(#held-steel)' : '#b98d5a');
      // The paint covers the working end and stops partway up.
      const part = tip.knife ? 0.3 : 0.62;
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

      const cuffEnd = reach + 12 + r * 0.7;
      ferrule.setAttribute(
        'points',
        points([
          [reach - 1, -cuff],
          [cuffEnd, -grip],
          [cuffEnd, grip],
          [reach - 1, cuff],
        ]),
      );
      ferrule.style.display = tip.knife ? 'none' : '';
      neck.style.display = tip.knife ? '' : 'none';
      neck.setAttribute('d', `M${reach - 2} 0H${cuffEnd + 2}`);
      neck.setAttribute('stroke-width', 2.4 + r * 0.1);
      // The handle is 100 long and 2 wide before scaling.
      const long = tip.knife ? 0.85 + r * 0.008 : 1.2 + r * 0.012,
        thick = tip.knife ? grip * 1.5 : grip;
      for (const part of handles) part.setAttribute('transform', `translate(${cuffEnd} 0) scale(${long} ${thick})`);
      const end = tip.knife ? 1.2 + r * 0.05 : grip;
      shadow.setAttribute('points', points(around([...edge, ...back, [cuffEnd, -end], [cuffEnd, end]])));
      svg.classList.add('held');
    },
    hide() {
      svg.classList.remove('held');
    },
  };
}
