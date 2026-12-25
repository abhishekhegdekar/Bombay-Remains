import * as THREE from 'three';
import { GeoBuilder } from './geo';
import { Figure, type Look } from './rig';
import { posedBody } from './posedBody';
import { sitting, takeSeat, type SeatPose } from './seating';

/**
 * The people of a crowd, made from the same bodies as everyone met close up: the dressed human
 * (human.ts, dress.ts), let down to a light mesh and marked for the crowd shader. So a zombie far up
 * the road, on a footpath or in a column is the one that stands at the bumper a moment later.
 *
 * Letting down: corners that fall in one small cell become one corner. All of a cell moves as one
 * (same place, same joint), so nothing tears; the colours keep their own copies, so a sleeve still
 * ends where it ends.
 */

/** Joint codes, as the crowd shader reads them. A part `w` of the way onto its joint is stored as code + (1 - w). */
export const CrowdJoint = { body: 0, torso: 1, head: 2, armL: 3, foreL: 4, armR: 5, foreR: 6, legL: 7, shinL: 8, legR: 9, shinR: 10 } as const;
const J = CrowdJoint;

/** How finely: cell sizes in metres for the body and for the head. */
const CELLS = { mid: [0.022, 0.011], few: [0.027, 0.013], box: [0.034, 0.014], far: [0.05, 0.03] } as const;
/** `far`: for those never seen from nearer than across a river. */
export type Fineness = keyof typeof CELLS;

export interface CrowdBody {
  /** position, normal, color and aJoint, indexed, feet at the origin, facing +z. */
  geo: THREE.BufferGeometry;
  /** By joint code: the hip or shoulder it swings from (A), and the knee or elbow (B). */
  a: THREE.Vector3[];
  b: THREE.Vector3[];
  hipY: number;
}

/** Newest last. About 60 KB each. */
const made = new Map<string, CrowdBody>();
const KEEP = 72;

export function crowdBody(look: Look): CrowdBody {
  const detail = Figure.crowdDetail;
  const key = `${detail}|${JSON.stringify(look)}`;
  let had = made.get(key);
  if (had) made.delete(key);
  else had = make(look, detail);
  made.set(key, had);
  if (made.size > KEEP) {
    const oldest = made.keys().next().value!;
    made.get(oldest)!.geo.dispose();
    made.delete(oldest);
  }
  return had;
}

const plain = new THREE.MeshBasicMaterial();
const eyes = new THREE.MeshBasicMaterial();

/** Which joint a corner hangs from, and how far onto it, out of its bones and weights. */
export function crowdJoint(w: ArrayLike<number>): [code: number, on: number] {
  const armL = w[J.armL]! + w[J.foreL]!;
  const armR = w[J.armR]! + w[J.foreR]!;
  const legL = w[J.legL]! + w[J.shinL]!;
  const legR = w[J.legR]! + w[J.shinR]!;
  const arm = Math.max(armL, armR);
  const leg = Math.max(legL, legR);
  const trunk = w[J.torso]!;
  const limb = (upper: number, off: number): [number, number] => {
    const [u, l] = [w[upper]!, w[upper + 1]!];
    // Past the knee or elbow the limb above it counts whole; before it, it eases off into the trunk.
    return l > 0.02 && l + u > 0.6 ? [upper + 1, l / (l + u)] : [upper, Math.max(0.01, u + l - off)];
  };
  if (w[J.head]! > Math.max(arm, leg, 0.02)) return [J.head, w[J.head]!];
  if (arm > leg && arm > 0.02) return limb(armL > armR ? J.armL : J.armR, 0);
  // Cloth between the legs follows neither: a hem opens with the stride instead of tearing.
  if (leg > 0.02 && leg >= trunk) return limb(legL > legR ? J.legL : J.legR, Math.min(legL, legR));
  return trunk > 0.02 ? [J.torso, Math.min(1, trunk)] : [J.body, 1];
}

/** Someone's plain body, for letting down; the figure is the caller's to dispose. */
function lightFigure(look: Look): Figure {
  const { leafFine } = GeoBuilder;
  GeoBuilder.leafFine = false;
  Figure.keep = false;
  try {
    return new Figure(look, plain, eyes);
  } finally {
    GeoBuilder.leafFine = leafFine;
    Figure.keep = true;
  }
}

/** A rider on something in the traffic, seated for good (nose to -z), as one plain mesh. `also`: how they sit differently. */
export function seatedBody(look: Look, seat: SeatPose, also?: (f: Figure) => void, cells: Fineness = Figure.crowdDetail): THREE.BufferGeometry {
  return stillBody({ ...look, rightArm: true, fist: undefined }, (f) => {
    f.setFingers('L', 0.7, 0.92, 0.95);
    f.setFingers('R', 0.7, 0.92, 0.95);
    takeSeat(f, seat);
    sitting(f, seat);
    also?.(f);
  }, cells);
}

