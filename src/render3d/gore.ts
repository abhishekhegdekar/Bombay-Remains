import * as THREE from 'three';
import { BEND_PARS, bendUniform } from './bend';
import type { Figure } from './rig';

/**
 * What a blow does to one of the dead, on foot: a spray the way the weapon went, drops that stay
 * where they land, cloth and dust, a pool under a body, and limbs that come off a blade and fall
 * with weight. Without the blood setting it is dust, cloth and a dry arm.
 */

// ---- The spray: every drop, puff, scrap and pool in one mesh, moved by its shader alone ----

const MAX = 420;
const DROP = 0;
const PUFF = 1;
const SCRAP = 2;
const POOL = 3;

const VERT = `
attribute vec4 aFrom; attribute vec4 aVel; attribute vec4 aLook; attribute vec3 aCol;
uniform float uTime;
varying vec2 vP; varying vec3 vCol; varying float vA; varying float vKind; varying float vSeed; varying float vFlat;
${BEND_PARS}
void main() {
  float t = uTime - aFrom.w;
  float life = aVel.w, size = aLook.x, kind = aLook.y, floorY = aLook.w;
  vKind = kind; vSeed = aLook.z; vCol = aCol; vP = uv * 2.0 - 1.0; vFlat = 0.0;
  if (t < 0.0 || t > life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = 0.0; return; }
  vec2 q = vP * size;
  vec3 at;
  vA = min(1.0, (life - t) * 1.6);
  if (kind > 2.5) {
    // A pool: spreads fast, then slowly.
    float k = 1.0 - exp(-t * 0.9);
    at = aFrom.xyz + vec3(q.x, 0.0, -q.y) * (0.18 + 0.82 * k);
    vFlat = 1.0;
    gl_Position = projectionMatrix * viewMatrix * vec4(brBend(at), 1.0);
    return;
  }
  if (kind > 0.5 && kind < 1.5) {
    // Dust hangs: it is slowed at once, swells and thins out.
    float s = (1.0 - exp(-t * 3.2)) / 3.2;
    at = aFrom.xyz + aVel.xyz * s;
    vec4 mv = viewMatrix * vec4(brBend(at), 1.0);
    mv.xy += q * (0.45 + 1.5 * (1.0 - exp(-t * 2.4)));
    float u = t / life;
    vA = smoothstep(0.0, 0.08, u) * (1.0 - u) * (1.0 - u);
    gl_Position = projectionMatrix * mv;
    return;
  }
  float g = kind > 1.5 ? 5.0 : 11.0;
  // When it comes down, and where: it stays there.
  float h = max(0.0, aFrom.y - floorY);
  float land = (aVel.y + sqrt(aVel.y * aVel.y + 2.0 * g * h)) / g;
  float s = min(t, land);
  float drag = kind > 1.5 ? 0.7 : 0.92;
  at = aFrom.xyz + vec3(aVel.x * s * drag, aVel.y * s - 0.5 * g * s * s, aVel.z * s * drag);
  if (t >= land) {
    vFlat = 1.0;
    float a = vSeed * 6.2831;
    vec2 r = mat2(cos(a), sin(a), -sin(a), cos(a)) * (kind > 1.5 ? q : q * vec2(2.3, 1.5));
    gl_Position = projectionMatrix * viewMatrix * vec4(brBend(vec3(at.x + r.x, floorY, at.z + r.y)), 1.0);
    return;
  }
  vec4 mv = viewMatrix * vec4(brBend(at), 1.0);
  if (kind > 1.5) {
    // A scrap turns over as it flies.
    float a = vSeed * 6.2831 + t * (5.0 + vSeed * 7.0);
    q = mat2(cos(a), sin(a), -sin(a), cos(a)) * (q * vec2(1.0, 0.25 + 0.75 * abs(cos(t * 9.0 + vSeed * 9.0))));
    mv.xy += q;
  } else {
    // A drop is drawn out along the way it goes.
    vec3 v = (viewMatrix * vec4(aVel.x, aVel.y - g * t, aVel.z, 0.0)).xyz;
    vec2 d = normalize(v.xy + vec2(1e-4, 0.0));
    // (Small in the air: it is the mark it leaves that is wide.)
    float l = 1.0 + min(5.0, length(v.xy) * 1.3);
    mv.xy += (d * q.x * l + vec2(-d.y, d.x) * q.y) * 0.34;
  }
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = `
varying vec2 vP; varying vec3 vCol; varying float vA; varying float vKind; varying float vSeed; varying float vFlat;
uniform float uLight;
float wob(float a) { return 0.13 * sin(a * 3.0 + vSeed * 40.0) + 0.08 * sin(a * 5.0 + vSeed * 91.0) + 0.05 * sin(a * 9.0 + vSeed * 17.0); }
void main() {
  if (vA <= 0.0) discard;
  float r = length(vP), a = atan(vP.y, vP.x), k;
  vec3 c = vCol;
  if (vKind > 2.5) {
    float e = 0.74 + wob(a);
    k = 1.0 - smoothstep(e - 0.05, e, r);
    // Wet: darker to the middle, a thin bright lip where it catches the light.
    c *= 0.72 + 0.5 * smoothstep(e - 0.3, e - 0.05, r);
    k *= 0.9;
  } else if (vKind > 1.5) {
    k = step(abs(vP.x) + 0.35 * abs(vP.y) + wob(a) * 0.8, 0.8) * step(abs(vP.y), 0.62 + wob(a + 2.0));
  } else if (vKind > 0.5) {
    k = pow(max(0.0, 1.0 - r * (1.0 + wob(a) * 0.9)), 1.6) * 0.5;
  } else {
    float e = vFlat > 0.5 ? 0.72 + wob(a) * 1.4 : 0.9;
    k = 1.0 - smoothstep(e - 0.18, e, r);
  }
  if (k * vA < 0.01) discard;
  gl_FragColor = vec4(c * uLight, k * vA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const BLOOD = ['#4a070a', '#5c0b0e', '#330507'];
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

export class Spray {
  readonly mesh: THREE.Mesh;
  private readonly from = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private readonly vel = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private readonly look = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private readonly col = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
  private readonly mat: THREE.ShaderMaterial;
  private n = 0;
  private time = 1;
  /** When the last of them is gone: the mesh is not drawn after that. */
  private till = 0;
  private readonly c = new THREE.Color();

  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    g.index = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 2, 1, 3]), 1);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2));
    g.setAttribute('aFrom', this.from);
    g.setAttribute('aVel', this.vel);
    g.setAttribute('aLook', this.look);
    g.setAttribute('aCol', this.col);
    g.instanceCount = MAX;
    this.from.array.fill(-99);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, brB: bendUniform, uLight: { value: 1 } }, vertexShader: VERT, fragmentShader: FRAG });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.visible = false;
  }

  private put(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, colour: string, floor: number): void {
    const i = this.n;
    this.n = (i + 1) % MAX;
    this.from.setXYZW(i, x, y, z, this.time);
    this.vel.setXYZW(i, vx, vy, vz, life);
    this.look.setXYZW(i, size, kind, Math.random(), floor + 0.012 + (i % 40) * 0.0003);
    this.c.set(colour);
    this.col.setXYZ(i, this.c.r, this.c.g, this.c.b);
    for (const a of [this.from, this.vel, this.look, this.col]) a.needsUpdate = true;
    this.till = Math.max(this.till, this.time + life);
  }

  /** Drops thrown the way (dx, dz) goes, in a cone that opens upwards. */
  blood(x: number, y: number, z: number, dx: number, dz: number, n: number, power: number, floor = 0): void {
    for (let i = 0; i < n; i++) {
      const s = rnd(0.5, 3.6) * power;
      const side = rnd(-0.55, 0.55);
      this.put(DROP, x + rnd(-0.06, 0.06), y + rnd(-0.1, 0.1), z + rnd(-0.06, 0.06), (dx - dz * side) * s, rnd(-0.6, 1.9) * power, (dz + dx * side) * s, rnd(5, 8), i % 6 === 0 ? rnd(0.026, 0.038) : rnd(0.008, 0.022), BLOOD[i % 3]!, floor);
    }
    // The finest of it hangs in the air for a moment.
    this.put(PUFF, x, y, z, dx * 1.4 * power, 0.4, dz * 1.4 * power, 0.42, 0.3 * power, '#6a1214', floor);
  }

  dust(x: number, y: number, z: number, dx: number, dz: number, n: number, size: number, colour = '#8d8474'): void {
    for (let i = 0; i < n; i++) this.put(PUFF, x + rnd(-0.12, 0.12), y + rnd(-0.12, 0.12), z + rnd(-0.12, 0.12), dx * rnd(0.4, 2.2) + rnd(-0.5, 0.5), rnd(0.1, 0.9), dz * rnd(0.4, 2.2) + rnd(-0.5, 0.5), rnd(0.6, 1.1), size * rnd(0.7, 1.2), colour, 0);
  }

  /** Scraps of what it wore (or chips off a wall). */
  scraps(x: number, y: number, z: number, dx: number, dz: number, n: number, colour: string, floor = 0, size = 0.026): void {
    for (let i = 0; i < n; i++) {
      const s = rnd(0.4, 2.2);
      this.put(SCRAP, x, y + rnd(-0.12, 0.12), z, dx * s + rnd(-0.6, 0.6), rnd(0.6, 2.2), dz * s + rnd(-0.6, 0.6), rnd(3, 5), size * rnd(0.6, 1.3), colour, floor);
    }
  }

  pool(x: number, z: number, size: number, floor = 0): void {
    this.put(POOL, x, floor + 0.014 + (this.n % 40) * 0.0003, z, 0, 0, 0, 11, size, '#3a0507', floor);
  }

  /** `light`: how much light there is to see it by. */
  update(dt: number, light: number): void {
    this.time += dt;
    this.mat.uniforms.uTime!.value = this.time;
    this.mat.uniforms.uLight!.value = light;
    this.mesh.visible = this.time < this.till;
  }

  clear(): void {
    this.from.array.fill(-99);
    this.from.needsUpdate = true;
    this.till = 0;
    this.mesh.visible = false;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}

