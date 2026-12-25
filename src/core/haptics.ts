/**
 * What the player feels. Every moment in the game that should be felt has a name here and one
 * definition: how the controller's motors move for it, and how a phone buzzes. The game says
 * `play('crash')`; this decides what the hardware does about it.
 *
 * Rules that keep it good rather than annoying:
 * - One thing at a time. A small bump never cuts a crash short; a bigger or equal one takes over.
 * - The device in the player's hands: the controller while one is being played with and can rumble,
 *   otherwise the phone.
 * - A web page can't set how hard a phone's motor turns, only for how long, so Light shortens the
 *   pulses and leaves the smallest out.
 *
 * iPhones: Safari has no vibration for web pages. Up to iOS 26.4 a switch flipped from code gives one
 * light tick, so there every effect is a tick; later versions give nothing.
 */

export type Strength = 'off' | 'light' | 'strong';
export const STRENGTHS: readonly Strength[] = ['off', 'light', 'strong'];

/** One push of a controller's motors: when (ms from the start), how long, the heavy and light motor, the triggers. */
export interface Pulse {
  at?: number;
  ms: number;
  strong: number;
  weak: number;
  lt?: number;
  rt?: number;
}

export interface Feeling {
  pad: readonly Pulse[];
  /** Milliseconds on, off, on, … Empty: not worth a phone's motor. */
  phone: readonly number[];
  /** 0 a tick, 1 a touch, 2 a blow, 3 the big ones. A higher one is never cut off by a lower one. */
  rank: 0 | 1 | 2 | 3;
}

