import * as THREE from 'three';

/**
 * Procedural landforms for the far-off scenes: a snow range with rock faces and ridges, and
 * rolling snow fields. Built as faceted triangle grids with one colour per face (snow on the
 * high and gentle faces, bare rock on the steep ones, dark forest low down), so they read as
 * mountains rather than cones and still draw as part of one merged mesh.
 *
 * Every geometry here carries the attributes GeoBuilder merges (position, normal, color, sway,
 * surf, uv), so it can go in through GeoBuilder.addBuilt.
 */

/** A seeded hash in [0, 1). */
function hash(x: number, y: number, seed: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Smooth value noise in [0, 1). */
export function valueNoise(x: number, y: number, seed = 0): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, seed);
  const b = hash(ix + 1, iy, seed);
  const c = hash(ix, iy + 1, seed);
  const d = hash(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** Ridged multi-octave noise: sharp crests where plain noise would be round hills. */
function ridged(x: number, y: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.55;
  let f = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const n = 1 - Math.abs(valueNoise(x * f, y * f, seed + o * 13) * 2 - 1);
    sum += n * n * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}

/** Turns an indexed grid into a flat-shaded, per-face coloured geometry ready to merge. */
function faceted(pos: Float32Array, nx: number, nz: number, colourOf: (cx: number, cy: number, cz: number, slope: number) => THREE.Color): THREE.BufferGeometry {
  const tris = (nx - 1) * (nz - 1) * 2;
  const p = new Float32Array(tris * 9);
  const n = new Float32Array(tris * 9);
  const c = new Float32Array(tris * 9);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const d = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  let t = 0;
  const put = (i0: number, i1: number, i2: number): void => {
    a.fromArray(pos, i0 * 3);
    b.fromArray(pos, i1 * 3);
    d.fromArray(pos, i2 * 3);
    e1.subVectors(b, a);
    e2.subVectors(d, a);
    const nn = e1.cross(e2).normalize();
    const col = colourOf((a.x + b.x + d.x) / 3, (a.y + b.y + d.y) / 3, (a.z + b.z + d.z) / 3, 1 - Math.abs(nn.y));
    for (const [k, v] of [a, b, d].entries()) {
      p.set([v.x, v.y, v.z], t * 9 + k * 3);
      n.set([nn.x, nn.y, nn.z], t * 9 + k * 3);
      c.set([col.r, col.g, col.b], t * 9 + k * 3);
    }
    t++;
  };
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const i00 = j * nx + i;
      const i10 = i00 + 1;
      const i01 = i00 + nx;
      const i11 = i01 + 1;
      // Alternate the diagonal so the facets don't all lean one way.
      if ((i + j) % 2) {
        put(i00, i01, i10);
        put(i10, i01, i11);
      } else {
        put(i00, i01, i11);
        put(i00, i11, i10);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const count = tris * 3;
  g.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(count), 1));
  g.setAttribute('surf', new THREE.BufferAttribute(new Float32Array(count), 1));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  return g;
}

export interface RangeOpts {
  /** Centre of the row. */
  x: number;
  z: number;
  /** Width across (x) and depth (z) of the row. */
  width: number;
  depth: number;
  /** Height of the tallest summits. */
  height: number;
  seed: number;
  /** Grid resolution across and deep (more for near rows). */
  nx: number;
  nz: number;
  /** Rock and snow colours: far rows are paler and bluer. */
  rock: THREE.ColorRepresentation;
  snow: THREE.ColorRepresentation;
  /** Forest on the lower slopes (null for bare far rows). */
  forest?: THREE.ColorRepresentation | null;
  /** Height above which faces hold snow, as a fraction of `height`. */
  snowLine?: number;
}

/**
 * One row of a mountain range: a handful of summits along x, joined by ridges and saddles, with
 * ridged noise for crags and gullies. The row rises from below the ground in front and falls away
 * behind, so rows can be stacked one behind the other.
 */
