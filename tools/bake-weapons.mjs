#!/usr/bin/env node
/**
 * Bakes the on-foot weapons from Poly Haven models (CC0 1.0, https://polyhaven.com/license):
 * machete, wooden_axe_02 and service_pistol; plus the wrapped grip of baseball_bat, whose photo is
 * used with the axe's pale wood on the game's own cricket bat (weapons.ts).
 *
 * Each model is turned to the game's frame (held at the origin, pointing along +z, edge towards
 * -x), simplified, and its colour photo packed into one small atlas, touched up for the game: the
 * blades cleaner and brighter, the axe head painted fire-engine red behind a ground edge.
 *
 * Writes src/render3d/weaponData.ts. Run: NODE_USE_ENV_PROXY=1 node tools/bake-weapons.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { MeshoptSimplifier } from 'meshoptimizer';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CACHE = path.join(ROOT, 'tools/.cache/weapons');
const OUT = path.join(ROOT, 'src/render3d/weaponData.ts');
/** One cell of the 2 x 2 atlas, in pixels. */
const CELL = 320;

const MODELS = {
  machete: { cell: [0, 0], tris: 800, map: ([x, y, z]) => [-z, -x, y + 0.13], nodes: ['machete'], bright: 1.75 },
  wooden_axe_02: { cell: [1, 0], tris: 800, map: ([x, y, z]) => [-z * 1.2, -x * 1.2, (y + 0.282) * 1.2 - 0.12], nodes: ['wooden_axe_02'], bright: 1.05 },
  baseball_bat: { cell: [0, 1], tris: 0, nodes: [], bright: 1.15 },
  service_pistol: { cell: [1, 1], tris: 1300, map: ([x, y, z]) => [-z * 1.12, y * 1.12 - 0.018, x * 1.12], nodes: ['service_pistol_pistol_a', 'service_pistol_slide_a', 'service_pistol_hammer_a', 'service_pistol_trigger_a'], bright: 0.62, flags: ['Permissive', 'Prune'] },
};

async function get(url, file) {
  const f = path.join(CACHE, file);
  if (!fs.existsSync(f)) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, Buffer.from(await res.arrayBuffer()));
  }
  return fs.readFileSync(f);
}

/** The model's named parts as one list of vertices and triangles, node offsets applied. */
function read(gltf, bin, names) {
  const P = [];
  const N = [];
  const U = [];
  const I = [];
  const acc = (i) => {
    const a = gltf.accessors[i];
    const v = gltf.bufferViews[a.bufferView];
    const k = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type];
    const size = a.componentType === 5126 || a.componentType === 5125 ? 4 : 2;
    const step = v.byteStride ?? k * size;
    const o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return Array.from({ length: a.count }, (_, n) => Array.from({ length: k }, (_, c) => {
      const at = o + n * step + c * size;
      return a.componentType === 5126 ? bin.readFloatLE(at) : a.componentType === 5125 ? bin.readUInt32LE(at) : bin.readUInt16LE(at);
    }));
  };
  for (const node of gltf.nodes) {
    if (!names.includes(node.name)) continue;
    const t = node.translation ?? [0, 0, 0];
    for (const p of gltf.meshes[node.mesh].primitives) {
      const base = P.length;
      P.push(...acc(p.attributes.POSITION).map((v) => v.map((x, c) => x + t[c])));
      N.push(...acc(p.attributes.NORMAL));
      U.push(...acc(p.attributes.TEXCOORD_0));
      I.push(...acc(p.indices).map(([i]) => i + base));
    }
  }
  return { P, N, U, I };
}

await MeshoptSimplifier.ready;
const out = [];
const photos = {};
for (const [id, m] of Object.entries(MODELS)) {
  photos[id] = `data:image/jpeg;base64,${(await get(`https://dl.polyhaven.org/file/ph-assets/Models/jpg/1k/${id}/${id}_diff_1k.jpg`, `${id}/textures/${id}_diff_1k.jpg`)).toString('base64')}`;
  if (!m.tris) continue;
  const gltf = JSON.parse(await get(`https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/${id}/${id}_1k.gltf`, `${id}/${id}.gltf`));
  const bin = await get(`https://dl.polyhaven.org/file/ph-assets/Models/gltf/4k/${id}/${id}.bin`, `${id}/${id}.bin`);
  const { P, N, U, I } = read(gltf, bin, m.nodes);
  const attr = new Float32Array(P.length * 5);
  P.forEach((_, i) => attr.set([...N[i], ...U[i]], i * 5));
  const [idx, err] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(I), new Float32Array(P.flat()), 3, attr, 5, [0.25, 0.25, 0.25, 0.6, 0.6], null, m.tris * 3, 0.1, m.flags ?? []);
  const used = new Map();
  const ix = Array.from(idx, (i) => used.get(i) ?? (used.set(i, used.size), used.size - 1));
  const keep = [...used.keys()];
  const zero = m.map([0, 0, 0]);
  const pos = keep.flatMap((i) => m.map(P[i]));
  const nor = keep.flatMap((i) => {
    const n = m.map(N[i]).map((x, c) => x - zero[c]);
    const l = Math.hypot(...n) || 1;
    return n.map((x) => (x / l) * 127);
  });
  const uv = keep.flatMap((i) => U[i].map((x, c) => ((Math.min(1, Math.max(0, x)) + m.cell[c]) / 2) * 65535));
  const b64 = (T, a) => Buffer.from(new T(a.map((x) => Math.round(x))).buffer).toString('base64');
  out.push(`  ${id}: { pos: '${b64(Int16Array, pos.map((x) => x * 20000))}', nor: '${b64(Int8Array, nor)}', uv: '${b64(Uint16Array, uv)}', index: '${b64(Uint16Array, ix)}' },`);
  console.log(id, 'verts', keep.length, 'tris', ix.length / 3, 'error', err.toFixed(4));
}

const browser = await chromium.launch();
const page = await browser.newPage();
const atlas = await page.evaluate(async ({ photos, models, CELL }) => {
  const c = document.createElement('canvas');
  c.width = c.height = CELL * 2;
  const x = c.getContext('2d');
  x.imageSmoothingQuality = 'high';
  for (const [id, m] of Object.entries(models)) {
    const img = new Image();
    img.src = photos[id];
    await img.decode();
    x.filter = `brightness(${m.bright}) contrast(1.08)`;
    x.drawImage(img, m.cell[0] * CELL, m.cell[1] * CELL, CELL, CELL);
  }
  x.filter = 'none';
  // The corner at (0, 0) is white: parts painted by vertex colour alone sit there.
  x.fillStyle = '#fff';
  x.fillRect(0, 0, 7, 7);
  return c.toDataURL('image/webp', 0.82);
}, { photos, models: Object.fromEntries(Object.entries(MODELS).map(([k, m]) => [k, { cell: m.cell, bright: m.bright }])), CELL });
await browser.close();

fs.writeFileSync(OUT, `// Generated by tools/bake-weapons.mjs. Do not edit.
// Models and photos from Poly Haven (CC0 1.0): machete, wooden_axe_02, service_pistol, baseball_bat.
/* eslint-disable */
export const WEAPON_Q = 20000;
export const WEAPON_MESH = {
${out.join('\n')}
};
export const WEAPON_ATLAS =
  '${atlas}';
`);
console.log('size', (fs.statSync(OUT).size / 1024).toFixed(0), 'KB', 'atlas', (atlas.length / 1024).toFixed(0), 'KB');
