/**
 * Leaving a level on foot. Reaching the way out used to stop everything where it stood, legs still
 * walking under the results card. Instead each of them walks the last few steps by themselves: out
 * through the door and to a stop, or round the SUV to their own door and in.
 *
 * Pure logic, in the level's x/y plane: the renderer reads the position, heading, speed and how far
 * into the seat they are.
 */

/** A parked car, square to the level: its centre and half sizes along x and y. */
export interface CarBox {
  x: number;
  y: number;
  hw: number;
  hd: number;
}

/** Where someone goes when the level is done. */
export interface WayOut {
  x: number;
  y: number;
  /** Which way they face once there (radians), or null to keep the way they came. */
  face: number | null;
  /** Climbs in on arriving, rather than standing there. */
  board: boolean;
}

export type Point = [number, number];

/** Does the straight walk from a to b pass through the box grown by `pad`? */
export function crossesBox(a: Point, b: Point, box: CarBox, pad: number): boolean {
  let t0 = 0;
  let t1 = 1;
  const lim: Array<[number, number, number, number]> = [
    [a[0], b[0] - a[0], box.x - box.hw - pad, box.x + box.hw + pad],
    [a[1], b[1] - a[1], box.y - box.hd - pad, box.y + box.hd + pad],
  ];
  for (const [p, d, lo, hi] of lim) {
    if (Math.abs(d) < 1e-6) {
      if (p <= lo || p >= hi) return false;
      continue;
    }
    const u = (lo - p) / d;
    const v = (hi - p) / d;
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
  }
  return t1 - t0 > 1e-6;
}

/** The shortest walk from a to b that goes round the car (at most two of its corners). */
export function routeRound(a: Point, b: Point, box: CarBox | null): Point[] {
  const PAD = 0.3;
  if (!box || !crossesBox(a, b, box, PAD)) return [b];
  const g = PAD + 0.08;
  const corners: Point[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => [box.x + sx! * (box.hw + g), box.y + sy! * (box.hd + g)]);
  const len = (p: Point[]): number => p.reduce((s, q, i) => s + (i ? Math.hypot(q[0] - p[i - 1]![0], q[1] - p[i - 1]![1]) : 0), 0);
  let best: Point[] | null = null;
  const consider = (mid: Point[]): void => {
    const path = [a, ...mid, b];
    for (let i = 1; i < path.length; i++) if (crossesBox(path[i - 1]!, path[i]!, box, PAD)) return;
    if (!best || len(path) < len([a, ...best])) best = path.slice(1);
  };
  for (let i = 0; i < 4; i++) {
    consider([corners[i]!]);
    consider([corners[i]!, corners[(i + 1) % 4]!]);
    consider([corners[i]!, corners[(i + 3) % 4]!]);
  }
  return best ?? [b];
}

/** Seconds from the hand on the door to the door shut behind them. */
export const BOARD_TIME = 2.3;

const turnTo = (from: number, to: number, max: number): number => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + Math.max(-max, Math.min(max, d));
};

export class LeaveWalk {
  x: number;
  y: number;
  heading: number;
  speed: number;
  /** 0 standing at the door, 1 in the seat. */
  k = 0;
  stage: 'walk' | 'turn' | 'board' | 'done' = 'walk';
  private i = 0;

  constructor(from: { x: number; y: number; heading: number; speed: number }, private readonly path: Point[], private readonly out: WayOut, private readonly pace: number) {
    this.x = from.x;
    this.y = from.y;
    this.heading = from.heading;
    this.speed = from.speed;
  }

  /** In the seat, for good. */
  get aboard(): boolean {
    return this.stage === 'done' && this.out.board;
  }

  /** Metres still to walk. */
  left(): number {
    let d = 0;
    let px = this.x;
    let py = this.y;
    for (let i = this.i; i < this.path.length; i++) {
      d += Math.hypot(this.path[i]![0] - px, this.path[i]![1] - py);
      [px, py] = this.path[i]!;
    }
    return d;
  }

  update(dt: number): void {
    if (this.stage === 'walk') {
      const left = this.left();
      // Ease off over the last steps and come to a stop, never dead on a line.
      const want = Math.min(this.pace, Math.sqrt(2 * 4.5 * left) + 0.25);
      this.speed += Math.max(-14 * dt, Math.min(9 * dt, want - this.speed));
      let step = Math.min(this.speed * dt, left);
      while (step > 0 && this.i < this.path.length) {
        const [tx, ty] = this.path[this.i]!;
        const d = Math.hypot(tx - this.x, ty - this.y);
        if (d > 0.05) this.heading = turnTo(this.heading, Math.atan2(ty - this.y, tx - this.x), dt * 9);
        if (d <= step) {
          this.x = tx;
          this.y = ty;
          this.i++;
          step -= d;
        } else {
          this.x += ((tx - this.x) / d) * step;
          this.y += ((ty - this.y) / d) * step;
          step = 0;
        }
      }
      if (this.left() < 0.03) {
        this.stage = 'turn';
        this.speed = 0;
      }
      return;
    }
    this.speed = 0;
    if (this.stage === 'turn') {
      const face = this.out.face ?? this.heading;
      this.heading = turnTo(this.heading, face, dt * 7);
      if (Math.abs(Math.sin((this.heading - face) / 2)) < 0.03) this.stage = this.out.board ? 'board' : 'done';
      return;
    }
    if (this.stage === 'board') {
      this.k = Math.min(1, this.k + dt / BOARD_TIME);
      if (this.k >= 1) this.stage = 'done';
    }
  }
}
