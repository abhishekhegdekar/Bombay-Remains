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

/**
 * Turns a grid of points into smooth ground. Each corner carries its rock colour, its snow colour
 * and `lie`, how readily snow settles there; the material decides rock or snow per pixel.
 */
function terrain(pos: Float32Array, nx: number, nz: number, at: (i: number) => { rock: THREE.Color; snow: THREE.Color; lie: number }): THREE.BufferGeometry {
  const count = nx * nz;
  const rock = new Float32Array(count * 3);
  const snow = new Float32Array(count * 3);
  const lie = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const a = at(i);
    a.rock.toArray(rock, i * 3);
    a.snow.toArray(snow, i * 3);
    lie[i] = a.lie;
  }
  const index = new Uint32Array((nx - 1) * (nz - 1) * 6);
  let k = 0;
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i;
      const c = a + nx;
      index.set((i + j) % 2 ? [a, c, a + 1, a + 1, c, c + 1] : [a, c, c + 1, a, c + 1, a + 1], k);
      k += 6;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(rock, 3));
  g.setAttribute('aSnow', new THREE.BufferAttribute(snow, 3));
  g.setAttribute('aLie', new THREE.BufferAttribute(lie, 1));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeVertexNormals();
  return g;
}

/**
 * Snow over rock. Snow lies on what is flat enough to hold it and high enough to stay cold, with a
 * ragged edge; crags and gullies are carved into the light by noise, so a slope a kilometre wide
 * still has detail without the triangles for it.
 */
export function snowMaterial(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aSnow; attribute float aLie; varying vec3 vSnow; varying float vLie; varying vec3 vAt; varying vec3 vUpN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSnow = aSnow; vLie = aLie; vAt = position; vUpN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vSnow; varying float vLie; varying vec3 vAt; varying vec3 vUpN;
float pkHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float pkNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pkHash(i), pkHash(i + vec2(1, 0)), f.x), mix(pkHash(i + vec2(0, 1)), pkHash(i + vec2(1, 1)), f.x), f.y);
}
float pkCrag(vec2 p) {
  float s = 0.0, a = 0.55;
  for (int i = 0; i < 4; i++) { float n = 1.0 - abs(pkNoise(p) * 2.0 - 1.0); s += n * n * a; a *= 0.5; p = p * 2.07 + 17.3; }
  return s;
}`,
      )
      .replace(
        '#include <color_fragment>',
        `// How steep the ground is decides how deep the crags cut: rock faces are rough, snowfields soft.
float pkSteep = 1.0 - clamp(normalize(vUpN).y, 0.0, 1.0);
vec2 pkP = vAt.xz * 0.021 + vAt.y * vec2(0.009, 0.013);
float pkH = pkCrag(pkP);
float pkFine = pkNoise(vAt.xz * 0.35 + vAt.y * 0.2);
float pkLie = vLie + (pkH - 0.5) * 0.5 + (pkFine - 0.5) * 0.12 - smoothstep(0.22, 0.62, pkSteep) * 0.55;
float pkSnow = smoothstep(-0.05, 0.07, pkLie);
diffuseColor.rgb = mix(vColor.rgb * (0.72 + pkH * 0.5 + pkFine * 0.14), vSnow * (0.95 + pkFine * 0.07), pkSnow);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  float e = 1.4;
  float hx = pkCrag((vAt.xz + vec2(e, 0.0)) * 0.021 + vAt.y * vec2(0.009, 0.013)) - pkH;
  float hz = pkCrag((vAt.xz + vec2(0.0, e)) * 0.021 + vAt.y * vec2(0.009, 0.013)) - pkH;
  float cut = mix(12.0, 5.0, pkSnow) * smoothstep(0.02, 0.3, pkSteep);
  normal = normalize(normal - mat3(viewMatrix) * vec3(hx, 0.0, hz) * cut);
}`,
      );
  };
  return m;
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
  const snow = new THREE.Color(o.snow);
  const forest = o.forest ? new THREE.Color(o.forest) : null;
  const line = o.snowLine ?? 0.42;
  const out = { rock: new THREE.Color(), snow, lie: 0 };
  return terrain(pos, nx, nz, (i) => {
    const hk = (pos[i * 3 + 1]! + o.height * 0.06) / o.height;
    // Forest climbs the lower slopes and thins out below the snow.
    const wood = forest ? 1 - THREE.MathUtils.smoothstep(hk, line * 0.45, line * 0.85) : 0;
    out.rock.copy(rock);
    if (forest) out.rock.lerp(forest, wood);
    out.lie = (hk - line) * 2.4 + 0.1;
    return out;
  });
}

/**
 * A ploughed road through snow: packed grey between two ruts, and a soft bank thrown up each side
 * that wanders in height. `along` is the middle of the road.
 */
export function snowRoad(along: THREE.Vector3[], snowC: THREE.ColorRepresentation): THREE.BufferGeometry {
  // Across the road: offset, height, colour (null = loose snow).
  const across: Array<[number, number, string | null]> = [
    [-6.2, -0.1, null], [-5.2, 0.1, null], [-4.5, 0.34, null], [-3.9, 0.42, null], [-3.3, 0.2, null], [-2.9, 0.04, '#aab3be'],
    [-1.36, 0.03, '#9aa2ac'], [-1.26, 0.01, '#6c737e'], [-0.86, 0.01, '#6c737e'], [-0.74, 0.03, '#a2aab4'], [0, 0.04, '#a8b0ba'],
  ];
  const rows = [...across, ...across.slice(0, -1).reverse().map(([d, h, c]): [number, number, string | null] => [-d, h, c])];
  const nx = rows.length;
  const pos = new Float32Array(nx * along.length * 3);
  along.forEach((p, j) => {
    const a = along[Math.max(0, j - 1)]!;
    const b = along[Math.min(along.length - 1, j + 1)]!;
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    // Right to left as the traveller sees it, so the faces look up.
    const rx = (b.z - a.z) / len;
    const rz = -(b.x - a.x) / len;
    rows.forEach(([d, h], i) => {
      const loose = Math.abs(d) > 3;
      const bank = loose ? 0.7 + valueNoise(p.x * 0.3 + Math.sign(d) * 40, p.z * 0.3, 23) * 0.75 : 1;
      const off = d + (loose ? (valueNoise(p.z * 0.4, d, 29) - 0.5) * 0.5 : 0);
      pos.set([p.x + rx * off, h > 0 ? h * bank : h, p.z + rz * off], (j * nx + i) * 3);
    });
  });
  const snow = new THREE.Color(snowC);
  const grey = rows.map(([, , c]) => new THREE.Color(c ?? snowC));
  return terrain(pos, nx, along.length, (i) => {
    const c = rows[i % nx]![2];
    return { rock: grey[i % nx]!, snow, lie: c ? -0.8 : 0.8 };
  });
}

/**
 * Rolling ground, flat near a path (a road) and rising into soft drifts and knolls away from it.
 * `heightAt` is returned too, so trees and rocks can stand on it.
 */
export function rollingField(o: { x: number; z: number; width: number; depth: number; nx: number; nz: number; seed: number; lift: number; flatNear: (x: number, z: number) => number; rock: THREE.ColorRepresentation; snow: THREE.ColorRepresentation }): { geo: THREE.BufferGeometry; heightAt: (x: number, z: number) => number } {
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
  const at = { rock: new THREE.Color(o.rock), snow: new THREE.Color(o.snow), lie: 0.5 };
  return { geo: terrain(pos, o.nx, o.nz, () => at), heightAt };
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
