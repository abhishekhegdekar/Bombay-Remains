#!/usr/bin/env node
/**
 * Bakes the game's human bodies from the MakeHuman base mesh.
 *
 * The MakeHuman *assets* (base mesh, skeleton, skin weights and shape targets) are released under
 * CC0 1.0 (see LICENSE.md in the makehumancommunity/makehuman repository, section C). Only those
 * data files are read here; none of MakeHuman's (AGPL) program code is used.
 *
 * What it does:
 *  1. Builds six body types from the base mesh and the race/gender/age targets: man, woman, boy,
 *     girl, old man, old woman (a mix of the asian, caucasian and african targets).
 *  2. Lowers the arms from MakeHuman's A pose to the game's rest pose (hanging at the sides) by
 *     skinning the mesh with MakeHuman's own weights.
 *  3. Scales each body to the game's figure frame (feet at y 0, crown at 1.78, facing +z).
 *  4. Simplifies the shared topology with meshoptimizer (face and hands weighted up so they keep
 *     their detail) and keeps the eyeballs.
 *  5. Folds MakeHuman's 139 weighted bones onto the game's 15 joint groups.
 *  6. Bakes face shapes (jaw open, smile, frown, brows up, brows knit, blink) as morph deltas.
 *
 * Writes src/render3d/humanData.ts. Run: NODE_USE_ENV_PROXY=1 node tools/bake-human.mjs
 * (downloads into tools/.cache/makehuman on the first run).
 */
import fs from 'node:fs';
import path from 'node:path';
import { MeshoptSimplifier } from 'meshoptimizer';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CACHE = path.join(ROOT, 'tools/.cache/makehuman');
const SRC = 'https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data/';
const OUT = path.join(ROOT, 'src/render3d/humanData.ts');

/** Triangles kept for the body (the eyes come on top). */
const TARGET_TRIS = Number(process.env.TRIS ?? 6900);
/** Crown height of every baked body in figure units (the Look's height scales it in game). */
const CROWN = 1.78;
/** Fixed-point scale for positions: 1/8000 m steps. */
const Q = 8000;
/** A South Asian look from MakeHuman's three race targets. */
const RACE = { asian: 0.42, caucasian: 0.4, african: 0.18 };

async function get(rel) {
  const file = path.join(CACHE, path.basename(rel));
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8');
  fs.mkdirSync(CACHE, { recursive: true });
  const res = await fetch(SRC + rel);
  if (!res.ok) throw new Error(`${rel}: HTTP ${res.status}`);
  const text = await res.text();
  fs.writeFileSync(file, text);
  return text;
}

// ---------- MakeHuman data ----------

function parseObj(text) {
  const v = [];
  const vt = [];
  const headUv = new Map();
  const groups = new Map();
  let g = '';
  for (const line of text.split('\n')) {
    if (line.startsWith('v ')) {
      const p = line.split(/\s+/);
      v.push(+p[1], +p[2], +p[3]);
    } else if (line.startsWith('vt ')) {
      const p = line.split(/\s+/);
      vt.push(+p[1], +p[2]);
    } else if (line.startsWith('g ')) g = line.slice(2).trim();
    else if (line.startsWith('f ')) {
      const corners = line.trim().split(/\s+/).slice(1).map((t) => t.split('/').map((x) => parseInt(x, 10) - 1));
      const f = corners.map((c) => c[0]);
      // Picture coordinates, for the head alone: its island is one piece in front (the seam is at the
      // back, under the hair), so one pair a vertex is enough.
      if (g === 'body' && corners.every((c) => vt[c[1] * 2] > 0.63 && vt[c[1] * 2 + 1] > 0.14 && vt[c[1] * 2 + 1] < 0.84)) for (const [i, t] of corners) if (!headUv.has(i)) headUv.set(i, [vt[t * 2], 1 - vt[t * 2 + 1]]);
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(f);
    }
  }
  return { v: Float64Array.from(v), groups, headUv };
}

function parseTarget(text) {
  const out = [];
  for (const line of text.split('\n')) {
    if (!line || line[0] === '#') continue;
    const p = line.trim().split(/\s+/);
    if (p.length < 4) continue;
    out.push([parseInt(p[0], 10), +p[1], +p[2], +p[3]]);
  }
  return out;
}

const targetCache = new Map();
async function target(rel) {
  if (!targetCache.has(rel)) targetCache.set(rel, parseTarget(await get(rel.startsWith('/') ? 'targets' + rel : 'targets/macrodetails/' + rel)));
  return targetCache.get(rel);
}

async function shape(base, parts) {
  const p = Float64Array.from(base);
  for (const [rel, w] of parts) {
    for (const [i, dx, dy, dz] of await target(rel)) {
      p[i * 3] += dx * w;
      p[i * 3 + 1] += dy * w;
      p[i * 3 + 2] += dz * w;
    }
  }
  return p;
}

