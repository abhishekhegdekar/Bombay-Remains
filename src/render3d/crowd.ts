import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { frozenFace, type Figure } from './rig';
import { SOFT_CLOSE_LIGHT } from './finish';
import { SHADOW_ONLY } from './shadows';

/**
 * Street crowds that move without costing a draw call each: people and footpath zombies are baked
 * into one mesh per block, and the vertex shader animates them. Every vertex knows which joint it
 * hangs from (hip, knee, shoulder, elbow, neck, or the torso) and where that joint and its parent
 * are, so the shader can swing thighs and shins, arms and forearms, turn heads and sway the body,
 * then walk the person along the footpath. The same code runs in the shadow pass, so shadows walk
 * with them.
 *
 * Walking is driven by distance, not time: the legs' phase is the distance covered divided by
 * the stride, so feet don't slide, and when someone slows to turn round their stride shrinks with
 * their speed.
 */

/** How a baked figure moves. */
export const enum CrowdMode {
  /** Stands: shifts weight, breathes, looks about, some check a phone. */
  Idle = 1,
  /** Walks back and forth along a clear stretch of footpath, turning at each end. */
  Walk = 2,
  /** A zombie standing: sways, lolls its head, twitches. */
  ZombieIdle = 3,
  /** A zombie shambling back and forth, dragging a leg. */
  ZombieWalk = 4,
  /** A zombie on the road shuffling on the spot towards the traffic. */
  ZombieShuffle = 5,
  /** Stands looking at a phone. */
  Phone = 6,
  /** One of the dead in a column that is moved as a whole: walks on, at `speed`, and looks at nothing. */
  March = 7,
  /** Both arms up and waving, and up on their toes with it. */
  Cheer = 8,
}

export interface CrowdAnim {
  mode: CrowdMode;
  /** 0..1: offsets the cycle and picks variations (phone, reaching arms, limp side). */
  seed: number;
  /** Walking speed in m/s. */
  speed?: number;
  /** Length of the stretch walked, in metres. */
  range?: number;
}

/** Joint codes, as the shader reads them. */
const J = { body: 0, torso: 1, head: 2, armL: 3, foreL: 4, armR: 5, foreR: 6, legL: 7, shinL: 8, legR: 9, shinR: 10 } as const;

/** Collects posed-at-rest figures into one animated geometry. */
export class CrowdBuilder {
  private readonly parts: THREE.BufferGeometry[] = [];

  get empty(): boolean {
    return this.parts.length === 0;
  }

