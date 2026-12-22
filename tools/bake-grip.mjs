#!/usr/bin/env node
/**
 * Bakes the driver's hands for the cockpit view: a full-detail right hand and forearm from the
 * MakeHuman base mesh (CC0, see tools/bake-human.mjs), its fingers closed round a rim by MakeHuman's
 * own finger bones and weights, with shade between the fingers, warmer knuckles and pale nails baked
 * in. The left hand is its mirror image.
 *
 * The hand's frame: the middle of the handle at the origin, x along it towards the thumb, y out of
 * the palm (towards the handle's far side from the palm), z the way the fingers lead before they curl.
 *
 * Writes src/render3d/gripData.ts. Run tools/bake-human.mjs once first (it fetches the data), then
 * node tools/bake-grip.mjs.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CACHE = path.join(ROOT, 'tools/.cache/makehuman');
const OUT = path.join(ROOT, 'src/render3d/gripData.ts');
/** Radius of the handle the fingers close on, metres. */
const HANDLE = 0.0165;
const read = (f) => fs.readFileSync(path.join(CACHE, f), 'utf8');

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(...a);
const norm = (a) => scale(a, 1 / (len(a) || 1));
const mid = (list) => scale(list.reduce(add), 1 / list.length);

// ---------- the man's body, in MakeHuman's own pose, metres ----------

const verts = [];
const faces = [];
let group = '';
for (const line of read('base.obj').split('\n')) {
  if (line.startsWith('v ')) verts.push(line.split(/\s+/).slice(1, 4).map(Number));
  else if (line.startsWith('g ')) group = line.slice(2).trim();
  else if (line.startsWith('f ') && group === 'body') faces.push(line.trim().split(/\s+/).slice(1).map((t) => parseInt(t, 10) - 1));
}
for (const [race, w] of [['asian', 0.42], ['caucasian', 0.4], ['african', 0.18]]) {
  for (const line of read(`${race}-male-young.target`).split('\n')) {
    if (!line || line[0] === '#') continue;
    const [i, x, y, z] = line.trim().split(/\s+/).map(Number);
    verts[i] = add(verts[i], scale([x, y, z], w));
  }
}
const P = verts.map((v) => scale(v, 0.1));
const skel = JSON.parse(read('default.mhskel'));
const weights = JSON.parse(read('default_weights.mhw')).weights;
const joint = (name) => mid(skel.joints[name].map((i) => P[i]));
const S = 'L';
const head = (b) => joint(skel.bones[`${b}.${S}`].head);
const tail = (b) => joint(skel.bones[`${b}.${S}`].tail);

const HAND = ['wrist', ...[1, 2, 3, 4].map((k) => `metacarpal${k}`), ...[1, 2, 3, 4, 5].flatMap((f) => [1, 2, 3].map((k) => `finger${f}-${k}`))];
const ARM = ['lowerarm01', 'lowerarm02'];
const vw = new Map();
for (const b of [...HAND, ...ARM, 'upperarm02', 'upperarm01']) for (const [i, w] of weights[`${b}.${S}`]) (vw.get(i) ?? vw.set(i, []).get(i)).push([b, w]);

// ---------- the hand's own axes ----------

const wrist = head('wrist');
const knuckle = [2, 3, 4, 5].map((f) => head(`finger${f}-1`));
const F = norm(sub(mid(knuckle), wrist));
let A = sub(knuckle[0], knuckle[3]);
A = norm(sub(A, scale(F, dot(A, F))));
let N = cross(A, F);
// The palm is the side the relaxed fingertips lean to.
const lean = sub(tail('finger3-3'), knuckle[1]);
if (dot(lean, N) < 0) N = scale(N, -1);

/** 4x3 moves as {m: 3x3 rows, t}. */
const frame = (d, a) => {
  const x = norm(d);
  const y = norm(sub(a, scale(x, dot(a, x))));
  return [x, y, cross(x, y)];
};
/** The turn that takes frame `a` to frame `b`. */
const turn = (a, b) => [0, 1, 2].map((r) => [0, 1, 2].map((c) => a[0][c] * b[0][r] + a[1][c] * b[1][r] + a[2][c] * b[2][r]));
const mulV = (m, v) => m.map((r) => dot(r, v));
const dir = (f, n, a) => norm(add(add(scale(F, f), scale(N, n)), scale(A, a)));

