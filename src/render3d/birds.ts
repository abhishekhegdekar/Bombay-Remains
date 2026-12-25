import * as THREE from 'three';
import { GeoBuilder } from './geo';

/**
 * Birds. Every kind is the same small bird in its own colours and size, one instanced draw for all of
 * them: its wings beat in the shader, and fold along its back when it stands. A flock crosses the sky
 * in front of whoever is looking, kites and gulls turn slow circles, and pigeons peck about on open
 * ground until somebody comes too near.
 */

export type BirdKind = 'egret' | 'kite' | 'parakeet' | 'crow' | 'gull' | 'pigeon' | 'bat';

interface Kind {
  body: string;
  wing: string;
  size: number;
  /** How many fly together, how fast (m/s) and how quick their wing beats (rad/s). */
  n: number;
  speed: number;
  beat: number;
  /** Shares of the time the wings are held still. */
  glide: number;
  /** They turn circles this wide (m) instead of crossing. */
  ring?: number;
  /** In a skein, one behind the other to both sides. */
  skein?: boolean;
}

export const BIRDS: Record<BirdKind, Kind> = {
  egret: { body: '#f2ece0', wing: '#fbf7ee', size: 2.6, n: 9, speed: 7.5, beat: 11, glide: 0.1, skein: true },
  kite: { body: '#6a4c30', wing: '#4e3826', size: 4.4, n: 3, speed: 6.5, beat: 6, glide: 0.86, ring: 11 },
  parakeet: { body: '#6cb83c', wing: '#4f9a34', size: 1.9, n: 10, speed: 12, beat: 24, glide: 0.15 },
  crow: { body: '#2a2b32', wing: '#1c1d24', size: 2.4, n: 5, speed: 7, beat: 12, glide: 0.2 },
  gull: { body: '#f4f2ec', wing: '#c2c8ce', size: 3, n: 6, speed: 7, beat: 8, glide: 0.62, ring: 8 },
  pigeon: { body: '#8d94a4', wing: '#a9afbd', size: 1.55, n: 8, speed: 11, beat: 22, glide: 0.12, ring: 13 },
  bat: { body: '#2b2836', wing: '#1f1c2a', size: 1.7, n: 6, speed: 8, beat: 17, glide: 0 },
};

/** Room for two flocks in the air and one on the ground. */
const MOST = 28;
const TAU = Math.PI * 2;
/** How high a flock crosses under a camera that looks down, and how near any bird comes to the lens (m). */
const LOW_FLIGHT = 2.6;
export const KEEP_OFF = 11;

/** One bird, a metre of wing at size 2, its beak to +z. `aWing` is how far out along a wing a corner is, with its side. */
function birdShape(): THREE.InstancedBufferGeometry {
  const b = new GeoBuilder();
  b.add(new THREE.SphereGeometry(1, 8, 6).scale(0.055, 0.052, 0.13), '#ffffff', 0, 0, 0);
  b.add(new THREE.SphereGeometry(0.036, 7, 5), '#ffffff', 0, 0.045, 0.125);
  b.add(new THREE.ConeGeometry(0.012, 0.05, 5).rotateX(Math.PI / 2), '#c98a3a', 0, 0.04, 0.178);
  const g = b.build();
  const n = g.getAttribute('position').count;
  const pos = Array.from(g.getAttribute('position').array);
  const col = Array.from(g.getAttribute('color').array);
  const wing: number[] = new Array(n).fill(0);
  /** 1 on wings and tail, which take the wing's colour; 2 on the legs, which are tucked away in the air. */
  const part: number[] = new Array(n).fill(0);
  const tri = (c: number, w: number, ...p: Array<readonly [number, number, number]>): void => {
    for (const order of [[0, 1, 2], [0, 2, 1]]) for (const i of order) {
      pos.push(...p[i]!);
      col.push(1, 1, 1);
      wing.push(w * Math.abs(p[i]![0]));
      part.push(c);
    }
  };
  tri(1, 0, [0, 0.01, -0.1], [0.055, 0.012, -0.27], [-0.055, 0.012, -0.27]);
  for (const s of [-1, 1]) {
    const [root, rear, bend, under, tip, mid] = [[0.03, 0.02, 0.07], [0.03, 0.02, -0.07], [0.2, 0.02, 0.105], [0.21, 0.02, -0.055], [0.48, 0.02, -0.035], [0.34, 0.02, -0.07]].map(([x, y, z]) => [x! * s, y!, z!] as const);
    tri(1, s, root!, bend!, rear!);
    tri(1, s, bend!, under!, rear!);
    tri(1, s, bend!, mid!, under!);
    tri(1, s, bend!, tip!, mid!);
    tri(2, 0, [0.02 * s, -0.04, 0.005], [0.028 * s, -0.105, 0.012], [0.012 * s, -0.04, 0.012]);
    tri(2, 0, [0.02 * s, -0.103, -0.01], [0.034 * s, -0.103, 0.035], [0.012 * s, -0.103, 0.035]);
  }
  const out = new THREE.InstancedBufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1));
  out.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  out.computeVertexNormals();
  g.dispose();
  return out;
}

