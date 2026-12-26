import { boxOf } from './where';

/** Milliseconds; a little under what Android's web view calls a long press. */
const LONG = 300;

/**
 * A browser sends no `click` for a second finger: with a thumb on Boost or on the stick, Pause, the camera
 * and "Got it" would be dead. So while more than one finger is on the screen the click is made here, when a
 * finger leaves the button it came down on.
 *
 * Nor does it send one for a finger that rests on a button for half a second, which it takes for a long
 * press. A game has none, and on a slow tablet a plain tap can last as long: the click is made here too.
 */
export function clickWithEveryFinger(root: Document = document): void {
  const down = new Map<number, { b: HTMLElement; at: number }>();
  let several = false;
  const pressable = (t: EventTarget | null): HTMLElement | null => (t instanceof Element ? t.closest<HTMLElement>('button, a[href]') : null);

  root.addEventListener('touchstart', (e) => {
    // (A finger whose end was never told would otherwise count for ever.)
    if (e.touches.length === e.changedTouches.length) {
      down.clear();
      several = false;
    }
    if (e.touches.length > 1) several = true;
    for (const t of Array.from(e.changedTouches)) {
      const b = pressable(t.target);
      if (b) down.set(t.identifier, { b, at: e.timeStamp });
    }
  }, { capture: true, passive: true });

  root.addEventListener('touchend', (e) => {
    for (const t of Array.from(e.changedTouches)) {
      const press = down.get(t.identifier);
      down.delete(t.identifier);
      if (!press?.b.isConnected || (!several && e.timeStamp - press.at < LONG)) continue;
      const { b } = press;
      const r = boxOf(b);
      if (t.clientX < r.left || t.clientX > r.right || t.clientY < r.top || t.clientY > r.bottom) continue;
      // Not a second time, should the browser want to click after all.
      if (e.cancelable) e.preventDefault();
      if (!b.hasAttribute('disabled')) b.click();
    }
    if (e.touches.length === 0) several = false;
  }, { capture: true, passive: false });

  root.addEventListener('touchcancel', (e) => {
    for (const t of Array.from(e.changedTouches)) down.delete(t.identifier);
    if (e.touches.length === 0) several = false;
  }, { capture: true, passive: true });
}
