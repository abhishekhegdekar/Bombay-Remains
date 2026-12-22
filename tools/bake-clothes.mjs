#!/usr/bin/env node
/**
 * Bakes real garments from MakeHuman's clothes, which are CC0 1.0: a collared shirt, two T-shirts,
 * jeans, dungarees and shoes. They come from the same package as the hair (run tools/bake-human.mjs
 * and tools/bake-hair.mjs first). Every garment vertex hangs on three vertices of the base mesh, so
 * a garment is hung on every body and every build, and takes its joint weights from the skin below.
 *
 * The picture keeps only light and shade (folds from the normal map, and denim's own fading), so
 * the game can dye a garment any colour. `hides` marks the body vertices a garment covers.
 *
 * Writes src/render3d/clothesData.ts. Run: node tools/bake-clothes.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { MeshoptSimplifier } from 'meshoptimizer';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const HUMAN = path.join(ROOT, 'tools/.cache/makehuman');
const base = path.join(ROOT, 'tools/.cache/hair/ara3d-data/package/assets');
const OUT = path.join(ROOT, 'src/render3d/clothesData.ts');
const Q = 16000;
const CELL = 512;
const COLS = 3;
const NB = 15;
const KINDS = { M: ['man', 'oldman', 'boy'], F: ['woman', 'oldwoman', 'girl'] };
const BUILDS = { heavyM: 'man', leanM: 'man', muscleM: 'man', heavyF: 'woman', leanF: 'woman' };

/** Soft drag folds for the T-shirts, whose normal maps are flat: bent, broken ridges of light. */
const creases = (u, v) => {
  const w = Math.sin(u * 9 + v * 4) * 0.6 + Math.sin(v * 13 - u * 5) * 0.4;
  const ridge = Math.sin((u * 0.8 + v * 1.3) * 34 + w * 3.2);
  const on = Math.max(0, Math.sin(u * 17 + w * 2) * Math.sin(v * 11 + 1.3));
  return Math.sign(ridge) * Math.abs(ridge) ** 1.6 * on + w * 0.18;
};

/** `piece` picks a garment out of an outfit by its number of faces; `denim` keeps the photo's fading. */
const GARMENTS = {
  shirt: { id: 'outfit_male_casualsuit03', piece: [1544], tris: 1500, low: 420, denim: 0 },
  tee: { id: 'outfit_male_casualsuit04', piece: [764], tris: 900, low: 300, denim: 0, creases: 0.2 },
  blouse: { id: 'outfit_female_casualsuit01', piece: [1262], tris: 1000, low: 300, denim: 0, creases: 0.2 },
  jeans: { id: 'outfit_male_casualsuit04', piece: [856], tris: 1000, low: 320, denim: 0.7 },
  dungarees: { id: 'outfit_male_worksuit01', piece: [2312, 44], tris: 1700, low: 480, denim: 0.7 },
  shoes: { id: 'shoes_shoes01', piece: [704, 126], tris: 1100, low: 300, denim: 0.5 },
};

function pack(id) {
  const b = zlib.gunzipSync(fs.readFileSync(path.join(base, `proxies/${id}.pack`)));
  const len = b.readUInt32LE(4);
  const head = JSON.parse(b.subarray(8, 8 + len).toString());
  const at = Math.ceil((8 + len) / 4) * 4;
  const T = { Uint32Array, Float32Array, Uint8Array };
  const out = { meta: head.meta };
  for (const a of head.arrays) {
    const C = T[a.type];
    out[a.name] = new C(Uint8Array.from(b.subarray(at + a.offset, at + a.offset + a.length * C.BYTES_PER_ELEMENT)).buffer);
  }
  return out;
}
const f32 = (f) => new Float32Array(Uint8Array.from(fs.readFileSync(path.join(HUMAN, f))).buffer);
const load = (k) => ({ G: f32(`body-${k}.f32`), raw: f32(`raw-${k}.f32`), turn: f32(`turn-${k}.f32`) });
const bodies = Object.fromEntries([...KINDS.M, ...KINDS.F].map((k) => [k, load(k)]));
const builds = Object.fromEntries(Object.keys(BUILDS).map((k) => [k, load(k)]));
const skin = f32('skin.f32');
const used = JSON.parse(fs.readFileSync(path.join(HUMAN, 'used.json'), 'utf8'));

await MeshoptSimplifier.ready;
const browser = await chromium.launch();
const page = await browser.newPage();
const url = (f) => (fs.existsSync(f) ? `data:image/${f.endsWith('png') ? 'png' : 'jpeg'};base64,${fs.readFileSync(f).toString('base64')}` : null);
const pixels = (src, box) => page.evaluate(async ({ src, box, size }) => {
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  const [u0, v0, u1, v1] = box;
  x.drawImage(img, u0 * img.width, v0 * img.height, (u1 - u0) * img.width, (v1 - v0) * img.height, 0, 0, size, size);
  const d = x.getImageData(0, 0, size, size).data;
  const out = [];
  for (let i = 0; i < d.length; i += 4) out.push(d[i], d[i + 1], d[i + 2]);
  return out;
}, { src, box, size: CELL });

