/**
 * A light object knocked flying by the ride: a cart, a barricade, a roadworks sign. It leaves the
 * bumper with the push of the hit, tumbles under gravity, bounces with most of its energy lost on
 * each landing, then slides on the road against friction and rocks back upright as it comes to rest.
 * Offsets are from where it stood: x across the road, y up, z along it (negative is ahead).
 *
 * Cosmetic: the lane rules already let the vehicle through, so it only has to look right.
 */
export const TOSS_GRAVITY = -18;
/** Share of the downward speed kept on a bounce. */
const RESTITUTION = 0.32;
/** Share of the sideways and forward speed kept on a bounce. */
const SCUFF = 0.62;
/** Sliding friction on the road, m/s². */
const FRICTION = 7.5;
/** Slower than this onto the ground and it stops bouncing, m/s. */
const SETTLE = 1.2;

export class Toss {
  x = 0;
  y = 0;
  z = 0;
  vx: number;
  vy: number;
  vz: number;
  /** Spin about the vertical, and the tumble end over end (rad, rad/s). */
  yaw = 0;
  roll = 0;
  wy: number;
  wr: number;
  grounded = false;
  resting = false;
  bounces = 0;

  /**
   * `dir` is the side it flies to (+1 right, -1 left); `speed` the ride's speed (m/s); `seed`
   * in 0..1 varies the throw so no two carts land alike.
   */
  constructor(dir: number, speed: number, seed: number) {
    const push = Math.min(1.4, 0.7 + speed / 40);
    this.vx = dir * (3.4 + seed * 1.6) * push;
    this.vz = -(2.6 + seed * 1.8) * push;
    this.vy = 3.6 + seed * 1.4;
    this.wy = dir * (3 + seed * 3);
    this.wr = dir * (6 + seed * 4);
  }

  /** Advances `dt` seconds; returns true on a frame it lands hard (for dust or a sound). */
  step(dt: number): boolean {
    if (this.resting || dt <= 0) return false;
    let landed = false;
    // Small steps, so a long frame can't drop it through the road.
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      if (!this.grounded) {
        this.vy += TOSS_GRAVITY * h;
        this.y += this.vy * h;
        this.roll += this.wr * h;
        if (this.y <= 0) {
          this.y = 0;
          if (-this.vy > SETTLE) {
            this.vy = -this.vy * RESTITUTION;
            this.vx *= SCUFF;
            this.vz *= SCUFF;
            this.wy *= 0.55;
            this.wr *= -0.45;
            this.bounces++;
            landed = true;
          } else {
            this.vy = 0;
            this.wr = 0;
            this.grounded = true;
          }
        }
      } else {
        // Sliding: friction takes the speed off; it rocks back onto its base.
        const sp = Math.hypot(this.vx, this.vz);
        const k = sp > 0 ? Math.max(0, sp - FRICTION * h) / sp : 0;
        this.vx *= k;
        this.vz *= k;
        this.wy *= Math.exp(-5 * h);
        const upright = Math.round(this.roll / (Math.PI * 2)) * Math.PI * 2;
        this.roll += (upright - this.roll) * Math.min(1, h * 9);
        if (sp < 0.05 && Math.abs(this.roll - upright) < 0.01) {
          this.roll = upright;
          this.resting = true;
        }
      }
      this.x += this.vx * h;
      this.z += this.vz * h;
      this.yaw += this.wy * h;
    }
    return landed;
  }
}
