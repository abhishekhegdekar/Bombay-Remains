/**
 * Keeps set dressing from landing on top of itself. A set reserves the ground that has to stay
 * clear (where the SUV parks, where the people stand, where the camera moves), then every parked
 * car, wreck or other big piece asks for room before it is built. A piece that would overlap is
 * slid along its row a step at a time, and dropped if it still does not fit, so a set never shows
 * two cars inside each other. Everything is deterministic: the same set always comes out the same.
 *
 * Footprints are rectangles on the ground, turned like a Three.js object: `yaw` is rotation.y,
 * `hw` the half-width along the object's own x, `hl` the half-length along its own z.
 */
export interface Footprint {
  x: number;
  z: number;
  hw: number;
  hl: number;
  yaw: number;
}

export interface Placed extends Footprint {
  tag: string;
}

/** The four corners of a footprint, as [x, z] pairs. */
export function corners(f: Footprint): Array<[number, number]> {
  const c = Math.cos(f.yaw);
  const s = Math.sin(f.yaw);
  const out: Array<[number, number]> = [];
  for (const [lx, lz] of [[-f.hw, -f.hl], [f.hw, -f.hl], [f.hw, f.hl], [-f.hw, f.hl]] as Array<[number, number]>) {
    // Three.js turns a point about y as x' = x cos + z sin, z' = -x sin + z cos.
    out.push([f.x + lx * c + lz * s, f.z - lx * s + lz * c]);
  }
  return out;
}

/** True when two footprints overlap (separating-axis test on the two rectangles). */
export function overlaps(a: Footprint, b: Footprint): boolean {
  // Quick reject on the bounding circles.
  const ra = Math.hypot(a.hw, a.hl);
  const rb = Math.hypot(b.hw, b.hl);
  if (Math.hypot(a.x - b.x, a.z - b.z) > ra + rb) return false;
  const ca = corners(a);
  const cb = corners(b);
  for (const f of [a, b]) {
    const c = Math.cos(f.yaw);
    const s = Math.sin(f.yaw);
    // The rectangle's own axes in the world: local x and local z.
    for (const [ax, az] of [[c, -s], [s, c]] as Array<[number, number]>) {
      let minA = Infinity;
      let maxA = -Infinity;
      let minB = Infinity;
      let maxB = -Infinity;
      for (const [x, z] of ca) {
        const d = x * ax + z * az;
        minA = Math.min(minA, d);
        maxA = Math.max(maxA, d);
      }
      for (const [x, z] of cb) {
        const d = x * ax + z * az;
        minB = Math.min(minB, d);
        maxB = Math.max(maxB, d);
      }
      if (maxA <= minB || maxB <= minA) return false;
    }
  }
  return true;
}

/** A footprint grown by `m` metres on every side. */
export function grow(f: Footprint, m: number): Footprint {
  return { ...f, hw: f.hw + m, hl: f.hl + m };
}

export class Placer {
  private readonly taken: Placed[] = [];

  /** Ground that must stay clear: nothing placed later may overlap it. */
  reserve(f: Footprint, tag: string): void {
    this.taken.push({ ...f, tag });
  }

  /** Whether a footprint is free of everything reserved or placed so far. */
  fits(f: Footprint): boolean {
    for (const t of this.taken) if (overlaps(f, t)) return false;
    return true;
  }

  /**
   * Finds room for a piece: where it was asked for, or slid along (dx, dz) by up to `steps` steps
   * either way (nearest first). Returns where it went, or null when there was no room.
   * `gap` keeps that much air round the piece, so neighbours don't touch.
   */
  place(f: Footprint, tag: string, slide: { dx: number; dz: number; steps: number } = { dx: 0, dz: 1.5, steps: 4 }, gap = 0.3): Placed | null {
    for (let i = 0; i <= slide.steps * 2; i++) {
      // 0, +1, -1, +2, -2, ...
      const k = i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2);
      const at: Footprint = { ...f, x: f.x + slide.dx * k, z: f.z + slide.dz * k };
      if (this.fits(grow(at, gap))) {
        const p = { ...at, tag };
        this.taken.push(p);
        return p;
      }
    }
    return null;
  }

  /** Everything reserved and placed, for tests and debugging. */
  get all(): readonly Placed[] {
    return this.taken;
  }
}
