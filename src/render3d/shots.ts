import * as THREE from 'three';

/**
 * Shot grammar for the cut scenes. Before this every scene placed its camera by hand with its own
 * lerps and a single 45° lens, so an aerial over the harbour and a close-up on a face were shot
 * through the same glass, and how long a shot held, how it eased and how much it breathed changed
 * from scene to scene. A scene is now a reel: a list of shots, each one of a few kinds that carry
 * their own lens and handheld feel:
 *
 * - establish: wide, high or far, slow and steady (a drone or a crane): where are we.
 * - track:     alongside or ahead of something moving, holding it in frame.
 * - ots:       over a listener's shoulder at the one speaking or the thing they face.
 * - close:     a face or a pair of hands, long lens, a slow push.
 * - reaction:  a short close on someone taking it in.
 * - insert:    a detail (a key, a bumper, a barrier).
 *
 * Each shot frames itself from u (0..1 through the shot) and its local time, so blocking is timed
 * against the shot, not the scene clock, and a shot can be moved or stretched without retuning it.
 */
export type ShotKind = 'establish' | 'track' | 'ots' | 'close' | 'reaction' | 'insert';

/** Vertical field of view per kind, landscape (degrees). Portrait widens them (portraitFov). */
export const LENS: Record<ShotKind, number> = { establish: 50, track: 42, ots: 34, close: 27, reaction: 30, insert: 32 };

/** How much of the handheld drift each kind keeps: drones are steady, close work breathes. */
export const DRIFT: Record<ShotKind, number> = { establish: 0.35, track: 0.8, ots: 1, close: 1.15, reaction: 1.1, insert: 0.7 };

/** In a narrow frame, how far off centre (radians) an over-the-shoulder listener may sit and still be seen. */
const NARROW_EDGE = 0.27;

/** The shortest a shot may hold before the eye has read it (seconds). */
export const MIN_HOLD = 1.2;

/** A portrait phone sees less across, so every lens opens up, capped short of fisheye. */
export function portraitFov(lens: number): number {
  return Math.min(70, lens * 1.42);
}

export interface CamPose {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  /** Overrides the kind's lens for this frame, degrees. */
  fov?: number;
  /** Set by the caller for a tall, narrow frame (a portrait phone): shots that frame two things side by side tighten up. */
  narrow?: boolean;
}

export interface Shot {
  kind: ShotKind;
  /** Seconds. */
  dur: number;
  /** Frames the camera: u runs 0..1 through the shot, local is seconds into it. */
  frame(u: number, local: number, out: CamPose): void;
  /** A note for the beat this shot carries (dialogue line, sound), for tests and tuning. */
  beat?: string;
}

export interface ReelAt {
  shot: Shot;
  index: number;
  local: number;
  u: number;
  /** True on the first frame of a new shot (not the first of the reel). */
  cut: boolean;
}

/** A sequence of shots played back to back from the reel's start time. */
export class Reel {
  readonly len: number;
  private last = -1;

  constructor(readonly shots: readonly Shot[]) {
    // A flash frame reads as a glitch, not a cut: every shot holds long enough to be seen.
    const short = shots.find((x) => x.dur < MIN_HOLD);
    if (short) throw new Error(`shot "${short.beat ?? short.kind}" holds ${short.dur}s, under ${MIN_HOLD}s`);
    this.len = shots.reduce((s, x) => s + x.dur, 0);
  }

  /** Which shot plays at time t (seconds from the reel's start), clamped to the reel. */
  at(t: number): ReelAt {
    let start = 0;
    let index = this.shots.length - 1;
    for (let i = 0; i < this.shots.length; i++) {
      if (t < start + this.shots[i]!.dur) {
        index = i;
        break;
      }
      if (i < this.shots.length - 1) start += this.shots[i]!.dur;
    }
    const shot = this.shots[index]!;
    const local = Math.max(0, Math.min(shot.dur, t - start));
    const cut = this.last >= 0 && index !== this.last;
    this.last = index;
    return { shot, index, local, u: shot.dur > 0 ? local / shot.dur : 1, cut };
  }

  /** Frames time t into `out`; returns where in the reel it is. */
  frame(t: number, out: CamPose): ReelAt {
    const a = this.at(t);
    out.fov = undefined;
    a.shot.frame(a.u, a.local, out);
    return a;
  }
}

export const ease = (k: number): number => {
  const x = Math.max(0, Math.min(1, k));
  return x * x * (3 - 2 * x);
};

/** Eases in only: a move that starts from rest and is cut on while still moving. */
export const easeIn = (k: number): number => {
  const x = Math.max(0, Math.min(1, k));
  return x * x;
};

/** Eases out only: a move cut into already moving, settling to a hold. */
export const easeOut = (k: number): number => {
  const x = Math.max(0, Math.min(1, k));
  return 1 - (1 - x) * (1 - x);
};

type V3 = THREE.Vector3 | readonly [number, number, number];
const vset = (out: THREE.Vector3, v: V3): THREE.Vector3 => (Array.isArray(v) ? out.set(v[0], v[1], v[2]) : out.copy(v as THREE.Vector3));
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

/**
 * A crane or drone move: the camera eases from one place to another while its aim eases from one
 * point to another. `curve` shapes the move (ease by default).
 */
export function crane(kind: ShotKind, dur: number, from: V3, to: V3, lookFrom: V3, lookTo: V3, curve: (k: number) => number = ease, beat?: string): Shot {
  return {
    kind,
    dur,
    beat,
    frame(u, _l, out) {
      const k = curve(u);
      out.pos.copy(vset(_a, from)).lerp(vset(_b, to), k);
      out.look.copy(vset(_a, lookFrom)).lerp(vset(_b, lookTo), k);
    },
  };
}