export const FEELINGS = {
  // Menus.
  move: { pad: [{ ms: 30, strong: 0, weak: 0.12 }], phone: [], rank: 0 },
  choose: { pad: [{ ms: 45, strong: 0.05, weak: 0.3 }], phone: [10], rank: 0 },
  count: { pad: [{ ms: 60, strong: 0.1, weak: 0.3 }], phone: [14], rank: 1 },
  go: { pad: [{ ms: 140, strong: 0.35, weak: 0.6 }], phone: [35], rank: 1 },
  // On the road.
  lane: { pad: [{ ms: 40, strong: 0, weak: 0.14 }], phone: [7], rank: 0 },
  coin: { pad: [{ ms: 28, strong: 0, weak: 0.1 }], phone: [], rank: 0 },
  nearMiss: { pad: [{ ms: 70, strong: 0, weak: 0.42 }], phone: [14], rank: 1 },
  bump: { pad: [{ ms: 90, strong: 0.5, weak: 0.25 }, { at: 100, ms: 60, strong: 0.2, weak: 0.15 }], phone: [26], rank: 1 },
  scrape: { pad: [{ ms: 280, strong: 0.12, weak: 0.7 }], phone: [14, 16, 14, 16, 14, 16, 10], rank: 1 },
  ram: { pad: [{ ms: 130, strong: 0.75, weak: 0.3, rt: 0.35 }], phone: [32], rank: 2 },
  hit: { pad: [{ ms: 170, strong: 0.85, weak: 0.5 }, { at: 180, ms: 90, strong: 0.3, weak: 0.2 }], phone: [55], rank: 2 },
  crash: { pad: [{ ms: 340, strong: 1, weak: 1, lt: 0.6, rt: 0.6 }, { at: 350, ms: 160, strong: 0.55, weak: 0.4 }, { at: 560, ms: 120, strong: 0.25, weak: 0.15 }], phone: [150, 50, 60, 50, 30], rank: 3 },
  ability: { pad: [{ ms: 60, strong: 0.1, weak: 0.4 }, { at: 70, ms: 140, strong: 0.55, weak: 0.35 }], phone: [12, 30, 34], rank: 1 },
  ready: { pad: [{ ms: 40, strong: 0, weak: 0.25 }], phone: [], rank: 0 },
  shield: { pad: [{ ms: 90, strong: 0.2, weak: 0.9 }, { at: 100, ms: 160, strong: 0.5, weak: 0.2 }], phone: [20, 20, 40], rank: 2 },
  prize: { pad: [{ ms: 45, strong: 0, weak: 0.3 }, { at: 90, ms: 80, strong: 0.1, weak: 0.6 }], phone: [12, 50, 24], rank: 1 },
  gun: { pad: [{ ms: 40, strong: 0.12, weak: 0.22, rt: 0.25 }], phone: [], rank: 0 },
  grabbed: { pad: [{ ms: 120, strong: 0.6, weak: 0.2 }, { at: 200, ms: 90, strong: 0.35, weak: 0.2 }], phone: [34, 70, 22], rank: 2 },
  broken: { pad: [{ ms: 90, strong: 0.4, weak: 1 }, { at: 110, ms: 260, strong: 0.7, weak: 0.2 }], phone: [30, 20, 70], rank: 2 },
  // On foot.
  swing: { pad: [{ ms: 55, strong: 0, weak: 0.22 }], phone: [], rank: 0 },
  strike: { pad: [{ ms: 80, strong: 0.5, weak: 0.4 }], phone: [20], rank: 1 },
  heavy: { pad: [{ ms: 120, strong: 0.9, weak: 0.6 }, { at: 130, ms: 60, strong: 0.25, weak: 0.1 }], phone: [38], rank: 2 },
  dodge: { pad: [{ ms: 70, strong: 0.05, weak: 0.3 }], phone: [10], rank: 0 },
  shot: { pad: [{ ms: 90, strong: 0.7, weak: 0.9, rt: 1 }], phone: [36], rank: 2 },
  dry: { pad: [{ ms: 24, strong: 0, weak: 0.3, rt: 0.35 }], phone: [8], rank: 1 },
  reload: { pad: [{ ms: 35, strong: 0.05, weak: 0.4 }, { at: 700, ms: 35, strong: 0.05, weak: 0.3 }, { at: 1420, ms: 60, strong: 0.35, weak: 0.6 }], phone: [10, 690, 10, 700, 18], rank: 1 },
  hurt: { pad: [{ ms: 200, strong: 1, weak: 0.6 }, { at: 230, ms: 120, strong: 0.4, weak: 0.1 }], phone: [65, 40, 30], rank: 3 },
  found: { pad: [{ ms: 45, strong: 0, weak: 0.25 }], phone: [10], rank: 0 },
  // The hunt: a blow nobody heard, one that slid off, a stone let go, one of them about to come, and petrol.
  silent: { pad: [{ ms: 60, strong: 0.45, weak: 0 }, { at: 90, ms: 40, strong: 0.15, weak: 0 }], phone: [16], rank: 1 },
  glance: { pad: [{ ms: 45, strong: 0.1, weak: 0.85 }, { at: 60, ms: 90, strong: 0, weak: 0.35 }], phone: [9, 20, 9], rank: 1 },
  toss: { pad: [{ ms: 40, strong: 0, weak: 0.2 }], phone: [8], rank: 0 },
  charge: { pad: [{ ms: 260, strong: 0.25, weak: 0.1 }, { at: 280, ms: 260, strong: 0.45, weak: 0.15 }, { at: 560, ms: 240, strong: 0.7, weak: 0.25 }], phone: [20, 90, 26, 80, 34, 60, 44], rank: 1 },
  burst: { pad: [{ ms: 420, strong: 1, weak: 1, lt: 0.7, rt: 0.7 }, { at: 430, ms: 380, strong: 0.5, weak: 0.2 }], phone: [130, 40, 80, 40, 40], rank: 3 },
  shriek: { pad: [{ ms: 120, strong: 0, weak: 0.3 }, { at: 130, ms: 160, strong: 0.05, weak: 0.55 }, { at: 300, ms: 260, strong: 0.1, weak: 0.35 }], phone: [12, 18, 12, 18, 12, 18, 12, 18, 12], rank: 1 },
  // Missions on foot: hands on a job, a load picked up and set down, a bell, the lights going.
  work: { pad: [{ ms: 45, strong: 0.16, weak: 0.3 }], phone: [9], rank: 0 },
  lift: { pad: [{ ms: 160, strong: 0.3, weak: 0.1 }], phone: [18], rank: 1 },
  setDown: { pad: [{ ms: 110, strong: 0.6, weak: 0.2 }], phone: [28], rank: 1 },
  bell: { pad: [{ ms: 90, strong: 0.7, weak: 0.5 }, { at: 100, ms: 620, strong: 0.08, weak: 0.35 }], phone: [40, 40, 14, 40, 10], rank: 1 },
  heart: { pad: [{ ms: 70, strong: 0.42, weak: 0 }, { at: 190, ms: 60, strong: 0.24, weak: 0 }], phone: [16, 150, 10], rank: 0 },
  // The story.
  phone: { pad: [{ ms: 420, strong: 0, weak: 0.75 }, { at: 620, ms: 420, strong: 0, weak: 0.75 }], phone: [420, 200, 420], rank: 2 },
  engine: { pad: [{ ms: 90, strong: 0.3, weak: 0.2 }, { at: 150, ms: 90, strong: 0.3, weak: 0.2 }, { at: 310, ms: 90, strong: 0.28, weak: 0.18 }, { at: 480, ms: 90, strong: 0.25, weak: 0.15 }, { at: 660, ms: 100, strong: 0.2, weak: 0.1 }], phone: [18, 130, 18, 130, 18, 140, 16], rank: 1 },
  catch: { pad: [{ ms: 600, strong: 0.25, weak: 0.15 }, { at: 720, ms: 420, strong: 0.65, weak: 0.4 }], phone: [14, 110, 14, 110, 14, 110, 14, 110, 90], rank: 2 },
  rumble: { pad: [{ ms: 700, strong: 0.8, weak: 0.3 }, { at: 700, ms: 700, strong: 0.55, weak: 0.2 }, { at: 1400, ms: 600, strong: 0.25, weak: 0.1 }], phone: [120, 30, 100, 40, 80, 60, 50, 80, 30], rank: 2 },
  rotor: { pad: Array.from({ length: 14 }, (_, i) => ({ at: i * 220, ms: 60, strong: 0.3 * Math.sin(((i + 1) / 15) * Math.PI), weak: 0 })), phone: [], rank: 0 },
  thunder: { pad: [{ at: 0, ms: 260, strong: 0.7, weak: 0.25 }, { at: 270, ms: 700, strong: 0.35, weak: 0.1 }], phone: [50, 40, 90, 60, 40], rank: 1 },
} as const satisfies Record<string, Feeling>;

