/**
 * Where an element is on the screen, also where it or something round it is drawn larger with CSS `zoom`
 * (every panel is, on tablets). Web views before Chromium 128 give such a box in the element's own,
 * unzoomed measure: buttons then seem to be up and left of where the finger finds them.
 */
export interface ScreenBox { left: number; right: number; top: number; bottom: number; width: number; height: number }

let honest: boolean | undefined;
/** Whether this browser gives boxes in the screen's measure. Tried out once, on a box of our own. */
function tellsTheScreen(doc: Document): boolean {
  if (honest === undefined) {
    const probe = doc.createElement('div');
    probe.style.cssText = 'position:fixed;left:0;top:0;width:10px;height:10px;zoom:2;visibility:hidden';
    doc.body.append(probe);
    honest = probe.getBoundingClientRect().width > 15;
    probe.remove();
  }
  return honest;
}

/** `r` as the screen has it, for an element drawn `by` times its own size. */
export const scaled = (r: ScreenBox, by: number): ScreenBox => ({ left: r.left * by, right: r.right * by, top: r.top * by, bottom: r.bottom * by, width: r.width * by, height: r.height * by });

export function boxOf(e: Element): ScreenBox {
  const r = e.getBoundingClientRect();
  if (tellsTheScreen(e.ownerDocument)) return r;
  let by = 1;
  for (let p: Element | null = e; p; p = p.parentElement) by *= Number.parseFloat(getComputedStyle(p).zoom) || 1;
  return by === 1 ? r : scaled(r, by);
}
