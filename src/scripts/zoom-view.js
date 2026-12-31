// Looking closer at the painting: how far in, which part, and the ways to move around.
// Two fingers pinch and drag. A trackpad pinches and scrolls. With a mouse, hold the space bar and drag.
// The buttons and the little map work with anything. The markup is ZoomControls.astro.

const MOST = 4; // past this the paint itself has no more detail to show
const LEVELS = [1, 1.5, 2, 3, MOST];
const GLIDE = 240; // ms
const SETTLE = 140; // ms of holding still before the outline is drawn sharp again
const MAP_EVERY = 500; // ms between looks at the painting for the map

/**
 * room() gives how much of the sheet is covered at the top and bottom, in CSS px.
 * busy() says whether a stroke is under way, which holds the view still.
 * spot() gives where the brush last painted, so the buttons can zoom in on it.
 * changed() is called when the view moves, once a frame. settled() when it comes to rest.
 * drawMap(canvas) paints the whole painting onto the map.
 */
export function zoomView({ root, canvas, room, busy, spot, changed, settled, drawMap, say }) {
  const box = root.querySelector('[data-zoom]'),
    [zoomIn, zoomOut, whole] = ['in', 'out', 'whole'].map((name) => box.querySelector(`[data-zoom-${name}]`)),
    map = box.querySelector('[data-zoom-map]'),
    sheet = map.querySelector('canvas'),
    calm = matchMedia('(prefers-reduced-motion: reduce)');
  // x and y are the point of the painting at the top left of the sheet.
  const view = { zoom: 1, x: 0, y: 0 };
  const size = () => [canvas.clientWidth, canvas.clientHeight];
  const limit = (zoom) => (zoom < 1.03 ? 1 : Math.min(MOST, zoom));

  /** Keep to the painting. Its top and bottom can be pulled clear of what covers them. */
  function within({ zoom, x, y }) {
    const [w, h] = size(),
      { top, bottom } = room(),
      slack = Math.min(1, (zoom - 1) * 2) / zoom;
    return {
      zoom,
      x: Math.max(0, Math.min(w - w / zoom, x)),
      y: Math.max(-top * slack, Math.min(h - h / zoom + bottom * slack, y)),
    };
  }

  let frameAsked = 0,
    rest = 0;
  function put(next) {
    Object.assign(view, within(next));
    showControls();
    clearTimeout(rest);
    rest = setTimeout(settled, SETTLE);
    frameAsked ||= requestAnimationFrame(() => {
      frameAsked = 0;
      changed();
    });
  }
  function showControls() {
    const { zoom } = view,
      [w, h] = size(),
      close = zoom > 1;
    if (!close && box.contains(document.activeElement) && document.activeElement !== zoomIn) zoomIn.focus({ preventScroll: true }); // the rest are about to go
    map.hidden = zoomOut.hidden = whole.hidden = !close;
    box.classList.toggle('close', close);
    zoomIn.disabled = zoom >= MOST;
    whole.textContent = `${Math.round(zoom * 100)}%`;
    // The frame's edges on the map.
    const [left, top] = [(view.x / w) * 100, (view.y / h) * 100];
    for (const [edge, at] of Object.entries({ l: left, t: top, r: left + 100 / zoom, b: top + 100 / zoom })) map.style.setProperty(`--${edge}`, `${at}%`);
    if (!close) letGo();
  }

  /** Zoom with one point of the sheet staying put. */
  function zoomAt(px, py, zoom, from = view) {
    zoom = limit(zoom);
    put({ zoom, x: from.x + px / from.zoom - px / zoom, y: from.y + py / from.zoom - py / zoom });
  }

  let gliding = 0;
  const stopGliding = () => {
    cancelAnimationFrame(gliding);
    gliding = 0;
  };
  function glideTo(next) {
    stopGliding();
    const from = { ...view },
      to = within(next);
    if (calm.matches) return put(to);
    const began = performance.now();
    const move = (now) => {
      const t = Math.min(1, Math.max(0, (now - began) / GLIDE)),
        s = 1 - (1 - t) ** 3;
      const zoom = from.zoom * (to.zoom / from.zoom) ** s,
        k = to.zoom === from.zoom ? s : (1 / zoom - 1 / from.zoom) / (1 / to.zoom - 1 / from.zoom); // so it heads straight in
      gliding = t < 1 ? requestAnimationFrame(move) : 0;
      put(t < 1 ? { zoom, x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k } : to);
    };
    gliding = requestAnimationFrame(move);
  }
  /** The middle of the part of the sheet that nothing covers. */
  function middle() {
    const [w, h] = size(),
      { top, bottom } = room();
    return [w / 2, (top + Math.max(top, h - bottom)) / 2];
  }
  function step(by) {
    if (busy()) return;
    const zoom = by > 0 ? (LEVELS.find((z) => z > view.zoom * 1.05) ?? MOST) : (LEVELS.findLast((z) => z < view.zoom / 1.05) ?? 1);
    const [w, h] = size(),
      [mx, my] = middle(),
      last = by > 0 && spot();
    const seen = last && (last.x - view.x) * view.zoom < w && last.x > view.x && (last.y - view.y) * view.zoom < h && last.y > view.y;
    const at = seen ? last : { x: view.x + mx / view.zoom, y: view.y + my / view.zoom };
    glideTo({ zoom, x: at.x - mx / zoom, y: at.y - my / zoom });
  }

  let told = false;
  zoomIn.addEventListener('click', () => {
    step(1);
    if (told || busy()) return;
    told = true;
    say(matchMedia('(pointer: coarse)').matches ? 'Drag with two fingers to move around.' : 'Scroll, or hold the space bar and drag, to move around.');
  });
  zoomOut.addEventListener('click', () => step(-1));
  whole.addEventListener('click', () => busy() || glideTo({ zoom: 1, x: 0, y: 0 }));

  // ---- The map: the whole painting, with a frame around the part on show ----
  let grabbed = null;
  const onMap = (e) => {
    const at = map.getBoundingClientRect(),
      [w, h] = size();
    return { x: ((e.clientX - at.left) / at.width) * w, y: ((e.clientY - at.top) / at.height) * h };
  };
  map.addEventListener('pointerdown', (e) => {
    if (e.button || busy()) return;
    map.setPointerCapture(e.pointerId);
    stopGliding();
    const p = onMap(e),
      [w, h] = size().map((v) => v / view.zoom);
    // Take the frame where it is held. Pressing outside it brings it there first.
    const inside = p.x > view.x && p.x < view.x + w && p.y > view.y && p.y < view.y + h;
    grabbed = inside ? { x: p.x - view.x, y: p.y - view.y } : { x: w / 2, y: h / 2 };
    if (!inside) put({ ...view, x: p.x - grabbed.x, y: p.y - grabbed.y });
  });
  map.addEventListener('pointermove', (e) => {
    if (!grabbed || busy()) return;
    const p = onMap(e);
    put({ ...view, x: p.x - grabbed.x, y: p.y - grabbed.y });
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) map.addEventListener(type, () => (grabbed = null));
  map.addEventListener('keydown', (e) => {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!way || busy()) return;
    e.preventDefault();
    const [w, h] = size();
    stopGliding();
    put({ ...view, x: view.x + (way[0] * w * 0.15) / view.zoom, y: view.y + (way[1] * h * 0.15) / view.zoom });
  });
  let mapSoon = 0;
  function refreshMap() {
    mapSoon = 0;
    if (view.zoom === 1) return;
    if (busy()) return stale(); // never in the middle of a stroke
    drawMap(sheet);
  }
  /** The painting changed, so the map is out of date. */
  function stale() {
    if (view.zoom > 1) mapSoon ||= setTimeout(refreshMap, MAP_EVERY);
  }

  // ---- Trackpad and mouse ----
  function wheel(e) {
    const unit = e.deltaMode ? 16 : 1;
    if (e.ctrlKey || e.metaKey) {
      // Browsers report a pinch on a trackpad as scrolling with Ctrl held.
      e.preventDefault();
      if (busy()) return;
      stopGliding();
      const at = canvas.getBoundingClientRect();
      zoomAt(e.clientX - at.left, e.clientY - at.top, view.zoom * Math.exp(-Math.max(-25, Math.min(25, e.deltaY * unit)) * 0.01));
    } else if (view.zoom > 1) {
      if (busy()) return e.preventDefault();
      const to = within({ ...view, x: view.x + (e.deltaX * unit) / view.zoom, y: view.y + (e.deltaY * unit) / view.zoom });
      // At the painting's top or bottom edge, scrolling on goes to the page.
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && Math.abs(to.y - view.y) < 0.5) return;
      e.preventDefault();
      stopGliding();
      put(to);
    }
  }
  // Safari on a Mac has its own events for it. On an iPad they come along with touches, which are handled as pointers.
  let pinched = null;
  canvas.addEventListener('gesturestart', (e) => {
    e.preventDefault();
    stopGliding();
    pinched = hand || busy() || navigator.maxTouchPoints > 1 ? null : view.zoom;
  });
  canvas.addEventListener('gesturechange', (e) => {
    e.preventDefault();
    if (pinched === null || busy()) return;
    const at = canvas.getBoundingClientRect();
    zoomAt(e.clientX - at.left, e.clientY - at.top, pinched * e.scale);
  });
  canvas.addEventListener('gestureend', (e) => e.preventDefault());

  // ---- Taking hold of the painting: the space bar or middle button with a mouse, or two fingers ----
  let hand = null, // what is holding it, and the view when it took hold
    over = false,
    space = false;
  canvas.addEventListener('pointerenter', (e) => (over = e.pointerType === 'mouse'));
  canvas.addEventListener('pointerleave', () => (over = false));
  const showHand = () => (canvas.style.cursor = hand?.mouse ? 'grabbing' : space ? 'grab' : '');
  addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || !(space || (over && view.zoom > 1 && !busy()))) return;
    e.preventDefault(); // or it scrolls the page, or presses the button used last
    space = true;
    root.querySelector('[data-tool]').classList.remove('held');
    showHand();
  });
  addEventListener('keyup', (e) => {
    if (e.code !== 'Space' || !space) return;
    e.preventDefault();
    space = false;
    showHand();
  });
  addEventListener('blur', () => {
    space = false;
    showHand();
  });
  canvas.addEventListener('mousedown', (e) => e.button === 1 && view.zoom > 1 && e.preventDefault()); // Windows would start its own scrolling

  const spread = (points) => {
    const [a, b = a] = points;
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, apart: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  /** Take hold with one point or two, in CSS px on the page. slop: how far they have to move before it counts. */
  function take(points, { mouse = false, slop = 0 } = {}) {
    stopGliding();
    hand = { ...spread(points), mouse, slop, from: { ...view } };
    showHand();
  }
  function drag(points) {
    if (!hand) return;
    const now = spread(points);
    if (hand.slop) {
      if (Math.max(Math.hypot(now.x - hand.x, now.y - hand.y), Math.abs(now.apart - hand.apart)) < hand.slop) return;
      return take(points, { mouse: hand.mouse });
    }
    const { from } = hand,
      at = canvas.getBoundingClientRect(),
      zoom = limit(from.zoom * (hand.apart ? now.apart / hand.apart : 1));
    put({
      zoom,
      x: from.x + (hand.x - at.left) / from.zoom - (now.x - at.left) / zoom,
      y: from.y + (hand.y - at.top) / from.zoom - (now.y - at.top) / zoom,
    });
  }
  function letGo() {
    if (hand?.mouse) hand = null;
    showHand();
  }

  return {
    view,
    wheel,
    stale,
    take,
    drag,
    drop() {
      hand = null;
      showHand();
    },
    /** Whether a mouse press here moves the painting instead of painting on it. */
    grabs: (e) => e.pointerType === 'mouse' && view.zoom > 1 && (e.button === 1 || (space && !e.button)),
    get moving() {
      return !!hand || space;
    },
    /** From a pointer's place on the sheet to its place in the painting. */
    toPaper: ({ x, y }) => ({ x: view.x + x / view.zoom, y: view.y + y / view.zoom }),
    set(next) {
      stopGliding();
      put(next);
    },
    /** The sheet changed shape. */
    refit() {
      const [w, h] = size(),
        k = Math.min(1, 128 / w, 112 / h);
      map.style.width = `${Math.round(w * k)}px`;
      map.style.height = `${Math.round(h * k)}px`;
      sheet.width = Math.round(w * k * 2);
      sheet.height = Math.round(h * k * 2);
      if (view.zoom > 1) put(view);
      stale();
    },
  };
}