const moves = new Map();
/** Lays a finger's three bones along the given directions, from its own knuckle. */
function lay(f, dirs, side) {
  let at = head(`finger${f}-1`);
  for (let k = 1; k <= 3; k++) {
    const b = `finger${f}-${k}`;
    const h = head(b);
    const bone = sub(tail(b), h);
    const m = turn(frame(bone, side.rest), frame(dirs[k - 1], side.now));
    const from = at;
    moves.set(b, (p) => add(mulV(m, sub(p, h)), from));
    at = add(from, scale(norm(dirs[k - 1]), len(bone)));
  }
}
const bend = (deg, spread) => {
  const a = (deg * Math.PI) / 180;
  return dir(Math.cos(a), Math.sin(a), spread * Math.cos(a));
};
const share = (i, test) => {
  const l = vw.get(i) ?? [];
  const all = l.reduce((s, [, w]) => s + w, 0) || 1;
  return l.reduce((s, [b, w]) => s + (test(b) ? w : 0), 0) / all;
};
/** The skin that moves with these bones, for the most part. */
const skinOf = (test) => [...vw.keys()].filter((i) => share(i, test) > 0.55).map((i) => P[i]);

// The handle lies across the roots of the fingers, resting on the palm; the fingers close round it.
// Where exactly, and how far each bone bends, is searched for: the skin of every bone should rest on
// the handle, neither sinking in nor standing off.
const X = A;
const SPREAD = { 2: 0.06, 3: 0.015, 4: -0.03, 5: -0.08 };
const palmSkin = skinOf((b) => b.startsWith('metacarpal') || b === 'wrist');
const fingerSkin = Object.fromEntries([1, 2, 3, 4, 5].flatMap((f) => [1, 2, 3].map((k) => [`finger${f}-${k}`, skinOf((b) => b === `finger${f}-${k}`)])));
let C;
const inside = (p) => { const d = sub(p, C); return HANDLE - Math.hypot(dot(d, F), dot(d, N)); };
const over = (f) => [1, 2, 3].map((k) => { const m = moves.get(`finger${f}-${k}`); return Math.max(...fingerSkin[`finger${f}-${k}`].map((p) => inside(m(p)))) * 1000; });
let best = { cost: Infinity };
for (let off = -0.012; off <= 0.0121; off += 0.004) {
  const root = add(mid(knuckle), scale(F, off));
  const height = Math.max(...palmSkin.map((p) => sub(p, root)).filter((d) => Math.abs(dot(d, F)) < 0.014 && Math.abs(dot(d, A)) < 0.035).map((d) => dot(d, N)));
  C = add(root, scale(N, height + HANDLE - 0.002));
  const at = C;
  let cost = 0;
  const curl = {};
  for (const f of [2, 3, 4, 5]) {
    let b = { cost: Infinity };
    for (let a1 = 5; a1 <= 65; a1 += 6) for (let a2 = a1 + 45; a2 <= a1 + 100; a2 += 6) for (let a3 = a2 + 25; a3 <= a2 + 75; a3 += 8) {
      lay(f, [a1, a2, a3].map((c) => bend(c, SPREAD[f])), { rest: A, now: A });
      const c = over(f).reduce((s, x) => s + (x > 0.8 ? (x - 0.8) * 3 : 0.8 - x), 0);
      if (c < b.cost) b = { cost: c, a: [a1, a2, a3] };
    }
    cost += b.cost;
    curl[f] = b.a;
  }
  if (cost < best.cost) best = { cost, C: at, curl, off };
}
C = best.C;
console.log('handle', best.off, 'from the knuckles, fit', best.cost.toFixed(1));
for (const f of [2, 3, 4, 5]) {
  lay(f, best.curl[f].map((c) => bend(c, SPREAD[f])), { rest: A, now: A });
  console.log('finger', f, best.curl[f], 'mm inside the handle, bone by bone:', over(f).map((x) => x.toFixed(1)));
}
// The thumb lies over the near side, along the handle.
lay(1, [dir(0.42, 0.8, 0.42), dir(0.5, 0.72, 0.5), dir(0.72, 0.42, 0.55)], { rest: N, now: dir(-0.5, 0.75, -0.2) });
console.log('thumb', over(1).map((x) => x.toFixed(1)));