const raceMix = (sex, age) => Object.entries(RACE).map(([r, w]) => [`${r}-${sex}-${age}.target`, w]);

// ---------- small vector maths ----------

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => scale(a, 1 / (len(a) || 1));

/** Rotation matrix (row-major 3x3) about unit axis by angle. */
function axisAngle(ax, ang) {
  const [x, y, z] = ax;
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const t = 1 - c;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
}
/** The rotation that turns direction a onto direction b. */
function between(a, b) {
  const u = norm(a);
  const v = norm(b);
  const ax = cross(u, v);
  const s = len(ax);
  if (s < 1e-9) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  return axisAngle(scale(ax, 1 / s), Math.atan2(s, dot(u, v)));
}
const mulMV = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
const mulMM = (a, b) => {
  const r = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  return r;
};
/** A rigid move: rotate by m about pivot c. */
const rigid = (m, c) => ({ m, c });
const applyRigid = (r, p) => add(mulMV(r.m, sub(p, r.c)), r.c);
/** r2 after r1. */
function chain(r1, r2) {
  // x -> r2(r1(x)) = m2 (m1 (x - c1) + c1 - c2) + c2 = m2 m1 (x - c1) + m2 (c1 - c2) + c2
  const m = mulMM(r2.m, r1.m);
  const t = add(mulMV(r2.m, sub(r1.c, r2.c)), r2.c);
  // Express as rotation about c1: x -> m (x - c1) + t
  return { m, c: r1.c, t };
}
function applyAny(r, p) {
  if (r.t) return add(mulMV(r.m, sub(p, r.c)), r.t);
  return applyRigid(r, p);
}

// ---------- the bake ----------

await MeshoptSimplifier.ready;
const obj = parseObj(await get('3dobjs/base.obj'));
const skel = JSON.parse(await get('rigs/default.mhskel'));
const mhw = JSON.parse(await get('rigs/default_weights.mhw')).weights;
const NV = obj.v.length / 3;
/** The person's own vertices come first; the rest are helper shapes. */
const BODY_VERTS = 13380;

// Per-vertex MakeHuman weights.
const vw = Array.from({ length: NV }, () => []);
for (const [bone, list] of Object.entries(mhw)) for (const [i, w] of list) vw[i].push([bone, w]);
// The helper shapes that clothes hang on (tights, a skirt) come with weights that add up to about
// half: brought up to one, so clothes follow the arms and legs all the way.
for (let i = BODY_VERTS; i < NV; i++) {
  const sum = vw[i].reduce((s, [, w]) => s + w, 0);
  if (sum > 0 && sum < 0.95) vw[i] = vw[i].map(([b, w]) => [b, w / sum]);
}

const jointAt = (P, name) => {
  const ids = skel.joints[name];
  const s = [0, 0, 0];
  for (const i of ids) {
    s[0] += P[i * 3];
    s[1] += P[i * 3 + 1];
    s[2] += P[i * 3 + 2];
  }
  return scale(s, 1 / ids.length);
};
const headOf = (P, bone) => jointAt(P, skel.bones[bone].head);
const tailOf = (P, bone) => jointAt(P, skel.bones[bone].tail);

const ARM_UPPER = ['upperarm01', 'upperarm02'];
const ARM_LOWER = ['lowerarm01', 'lowerarm02', 'wrist', 'metacarpal1', 'metacarpal2', 'metacarpal3', 'metacarpal4', ...[1, 2, 3, 4, 5].flatMap((f) => [1, 2, 3].map((k) => `finger${f}-${k}`))];

const LEG = ['upperleg01', 'upperleg02', 'lowerleg01', 'lowerleg02', 'foot', ...[1, 2, 3, 4, 5].flatMap((t) => [1, 2, 3].map((k) => `toe${t}-${k}`))];

/**
 * Lowers the arms to hang at the sides, a little out from the hips with a soft bend at the elbow,
 * palms turned to the thighs. Linear blend skinning with MakeHuman's weights.
 */