interface Bird {
  p: THREE.Vector3;
  v: THREE.Vector3;
  seed: number;
  /** 0 standing, 1 on the wing. */
  air: number;
}

interface Flock {
  kind: BirdKind;
  birds: Bird[];
  from: number;
  /** Crossing or circling: where the flock is, and which way it goes. */
  at: THREE.Vector3;
  dir: number;
  turn: number;
  t: number;
  wait: number;
  up: boolean;
  /** Passing under a camera that looks down from above, close over the ground. */
  low: boolean;
}

const tmp = new THREE.Vector3();
const ahead = new THREE.Vector3();
const eye = new THREE.Vector3();

export class Birds {
  readonly mesh: THREE.Mesh;
  private readonly geo = birdShape();
  private readonly place = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  private readonly pose = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  private readonly body = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3);
  private readonly wings = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3);
  private flocks: Flock[] = [];
  private ground: { birds: Bird[]; from: number; home: THREE.Vector3; r: number; back: number } | null = null;
  private t = 0;
  private count = 0;

  constructor() {
    for (const [k, a] of Object.entries({ iPlace: this.place, iPose: this.pose, iBody: this.body, iWings: this.wings })) this.geo.setAttribute(k, a.setUsage(THREE.DynamicDrawUsage));
    this.geo.instanceCount = 0;
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>
attribute float aWing;
attribute float aPart;
attribute vec4 iPlace;
attribute vec4 iPose;
attribute vec3 iBody;
attribute vec3 iWings;
mat3 birdTurn;`)
        .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= aPart > 1.5 ? vec3(0.62, 0.3, 0.24) : aPart > 0.5 ? iWings : iBody;')
        // iPose: which way it heads, how far it leans over, where its wings are in their beat, how much it flies.
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
float birdC = cos(iPose.x), birdS = sin(iPose.x), birdL = iPose.y;
birdTurn = mat3(birdC, 0.0, -birdS, 0.0, 1.0, 0.0, birdS, 0.0, birdC) * mat3(cos(birdL), sin(birdL), 0.0, -sin(birdL), cos(birdL), 0.0, 0.0, 0.0, 1.0);
if (aPart > 0.5) objectNormal = vec3(0.0, objectNormal.y < 0.0 ? -1.0 : 1.0, 0.0);
objectNormal = birdTurn * objectNormal;`)
        .replace('#include <begin_vertex>', `vec3 transformed = position;
float wingOut = abs(aWing);
if (wingOut > 0.0) {
  // The tip follows the elbow a little late, so the wing bends through each beat.
  vec3 fly = transformed;
  fly.y += sin(iPose.z - wingOut * 1.9) * wingOut * (0.75 - wingOut * 0.35) + wingOut * 0.12;
  fly.x *= 1.0 - 0.16 * abs(sin(iPose.z));
  vec3 rest = vec3(sign(aWing) * (0.052 - wingOut * 0.05), 0.022 + wingOut * 0.02, 0.05 - wingOut * 0.52 + position.z * 0.45);
  transformed = mix(rest, fly, iPose.w);
}
if (aPart > 1.5) transformed.y = mix(transformed.y, -0.03, iPose.w);
transformed = birdTurn * (transformed * iPlace.w) + iPlace.xyz;`);
    };
    mat.customProgramCacheKey = () => 'birds';
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
  }

  /** Which birds are about: `sky` in the air, taking turns, and `ground` pigeons round a spot. */
  set(sky: readonly BirdKind[], ground?: { x: number; y?: number; z: number; r: number; n?: number }): void {
    this.flocks = [];
    this.count = 0;
    const add = (kind: BirdKind, n: number): number => {
      const from = this.count;
      const [b, w] = [new THREE.Color(BIRDS[kind].body), new THREE.Color(BIRDS[kind].wing)];
      for (let i = 0; i < n && this.count < MOST; i++, this.count++) {
        const k = 0.9 + ((i * 37) % 10) * 0.02;
        this.body.setXYZ(this.count, b.r * k, b.g * k, b.b * k);
        this.wings.setXYZ(this.count, w.r * k, w.g * k, w.b * k);
      }
      return from;
    };
    const make = (n: number, air: number): Bird[] => Array.from({ length: n }, (_, i) => ({ p: new THREE.Vector3(0, -900, 0), v: new THREE.Vector3(), seed: Math.sin(i * 12.99 + 4.1) * 0.5 + 0.5, air }));
    for (const [i, kind] of sky.slice(0, 2).entries()) {
      const from = add(kind, BIRDS[kind].n);
      this.flocks.push({ kind, from, birds: make(this.count - from, 1), at: new THREE.Vector3(), dir: 0, turn: i % 2 ? -1 : 1, t: 0, wait: 0.5 + i * 5, up: false, low: false });
    }
    this.ground = null;
    if (ground) {
      const from = add('pigeon', ground.n ?? 8);
      const birds = make(this.count - from, 0);
      const home = new THREE.Vector3(ground.x, ground.y ?? 0, ground.z);
      for (const [i, b] of birds.entries()) b.p.copy(home).add(tmp.set(Math.cos(i * 2.4) * ground.r * Math.sqrt((i + 0.6) / birds.length), 0, Math.sin(i * 2.4) * ground.r * Math.sqrt((i + 0.6) / birds.length)));
      for (const [i, b] of birds.entries()) b.v.set(Math.sin(i * 5.3), 0, Math.cos(i * 5.3));
      this.ground = { birds, from, home, r: ground.r, back: 0 };
    }
    this.body.needsUpdate = this.wings.needsUpdate = true;
    this.geo.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
  }

  /** Moves the pigeons' ground to somewhere further on, with all of them standing on it. */
  settle(x: number, z: number, y = 0): void {
    const g = this.ground;
    if (!g) return;
    g.home.set(x, y, z);
    g.back = 0;
    for (const [i, b] of g.birds.entries()) {
      const spot = Math.sqrt((i + 0.6) / g.birds.length) * g.r;
      b.p.set(x + Math.cos(i * 2.4) * spot, y + 0.14, z + Math.sin(i * 2.4) * spot);
      b.air = 0;
    }
  }

  /** Which side of the road the pigeons are on. */
  get homeX(): number {
    return this.ground?.home.x ?? 0;
  }

  /** `near` are people (and dogs) the pigeons keep clear of. */
  update(dt: number, camera: THREE.Camera, near: ReadonlyArray<{ x: number; z: number }> = []): void {
    if (!this.count) return;
    this.t += dt;
    for (const f of this.flocks) this.fly(f, dt, camera);
    if (this.ground) this.peck(this.ground, dt, near);
    this.place.needsUpdate = this.pose.needsUpdate = true;
  }

  private fly(f: Flock, dt: number, camera: THREE.Camera): void {
    const K = BIRDS[f.kind];
    if (!f.up) {
      f.wait -= dt;
      if (f.wait > 0) return this.hide(f);
      this.launch(f, camera);
      if (!f.up) return;
    }
    f.t += dt;
    camera.getWorldPosition(eye);
    const [cs, sn] = [Math.sin(f.dir), Math.cos(f.dir)];
    const ring = f.low ? 0 : (K.ring ?? 0);
    if (!ring) f.at.add(tmp.set(cs * K.speed * dt, 0, sn * K.speed * dt));
    for (const [i, b] of f.birds.entries()) {
      const s = b.seed;
      let [yaw, lean] = [f.dir, 0];
      if (ring) {
        // Each on its own circle, a little higher or lower than the next.
        const r = ring * (0.65 + 0.6 * s);
        const a = f.turn * (f.t * K.speed) / r + i * 2.1;
        b.p.set(f.at.x + Math.cos(a) * r + Math.sin(f.t * 0.13 + i) * 3, f.at.y + (s - 0.5) * 5 + Math.sin(f.t * 0.4 + i * 2) * 0.8, f.at.z + Math.sin(a) * r);
        yaw = Math.atan2(-Math.sin(a) * f.turn, Math.cos(a) * f.turn);
        lean = f.turn * 0.42;
      } else {
        const back = K.skein ? Math.ceil(i / 2) : (i / f.birds.length) * 3.4;
        const side = K.skein ? (i % 2 ? 1 : -1) * back * 1.05 : (((i * 7) % 5) - 2) * 0.95 + Math.sin(f.t * 1.3 + i * 2) * 0.35;
        const along = -back * (K.skein ? 1.25 : 1.6) + Math.sin(f.t * 0.7 + i * 1.7) * 0.35;
        const y = Math.sin(f.t * (K.skein ? 0.8 : 2.1) + i * 1.3) * (K.skein ? 0.22 : 0.55) + (K.skein ? 0 : (s - 0.5) * 1.6);
        b.p.set(f.at.x + cs * along + sn * side, f.at.y + y, f.at.z + sn * along - cs * side);
        yaw = f.dir + Math.sin(f.t * 0.9 + i) * 0.06;
        lean = Math.sin(f.t * 1.1 + i * 1.9) * 0.1;
      }
      // Wings held for a while between beats, longer for the big ones.
      const cyc = (f.t * 0.22 + s) % 1;
      const held = cyc < K.glide;
      const beat = held ? 0.5 + Math.sin(f.t * 1.7 + i) * 0.12 : f.t * K.beat * (0.92 + s * 0.16) + i * 0.9;
      // One that comes at the camera is gone before it fills the picture.
      const near = THREE.MathUtils.smoothstep(b.p.distanceTo(eye), KEEP_OFF, KEEP_OFF + 5);
      this.put(f.from + i, b.p, K.size * near, yaw, lean, beat, 1);
    }
    // Gone by, or its circle no longer anywhere the camera looks: the next flock comes in view.
    camera.getWorldPosition(tmp);
    const off = Math.hypot(f.at.x - tmp.x, f.at.z - tmp.z);
    camera.getWorldDirection(ahead);
    const seen = (f.at.x - tmp.x) * ahead.x + (f.at.z - tmp.z) * ahead.z > off * 0.55;
    if (off > (ring ? 120 : f.low ? 40 : 78) || f.t > (ring ? 40 : 14) || (!f.low && !seen && f.t > (ring ? 7 : 5))) {
      f.up = false;
      f.wait = ring ? 1 : (f.low ? 9 : 4) + f.birds[0]!.seed * 5;
    }
  }

  /** Off across the view: from one edge of it to the other, over the horizon but still in the picture. */
  private launch(f: Flock, camera: THREE.Camera): void {
    const K = BIRDS[f.kind];
    f.up = true;
    f.t = 0;
    f.turn = -f.turn;
    camera.getWorldDirection(ahead);
    camera.getWorldPosition(tmp);
    const yaw = Math.atan2(ahead.x, ahead.z);
    const far = K.ring ? 52 : 36;
    // Up where the picture still has sky: some way under its top edge, whatever the lens.
    const cam = camera as THREE.PerspectiveCamera;
    const half = ((cam.fov ?? 40) * Math.PI) / 360;
    const tilt = Math.asin(THREE.MathUtils.clamp(ahead.y, -1, 1));
    f.low = tilt + half < 0.08;
    if (f.low) {
      // No sky in the picture: they cross over the ground at the far edge of it, well beyond whoever
      // the camera is on. Where there is no such place (a close view, a room), they stay away.
      const down = -(tilt + half * 0.7);
      const drop = (tmp.y - LOW_FLIGHT) / Math.tan(Math.max(0.02, down));
      if (drop < 15) {
        f.up = false;
        f.wait = 3;
        return this.hide(f);
      }
      const flat = Math.min(38, drop);
      const wide = Math.min(1, half * (cam.aspect ?? 1.6)) * flat + 4;
      f.at.set(tmp.x + Math.sin(yaw) * flat - f.turn * Math.cos(yaw) * wide, LOW_FLIGHT, tmp.z + Math.cos(yaw) * flat + f.turn * Math.sin(yaw) * wide);
      f.dir = yaw + f.turn * (Math.PI / 2 - 0.35);
      return;
    }
    const lift = Math.min(0.42, Math.max(0.12, tilt + half * 0.62));
    const wide = Math.min(1, half * (cam.aspect ?? 1.6)) * far;
    const side = K.ring ? f.turn * wide * 0.4 : -f.turn * (wide + 5);
    f.at.set(tmp.x + Math.sin(yaw) * far + Math.cos(yaw) * side, Math.max(7, tmp.y + Math.tan(lift) * far), tmp.z + Math.cos(yaw) * far - Math.sin(yaw) * side);
    // Mostly across, and a little away.
    f.dir = yaw + f.turn * (Math.PI / 2 - 0.25);
  }

  private peck(g: NonNullable<Birds['ground']>, dt: number, near: ReadonlyArray<{ x: number; z: number }>): void {
    const close = near.some((n) => Math.hypot(n.x - g.home.x, n.z - g.home.z) < g.r + 1.7);
    if (close) g.back = 7;
    else g.back = Math.max(0, g.back - dt);
    const K = BIRDS.pigeon;
    for (const [i, b] of g.birds.entries()) {
      const up = g.back > Math.max(0, (b.seed - 0.3) * 1.5);
      if (up) {
        // Up in a clatter, round over the roof, and down again when it is quiet.
        b.air = Math.min(1, b.air + dt * 4);
        const a = this.t * 0.95 + i * 0.22;
        const r = g.r + 6 + b.seed * 3;
        tmp.set(g.home.x + Math.cos(a) * r, g.home.y + 6.5 + b.seed * 2.4, g.home.z + Math.sin(a) * r);
        b.v.lerp(tmp.sub(b.p).clampLength(0, 9), Math.min(1, dt * 1.6));
        b.p.addScaledVector(b.v, dt);
        this.put(g.from + i, b.p, K.size, Math.atan2(b.v.x, b.v.z), 0.25, this.t * K.beat + i, b.air);
        continue;
      }
      const spot = Math.sqrt((i + 0.6) / g.birds.length) * g.r;
      tmp.set(g.home.x + Math.cos(i * 2.4) * spot, g.home.y + 0.14, g.home.z + Math.sin(i * 2.4) * spot);
      const drop = b.p.distanceTo(tmp);
      if (b.air > 0 && drop > 0.25) {
        b.v.lerp(tmp.sub(b.p).clampLength(0, Math.max(1.4, drop * 1.2)), Math.min(1, dt * 3));
        b.p.addScaledVector(b.v, dt);
        this.put(g.from + i, b.p, K.size, Math.atan2(b.v.x, b.v.z), 0, this.t * K.beat + i, 1);
        continue;
      }
      b.air = Math.max(0, b.air - dt * 4);
      // A few steps, a stop, a peck.
      const beat = (this.t * 0.35 + b.seed * 9) % 1;
      const step = Math.floor(this.t * 0.35 + b.seed * 9);
      const yaw = Math.sin(step * 7.7 + i * 3.1) * Math.PI;
      const [nx, nz] = [Math.sin(yaw), Math.cos(yaw)];
      if (beat < 0.3) {
        const [x, z] = [b.p.x + nx * dt * 0.28, b.p.z + nz * dt * 0.28];
        if (Math.hypot(x - g.home.x, z - g.home.z) < g.r) b.p.set(x, b.p.y, z);
      }
      b.p.y = g.home.y + 0.14 + (beat > 0.45 && beat < 0.8 ? -Math.abs(Math.sin(this.t * 9 + i)) * 0.02 : 0);
      this.put(g.from + i, b.p, K.size, yaw, 0, 0, b.air);
    }
  }

  private hide(f: Flock): void {
    for (let i = 0; i < f.birds.length; i++) this.place.setXYZW(f.from + i, 0, -900, 0, 0);
  }

  private put(i: number, p: THREE.Vector3, size: number, yaw: number, lean: number, beat: number, air: number): void {
    this.place.setXYZW(i, p.x, p.y, p.z, size);
    this.pose.setXYZW(i, yaw, lean, beat % TAU, air);
  }

  dispose(): void {
    this.geo.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