/**
 * Someone who never moves, posed by `pose`, as one plain mesh in the shape of a GeoBuilder part: feet at
 * the origin, facing +z. `from`: nothing of them lower than this is kept, for those behind a wall or a side.
 */
export function stillBody(look: Look, pose: (f: Figure) => void, cells: Fineness = Figure.crowdDetail, from = -Infinity): THREE.BufferGeometry {
  const f = lightFigure(look);
  pose(f);
  f.root.updateMatrixWorld(true);
  const posed = posedBody(f.body!);
  const g = letDown(f, posed.applyMatrix4(f.body!.matrixWorld), CELLS[cells]);
  g.deleteAttribute('aJoint');
  posed.dispose();
  f.dispose();
  if (from > -Infinity) {
    const [p, ix] = [g.getAttribute('position'), g.index!];
    const kept: number[] = [];
    for (let t = 0; t < ix.count; t += 3) {
      const three = [ix.getX(t), ix.getX(t + 1), ix.getX(t + 2)];
      if (three.some((v) => p.getY(v) > from)) kept.push(...three);
    }
    g.setIndex(kept);
  }
  // To be merged with what they ride or stand on.
  const flat = g.toNonIndexed();
  g.dispose();
  const n = flat.getAttribute('position').count;
  flat.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  flat.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(n), 1));
  return flat;
}

function make(look: Look, detail: keyof typeof CELLS): CrowdBody {
  const f = lightFigure(look);
  f.root.updateMatrixWorld(true);
  const at = (o: THREE.Object3D): THREE.Vector3 => o.getWorldPosition(new THREE.Vector3());
  const hip = at(f.torso);
  const upper: THREE.Object3D[] = [f.torso, f.torso, f.head, f.armL, f.armL, f.armR, f.armR, f.legL, f.legL, f.legR, f.legR];
  const lower: THREE.Object3D[] = [f.torso, f.torso, f.head, f.armL, f.foreL, f.armR, f.foreR, f.legL, f.shinL, f.legR, f.shinR];
  const a = upper.map(at);
  const b = lower.map(at);
  const geo = letDown(f, f.body!.geometry, CELLS[detail]);
  f.dispose();
  return { geo, a, b, hipY: hip.y };
}

interface Cell {
  id: number;
  p: THREE.Vector3;
  n: number;
  joints: Map<number, [count: number, on: number]>;
}

