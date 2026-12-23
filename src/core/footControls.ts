/**
 * On-foot controls. Touch: a floating joystick on the left half of the screen and an attack
 * button and a dodge button on the right. Keyboard: WASD or arrow keys to walk, Space, J or K to
 * swing, Shift or L to dodge, X to go low (a tap, or for as long as it is held), G to throw a stone.
 */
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
  /** Raj goes bent low (X, the Sneak button, the right stick pressed). */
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
    this.attackQueued = this.attackHeld = this.padAttack = this.dodgeQueued = this.fireQueued = this.reloadQueued = this.throwQueued = this.low = false;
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

  /** A controller button press. */
  padPress(which: 'attack' | 'dodge' | 'fire' | 'reload'): void {
    if (which === 'attack') this.attackQueued = true;
    else if (which === 'fire') this.fireQueued = true;
    else if (which === 'reload') this.reloadQueued = true;
    else this.dodgeQueued = true;
  }

  /** The fire button (touch) was pressed. */
  pressFire(): void {
    if (this.enabled) this.fireQueued = true;
  }

  /** The reload button (touch) was pressed. */
  pressReload(): void {
    if (this.enabled) this.reloadQueued = true;
  }

  /** Once per press of fire (F, the Fire button, controller Y). */
  takeFire(): boolean {
    const f = this.fireQueued;
    this.fireQueued = false;
    return f;
  }

  /** Once per press of reload (R, controller X while holding the pistol). */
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
