// Wakes a home page folder: its picture does one small thing, once. Every piece is a copy of the picture
// itself, so nothing extra is downloaded, and nothing leaves the picture's own edges.
const DURATION = 900;
const still = matchMedia('(prefers-reduced-motion: reduce)');

const share = (img) => {
  // where a point of the whole picture lands, given that its sides are trimmed to fit
  const w = img.clientWidth,
    h = img.clientHeight,
    whole = (h * img.naturalWidth) / img.naturalHeight;
  return { w, h, at: (x, y) => [x * whole - (whole - w) / 2, y * h] };
};
const copy = (img) => Object.assign(img.cloneNode(), { alt: '', className: 'piece' });
const block = (color, style) => {
  const el = document.createElement('div');
  el.className = 'piece';
  el.style.cssText = `background:${color};${style}`;
  return el;
};

const WAYS = {
  // Each brush paints its stroke again, one after another.
  'brush-explorer'(img, add) {
    const { w, h } = share(img);
    [[0.03, 0.14, 0.5], [0.155, 0.29, 0.53], [0.3, 0.42, 0.47], [0.435, 0.59, 0.53], [0.6, 0.725, 0.5], [0.74, 0.83, 0.53], [0.845, 0.98, 0.48]].forEach(([from, to, bottom], i) =>
      add(block('#2b2c31', `left:${from * w}px;width:${(to - from) * w}px;top:${0.03 * h}px;height:${(bottom - 0.03) * h}px`), [{ clipPath: 'inset(0)' }, { clipPath: 'inset(0 0 100%)' }], {
        delay: i * 60,
        duration: DURATION - 360,
        easing: 'cubic-bezier(.4,0,.3,1)',
      }),
    );
  },
  // Every blob gets a turn of the knife.
  'paint-mixer'(img, add) {
    const { w, at } = share(img);
    [[0.208, 0.274], [0.523, 0.268], [0.817, 0.274], [0.235, 0.715], [0.532, 0.729], [0.795, 0.725]].forEach(([x, y], i) => {
      const [cx, cy] = at(x, y),
        el = copy(img);
      el.style.clipPath = `circle(${0.145 * w}px at ${cx}px ${cy}px)`;
      el.style.transformOrigin = `${cx}px ${cy}px`;
      add(el, [{ rotate: '0deg' }, { rotate: `${i % 2 ? -360 : 360}deg` }], { delay: i * 45, duration: DURATION - 225, easing: 'cubic-bezier(.5,0,.2,1)' });
    });
  },
  // The strokes go down again, from left to right.
  'wet-paint'(img, add) {
    add(block('#f7f7f5', 'inset:0'), [{ opacity: 1 }, { opacity: 1 }], { duration: DURATION });
    add(copy(img), [{ clipPath: 'polygon(0 0, 0 0, -30% 100%, -30% 100%)' }, { clipPath: 'polygon(0 0, 135% 0, 105% 100%, -30% 100%)' }], { duration: DURATION, easing: 'cubic-bezier(.45,.05,.3,1)' });
  },
  // The lights go out, and a flashlight finds the elephant.
  'pink-elephant'(img, add) {
    const { w } = share(img);
    const el = block(`radial-gradient(circle at center, transparent ${0.12 * w}px, rgb(3 7 9 / 0.88) ${0.25 * w}px)`, 'inset:-150%');
    add(
      el,
      [
        { translate: '-15% 8%', scale: 1, opacity: 0 },
        { translate: '-13% 7%', scale: 1, opacity: 1, offset: 0.18 },
        { translate: '0% -3%', scale: 1, opacity: 1, offset: 0.68, easing: 'ease-in' },
        { translate: '0% -3%', scale: 3.2, opacity: 0.6 },
      ],
      { duration: DURATION + 250, easing: 'cubic-bezier(.4,0,.3,1)' },
    );
  },
  // The last figure waves from the elbow.
  'human-modeler'(img, add) {
    const el = copy(img);
    el.style.clipPath = 'polygon(74.7% 2%, 91% 2%, 91% 23.9%, 74.7% 23.9%)';
    el.style.transformOrigin = '80% 23.9%';
    add(el, [0, 9, -8, 9, -5, 0].map((deg) => ({ rotate: `${deg}deg` })), { duration: DURATION, easing: 'ease-in-out' });
  },
};

export function wakeFolders(root) {
  function wake(folder) {
    const img = folder.querySelector('.view img'),
      way = WAYS[folder.dataset.wake];
    if (still.matches || !way || !img?.complete || !img.naturalWidth || folder.dataset.awake) return;
    folder.dataset.awake = 'yes';
    const pieces = [];
    way(img, (el, frames, timing) => {
      img.parentElement.append(el);
      pieces.push([el, el.animate(frames, { fill: 'both', ...timing })]);
    });
    Promise.allSettled(pieces.map(([, moving]) => moving.finished)).then(() => {
      for (const [el] of pieces) el.remove();
      delete folder.dataset.awake;
    });
  }
  const folders = [...root.querySelectorAll('[data-wake]')];
  for (const folder of folders) {
    folder.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && wake(folder));
    folder.addEventListener('focus', () => folder.matches(':focus-visible') && wake(folder));
  }
  // Without a mouse, a folder wakes once, when most of its picture has come into view.
  if (matchMedia('(hover: hover)').matches || still.matches) return;
  const seen = new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        seen.unobserve(target);
        const folder = target.closest('[data-wake]');
        folder.classList.add('up');
        setTimeout(() => folder.classList.remove('up'), DURATION);
        wake(folder);
      }
    },
    { threshold: 0.6 },
  );
  for (const folder of folders) seen.observe(folder.querySelector('.view'));
}
