/**
 * Frame pacing and adaptive resolution, so play holds a steady frame rate.
 *
 * - FramePacer caps drawing at 60 or 30 fps. The simulation still runs at a fixed 60 Hz,
 *   so the game plays the same at either rate; at 30 it simply draws every other step.
 *   On 90 and 120 Hz screens it also stops the game drawing faster than the cap, which keeps
 *   frame times even and saves battery.
 * - DynamicResolution lowers the render resolution a step when frames run long, and raises it
 *   again slowly once there is room. A step up that makes frames slow again is remembered as a
 *   ceiling for a while, so the resolution does not keep bouncing.
 */
export type FrameCap = 60 | 30;

export class FramePacer {
  private next = 0;

  /** True when a frame should be drawn at time `now` (ms) for the given cap. */
  due(now: number, cap: FrameCap): boolean {
    const interval = 1000 / cap;
    // A rAF tick can come a little early; 2 ms of slack keeps a 60 Hz screen from skipping frames.
    if (now < this.next - 2) return false;
    this.next += interval;
    // After a stall (tab hidden, long load) start the schedule again from now.
    if (this.next < now - interval || this.next > now + interval * 2) this.next = now + interval;
    return true;
  }

  reset(): void {
    this.next = 0;
  }
}

export const RES = {
  min: 0.6,
  /** Frames this much over the target count as slow. */
  slowRatio: 1.12,
  /** Frames under this ratio count as having room. */
  roomRatio: 1.05,
  /** Seconds of slow frames before a step down. */
  slowFor: 0.6,
  /** Seconds of good frames before trying a step up. */
  roomFor: 5,
  down: 0.1,
  up: 0.05,
  /** Seconds a failed step up stays a ceiling. */
  ceilingFor: 25,
  /** Seconds ignored after play starts or the scene changes. */
  grace: 1.2,
};

export class DynamicResolution {
  scale = 1;
  /** The sharpest allowed for now: less than 1 while the phone is hot. */
  limit = 1;
  private avg = 1 / 60;
  private slow = 0;
  private room = 0;
  private grace: number = RES.grace;
  private ceiling = 1;
  private ceilingT = 0;
  /** Seconds since the last step up, to tell whether that step caused slow frames. */
  private sinceUp = Infinity;

  /** Forget the history, for a new scene. Keeps the current scale. */
  settle(): void {
    this.grace = RES.grace;
    this.slow = 0;
    this.room = 0;
  }

  /** Back to full resolution, for a new device setting. */
  reset(): void {
    this.scale = 1;
    this.ceiling = 1;
    this.ceilingT = 0;
    this.sinceUp = Infinity;
    this.settle();
  }

  /** True when the scale is as low as it goes. */
  get atFloor(): boolean {
    return this.scale <= RES.min + 1e-6;
  }

  /**
   * Feed one drawn frame. Returns the new scale when it changes, else null. With `hold` it may come
   * down but never goes up again: on a still picture, such as the menu's, every step is seen as the
   * whole screen going sharp and soft. So there it also goes straight to the size that fits, once,
   * where in play it feels its way down.
   */
  feed(frameDt: number, target: number, active: boolean, hold = false): number | null {
    if (!active) {
      this.settle();
      return null;
    }
    if (this.scale > this.limit + 1e-6) {
      this.settle();
      return (this.scale = this.limit);
    }
    this.sinceUp += frameDt;
    if (this.ceilingT > 0) {
      this.ceilingT -= frameDt;
      if (this.ceilingT <= 0) this.ceiling = 1;
    }
    if (this.grace > 0) {
      this.grace -= frameDt;
      this.avg = target;
      return null;
    }
    this.avg += (Math.min(frameDt, target * 3) - this.avg) * 0.12;
    if (this.avg > target * RES.slowRatio) {
      this.slow += frameDt;
      this.room = 0;
    } else {
      this.slow = Math.max(0, this.slow - frameDt * 0.5);
      this.room = this.avg < target * RES.roomRatio ? this.room + frameDt : 0;
    }
    if (this.slow >= RES.slowFor && !this.atFloor) {
      // A step up that went wrong: go back to the level that worked and keep it as a ceiling.
      const failedUp = this.sinceUp < 4;
      if (failedUp) {
        this.ceiling = Math.max(RES.min, round(this.scale - RES.up));
        this.ceilingT = RES.ceilingFor;
      }
      // Time goes with the number of pixels, which is the square of the scale.
      const fits = hold ? Math.floor(this.scale * Math.sqrt((target * RES.slowRatio) / this.avg) * 20) / 20 : 1;
      this.scale = failedUp ? this.ceiling : Math.max(RES.min, Math.min(fits, round(this.scale - RES.down)));
      this.slow = 0;
      this.room = 0;
      this.grace = 0.5;
      this.sinceUp = Infinity;
      return this.scale;
    }
    if (!hold && this.room >= RES.roomFor && this.scale < Math.min(this.limit, this.ceiling) - 1e-6) {
      this.scale = Math.min(this.limit, this.ceiling, round(this.scale + RES.up));
      this.room = 0;
      this.grace = 0.5;
      this.sinceUp = 0;
      return this.scale;
    }
    return null;
  }
}

const round = (x: number): number => Math.round(x * 100) / 100;

/** A smoothed frames-per-second reading for the on-screen counter. */
export class FpsMeter {
  private frames = 0;
  private t = 0;
  fps = 0;
  /** Slowest frame in the last reading, ms. */
  worst = 0;
  private worstNow = 0;

  /** Feed a drawn frame; returns true when the reading changed (twice a second). */
  feed(frameDt: number): boolean {
    this.frames++;
    this.t += frameDt;
    this.worstNow = Math.max(this.worstNow, frameDt * 1000);
    if (this.t < 0.5) return false;
    this.fps = Math.round(this.frames / this.t);
    this.worst = Math.round(this.worstNow);
    this.frames = 0;
    this.t = 0;
    this.worstNow = 0;
    return true;
  }
}