// ---- Limbs ----

export type Cut = 'armL' | 'armR' | 'foreL' | 'foreR' | 'shinL' | 'shinR' | 'legL' | 'legR' | 'head';

/** What a blade takes off, or nothing. `dice`: two rolls, 0..1. With the blood setting off only an arm ever comes off, and dry. */
export function cutBy(weapon: string, blood: boolean, dice: readonly [number, number], legs: boolean): Cut | null {
  const often = weapon === 'axe' ? 0.7 : weapon === 'machete' ? 0.5 : 0;
  if (dice[0] >= often) return null;
  const arms: Cut[] = ['foreL', 'foreR', 'armL', 'armR'];
  const all: Cut[] = !blood ? arms : weapon === 'axe' ? [...arms, 'head', 'head', ...(legs ? (['shinL', 'shinR', 'legL', 'legR'] as const) : [])] : [...arms, ...arms, 'head'];
  return all[Math.min(all.length - 1, Math.floor(dice[1] * all.length))]!;
}

interface Piece {
  mesh: THREE.Mesh;
  /** The cut end and the far end, now and a step ago. */
  a: THREE.Vector3;
  b: THREE.Vector3;
  a0: THREE.Vector3;
  b0: THREE.Vector3;
  long: number;
  thick: number;
  /** Which way the far end lies in its own frame. */
  axis: THREE.Vector3;
  t: number;
  still: number;
  floor: number;
}

