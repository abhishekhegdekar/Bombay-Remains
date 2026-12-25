#!/usr/bin/env node
/**
 * Bakes the game's cow from the CC0 cow of "Realtime Ranchers 3D model pack" on OpenGameArt
 * (https://opengameart.org/content/realtime-ranchers-3d-model-pack, CC0 1.0).
 *
 * What it does:
 *  1. Stands the mesh at the game's size, facing -z, hooves on y = 0.
 *  2. Reshapes the heavy dairy cow into an Indian zebu: leaner and longer in the leg, the hump on her
 *     shoulders, the fold of skin under the neck, long upswept horns and ears that hang.
 *  3. Reads the soft shadows and the pale patches off the painted textures, one value per corner.
 *  4. Simplifies it to a budget, with a coarse copy for Low.
 *
 * Writes src/render3d/cowData.ts. Run: NODE_USE_ENV_PROXY=1 node tools/bake-cow.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { MeshoptSimplifier } from 'meshoptimizer';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CACHE = path.join(ROOT, 'tools/.cache/cow');
const ZIP = 'https://opengameart.org/sites/default/files/cow.zip';
const OUT = path.join(ROOT, 'src/render3d/cowData.ts');
const TRIS = 3000;
const TRIS_LOW = 1100;
const S = 0.25;
const Q = 12000;

if (!fs.existsSync(path.join(CACHE, 'cow'))) {
  fs.mkdirSync(CACHE, { recursive: true });
  const res = await fetch(ZIP);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  fs.writeFileSync(path.join(CACHE, 'cow.zip'), Buffer.from(await res.arrayBuffer()));
  execFileSync('unzip', ['-qo', 'cow.zip'], { cwd: CACHE });
}
const file = (n) => path.join(CACHE, 'cow', n);

// ---------- The mesh, one corner per place and texture spot ----------
const obj = fs.readFileSync(file('cowTM08New00RTime02.obj'), 'utf8').split('\n');
const [v, vt, faces] = [[], [], []];
let eye = false;
for (const l of obj) {
  const p = l.split(/\s+/);
  if (p[0] === 'v') v.push([+p[1] * S, (+p[2] + 3.2) * S, +p[3] * S]);
  else if (p[0] === 'vt') vt.push([+p[1], +p[2]]);
  else if (p[0] === 'usemtl') eye = /Eye/.test(p[1]);
  else if (p[0] === 'f') {
    const c = p.slice(1).filter(Boolean).map((a) => a.split('/').map((n) => +n - 1));
    for (let i = 1; i < c.length - 1; i++) faces.push({ c: [c[0], c[i], c[i + 1]], eye });
  }
}

// ---------- Textures ----------
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch();
const page = await browser.newPage();
const N = 512;
const pixels = async (name) => {
  const b64 = await page.evaluate(async ([src, n]) => {
    const im = new Image();
    im.src = src;
    await im.decode();
    const c = document.createElement('canvas');
    c.width = c.height = n;
    const g = c.getContext('2d');
    g.drawImage(im, 0, 0, n, n);
    const d = g.getImageData(0, 0, n, n).data;
    let s = '';
    for (let i = 0; i < d.length; i += 8190) s += String.fromCharCode(...d.subarray(i, i + 8190));
    return btoa(s);
  }, [`data:image/png;base64,${fs.readFileSync(file(name)).toString('base64')}`, N]);
  return Buffer.from(b64, 'base64');
};
const ao = await pixels('colorOpacityCowAO.png');
const paint = await pixels('colorOpacityCow.png');
await browser.close();
const at = (img, [u, w]) => {
  const x = Math.min(N - 1, Math.max(0, Math.floor((u - Math.floor(u)) * N)));
  const y = Math.min(N - 1, Math.max(0, Math.floor((1 - (w - Math.floor(w))) * N)));
  const i = (y * N + x) * 4;
  return [img[i] / 255, img[i + 1] / 255, img[i + 2] / 255];
};

/** What a corner is made of (cow.ts paints by it). */
const PART = { hide: 0, horn: 1, hoof: 2, muzzle: 3, eye: 4, ear: 5, udder: 6, tuft: 7 };
const bump = (x, m, w) => Math.exp(-(((x - m) / w) ** 2));
const step = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const isHorn = ([x, y, z]) => Math.abs(x) > 0.135 && y > 1.375 && z < -0.835 && y > 1.375 + (0.25 - Math.min(0.25, Math.abs(x))) * 0.25;
const isEar = ([x, y, z]) => Math.abs(x) > 0.19 && y > 1.28 && z >= -0.835 && z < -0.7;
const partOf = (p, e) => {
  const [x, y, z] = p;
  if (e) return PART.eye;
  if (isHorn(p)) return PART.horn;
  if (isEar(p)) return PART.ear;
  if (y < 0.085) return PART.hoof;
  if (z < -1.125 && y < 1.16) return PART.muzzle;
  if (z > 0.58 && z < 0.9 && y < 0.68 && y > 0.45 && Math.abs(x) < 0.16) return PART.udder;
  if (z > 1.08 && y < 0.72 && Math.abs(x) < 0.085) return PART.tuft;
  return PART.hide;
};
function zebu([x, y, z], part) {
  const s = Math.sign(x);
  let ax = Math.abs(x);
  if (part === PART.horn) {
    // Out, then up and a little back in: longer than hers, thick at the root.
    const t = Math.hypot(ax - 0.15, y - 1.4) / 0.16;
    ax = 0.13 + (ax - 0.13) * 0.92 + 0.07 * Math.sin(Math.min(1.4, t) * 1.7) * t;
    y += 0.2 * t * t;
    z += 0.05 * t;
  } else if (part === PART.ear) {
    // Long ears, hanging.
    const t = (ax - 0.19) / 0.2;
    ax = 0.19 + (ax - 0.19) * 0.85;
    y -= t * 0.15;
    z -= t * 0.03;
  }
  const head = 1 - step(-0.95, -0.7, z);
  // Lean: narrow in the barrel, a finer head, thin legs under it.
  if (y < 0.72 && z > -0.55) {
    const mid = z < 0.2 ? 0.27 : 0.255;
    const k = 1 - step(0.45, 0.72, y);
    ax = mid + (ax - mid) * (1 - 0.2 * k);
  }
  ax *= 0.86 + 0.04 * head;
  // Hip bones and the hollow before them.
  if (part === PART.hide && y > 0.7) ax *= 1 - 0.09 * bump(z, 0.42, 0.14) * bump(y, 1.2, 0.18);
  // Belly drawn up toward the flank.
  if (part === PART.hide && y < 1 && y > 0.5 && ax < 0.3) y += 0.09 * bump(z, 0.45, 0.28) * (1 - step(0.6, 1, y));
  if (part === PART.udder) y += 0.09;
  // The hump, over the shoulders.
  if (part === PART.hide && y > 1.15) {
    const k = Math.exp(-(((z + 0.18) / 0.25) ** 4)) * bump(ax, 0, 0.17) * step(1.15, 1.4, y);
    y += 0.17 * k;
    z += 0.05 * k;
  }
  // The dewlap: from the chin to between the knees, thin and hanging.
  if (part === PART.hide && z < -0.25 && z > -1.02 && y < 1.12) {
    const k = bump(ax, 0, 0.12) * step(-1.02, -0.8, z) * (1 - step(-0.42, -0.25, z)) * (1 - step(0.8, 1.1, y));
    y -= 0.14 * k;
    ax *= 1 - 0.55 * k;
  }
  // Longer in the leg.
  const knee = 0.6;
  y = y < knee ? y * 1.12 : y + knee * 0.12;
  return [s * ax, y, z];
}

