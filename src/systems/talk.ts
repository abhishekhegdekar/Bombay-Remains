import type { Line } from '../data/campaign';

/**
 * What the family says while Raj plays: one line at a time, in order, and only as long as it is still
 * true. Every line belongs to something (the job in hand, a place on the road). Once that is over,
 * whatever nobody has got round to saying about it is left out, and a line about it that is on the
 * screen makes room for the next.
 */

/** The shortest a line stays up once it has been put there, so that nothing only flickers past. */
const LEAST = 1.3;
/** Between a line that was cut short and the next one. */
const BREATH = 0.2;

interface Said {
  line: Line;
  /** What it is about. Null: true whenever it is said. */
  of: string | null;
  /** Asked again just before it is said: a line about somebody on the door is wrong once they are off it. */
  still: (() => boolean) | null;
}

export class Talk {
  private queue: Said[] = [];
  private now: Said | null = null;
  /** Seconds until the strip is free, and how long the line on it has been up. */
  private left = 0;
  private up = 0;

  /** Lines waiting. */
  get waiting(): number {
    return this.queue.length;
  }
  /** The line that comes next, to get its sound ready. */
  get next(): Line | undefined {
    return this.queue[0]?.line;
  }

  /** `soon`: seconds until the first of them, if nobody is talking (left out: at once, or after the hush there is). */
  add(lines: readonly Line[], of: string | null = null, soon?: number, still: Said['still'] = null): void {
    if (!lines.length) return;
    if (soon !== undefined && !this.now && !this.queue.length) this.left = soon;
    for (const line of lines) this.queue.push({ line, of, still });
  }

  /** That is over: nothing more about it. Without a name: everything said so far is behind him. */
  over(of?: string): void {
    const gone = (s: Said): boolean => of === undefined || s.of === of;
    this.queue = this.queue.filter((s) => !gone(s));
    if (this.now && gone(this.now)) this.left = Math.min(this.left, Math.max(BREATH, LEAST - this.up));
  }

  /** Nobody says anything until then. */
  hush(sec: number): void {
    this.left = sec;
  }

  /** How long the line just put up is to stay. */
  hold(sec: number): void {
    this.left = sec;
  }

  clear(): void {
    this.queue = [];
    this.now = null;
    this.left = 0;
  }

  /** The line to put up now, 'end' when the last one has been up long enough, null while nothing changes. */
  step(dt: number): Line | 'end' | null {
    this.left -= dt;
    this.up += dt;
    if (this.left > 0) return null;
    let next = this.queue.shift();
    while (next?.still && !next.still()) next = this.queue.shift();
    const was = this.now;
    this.now = next ?? null;
    this.up = 0;
    return next ? next.line : was ? 'end' : null;
  }
}