export type FeelingName = keyof typeof FEELINGS;

/** What a set piece or a cut scene's sound feels like (see Sfx.setPiece). */
export const PIECE_FEELINGS: Readonly<Record<string, FeelingName | undefined>> = {
  crash: 'crash', slam: 'hit', starter: 'engine', ignite: 'catch', helicopter: 'rotor', quake: 'rumble', blaze: 'rumble',
  shriek: 'shriek', 'gate-slam': 'hit', 'gate-roll': 'rumble', generator: 'engine', powerdown: 'thunder', horn: 'thunder', brake: 'bump', squeal: 'scrape', floods: 'go', 'radio-in': 'found', zip: 'scrape', phones: 'phone',
  bump: 'hit', shipgroan: 'rumble', shutter: 'hit', lamplit: 'go', howl: 'rotor', wolfwake: 'thunder', wolfready: 'found',
  winch: 'engine', cabinbump: 'bump', strand: 'broken', wirepart: 'crash', intocloud: 'thunder',
};

/** How much of a pulse each strength lets through on a controller. */
const PAD_LEVEL: Record<Strength, number> = { off: 0, light: 0.5, strong: 1 };

/** A phone pattern at a strength: Light halves the time the motor turns (never below what can be felt) and keeps the rhythm. */
export function phonePattern(on: readonly number[], strength: Strength, k = 1): number[] {
  if (strength === 'off' || !on.length) return [];
  const f = (strength === 'light' ? 0.5 : 1) * k;
  return on.map((ms, i) => (i % 2 ? ms : Math.max(6, Math.round(ms * f))));
}

const lengthOf = (f: Feeling): number => Math.max(...f.pad.map((p) => (p.at ?? 0) + p.ms));

/** The hardware, so tests can stand in for it. */
export interface HapticsOut {
  /** Moves the controller's motors; false when it can't. */
  rumble(p: Pulse): boolean;
  /** True while a controller that can rumble is what the player is playing with. */
  padReady(): boolean;
  /** Buzzes the phone; false when it can't. */
  vibrate(pattern: number[]): boolean;
}

