/**
 * When Raj's weapon is in his hand and when it is on his back. With nothing near for a while he puts
 * it away over his shoulder and walks with his hands free; a zombie coming close, or a swing, and it
 * is in his hand again. The game's rules never look at this: a swing always lands when it is asked for.
 */
export const SLING = {
  /** Seconds with nothing to use it on before it goes away. */
  after: 6,
  /** Seconds to put it away, and to draw it. */
  away: 0.95,
  draw: 0.34,
  /** Metres at which something dead makes him reach for it. */
  wary: 7.5,
};

export interface SlingNow {
  /** A swing is under way. */
  swinging: boolean;
  /** Metres to the nearest zombie that can still hurt him. */
  near: number;
  /** His hands are full: carrying, working, or holding the pistol. */
  busy: boolean;
}

export class Sling {
  /** The player's setting. Off: the weapon stays in his hand, as it always did. */
  on = true;
  /** 0 in his hand, 1 on his back; between, on its way (it changes over at a half). */
  k = 0;
  private idle = 0;

  /** At the start of a level: put away already, or in his hand if there is something to fear. */
  reset(near: number): void {
    this.idle = near < SLING.wary ? 0 : SLING.after;
    this.k = this.on && near >= SLING.wary ? 1 : 0;
  }

  step(dt: number, now: SlingNow): void {
    if (now.swinging) {
      // Drawn in the swing itself: the blow comes off his shoulder.
      this.idle = 0;
      this.k = 0;
      return;
    }
    this.idle = now.near < SLING.wary ? 0 : this.idle + dt;
    const want = this.on && (now.busy || this.idle >= SLING.after) ? 1 : 0;
    if (want > this.k) this.k = Math.min(1, this.k + dt / SLING.away);
    else if (want < this.k) this.k = Math.max(0, this.k - dt / SLING.draw);
  }

  get onBack(): boolean {
    return this.k >= 0.5;
  }

  /** How far his hand is up at the handle behind his shoulder: 0 at either end, 1 as it changes over. */
  get reach(): number {
    const u = 1 - Math.abs(this.k * 2 - 1);
    return u * u * (3 - 2 * u);
  }
}