const posed = new Map();
for (const [i, list] of vw) {
  let q = [0, 0, 0];
  let sum = 0;
  for (const [b, w] of list) {
    const m = moves.get(b);
    q = add(q, scale(m ? m(P[i]) : P[i], w));
    sum += w;
  }
  posed.set(i, scale(q, 1 / sum));
}

// ---------- the piece kept: the hand and the forearm up to near the elbow ----------

const elbow = head('lowerarm01');
const along = norm(sub(wrist, elbow));
const reach = len(sub(wrist, elbow));
const isHand = (b) => HAND.includes(b);
const keep = (i) => vw.has(i) && share(i, (b) => isHand(b) || ARM.includes(b)) > 0.6 && dot(sub(P[i], elbow), along) > reach * 0.12;
const quads = faces.filter((f) => f.every(keep));

const Y = norm(sub(N, scale(X, dot(N, X))));
const Z = cross(X, Y);
const flip = dot(Z, F) < 0 ? -1 : 1;
const local = (p) => { const d = sub(p, C); return [dot(d, X), dot(d, Y), dot(d, Z) * flip]; };
const localDir = (d) => [dot(d, X), dot(d, Y), dot(d, Z) * flip];

const ids = [...new Set(quads.flat())];
const at = new Map(ids.map((i, k) => [i, k]));
const pts = ids.map((i) => local(posed.get(i)));
const info = ids.map((i) => ({ hand: share(i, isHand), low: share(i, (b) => b === 'lowerarm02'), rest: P[i] }));
const polys = quads.map((f) => f.map((i) => at.get(i)));

/** Triangles, wound to face outwards. */
const triangles = (list) => list.flatMap((f) => (flip < 0 ? [f[0], f[2], f[1], f[0], f[3], f[2]] : [f[0], f[1], f[2], f[0], f[2], f[3]]));
const normals = (p, tri) => {
  const n = p.map(() => [0, 0, 0]);
  for (let t = 0; t < tri.length; t += 3) {
    const [a, b, c] = [tri[t], tri[t + 1], tri[t + 2]];
    const k = cross(sub(p[b], p[a]), sub(p[c], p[a]));
    for (const v of [a, b, c]) n[v] = add(n[v], k);
  }
  return n.map(norm);
};

// ---------- shade, warmth and nails ----------

/** How open the sky is above each point, from rays against the mesh and the handle. */
function openness(p, n, tri) {
  const rays = [];
  for (let i = 0; i < 40; i++) {
    const z = 1 - (2 * (i + 0.5)) / 40;
    const a = i * 2.39996;
    const r = Math.sqrt(1 - z * z);
    rays.push([Math.cos(a) * r, Math.sin(a) * r, z]);
  }
  const T = [];
  for (let t = 0; t < tri.length; t += 3) {
    const a = p[tri[t]];
    T.push([a, sub(p[tri[t + 1]], a), sub(p[tri[t + 2]], a), mid([a, p[tri[t + 1]], p[tri[t + 2]]])]);
  }
  const REACH = 0.04;
  return p.map((q, v) => {
    const o = add(q, scale(n[v], 0.0006));
    const close = T.filter((t) => len(sub(t[3], o)) < REACH + 0.01);
    let open = 0;
    let sum = 0;
    for (const d of rays) {
      const c = dot(d, n[v]);
      if (c <= 0.05) continue;
      sum += c;
      let hit = REACH;
      for (const [a, e1, e2] of close) {
        const h = cross(d, e2);
        const det = dot(e1, h);
        if (Math.abs(det) < 1e-12) continue;
        const s = sub(o, a);
        const u = dot(s, h) / det;
        if (u < 0 || u > 1) continue;
        const k = cross(s, e1);
        const w = dot(d, k) / det;
        if (w < 0 || u + w > 1) continue;
        const l = dot(e2, k) / det;
        if (l > 1e-5 && l < hit) hit = l;
      }
      open += c * (hit / REACH);
    }
    return sum ? open / sum : 1;
  });
}

