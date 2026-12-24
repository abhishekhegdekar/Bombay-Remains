/**
 * The mouse as the camera on foot: the page takes hold of the pointer (Pointer Lock), moving it turns
 * the camera, and its buttons swing and fire. Esc lets go of it, which the browser does by itself.
 * Where a page may not hold the pointer (some previews and embedded viewers), nothing happens here and
 * dragging on the picture turns the camera instead.
 */
export interface MouseLookHooks {
  turn(dx: number, dy: number): void;
  button(which: number, down: boolean): void;
  wheel(notches: number): void;
  /** The player let go of it (Esc, or another window): not called when the game gave it back itself. */
  lost(): void;
}

/** The furthest one report of the mouse is believed, pixels: some browsers send a jump now and then. */
const JUMP = 180;

export class MouseLook {
  /** The browser would not hand over the pointer. */
  refused = false;
  private giving = false;

  constructor(private readonly root: HTMLElement, hooks: MouseLookHooks) {
    document.addEventListener('pointerlockchange', () => {
      if (this.on) return;
      const given = this.giving;
      this.giving = false;
      hooks.button(0, false);
      if (!given) hooks.lost();
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.on) return;
      const cap = (v: number): number => Math.max(-JUMP, Math.min(JUMP, v));
      hooks.turn(cap(e.movementX), cap(e.movementY));
    });
    document.addEventListener('mousedown', (e) => {
      if (!this.on) return;
      e.preventDefault();
      hooks.button(e.button, true);
    });
    document.addEventListener('mouseup', (e) => {
      if (this.on) hooks.button(e.button, false);
    });
    document.addEventListener('contextmenu', (e) => {
      if (this.on) e.preventDefault();
    });
    document.addEventListener('wheel', (e) => {
      if (this.on) hooks.wheel(Math.sign(e.deltaY));
    }, { passive: true });
  }

  get on(): boolean {
    return document.pointerLockElement === this.root;
  }

  /** Whether there is a mouse to take hold of at all. */
  static get able(): boolean {
    return typeof document.documentElement.requestPointerLock === 'function' && window.matchMedia('(pointer: fine)').matches;
  }

  /** Asks for the pointer. `byClick`: the player has just clicked for it, so a refusal is for good. */
  take(byClick: boolean): void {
    if (this.on || this.refused || !MouseLook.able) return;
    try {
      const p = this.root.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.((e: unknown) => {
        // (Right after Esc the browser waits a moment before it allows it again: that is no refusal.)
        if (byClick && (e as DOMException)?.name !== 'NotAllowedError') this.refused = true;
      });
    } catch {
      this.refused = true;
    }
  }

  /** Gives it back, for a menu. */
  give(): void {
    if (!this.on) return;
    this.giving = true;
    document.exitPointerLock();
  }
}
