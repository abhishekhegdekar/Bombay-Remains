/**
 * Performance budget: the game aims for 60 fps and must hold at least 40 on a mid-range phone.
 * PerfWatch watches frame times during play, and says once when the device clearly cannot keep up
 * on its graphics level, so the game can step down (High, then Medium, then Low) by itself.
 */
export const PERF_BUDGET = {
  /** Slowest acceptable average frame, seconds (about 38 fps). */
  slowFrame: 1 / 38,
  /** Seconds of slow play before switching. */
  slowFor: 6,
  /** Seconds ignored after play starts (loading hitches, shader warm-up). */
  grace: 3,
  /** Triangles for one ride, and draw calls for a street (for reference in tests and reviews). */
  rideTris: 3000,
  drawCalls: 160,
};

export class PerfWatch {
  private avg = 1 / 60;
  private playing = 0;
  private slow = 0;
  private fired = false;

  /**
   * Feed one frame. `active` is true while a run is being played; `target` is the frame time
   * the cap asks for. Returns true once, when to drop to Low.
   */
  feed(frameDt: number, active: boolean, target = 1 / 60): boolean {
    if (this.fired) return false;
    if (!active) {
      this.playing = 0;
      this.slow = 0;
      return false;
    }
    this.playing += frameDt;
    this.avg += (frameDt - this.avg) * 0.05;
    if (this.playing < PERF_BUDGET.grace) return false;
    // At a 30 fps cap the bar moves with it: about 1.45 times the target frame.
    const slowAt = Math.max(PERF_BUDGET.slowFrame, target * 1.45);
    this.slow = this.avg > slowAt ? this.slow + frameDt : 0;
    if (this.slow >= PERF_BUDGET.slowFor) {
      this.fired = true;
      return true;
    }
    return false;
  }

  /** Average frame time, seconds. */
  get average(): number {
    return this.avg;
  }
}
