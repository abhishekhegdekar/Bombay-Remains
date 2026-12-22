/**
 * The dark card between places. Building a street or a room stops the page for a moment; before
 * this the game simply froze on the last picture. Now the screen dips to black with the name of the
 * place first, the work happens behind it, and it lifts once the new place has really been drawn.
 * On a fast machine it is only a short dip; the name shows if it takes longer than that.
 */
export class Veil {
  private readonly root: HTMLElement;
  private readonly name: HTMLElement;
  private covered = false;
  private worked = false;
  private clean = 0;
  private after: Array<() => void> = [];
  private hideTimer = 0;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'veil';
    this.root.hidden = true;
    this.root.setAttribute('role', 'status');
    this.name = document.createElement('p');
    this.name.className = 'veil-name';
    const bar = document.createElement('div');
    bar.className = 'veil-bar';
    bar.setAttribute('aria-hidden', 'true');
    bar.appendChild(document.createElement('i'));
    this.root.append(this.name, bar);
    parent.appendChild(this.root);
  }

  /** True from the moment the screen is covered until the new place is on it. */
  get on(): boolean {
    return this.covered;
  }

  /** True while the work has not run yet: there is nothing new to draw. */
  get waiting(): boolean {
    return this.covered && !this.worked;
  }

  /**
   * Covers the screen, runs `work` once it is dark, and `then` when the picture is back. Called
   * from inside another one's work it runs at once, under the same card.
   */
  cover(label: string, work: () => void, then?: () => void): void {
    if (then) this.after.push(then);
    if (this.covered && this.worked) {
      this.label(label);
      this.clean = 0;
      this.run(work);
      return;
    }
    if (this.covered) {
      // Asked for again before the first has run: the later call is what the player wants to see.
      this.queue.push(work);
      return;
    }
    this.covered = true;
    this.worked = false;
    this.clean = 0;
    this.name.textContent = '';
    this.label(label);
    window.clearTimeout(this.hideTimer);
    this.root.hidden = false;
    this.root.classList.remove('is-up');
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.queue = [work];
    // Two frames, so the card is on the glass before the work holds everything up.
    requestAnimationFrame(() => requestAnimationFrame(() => window.setTimeout(() => {
      this.worked = true;
      const jobs = this.queue;
      this.queue = [];
      for (const j of jobs) this.run(j);
    }, 0)));
  }

  private queue: Array<() => void> = [];

  private run(work: () => void): void {
    try {
      work();
    } catch (err) {
      console.error(err);
    }
  }

  private label(text: string): void {
    if (text && !this.name.textContent) this.name.textContent = text;
  }

  /** Call after each drawn frame; `settled` once the new place is really on screen. */
  frame(settled: boolean): void {
    if (!this.covered || !this.worked) return;
    this.clean = settled ? this.clean + 1 : 0;
    if (this.clean < 2) return;
    this.covered = false;
    this.root.classList.add('is-up');
    this.hideTimer = window.setTimeout(() => (this.root.hidden = true), 420);
    const then = this.after;
    this.after = [];
    for (const f of then) this.run(f);
  }
}
