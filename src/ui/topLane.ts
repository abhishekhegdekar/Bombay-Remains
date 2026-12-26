import { boxOf } from '../core/where';

/**
 * The top of the screen while playing. The numbers, the goal, the bars and the compass have their
 * places; whatever comes and goes (the one with a name, a tip, the yellow words, a card, a prize) takes
 * the first free place under them. So no two texts ever lie over each other, on any screen.
 */

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** The first height at or under `from` where something `w` wide and `h` high about `mid` touches none of `taken`. */
export function firstFree(taken: readonly Box[], mid: number, w: number, h: number, from: number, gap = 8): number {
  let y = from;
  // In order from the top, so that one pass down is enough.
  for (const b of [...taken].sort((a, z) => a.top - z.top)) {
    if (b.right <= mid - w / 2 - gap || b.left >= mid + w / 2 + gap) continue;
    if (y < b.bottom + gap && y + h + gap > b.top) y = b.bottom + gap;
  }
  return y;
}

/** What stands still, and what is fitted in after it, first things first. */
const FIXED = ['hudScoreBox', 'hudPowers', 'hudBeacon', 'btnBook', 'hudQuest', 'hudRight'];
const LOOSE = ['footCompass', 'bossBar', 'footEye', 'climbGauge', 'tip', 'banner', 'cityCard', 'achToast', 'comms'];
/** Narrower than this a compass says nothing: then it goes under the bars instead of between them. */
const COMPASS = { least: 164, most: 380 };

export class TopLane {
  private readonly fixed: HTMLElement[];
  private readonly loose: HTMLElement[];
  private readonly card: HTMLElement;
  private wait = 0;
  private was = '';

  constructor(el: (id: string) => HTMLElement, private readonly app: HTMLElement) {
    this.fixed = FIXED.map(el);
    this.loose = LOOSE.map(el);
    this.card = el('over');
  }

  /** A few times a second; `now()` at once when something new is put up. */
  update(dt: number): void {
    this.wait -= dt;
    if (this.wait <= 0) this.now();
  }

  now(): void {
    this.wait = 0.2;
    if (this.loose.every((e) => e.hidden)) {
      this.was = '';
      return;
    }
    const width = this.app.clientWidth;
    const mid = width / 2;
    const taken: Box[] = [];
    for (const e of this.fixed) {
      const r = boxOf(e);
      if (r.width > 1 && r.height > 1) taken.push(r);
    }
    // Under a phone's notch, if it has one.
    const start = 8 + (Number.parseFloat(getComputedStyle(this.app).getPropertyValue('--notch')) || 0);
    const key = [width, document.body.dataset.view, this.card.hidden, this.app.clientHeight, ...taken.map((b) => `${b.left | 0},${b.right | 0},${b.bottom | 0}`), ...this.loose.map((e) => (e.hidden ? '' : `${e.offsetWidth}x${e.offsetHeight}@${e.offsetLeft}`))].join('|');
    if (key === this.was) return;
    this.was = key;
    for (const e of this.loose) {
      if (e.hidden) continue;
      // What people say is at the foot of the screen, except from the driver's seat: the dashboard is there.
      const spoken = e.id === 'comms';
      if (spoken && document.body.dataset.view !== 'cockpit') {
        e.style.top = '';
        continue;
      }
      if (e.id === 'footCompass') {
        // Between the numbers and the bars where there is room, narrowed to fit.
        const row = taken.filter((b) => b.top < start + 34);
        const half = Math.min(...row.map((b) => (b.right < mid ? mid - b.right : b.left > mid ? b.left - mid : 0)), width / 2 - 16) - 10;
        const w = half * 2 >= COMPASS.least ? Math.min(COMPASS.most, half * 2) : Math.min(COMPASS.most, width - 32);
        const by = Number.parseFloat(getComputedStyle(e).zoom) || 1;
        e.style.width = `${Math.round(w / by)}px`;
        e.style.marginLeft = `${Math.round(-w / 2 / by)}px`;
      }
      const zoom = Number.parseFloat(getComputedStyle(e).zoom) || 1;
      const [w, h] = [e.offsetWidth * zoom, e.offsetHeight * zoom];
      // (These two stand beside the goal on a phone held sideways, not in the middle.)
      const own = spoken || e.id === 'tip' ? boxOf(e) : null;
      const at = own ? (own.left + own.right) / 2 : mid;
      // Over the card at the end of a run it goes to the foot of the screen, clear of the numbers and the button.
      const top = e.id === 'achToast' && !this.card.hidden ? this.app.clientHeight - h - 10 : firstFree(taken, at, w, h, start);
      if (e.id === 'banner') {
        // No room left above the play: the goal box says the same thing, so it flashes instead.
        const goal = this.fixed[FIXED.indexOf('hudQuest')]!;
        const spare = top + h > this.app.clientHeight * 0.46 && !goal.hidden && !!goal.textContent?.includes(e.textContent ?? '');
        e.style.visibility = spare ? 'hidden' : '';
        goal.classList.toggle('is-new', spare);
        if (spare) continue;
      }
      e.style.top = `${Math.round(top / zoom)}px`;
      taken.push({ left: at - w / 2, right: at + w / 2, top, bottom: top + h });
    }
  }
}