function repose(P) {
  const moves = new Map();
  for (const sd of ['L', 'R']) {
    const S = headOf(P, `upperarm01.${sd}`);
    const E = headOf(P, `lowerarm01.${sd}`);
    const W = headOf(P, `wrist.${sd}`);
    const sx = Math.sign(S[0]);
    const out = 0.11;
    const down = norm([sx * Math.sin(out), -Math.cos(out), 0.02]);
    const r1 = rigid(between(sub(E, S), down), S);
    const E1 = applyRigid(r1, E);
    const W1 = applyRigid(r1, W);
    // The forearm hangs nearly straight, angled forward a touch, as a relaxed arm does.
    const fore = norm([sx * Math.sin(out * 0.6), -Math.cos(0.16), Math.sin(0.16)]);
    let m2 = between(sub(W1, E1), fore);
    // Twist the forearm about its own axis so the palm faces the thigh.
    const twist = axisAngle(fore, -sx * 0.25);
    m2 = mulMM(twist, m2);
    const r2 = rigid(m2, E1);
    const both = chain(r1, r2);
    for (const b of ARM_UPPER) moves.set(`${b}.${sd}`, r1);
    for (const b of ARM_LOWER) moves.set(`${b}.${sd}`, both);
    // The legs stand under the hips: MakeHuman's are set wide apart.
    const Hp = headOf(P, `upperleg01.${sd}`);
    const A = headOf(P, `foot.${sd}`);
    const rl = rigid(between(sub(A, Hp), [sx * Math.sin(0.025), -1, 0]), Hp);
    for (const b of LEG) moves.set(`${b}.${sd}`, rl);
  }
  const out = Float64Array.from(P);
  /** How each vertex's surroundings turned (3 x 3), for the clothes that stand off it. */
  const turn = new Float32Array(NV * 9);
  for (let i = 0; i < NV; i++) {
    for (const [b, w] of vw[i]) {
      const m = moves.get(b)?.m ?? [1, 0, 0, 0, 1, 0, 0, 0, 1];
      for (let k = 0; k < 9; k++) turn[i * 9 + k] += m[k] * w;
    }
    const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
    let acc = [0, 0, 0];
    let wsum = 0;
    for (const [b, w] of vw[i]) {
      const r = moves.get(b);
      acc = add(acc, scale(r ? applyAny(r, p) : p, w));
      wsum += w;
    }
    if (wsum < 1) acc = add(acc, scale(p, 1 - wsum));
    else acc = scale(acc, 1 / wsum);
    out[i * 3] = acc[0];
    out[i * 3 + 1] = acc[1];
    out[i * 3 + 2] = acc[2];
  }
  // Joint vertices (helpers) carry no weights: move them with the bone they mark.
  const jointMoves = (name, p) => {
    const bone = name.split('____')[0];
    const r = moves.get(bone);
    // A bone's head sits at its parent's tail: the head joint moves with the parent's move.
    if (name.endsWith('____head')) {
      const parent = skel.bones[bone]?.parent;
      const rp = parent ? moves.get(parent) : undefined;
      return rp ? applyAny(rp, p) : p;
    }
    return r ? applyAny(r, p) : p;
  };
  const joints = (name) => jointMoves(name, jointAt(P, name));
  return { P: out, joints, turn };
}

/** The game's joint groups, and which MakeHuman bones fold onto each (by side: the game's L is -x). */
const GAME_BONES = ['hips', 'torso', 'head', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'legL', 'legR', 'shinL', 'shinR', 'footL', 'footR'];
function gameBone(mhBone, x) {
  const side = mhBone.endsWith('.L') ? 'R' : mhBone.endsWith('.R') ? 'L' : x < 0 ? 'L' : 'R';
  const b = mhBone.replace(/\.(L|R)$/, '');
  if (b === 'root' || b === 'pelvis' || b === 'spine05') return 'hips';
  if (/^spine0[1-4]$/.test(b) || b === 'clavicle' || b === 'breast' || b === 'shoulder01' || b === 'neck01') return 'torso';
  if (b === 'upperarm01' || b === 'upperarm02') return 'arm' + side;
  if (b === 'lowerarm01' || b === 'lowerarm02') return 'fore' + side;
  if (b === 'wrist' || b.startsWith('metacarpal') || b.startsWith('finger')) return 'hand' + side;
  if (b === 'upperleg01' || b === 'upperleg02') return 'leg' + side;
  if (b === 'lowerleg01' || b === 'lowerleg02') return 'shin' + side;
  if (b === 'foot' || b.startsWith('toe')) return 'foot' + side;
  return 'head';
}

const ideal = (sex, age, w) => [[`proportions/${sex}-${age}-averagemuscle-averageweight-idealproportions.target`, w]];
/** The same shape on both sides of the face. */
const pair = (rel, w) => ['l', 'r'].map((s) => [`/${rel.replace('*', s)}.target`, w]);
const one = (rel, w) => [[`/${rel}.target`, w]];
/**
 * The game's own faces, on top of the plain average: eyes a little larger and more open, a finer
 * nose, fuller lips and clean cheekbones, so people read as warm and drawn with care.
 */
