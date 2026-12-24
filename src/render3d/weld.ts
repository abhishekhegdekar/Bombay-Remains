import * as THREE from 'three';

/**
 * Joins corners that are the same in every way (place, normal, colour, texture, wind), so the graphics
 * chip works each one out once instead of once per triangle, and holds a third to a half of the memory.
 * The triangles stay in order: a draw range, or the tiers of a street block (farShape.ts), still count
 * the same corners. Looks exactly as before. Changes the geometry in place and gives it back.
 */
export function weld(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  if (geo.index || !pos || pos.count === 0) return geo;
  const list = Object.entries(geo.attributes) as Array<[string, THREE.BufferAttribute]>;
  if (list.some(([, a]) => !(a.array instanceof Float32Array) || a.count !== pos.count || a.array.length !== pos.count * a.itemSize)) return geo;
  const n = pos.count;
  const bits = list.map(([, a]) => new Uint32Array(a.array.buffer, a.array.byteOffset, a.array.length));
  const sizes = list.map(([, a]) => a.itemSize);
  const many = bits.length;

  // An open hash table of the corners kept, at most half full.
  let room = 1024;
  while (room < n * 2) room *= 2;
  const table = new Int32Array(room).fill(-1);
  /** Which corner of the old shape each kept one is. */
  const from = new Uint32Array(n);
  const index = n > 65535 ? new Uint32Array(n) : new Uint16Array(n);
  let kept = 0;
  for (let i = 0; i < n; i++) {
    let h = 0;
    for (let k = 0; k < many; k++) {
      const [b, s] = [bits[k]!, sizes[k]!];
      for (let j = i * s, end = j + s; j < end; j++) h = Math.imul(h ^ b[j]!, 0x5bd1e995) ^ (h >>> 13);
    }
    h ^= h >>> 15;
    let slot = h & (room - 1);
    for (;;) {
      const c = table[slot]!;
      if (c < 0) {
        table[slot] = kept;
        from[kept] = i;
        index[i] = kept++;
        break;
      }
      if (same(bits, sizes, from[c]!, i)) {
        index[i] = c;
        break;
      }
      slot = (slot + 1) & (room - 1);
    }
  }
  for (let k = 0; k < many; k++) {
    const [name, a] = list[k]!;
    const s = a.itemSize;
    const [old, out] = [a.array as Float32Array, new Float32Array(kept * s)];
    for (let i = 0; i < kept; i++) for (let j = 0; j < s; j++) out[i * s + j] = old[from[i]! * s + j]!;
    geo.setAttribute(name, new THREE.BufferAttribute(out, s, a.normalized));
  }
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  return geo;
}

function same(bits: Uint32Array[], sizes: number[], a: number, b: number): boolean {
  for (let k = 0; k < bits.length; k++) {
    const [v, s] = [bits[k]!, sizes[k]!];
    for (let j = 0; j < s; j++) if (v[a * s + j] !== v[b * s + j]) return false;
  }
  return true;
}