  /** Adds a figure standing at (x, z) facing ry, on ground at height y. The figure is disposed. */
  add(f: Figure, x: number, z: number, ry: number, anim: CrowdAnim, y = 0): void {
    f.resetJoints();
    const holder = new THREE.Group();
    holder.position.y = y;
    holder.add(f.root);
    holder.updateMatrixWorld(true);
    const pivot = (g: THREE.Object3D): THREE.Vector3 => g.getWorldPosition(new THREE.Vector3());
    const joints: Array<[THREE.Object3D, number, THREE.Object3D | null]> = [
      [f.shinL, J.shinL, f.legL], [f.shinR, J.shinR, f.legR], [f.legL, J.legL, null], [f.legR, J.legR, null],
      [f.foreL, J.foreL, f.armL], [f.foreR, J.foreR, f.armR], [f.armL, J.armL, null], [f.armR, J.armR, null],
      [f.head, J.head, null], [f.torso, J.torso, null],
    ];
    const hipY = pivot(f.torso).y;
    f.root.traverse((o) => {
      const m = o as THREE.Mesh;
      // Contact shadows and shadow stand-ins belong to a live figure, not to a baked crowd: baked in,
      // the flat shadow disc caught the rim light (a glow round the feet) and, on a zombie knocked
      // flat, stood up off the road like a stick.
      if (!m.isMesh || !m.visible || m === f.contact || m === f.shadowStand || m.layers.mask === 1 << SHADOW_ONLY) return;
      // The nearest joint above this part decides how it moves.
      let code: number = J.body;
      let a = new THREE.Vector3(0, hipY, 0);
      let b = a.clone();
      for (let p: THREE.Object3D | null = m; p && p !== f.root; p = p.parent) {
        const hit = joints.find((jt) => jt[0] === p);
        if (!hit) continue;
        code = hit[1];
        // A: the joint itself (or, for knees and elbows, the hip or shoulder above); B: the knee or elbow.
        b = pivot(hit[0]);
        a = hit[2] ? pivot(hit[2]) : b.clone();
        break;
      }
      const src = m === f.face ? frozenFace(m) : m.geometry;
      const g = src.index ? src.toNonIndexed() : src.clone();
      if (src !== m.geometry) src.dispose();
      g.applyMatrix4(m.matrixWorld);
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k);
      if (!g.getAttribute('color')) {
        const c = new THREE.Color((m.material as THREE.MeshBasicMaterial).color ?? '#888888');
        g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(g.getAttribute('position').count).fill(0).flatMap(() => [c.r, c.g, c.b]), 3));
      }
      const n = g.getAttribute('position').count;
      const fill = (size: number, v: number[]): THREE.BufferAttribute => {
        const arr = new Float32Array(n * size);
        for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) arr[i * size + k] = v[k]!;
        return new THREE.BufferAttribute(arr, size);
      };
      g.setAttribute('aJoint', fill(1, [code]));
      g.setAttribute('aPivotA', fill(3, [a.x, a.y, a.z]));
      g.setAttribute('aPivotB', fill(3, [b.x, b.y, b.z]));
      g.setAttribute('aBody', fill(4, [x, z, ry, hipY]));
      g.setAttribute('aAnim', fill(4, [anim.mode, anim.seed, anim.speed ?? 1.2, anim.range ?? 0]));
      g.clearGroups();
      this.parts.push(g);
    });
    holder.remove(f.root);
    f.dispose();
  }

  build(): THREE.BufferGeometry {
    if (!this.parts.length) return new THREE.BufferGeometry();
    const merged = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    this.parts.length = 0;
    if (!merged) throw new Error('Could not merge the crowd');
    // The vertices are baked round each person's own feet at the origin; the shader moves them to
    // their spot on the footpath (aBody) and walks them along (aAnim.w). So the bounds must come from
    // those spots, not from the vertices: a sphere round the origin let a whole block's crowd be
    // culled as soon as the start of the block left the screen, and people vanished mid-street.
    const body = merged.getAttribute('aBody');
    const anim = merged.getAttribute('aAnim');
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    for (let i = 0; i < body.count; i++) {
      const reach = anim.getW(i) + 1.2;
      box.expandByPoint(v.set(body.getX(i) - reach, 0, body.getY(i) - reach));
      box.expandByPoint(v.set(body.getX(i) + reach, 2.4, body.getY(i) + reach));
    }
    merged.boundingBox = box;
    merged.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return merged;
  }
}

/** Someone who is not going to get up: where they lie, which way their head points, and which way they fell. */
export interface Fallen {
  fig: Figure;
  x: number;
  z: number;
  y: number;
  yaw: number;
  seed: number;
}

/** Bodies on the ground, each fallen their own way, as one plain mesh that never moves. The figures are disposed. */
export function layDown(all: readonly Fallen[]): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const { fig: f, x, z, y, yaw, seed } of all) {
    const r = (n: number): number => (seed * (7.13 + n * 3.71)) % 1;
    f.resetJoints();
    f.armL.rotation.set(0, 0, 0.5 + r(1) * 1.9);
    f.armR.rotation.set(0, 0, -0.4 - r(2) * 2.1);
    f.foreL.rotation.z = 0.2 + r(3) * 0.9;
    f.foreR.rotation.z = -0.2 - r(4) * 0.9;
    f.legL.rotation.z = 0.05 + r(5) * 0.35;
    f.legR.rotation.z = -0.05 - r(6) * 0.35;
    f.head.rotation.set(0, (r(7) - 0.5) * 2, 0);
    const face = r(8) > 0.45 ? 1 : -1;
    const put = new THREE.Matrix4().makeRotationY(yaw).multiply(new THREE.Matrix4().makeRotationX((face * Math.PI) / 2)).setPosition(x, y + 0.13, z);
    f.root.position.set(0, 0, 0);
    f.root.rotation.set(0, 0, 0);
    f.root.updateMatrixWorld(true);
    f.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.visible || m === f.contact || m === f.shadowStand || m.layers.mask === 1 << SHADOW_ONLY) return;
      const src = m === f.face ? frozenFace(m) : m.geometry;
      const g = src.index ? src.toNonIndexed() : src.clone();
      if (src !== m.geometry) src.dispose();
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k);
      if (!g.getAttribute('color')) {
        const c = new THREE.Color((m.material as THREE.MeshBasicMaterial).color ?? '#888888');
        g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(g.getAttribute('position').count).fill(0).flatMap(() => [c.r, c.g, c.b]), 3));
      }
      g.applyMatrix4(m.matrixWorld);
      g.applyMatrix4(put);
      g.clearGroups();
      parts.push(g);
    });
    f.dispose();
  }
  const merged = parts.length ? mergeGeometries(parts, false) : new THREE.BufferGeometry();
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('Could not merge the fallen');
  return merged;
}

