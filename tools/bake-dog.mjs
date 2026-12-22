#!/usr/bin/env node
/**
 * Bakes Sheru, the game's dog, from Quaternius's animated Shiba Inu (CC0 1.0).
 *
 * The model is part of Quaternius's Ultimate Animated Animals pack, "License CC0"
 * (https://quaternius.com). It is read from the npm package @netforge/asset-library-files, which
 * redistributes it unchanged in shape under the same CC0 dedication (see NOTICE in the package).
 *
 * What it does:
 *  1. Poses the mesh in its rest pose at the game's size, facing +z, paws on y = 0.
 *  2. Reshapes it from a stocky Shiba into a lean street dog: narrower, a tucked waist, longer legs.
 *  3. Smooths the faceted model with one round of Loop subdivision, carrying the skin weights and
 *     the coat's light patches along, then simplifies it to a budget.
 *  4. Keeps the 38 bones that move the skin (the IK helpers are dropped, the paws hang from the
 *     legs) and samples the clips the game uses as local rotations and offsets.
 *
 * Writes src/render3d/dogData.ts. Run: NODE_USE_ENV_PROXY=1 node tools/bake-dog.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CACHE = path.join(ROOT, 'tools/.cache/dog');
const TGZ = 'https://registry.npmjs.org/@netforge/asset-library-files/-/asset-library-files-0.2.0.tgz';
const ENTRY = 'package/library/lowpoly/shiba.glb';
const SHA = '4c528f41f5a8adf53ee4e80fb2786a4d2fc2b1330535e685e421b570e5c83575';
const OUT = path.join(ROOT, 'src/render3d/dogData.ts');

/** Ear-tip height in metres, and triangles kept (Low quality gets the coarse index). */
const HEIGHT = 0.86;
const TRIS = 3600;
const TRIS_LOW = 1500;
const Q = 20000;
/** Clips kept, and how many samples of each (loops: the last sample is not the first again). */
const CLIPS = [['Idle', 12, 1], ['Idle_2', 12, 1], ['Idle_2_HeadLow', 16, 1], ['Eating', 12, 1], ['Walk', 16, 1], ['Gallop', 14, 1], ['Attack', 14, 0], ['Gallop_Jump', 12, 0]];

async function model() {
  const file = path.join(CACHE, ENTRY);
  if (!fs.existsSync(file)) {
    fs.mkdirSync(CACHE, { recursive: true });
    const res = await fetch(TGZ);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const tgz = path.join(CACHE, 'pack.tgz');
    fs.writeFileSync(tgz, Buffer.from(await res.arrayBuffer()));
    execFileSync('tar', ['xzf', tgz, '-C', CACHE, ENTRY]);
    fs.unlinkSync(tgz);
  }
  const buf = fs.readFileSync(file);
  if (crypto.createHash('sha256').update(buf).digest('hex') !== SHA) throw new Error('the model is not the one this was written for');
  return buf;
}

const buf = await model();
await MeshoptDecoder.ready;
await MeshoptSimplifier.ready;
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const gltf = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
const scene = gltf.scene;
scene.updateMatrixWorld(true);

// ---------- Mesh in the rest pose ----------
const meshes = [];
scene.traverse((o) => o.isSkinnedMesh && meshes.push(o));
const allBones = meshes[0].skeleton.bones;
const v = new THREE.Vector3();
const parts = meshes.map((m) => {
  const g = m.geometry;
  const p = [];
  const w = [];
  const J = g.getAttribute('skinIndex');
  const W = g.getAttribute('skinWeight');
  for (let i = 0; i < J.count; i++) {
    m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
    p.push([v.x, v.y, v.z]);
    const map = new Map();
    for (let k = 0; k < 4; k++) {
      const x = W.getComponent(i, k);
      if (x > 0) map.set(J.getComponent(i, k), (map.get(J.getComponent(i, k)) ?? 0) + x);
    }
    w.push(map);
  }
  return { name: m.material.name, p, w, idx: Array.from(g.index.array) };
});
const box = new THREE.Box3();
for (const q of parts) for (const a of q.p) box.expandByPoint(v.set(...a));
const S = HEIGHT / (box.max.y - box.min.y);
const y0 = box.min.y;

