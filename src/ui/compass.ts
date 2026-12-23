import type { FootWorld } from '../systems/foot';

/** How much of the horizon the bar shows, in degrees. */
export const SPAN = 130;

/** Degrees clockwise from north (level up is north): 0 to 360. */
export function bearing(dx: number, dy: number): number {
  return ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
}

/** The shorter way round from one heading to another, -180 to 180: to the right is positive. */
export function turnTo(from: number, to: number): number {
  return ((((to - from) % 360) + 540) % 360) - 180;
}

/** Where on the bar something in that direction shows: -0.5 to 0.5 of its width, and the end it waits at when it is off to one side. */
export function onBar(turn: number): { at: number; side: -1 | 0 | 1 } {
  const edge = SPAN / 2 - 4;
  return turn > edge ? { at: edge / SPAN, side: 1 } : turn < -edge ? { at: -edge / SPAN, side: -1 } : { at: turn / SPAN, side: 0 };
}

export type MarkKind = 'goal' | 'exit' | 'thing' | 'dead';
export interface Mark {
  kind: MarkKind;
  dx: number;
  dy: number;
}

/** What the compass shows on foot: where to go, the other things still to find, and the dead who are after him. */
export function footMarks(foot: FootWorld, out: Mark[]): Mark[] {
  out.length = 0;
  const to = foot.target();
  if (to) out.push({ kind: foot.exitOpen ? 'exit' : 'goal', dx: to.x - foot.x, dy: to.y - foot.y });
  if (!foot.exitOpen) {
    let n = 0;
    for (const c of foot.crates) {
      if (n === 3) break;
      if (!c.active || !foot.level.supplies.includes(c.kind) || (to && Math.hypot(c.x - to.x, c.y - to.y) < 0.5)) continue;
      out.push({ kind: 'thing', dx: c.x - foot.x, dy: c.y - foot.y });
      n++;
    }
  }
  let n = 0;
  for (const z of foot.zombies) {
    if (n === 4) break;
    if (!z.active || z.down > 0 || z.hp <= 0 || z.asleep || z.hunt <= 0) continue;
    const [dx, dy] = [z.x - foot.x, z.y - foot.y];
    if (dx * dx + dy * dy > 16 * 16) continue;
    out.push({ kind: 'dead', dx, dy });
    n++;
  }
  return out;
}

const NAMES: Record<number, string> = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };

/**
 * The bar along the top of the screen on foot: a strip of the horizon with its degrees, sliding as
 * he turns, and on it a diamond for where to go with the metres left. Only transforms change from
 * one frame to the next, so a phone moves it without drawing anything again.
 */
export class CompassBar {
  private readonly strip = document.createElement('div');
  private readonly now = document.createElement('b');
  private readonly marks: Array<{ root: HTMLElement; far: HTMLElement; shown: string; kind: string; side: number }> = [];
  private shownDeg = -1;
  private shownAt = NaN;

  constructor(private readonly root: HTMLElement) {
    const bar = document.createElement('div');
    bar.className = 'cp-bar';
    this.strip.className = 'cp-strip';
    // Two turns of it, so there is always more to either side.
    for (let d = -180; d < 540; d += 15) {
      const s = document.createElement('span');
      const deg = (d + 360) % 360;
      s.textContent = NAMES[deg] ?? String(deg);
      if (deg % 90 === 0) s.className = deg === 0 ? 'is-main is-north' : 'is-main';
      else if (NAMES[deg]) s.className = 'is-half';
      s.style.left = `${((d + 180) / 720) * 100}%`;
      this.strip.append(s);
    }
    this.strip.style.width = `${(720 / SPAN) * 100}%`;
    bar.append(this.strip);
    this.now.className = 'cp-now';
    root.append(bar, this.now);
  }

  hide(): void {
    if (!this.root.hidden) this.root.hidden = true;
  }

  /** `heading`: the way he looks, degrees from north. */
  draw(heading: number, marks: readonly Mark[]): void {
    if (this.root.hidden) this.root.hidden = false;
    const h = ((heading % 360) + 360) % 360;
    if (Math.abs(h - this.shownAt) > 0.05 || Number.isNaN(this.shownAt)) {
      this.shownAt = h;
      this.strip.style.transform = `translate3d(${(-((h + 180) / 720) * 100).toFixed(3)}%, 0, 0)`;
      const deg = Math.round(h) % 360;
      if (deg !== this.shownDeg) {
        this.shownDeg = deg;
        this.now.textContent = `${deg}°`;
      }
    }
    for (let i = 0; i < Math.max(marks.length, this.marks.length); i++) {
      const m = marks[i];
      const slot = (this.marks[i] ??= this.slot());
      if (!m) {
        if (slot.kind) {
          slot.kind = '';
          slot.root.hidden = true;
        }
        continue;
      }
      const { at, side } = onBar(turnTo(h, bearing(m.dx, m.dy)));
      // The dead and the lesser finds only show when they are ahead.
      const lesser = m.kind === 'thing' || m.kind === 'dead';
      const kind = lesser && side ? '' : m.kind;
      if (kind !== slot.kind || side !== slot.side) {
        slot.kind = kind;
        slot.side = side;
        slot.root.hidden = !kind;
        slot.root.className = `cp-mark is-${m.kind}${side < 0 ? ' is-left' : side > 0 ? ' is-right' : ''}`;
      }
      if (!kind) continue;
      slot.root.style.transform = `translate3d(${(at * 100).toFixed(2)}%, 0, 0)`;
      const far = lesser ? '' : `${Math.max(0, Math.round(Math.hypot(m.dx, m.dy)))} m`;
      if (far !== slot.shown) {
        slot.shown = far;
        slot.far.textContent = far;
      }
    }
  }

  private slot(): { root: HTMLElement; far: HTMLElement; shown: string; kind: string; side: number } {
    const root = document.createElement('div');
    root.className = 'cp-mark';
    root.hidden = true;
    const far = document.createElement('span');
    root.append(document.createElement('i'), far);
    this.root.append(root);
    return { root, far, shown: '', kind: '', side: 0 };
  }
}
