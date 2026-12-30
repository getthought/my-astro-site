/**
 * Keep Safari on an iPad or iPhone from treating strokes as text selection, or as handwriting with a pencil.
 * Its gestures start from touch events, which touch-action and pointer events don't stop.
 */
export function paintSurface(canvas) {
  for (const type of ['touchstart', 'touchmove']) canvas.addEventListener(type, (e) => e.cancelable && e.preventDefault(), { passive: false });
  // Whatever was selected before would lie over the painting.
  canvas.addEventListener('pointerdown', () => getSelection()?.removeAllRanges());
}