export class Haptics {
  phone: Strength = 'strong';
  pad: Strength = 'strong';
  /** What is playing: its rank, and when it ends. */
  private rank = 0;
  private until = 0;
  /** Pulses still to come on the controller, with the time each is due. */
  private readonly due: Array<{ t: number; p: Pulse }> = [];
  private now = 0;
  private humT = 0;

  constructor(private readonly out: HapticsOut) {}

  /** `k` turns a feeling down (0 to 1), for something further off or softer. */
  play(name: FeelingName, k = 1): void {
    const f: Feeling = FEELINGS[name];
    if (this.now < this.until && f.rank < this.rank) return;
    if (this.out.padReady()) {
      const level = PAD_LEVEL[this.pad] * Math.min(1, Math.max(0, k));
      if (level <= 0) return;
      this.due.length = 0;
      for (const p of f.pad) this.due.push({ t: this.now + (p.at ?? 0), p: { ms: p.ms, strong: p.strong * level, weak: p.weak * level, lt: (p.lt ?? 0) * level, rt: (p.rt ?? 0) * level } });
      this.hold(f);
      this.flush();
      return;
    }
    // The smallest ticks are for the strong setting only.
    if (this.phone === 'off' || !f.phone.length || (this.phone === 'light' && f.rank === 0)) return;
    if (this.out.vibrate(phonePattern(f.phone, this.phone, Math.min(1, Math.max(0.4, k))))) this.hold(f);
  }

  private hold(f: Feeling): void {
    this.rank = f.rank;
    this.until = this.now + lengthOf(f);
  }

  /**
   * A steady feel under everything else, set anew every frame while it lasts: the brakes under the
   * left trigger, the engine under the right, the dead dragging at the doors. Controllers only.
   */
  hum(strong: number, weak: number, lt = 0, rt = 0): void {
    if (this.now < this.until || this.now < this.humT || this.pad === 'off' || !this.out.padReady()) return;
    if (Math.max(strong, weak, lt, rt) < 0.02) return;
    const k = PAD_LEVEL[this.pad];
    // Each lasts a little past the next, so they run together.
    this.out.rumble({ ms: 150, strong: strong * k, weak: weak * k, lt: lt * k, rt: rt * k });
    this.humT = this.now + 110;
  }

  /** Once a frame, with the time in ms: sends the pulses that have come due. */
  step(now: number): void {
    this.now = now;
    this.flush();
  }

  private flush(): void {
    while (this.due.length && this.due[0]!.t <= this.now) {
      const { t, p } = this.due.shift()!;
      // (One missed altogether, behind a long frame, is left out.)
      if (t + p.ms > this.now) this.out.rumble(p);
    }
  }

  /** Stops everything now (paused, a menu opened, the window left). */
  stop(): void {
    this.due.length = 0;
    if (this.now < this.until) {
      if (this.out.padReady()) this.out.rumble({ ms: 1, strong: 0, weak: 0 });
      else this.out.vibrate([0]);
    }
    this.rank = 0;
    this.until = 0;
  }
}

export type PhoneMotor = 'full' | 'tick' | 'none';

/** What this device's browser lets a page do with its motor. */
export function phoneMotor(nav: { vibrate?: unknown; userAgent?: string } | undefined): PhoneMotor {
  if (!nav) return 'none';
  // iPads have no motor at all. (An iPad calls itself a Mac, so it lands in 'none' below.)
  // (In our own app the iPhone's motor is open to the game: see apple/App/bridge.js.)
  if (/iPhone|iPod/.test(nav.userAgent ?? '')) return typeof nav.vibrate === 'function' ? 'full' : 'tick';
  return typeof nav.vibrate === 'function' && /Android|Mobile/i.test(nav.userAgent ?? '') ? 'full' : 'none';
}

/** The iPhone's tick: a switch out of sight, flipped from code. */
export function switchTick(doc: Document): () => boolean {
  let label: HTMLLabelElement | null = null;
  let last = 0;
  return () => {
    if (!label) {
      label = doc.createElement('label');
      label.setAttribute('aria-hidden', 'true');
      label.style.display = 'none';
      const box = doc.createElement('input');
      box.type = 'checkbox';
      box.setAttribute('switch', '');
      box.tabIndex = -1;
      label.append(box);
      doc.body.append(label);
    }
    const now = Date.now();
    if (now - last < 70) return true;
    last = now;
    label.click();
    return true;
  };
}
