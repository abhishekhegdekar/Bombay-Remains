/**
 * How Sheru follows Raj on foot. Instead of running straight at Raj (and pinning himself against
 * the first shelf in the way), he walks the trail Raj actually walked: Raj's position is dropped
 * every 0.4 m, and Sheru heads for the next crumb. Raj fitted through every gap on that trail, and
 * Sheru is smaller, so the trail is always passable.
 *
 * He keeps 1.2 to 2.5 m of trail behind Raj: waits when closer, trots to keep pace, runs when he
 * falls behind. He steps round other people rather than through them. If something still holds him
 * (a zombie standing on the trail, say) for a second, he cuts ahead to a crumb nearer Raj, but only
 * when neither where he is nor where he lands is on screen, so the player never sees him jump.
 *
 * Pure logic: the renderer gives it the walls and a camera test, and reads x, y and face back.
 */

export interface CompanionWorld {
  /** True when a circle at (x, y) overlaps a wall or shelf. */
  blocked(x: number, y: number, rad: number): boolean;
  width: number;
  depth: number;
}

export interface Leader {
  x: number;
  y: number;
  alive: boolean;
}

const CRUMB = 0.4;
const MAX_CRUMBS = 80;
/** Trail kept between Sheru and Raj. */
export const GAP_MIN = 1.2;
export const GAP_MAX = 2.5;

/** How a follower keeps up: trail kept behind the leader, walking and running pace, body radius. */
export interface CompanionOptions {
  gapMin: number;
  gapMax: number;
  walk: number;
  run: number;
  rad: number;
}

/** Sheru's: a dog's pace, a dog's width. */
export const DOG: CompanionOptions = { gapMin: GAP_MIN, gapMax: GAP_MAX, walk: 4.4, run: 7.5, rad: 0.25 };

export class Companion {
  readonly opt: CompanionOptions;
  constructor(opt: Partial<CompanionOptions> = {}) {
    this.opt = { ...DOG, ...opt };
  }

  x = 0;
  y = 0;
  /** Heading in the world's x/y plane (radians, atan2(dy, dx)). */
  heading = 0;
  /** Speed this frame, for the trot animation. */
  speed = 0;
  /** Seconds he has been held up with somewhere to go. */
  stuckFor = 0;
  /** Times he had to cut ahead, for tests and tuning. */
  recoveries = 0;
  private trail: Array<[number, number]> = [];
  private next = 0;

