import * as THREE from 'three';

/**
 * What the dog's baked mesh lacks: a mouth that opens, and eyes one can look into.
 * The muzzle is cut along the lips; what is below hangs from a jaw bone of its own (see DogBody).
 */

/** The hinge of the jaw, in the rest pose. */
export const JAW_AT = new THREE.Vector3(0, 0.712, 0.577);
/** Height of the lips at a distance along the muzzle: down from the nose, up a little at the corner. */
const lips = (z: number): number => 0.713 + (z - 0.6) * 0.1 + Math.max(0, 0.6 - z) * 0.35;
const FRONT = 0.578;

export interface SkinSoup {
  pos: number[];
  col: number[];
  joints: number[];
  weights: number[];
  index: number[];
}

/** Near enough where the right eye is: the socket is found from here. */
const EYE = new THREE.Vector3(0.0525, 0.79, 0.58);

/**
 * Adds the mouth and the eyes. `paint` is the bake's code per vertex (252 and up are the drawn-on eye
 * and the nose); triangles of the old eye are dropped. `head`, `jaw`: bone numbers.
 */
export function addFace(s: SkinSoup, paint: Uint8Array, head: number, jaw: number, low: boolean, lid: string): void {
  const oldEye = (i: number): boolean => paint[i]! > 252 || (paint[i] === 252 && s.pos[i * 3 + 2]! < 0.625);
  const index: number[] = [];
  // The front of the face is all one bone: with some of it left to the neck, the eyes came away as he turned.
  for (let i = 0; i < paint.length; i++) {
    const k = THREE.MathUtils.smoothstep(s.pos[i * 3 + 2]!, 0.5, 0.555) * THREE.MathUtils.smoothstep(s.pos[i * 3 + 1]!, 0.655, 0.69) * (1 - THREE.MathUtils.smoothstep(s.pos[i * 3 + 1]!, 0.815, 0.85));
    if (k <= 0) continue;
    let least = 0;
    for (let n = 0; n < 4; n++) {
      s.weights[i * 4 + n]! *= 1 - k;
      if (s.weights[i * 4 + n]! < s.weights[i * 4 + least]!) least = n;
    }
    const own = [0, 1, 2, 3].find((n) => s.joints[i * 4 + n] === head) ?? least;
    s.joints[i * 4 + own] = head;
    s.weights[i * 4 + own] = 1 - [0, 1, 2, 3].reduce((sum, n) => sum + (n === own ? 0 : s.weights[i * 4 + n]!), 0);
  }
  const cut = new Map<string, number>();
  const push = (p: readonly number[], c: THREE.Color | readonly number[], bone: number): number => {
    s.pos.push(p[0]!, p[1]!, p[2]!);
    if (c instanceof THREE.Color) s.col.push(c.r, c.g, c.b);
    else s.col.push(c[0]!, c[1]!, c[2]!);
    s.joints.push(bone, 0, 0, 0);
    s.weights.push(1, 0, 0, 0);
    return s.pos.length / 3 - 1;
  };
  const at = (i: number): number[] => [s.pos[i * 3]!, s.pos[i * 3 + 1]!, s.pos[i * 3 + 2]!];
  const above = (i: number): number => s.pos[i * 3 + 1]! - lips(s.pos[i * 3 + 2]!);
  /** How much a corner goes with the jaw: from none at the hinge. */
  const hinge = (i: number): void => {
    const k = THREE.MathUtils.smoothstep(s.pos[i * 3 + 2]!, FRONT, FRONT + 0.024);
    s.joints.splice(i * 4, 4, jaw, head, 0, 0);
    s.weights.splice(i * 4, 4, k, 1 - k, 0, 0);
  };
  const cutHere = (tri: readonly number[]): boolean => !tri.every((i) => paint[i] === 252) && tri.every((i) => s.pos[i * 3 + 2]! > FRONT - 0.012);
  // Corners shared with skin that is left whole stay with it.
  const whole = new Set<number>();
  for (let t = 0; t < s.index.length; t += 3) {
    const tri = s.index.slice(t, t + 3);
    if (!cutHere(tri)) for (const i of tri) whole.add(i);
  }
  /** The point on the lips between two corners, once for the head and once for the jaw. */
  const between = (a: number, b: number, bone: number): number => {
    const key = `${Math.min(a, b)},${Math.max(a, b)},${bone}`;
    let i = cut.get(key);
    if (i === undefined) {
      const k = above(a) / (above(a) - above(b));
      const [p, q] = [at(a), at(b)];
      i = push(p.map((v, n) => v + (q[n]! - v) * k), [0, 1, 2].map((n) => s.col[a * 3 + n]! * (1 - k) + s.col[b * 3 + n]! * k), bone);
      // Nothing gives at the corner of the mouth, where the skin is whole again.
      if (bone === jaw) hinge(i);
      cut.set(key, i);
    }
    return i;
  };
  const jawed = new Map<number, number>();
  const down = (i: number): number => {
    if (whole.has(i)) return i;
    let j = jawed.get(i);
    if (j === undefined) {
      const c = [s.col[i * 3]!, s.col[i * 3 + 1]!, s.col[i * 3 + 2]!];
      j = push(at(i), c, jaw);
      hinge(j);
      jawed.set(i, j);
    }
    return j;
  };
  const rim: Array<[number[], number[]]> = [];
  for (let t = 0; t < s.index.length; t += 3) {
    const tri = [s.index[t]!, s.index[t + 1]!, s.index[t + 2]!] as const;
    if (tri.every(oldEye)) continue;
    if (!cutHere(tri)) {
      index.push(...tri);
      continue;
    }
    const up = tri.map((i) => above(i) > 0);
    const n = up.filter(Boolean).length;
    if (n === 3) index.push(...tri);
    else if (n === 0) index.push(...tri.map(down));
    else {
      // Turned so that the one alone on its side comes first.
      const k = up.findIndex((u) => u === (n === 1));
      const [a, b, c] = [tri[k]!, tri[(k + 1) % 3]!, tri[(k + 2) % 3]!];
      const [ab, ac] = [between(a, b, head), between(a, c, head)];
      const [jb, jc] = [between(a, b, jaw), between(a, c, jaw)];
      if (n === 1) {
        index.push(a, ab, ac, down(b), jc, jb, down(b), down(c), jc);
        rim.push([at(ab), at(ac)]);
      } else {
        index.push(down(a), jb, jc, b, ac, ab, b, c, ac);
        rim.push([at(ac), at(ab)]);
      }
    }
  }
  // The mesh leaves the sockets open: closed with lids, from their rim to a point under the eye.
  const once = new Map<string, readonly [number, number]>();
  for (let t = 0; t < s.index.length; t += 3) {
    if (paint[s.index[t]!]! >= 252) continue;
    for (let k = 0; k < 3; k++) {
      const [a, b] = [s.index[t + k]!, s.index[t + ((k + 1) % 3)]!];
      if (!once.delete(`${b},${a}`)) once.set(`${a},${b}`, [a, b]);
    }
  }
  const fur = new THREE.Color(lid);
  const eyes = [-1, 1].map((side) => {
    const rimOf = [...once.values()].filter(([a]) => Math.hypot(s.pos[a * 3]! - side * EYE.x, s.pos[a * 3 + 1]! - EYE.y, s.pos[a * 3 + 2]! - EYE.z) < 0.045);
    const mid = new THREE.Vector3();
    for (const [a] of rimOf) mid.add(new THREE.Vector3(...at(a)));
    mid.divideScalar(rimOf.length || 1);
    const out = new THREE.Vector3();
    for (const [a, b] of rimOf) out.add(new THREE.Vector3(...at(b)).sub(mid).cross(new THREE.Vector3(...at(a)).sub(mid)));
    out.normalize();
    const under = push(mid.clone().addScaledVector(out, -0.002).toArray(), fur, head);
    for (const [a, b] of rimOf) index.push(push(at(b), fur, head), push(at(a), fur, head), under);
    return { mid, out };
  });
  // He was modelled looking a hair to one side: the middle of his face, along the muzzle.
  const nose = Array.from(paint.keys()).filter((i) => paint[i] === 252 && s.pos[i * 3 + 2]! > 0.625);
  const [brow, tip] = [(eyes[0]!.mid.x + eyes[1]!.mid.x) / 2, nose.reduce((n, i) => n + s.pos[i * 3]!, 0) / nose.length];
  const axis = (z: number): number => brow + ((tip - brow) * (z - EYE.z)) / 0.09;
  const [lip, gum, tongue, tooth] = ['#33231d', '#5e1f1c', '#c4626a', '#efe6d2'].map((c) => new THREE.Color(c)) as [THREE.Color, THREE.Color, THREE.Color, THREE.Color];
  const mid = [axis(0.6), lips(0.6), 0.6];
  /** Where the roof and the floor of the mouth meet its back wall. */
  const back = [axis(0.588), lips(0.588), 0.588];
  for (const [p, q] of rim) {
    // Lips: a dark line both sides of the cut, standing just off the skin. Inside, the roof and the floor.
    for (const [bone, side] of [[head, 1], [jaw, -1]] as const) {
      const out = (v: number[], h: number): number[] => {
        const r = Math.hypot(v[0]! - mid[0]!, v[2]! - mid[2]!) || 1;
        return [v[0]! + ((v[0]! - mid[0]!) / r) * 0.0012, v[1]! + side * h, v[2]! + ((v[2]! - mid[2]!) / r) * 0.0012];
      };
      const [a, b, c, d] = [push(out(p, 0), lip, bone), push(out(q, 0), lip, bone), push(out(q, 0.0035), lip, bone), push(out(p, 0.0035), lip, bone)];
      const [e, f, g] = [push(p, gum, bone), push(q, gum, bone), push([back[0]!, back[1]! + (side > 0 ? 0.004 : -0.004), back[2]!], gum, bone)];
      if (side > 0) index.push(a, c, b, a, d, c, a, b, c, a, c, d, e, f, g, e, g, f);
      else index.push(a, b, c, a, c, d, a, c, b, a, d, c, e, g, f, e, f, g);
    }
  }
  const add = (geo: THREE.BufferGeometry, m: THREE.Matrix4, c: THREE.Color, bone: number): void => {
    geo.applyMatrix4(m);
    const P = geo.getAttribute('position');
    const at0 = s.pos.length / 3;
    for (let i = 0; i < P.count; i++) push([P.getX(i), P.getY(i), P.getZ(i)], c, bone);
    if (geo.index) for (const i of geo.index.array) index.push(at0 + i);
    else for (let i = 0; i < P.count; i++) index.push(at0 + i);
    geo.dispose();
  };
  const [ball, spin] = [low ? 6 : 10, new THREE.Quaternion()];
  const place = (x: number, y: number, z: number, sx: number, sy: number, sz: number, q = spin.identity()): THREE.Matrix4 => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
  add(new THREE.SphereGeometry(1, ball, 6), place(axis(0.63), 0.7105, 0.63, 0.014, 0.0045, 0.034), tongue, jaw);
  add(new THREE.SphereGeometry(1, 8, 6), place(axis(0.585), 0.706, 0.58, 0.04, 0.02, 0.013), gum, head);
  for (const side of [-1, 1]) {
    for (const [x, z, h, bone] of [[0.0135, 0.652, 0.011, head], [0.0125, 0.6495, 0.008, jaw], [0.0195, 0.628, 0.005, head], [0.0205, 0.614, 0.005, head]] as const) {
      const dir = bone === head ? -1 : 1;
      add(new THREE.ConeGeometry(0.0024, h, 5), place(axis(z) + side * x, lips(z) + (dir * h) / 2 - dir * 0.0015, z, 1, dir, dir), tooth, bone);
    }
    const { mid: socket, out } = eyes[side < 0 ? 0 : 1]!;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), out);
    const c = socket.clone().addScaledVector(out, 0.001);
    // Rim, iris, pupil and the light in it, each a shallow dome a little in front of the last.
    for (const [r, wide, tall, deep, off, colour] of [
      [0.0148, 1.18, 0.86, 0.34, -0.0015, '#17100c'], [0.0106, 1, 0.94, 0.42, 0.0006, '#7a4a1e'], [0.0066, 1, 1, 0.42, 0.0026, '#070504'],
    ] as const) {
      const p = c.clone().addScaledVector(out, off);
      add(new THREE.SphereGeometry(r, ball + 4, 8), place(p.x, p.y, p.z, wide, tall, deep, q), new THREE.Color(colour), head);
    }
    const g = c.clone().addScaledVector(out, 0.0056).add(new THREE.Vector3(side * 0.0008 + 0.002, 0.0034, 0));
    add(new THREE.SphereGeometry(0.0018, 6, 5), place(g.x, g.y, g.z, 1, 1, 0.5, q), new THREE.Color('#f4efe6'), head);
  }
  s.index = index;
}