const cutCache = new WeakMap<THREE.BufferGeometry, Map<string, { geo: THREE.BufferGeometry; tip: number; thick: number }>>();
const KEEP = ['position', 'normal', 'color', 'surf', 'sway', 'uv', 'aFaceI', 'aFaceW'];

/** The part of a body that hangs on one joint, as a plain shape in that joint's own frame. */
export function limbOf(body: THREE.SkinnedMesh, joint: THREE.Object3D): { geo: THREE.BufferGeometry; tip: number; thick: number } | null {
  const src = body.geometry;
  let had = cutCache.get(src);
  if (!had) cutCache.set(src, (had = new Map()));
  const bones = body.skeleton.bones as THREE.Object3D[];
  const at = bones.indexOf(joint);
  if (at < 0) return null;
  const found = had.get(String(at));
  if (found) return found;
  const mine = bones.map((b) => {
    for (let o: THREE.Object3D | null = b; o; o = o.parent) if (o === joint) return true;
    return false;
  });
  const si = src.getAttribute('skinIndex');
  const sw = src.getAttribute('skinWeight');
  const n = si.count;
  const on = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    let w = 0;
    for (let k = 0; k < 4; k++) if (mine[si.getComponent(i, k)]) w += sw.getComponent(i, k);
    on[i] = w > 0.5 ? 1 : 0;
  }
  const index = src.index;
  const corners = index ? index.count : n;
  const pick: number[] = [];
  for (let i = 0; i < corners; i += 3) {
    const [p, q, r] = index ? [index.getX(i), index.getX(i + 1), index.getX(i + 2)] : [i, i + 1, i + 2];
    if (on[p] && on[q] && on[r]) pick.push(p, q, r);
  }
  if (pick.length < 30) return null;
  const map = new Map<number, number>();
  const order: number[] = [];
  const idx = pick.map((i) => {
    let to = map.get(i);
    if (to === undefined) {
      to = order.length;
      map.set(i, to);
      order.push(i);
    }
    return to;
  });
  const geo = new THREE.BufferGeometry();
  for (const name of KEEP) {
    const a = src.getAttribute(name);
    if (!a) continue;
    const v = new Float32Array(order.length * a.itemSize);
    order.forEach((i, j) => {
      for (let e = 0; e < a.itemSize; e++) v[j * a.itemSize + e] = a.getComponent(i, e);
    });
    geo.setAttribute(name, new THREE.BufferAttribute(v, a.itemSize));
  }
  geo.setIndex(idx);
  geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(body.skeleton.boneInverses[at]!, body.bindMatrix));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  const box = geo.boundingBox!;
  const tip = Math.abs(box.min.y) > box.max.y ? box.min.y : box.max.y;
  // How thick it is where it was cut.
  const pos = geo.getAttribute('position');
  let [sum, cnt] = [0, 0];
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) * Math.sign(tip);
    if (y > 0.09) continue;
    sum += Math.hypot(pos.getX(i), pos.getZ(i));
    cnt++;
  }
  const made = { geo, tip, thick: Math.min(0.11, Math.max(0.035, cnt ? sum / cnt : 0.05)) };
  had.set(String(at), made);
  src.addEventListener('dispose', () => geo.dispose());
  return made;
}