// ---------- Weld by place, keep what the corners say ----------
const key = new Map();
const [P, SH, PA, PT] = [[], [], [], []];
const n = [];
const tris = [];
const eyes = [];
for (const f of faces) {
  const t = f.c.map(([i, u]) => {
    const p = v[i];
    const k = `${f.eye ? 'e' : ''}${p.map((c) => Math.round(c * 4000)).join()}`;
    let j = key.get(k);
    if (j === undefined) {
      j = P.length;
      key.set(k, j);
      P.push(p);
      SH.push(0);
      PA.push(0);
      n.push(0);
      PT.push(partOf(p, f.eye));
    }
    const a = f.eye ? [1, 1, 1] : at(ao, vt[u]);
    const c = f.eye ? [0, 0, 0] : at(paint, vt[u]);
    SH[j] += a[0];
    // Pale hair against red: how grey it is.
    PA[j] += step(0.5, 0.8, Math.min(...c) / Math.max(0.05, Math.max(...c)));
    n[j]++;
    return j;
  });
  if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) (f.eye ? eyes : tris).push(...t);
}
const shape = P.map((p, i) => zebu(p, PT[i]));
await MeshoptSimplifier.ready;
const pos = new Float32Array(shape.flat());
const attr = new Float32Array(P.length * 3);
P.forEach((p, i) => {
  attr[i * 3] = SH[i] / n[i];
  attr[i * 3 + 1] = PT[i];
  // The face keeps its detail.
  attr[i * 3 + 2] = p[2] < -0.8 ? p[0] * 6 : 0;
});
const simp = (idx, target) => Array.from(MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(idx), pos, 3, attr, 3, [0.05, 0.05, 0.05], null, target * 3, 0.3)[0]);
// The eyes are small, and the first thing one looks at: they are not left to the simplifier.
const balls = simp(eyes, 56);
const high = [...simp(tris, TRIS - 56), ...balls];
const low = [...simp(high.slice(0, -balls.length), TRIS_LOW - 56), ...balls];
const used = new Map();
const out = [];
for (const i of high) if (!used.has(i)) used.set(i, out.push(i) - 1);
const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
const position = new Int16Array(out.flatMap((i) => shape[i].map((c) => Math.round(c * Q))));
const marks = new Uint8Array(out.flatMap((i) => [Math.round((SH[i] / n[i]) * 255), Math.round((PA[i] / n[i]) * 255), PT[i]]));
fs.writeFileSync(OUT, `// Generated by tools/bake-cow.mjs. Do not edit.
// The cow of the Realtime Ranchers 3D model pack on OpenGameArt (CC0 1.0), reshaped into a zebu for this game.
/* eslint-disable */
export const COW_Q = ${Q};
/** Corner by corner: place (x, y, z over COW_Q), then soft shadow, pale patch and what it is made of. */
export const COW_POSITION = '${b64(position)}';
export const COW_MARKS = '${b64(marks)}';
export const COW_INDEX = '${b64(new Uint16Array(high.map((i) => used.get(i))))}';
export const COW_INDEX_LOW = '${b64(new Uint16Array(low.map((i) => used.get(i))))}';
`);
console.log(`corners ${out.length}, triangles ${high.length / 3} and ${low.length / 3}, ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB`);
if (process.argv[2]) {
  const col = [[0.8, 0.75, 0.66], [0.9, 0.5, 0.1], [0.15, 0.12, 0.1], [0.9, 0.6, 0.6], [0, 0, 0], [0.9, 0.7, 0.7], [0.95, 0.6, 0.6], [0.2, 0.2, 0.2]];
  fs.writeFileSync(process.argv[2], JSON.stringify({ P: out.map((i) => shape[i]), I: high.map((i) => used.get(i)), C: out.map((i) => col[PT[i]].map((c) => c * (0.35 + (0.65 * SH[i]) / n[i]) * (PT[i] ? 1 : 0.6 + (0.4 * PA[i]) / n[i]))) }));
}