const names = Object.keys(GARMENTS);
const W = CELL * COLS;
const H = CELL * Math.ceil(names.length / COLS);
const shade = new Uint8Array(W * H).fill(128);
const out = [];
const hides = new Uint8Array(used.length);
for (const [gi, name] of names.entries()) {
  const g = GARMENTS[name];
  const p = pack(g.id);
  const nv = p.meta.vertexCount;
  // Connected pieces.
  const par = Array.from({ length: nv }, (_, i) => i);
  const find = (x) => {
    while (par[x] !== x) x = par[x] = par[par[x]];
    return x;
  };
  const faces = [];
  let o = 0;
  for (const n of p.faceSizes) {
    const v = Array.from(p.faceVerts.subarray(o, o + n));
    faces.push([v, Array.from(p.faceUVs.subarray(o, o + n))]);
    o += n;
    for (const q of v) par[find(q)] = find(v[0]);
  }
  const count = new Map();
  for (const [v] of faces) count.set(find(v[0]), (count.get(find(v[0])) ?? 0) + 1);
  const mine = faces.filter(([v]) => g.piece.includes(count.get(find(v[0]))));
  const S = p.uvs.length / 2;
  const key = new Map();
  const verts = [];
  const vid = (v, t) => {
    const k = v * S + t;
    if (!key.has(k)) {
      key.set(k, verts.length);
      verts.push([v, t]);
    }
    return key.get(k);
  };
  const tris = [];
  for (const [v, t] of mine) {
    const f = v.map((x, k) => vid(x, t[k]));
    for (let k = 1; k + 1 < f.length; k++) tris.push(f[0], f[k], f[k + 1]);
  }
  const uvOf = (i) => [p.uvs[verts[i][1] * 2], 1 - p.uvs[verts[i][1] * 2 + 1]];
  let box = [1, 1, 0, 0];
  for (let i = 0; i < verts.length; i++) {
    const [u, v] = uvOf(i);
    box = [Math.min(box[0], u), Math.min(box[1], v), Math.max(box[2], u), Math.max(box[3], v)];
  }
  box = box.map((x, k) => Math.min(1, Math.max(0, x + (k < 2 ? -0.006 : 0.006))));
  // The picture: folds as light from above and the left, with the cloth's own fading for denim.
  const cx = (gi % COLS) * CELL;
  const cy = Math.floor(gi / COLS) * CELL;
  const nm = url(path.join(base, `textures/${g.id.replace('shoes_', 'outfit_')}_normal.jpg`));
  const N = nm && (await pixels(nm, box));
  const D = await pixels(url(path.join(base, `textures/${g.id.replace('shoes_', 'outfit_')}.jpg`)), box);
  let mean = 0;
  for (let i = 0; i < CELL * CELL; i++) mean += D[i * 3] * 0.3 + D[i * 3 + 1] * 0.55 + D[i * 3 + 2] * 0.15;
  mean /= CELL * CELL;
  for (let i = 0; i < CELL * CELL; i++) {
    let s = 1;
    if (N) s += ((N[i * 3 + 1] - 128) / 128) * 0.9 + ((128 - N[i * 3]) / 128) * 0.35;
    if (g.creases) s += creases((i % CELL) / CELL, Math.floor(i / CELL) / CELL) * g.creases;
    if (g.denim) s *= Math.pow(Math.max(0.08, (D[i * 3] * 0.3 + D[i * 3 + 1] * 0.55 + D[i * 3 + 2] * 0.15) / mean), g.denim);
    shade[(cy + Math.floor(i / CELL)) * W + cx + (i % CELL)] = Math.min(190, Math.max(24, s * 128));
  }
  // Hung on the lowered arms: how far a point stands off the skin is measured before the arms were
  // lowered, and turned with them.
  const hang = ({ G, raw, turn }) => {
    const sc = p.meta.scale.map(([a, b, d], c) => Math.abs(raw[a * 3 + c] - raw[b * 3 + c]) / d);
    return verts.map(([v]) => {
      const off = [0, 1, 2].map((c) => p.offsets[v * 3 + c] * sc[c]);
      const at = [0, 0, 0];
      const m = new Array(9).fill(0);
      for (let k = 0; k < 3; k++) {
        const w = p.weights[v * 3 + k];
        const r = p.refs[v * 3 + k];
        for (let c = 0; c < 3; c++) at[c] += w * G[r * 3 + c];
        for (let c = 0; c < 9; c++) m[c] += w * turn[r * 9 + c];
      }
      return at.map((x, c) => x + m[c * 3] * off[0] + m[c * 3 + 1] * off[1] + m[c * 3 + 2] * off[2]);
    });
  };
  const first = hang(bodies[name === 'blouse' ? 'woman' : 'man']);
  const attr = Float32Array.from(verts.flatMap((_, i) => uvOf(i)));
  const simp = (n) => MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(tris), Float32Array.from(first.flat()), 3, attr, 2, [0.15, 0.15], null, Math.min(n * 3, tris.length), 0.2);
  const [hi, e1] = simp(g.tris);
  const [lo, e2] = simp(g.low);
  const keep = [...new Set([...hi, ...lo])];
  const re = new Map(keep.map((v, i) => [v, i]));
  const b64 = (T, a) => Buffer.from(T.from(a, (x) => Math.round(x)).buffer).toString('base64');
  const quant = (P) => b64(Int16Array, keep.flatMap((i) => P[i].map((x) => x * Q)));
  const pos = Object.entries(bodies).map(([k, G]) => `${k}: '${quant(hang(G))}'`);
  for (const [k, on] of Object.entries(BUILDS)) {
    const a = hang(builds[k]);
    const b = hang(bodies[on]);
    pos.push(`${k}: '${quant(a.map((v, i) => v.map((x, c) => x - b[i][c])))}'`);
  }
  // Joint weights from the three base vertices under each garment vertex.
  const si = [];
  const sw = [];
  for (const i of keep) {
    const v = verts[i][0];
    const w = new Array(NB).fill(0);
    for (let k = 0; k < 3; k++) for (let b = 0; b < NB; b++) w[b] += Math.max(0, p.weights[v * 3 + k]) * skin[p.refs[v * 3 + k] * NB + b];
    const top = w.map((x, b) => [b, x]).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top.reduce((s, [, x]) => s + x, 0) || 1;
    for (const [b, x] of top) {
      si.push(b);
      sw.push((x / sum) * 255);
    }
  }
  const uv = keep.flatMap((i) => {
    const [u, v] = uvOf(i);
    return [((cx + ((u - box[0]) / (box[2] - box[0])) * CELL) / W) * 65535, ((cy + ((v - box[1]) / (box[3] - box[1])) * CELL) / H) * 65535];
  });
  // UV seams share one place: the same number means the same point of cloth.
  const weld = new Map();
  const at = keep.map((i) => weld.get(verts[i][0]) ?? (weld.set(verts[i][0], weld.size), weld.size - 1));
  const gone = new Set(p.deleteVerts);
  used.forEach((v, n) => {
    if (gone.has(v)) hides[n] |= 1 << gi;
  });
  out.push(`  ${name}: {\n    pos: { ${pos.join(', ')} },\n    uv: '${b64(Uint16Array, uv)}',\n    weld: '${b64(Uint16Array, at)}',\n    skinIndex: '${b64(Uint8Array, si)}',\n    skinWeight: '${b64(Uint8Array, sw)}',\n    index: '${b64(Uint16Array, Array.from(hi, (i) => re.get(i)))}',\n    indexLow: '${b64(Uint16Array, Array.from(lo, (i) => re.get(i)))}',\n  },`);
  console.log(name, 'tris', tris.length / 3, '->', hi.length / 3, lo.length / 3, 'verts', keep.length, 'err', e1.toFixed(4), e2.toFixed(4), 'hides', gone.size, 'normal', !!nm);
}
const atlas = await page.evaluate(({ W, H, s }) => {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  const d = x.createImageData(W, H);
  const S = atob(s);
  for (let i = 0; i < W * H; i++) for (let k = 0; k < 4; k++) d.data[i * 4 + k] = k === 3 ? 255 : S.charCodeAt(i);
  x.putImageData(d, 0, 0);
  return c.toDataURL('image/webp', 0.75);
}, { W, H, s: Buffer.from(shade).toString('base64') });
await browser.close();
fs.writeFileSync(OUT, `// Generated by tools/bake-clothes.mjs. Do not edit.
// Garments from MakeHuman (CC0 1.0).
/* eslint-disable */
export const CLOTHES_Q = ${Q};
export const GARMENTS = {
${out.join('\n')}
};
/** For each body vertex, a bit per garment above (in order) that covers it. */
export const CLOTHES_HIDE = '${Buffer.from(hides).toString('base64')}';
export const CLOTHES_ATLAS =
  '${atlas}';
`);
fs.writeFileSync('/tmp/clothes-atlas.txt', atlas);
console.log('size', (fs.statSync(OUT).size / 1024).toFixed(0), 'KB, atlas', (atlas.length / 1024).toFixed(0), 'KB', W, H);