const clamp = (x) => Math.max(0, Math.min(1, x));
const ramp = (x, a, b) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Nail (0..1) and knuckle warmth (0..1) from where a point sits on its finger at rest. */
function marks(rest) {
  let nail = 0;
  let warm = 0;
  for (const f of [1, 2, 3, 4, 5]) {
    const h = head(`finger${f}-3`);
    const t = tail(`finger${f}-3`);
    const d = sub(t, h);
    const L = len(d);
    const u = norm(d);
    // The back of this finger, away from where it bends.
    const h2 = head(`finger${f}-2`);
    const before = norm(sub(h, h2));
    let bends = sub(u, scale(before, dot(u, before)));
    if (len(bends) < 0.05) bends = N;
    let back = scale(norm(f === 1 ? bends : N), -1);
    back = norm(sub(back, scale(u, dot(back, u))));
    const side = cross(u, back);
    const q = sub(rest, h);
    const a = dot(q, u) / L;
    const s = dot(q, side);
    const b = dot(q, back);
    const w = f === 1 ? 0.0078 : f === 5 ? 0.0048 : 0.0058;
    if (a > 0 && a < 1.5 && len(sub(q, scale(u, dot(q, u)))) < 0.02) nail = Math.max(nail, ramp(a, 0.46, 0.54) * (1 - ramp(a, 1.1, 1.2)) * (1 - ramp(Math.abs(s), w * 0.85, w * 1.1)) * ramp(b, 0.002, 0.0035));
    for (const [j, r] of [[h2, 0.013], [h, 0.01], [head(`finger${f}-1`), 0.016]]) {
      const e = sub(rest, j);
      if (dot(e, back) > 0) warm = Math.max(warm, 1 - ramp(len(e), r * 0.5, r * 1.6));
    }
  }
  return { nail, warm };
}

const Q = 1 / 20000;
const pack = (p, list, polyList) => {
  const tri = triangles(polyList);
  const n = normals(p, tri);
  const open = openness(p, n, tri);
  const pos = Int16Array.from(p.flat().map((x) => Math.round(x / Q)));
  const nor = Int8Array.from(n.flat().map((x) => Math.round(x * 127)));
  // Per vertex: hand share, lower-forearm share, openness, nail, warmth.
  const look = Uint8Array.from(list.flatMap((x, i) => { const m = marks(x.rest); return [x.hand, x.low, open[i], m.nail, m.warm].map((k) => Math.round(clamp(k) * 255)); }));
  return { pos, nor, look, index: Uint16Array.from(tri) };
};
const mesh = pack(pts, info, polys);
const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
const out = (d) => `{ pos: '${b64(d.pos)}', nor: '${b64(d.nor)}', look: '${b64(d.look)}', index: '${b64(d.index)}' }`;
const r4 = (v) => v.map((x) => Math.round(x * 10000) / 10000);
const ts = `// Generated by tools/bake-grip.mjs from the MakeHuman base mesh, skeleton and weights, which are
// CC0 1.0 (makehumancommunity/makehuman, LICENSE.md section C). Do not edit.
/* eslint-disable */
export const GRIP = {
  quant: ${1 / Q},
  handle: ${HANDLE},
  wrist: ${JSON.stringify(r4(local(wrist)))},
  elbow: ${JSON.stringify(r4(local(elbow)))},
  /** Out of the back of the hand, for a watch or a cuff. */
  back: ${JSON.stringify(r4(localDir(scale(N, -1))))},
  mesh: ${out(mesh)},
} as const;
`;
fs.writeFileSync(OUT, ts);
console.log(mesh.index.length / 3, 'tris;', (ts.length / 1024).toFixed(0), 'KB; flip', flip, 'wrist', r4(local(wrist)), 'elbow', r4(local(elbow)));
