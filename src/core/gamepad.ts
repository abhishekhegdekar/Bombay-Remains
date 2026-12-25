/**
 * Game controller support through the Gamepad API (standard mapping). Poll once a frame; button
 * presses come out as edges so a held button fires once. Works with Xbox, PlayStation and other
 * controllers the browser maps to the standard layout; the button prompts follow the family.
 */
export interface PadState {
  /** Left stick, -1..1, with a dead zone; up is +y. */
  x: number;
  y: number;
  /** Right stick, -1..1, with a dead zone (looking round on foot). */
  rx: number;
  ry: number;
  /** Analog triggers, 0..1. */
  lt: number;
  rt: number;
  /** Buttons pressed this frame (not held from before). */
  pressed: Set<PadButton>;
  /** Buttons held now. */
  held: Set<PadButton>;
  connected: boolean;
  /** Which kind of controller, from the browser's id string. */
  family: PadFamily;
}

export type PadButton = 'a' | 'b' | 'x' | 'y' | 'lb' | 'rb' | 'lt' | 'rt' | 'start' | 'select' | 'ls' | 'rs' | 'up' | 'down' | 'left' | 'right';
export type PadFamily = 'xbox' | 'playstation';
/** The prompt style chosen in Settings: follow the controller, or force one. */
export type PadGlyphs = 'auto' | PadFamily;

/** Standard mapping button indexes. */
const INDEX: Record<PadButton, number> = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, select: 8, start: 9, ls: 10, rs: 11, up: 12, down: 13, left: 14, right: 15 };
export const DEFAULT_DEAD = 0.25;

/**
 * A PlayStation controller the browser hands over raw (no "standard" mapping: some versions of
 * Firefox and Linux do): the face buttons are in Sony's own order, the sticks' clicks sit two places
 * on, the right stick is on axes 2 and 5 and the d-pad is one more axis.
 */
const SONY: Partial<Record<PadButton, number>> = { x: 0, a: 1, b: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, select: 8, start: 9, ls: 10, rs: 11 };
const RAW_HAT = 9;