const FACE = {
  man: [...pair('eyes/*-eye-scale-incr', 0.4), ...pair('eyes/*-eye-height2-incr', 0.35), ...one('nose/nose-scale-horiz-decr', 0.3), ...one('nose/nose-flaring-decr', 0.4), ...one('chin/chin-prominent-incr', 0.25), ...one('chin/chin-bones-incr', 0.3), ...pair('cheek/*-cheek-bones-incr', 0.35), ...one('head/head-fat-decr', 0.35), ...one('mouth/mouth-lowerlip-volume-incr', 0.2)],
  woman: [...pair('eyes/*-eye-scale-incr', 0.75), ...pair('eyes/*-eye-height2-incr', 0.5), ...pair('eyes/*-eye-corner1-up', 0.3), ...one('nose/nose-scale-horiz-decr', 0.55), ...one('nose/nose-flaring-decr', 0.5), ...one('nose/nose-point-up', 0.25), ...one('head/head-oval', 0.45), ...one('chin/chin-width-decr', 0.4), ...pair('cheek/*-cheek-bones-incr', 0.35), ...one('mouth/mouth-lowerlip-volume-incr', 0.35), ...one('mouth/mouth-upperlip-volume-incr', 0.3), ...one('mouth/mouth-angles-up', 0.2)],
  child: [...pair('eyes/*-eye-scale-incr', 0.8), ...pair('eyes/*-eye-height2-incr', 0.5), ...one('nose/nose-scale-horiz-decr', 0.3), ...pair('cheek/*-cheek-volume-incr', 0.3), ...one('mouth/mouth-angles-up', 0.25)],
  old: [...pair('eyes/*-eye-scale-incr', 0.4), ...pair('eyes/*-eye-height2-incr', 0.3), ...one('mouth/mouth-angles-up', 0.3)],
};

const BODY_SPECS = {
  man: [...raceMix('male', 'young'), ...ideal('male', 'young', 0.45), ...FACE.man],
  woman: [...raceMix('female', 'young'), ...ideal('female', 'young', 0.4), ...FACE.woman],
  boy: [...raceMix('male', 'child'), ...ideal('male', 'child', 0.3), ...FACE.child],
  girl: [...raceMix('female', 'child'), ...ideal('female', 'child', 0.3), ...FACE.child],
  oldman: [...raceMix('male', 'old'), ...ideal('male', 'old', 0.3), ...FACE.old],
  oldwoman: [...raceMix('female', 'old'), ...ideal('female', 'old', 0.3), ...FACE.old],
};
/** Build deltas, added on top of an adult body: heavier, leaner, more muscular. */
const BUILD_SPECS = {
  heavyM: { body: 'man', t: [['universal-male-young-averagemuscle-maxweight.target', 1]] },
  heavyF: { body: 'woman', t: [['universal-female-young-averagemuscle-maxweight.target', 1]] },
  leanM: { body: 'man', t: [['universal-male-young-averagemuscle-minweight.target', 1]] },
  leanF: { body: 'woman', t: [['universal-female-young-averagemuscle-minweight.target', 1]] },
  muscleM: { body: 'man', t: [['universal-male-young-maxmuscle-averageweight.target', 1]] },
};

const bodyFaces = obj.groups.get('body');
const eyeFaces = [...obj.groups.get('helper-l-eye'), ...obj.groups.get('helper-r-eye')];
const bodyVerts = new Set(bodyFaces.flat());
const eyeVerts = new Set(eyeFaces.flat());

/** Positions in game units: feet at 0, crown at CROWN, the hip joints at z 0, centred in x. */
function toGame(P, joints, frame) {
  const out = new Float64Array(NV * 3);
  for (let i = 0; i < NV; i++) {
    out[i * 3] = (P[i * 3] - frame.ox) * frame.k;
    out[i * 3 + 1] = (P[i * 3 + 1] - frame.oy) * frame.k;
    out[i * 3 + 2] = (P[i * 3 + 2] - frame.oz) * frame.k;
  }
  const j = (name) => {
    const p = joints(name);
    return [(p[0] - frame.ox) * frame.k, (p[1] - frame.oy) * frame.k, (p[2] - frame.oz) * frame.k];
  };
  return { G: out, j };
}
function frameOf(P, joints) {
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const i of bodyVerts) {
    y0 = Math.min(y0, P[i * 3 + 1]);
    y1 = Math.max(y1, P[i * 3 + 1]);
  }
  const hl = joints(skel.bones['upperleg01.L'].head);
  const hr = joints(skel.bones['upperleg01.R'].head);
  return { k: CROWN / (y1 - y0), ox: 0, oy: y0, oz: (hl[2] + hr[2]) / 2 };
}

