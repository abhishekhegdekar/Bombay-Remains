/**
 * Keeps the phone's screen from dimming and locking while the story talks or a cut scene plays, when
 * nobody touches it for a while. The browser drops the hold whenever the page is hidden, so it is asked
 * for again on the way back. Does nothing where there is no Screen Wake Lock.
 */
interface Hold {
  released: boolean;
  release(): Promise<void>;
}

export class Awake {
  private hold: Hold | null = null;
  private asking = false;
  private wanted = false;

  constructor(private readonly nav: { wakeLock?: { request(type: 'screen'): Promise<Hold> } } | undefined, private readonly visible: () => boolean) {}

  /** Call now and then with whether the screen should stay on. */
  keep(on: boolean): void {
    this.wanted = on;
    if (!on) {
      void this.hold?.release().catch(() => undefined);
      this.hold = null;
      return;
    }
    if (!this.nav?.wakeLock || this.asking || (this.hold && !this.hold.released) || !this.visible()) return;
    this.asking = true;
    this.nav.wakeLock.request('screen').then(
      (h) => {
        this.asking = false;
        this.hold = h;
        if (!this.wanted) this.keep(false);
      },
      // Refused (a battery saver): try again at the next call.
      () => (this.asking = false),
    );
  }
}