/** On-screen names for each button, per controller family. */
export const GLYPHS: Record<PadFamily, Record<PadButton, string>> = {
  xbox: { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', start: 'Menu', select: 'View', ls: 'LS', rs: 'RS', up: '↑', down: '↓', left: '←', right: '→' },
  playstation: { a: '✕', b: '○', x: '□', y: '△', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', start: 'Options', select: 'Create', ls: 'L3', rs: 'R3', up: '↑', down: '↓', left: '←', right: '→' },
};

/** Sony's vendor id and product names, as browsers report them in Gamepad.id. */
export function padFamily(id: string): PadFamily {
  if (/xbox|xinput|045e/i.test(id)) return 'xbox';
  // A DualShock 4 on some systems calls itself just "Wireless Controller".
  return /054c|playstation|dualshock|dualsense|ps[345]\b|^wireless controller/i.test(id) ? 'playstation' : 'xbox';
}

export interface PadLike {
  id?: string;
  /** "standard" when the browser has put the buttons in the usual order, "" when it has not. */
  mapping?: string;
  buttons: ReadonlyArray<{ pressed: boolean; value: number }>;
  axes: ReadonlyArray<number>;
  vibrationActuator?: PadMotor | null;
}

interface PadMotor {
  /** The effects this controller can play, where the browser says ("dual-rumble", "trigger-rumble"). */
  effects?: readonly string[];
  playEffect?: (type: 'dual-rumble' | 'trigger-rumble', params?: { duration?: number; strongMagnitude?: number; weakMagnitude?: number; leftTrigger?: number; rightTrigger?: number }) => Promise<unknown>;
}

/** What a controller can do for the player's hands: motors in the triggers too, motors in the grips, or nothing. */
export type PadMotors = 'triggers' | 'grips' | 'none';

export function deadZone(v: number, dz: number): number {
  return Math.abs(v) < dz ? 0 : (v - Math.sign(v) * dz) / (1 - dz);
}

/** A stick's push for turning the camera: slow and steady near the middle, quick at the edge. */
export function lookCurve(v: number): number {
  return v * (0.35 + 0.65 * Math.abs(v));
}

/** The d-pad as one axis (raw controllers): which way it is pressed. */
function hat(v: number | undefined, out: Set<PadButton>): void {
  if (v === undefined || v < -1.05 || v > 1.05) return;
  // Eight ways from -1 (up), clockwise, in steps of 2/7.
  const k = Math.round(((v + 1) * 7) / 2);
  if (k === 7 || k <= 1) out.add('up');
  if (k >= 1 && k <= 3) out.add('right');
  if (k >= 3 && k <= 5) out.add('down');
  if (k >= 5 && k <= 7) out.add('left');
}

export class Gamepad {
  private prev = new Set<PadButton>();
  /** Stick pushed past half way left or right last frame, for lane-change edges. */
  private stickSide = 0;
  /** The page may not use gamepads (a permissions policy blocked it): stop polling. */
  private blocked = false;
  /** A stick flick left (-1) or right (1) this frame. */
  flick = 0;
  /** Stick dead zone from Settings (0.1 to 0.45). */
  dead = DEFAULT_DEAD;
  private pad: PadLike | null = null;

  /** Reads one pad (or none). Pure apart from the edge memory, so tests can pass fake pads. */
  read(pad: PadLike | null): PadState {
    this.pad = pad;
    const held = new Set<PadButton>();
    let x = 0;
    let y = 0;
    let lt = 0;
    let rt = 0;
    let rx = 0;
    let ry = 0;
    if (pad) {
      const raw = pad.mapping === '' && pad.axes.length > 5 && padFamily(pad.id ?? '') === 'playstation';
      for (const [name, i] of Object.entries(raw ? SONY : INDEX) as Array<[PadButton, number]>) {
        const b = pad.buttons[i];
        if (b && (b.pressed || b.value > 0.5)) held.add(name);
      }
      if (raw) hat(pad.axes[RAW_HAT], held);
      x = deadZone(pad.axes[0] ?? 0, this.dead);
      y = -deadZone(pad.axes[1] ?? 0, this.dead);
      rx = deadZone(pad.axes[2] ?? 0, this.dead);
      ry = -deadZone(pad.axes[raw ? 5 : 3] ?? 0, this.dead);
      const trig = (i: number): number => {
        const b = pad.buttons[i];
        if (!b) return 0;
        // Some pads report triggers as digital only: pressed with value 0.
        const v = b.value > 0 ? b.value : b.pressed ? 1 : 0;
        return v < 0.06 ? 0 : Math.min(1, v);
      };
      lt = trig(INDEX.lt);
      rt = trig(INDEX.rt);
    }
    const pressed = new Set<PadButton>();
    for (const b of held) if (!this.prev.has(b)) pressed.add(b);
    this.prev = held;
    const side = x < -0.5 ? -1 : x > 0.5 ? 1 : 0;
    this.flick = side !== 0 && side !== this.stickSide ? side : 0;
    this.stickSide = side;
    return { x, y, rx, ry, lt, rt, pressed, held, connected: !!pad, family: padFamily(pad?.id ?? '') };
  }

  /** The first connected pad in the browser, if any. */
  poll(): PadState {
    let list: ReturnType<Navigator["getGamepads"]> = [];
    if (!this.blocked && typeof navigator !== 'undefined' && navigator.getGamepads) {
      try {
        list = navigator.getGamepads();
      } catch {
        // A page embedded without the "gamepad" permission (some previews and file viewers) throws
        // a SecurityError here. Play on with touch and keys, and stop asking.
        this.blocked = true;
      }
    }
    let pad: PadLike | null = null;
    for (const p of list) if (p && p.connected) {
      pad = p;
      break;
    }
    return this.read(pad);
  }

  /** Another way to a pad's motors where the page has none: the Android app's. */
  motorsElsewhere: { canRumble(): boolean; rumble(ms: number, strong: number, weak: number): boolean } | null = null;
  private asked: string | null = null;
  private answered = false;

  /** Asked once for each pad. */
  private ownMotors(): boolean {
    if (!this.motorsElsewhere || !this.pad) return false;
    const id = this.pad.id ?? '';
    if (id !== this.asked) {
      this.asked = id;
      this.answered = this.motorsElsewhere.canRumble();
    }
    return this.answered;
  }

  /** What the connected pad's motors can do, as far as the browser says. */
  get motors(): PadMotors {
    const act = this.pad?.vibrationActuator;
    if (!act?.playEffect) return this.ownMotors() ? 'grips' : 'none';
    return act.effects?.includes('trigger-rumble') ? 'triggers' : 'grips';
  }

  /**
   * Rumbles the pad, if it can: `strong` drives the heavy motor (crashes), `weak` the light one
   * (bumps), `lt` and `rt` the motors in the triggers where there are any. A new rumble replaces the
   * one before. Returns false when the pad or the browser has no rumble.
   */
  rumble(ms: number, strong: number, weak: number, lt = 0, rt = 0): boolean {
    const act = this.pad?.vibrationActuator;
    if (!act?.playEffect) return this.ownMotors() && this.motorsElsewhere!.rumble(ms, strong, weak);
    const cap = (v: number): number => Math.min(1, Math.max(0, v));
    try {
      const both = { duration: ms, strongMagnitude: cap(strong), weakMagnitude: cap(weak) };
      const done = this.motors === 'triggers' ? act.playEffect('trigger-rumble', { ...both, leftTrigger: cap(lt), rightTrigger: cap(rt) }) : act.playEffect('dual-rumble', both);
      void done.catch(() => undefined);
      return true;
    } catch {
      return false;
    }
  }
}

/** -1..1 throttle from the triggers (and A/B held as full gas and brake). Brake wins. */
export function padThrottle(p: PadState): number {
  const brake = Math.max(p.lt, p.held.has('b') ? 1 : 0);
  const gas = Math.max(p.rt, p.held.has('a') ? 1 : 0);
  if (brake > 0) return -brake;
  return gas;
}