/** Where each game joint group pivots, in game units. */
function gameJoints(j) {
  const mid = (a, b) => scale(add(a, b), 0.5);
  const H = (bone) => j(skel.bones[bone].head);
  const out = {};
  for (const [gs, ms] of [['L', 'R'], ['R', 'L']]) {
    out['leg' + gs] = H(`upperleg01.${ms}`);
    out['shin' + gs] = H(`lowerleg01.${ms}`);
    out['foot' + gs] = H(`foot.${ms}`);
    out['arm' + gs] = H(`upperarm01.${ms}`);
    out['fore' + gs] = H(`lowerarm01.${ms}`);
    out['wrist' + gs] = H(`wrist.${ms}`);
    const k = [2, 3, 4, 5].map((f) => H(`finger${f}-1.${ms}`));
    out['knuckles' + gs] = scale(k.reduce(add), 1 / 4);
    out['eye' + gs] = H(`eye.${ms}`);
  }
  out.hips = [0, 0, 0];
  out.torso = H('spine04');
  out.head = H('head');
  out.neck = H('neck01');
  out.jaw = H('jaw');
  out.crown = j(skel.bones.head.tail);
  return out;
}

const bodies = {};
for (const [name, spec] of Object.entries(BODY_SPECS)) {
  const raw = await shape(obj.v, spec);
  const { P, joints, turn } = repose(raw);
  const frame = frameOf(P, joints);
  const { G, j } = toGame(P, joints, frame);
  bodies[name] = { G, joints: gameJoints(j), frame, raw, j, turn };
  console.log(name, 'crown scale', frame.k.toFixed(4), 'height dm', (CROWN / frame.k).toFixed(2));
}
// Every original vertex of each body, for tools/bake-hair.mjs to hang MakeHuman's hair on.
for (const [name, b] of Object.entries(bodies)) fs.writeFileSync(path.join(CACHE, `body-${name}.f32`), Float32Array.from(b.G));
const builds = {};
for (const [name, spec] of Object.entries(BUILD_SPECS)) {
  const base = BODY_SPECS[spec.body];
  const raw = await shape(obj.v, [...base, ...spec.t]);
  const { P, joints, turn } = repose(raw);
  // In the parent body's frame, so the delta is purely the build.
  const { G, j } = toGame(P, joints, bodies[spec.body].frame);
  builds[name] = { G, joints: gameJoints(j), body: spec.body, raw, turn, frame: bodies[spec.body].frame };
}

// ---------- simplify the shared topology ----------

const man = bodies.man;
const tris = [];
for (const f of bodyFaces) for (let k = 1; k + 1 < f.length; k++) tris.push(f[0], f[k], f[k + 1]);
// Error metric positions: the face and hands count for more, so they keep their shape.
const headC = man.joints.head;
const metric = new Float32Array(NV * 3);
for (let i = 0; i < NV; i++) {
  let p = [man.G[i * 3], man.G[i * 3 + 1], man.G[i * 3 + 2]];
  let dom = '';
  let best = 0;
  for (const [b, w] of vw[i]) if (w > best) [dom, best] = [b, w];
  const g = gameBone(dom || 'root', p[0]);
  if (g === 'head' && p[1] > man.joints.neck[1]) p = add(headC, scale(sub(p, headC), 3.7));
  else if (g.startsWith('hand')) p = scale(p, 3);
  else if (g.startsWith('foot')) p = scale(p, 1.3);
  metric.set(p, i * 3);
}
const [simp, err] = MeshoptSimplifier.simplify(Uint32Array.from(tris), metric, 3, TARGET_TRIS * 3, 0.05, []);
console.log('body tris', tris.length / 3, '->', simp.length / 3, 'error', err.toFixed(4));
// The eyes: small balls, kept as they are (70 quads each).
const eyeTris = [];
for (const f of eyeFaces) for (let k = 1; k + 1 < f.length; k++) eyeTris.push(f[0], f[k], f[k + 1]);

// Compact: the vertices still used.
const used = [...new Set([...simp, ...eyeTris])].sort((a, b) => a - b);
const remap = new Map(used.map((v, i) => [v, i]));
const index = Uint16Array.from([...simp, ...eyeTris].map((v) => remap.get(v)));
const N = used.length;
console.log('vertices', N, 'triangles', index.length / 3);
// Low quality: the same vertices (so clothes, kit and face shapes all still apply), fewer of them
// joined: a second, coarser index over the body, with the eyes as they are.
const LOW_TRIS = Number(process.env.LOW_TRIS ?? 2400);
const metricN = new Float32Array(N * 3);
for (let n = 0; n < N; n++) metricN.set(metric.subarray(used[n] * 3, used[n] * 3 + 3), n * 3);
const [simpLow, errLow] = MeshoptSimplifier.simplify(Uint32Array.from(simp, (v) => remap.get(v)), metricN, 3, LOW_TRIS * 3, 0.08, []);
console.log('low body tris', simpLow.length / 3, 'error', errLow.toFixed(4));
const indexLow = Uint16Array.from([...simpLow, ...eyeTris.map((v) => remap.get(v))]);

// ---------- weights onto the game's joints ----------

