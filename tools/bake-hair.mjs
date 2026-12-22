#!/usr/bin/env node
/**
 * Bakes people's hair from MakeHuman's hairstyles, which are CC0 1.0 (the asset files of the
 * MakeHuman project, and "hair bun brown" by RehmanPolanski from its CC0 hair01 pack). They are
 * read from the `ara3d-data` npm package (CC0-1.0, assets/LICENSE.txt), which carries them ready
 * to parse: each hair vertex hangs on three vertices of the MakeHuman base mesh.
 *
 *  1. Hangs each style on each body it is worn by (bodies from tools/bake-human.mjs, run it first).
 *  2. Drops triangles that are fully see-through, and simplifies: one mesh for High, one for Low.
 *  3. Lights it as a soft volume: normals lean away from the skull.
 *  4. Packs the photos in one picture: shade on the top half, coverage on the bottom half. The
 *     shade is neutral, so any hair colour can be painted on it.
 *
 * Writes src/render3d/hairData.ts. Run: NODE_USE_ENV_PROXY=1 node tools/bake-hair.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { MeshoptSimplifier } from 'meshoptimizer';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CACHE = path.join(ROOT, 'tools/.cache/hair');
const HUMAN = path.join(ROOT, 'tools/.cache/makehuman');
const OUT = path.join(ROOT, 'src/render3d/hairData.ts');
const PKG = 'https://registry.npmjs.org/ara3d-data/-/ara3d-data-1.4.0.tgz';
const SHA = '31493adf286a733f5c066eef152b1ce3c6e616f2e6a99041e69ab7a33caabb1e';
const Q = 16000;
const CELL = 384;
const COLS = 4;

const MEN = ['man', 'oldman', 'boy'];
const WOMEN = ['woman', 'oldwoman', 'girl'];
const STYLES = {
  curly: { id: 'short01', kinds: MEN, tris: 2200, low: 700 },
  short: { id: 'short02', kinds: MEN, tris: 1500, low: 600 },
  side: { id: 'short04', kinds: [...MEN, 'girl'], tris: 1500, low: 600 },
  bob: { id: 'short03', kinds: WOMEN, tris: 1600, low: 700 },
  long: { id: 'long01', kinds: WOMEN, tris: 2000, low: 700 },
  ponytail: { id: 'ponytail01', kinds: WOMEN, tris: 2200, low: 800 },
  bun: { id: 'rehmanpolanski_hair_bun_brown', kinds: WOMEN, tris: 2000, low: 700 },
  braid: { id: 'braid01', kinds: WOMEN, tris: 2400, low: 800 },
  braids: { id: 'elvs_double_mh_braid', kinds: WOMEN, tris: 2400, low: 800 },
  french: { id: 'elvs_french_braid_variation', kinds: WOMEN, tris: 2400, low: 800 },
  bangs: { id: 'toigo_curled_under_bob_with_bangs', kinds: WOMEN, tris: 2000, low: 700 },
};

const base = path.join(CACHE, 'ara3d-data/package/assets');
if (!fs.existsSync(base)) {
  fs.mkdirSync(path.join(CACHE, 'ara3d-data'), { recursive: true });
  const res = await fetch(PKG);
  if (!res.ok) throw new Error(`${PKG}: HTTP ${res.status}`);
  const tgz = Buffer.from(await res.arrayBuffer());
  if (createHash('sha256').update(tgz).digest('hex') !== SHA) throw new Error('ara3d-data: unexpected contents');
  fs.writeFileSync(path.join(CACHE, 'ara3d-data.tgz'), tgz);
  execFileSync('tar', ['xzf', path.join(CACHE, 'ara3d-data.tgz'), '-C', path.join(CACHE, 'ara3d-data')]);
}

function pack(id) {
  const b = zlib.gunzipSync(fs.readFileSync(path.join(base, `proxies/hair_${id}.pack`)));
  const len = b.readUInt32LE(4);
  const head = JSON.parse(b.subarray(8, 8 + len).toString());
  const at = Math.ceil((8 + len) / 4) * 4;
  const T = { Uint32Array, Float32Array, Uint8Array };
  const out = { meta: head.meta };
  for (const a of head.arrays) {
    const C = T[a.type];
    const bytes = b.subarray(at + a.offset, at + a.offset + a.length * C.BYTES_PER_ELEMENT);
    out[a.name] = new C(Uint8Array.from(bytes).buffer);
  }
  return out;
}

const bodyOf = (() => {
  const c = {};
  return (kind) => {
    if (!c[kind]) {
      const f = fs.readFileSync(path.join(HUMAN, `body-${kind}.f32`));
      c[kind] = new Float32Array(Uint8Array.from(f).buffer);
    }
    return c[kind];
  };
})();

await MeshoptSimplifier.ready;
const browser = await chromium.launch();
const page = await browser.newPage();
/** The style's picture at `size`: neutral shade and coverage, 0..255 each. */
const photo = async (id, size, box) => page.evaluate(async ({ src, size, box }) => {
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
  const lum = [];
  const a = [];
  for (let i = 0; i < d.length; i += 4) {
    lum.push(Math.round(d[i] * 0.3 + d[i + 1] * 0.55 + d[i + 2] * 0.15));
    a.push(d[i + 3]);
  }
  return { lum, a };
}, { src: `data:image/png;base64,${fs.readFileSync(path.join(base, `textures/hair_${id}.png`)).toString('base64')}`, size, box });

