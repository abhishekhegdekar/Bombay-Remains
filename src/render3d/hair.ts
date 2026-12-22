import * as THREE from 'three';
import { HAIR_ATLAS, HAIR_MESH, HAIR_Q } from './hairData';
import { CLOTHES_ATLAS } from './clothesData';
import { SKIN_ATLAS } from './skinData';
import { HUMAN_BONES, type HumanBody } from './human';
import type { HairStyle, Look } from './rig';

/**
 * Real hair: MakeHuman's strand-textured styles (CC0, tools/bake-hair.mjs), hung on each body's own
 * skull. It is part of the figure's one mesh: hair vertices carry their picture coordinates shifted
 * by HAIR_UV, and the figure shader (rig.ts skinShading) reads the strands and cuts the soft edge
 * for those alone. Baked crowds drop the coordinates and show the same hair in plain colour.
 */

type Style = keyof typeof HAIR_MESH;
/** Added to u on hair vertices, so the shader can tell them from skin and cloth. */
export const HAIR_UV = 4;
/** Added to u on real clothes (clothes.ts). */
export const CLOTH_UV = 8;
/** Added to u on the front of a real face (dress.ts): the skin's detail, brows, lips and beard. */
export const SKIN_UV = 16;
/** Added to u on eyeballs, whose picture coordinates are the direction from the eye's middle. */
export const EYE_UV = 32;
/** Added to u on a scarf's loose ends; v runs from the knot (0) to the tip (1). They stream (faceMorph.ts). */
export const FLOW_UV = 64;
/** The shared picture's bands, top to bottom, as fractions of its height: where each starts, how tall it is. */
export const BAND = { shade: [0, 9 / 32], cover: [9 / 32, 9 / 32], cloth: [18 / 32, 8 / 32], skin: [26 / 32, 6 / 32] } as const;

/** Decodes a baked base64 chunk. */
export const buf = (s: string): ArrayBuffer => {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
};

/** The box of a skull above the eyes: half-width, back, front, crown and eye height. */
function skull(hb: HumanBody): { rx: number; z0: number; z1: number; crown: number; eye: number } {
  const eye = hb.joints.eyeL!.y;
  const headId = HUMAN_BONES.indexOf('head');
  const s = { rx: 0, z0: Infinity, z1: -Infinity, crown: -Infinity, eye };
  for (let i = 0; i < hb.n; i++) {
    if (hb.bone[i] !== headId || hb.feature[i] === 2) continue;
    const y = hb.pos[i * 3 + 1]!;
    if (y < eye + 0.02) continue;
    s.rx = Math.max(s.rx, Math.abs(hb.pos[i * 3]!));
    s.crown = Math.max(s.crown, y);
    s.z0 = Math.min(s.z0, hb.pos[i * 3 + 2]!);
    s.z1 = Math.max(s.z1, hb.pos[i * 3 + 2]!);
  }
  return s;
}

/** Which real style a look wears, or null where a hat, a veil or a bare head is drawn instead. */
export function hairFor(L: Look, kind: string): Style | null {
  const f = kind === 'woman' || kind === 'oldwoman' || kind === 'girl';
  const pick: Partial<Record<HairStyle, Style>> = f
    ? { side: 'bob', short: 'bob', messy: 'bob', bun: 'bun', ponytail: 'ponytail', long: 'long', braid: 'braid', braids: 'braids', french: 'french', bangs: 'bangs' }
    : { side: 'side', short: 'short', messy: 'curly' };
  return pick[L.hairStyle] ?? null;
}

const cache = new Map<string, THREE.BufferGeometry>();

/** The hair for this body, in the figure's frame (a fresh copy, painted). */
export function hairGeometry(style: Style, hb: HumanBody, plain: HumanBody, colour: string, low: boolean): THREE.BufferGeometry | null {
  const src = HAIR_MESH[style];
  const raw = (src.pos as Partial<Record<string, string>>)[hb.spec.kind];
  if (!raw) return null;
  const key = `${style}|${hb.spec.kind}|${low}`;
  let base = cache.get(key);
  if (!base) {
    base = new THREE.BufferGeometry();
    const n = new Uint16Array(buf(src.uv));
    base.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(new Int16Array(buf(raw)), (v) => v / HAIR_Q), 3));
    base.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(new Int8Array(buf(src.nor)), (v) => v / 127), 3));
    base.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(n, (v, i) => v / 65535 + (i % 2 ? 0 : HAIR_UV)), 2));
    base.setIndex(new THREE.BufferAttribute(new Uint16Array(buf(low ? src.indexLow : src.index)), 1));
    cache.set(key, base);
  }
  // Only the corners this quality uses, one by one, as the rest of the kit is built.
  const g = base.toNonIndexed();
  const count = g.getAttribute('position').count;
  const c = new THREE.Color(colour);
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) c.toArray(col, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('surf', new THREE.BufferAttribute(new Float32Array(count).fill(-1), 1));
  g.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(count), 1));
  // A heavier or leaner head than the plain body's: stretch the hair with it.
  const a = skull(plain);
  const b = skull(hb);
  const kx = b.rx / a.rx;
  const ky = (b.crown - b.eye) / (a.crown - a.eye);
  const kz = (b.z1 - b.z0) / (a.z1 - a.z0);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < count; i++) p.setXYZ(i, p.getX(i) * kx, b.eye + (p.getY(i) - a.eye) * ky, b.z0 + (p.getZ(i) - a.z0) * kz);
  return g;
}

/**
 * One picture for hair, clothes and faces, so a dressed person still reads a single extra texture:
 * the strands' shade, their coverage, the clothes' folds (clothes.ts) and the faces' skin
 * (tools/bake-skin.mjs), in the bands of BAND. Grey and solid until it loads.
 */
export const hairAtlas: { value: THREE.Texture | null } = { value: null };
if (typeof Image !== 'undefined' && typeof document !== 'undefined') {
  const t = new THREE.Texture();
  const px = document.createElement('canvas');
  px.width = 1;
  px.height = 32;
  const x = px.getContext('2d');
  if (x) {
    x.fillStyle = '#808080';
    x.fillRect(0, 0, 1, 32);
  }
  t.image = px;
  t.flipY = false;
  t.anisotropy = 4;
  t.needsUpdate = true;
  hairAtlas.value = t;
  const load = (src: string): Promise<HTMLImageElement> =>
    new Promise((ok, no) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = no;
      img.src = src;
    });
  void Promise.all([load(HAIR_ATLAS), load(CLOTHES_ATLAS), load(SKIN_ATLAS)])
    .then(([hair, clothes, skin]) => {
      const c = document.createElement('canvas');
      c.width = hair.width;
      // 4096 tall: as large as every phone takes.
      c.height = Math.round(hair.height / BAND.cloth[0]);
      const g = c.getContext('2d');
      if (!g) return;
      g.drawImage(hair, 0, 0);
      g.drawImage(clothes, 0, c.height * BAND.cloth[0], c.width, c.height * BAND.cloth[1]);
      g.drawImage(skin, 0, c.height * BAND.skin[0], c.width, c.height * BAND.skin[1]);
      // A new size needs a new upload, so the small stand-in is let go first.
      t.dispose();
      t.image = c;
      t.needsUpdate = true;
    })
    // Without the picture people keep their plain colours.
    .catch(() => undefined);
}
