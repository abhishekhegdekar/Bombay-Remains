import * as THREE from 'three';

/** Lighter (`k` over 1) or darker. */
export function shadeHex(hex: string, k: number): string {
  const c = new THREE.Color(hex);
  c.r = Math.min(1, c.r * k);
  c.g = Math.min(1, c.g * k);
  c.b = Math.min(1, c.b * k);
  return `#${c.getHexString()}`;
}

/** Blends two colours: `k` 0 is all `a`, 1 is all `b`. */
export function mixHex(a: string, b: string, k: number): string {
  return `#${new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString()}`;
}