/** Shared clock for every crowd material (seconds). */
export const crowdClock = { value: 0 };
/**
 * The ride, for people to react to: world x and z, and how strongly (0 when there is no ride on the
 * road, up to 1 at speed). People near it turn to look, lean away, and step back from the kerb;
 * close by they flinch, hands up.
 */
export const crowdRide = { value: new THREE.Vector4(0, 0, 0, 0) };

const GLSL = /* glsl */ `
attribute float aJoint;
attribute vec3 aPivotA;
attribute vec3 aPivotB;
attribute vec4 aBody;
attribute vec4 aAnim;
uniform float uCrowdTime;
uniform vec4 uCrowdRide;
uniform vec4 uCrowdHit;

mat3 crRotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 crRotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 crRotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
float crHash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
// Smooth noise in time, for looks and sways that don't repeat on a visible beat.
float crNoise(float t) { float i = floor(t), f = fract(t); f = f * f * (3.0 - 2.0 * f); return mix(crHash(i), crHash(i + 1.0), f) * 2.0 - 1.0; }

// One walk along the path: speeds up over ta seconds, cruises, slows over ta. Steps shorten as they
// slow (step length goes with the square root of speed) and the legs' phase follows the distance
// divided by the step length, so the feet stay planted. Returns (distance, phase distance, step size).
float crLegTotal(float tw, float ta, float V) { return (4.0 / 3.0) * V * ta + V * (tw - 2.0 * ta); }
vec3 crLeg(float u, float tw, float ta, float V, float range, float tot) {
  float d, s, v;
  if (u < ta) {
    d = V * u * u / (2.0 * ta);
    s = V / sqrt(ta) * (2.0 / 3.0) * pow(max(u, 1e-5), 1.5);
    v = V * u / ta;
  } else if (u < tw - ta) {
    d = V * ta * 0.5 + V * (u - ta);
    s = (2.0 / 3.0) * V * ta + V * (u - ta);
    v = V;
  } else {
    float r = max(tw - u, 0.0);
    d = range - V * r * r / (2.0 * ta);
    s = tot - V / sqrt(ta) * (2.0 / 3.0) * pow(max(r, 1e-5), 1.5);
    v = V * r / ta;
  }
  return vec3(d, s, sqrt(clamp(v / V, 0.0, 1.0)));
}

// Stepping on the spot: each foot in turn rises straight up and comes down where it was. The thigh
// comes forward by a and the shin folds back by twice that, so the foot lifts under the knee. A
// walking swing here (thigh back and forth with the knee folding) traces a loop with the foot while
// the body stays put, which reads as pedalling.
void crStepInPlace(float ph, float a, float bend, inout float hipL, inout float hipR, inout float kneeL, inout float kneeR) {
  float l = a * pow(max(0.0, sin(ph)), 2.0);
  float r = a * pow(max(0.0, -sin(ph)), 2.0);
  hipL = -0.4 * l; kneeL = bend + 0.8 * l;
  hipR = -0.4 * r; kneeR = bend + 0.8 * r;
}

void crowdPose(inout vec3 p, inout vec3 n) {
  float mode = aAnim.x;
  float seed = aAnim.y;
  float speed = aAnim.z;
  float range = aAnim.w;
  float j = aJoint;
  float t = uCrowdTime + seed * 37.0;
  float hipY = aBody.w;
  float stride = hipY * 1.55;

  // Path: how far along it they are, how big their steps are (0..1 of a full step), which way they face.
  float dist = 0.0;
  float amp = 0.0;
  float turn = 0.0;
  float phase = 0.0;
  // Turning round or shuffling on the spot: the feet step up and down instead of swinging.
  float onSpot = 0.0;
  float spotPhase = 0.0;
  bool zombie = mode > 2.5 && mode < 5.5 || mode > 6.5 && mode < 7.5;
  bool walker = mode > 1.5 && mode < 2.5 || mode > 3.5 && mode < 4.5;
  if (zombie) stride = hipY * 1.3;
  if (walker && range > 0.1) {
    float ta = min(0.7, range / speed);
    float tw = range / speed + ta;
    float tt = zombie ? 2.2 : 1.3;
    float cyc = 2.0 * (tw + tt);
    float u = mod(t, cyc);
    float tot = crLegTotal(tw, ta, speed);
    float done = 0.0;
    if (u < tw) {
      vec3 l = crLeg(u, tw, ta, speed, range, tot);
      dist = l.x; done = l.y; amp = l.z;
    } else if (u < tw + tt) {
      // Turning round on the spot in a couple of short steps.
      float x = (u - tw) / tt;
      dist = range;
      turn = 3.1416 * smoothstep(0.0, 1.0, x);
      done = tot + x * stride * 0.5;
      onSpot = 1.0; spotPhase = 6.2832 * x;
    } else if (u < 2.0 * tw + tt) {
      vec3 l = crLeg(u - tw - tt, tw, ta, speed, range, tot);
      dist = range - l.x; done = tot + stride * 0.5 + l.y; amp = l.z;
      turn = 3.1416;
    } else {
      float x = (u - 2.0 * tw - tt) / tt;
      turn = 3.1416 + 3.1416 * smoothstep(0.0, 1.0, x);
      done = 2.0 * tot + stride * 0.5 + x * stride * 0.5;
      onSpot = 1.0; spotPhase = 6.2832 * x;
    }
    phase = 6.2832 * done / stride;
  } else if (mode > 4.5 && mode < 5.5) {
    // Shuffling on the spot: a slow sway and the odd lifted foot.
    phase = t * 2.4;
    amp = 0.25;
    onSpot = 0.7; spotPhase = t * 2.4;
  } else if (mode > 6.5 && mode < 7.5) {
    // In a column: the whole mesh moves at their speed, so the steps go with the clock.
    phase = 6.2832 * (uCrowdTime * speed / stride + seed * 7.0);
    amp = 1.0;
  }

  // Joint angles. Positive X swings a limb backwards; the figure faces +Z.
  float hipL = 0.0, hipR = 0.0, kneeL = 0.08, kneeR = 0.08;
  float armL = 0.0, armR = 0.0, elbL = -0.18, elbR = -0.18, armOutL = 0.07, armOutR = -0.07;
  float headX = 0.0, headY = 0.0, headZ = 0.0;
  float lean = 0.0, twist = 0.0, roll = 0.0;
  vec3 shift = vec3(0.0);

  if (mode < 1.5 || mode > 5.5 && mode < 6.5) {
    // Standing about: weight on one leg then the other, breathing, glancing around.
    float w = crNoise(t * 0.18);
    shift.x = w * 0.035;
    roll = -w * 0.035;
    kneeL = 0.06 + max(0.0, w) * 0.16;
    kneeR = 0.06 + max(0.0, -w) * 0.16;
    hipL = -max(0.0, w) * 0.07;
    hipR = -max(0.0, -w) * 0.07;
    lean = sin(t * 1.7) * 0.012;
    headY = crNoise(t * 0.22 + 3.0) * 0.6;
    headX = crNoise(t * 0.17 + 9.0) * 0.12;
    if (mode > 5.5 || fract(seed * 7.13) > 0.62) {
      // On the phone: forearm up, head down to the screen.
      armR = -0.35; elbR = -1.35; headX = 0.28 + crNoise(t * 0.3) * 0.05; headY *= 0.25;
    }
    armL = sin(t * 0.9) * 0.025;
    if (armR == 0.0) armR = sin(t * 0.8 + 1.0) * 0.025;
  } else if (mode > 7.5) {
    // Cheering: arms up over the head, waving out of step with each other, and the odd hop.
    float w = sin(t * (5.0 + 2.0 * fract(seed * 5.3)));
    float v = sin(t * (4.6 + 1.6 * fract(seed * 9.1)) + 1.3);
    float hop = fract(seed * 11.7) > 0.45 ? max(0.0, sin(t * 6.0)) : 0.0;
    armL = -2.75 + 0.14 * w; armR = -2.75 - 0.14 * v;
    elbL = -0.3 - 0.25 * max(0.0, w); elbR = -0.3 - 0.25 * max(0.0, v);
    armOutL = 0.24 + 0.14 * w; armOutR = -0.24 - 0.14 * v;
    kneeL = kneeR = 0.05 + 0.18 * (1.0 - hop) * step(0.45, fract(seed * 11.7));
    hipL = hipR = -0.5 * kneeL;
    shift.y = 0.05 * hop;
    headX = -0.14; headY = 0.25 * crNoise(t * 0.5 + 3.0);
  } else if (!zombie) {
    // Walking: legs from the distance covered, arms against the legs, a bob and a little twist.
    float s = sin(phase), c = cos(phase);
    hipL = 0.42 * amp * s;
    hipR = -hipL;
    kneeL = 0.06 + amp * 0.95 * max(0.0, -c);
    kneeR = 0.06 + amp * 0.95 * max(0.0, c);
    armL = -0.36 * amp * s;
    armR = -armL;
    elbL = -(0.15 + 0.35 * max(0.0, -armL) + 0.1 * amp);
    elbR = -(0.15 + 0.35 * max(0.0, -armR) + 0.1 * amp);
    shift.y = (abs(c) - 0.6) * 0.045 * amp;
    shift.x = s * 0.022 * amp;
    // Shoulders turn against the hips: the side whose leg swings back brings its shoulder forward.
    twist = s * 0.09 * amp;
    lean = 0.05 * amp;
    headY = -s * 0.05 * amp + crNoise(t * 0.15) * 0.3 * (1.0 - amp);
    headX = -0.03 * amp;
  } else {
    // The dead: slumped forward, heads lolling, one arm or both reaching, a dragged leg.
    bool reach = fract(seed * 5.71) > 0.45;
    float dragL = fract(seed * 3.3) > 0.5 ? 0.45 : 1.0;
    float dragR = dragL < 1.0 ? 1.0 : 0.5;
    float s = sin(phase), c = cos(phase);
    float sway = crNoise(t * 0.35);
    lean = 0.22 + crNoise(t * 0.25 + 4.0) * 0.08;
    roll = sway * 0.12;
    shift.x = sway * 0.05;
    headZ = 0.35 * crNoise(t * 0.3 + 1.0) + 0.15;
    headX = 0.25 + 0.15 * crNoise(t * 0.4 + 7.0);
    headY = 0.25 * crNoise(t * 0.2 + 2.0);
    // A jerk of the head now and then.
    headZ += 0.4 * pow(max(0.0, sin(t * 0.9 + seed * 20.0)), 24.0);
    hipL = 0.36 * amp * s * dragL;
    hipR = -0.36 * amp * s * dragR;
    kneeL = 0.2 + amp * 0.7 * max(0.0, -c) * dragL;
    kneeR = 0.2 + amp * 0.7 * max(0.0, c) * dragR;
    shift.y = (abs(c) - 0.6) * 0.06 * amp - 0.03;
    twist = s * 0.15 * amp;
    float twitch = 0.3 * pow(max(0.0, sin(t * 1.3 + seed * 9.0)), 10.0);
    if (reach) {
      armL = -1.15 + 0.12 * crNoise(t * 0.6) - 0.1 * amp * s;
      armR = -1.25 + 0.12 * crNoise(t * 0.7 + 5.0) + 0.1 * amp * s;
      elbL = -0.25; elbR = -0.3;
    } else {
      armL = -0.25 + 0.2 * amp * s + twitch;
      armR = -0.15 - 0.2 * amp * s + 0.1 * crNoise(t * 0.5);
      elbL = -0.5; elbR = -0.35 - twitch;
    }
    armOutL = 0.15 + sway * 0.05;
    armOutR = -0.15 + sway * 0.05;
    if (mode < 3.5) {
      // Standing: slow sway round the ankles, now and then a foot lifted and set down again.
      onSpot = 0.8 * pow(max(0.0, sin(t * 0.5 + seed * 11.0)), 6.0);
      spotPhase = t * 4.0;
      lean = 0.18 + 0.1 * sway;
    }
  }

  if (onSpot > 0.001) crStepInPlace(spotPhase, onSpot, zombie ? 0.2 : 0.06, hipL, hipR, kneeL, kneeR);

  // Knocked down (uCrowdHit: seconds since the blow, which way it went, air time, on). In the air
  // the limbs fly back from the blow and flail; once down the body goes limp: arms flung out on the
  // road, one knee up, the head rolled to the side, a last twitch or two. Each figure of a horde
  // lands its own way.
  if (uCrowdHit.w > 0.5) {
    float ht = uCrowdHit.x;
    float air = uCrowdHit.z;
    float side = uCrowdHit.y;
    float v = fract(seed * 3.7);
    float fly = smoothstep(0.0, 0.12, ht) * (1.0 - smoothstep(air - 0.05, air + 0.12, ht));
    float down = smoothstep(air - 0.08, air + 0.25, ht);
    float flail = sin(ht * 17.0 + seed * 9.0);
    float twitch = pow(max(0.0, sin(ht * 6.0 + seed * 13.0)), 12.0) * (1.0 - smoothstep(1.2, 2.4, ht));
    onSpot = 0.0;
    shift = mix(shift, vec3(0.0), max(fly, down));
    lean = mix(mix(lean, -0.35, fly), 0.05, down);
    twist = mix(twist, 0.0, max(fly, down));
    roll = mix(roll, 0.0, max(fly, down));
    // Arms: up and back from the blow in the air; on the road they fall out to the sides, flat
    // (the body lies on its back, so swinging an arm forward would hold it up in the air).
    armL = mix(mix(armL, -2.4 + flail * 0.5, fly), 0.15 + v * 0.25 - twitch * 0.3, down);
    armR = mix(mix(armR, -2.0 - flail * 0.5, fly), 0.3 - v * 0.6, down);
    elbL = mix(mix(elbL, -0.6, fly), -0.25 - v * 0.6, down);
    elbR = mix(mix(elbR, -0.9, fly), -0.6 + v * 0.35, down);
    armOutL = mix(mix(armOutL, 0.9, fly), 1.25 + v * 0.3, down);
    armOutR = mix(mix(armOutR, -0.9, fly), -0.8 - v * 0.6, down);
    // Legs: trailing and kicking in the air; one straight, one knee bent and fallen across.
    hipL = mix(mix(hipL, 0.5 + flail * 0.35, fly), v > 0.5 ? -0.9 : 0.1, down);
    hipR = mix(mix(hipR, 0.3 - flail * 0.35, fly), v > 0.5 ? 0.05 : -0.7, down);
    kneeL = mix(mix(kneeL, 0.8, fly), v > 0.5 ? 1.4 : 0.15, down);
    kneeR = mix(mix(kneeR, 0.6, fly), v > 0.5 ? 0.2 : 1.2, down);
    // The head snaps back from the blow, then rolls to one side and stays there.
    headX = mix(mix(headX, -0.6, fly), -0.15, down);
    headY = mix(mix(headY, 0.0, fly), side * (0.7 + v * 0.4), down);
    headZ = mix(mix(headZ, 0.0, fly), side * 0.2 + twitch * 0.2, down);
  }

  // The living notice the ride: they turn to look as it comes, lean back from it, step away from
  // the kerb, and close by they flinch with their hands up. Walkers keep walking.
  if (!zombie && uCrowdRide.w > 0.001) {
    float a0 = aBody.z;
    vec3 wp = (modelMatrix * vec4(aBody.x + sin(a0) * dist, 0.0, aBody.y + cos(a0) * dist, 1.0)).xyz;
    vec2 d = uCrowdRide.xy - wp.xz;
    float far = length(d);
    float near = smoothstep(16.0, 5.0, far) * uCrowdRide.w;
    if (near > 0.001) {
      float a = a0 + turn;
      float h = atan(d.x, d.y) - a;
      h = atan(sin(h), cos(h));
      // Each person reacts a beat apart.
      near *= 0.6 + 0.4 * fract(seed * 13.7);
      headY = mix(headY, clamp(h, -1.25, 1.25), near);
      headX = mix(headX, -0.06, near);
      lean = mix(lean, lean - 0.1, near);
      float flinch = smoothstep(7.5, 3.0, far) * uCrowdRide.w * step(0.35, fract(seed * 4.1));
      armL = mix(armL, -0.6, flinch); elbL = mix(elbL, -1.5, flinch);
      armR = mix(armR, -0.5, flinch); elbR = mix(elbR, -1.6, flinch);
      armOutL = mix(armOutL, 0.3, flinch); armOutR = mix(armOutR, -0.3, flinch);
      // Back from the road: away from the middle (x = 0), turned into this person's own frame.
      float away = sign(wp.x) * 0.28 * flinch;
      shift += crRotY(-a) * vec3(away, 0.0, 0.0);
    }
  }

  // The dead notice the ride too, from further off the louder it is (uCrowdRide.z: the horn, crashes
  // and the gun): the head snaps round to it, the body straightens, both arms come up and reach for
  // it, and close by it lunges. Each one a beat apart.
  if (zombie && uCrowdRide.w > 0.001 && uCrowdHit.w < 0.5) {
    float a0 = aBody.z;
    vec3 wp = (modelMatrix * vec4(aBody.x + sin(a0) * dist, 0.0, aBody.y + cos(a0) * dist, 1.0)).xyz;
    vec2 d = uCrowdRide.xy - wp.xz;
    float far = length(d);
    float hear = 16.0 + uCrowdRide.z * 18.0;
    float keen = smoothstep(hear, hear * 0.4, far) * min(1.0, uCrowdRide.w * 1.5);
    keen *= smoothstep(0.0, 0.6, fract(seed * 7.3) + 0.25);
    if (keen > 0.001) {
      float a = a0 + turn;
      float h = atan(d.x, d.y) - a;
      h = atan(sin(h), cos(h));
      headY = mix(headY, clamp(h, -1.3, 1.3), keen);
      headX = mix(headX, 0.02, keen);
      headZ = mix(headZ, headZ * 0.3, keen);
      twist = mix(twist, clamp(h, -0.6, 0.6) * 0.5, keen);
      lean = mix(lean, 0.3, keen);
      float lunge = smoothstep(9.0, 4.0, far) * keen;
      armL = mix(armL, -1.45 - 0.35 * lunge, keen); elbL = mix(elbL, -0.15, keen);
      armR = mix(armR, -1.4 - 0.35 * lunge, keen); elbR = mix(elbR, -0.2, keen);
      armOutL = mix(armOutL, 0.05 + 0.15 * clamp(h, -1.0, 1.0), keen);
      armOutR = mix(armOutR, -0.05 + 0.15 * clamp(h, -1.0, 1.0), keen);
    }
  }

  // Limbs: a knee or elbow first, then the hip or shoulder above it (which carries the lower part).
  if (j > 6.5) {
    bool left = j < 8.5;
    if (j > 7.5 && j < 8.5 || j > 9.5) {
      mat3 k = crRotX(left ? kneeL : kneeR);
      p = aPivotB + k * (p - aPivotB);
      n = k * n;
    }
    mat3 h = crRotX(left ? hipL : hipR);
    p = aPivotA + h * (p - aPivotA);
    n = h * n;
  } else if (j > 2.5) {
    bool left = j < 4.5;
    if (j > 3.5 && j < 4.5 || j > 5.5) {
      mat3 e = crRotX(left ? elbL : elbR);
      p = aPivotB + e * (p - aPivotB);
      n = e * n;
    }
    mat3 s = crRotZ(left ? armOutL : armOutR) * crRotX(left ? armL : armR);
    p = aPivotA + s * (p - aPivotA);
    n = s * n;
  } else if (j > 1.5) {
    mat3 hd = crRotY(headY) * crRotX(headX) * crRotZ(headZ);
    p = aPivotA + hd * (p - aPivotA);
    n = hd * n;
  }
  // The upper body (torso, head, arms) leans, twists and rolls round the hips.
  if (j > 0.5 && j < 6.5) {
    vec3 hp = vec3(0.0, hipY, 0.0);
    mat3 ub = crRotY(twist) * crRotX(lean) * crRotZ(roll);
    p = hp + ub * (p - hp);
    n = ub * n;
  }
  p += shift;
  // Place the figure: turn it to face its way (and round at the ends of its walk), then walk it.
  float yaw = aBody.z;
  mat3 face = crRotY(yaw + turn);
  p = face * p;
  n = face * n;
  p.x += aBody.x + sin(yaw) * dist;
  p.z += aBody.y + cos(yaw) * dist;
}
`;

