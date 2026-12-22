/** Where the focus goes when a menu is moved through with a d-pad, a stick or the arrow keys. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * The nearest box in a direction (`dx`, `dy`: one of them -1 or 1), or -1 when there is none. What is
 * straight ahead wins over what is as near but off to one side; going down a page of settings goes from
 * row to row, and not through every button of a row.
 */
export function nextIn(from: Box, boxes: readonly Box[], dx: number, dy: number): number {
  let best = -1;
  let least = Infinity;
  boxes.forEach((b, i) => {
    // How far ahead its near edge is, how far it lies to the side, and how far apart the middles are.
    const ahead = dy ? (dy > 0 ? b.top - from.bottom : from.top - b.bottom) : dx > 0 ? b.left - from.right : from.left - b.right;
    // (Boxes may touch, or overlap by a border.)
    if (ahead < -4) return;
    const [lo, hi, a, z] = dy ? [from.left, from.right, b.left, b.right] : [from.top, from.bottom, b.top, b.bottom];
    const aside = Math.max(0, a - hi, lo - z);
    // Left and right stay in the row they are in.
    if (dx && aside > 0) return;
    const off = Math.abs((a + z) / 2 - (lo + hi) / 2);
    const cost = Math.max(0, ahead) + aside * 0.4 + off * 0.04;
    if (cost < least - 0.01) {
      least = cost;
      best = i;
    }
  });
  return best;
}

/** Past the last one: the box at the other end (the top one going down, the bottom one going up), nearest to straight across. */
export function wrapIn(from: Box, boxes: readonly Box[], dy: number): number {
  let best = -1;
  let least = Infinity;
  boxes.forEach((b, i) => {
    const cost = (dy > 0 ? b.top : -b.bottom) * 4 + Math.abs((b.left + b.right) / 2 - (from.left + from.right) / 2) * 0.05;
    if (cost < least) {
      least = cost;
      best = i;
    }
  });
  return best;
}