const ROWS = Math.ceil(Object.keys(STYLES).length / COLS);
const W = CELL * COLS;
const Ht = CELL * ROWS;
const shade = new Uint8Array(W * Ht).fill(128);
const cover = new Uint8Array(W * Ht);
const out = [];
let cell = 0;
for (const [name, st] of Object.entries(STYLES)) {
  const p = pack(st.id);
  const nv = p.meta.vertexCount;
  const S = p.uvs.length / 2;
  // One vertex per (position, uv) pair.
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
  let tris = [];
  let o = 0;
  for (const n of p.faceSizes) {
    const f = [];
    for (let k = 0; k < n; k++) f.push(vid(p.faceVerts[o + k], p.faceUVs[o + k]));
    o += n;
    for (let k = 1; k + 1 < n; k++) tris.push([f[0], f[k], f[k + 1]]);
  }
  const uvOf = (i) => [p.uvs[verts[i][1] * 2], 1 - p.uvs[verts[i][1] * 2 + 1]];
  // Drop triangles nobody can see.
  const probe = await photo(st.id, 512, [0, 0, 1, 1]);
  const solid = (u, v) => probe.a[Math.min(511, Math.max(0, Math.floor(v * 512))) * 512 + Math.min(511, Math.max(0, Math.floor(u * 512)))] > 90;
  const before = tris.length;
  tris = tris.filter((t) => {
    const [a, b, c] = t.map(uvOf);
    for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6 - i; j++) {
      const [x, y, z] = [i / 6, j / 6, 1 - (i + j) / 6];
      if (solid(a[0] * x + b[0] * y + c[0] * z, a[1] * x + b[1] * y + c[1] * z)) return true;
    }
    return false;
  });
  // The part of the picture in use.
  let box = [1, 1, 0, 0];
  for (const t of tris) for (const i of t) {
    const [u, v] = uvOf(i);
    box = [Math.min(box[0], u), Math.min(box[1], v), Math.max(box[2], u), Math.max(box[3], v)];
  }
  box = [Math.max(0, box[0] - 0.004), Math.max(0, box[1] - 0.004), Math.min(1, box[2] + 0.004), Math.min(1, box[3] + 0.004)];
  const cx = (cell % COLS) * CELL;
  const cy = Math.floor(cell / COLS) * CELL;
  cell++;
  const img = await photo(st.id, CELL, box);
  let sum = 0;
  let cnt = 0;
  for (let i = 0; i < img.a.length; i++) if (img.a[i] > 128) [sum, cnt] = [sum + img.lum[i], cnt + 1];
  const mean = sum / cnt;
  for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
    const i = y * CELL + x;
    // Around a middle grey, the strands' own contrast evened out between pictures.
    const s = img.a[i] > 20 ? 128 * Math.pow(Math.max(0.05, img.lum[i] / mean), 0.75) : 110;
    shade[(cy + y) * W + cx + x] = Math.min(255, Math.max(20, s));
    cover[(cy + y) * W + cx + x] = img.a[i];
  }
  // Hang it on each body.
  const on = {};
  for (const kind of st.kinds) {
    const G = bodyOf(kind);
    const sc = p.meta.scale.map(([a, b, d], c) => Math.abs(G[a * 3 + c] - G[b * 3 + c]) / d);
    const P = new Float32Array(nv * 3);
    for (let i = 0; i < nv; i++) for (let c = 0; c < 3; c++) {
      let s = p.offsets[i * 3 + c] * sc[c];
      for (let k = 0; k < 3; k++) s += p.weights[i * 3 + k] * G[p.refs[i * 3 + k] * 3 + c];
      P[i * 3 + c] = s;
    }
    on[kind] = P;
  }
  const P0 = on[st.kinds[0]];
  const flat = new Float32Array(verts.length * 3);
  const attr = new Float32Array(verts.length * 2);
  verts.forEach(([v], i) => {
    flat.set(P0.subarray(v * 3, v * 3 + 3), i * 3);
    attr.set(uvOf(i), i * 2);
  });
  const simp = (n) => MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(tris.flat()), flat, 3, attr, 2, [0.4, 0.4], null, Math.min(n, tris.length) * 3, 0.2, ['Permissive', 'Prune']);
  const [hi, e1] = simp(st.tris);
  const [lo, e2] = simp(st.low);
  const used = [...new Set([...hi, ...lo])];
  const re = new Map(used.map((v, i) => [v, i]));
  // Normals: the mesh's own, averaged over its first body, leaning away from the skull's middle.
  let top = -Infinity;
  for (let i = 1; i < P0.length; i += 3) top = Math.max(top, P0[i]);
  const N = new Float32Array(nv * 3);
  for (const t of tris) {
    const [a, b, c] = t.map((i) => verts[i][0] * 3);
    const e = [0, 1, 2].map((k) => P0[b + k] - P0[a + k]);
    const f = [0, 1, 2].map((k) => P0[c + k] - P0[a + k]);
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) N[v + k] += n[k];
  }
  const nor = used.flatMap((i) => {
    const v = verts[i][0] * 3;
    const l = Math.hypot(N[v], N[v + 1], N[v + 2]) || 1;
    const r = [P0[v], Math.max(-0.02, P0[v + 1] - (top - 0.11)), P0[v + 2] - 0.0];
    const lr = Math.hypot(...r) || 1;
    const m = [0, 1, 2].map((k) => (N[v + k] / l) * 0.6 + (r[k] / lr) * 0.55);
    const lm = Math.hypot(...m) || 1;
    return m.map((x) => (x / lm) * 127);
  });
  const uv = used.flatMap((i) => {
    const [u, v] = uvOf(i);
    return [((cx + ((u - box[0]) / (box[2] - box[0])) * CELL) / W) * 65535, ((cy + ((v - box[1]) / (box[3] - box[1])) * CELL) / Ht) * 65535];
  });
  const b64 = (T, a) => Buffer.from(T.from(a, (x) => Math.round(x)).buffer).toString('base64');
  const pos = Object.entries(on).map(([kind, P]) => `${kind}: '${b64(Int16Array, used.flatMap((i) => [0, 1, 2].map((c) => P[verts[i][0] * 3 + c] * Q)))}'`);
  out.push(`  ${name}: {\n    pos: { ${pos.join(', ')} },\n    nor: '${b64(Int8Array, nor)}',\n    uv: '${b64(Uint16Array, uv)}',\n    index: '${b64(Uint16Array, Array.from(hi, (i) => re.get(i)))}',\n    indexLow: '${b64(Uint16Array, Array.from(lo, (i) => re.get(i)))}',\n  },`);
  console.log(name, 'tris', before, '->', tris.length, '->', hi.length / 3, lo.length / 3, 'verts', used.length, 'err', e1.toFixed(3), e2.toFixed(3));
}
const atlas = await page.evaluate(({ W, H, s, a }) => {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H * 2;
  const x = c.getContext('2d');
  const d = x.createImageData(W, H * 2);
  const S = atob(s);
  const A = atob(a);
  for (let i = 0; i < W * H; i++) for (let k = 0; k < 4; k++) {
    d.data[i * 4 + k] = k === 3 ? 255 : S.charCodeAt(i);
    d.data[(i + W * H) * 4 + k] = k === 3 ? 255 : A.charCodeAt(i);
  }
  x.putImageData(d, 0, 0);
  return c.toDataURL('image/webp', 0.72);
}, { W, H: Ht, s: Buffer.from(shade).toString('base64'), a: Buffer.from(cover).toString('base64') });
await browser.close();
fs.writeFileSync(OUT, `// Generated by tools/bake-hair.mjs. Do not edit.
// Hair from MakeHuman (CC0 1.0); the bun is by RehmanPolanski (CC0 1.0, MakeHuman hair01 pack).
/* eslint-disable */
export const HAIR_Q = ${Q};
export const HAIR_MESH = {
${out.join('\n')}
};
export const HAIR_ATLAS =
  '${atlas}';
`);
console.log('size', (fs.statSync(OUT).size / 1024).toFixed(0), 'KB, atlas', (atlas.length / 1024).toFixed(0), 'KB', W, Ht * 2);
