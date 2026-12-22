/** Keyboard + touch/mouse input turned into a small queue of game actions. */
export const Action = { Left: 1, Right: 2, Pause: 3, Confirm: 4, Ability: 5 } as const;
export type Action = (typeof Action)[keyof typeof Action];

const QUEUE_SIZE = 16;
const SWIPE_PX = 24;
const TAP_MS = 350;
/** One drag can cross this many lanes, each step past the first needing this much more drag. */
const MAX_SWIPE_STEPS = 2;
const NEXT_STEP = 1.6;
/** Tilt past this many degrees to change lane; come back under the lower one to steer again. */
const TILT_ON = 15;
const TILT_OFF = 6;
/** A steering arrow held down: ms to the second lane, then between lanes. */
const HOLD_FIRST = 380;
const HOLD_NEXT = 300;

type OrientationCtor = { requestPermission?: () => Promise<'granted' | 'denied'> };

/** Sideways tilt in degrees, whichever way the phone is held. Positive leans right. */
export function sideTilt(beta: number, gamma: number, angle: number): number {
  const a = ((angle % 360) + 360) % 360;
  if (a === 90) return beta;
  if (a === 270) return -beta;
  if (a === 180) return -gamma;
  return gamma;
}

export class Input {
  private queue = new Uint8Array(QUEUE_SIZE);
  private head = 0;
  private count = 0;
  private downX = 0;
  private downY = 0;
  private downT = 0;
  private pointerId = -1;
  private swiped = false;
  /** Lanes crossed by the drag in progress. */
  private steps = 0;
  private readonly offs: Array<() => void> = [];
  private gasKey = false;
  private brakeKey = false;
  private gasPedal = false;
  private brakePedal = false;
  /** Steering sensitivity from Settings (0.5 to 1.5): a shorter swipe or a smaller lean steers when it is higher. */
  sensitivity = 1;
  private tiltOff: (() => void) | null = null;
  private tiltArmed = true;
  /** Controller triggers, -1 (full brake) to 1 (full gas), set each frame by the gamepad poll. */
  padThrottle = 0;

  constructor(private readonly surface: HTMLElement) {
    this.on(window, 'keydown', (e) => this.onKey(e as KeyboardEvent));
    this.on(window, 'keyup', (e) => this.onKeyUp(e as KeyboardEvent));
    this.on(window, 'blur', () => (this.gasKey = this.brakeKey = this.gasPedal = this.brakePedal = false));
    this.on(surface, 'pointerdown', (e) => this.onDown(e as PointerEvent));
    this.on(surface, 'pointermove', (e) => this.onMove(e as PointerEvent));
    this.on(surface, 'pointerup', (e) => this.onUp(e as PointerEvent));
    this.on(surface, 'pointercancel', () => (this.pointerId = -1));
  }

  /** Calls fn for each queued action, oldest first, then empties the queue. */
  drain(fn: (a: Action) => void): void {
    while (this.count > 0) {
      const a = this.queue[this.head] as Action;
      this.head = (this.head + 1) % QUEUE_SIZE;
      this.count--;
      fn(a);
    }
  }

  clear(): void {
    this.count = 0;
  }

  /**
   * -1 braking, 0 cruising, +1 accelerating. Brake wins if both are held. Keys and the on-screen
   * pedals are all or nothing; a controller's triggers give anything in between.
   */
  get throttle(): number {
    if (this.brakeKey || this.brakePedal) return -1;
    if (this.padThrottle < 0) return this.padThrottle;
    if (this.gasKey || this.gasPedal) return 1;
    return this.padThrottle;
  }

  /** Turns tilt steering on or off. Resolves false when the phone will not share its motion. */
  async setTilt(on: boolean): Promise<boolean> {
    this.tiltOff?.();
    this.tiltOff = null;
    if (!on) return true;
    if (typeof DeviceOrientationEvent === 'undefined') return false;
    const ctor = DeviceOrientationEvent as unknown as OrientationCtor;
    if (typeof ctor.requestPermission === 'function') {
      try {
        if ((await ctor.requestPermission()) !== 'granted') return false;
      } catch {
        return false;
      }
    }
    const fn = (e: Event): void => {
      const o = e as DeviceOrientationEvent;
      if (o.beta === null || o.gamma === null) return;
      const angle = screen.orientation?.angle ?? 0;
      this.onTilt(sideTilt(o.beta, o.gamma, angle));
    };
    window.addEventListener('deviceorientation', fn);
    this.tiltOff = () => window.removeEventListener('deviceorientation', fn);
    return true;
  }

  /** One lane per lean: steer once past the threshold, then wait for the phone to come back level. */
  onTilt(deg: number): void {
    if (this.tiltArmed && Math.abs(deg) > TILT_ON / this.sensitivity) {
      this.push(deg < 0 ? Action.Left : Action.Right);
      this.tiltArmed = false;
    } else if (!this.tiltArmed && Math.abs(deg) < TILT_OFF / this.sensitivity) {
      this.tiltArmed = true;
    }
  }

