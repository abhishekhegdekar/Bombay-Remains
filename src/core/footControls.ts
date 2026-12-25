import type { PadState } from './gamepad';

/**
 * On-foot controls. Touch: a floating joystick on the left half of the screen and an attack
 * button and a dodge button on the right. Keyboard: WASD or arrow keys to walk, Space, J or K to
 * swing, Shift or L to dodge, X to go low (a tap, or for as long as it is held), G to throw a stone,
 * T to send Sheru and H to have him wait, V to let Little Wolf out. Mouse: the left button swings, the right one fires.
 * Controller: see `padStep`.
 */

/** What can be asked of the dog: go and do something, or stay where he is (and come again). */
export type DogOrder = 'go' | 'stay';
/** Held for longer than this, X lets him stand up again when it is let go, milliseconds. */
const HELD = 350;
/** How far of its way the stick is pushed before Raj moves. */
const REST = 0.12;

/** Whether a finger down at `x` is on the stick's part of the screen: the left six tenths, or the right for the left-handed. */
export function onStickSide(x: number, left: number, width: number, lefty: boolean): boolean {
  const k = (x - left) / width;
  return lefty ? k >= 0.4 : k <= 0.6;
}

export class FootControls {
  private readonly keys = new Set<string>();
  private stickId = -1;
  /** Stick sensitivity from Settings (0.5 to 1.5): higher reaches full speed with a shorter drag. */
  sensitivity = 1;
  /** Left-handed: the stick is on the right of the screen. */
  lefty = false;
  private ox = 0;
  private oy = 0;
  private sx = 0;
  /** Controller stick, set each frame by the gamepad poll. */
  padX = 0;
  padY = 0;
  /** The controller's swing button is held: Raj keeps swinging. */
  padAttack = false;
  private sy = 0;
  private attackQueued = false;
  private attackHeld = false;
  private dodgeQueued = false;
  private fireQueued = false;
  private reloadQueued = false;
  private throwQueued = false;
  private dogQueued: DogOrder | null = null;
  private wolfQueued = false;
  /** The controller's sneak trigger is held down. */
  private padLow = false;
  /** Raj goes bent low (X, the Sneak button, B or the left trigger on a controller). */
  low = false;
  private lowAt = 0;
  enabled = false;