const bone = (n) => allBones.find((b) => THREE.PropertyBinding.sanitizeNodeName(n) === b.name || b.name === n);
const at = (n) => bone(n).getWorldPosition(new THREE.Vector3());
const hipZ = at('BackShoulder.L').z;
const chestZ = at('FrontShoulder.L').z;
const spineY = at('Torso').y;
const elbowY = at('FrontLowerLeg.L').y;
/** Street dog, not show dog. Works on model units, before scaling. */
function reshape([x, y, z], joints) {
  const legs = joints ? 0 : 1;
  let nx = x * 0.84;
  let ny = y;
  // The waist, between the ribs and the hips, tucks up and in.
  const u = (z - hipZ) / (chestZ - hipZ);
  const waist = Math.exp(-(((u - 0.32) / 0.3) ** 2));
  if (legs && y < spineY && y > elbowY) ny += (spineY - y) * 0.3 * waist;
  if (legs && y > elbowY) nx *= 1 - 0.16 * waist;
  // Longer below the elbow.
  const k = 1.12;
  ny = ny < elbowY ? y0 + (ny - y0) * k : y0 + (elbowY - y0) * k + (ny - elbowY);
  return [nx * S, (ny - y0) * S, z * S];
}

// ---------- Loop subdivision ----------
function weld(ps) {
  const key = new Map();
  const P = [];
  const W = [];
  const M = [];
  const T = [];
  for (const { p, w, idx, light } of ps) {
    const map = p.map((a, i) => {
      const k = a.map((c) => Math.round(c * 2e4)).join(',');
      let j = key.get(k);
      if (j === undefined) {
        j = P.push(a) - 1;
        key.set(k, j);
        W.push(w[i]);
        M.push([0, 0]);
      }
      return j;
    });
    for (let i = 0; i < idx.length; i += 3) {
      const t = [map[idx[i]], map[idx[i + 1]], map[idx[i + 2]]];
      if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue;
      T.push(t);
      for (const q of t) {
        M[q][0] += light;
        M[q][1]++;
      }
    }
  }
  return { P, W, M: M.map(([a, n]) => (n ? a / n : 0)), T };
}
function mixW(list) {
  const out = new Map();
  for (const [w, k] of list) for (const [j, x] of w) out.set(j, (out.get(j) ?? 0) + x * k);
  return out;
}
function loop({ P, W, M, T }) {
  const edges = new Map();
  const ek = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`);
  for (const [a, b, c] of T) for (const [x, y, z] of [[a, b, c], [b, c, a], [c, a, b]]) {
    const k = ek(x, y);
    if (!edges.has(k)) edges.set(k, { x, y, opp: [] });
    edges.get(k).opp.push(z);
  }
  const nb = P.map(() => new Set());
  const rim = P.map(() => []);
  for (const e of edges.values()) {
    nb[e.x].add(e.y);
    nb[e.y].add(e.x);
    if (e.opp.length === 1) {
      rim[e.x].push(e.y);
      rim[e.y].push(e.x);
    }
  }
  const mix = (list) => [0, 1, 2].map((c) => list.reduce((s, [p, k]) => s + p[c] * k, 0));
  const NP = P.map((p, i) => {
    if (rim[i].length === 2) return mix([[p, 0.75], [P[rim[i][0]], 0.125], [P[rim[i][1]], 0.125]]);
    const n = nb[i].size;
    if (rim[i].length || n < 3) return p;
    // Half the usual pull, so ears, toes and muzzle keep their points.
    const beta = 0.55 * (n === 3 ? 3 / 16 : 3 / (8 * n));
    return mix([[p, 1 - n * beta], ...[...nb[i]].map((j) => [P[j], beta])]);
  });
  const NW = W.slice();
  const NM = M.slice();
  for (const e of edges.values()) {
    e.id = NP.length;
    NP.push(e.opp.length === 2 ? mix([[P[e.x], 0.375], [P[e.y], 0.375], [P[e.opp[0]], 0.125], [P[e.opp[1]], 0.125]]) : mix([[P[e.x], 0.5], [P[e.y], 0.5]]));
    NW.push(mixW([[W[e.x], 0.5], [W[e.y], 0.5]]));
    NM.push((M[e.x] + M[e.y]) / 2);
  }
  const NT = [];
  for (const [a, b, c] of T) {
    const ab = edges.get(ek(a, b)).id;
    const bc = edges.get(ek(b, c)).id;
    const ca = edges.get(ek(c, a)).id;
    NT.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
  }
  return { P: NP, W: NW, M: NM, T: NT };
}

/** Paint codes above the coat's 0..1 light mask. */
const PAINT = { Black: 2, Eyes_White: 3, Eyes_Pupil: 4, Eyes_Black: 5 };
const body = loop(weld(parts.filter((q) => q.name === 'Main' || q.name === 'Main_Light').map((q) => ({ ...q, light: q.name === 'Main_Light' ? 1 : 0 }))));
body.P = body.P.map((p) => reshape(p));
const extras = parts.filter((q) => PAINT[q.name]).map((q) => {
  let m = weld([{ ...q, light: 0 }]);
  if (q.name === 'Black') m = loop(m);
  m.P = m.P.map((p) => reshape(p));
  m.M = m.M.map(() => PAINT[q.name]);
  // The eye is three layers lying on each other: stand each a little proud of the last.
  const out = { Eyes_White: 0.001, Eyes_Pupil: 0.0028, Eyes_Black: 0.0046 }[q.name] ?? 0;
  m.P = m.P.map(([x, y, z]) => [x + Math.sign(x) * out * 0.8, y, z + out * 0.6]);
  return m;
});

/** The face and paws keep their detail; the flanks give theirs up first. */
const simp = (tris, target) => {
  const pos = new Float32Array(body.P.flat());
  const headZ = (at('Head').z) * S - 0.03;
  const attr = new Float32Array(body.P.length * 2);
  body.P.forEach((p, i) => {
    attr[i * 2] = body.M[i];
    attr[i * 2 + 1] = p[2] > headZ ? p[0] * 40 : 0;
  });
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(tris), pos, 3, attr, 2, [0.02, 0.02], null, target * 3, 0.2);
  return Array.from(idx);
};
const high = simp(body.T.flat(), TRIS);
const low = simp(high, TRIS_LOW);

const P = [];
const W = [];
const M = [];
const H = [];
const L = [];
const used = new Map();
for (const i of high) {
  if (!used.has(i)) {
    used.set(i, P.push(body.P[i]) - 1);
    W.push(body.W[i]);
    M.push(body.M[i]);
  }
  H.push(used.get(i));
}
for (const i of low) L.push(used.get(i));
for (const e of extras) {
  const o = P.length;
  P.push(...e.P);
  W.push(...e.W);
  M.push(...e.M);
  for (const t of e.T) {
    H.push(...t.map((k) => k + o));
    L.push(...t.map((k) => k + o));
  }
}

// ---------- Bones ----------
const weighted = new Set(W.flatMap((w) => [...w.keys()]));
const names = allBones.map((b) => b.name);
const PAW = { FFBL: 'BackLowerLegL', FFL: 'FrontLowerLegL', FFBR: 'BackLowerLegR', FFR: 'FrontLowerLegR' };
const keep = [];
const order = [];
scene.traverse((o) => names.includes(o.name) && order.push(o));
for (const b of order) if (!PAW[b.name] && !/^(IK|PoleTarget)/.test(b.name)) keep.push(b);
for (const b of order) if (PAW[b.name]) keep.push(b);
const slot = new Map(keep.map((b, i) => [b.name, i]));
const parent = keep.map((b) => {
  if (PAW[b.name]) return slot.get(PAW[b.name]);
  for (let p = b.parent; p; p = p.parent) if (slot.has(p.name)) return slot.get(p.name);
  return -1;
});
/** Where skin weights on dropped helpers go. */
const home = names.map((n) => slot.get(n) ?? slot.get({ IKFrontLegL: 'FFL', IKFrontLegR: 'FFR', IKBackLegL: 'FFBL', IKBackLegR: 'FFBR' }[n] ?? 'Body'));
for (const i of weighted) if (!slot.has(names[i]) && !names[i].startsWith('IK')) console.warn('weights on dropped bone', names[i]);

/** Every kept bone's local rotation and offset, in game units, as the scene stands now. */
function sample() {
  scene.updateMatrixWorld(true);
  const world = keep.map((b) => {
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    b.matrixWorld.decompose(p, q, new THREE.Vector3());
    p.set(...reshape([p.x, p.y, p.z], true));
    return { p, q };
  });
  return world.map((w, i) => {
    const par = parent[i] < 0 ? null : world[parent[i]];
    if (!par) return { q: w.q, p: w.p };
    const inv = par.q.clone().invert();
    return { q: inv.clone().multiply(w.q), p: w.p.clone().sub(par.p).applyQuaternion(inv) };
  });
}
const rest = sample();
const mixer = new THREE.AnimationMixer(scene);
const clips = CLIPS.map(([name, n, looped]) => {
  const clip = gltf.animations.find((a) => a.name === name);
  mixer.stopAllAction();
  mixer.clipAction(clip).play();
  const frames = [];
  for (let i = 0; i < n; i++) {
    mixer.setTime(Math.min(clip.duration - 1e-4, (clip.duration * i) / (looped ? n : n - 1)));
    frames.push(sample());
  }
  return { name, n, looped, duration: clip.duration, frames };
});
// Offsets are stored only for the bones that really move along; the rest keep their rest offset.
const slides = keep.map((_, i) => i).filter((i) => clips.some((c) => c.frames.some((f) => f[i].p.distanceTo(rest[i].p) > 0.012)));

const i16 = (a) => Buffer.from(new Int16Array(a.map((x) => Math.max(-32767, Math.min(32767, Math.round(x))))).buffer).toString('base64');
const u16 = (a) => Buffer.from(new Uint16Array(a).buffer).toString('base64');
const u8 = (a) => Buffer.from(new Uint8Array(a).buffer).toString('base64');
const si = [];
const sw = [];
for (const w of W) {
  const m = new Map();
  for (const [j, x] of w) m.set(home[j], (m.get(home[j]) ?? 0) + x);
  const top = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sum = top.reduce((s, [, x]) => s + x, 0) || 1;
  for (let k = 0; k < 4; k++) {
    si.push(top[k]?.[0] ?? 0);
    sw.push(Math.round(((top[k]?.[1] ?? 0) / sum) * 255));
  }
}
const quats = (fr) => fr.flatMap((f) => f.flatMap(({ q }) => [q.x, q.y, q.z, q.w].map((x) => x * 32767)));
const offs = (fr) => fr.flatMap((f) => slides.flatMap((i) => [f[i].p.x * Q, f[i].p.y * Q, f[i].p.z * Q]));
const out = `// Generated by tools/bake-dog.mjs. Do not edit.
// Mesh, skeleton and clips from Quaternius's animated Shiba Inu (CC0 1.0), reshaped for this game.
/* eslint-disable */
export const DOG_Q = ${Q};
export const DOG_BONES = ${JSON.stringify(keep.map((b) => b.name))} as const;
export const DOG_PARENT = ${JSON.stringify(parent)};
export const DOG_SLIDES = ${JSON.stringify(slides)};
export const DOG_MESH = {
  pos: '${i16(P.flat().map((x) => x * Q))}',
  paint: '${u8(M.map((m) => (m >= 2 ? 250 + m : Math.round(m * 200))))}',
  joints: '${u8(si)}',
  weights: '${u8(sw)}',
  index: '${u16(H)}',
  indexLow: '${u16(L)}',
};
export const DOG_REST = { q: '${i16(quats([rest]))}', p: '${i16(rest.flatMap(({ p }) => [p.x * Q, p.y * Q, p.z * Q]))}' };
export const DOG_CLIPS = {
${clips.map((c) => `  ${c.name}: { n: ${c.n}, loop: ${!!c.looped}, duration: ${c.duration.toFixed(3)}, q: '${i16(quats(c.frames))}', p: '${i16(offs(c.frames))}' },`).join('\n')}
};
`;
fs.writeFileSync(OUT, out);
console.log(`verts ${P.length} tris ${H.length / 3} low ${L.length / 3} bones ${keep.length} slides ${slides.map((i) => keep[i].name)} size ${(out.length / 1024).toFixed(0)} KB`);
