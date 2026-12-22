import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WEAPON_ATLAS, WEAPON_MESH, WEAPON_Q } from './weaponData';

/**
 * What Raj carries. The machete, the fire axe and the pistol are Poly Haven models (CC0), baked by
 * tools/bake-weapons.mjs. The cricket bat is the game's own shape (nobody in Mumbai grabs a
 * baseball bat), with the photographed wood and grip of the same set.
 *
 * All four share one small picture. Each is held at the origin and points along +z, its edge or
 * face towards -x. Vertex colours tint the picture; steel is told from wood by its grey (finish.ts).
 */

export type WeaponModel = 'bat' | 'machete' | 'axe' | 'pistol';

const buf = (s: string): ArrayBuffer => {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
};

/** Tints a baked model by where a vertex is. */
type Tint = (x: number, y: number, z: number, uv: [number, number]) => readonly [number, number, number];

function baked(id: keyof typeof WEAPON_MESH, tint: Tint): THREE.BufferGeometry {
  const src = WEAPON_MESH[id];
  const p = Float32Array.from(new Int16Array(buf(src.pos)), (v) => v / WEAPON_Q);
  const uv = Float32Array.from(new Uint16Array(buf(src.uv)), (v) => v / 65535);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(new Int8Array(buf(src.nor)), (v) => v / 127), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const n = p.length / 3;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set(tint(p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!, [uv[i * 2]!, uv[i * 2 + 1]!]), i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf(src.index)), 1));
  return g;
}

/** Straight-grained pale wood on the axe's haft, and the dark cloth tape of the bat's grip. */
const WOOD: [number, number, number, number] = [0.512, 0.27, 0.1, 0.2];
const TAPE: [number, number, number, number] = [0.012, 0.532, 0.1, 0.03];

/** The white corner of the picture, for parts that are only painted. */
const PLAIN: [number, number, number, number] = [0.004, 0.004, 0, 0];