/** Standing crowds: never knocked down. */
const NOT_HIT = { value: new THREE.Vector4(0, 0, 0, 0) };

function inject(shader: THREE.WebGLProgramParametersWithUniforms, depth: boolean, hit = NOT_HIT): void {
  shader.uniforms.uCrowdTime = crowdClock;
  shader.uniforms.uCrowdRide = crowdRide;
  shader.uniforms.uCrowdHit = hit;
  shader.vertexShader = shader.vertexShader.replace('void main() {', `${GLSL}\nvoid main() {`);
  if (depth) {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = vec3(position);\nvec3 crN = vec3(0.0, 1.0, 0.0);\ncrowdPose(transformed, crN);');
  } else {
    shader.vertexShader = shader.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(normal);\nvec3 crP = vec3(position);\ncrowdPose(crP, objectNormal);')
      .replace('#include <begin_vertex>', 'vec3 transformed = crP;');
    // A soft rim on the edges facing away from the camera, so people stand out from a dark footpath
    // at night instead of melting into it.
    // Headlamps close by keep their colours instead of bleaching them white.
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${SOFT_CLOSE_LIGHT}`).replace(
      '#include <opaque_fragment>',
      'outgoingLight += diffuseColor.rgb * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0) * 0.35;\n#include <opaque_fragment>',
    );
  }
}

let mat: THREE.MeshLambertMaterial | null = null;
let depthMat: THREE.MeshDepthMaterial | null = null;

/** The one material all crowds share (lit, vertex-coloured, animated). */
export function crowdMaterial(): THREE.MeshLambertMaterial {
  if (!mat) {
    // Smooth shading: the rounded bodies read as people, not as stacks of facets.
    mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    mat.onBeforeCompile = (s) => inject(s, false);
    mat.customProgramCacheKey = () => 'crowd';
  }
  return mat;
}

/** For the shadow pass: the same animation, so shadows walk with the people. */
export function crowdDepthMaterial(): THREE.MeshDepthMaterial {
  if (!depthMat) {
    depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depthMat.onBeforeCompile = (s) => inject(s, true);
    depthMat.customProgramCacheKey = () => 'crowd-depth';
  }
  return depthMat;
}

/**
 * Materials for one zombie on the road that can be knocked down: the crowd material and its
 * shadow twin, with a knock-down state of their own (see uCrowdHit in the shader). They share the
 * crowd's shader programs. Set `hit.value` to (seconds since the blow, side -1/1, air time, 1).
 */
export function crowdHitMaterials(): { mat: THREE.MeshLambertMaterial; depth: THREE.MeshDepthMaterial; hit: { value: THREE.Vector4 } } {
  const hit = { value: new THREE.Vector4(0, 0, 0, 0) };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (s) => inject(s, false, hit);
  mat.customProgramCacheKey = () => 'crowd';
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (s) => inject(s, true, hit);
  depth.customProgramCacheKey = () => 'crowd-depth';
  return { mat, depth, hit };
}

/** A mesh for a block's crowd, set up to animate and cast animated shadows. */
export function crowdMesh(geo: THREE.BufferGeometry): THREE.Mesh {
  const m = new THREE.Mesh(geo, crowdMaterial());
  m.customDepthMaterial = crowdDepthMaterial();
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