export function mountainRange(o: RangeOpts): THREE.BufferGeometry {
  const { nx, nz } = o;
  const pos = new Float32Array(nx * nz * 3);
  // Summits: a few big ones and shoulders, spaced along the row.
  const summits: Array<{ x: number; h: number; w: number }> = [];
  const count = Math.max(3, Math.round(o.width / (o.height * 1.6)));
  for (let i = 0; i < count; i++) {
    const r = hash(i, 1, o.seed);
    summits.push({
      x: -o.width / 2 + (i + 0.5) * (o.width / count) + (hash(i, 2, o.seed) - 0.5) * (o.width / count) * 0.6,
      h: 0.55 + r * 0.45,
      w: o.height * (0.9 + hash(i, 3, o.seed) * 0.8),
    });
  }
  const crest = (lx: number): number => {
    let h = 0.18;
    for (const s of summits) {
      const d = (lx - s.x) / s.w;
      h = Math.max(h, s.h * Math.exp(-d * d * 1.6));
    }
    return h;
  };
  for (let j = 0; j < nz; j++) {
    // Across the row: 0 at the front foot, 1 at the back. The crest line sits a little forward.
    const v = j / (nz - 1);
    for (let i = 0; i < nx; i++) {
      const u = i / (nx - 1);
      const lx = -o.width / 2 + u * o.width;
      const lz = -o.depth / 2 + v * o.depth;
      // The crest wanders forward and back along the row.
      const ridgeAt = 0.42 + (valueNoise(lx / (o.height * 2.2), 3.3, o.seed) - 0.5) * 0.25;
      const across = v < ridgeAt ? v / ridgeAt : (1 - v) / (1 - ridgeAt);
      const shape = Math.pow(Math.max(0, across), 1.35);
      const rough = ridged(lx / (o.height * 0.55), lz / (o.height * 0.55), o.seed, 4);
      let y = o.height * crest(lx) * shape * (0.62 + rough * 0.55);
      // Sink the edges below the ground so nothing floats.
      y -= o.height * 0.06;
      pos.set([o.x + lx, y, o.z + lz], (j * nx + i) * 3);
    }
  }
  const rock = new THREE.Color(o.rock);
  const rockDark = rock.clone().multiplyScalar(0.78);
  const snow = new THREE.Color(o.snow);
  const snowShade = snow.clone().lerp(new THREE.Color('#9fb4cc'), 0.22);
  const forest = o.forest ? new THREE.Color(o.forest) : null;
  const line = o.snowLine ?? 0.42;
  const out = new THREE.Color();
  return faceted(pos, nx, nz, (cx, cy, cz, slope) => {
    const hk = (cy + o.height * 0.06) / o.height;
    const jitter = (valueNoise(cx * 0.05, cz * 0.05, o.seed + 7) - 0.5) * 0.16;
    // Snow clings to the gentler faces above the line; the steepest faces stay bare rock.
    const snowy = hk > line + jitter && slope < 0.78 - (hk - line) * 0.2;
    if (snowy) return out.copy(hash(cx, cz, o.seed) > 0.5 ? snow : snowShade);
    if (forest && hk < line * 0.55 + jitter) return out.copy(forest).multiplyScalar(0.85 + hash(cx, cz, o.seed + 1) * 0.3);
    return out.copy(slope > 0.6 ? rockDark : rock).multiplyScalar(0.9 + hash(cx, cz, o.seed + 2) * 0.2);
  });
}

/**
 * Rolling ground, flat near a path (a road) and rising into soft drifts and knolls away from it.
 * `heightAt` is returned too, so trees and rocks can stand on it.
 */
export function rollingField(o: { x: number; z: number; width: number; depth: number; nx: number; nz: number; seed: number; lift: number; flatNear: (x: number, z: number) => number; colour: (x: number, z: number, y: number, slope: number) => THREE.Color }): { geo: THREE.BufferGeometry; heightAt: (x: number, z: number) => number } {
  const heightAt = (x: number, z: number): number => {
    const d = o.flatNear(x, z);
    const k = Math.min(1, Math.max(0, (d - 7) / 30));
    const n = valueNoise(x / 38, z / 38, o.seed) * 0.7 + valueNoise(x / 13, z / 13, o.seed + 5) * 0.3;
    return (n - 0.25) * o.lift * k * k;
  };
  const pos = new Float32Array(o.nx * o.nz * 3);
  for (let j = 0; j < o.nz; j++) {
    for (let i = 0; i < o.nx; i++) {
      const x = o.x - o.width / 2 + (i / (o.nx - 1)) * o.width;
      const z = o.z - o.depth / 2 + (j / (o.nz - 1)) * o.depth;
      pos.set([x, heightAt(x, z) - 0.06, z], (j * o.nx + i) * 3);
    }
  }
  return { geo: faceted(pos, o.nx, o.nz, (x, y, z, slope) => o.colour(x, z, y, slope)), heightAt };
}

/**
 * Flat ground in soft patches: a grid whose vertex colours drift between the base colour, a darker
 * damp tone and a drier, paler or grassier one, so open ground no longer reads as one painted sheet.
 * Smooth (shared) colours rather than per-face ones, so the patches blend instead of showing facets.
 */
export function patchyGround(o: { x: number; z: number; width: number; depth: number; nx: number; nz: number; y: number; base: THREE.ColorRepresentation; seed: number; surf: number; dry?: THREE.ColorRepresentation; damp?: THREE.ColorRepresentation }): THREE.BufferGeometry {
  const g0 = new THREE.PlaneGeometry(o.width, o.depth, o.nx, o.nz).rotateX(-Math.PI / 2);
  g0.translate(o.x, o.y, o.z);
  const g = g0.toNonIndexed();
  g0.dispose();
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const n = p.count;
  const base = new THREE.Color(o.base);
  const dry = new THREE.Color(o.dry ?? base.clone().lerp(new THREE.Color('#b8a878'), 0.35));
  const damp = new THREE.Color(o.damp ?? base.clone().multiplyScalar(0.72));
  const col = new Float32Array(n * 3);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const a = valueNoise(x / 14, z / 14, o.seed);
    const b = valueNoise(x / 6.5, z / 6.5, o.seed + 9);
    const k = valueNoise(x / 31, z / 31, o.seed + 4);
    c.copy(base);
    if (a > 0.55) c.lerp(dry, Math.min(1, (a - 0.55) * 2.6));
    if (k < 0.38) c.lerp(damp, Math.min(1, (0.38 - k) * 2.4));
    c.multiplyScalar(0.94 + b * 0.12);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('surf', new THREE.BufferAttribute(new Float32Array(n).fill(o.surf), 1));
  return g;
}