/** A cricket bat: a cane handle in worn tape, spliced into a willow blade with a ridged back. */
function cricketBat(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  /** Lays a cell of the picture along the part: v runs down its length, u across it. */
  const lay = (g: THREE.BufferGeometry, cell: readonly [number, number, number, number], tint: string, lift = 1): void => {
    const q = g.index ? g.toNonIndexed() : g;
    q.computeBoundingBox();
    const { min, max } = q.boundingBox!;
    const P = q.getAttribute('position');
    const N = q.getAttribute('normal');
    const uv = new Float32Array(P.count * 2);
    const c = new THREE.Color(tint).multiplyScalar(lift);
    const col = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      const side = Math.abs(N.getX(i)) > Math.abs(N.getY(i));
      const across = side ? (P.getY(i) - min.y) / (max.y - min.y || 1) : (P.getX(i) - min.x) / (max.x - min.x || 1);
      uv[i * 2] = cell[0] + across * cell[2];
      uv[i * 2 + 1] = cell[1] + ((P.getZ(i) - min.z) / (max.z - min.z || 1)) * cell[3];
      c.toArray(col, i * 3);
    }
    q.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    q.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(q);
  };
  // The blade, turned as rings along its length: a flat face at -x, a spine down the back that is
  // thickest a third of the way up from the toe, rounded shoulders and toe.
  const ring = 14;
  const rows = 18;
  const z0 = 0.17;
  const len = 0.58;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    const sh = Math.min(1, Math.sqrt(Math.min(1, t / 0.1)) * 0.72 + 0.28);
    const toe = t > 0.95 ? 1 - ((t - 0.95) / 0.05) ** 2 * 0.22 : 1;
    const w = 0.054 * sh * toe;
    const spine = 0.012 + 0.024 * Math.exp(-(((t - 0.64) / 0.3) ** 2)) + 0.01 * (1 - t);
    for (let k = 0; k <= ring; k++) {
      // From one edge across the face and back over the spine.
      const a = (k / ring) * Math.PI * 2;
      const y = Math.cos(a) * w;
      const s = Math.sin(a);
      const x = s > 0 ? -0.011 * Math.min(1, s * 3) : Math.max(0, 1 - Math.abs(y) / w) * spine + 0.008 * Math.min(1, -s * 3);
      pos.push(x, y, z0 + t * len);
    }
  }
  for (let r = 0; r < rows; r++) for (let k = 0; k < ring; k++) {
    const a = r * (ring + 1) + k;
    const c = a + ring + 1;
    idx.push(a, a + 1, c, a + 1, c + 1, c);
  }
  // The toe, closed.
  const last = rows * (ring + 1);
  const mid = pos.length / 3;
  pos.push(0.004, 0, z0 + len + 0.004);
  for (let k = 0; k < ring; k++) idx.push(last + k, last + k + 1, mid);
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  blade.setIndex(idx);
  blade.computeVertexNormals();
  lay(blade, WOOD, '#ffeed2', 1.9);
  // Handle: cane running down into the splice, taped where the hands go.
  lay(new THREE.CylinderGeometry(0.018, 0.017, 0.2, 10).rotateX(Math.PI / 2).translate(0, 0, 0.12), WOOD, '#d8b68a');
  lay(new THREE.CylinderGeometry(0.022, 0.023, 0.27, 12).rotateX(Math.PI / 2), TAPE, '#ffffff');
  for (let i = 0; i < 7; i++) lay(new THREE.TorusGeometry(0.0222, 0.0022, 4, 12).rotateX(0.12).translate(0, 0, -0.115 + i * 0.038), TAPE, '#c8c0b8');
  lay(new THREE.SphereGeometry(0.0235, 12, 6).scale(1, 1, 0.55).translate(0, 0, -0.135), TAPE, '#d8d0c8');
  // String round the blade where it has split, and the ghost of a maker's sticker.
  for (const z of [0.6, 0.607, 0.614]) lay(new THREE.TorusGeometry(0.05, 0.0022, 4, 18).scale(0.44, 1.12, 1).translate(0.008, 0, z), PLAIN, '#d9d2c2');
  lay(new THREE.BoxGeometry(0.0012, 0.066, 0.1).translate(-0.0118, 0, z0 + 0.13), PLAIN, '#2b4a7c');
  lay(new THREE.BoxGeometry(0.0014, 0.05, 0.018).translate(-0.0119, 0, z0 + 0.105), PLAIN, '#e2dccb');
  const whole = mergeGeometries(parts)!;
  for (const g of parts) g.dispose();
  return whole;
}

export function weaponModel(id: WeaponModel): THREE.BufferGeometry {
  switch (id) {
    case 'bat':
      return cricketBat();
    case 'machete':
      // A ground edge, brighter than the flat of the blade.
      return baked('machete', (x, _y, z) => (z > 0.12 && x < -0.018 ? [1.7, 1.75, 1.8] : z > 0.09 ? [1.15, 1.18, 1.22] : [0.9, 0.8, 0.74]));
    case 'axe':
      return baked('wooden_axe_02', (x, _y, z) => {
        if (z < 0.6 || (x > -0.036 && z < 0.63)) return [1, 0.93, 0.84];
        // Red paint over the head, worn off towards the edge.
        const edge = THREE.MathUtils.smoothstep(-x, 0.15, 0.185);
        return [2.1 + edge * 0.3, 0.42 + edge * 1.95, 0.34 + edge * 2.1];
      });
    default:
      return baked('service_pistol', () => [1, 1, 1]);
  }
}

let atlas: THREE.Texture | null = null;
/** Puts the shared picture on the weapons' material once it has loaded (never in tests). */
export function dressWeapons(mat: THREE.MeshLambertMaterial): void {
  const put = (t: THREE.Texture): void => {
    mat.map = t;
    mat.needsUpdate = true;
  };
  if (atlas) return put(atlas);
  if (typeof Image === 'undefined') return;
  const img = new Image();
  img.onload = () => {
    const t = new THREE.Texture(img);
    t.flipY = false;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
    atlas = t;
    put(t);
  };
  img.src = WEAPON_ATLAS;
}