  /** Puts Sheru near Raj at the start of a level, on free ground, and starts a fresh trail. */
  reset(world: CompanionWorld, leader: Leader, facing: number): void {
    this.trail = [[leader.x, leader.y]];
    this.next = 0;
    this.stuckFor = 0;
    this.speed = 0;
    this.heading = facing;
    const fx = Math.cos(facing);
    const fy = Math.sin(facing);
    // Behind and to the left first, then anywhere round Raj that is clear.
    const tries: Array<[number, number]> = [[-fx * 1.1 - fy * 0.7, -fy * 1.1 + fx * 0.7]];
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      tries.push([Math.cos(a) * 1.2, Math.sin(a) * 1.2]);
    }
    tries.push([0, 0]);
    for (const [dx, dy] of tries) {
      const x = leader.x + dx;
      const y = leader.y + dy;
      if (this.free(world, x, y)) {
        this.x = x;
        this.y = y;
        return;
      }
    }
  }

  /** Forgets the trail and heads straight for the leader: only when that walk is known to be clear. */
  restart(leader: Leader): void {
    this.trail = [[leader.x, leader.y]];
    this.next = 0;
    this.stuckFor = 0;
  }

  /** The trail from Sheru to Raj, in metres. */
  gap(leader: Leader): number {
    const t = this.trail;
    let d = 0;
    let px = this.x;
    let py = this.y;
    for (let i = this.next; i < t.length; i++) {
      d += Math.hypot(t[i]![0] - px, t[i]![1] - py);
      px = t[i]![0];
      py = t[i]![1];
    }
    return d + Math.hypot(leader.x - px, leader.y - py);
  }

  /**
   * One step. `others` are people Sheru steps round (family, survivors, zombies).
   * `onScreen` says whether a ground point is in view; without it he never cuts ahead.
   */
  update(dt: number, world: CompanionWorld, leader: Leader, others: ReadonlyArray<{ x: number; y: number }> = [], onScreen?: (x: number, y: number) => boolean): void {
    this.drop(leader);
    const gap = this.gap(leader);
    let want = 0;
    const { gapMin, gapMax, walk, run } = this.opt;
    if (leader.alive && gap > gapMin) want = gap < gapMax ? Math.min(walk, 1.2 + (gap - gapMin) * 3) : Math.min(run, walk + (gap - gapMax) * 1.5);
    if (want === 0) {
      this.speed = 0;
      this.stuckFor = 0;
      // Stand facing Raj.
      this.heading = Math.atan2(leader.y - this.y, leader.x - this.x);
      return;
    }
    // Skip crumbs he has reached (or can see past: the next one is closer to Raj and in a clear line).
    const t = this.trail;
    while (this.next < t.length && Math.hypot(t[this.next]![0] - this.x, t[this.next]![1] - this.y) < 0.25) this.next++;
    // When Raj doubles back, cut across to a later crumb in clear sight rather than walking the loop.
    for (let i = t.length - 1; i > this.next && i > t.length - 30; i--) {
      const [cx, cy] = t[i]!;
      if (Math.hypot(cx - this.x, cy - this.y) < 2.5 && this.clear(world, cx, cy)) {
        this.next = i;
        break;
      }
    }
    const [tx, ty] = this.next < t.length ? t[this.next]! : [leader.x, leader.y];
    let dx = tx - this.x;
    let dy = ty - this.y;
    const d = Math.hypot(dx, dy) || 1;
    dx /= d;
    dy /= d;
    // Step round people: push sideways away from anyone close ahead.
    let sx = 0;
    let sy = 0;
    for (const o of others) {
      const ox = this.x - o.x;
      const oy = this.y - o.y;
      const od = Math.hypot(ox, oy);
      if (od > 0.01 && od < 0.75) {
        const k = (0.75 - od) / 0.75;
        sx += (ox / od) * k * 1.6;
        sy += (oy / od) * k * 1.6;
      }
    }
    let mx = dx + sx;
    let my = dy + sy;
    const m = Math.hypot(mx, my) || 1;
    mx /= m;
    my /= m;
    const step = Math.min(want * dt, d + 0.05);
    const x0 = this.x;
    const y0 = this.y;
    this.move(world, mx * step, my * step);
    // If the push round someone pinned him, try the trail line alone.
    if (Math.hypot(this.x - x0, this.y - y0) < step * 0.3 && (sx || sy)) this.move(world, dx * step, dy * step);
    const moved = Math.hypot(this.x - x0, this.y - y0);
    this.speed = moved / Math.max(dt, 1e-4);
    if (moved > 1e-4) this.heading = Math.atan2(this.y - y0, this.x - x0);
    if (moved < step * 0.3) this.stuckFor += dt;
    else this.stuckFor = Math.max(0, this.stuckFor - dt * 2);
    if (this.stuckFor > 1) this.recover(world, leader, onScreen);
  }

  /** Cuts ahead along the trail to a crumb about two metres behind Raj, if nobody would see it. */
  private recover(world: CompanionWorld, leader: Leader, onScreen?: (x: number, y: number) => boolean): void {
    if (!onScreen || onScreen(this.x, this.y)) return;
    const t = this.trail;
    let d = Math.hypot(leader.x - t[t.length - 1]![0], leader.y - t[t.length - 1]![1]);
    for (let i = t.length - 1; i > this.next; i--) {
      if (i < t.length - 1) d += Math.hypot(t[i + 1]![0] - t[i]![0], t[i + 1]![1] - t[i]![1]);
      if (d < this.opt.gapMax - 0.4) continue;
      const [x, y] = t[i]!;
      if (!onScreen(x, y) && this.free(world, x, y)) {
        this.x = x;
        this.y = y;
        this.next = i + 1;
        this.stuckFor = 0;
        this.recoveries++;
        return;
      }
      // The first crumb far enough back is on screen: closer ones would be too.
      return;
    }
  }

  /** Remembers where the leader walks, also while the follower is off doing something else. */
  drop(leader: Leader): void {
    const t = this.trail;
    const last = t[t.length - 1]!;
    const d = Math.hypot(leader.x - last[0], leader.y - last[1]);
    // A jump (a new level, a cutscene move): start the trail again from Raj.
    if (d > 6) {
      this.trail = [[leader.x, leader.y]];
      this.next = 0;
      return;
    }
    if (d < CRUMB) return;
    t.push([leader.x, leader.y]);
    if (t.length > MAX_CRUMBS) {
      t.shift();
      this.next = Math.max(0, this.next - 1);
    }
  }

  /** A straight walk from here to (x, y) touches nothing. */
  clear(world: CompanionWorld, x: number, y: number): boolean {
    const n = Math.ceil(Math.hypot(x - this.x, y - this.y) / 0.15);
    for (let k = 1; k <= n; k++) if (world.blocked(this.x + ((x - this.x) * k) / n, this.y + ((y - this.y) * k) / n, this.opt.rad)) return false;
    return true;
  }

  free(world: CompanionWorld, x: number, y: number): boolean {
    const r = this.opt.rad;
    return x >= r && y >= r && x <= world.width - r && y <= world.depth - r && !world.blocked(x, y, r);
  }

  /** Slides by (dx, dy), stopping at walls. */
  move(world: CompanionWorld, dx: number, dy: number): void {
    const r = this.opt.rad;
    let nx = Math.max(r, Math.min(world.width - r, this.x + dx));
    if (world.blocked(nx, this.y, r)) nx = this.x;
    let ny = Math.max(r, Math.min(world.depth - r, this.y + dy));
    if (world.blocked(nx, ny, r)) ny = this.y;
    this.x = nx;
    this.y = ny;
  }
}