/** Lets a figure's body down to cells. `shape`: its corners where they are now, at rest or seated. */
function letDown(f: Figure, shape: THREE.BufferGeometry, [fine, face]: readonly [number, number]): THREE.BufferGeometry {
  const code = new Map<THREE.Object3D, number>([
    [f.torso, J.torso], [f.head, J.head], [f.armL, J.armL], [f.foreL, J.foreL], [f.handL, J.foreL], [f.armR, J.armR], [f.foreR, J.foreR], [f.handR, J.foreR],
    [f.legL, J.legL], [f.shinL, J.shinL], [f.footL, J.shinL], [f.legR, J.legR], [f.shinR, J.shinR], [f.footR, J.shinR],
  ]);

  // Every corner: its place, normal, colour and joint.
  const P: number[] = [];
  const N: number[] = [];
  const C: number[] = [];
  const Jt: number[] = [];
  const On: number[] = [];
  const T: number[] = [];
  const body = f.body!;
  {
    const [p, n, c] = ['position', 'normal', 'color'].map((k) => shape.getAttribute(k)) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute];
    const [si, sw] = ['skinIndex', 'skinWeight'].map((k) => body.geometry.getAttribute(k)) as [THREE.BufferAttribute, THREE.BufferAttribute];
    const bones = body.skeleton.bones.map((o) => code.get(o) ?? J.body);
    const w = new Float32Array(11);
    for (let i = 0; i < p.count; i++) {
      P.push(p.getX(i), p.getY(i), p.getZ(i));
      N.push(n.getX(i), n.getY(i), n.getZ(i));
      C.push(c.getX(i), c.getY(i), c.getZ(i));
      w.fill(0);
      for (let k = 0; k < 4; k++) w[bones[si.getComponent(i, k)]!]! += sw.getComponent(i, k);
      const [jt, on] = crowdJoint(w);
      Jt.push(jt);
      On.push(on);
    }
    for (const i of body.geometry.index!.array) T.push(i);
  }
  // The eyes of the infected catch the light: brighter than any paint, so they show in the dark.
  f.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.material !== eyes) return;
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    const [p, n, c] = ['position', 'normal', 'color'].map((k) => g.getAttribute(k)) as THREE.BufferAttribute[];
    const first = P.length / 3;
    for (let i = 0; i < p!.count; i++) {
      P.push(p!.getX(i), p!.getY(i), p!.getZ(i));
      N.push(n!.getX(i), n!.getY(i), n!.getZ(i));
      C.push(c!.getX(i) * 2.2, c!.getY(i) * 2.2, c!.getZ(i) * 2.2);
      Jt.push(J.head);
      On.push(1);
      T.push(first + (g.index ? g.index.getX(i) : i));
    }
    g.dispose();
  });
  // (Keys are whole numbers under 2^53: far quicker than strings, and this runs for every corner.)
  const cells = new Map<number, Cell>();
  const step = (v: number, s: number): number => Math.round(v / s) + 1024;
  const count = P.length / 3;
  const cellOf: Cell[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const s = Jt[i] === J.head && On[i]! > 0.8 ? face : fine;
    const key = (((s === face ? 1 : 0) * 2048 + step(P[i * 3]!, s)) * 2048 + step(P[i * 3 + 1]!, s)) * 2048 + step(P[i * 3 + 2]!, s);
    let c = cells.get(key);
    if (!c) cells.set(key, (c = { id: cells.size, p: new THREE.Vector3(), n: 0, joints: new Map() }));
    c.p.x += P[i * 3]!;
    c.p.y += P[i * 3 + 1]!;
    c.p.z += P[i * 3 + 2]!;
    c.n++;
    const j = c.joints.get(Jt[i]!);
    if (j) {
      j[0]++;
      j[1] += On[i]!;
    } else c.joints.set(Jt[i]!, [1, On[i]!]);
    cellOf[i] = c;
  }
  // One corner per cell, colour and side.
  const corners = new Map<number, number>();
  const cornerOf = new Uint32Array(count);
  const [pos, nor, col, joint]: number[][] = [[], [], [], []];
  for (let i = 0; i < count; i++) {
    const c = cellOf[i]!;
    // (The brightest eye is 2.2 * 9 = 20 steps up.)
    const paint = (((c.id * 32 + Math.round(C[i * 3]! * 9)) * 32 + Math.round(C[i * 3 + 1]! * 9)) * 32 + Math.round(C[i * 3 + 2]! * 9)) * 2;
    let v = corners.get(paint);
    // The back of something thin (a tie, a strap) in the same cell: a corner of its own, or front and
    // back would cancel out and the light with them.
    let key = paint;
    if (v !== undefined && nor![v * 3]! * N[i * 3]! + nor![v * 3 + 1]! * N[i * 3 + 1]! + nor![v * 3 + 2]! * N[i * 3 + 2]! < 0) v = corners.get((key = paint + 1));
    if (v === undefined) {
      v = corners.size;
      corners.set(key, v);
      pos!.push(c.p.x / c.n, c.p.y / c.n, c.p.z / c.n);
      nor!.push(0, 0, 0);
      col!.push(C[i * 3]!, C[i * 3 + 1]!, C[i * 3 + 2]!);
      const [jt, [n, on]] = [...c.joints].sort((x, y) => y[1][0] - x[1][0])[0]!;
      joint!.push(jt + Math.min(0.99, 1 - on / n));
    }
    for (let k = 0; k < 3; k++) nor![v * 3 + k]! += N[i * 3 + k]!;
    cornerOf[i] = v;
  }
  for (let v = 0; v < corners.size; v++) {
    const l = Math.hypot(nor![v * 3]!, nor![v * 3 + 1]!, nor![v * 3 + 2]!) || 1;
    for (let k = 0; k < 3; k++) nor![v * 3 + k]! /= l;
  }
  // Triangles that still span three cells, each once.
  const index: number[] = [];
  const seen = new Set<number>();
  const many = cells.size;
  for (let t = 0; t < T.length; t += 3) {
    const [x, y, z] = [T[t]!, T[t + 1]!, T[t + 2]!];
    const [a, b, c] = [cellOf[x]!.id, cellOf[y]!.id, cellOf[z]!.id];
    if (a === b || b === c || a === c) continue;
    const [u, v, w] = a < b && a < c ? [a, b, c] : b < c ? [b, c, a] : [c, a, b];
    const key = (u * many + v) * many + w;
    if (seen.has(key)) continue;
    seen.add(key);
    index.push(cornerOf[x]!, cornerOf[y]!, cornerOf[z]!);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos!, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor!, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col!, 3));
  g.setAttribute('aJoint', new THREE.Float32BufferAttribute(joint!, 1));
  g.setIndex(index);
  return g;
}