/** The end of a cut: torn flesh round a bone (dry and grey without blood), its face to +y, one unit across. */
function stumpShape(blood: boolean): THREE.BufferGeometry {
  const [flesh, deep, bone] = (blood ? ['#38080a', '#1d0406', '#a89b80'] : ['#5a564c', '#3b3932', '#c9c1ab']).map((c) => new THREE.Color(c));
  const pos: number[] = [];
  const col: number[] = [];
  const rings: Array<[number, number, THREE.Color]> = [[1, -0.35, flesh!], [1.02, 0.04, flesh!], [0.72, 0.2, deep!], [0.34, 0.16, deep!], [0.32, 0.42, bone!], [0, 0.4, bone!]];
  const N = 14;
  const p = (i: number, j: number): [number, number, number] => {
    const [r, y] = rings[i]!;
    const a = (j / N) * Math.PI * 2;
    // Ragged: no two ends of it stand level.
    const rag = i > 0 && i < 4 ? Math.sin(a * 5 + i) * 0.09 : 0;
    return [Math.cos(a) * r * (1 + rag * 0.6), y + rag, Math.sin(a) * r * (1 + rag * 0.6)];
  };
  for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < N; j++) for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) {
    pos.push(...p(i + u, j + v));
    const c = rings[i + u]![2];
    col.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

const _d = new THREE.Vector3();
const _e = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const GONE = 1e-4;
/** How long a limb lies there before it sinks away. */
const LIES = 9;

export class Limbs {
  private readonly pieces: Piece[] = [];
  private readonly stumpMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private readonly shapes = [stumpShape(false), stumpShape(true)];
  /** What is off each body, to be put back when the body is used again. */
  private readonly off = new Map<Figure, Array<{ joint: THREE.Object3D; stump: THREE.Mesh; size: THREE.Vector3 }>>();

  constructor(private readonly scene: THREE.Scene) {}

  /** Takes a limb off a figure and throws it. Gives where the cut is, or null when this body has none to lose. */
  sever(f: Figure, cut: Cut, dir: THREE.Vector3, power: number, blood: boolean, floor: number, out: THREE.Vector3): THREE.Vector3 | null {
    const joint = f[cut] as THREE.Object3D;
    if (!f.body || !joint.parent) return null;
    const limb = limbOf(f.body, joint);
    if (!limb) return null;
    f.root.updateMatrixWorld(true);
    joint.matrixWorld.decompose(out, _q, _s);
    while (this.pieces.length >= 8) this.drop(0);
    const mesh = new THREE.Mesh(limb.geo, f.body.material);
    mesh.position.copy(out);
    mesh.quaternion.copy(_q);
    mesh.scale.copy(_s);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const sign = Math.sign(limb.tip);
    mesh.add(this.stump(limb.thick, blood, -sign));
    this.scene.add(mesh);
    const axis = new THREE.Vector3(0, sign, 0);
    const long = Math.abs(limb.tip) * _s.y * 0.9;
    const a = out.clone();
    const b = _d.copy(axis).applyQuaternion(_q).multiplyScalar(long).add(out).clone();
    const step = 1 / 120;
    // The cut end is struck, the far end lags: it turns over in the air.
    const v = _e.copy(dir).multiplyScalar(rnd(1.6, 3) * power).setY(rnd(1.8, 3.1) * power);
    const a0 = a.clone().addScaledVector(v, -step);
    v.x += rnd(-1.6, 1.6);
    v.z += rnd(-1.6, 1.6);
    v.y -= rnd(0.8, 2.4);
    const b0 = b.clone().addScaledVector(v, -step);
    this.pieces.push({ mesh, a, b, a0, b0, long, thick: Math.max(0.03, limb.thick * _s.x * (cut === 'head' ? 1.5 : 0.8)), axis, t: 0, still: 0, floor });
    // What is left of it on the body: the joint shrinks to nothing, and a stump closes the hole.
    const stump = this.stump(limb.thick * 0.92, blood, sign);
    stump.position.copy(joint.position);
    stump.quaternion.copy(joint.quaternion);
    joint.parent.add(stump);
    const list = this.off.get(f) ?? [];
    list.push({ joint, stump, size: joint.scale.clone() });
    joint.scale.setScalar(GONE);
    this.off.set(f, list);
    return out;
  }

  private stump(r: number, blood: boolean, side: number): THREE.Mesh {
    const m = new THREE.Mesh(this.shapes[blood ? 1 : 0], this.stumpMat);
    m.scale.set(r, r * side, r);
    return m;
  }

  /** The body is whole again (it is somebody else now). */
  mend(f: Figure): void {
    for (const { joint, stump, size } of this.off.get(f) ?? []) {
      joint.scale.copy(size);
      stump.removeFromParent();
    }
    this.off.delete(f);
  }

  private acc = 0;
  update(dt: number): void {
    this.acc = Math.min(0.05, this.acc + dt);
    const step = 1 / 120;
    const run = this.pieces.length > 0;
    while (this.acc >= step) {
      this.acc -= step;
      if (run) for (const p of this.pieces) if (p.still < 0.25) this.fall(p, step);
    }
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i]!;
      p.t += dt;
      // Turned from how it lay to how it lies now, by the shortest way.
      _d.copy(p.axis).applyQuaternion(p.mesh.quaternion);
      _e.copy(p.b).sub(p.a).normalize();
      _q.setFromUnitVectors(_d, _e);
      p.mesh.quaternion.premultiply(_q);
      p.mesh.position.copy(p.a);
      p.mesh.position.y -= Math.max(0, p.t - LIES) * 0.25;
      if (p.t > LIES + 0.9) this.drop(i);
    }
  }

  private fall(p: Piece, step: number): void {
    let motion = 0;
    for (const [now, was] of [[p.a, p.a0], [p.b, p.b0]] as const) {
      const low = now.y <= p.floor + p.thick + 0.002;
      _d.copy(now).sub(was);
      if (low) _d.multiplyScalar(0.86);
      motion += Math.abs(_d.x) + Math.abs(_d.y) + Math.abs(_d.z);
      was.copy(now);
      now.add(_d);
      now.y -= 13 * step * step;
    }
    for (let k = 0; k < 3; k++) {
      _d.copy(p.b).sub(p.a);
      const l = _d.length() || 1e-6;
      _d.multiplyScalar(((l - p.long) / l) * 0.5);
      p.a.add(_d);
      p.b.sub(_d);
      for (const [now, was] of [[p.a, p.a0], [p.b, p.b0]] as const) {
        const y = p.floor + p.thick;
        if (now.y >= y) continue;
        // A dull thud: a quarter of the way back up at most.
        const v = was.y - now.y;
        now.y = y;
        if (k === 0) was.y = y - Math.max(0, v) * 0.22;
      }
    }
    p.still = motion < 0.0009 ? p.still + step : 0;
  }

  private drop(i: number): void {
    this.pieces.splice(i, 1)[0]?.mesh.removeFromParent();
  }

  clear(): void {
    while (this.pieces.length) this.drop(0);
    for (const f of [...this.off.keys()]) this.mend(f);
  }
}
