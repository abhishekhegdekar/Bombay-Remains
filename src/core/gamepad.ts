/**
 * Game controller support through the Gamepad API (standard mapping). Poll once a frame; button
 * presses come out as edges so a held button fires once.
 */
export interface PadState {
  /** Left stick, -1..1, with a dead zone; up is +y. */
  x: number;
  y: number;
  /** Buttons pressed this frame (not held from before). */
  pressed: Set<PadButton>;
  /** Buttons held now. */
  held: Set<PadButton>;
  connected: boolean;
}

export type PadButton = 'a' | 'b' | 'x' | 'y' | 'lb' | 'rb' | 'lt' | 'rt' | 'start' | 'select' | 'up' | 'down' | 'left' | 'right';

/** Standard mapping button indexes. */
const INDEX: Record<PadButton, number> = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, select: 8, start: 9, up: 12, down: 13, left: 14, right: 15 };
const DEAD = 0.25;

export interface PadLike {
  buttons: ReadonlyArray<{ pressed: boolean; value: number }>;
  axes: ReadonlyArray<number>;
}

const dead = (v: number): number => (Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD));

export class Gamepad {
  private prev = new Set<PadButton>();
  /** Stick pushed past half way left or right last frame, for lane-change edges. */
  private stickSide = 0;
  /** A stick flick left (-1) or right (1) this frame. */
  flick = 0;

  /** Reads one pad (or none). Pure apart from the edge memory, so tests can pass fake pads. */
  read(pad: PadLike | null): PadState {
    const held = new Set<PadButton>();
    let x = 0;
    let y = 0;
    if (pad) {
      for (const [name, i] of Object.entries(INDEX) as Array<[PadButton, number]>) {
        const b = pad.buttons[i];
        if (b && (b.pressed || b.value > 0.5)) held.add(name);
      }
      x = dead(pad.axes[0] ?? 0);
      y = -dead(pad.axes[1] ?? 0);
    }
    const pressed = new Set<PadButton>();
    for (const b of held) if (!this.prev.has(b)) pressed.add(b);
    this.prev = held;
    const side = x < -0.5 ? -1 : x > 0.5 ? 1 : 0;
    this.flick = side !== 0 && side !== this.stickSide ? side : 0;
    this.stickSide = side;
    return { x, y, pressed, held, connected: !!pad };
  }

  /** The first connected pad in the browser, if any. */
  poll(): PadState {
    const list = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    let pad: PadLike | null = null;
    for (const p of list) if (p && p.connected) {
      pad = p;
      break;
    }
    return this.read(pad);
  }
}