  /** Wires an on-screen pedal button: held while a finger or the mouse is on it. */
  bindPedal(el: HTMLElement, which: 'gas' | 'brake'): void {
    const set = (held: boolean): void => {
      if (which === 'gas') this.gasPedal = held;
      else this.brakePedal = held;
      el.classList.toggle('is-held', held);
    };
    this.on(el, 'pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        el.setPointerCapture((e as PointerEvent).pointerId);
      } catch {
        /* ignore */
      }
      set(true);
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) this.on(el, t, () => set(false));
    this.on(el, 'contextmenu', (e) => e.preventDefault());
  }

  /**
   * Wires a steering arrow: a lane at once on the press, and another each time it has been held a while
   * longer. Nothing waits for the finger to lift, as a tap on the road has to.
   */
  bindSteer(el: HTMLElement, a: typeof Action.Left | typeof Action.Right): void {
    let again = 0;
    const stop = (): void => {
      window.clearTimeout(again);
      again = 0;
      el.classList.remove('is-held');
    };
    const step = (wait: number): void => {
      this.push(a);
      again = window.setTimeout(() => step(HOLD_NEXT), wait);
    };
    this.on(el, 'pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      stop();
      el.classList.add('is-held');
      step(HOLD_FIRST);
    });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) this.on(el, t, stop);
    this.on(window, 'blur', stop);
    this.on(el, 'contextmenu', (e) => e.preventDefault());
  }

  /** Wires a button that fires an action on press (the ride's ability). */
  bindButton(el: HTMLElement, a: Action): void {
    this.on(el, 'pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.push(a);
    });
    this.on(el, 'contextmenu', (e) => e.preventDefault());
  }

  private onKeyUp(e: KeyboardEvent): void {
    if (e.code === 'ArrowUp' || e.code === 'KeyW') this.gasKey = false;
    else if (e.code === 'ArrowDown' || e.code === 'KeyS') this.brakeKey = false;
  }

  destroy(): void {
    this.tiltOff?.();
    for (const off of this.offs) off();
    this.offs.length = 0;
  }

  /** Queues an action from another device (a game controller). */
  feed(a: Action): void {
    this.push(a);
  }

  private push(a: Action): void {
    if (this.count >= QUEUE_SIZE) return;
    this.queue[(this.head + this.count) % QUEUE_SIZE] = a;
    this.count++;
  }

  private on(target: EventTarget, type: string, fn: (e: Event) => void): void {
    target.addEventListener(type, fn, { passive: false });
    this.offs.push(() => target.removeEventListener(type, fn));
  }

  private onKey(e: KeyboardEvent): void {
    if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      this.gasKey = true;
      e.preventDefault();
      return;
    }
    if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      this.brakeKey = true;
      e.preventDefault();
      return;
    }
    if (e.repeat) return;
    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA':
        this.push(Action.Left);
        break;
      case 'ArrowRight':
      case 'KeyD':
        this.push(Action.Right);
        break;
      case 'KeyP':
      case 'Escape':
        this.push(Action.Pause);
        break;
      case 'Space':
      case 'Enter':
        this.push(Action.Confirm);
        break;
      case 'KeyE':
      case 'ShiftLeft':
      case 'ShiftRight':
        this.push(Action.Ability);
        break;
      default:
        return;
    }
    e.preventDefault();
  }

  private onDown(e: PointerEvent): void {
    if (this.pointerId !== -1) return;
    this.pointerId = e.pointerId;
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.downT = performance.now();
    this.swiped = false;
    this.steps = 0;
    e.preventDefault();
  }

  private onMove(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId || this.steps >= MAX_SWIPE_STEPS) return;
    const dx = e.clientX - this.downX;
    const dy = e.clientY - this.downY;
    // Keep dragging the same way to cross another lane; the next step needs a longer drag so a
    // single flick never jumps two lanes by accident.
    const need = (SWIPE_PX / this.sensitivity) * (this.steps === 0 ? 1 : NEXT_STEP);
    if (Math.abs(dx) > need && Math.abs(dx) > Math.abs(dy)) {
      this.push(dx < 0 ? Action.Left : Action.Right);
      this.swiped = true;
      this.steps++;
      this.downX = e.clientX;
      this.downY = e.clientY;
    }
  }

  private onUp(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    this.pointerId = -1;
    if (this.swiped) return;
    if (performance.now() - this.downT > TAP_MS) return;
    const rect = this.surface.getBoundingClientRect();
    this.push(e.clientX < rect.left + rect.width / 2 ? Action.Left : Action.Right);
  }
}