/**
 * Over the shoulder: the camera stands behind `listener`'s head and a little to `side` (+1 right of
 * the line from listener to subject, -1 left), and frames `subject` past them, so the listener's
 * shoulder fills one edge of the frame. `back` is how far behind the head, `push` how far it eases
 * in over the shot.
 */
export function overShoulder(dur: number, listener: () => V3, subject: () => V3, opts: { side?: number; back?: number; up?: number; out?: number; push?: number; beat?: string } = {}): Shot {
  const side = opts.side ?? 1;
  const back = opts.back ?? 0.75;
  const up = opts.up ?? 0.12;
  const outw = opts.out ?? 0.38;
  const push = opts.push ?? 0.2;
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  const head = new THREE.Vector3();
  const subj = new THREE.Vector3();
  return {
    kind: 'ots',
    dur,
    beat: opts.beat,
    frame(u, _l, out) {
      vset(head, listener());
      vset(subj, subject());
      fwd.subVectors(subj, head).setY(0).normalize();
      right.set(-fwd.z, 0, fwd.x);
      const b = back - push * ease(u);
      out.pos.copy(head).addScaledVector(fwd, -b).addScaledVector(right, side * outw);
      out.pos.y += up;
      out.look.copy(subj);
      // A narrow frame (portrait) sees only a few degrees either side: swing the aim round towards
      // the listener until their shoulder is back inside the edge of the frame.
      if (out.narrow) {
        const aSubj = Math.atan2(subj.x - out.pos.x, subj.z - out.pos.z);
        const aHead = Math.atan2(head.x - out.pos.x, head.z - out.pos.z);
        let gap = aHead - aSubj;
        gap = Math.atan2(Math.sin(gap), Math.cos(gap));
        const over = Math.abs(gap) - NARROW_EDGE;
        if (over > 0) {
          const turn = Math.sign(gap) * over;
          const dx = subj.x - out.pos.x;
          const dz = subj.z - out.pos.z;
          const c = Math.cos(turn);
          const sn = Math.sin(turn);
          out.look.set(out.pos.x + dx * c + dz * sn, subj.y, out.pos.z - dx * sn + dz * c);
        }
      }
    },
  };
}

/**
 * A close-up on a face (or any point) seen from `dir` (unit, from subject towards camera), at
 * `dist` metres easing in to `dist - push`. A slight rise over the shot keeps it alive.
 */
export function closeUp(kind: 'close' | 'reaction' | 'insert', dur: number, subject: () => V3, dir: V3, dist: number, opts: { push?: number; rise?: number; beat?: string } = {}): Shot {
  const push = opts.push ?? dist * 0.2;
  const rise = opts.rise ?? 0.03;
  const d = new THREE.Vector3();
  const s = new THREE.Vector3();
  return {
    kind,
    dur,
    beat: opts.beat,
    frame(u, _l, out) {
      vset(s, subject());
      vset(d, dir).normalize();
      out.pos.copy(s).addScaledVector(d, dist - push * ease(u));
      out.pos.y += rise * u;
      out.look.copy(s);
    },
  };
}

/**
 * Tracking: the camera holds an offset from a moving subject, easing from one offset to another,
 * and looks at the subject plus `lead` (ahead of it, so it moves into the frame).
 */
export function track(dur: number, subject: () => V3, offFrom: V3, offTo: V3, lead: V3 = [0, 0, 0], beat?: string): Shot {
  const s = new THREE.Vector3();
  const o = new THREE.Vector3();
  return {
    kind: 'track',
    dur,
    beat,
    frame(u, _l, out) {
      vset(s, subject());
      o.copy(vset(_a, offFrom)).lerp(vset(_b, offTo), ease(u));
      out.pos.copy(s).add(o);
      out.look.copy(s).add(vset(_a, lead));
    },
  };
}

/** Any other move, framed by hand but still carrying a kind (lens and drift). */
/** A key of a flight: seconds into the shot, where the camera is and what it looks at. */
export type FlightKey = readonly [at: number, pos: readonly [number, number, number], look: readonly [number, number, number]];

/**
 * One unbroken flight through a run of keys: the camera never stops at one, it only changes its line
 * (cubic Hermite, each key's speed taken from its neighbours), and it settles towards the last.
 */
export function flight(kind: ShotKind, keys: readonly FlightKey[], beat?: string): Shot {
  const dur = keys[keys.length - 1]![0];
  const along = (part: 1 | 2, axis: 0 | 1 | 2, t: number): number => {
    let i = 0;
    while (i < keys.length - 2 && t > keys[i + 1]![0]) i++;
    const v = (k: number): number => keys[k]![part][axis];
    const slope = (k: number): number => {
      const [a, b] = [Math.max(0, k - 1), Math.min(keys.length - 1, k + 1)];
      return ((v(b) - v(a)) / (keys[b]![0] - keys[a]![0])) * (k === keys.length - 1 ? 0.35 : 1);
    };
    const h = keys[i + 1]![0] - keys[i]![0];
    const s = Math.min(1, Math.max(0, (t - keys[i]![0]) / h));
    const s2 = s * s;
    const s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * v(i) + (s3 - 2 * s2 + s) * h * slope(i) + (3 * s2 - 2 * s3) * v(i + 1) + (s3 - s2) * h * slope(i + 1);
  };
  return {
    kind,
    dur,
    beat,
    frame(_u, t, out) {
      out.pos.set(along(1, 0, t), along(1, 1, t), along(1, 2, t));
      out.look.set(along(2, 0, t), along(2, 1, t), along(2, 2, t));
    },
  };
}

export function custom(kind: ShotKind, dur: number, frame: Shot['frame'], beat?: string): Shot {
  return { kind, dur, frame, beat };
}