  constructor(pad: HTMLElement, private readonly base: HTMLElement, private readonly knob: HTMLElement, attackBtn: HTMLElement, dodgeBtn?: HTMLElement, sneakBtn?: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (['Space', 'KeyJ', 'KeyK'].includes(e.code)) {
        if (!e.repeat) this.attackQueued = true;
        this.attackHeld = true;
        e.preventDefault();
      }
      if (['ShiftLeft', 'ShiftRight', 'KeyL'].includes(e.code) && !e.repeat) {
        this.dodgeQueued = true;
        e.preventDefault();
      }
      if (/^(Key[WASD]|Arrow)/.test(e.code)) this.keys.add(e.code);
      if (e.code === 'KeyX' && !e.repeat) {
        this.low = !this.low;
        this.lowAt = this.low ? performance.now() : 0;
      }
      if (e.code === 'KeyG' && !e.repeat) this.throwQueued = true;
      if ((e.code === 'KeyF' || e.code === 'KeyI') && !e.repeat) this.fireQueued = true;
      if (e.code === 'KeyR' && !e.repeat) this.reloadQueued = true;
      if (e.code === 'KeyT' && !e.repeat) this.dogQueued = 'go';
      if (e.code === 'KeyH' && !e.repeat) this.dogQueued = 'stay';
      if (e.code === 'KeyV' && !e.repeat) this.wolfQueued = true;
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (['Space', 'KeyJ', 'KeyK'].includes(e.code)) this.attackHeld = false;
      if (e.code === 'KeyX' && this.lowAt && performance.now() - this.lowAt > HELD) this.low = false;
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.attackHeld = false;
      this.release();
    });
    pad.addEventListener('pointerdown', (e) => {
      if (this.stickId !== -1 || e.target !== pad) return;
      const r = pad.getBoundingClientRect();
      if (!onStickSide(e.clientX, r.left, r.width, this.lefty)) return;
      this.stickId = e.pointerId;
      pad.setPointerCapture(e.pointerId);
      this.ox = e.clientX;
      this.oy = e.clientY;
      this.sx = this.sy = 0;
      this.base.style.transform = `translate(${e.clientX - r.left}px, ${e.clientY - r.top}px)`;
      this.base.classList.add('is-on');
      pad.classList.add('is-learned');
      this.knob.style.transform = 'translate(-50%, -50%)';
      e.preventDefault();
    });
    pad.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stickId) return;
      const max = 46 / this.sensitivity;
      let dx = e.clientX - this.ox;
      let dy = e.clientY - this.oy;
      const d = Math.hypot(dx, dy);
      if (d > max) {
        // The stick comes along with a thumb that has gone past its edge, so turning back answers at
        // once instead of after the way back to where the thumb first landed.
        const over = (d - max) / d;
        this.ox += dx * over;
        this.oy += dy * over;
        dx -= dx * over;
        dy -= dy * over;
        const r = pad.getBoundingClientRect();
        this.base.style.transform = `translate(${this.ox - r.left}px, ${this.oy - r.top}px)`;
      }
      // A thumb at rest is never quite still.
      const pull = Math.min(d, max) / max;
      const k = pull < REST ? 0 : (pull - REST) / (1 - REST) / pull;
      this.sx = (dx / max) * k;
      this.sy = (dy / max) * k;
      this.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    });
    const up = (e: PointerEvent): void => {
      if (e.pointerId === this.stickId) this.release();
    };
    pad.addEventListener('pointerup', up);
    pad.addEventListener('pointercancel', up);
    attackBtn.addEventListener('pointerdown', (e) => {
      this.attackQueued = true;
      this.attackHeld = true;
      e.preventDefault();
      e.stopPropagation();
    });
    const off = (): void => {
      this.attackHeld = false;
    };
    dodgeBtn?.addEventListener('pointerdown', (e) => {
      this.dodgeQueued = true;
      e.preventDefault();
      e.stopPropagation();
    });
    sneakBtn?.addEventListener('pointerdown', (e) => {
      this.pressSneak();
      e.preventDefault();
      e.stopPropagation();
    });
    for (const t of ['pointerup', 'pointerleave', 'pointercancel']) attackBtn.addEventListener(t, off);
  }

  private release(): void {
    this.stickId = -1;
    this.sx = this.sy = 0;
    this.base.classList.remove('is-on');
  }

  reset(): void {
    this.keys.clear();
    this.attackQueued = this.attackHeld = this.padAttack = this.dodgeQueued = this.fireQueued = this.reloadQueued = this.throwQueued = this.low = this.padLow = false;
    this.padX = this.padY = 0;
    this.dogQueued = null;
    this.wolfQueued = false;
    this.release();
  }

  /** Down, or up again. */
  pressSneak(): void {
    if (!this.enabled) return;
    this.low = !this.low;
    this.lowAt = 0;
  }

  /** Stick across (-1..1, right is +). */
  get moveX(): number {
    let x = this.sx + this.padX;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    return Math.max(-1, Math.min(1, x));
  }

  /** Stick forward (-1..1, up the screen is +). */
  get moveY(): number {
    let y = -this.sy + this.padY;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;
    return Math.max(-1, Math.min(1, y));
  }

  /** True once per tap, and repeatedly while the button is held. */
  takeAttack(): boolean {
    const a = this.attackQueued || this.attackHeld || this.padAttack;
    this.attackQueued = false;
    return a;
  }

  /**
   * One frame of the controller: the left stick walks; X or RB swings (held, he keeps swinging); A
   * dodges; B goes low and up again, and the left trigger keeps him low for as long as it is held; the
   * right trigger fires, or swings until he has the pistol; LB throws a stone; Y sends Sheru; d-pad up
   * has Sheru wait or come, and d-pad left reloads; both sticks pressed together, or d-pad right, let
   * Little Wolf out.
   */
  padStep(p: PadState, armed: boolean): void {
    if (!this.enabled) return;
    this.padX = p.x;
    this.padY = p.y;
    const has = (b: Parameters<typeof p.pressed.has>[0]): boolean => p.pressed.has(b);
    if (has('x') || has('rb') || (has('rt') && !armed)) this.attackQueued = true;
    this.padAttack = p.held.has('x') || p.held.has('rb') || (!armed && p.held.has('rt'));
    if (armed && has('rt')) this.fireQueued = true;
    if (has('a')) this.dodgeQueued = true;
    if (has('lb')) this.throwQueued = true;
    if (has('left')) this.reloadQueued = true;
    if (has('y')) this.dogQueued = 'go';
    if (has('up')) this.dogQueued = 'stay';
    if (has('right') || ((has('ls') || has('rs')) && p.held.has('ls') && p.held.has('rs'))) this.wolfQueued = true;
    if (has('b')) this.pressSneak();
    // Down with the trigger and up again when it is let go; not again while it stays down, so a jump
    // clear of one that was on him leaves him on his feet.
    const pull = p.held.has('lt');
    if (pull !== this.padLow) this.low = pull;
    this.padLow = pull;
  }

  /** The controller is gone, or a menu is up: nothing of it is held any more. */
  padRest(): void {
    this.padX = this.padY = 0;
    this.padAttack = false;
  }

  /** A mouse button while the mouse has the camera: the left one swings for as long as it is held, the right one fires. */
  mouse(button: number, down: boolean): void {
    if (button === 0) {
      if (down && this.enabled) this.attackQueued = true;
      this.attackHeld = down && this.enabled;
    } else if (button === 2 && down && this.enabled) this.fireQueued = true;
  }

  /** What Sheru was asked to do (T and H, Y and d-pad up, the Sheru button). */
  pressDog(order: DogOrder): void {
    if (this.enabled) this.dogQueued = order;
  }

  takeDog(): DogOrder | null {
    const d = this.dogQueued;
    this.dogQueued = null;
    return d;
  }

  /** Little Wolf, let out (V, both sticks or d-pad right, the golden button). */
  pressWolf(): void {
    if (this.enabled) this.wolfQueued = true;
  }

  takeWolf(): boolean {
    const d = this.wolfQueued;
    this.wolfQueued = false;
    return d;
  }

  /** The fire button (touch) was pressed. */
  pressFire(): void {
    if (this.enabled) this.fireQueued = true;
  }

  /** The reload button (touch) was pressed. */
  pressReload(): void {
    if (this.enabled) this.reloadQueued = true;
  }

  /** Once per press of fire (F, the Fire button, right trigger). */
  takeFire(): boolean {
    const f = this.fireQueued;
    this.fireQueued = false;
    return f;
  }

  /** Once per press of reload (R, d-pad left). */
  takeReload(): boolean {
    const r = this.reloadQueued;
    this.reloadQueued = false;
    return r;
  }

  /** Once per press of G: a stone, whether he is down or not. */
  takeThrow(): boolean {
    const d = this.throwQueued;
    this.throwQueued = false;
    return d;
  }

  takeDodge(): boolean {
    const d = this.dodgeQueued;
    this.dodgeQueued = false;
    return d;
  }
}
