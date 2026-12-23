import * as THREE from 'three';

/** A cheap repeatable hash of a grid spot, 0..1. */
export function hash2(x: number, y: number): number {
  const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/** Smooth value noise, 0..1. */
function noise2(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/**
 * Open ground as one gently coloured sheet instead of tiles: the palette blends in soft patches,
 * with an optional `worn` colour for trodden or rocky ground. Centred on the origin, `w` by `d`.
 */
export function noiseGround(w: number, d: number, palette: string[], worn: string | null): THREE.BufferGeometry {
  const nx = Math.max(2, Math.round(w / 1.2));
  const nz = Math.max(2, Math.round(d / 1.2));
  const g = new THREE.PlaneGeometry(w, d, nx, nz);
  g.rotateX(-Math.PI / 2);
  g.translate(0, -0.02, 0);
  const pos = g.getAttribute('position');
  const cols = palette.map((c) => new THREE.Color(c));
  const wc = worn ? new THREE.Color(worn) : null;
  const out = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const n = noise2(x * 0.18, z * 0.18) * 0.7 + noise2(x * 0.6 + 9, z * 0.6 + 3) * 0.3;
    const t = n * (cols.length - 1);
    const k = Math.min(cols.length - 2, Math.floor(t));
    c.copy(cols[k]!).lerp(cols[k + 1]!, t - k);
    if (wc) c.lerp(wc, Math.max(0, noise2(x * 0.25 + 40, z * 0.25) - 0.55) * 1.6);
    out[i * 3] = c.r;
    out[i * 3 + 1] = c.g;
    out[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  const flat = g.toNonIndexed();
  g.dispose();
  flat.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(flat.getAttribute('position').count), 1));
  return flat;
}