const skinIndex = new Uint8Array(N * 4);
const skinWeight = new Uint8Array(N * 4);
/** 0 skin, 1 lips, 2 eyeball, 3 brows, 4 nails. */
const feature = new Uint8Array(N);
for (let n = 0; n < N; n++) {
  const i = used[n];
  const x = man.G[i * 3];
  const acc = new Map();
  if (eyeVerts.has(i)) acc.set('head', 1);
  else for (const [b, w] of vw[i]) acc.set(gameBone(b, x), (acc.get(gameBone(b, x)) ?? 0) + w);
  if (acc.size === 0) acc.set('hips', 1);
  const top = [...acc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sum = top.reduce((s, [, w]) => s + w, 0);
  let left = 255;
  top.forEach(([b, w], k) => {
    const q = k === top.length - 1 ? left : Math.round((w / sum) * 255);
    left -= q;
    skinIndex[n * 4 + k] = GAME_BONES.indexOf(b);
    skinWeight[n * 4 + k] = q;
  });
  if (eyeVerts.has(i)) feature[n] = 2;
  else {
    let lip = 0;
    for (const [b, w] of vw[i]) if (/^oris/.test(b)) lip += w;
    if (lip > 0.5) feature[n] = 1;
  }
}

// For tools/bake-clothes.mjs: every original vertex's weight on each game joint, every build, and
// which original vertices the baked body keeps.
{
  const W = new Float32Array(NV * GAME_BONES.length);
  for (let i = 0; i < NV; i++) {
    let sum = 0;
    for (const [, w] of vw[i]) sum += w;
    for (const [b, w] of vw[i]) W[i * GAME_BONES.length + GAME_BONES.indexOf(gameBone(b, man.G[i * 3]))] += w / (sum || 1);
  }
  fs.writeFileSync(path.join(CACHE, 'skin.f32'), W);
  fs.writeFileSync(path.join(CACHE, 'used.json'), JSON.stringify(used));
  for (const [name, b] of Object.entries(builds)) fs.writeFileSync(path.join(CACHE, `body-${name}.f32`), Float32Array.from(b.G));
  // The body before its arms were lowered, at the game's size, and how each part turned.
  for (const [name, b] of Object.entries({ ...bodies, ...builds })) {
    fs.writeFileSync(path.join(CACHE, `raw-${name}.f32`), Float32Array.from(b.raw, (v) => v * b.frame.k));
    fs.writeFileSync(path.join(CACHE, `turn-${name}.f32`), b.turn);
  }
}

// ---------- face shapes ----------

/** Per-vertex sum of MakeHuman weights over bones matching re. */
const weightOf = (i, re) => vw[i].reduce((s, [b, w]) => (re.test(b) ? s + w : s), 0);
const J = man.joints;
const k = man.frame.k;
const morph = (fn) => {
  const d = new Float64Array(N * 3);
  for (let n = 0; n < N; n++) {
    const i = used[n];
    if (eyeVerts.has(i)) continue;
    const p = [man.G[i * 3], man.G[i * 3 + 1], man.G[i * 3 + 2]];
    const v = fn(i, p);
    if (v) d.set(v, n * 3);
  }
  return d;
};
const jawR = axisAngle([1, 0, 0], 0.16);
const MORPHS = {
  // Jaw drops: rotate everything on the jaw about the jaw joint.
  open: morph((i, p) => {
    const w = weightOf(i, /^(jaw|tongue|oris0[3567]|oris06)/) * (weightOf(i, /^jaw/) > 0 || weightOf(i, /^oris0[5-7]/) > 0 ? 1 : 0);
    if (!w) return null;
    const q = add(mulMV(jawR, sub(p, J.jaw)), J.jaw);
    return scale(sub(q, p), Math.min(1, w));
  }),
  // Mouth corners pulled up and back.
  smile: morph((i, p) => {
    const w = weightOf(i, /^(risorius|oris07|oris03)/);
    if (!w) return null;
    const sx = Math.sign(p[0]);
    return scale([sx * 0.004, 0.0045, -0.002], w);
  }),
  frown: morph((i, p) => {
    const w = weightOf(i, /^(risorius|oris07|oris03)/);
    if (!w) return null;
    const sx = Math.sign(p[0]);
    return scale([sx * 0.001, -0.004, 0.0005], w);
  }),
  // Brows: the skin above the eyes.
  browUp: morph((i, p) => {
    const w = weightOf(i, /^(oculi01|temporalis|special0[45])/) * (p[1] > J.eyeL[1] + 0.008 ? 1 : 0);
    if (!w) return null;
    return [0, 0.006 * w, 0.0005 * w];
  }),
  browKnit: morph((i, p) => {
    const w = weightOf(i, /^(oculi01)/) * (p[1] > J.eyeL[1] + 0.005 ? 1 : 0);
    if (!w) return null;
    const inner = Math.max(0, 1 - Math.abs(p[0]) / 0.045);
    return [-Math.sign(p[0]) * 0.003 * w * inner, -0.003 * w, 0.001 * w];
  }),
  // Upper lids close over the eyes.
  blink: morph((i, p) => {
    const w = weightOf(i, /^orbicularis03/);
    if (!w) return null;
    const e = p[0] < 0 ? J.eyeL : J.eyeR;
    const r = rigid(axisAngle([1, 0, 0], 0.55), e);
    return scale(sub(applyRigid(r, p), p), w);
  }),
};
for (const [name, d] of Object.entries(MORPHS)) {
  let moved = 0;
  for (let n = 0; n < N; n++) if (d[n * 3] || d[n * 3 + 1] || d[n * 3 + 2]) moved++;
  console.log('morph', name, 'moves', moved);
}
// Brow colouring: skin above the eyes that the brow shape moves.
for (let n = 0; n < N; n++) {
  const i = used[n];
  if (feature[n]) continue;
  const p = [man.G[i * 3], man.G[i * 3 + 1], man.G[i * 3 + 2]];
  const e = p[0] < 0 ? J.eyeL : J.eyeR;
  const dx = Math.abs(p[0] - e[0]);
  const dy = p[1] - e[1];
  if (dy > 0.012 && dy < 0.03 && dx < 0.028 && p[2] > e[2] - 0.01 && weightOf(i, /^(oculi01|orbicularis)/) > 0.3) feature[n] = 3;
}

// ---------- a closed fist ----------

const round = (v) => v.map((x) => Math.round(x * 10000) / 10000);

/**
 * Both hands closed round a handle: every finger bone bends about the row of knuckles and the thumb
 * folds over the front. Baked for each body, half closed (k 0.5) and fully closed (k 1), as offsets
 * for the vertices that move; the game curves smoothly through the three, finger by finger.
 * `hold` is the middle of the handle in each fist.
 */
const hold = {};
/** Which finger moves each vertex: 1 thumb, 2 index, 3 the rest; plus 3 on the left hand. */
const digit = new Uint8Array(N);
const fistOf = (kind, k) => {
  const man = bodies[kind];
  const d = new Float64Array(N * 3);
  const H = (bone) => man.j(skel.bones[bone].head);
  for (const [gs, ms] of [['L', 'R'], ['R', 'L']]) {
    const sx = gs === 'R' ? 1 : -1;
    const row = norm(sub(H(`finger2-1.${ms}`), H(`finger5-1.${ms}`)));
    const moves = new Map();
    // The palm looks at the thigh: bending turns a hanging finger inward, towards -x on the right.
    const bend = (a) => axisAngle(row, -sx * a * k);
    for (const f of [2, 3, 4, 5]) {
      const tight = 1 + (f - 2) * 0.05;
      const r1 = rigid(bend(0.86 * tight), H(`finger${f}-1.${ms}`));
      const j2 = applyRigid(r1, H(`finger${f}-2.${ms}`));
      const r2 = chain(r1, rigid(bend(1.05), j2));
      const j3 = applyAny(r2, H(`finger${f}-3.${ms}`));
      const r3 = chain(r2, rigid(bend(0.85), j3));
      moves.set(`finger${f}-1.${ms}`, r1);
      moves.set(`finger${f}-2.${ms}`, r2);
      moves.set(`finger${f}-3.${ms}`, r3);
    }
    // The thumb goes over the handle and folds down across the fingers: each bone aimed in turn.
    const k1 = H(`finger1-1.${ms}`);
    const [b2, b3, tip] = [H(`finger1-2.${ms}`), H(`finger1-3.${ms}`), man.j(skel.bones[`finger1-3.${ms}`].tail)];
    const aim = (from, to) => between(from, norm(add(scale(norm(from), 1 - k), scale([-sx * to[0], to[1], to[2]], k))));
    const t1 = rigid(aim(sub(b2, k1), [0.5, -0.5, 0.7]), k1);
    const t2 = chain(t1, rigid(aim(mulMV(t1.m, sub(b3, b2)), [0.45, -0.88, 0.1]), applyRigid(t1, b2)));
    const t3 = chain(t2, rigid(aim(mulMV(t2.m, sub(tip, b3)), [-0.12, -0.97, -0.2]), applyAny(t2, b3)));
    moves.set(`finger1-1.${ms}`, t1);
    moves.set(`finger1-2.${ms}`, t2);
    moves.set(`finger1-3.${ms}`, t3);
    for (let n = 0; n < N; n++) {
      const i = used[n];
      if (!vw[i].some(([b]) => moves.has(b))) continue;
      const p = [man.G[i * 3], man.G[i * 3 + 1], man.G[i * 3 + 2]];
      let q = [0, 0, 0];
      let ws = 0;
      for (const [b, w] of vw[i]) {
        const m = moves.get(b);
        q = add(q, scale(m ? applyAny(m, p) : p, w));
        ws += w;
      }
      d.set(sub(scale(q, 1 / ws), p), n * 3);
      const by = [0, 0, 0];
      for (const [b, w] of vw[i]) if (moves.has(b)) by[b[6] === '1' ? 0 : b[6] === '2' ? 1 : 2] += w;
      digit[n] = 1 + by.indexOf(Math.max(...by)) + (gs === 'L' ? 3 : 0);
    }
    // The middle of the handle: inside the curl, off the palm by its own radius.
    const knuckles = scale([2, 3, 4, 5].map((f) => H(`finger${f}-1.${ms}`)).reduce(add), 1 / 4);
    (hold[kind] ??= {})[gs] = round(add(knuckles, [-sx * 0.02, 0.012, 0]));
  }
  return d;
};
const handAt = (() => {
  fistOf('man', 1);
  return Uint16Array.from([...digit.keys()].filter((n) => digit[n]));
})();
console.log('hand vertices', handAt.length);
/** A pose's offsets for the hand vertices alone. */
const handQ = (d) => Int16Array.from([...handAt].flatMap((n) => [0, 1, 2].map((c) => Math.round(d[n * 3 + c] * Q))));

// ---------- write ----------

const chunks = [];
const offsets = {};
const push = (name, arr) => {
  offsets[name] = [chunks.reduce((s, c) => s + c.byteLength, 0), arr.length, arr.constructor.name];
  const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  // Keep every chunk 2-byte aligned.
  chunks.push(bytes.byteLength % 2 ? Uint8Array.from([...bytes, 0]) : bytes);
};
const quant = (G, pick = (i) => i) => {
  const a = new Int16Array(N * 3);
  for (let n = 0; n < N; n++) for (let c = 0; c < 3; c++) a[n * 3 + c] = Math.round(G[pick(n) * 3 + c] * Q);
  return a;
};
push('index', index);
push('indexLow', indexLow);
for (const [name, b] of Object.entries(bodies)) push('body:' + name, quant(b.G, (n) => used[n]));
for (const [name, b] of Object.entries(builds)) {
  const base = bodies[b.body].G;
  const d = new Float64Array(NV * 3);
  for (let i = 0; i < NV * 3; i++) d[i] = b.G[i] - base[i];
  push('build:' + name, quant(d, (n) => used[n]));
}
for (const [name, d] of Object.entries(MORPHS)) push('morph:' + name, quant(d));
push('handAt', handAt);
push('digit', digit);
for (const name of Object.keys(bodies)) {
  push('half:' + name, handQ(fistOf(name, 0.5)));
  push('fist:' + name, handQ(fistOf(name, 1)));
}
// The head's place in MakeHuman's skin pictures (0, 0 off the head).
push('uv', Uint16Array.from(used.flatMap((i) => (obj.headUv.get(i) ?? [0, 0]).map((x) => Math.round(x * 65535)))));
push('skinIndex', skinIndex);
push('skinWeight', skinWeight);
push('feature', feature);
const all = new Uint8Array(chunks.reduce((s, c) => s + c.byteLength, 0));
let o = 0;
for (const c of chunks) {
  all.set(c, o);
  o += c.byteLength;
}
const joints = {};
for (const [name, b] of Object.entries(bodies)) joints[name] = Object.fromEntries(Object.entries(b.joints).map(([k2, v]) => [k2, round(v)]));
const buildJoints = {};
for (const [name, b] of Object.entries(builds)) {
  const base = bodies[b.body].joints;
  buildJoints[name] = Object.fromEntries(Object.entries(b.joints).map(([k2, v]) => [k2, round(sub(v, base[k2]))]));
}
const meta = { vertices: N, triangles: index.length / 3, trianglesLow: indexLow.length / 3, quant: Q, crown: CROWN, bones: GAME_BONES, offsets, hold, joints, buildJoints, builds: Object.fromEntries(Object.entries(builds).map(([n, b]) => [n, b.body])) };
const b64 = Buffer.from(all).toString('base64');
const ts = `// Generated by tools/bake-human.mjs from the MakeHuman base mesh, skeleton, weights and shape
// targets, which are CC0 1.0 (makehumancommunity/makehuman, LICENSE.md section C). Do not edit.
/* eslint-disable */
export const HUMAN_META = ${JSON.stringify(meta)} as const;
export const HUMAN_DATA = '${b64}';
`;
fs.writeFileSync(OUT, ts);
console.log('wrote', path.relative(ROOT, OUT), (ts.length / 1024).toFixed(0), 'KB');
