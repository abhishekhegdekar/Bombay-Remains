import * as THREE from 'three';
import type { Dog } from './dogRig';
import { wolfGlow } from './seeThrough';

/**
 * What Little Wolf looks like (systems/wolfLight.ts): Sheru edged in gold, a great wolf of light
 * standing about him and moving as he moves, a ruff of flame round his neck, sparks going up off him,
 * a ring that runs out over the ground as it wakes, and paw prints that glow where he has trodden.
 *
 * All of it is made once with the place and only hidden, so nothing is built or compiled in the middle
 * of a fight; it lights what is round him through a value the materials already read (seeThrough.ts),
 * not through a lamp.
 */

/**
 * Light laid on light, hiding a little of what is behind it so that it shows against a bright sky too.
 * The picture's own alpha is left alone: it says what is sky.
 */
const LAID: THREE.ShaderMaterialParameters = {
  transparent: true, depthWrite: false, blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
};

const SHELL_VERT = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
uniform float uFat, uScale;
uniform vec3 uAt;
varying vec3 vN, vV;
varying float vUp;
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  transformed += normal * uFat;
  #include <skinning_vertex>
  vec4 w = modelMatrix * vec4(transformed, 1.0);
  w.xyz = uAt + (w.xyz - uAt) * uScale;
  vUp = w.y - uAt.y;
  vec4 v = viewMatrix * w;
  vN = normalize(mat3(viewMatrix) * mat3(modelMatrix) * objectNormal);
  vV = -v.xyz;
  gl_Position = projectionMatrix * v;
}`;
const SHELL_FRAG = /* glsl */ `
uniform float uK, uTime, uPow, uFloor, uWisp;
varying vec3 vN, vV;
varying float vUp;
void main() {
  float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), uPow);
  // Light running up through it; the great wolf is made of it, thin at the paws and burning at the head.
  vec2 s = gl_FragCoord.xy * 0.045;
  float run = sin(vUp * 11.0 - uTime * 7.0 + sin(s.x + uTime * 1.7) * 1.6 + sin(s.y * 0.7) * 0.8);
  float wisp = mix(0.75 + 0.25 * run, (0.45 + 0.55 * smoothstep(-0.5, 0.9, run)) * smoothstep(0.0, 1.1, vUp) * 1.5, uWisp);
  float a = (rim * wisp + uFloor * wisp) * uK;
  vec3 c = mix(vec3(1.0, 0.42, 0.08), vec3(1.0, 0.88, 0.55), clamp(rim * (0.7 + 0.5 * wisp), 0.0, 1.0));
  gl_FragColor = vec4(c * a, min(1.0, a * 0.8));
}`;

const RUFF_VERT = /* glsl */ `
attribute float aT, aSeed;
uniform float uTime, uK;
varying float vT, vSide;
void main() {
  vT = aT;
  vSide = uv.x * 2.0 - 1.0;
  vec4 p = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec3 dir = mat3(instanceMatrix) * vec3(0.0, 1.0, 0.0);
  float seed = p.x * 91.0 + p.z * 57.0 + p.y * 33.0;
  float len = (0.7 + 0.3 * sin(uTime * 9.0 + seed * 3.0)) * uK;
  vec3 c = p.xyz + dir * aT * len;
  c += vec3(sin(uTime * 8.0 + seed + aT * 4.0), cos(uTime * 7.0 + seed * 1.7 + aT * 3.0), sin(uTime * 6.0 + seed * 2.3)) * 0.045 * aT * aT;
  vec4 v = modelViewMatrix * vec4(c, 1.0);
  vec3 along = normalize((modelViewMatrix * vec4(dir, 0.0)).xyz);
  vec3 side = normalize(cross(along, normalize(-v.xyz)) + 1e-5);
  // Widest a third of the way along, to a point at the end.
  float wide = 0.024 * smoothstep(-0.25, 0.3, aT) * pow(1.0 - aT, 0.8);
  v.xyz += side * vSide * wide;
  gl_Position = projectionMatrix * v;
}`;
const RUFF_FRAG = /* glsl */ `
uniform float uK;
varying float vT, vSide;
void main() {
  float a = (1.0 - vSide * vSide) * (1.0 - vT) * uK;
  gl_FragColor = vec4(mix(vec3(1.0, 0.8, 0.42), vec3(1.0, 0.34, 0.05), vT) * a * 0.8, a * 0.6);
}`;

const SPARK_VERT = /* glsl */ `
attribute vec2 aLife;
uniform float uPx;
varying float vA, vStar;
void main() {
  vec4 v = modelViewMatrix * vec4(position, 1.0);
  float age = aLife.x;
  vA = smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.45, 1.0, age));
  vA *= 0.6 + 0.4 * sin(age * 34.0 + aLife.y * 40.0);
  vStar = step(0.62, aLife.y);
  gl_PointSize = age >= 1.0 ? 0.0 : min(56.0, uPx * (0.05 + 0.075 * vStar) / max(0.4, -v.z));
  gl_Position = age >= 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * v;
}`;
const SPARK_FRAG = /* glsl */ `
varying float vA, vStar;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  float dot0 = exp(-r * r * 9.0) * (1.0 - smoothstep(0.8, 1.0, r));
  // Some of them have four points, like a glint off brass.
  float star = max(0.0, 1.0 - abs(p.x * p.y) * 60.0) * (1.0 - smoothstep(0.1, 1.0, r));
  float a = (dot0 + star * vStar * 0.7) * vA;
  gl_FragColor = vec4(mix(vec3(1.0, 0.6, 0.18), vec3(1.0, 0.95, 0.78), dot0) * a * 1.25, min(1.0, a * 0.6));
}`;

const FLAT_VERT = /* glsl */ `
varying vec2 vP;
void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RING_FRAG = /* glsl */ `
uniform float uR, uA;
varying vec2 vP;
void main() {
  float r = length(vP);
  float edge = exp(-pow((r - uR) * 3.2, 2.0)) + 0.35 * exp(-pow((r - uR * 0.8) * 1.4, 2.0));
  float rays = 0.88 + 0.12 * sin(atan(vP.x, vP.y) * 40.0);
  float a = edge * rays * uA;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vec3(1.0, 0.7, 0.26) * a, a * 0.5);
}`;
const PRINT_VERT = /* glsl */ `
attribute float aAge;
varying vec2 vP; varying float vA;
void main() {
  vP = position.xz;
  vA = aAge >= 1.0 ? 0.0 : (1.0 - aAge) * (1.0 - aAge);
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;
const PRINT_FRAG = /* glsl */ `
varying vec2 vP; varying float vA;
float pad(vec2 p, vec2 at, vec2 r) { return 1.0 - smoothstep(0.7, 1.15, length((p - at) / r)); }
void main() {
  vec2 p = vP / 0.09;
  float a = pad(p, vec2(0.0, 0.28), vec2(0.36, 0.28));
  a = max(a, pad(p, vec2(-0.42, -0.12), vec2(0.14, 0.2)));
  a = max(a, pad(p, vec2(0.42, -0.12), vec2(0.14, 0.2)));
  a = max(a, pad(p, vec2(-0.16, -0.38), vec2(0.14, 0.21)));
  a = max(a, pad(p, vec2(0.16, -0.38), vec2(0.14, 0.21)));
  a = (a + 0.16 * exp(-dot(p, p) * 2.0)) * vA;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vec3(1.0, 0.68, 0.22) * a, a * 0.6);
}`;

const SPARKS = 150;
const PRINTS = 28;
const RUFF = 72;
/** How many times his size the great wolf is. */
const GREAT = 2.1;
const UP = new THREE.Vector3(0, 1, 0);

/** Sheru's skin again, `fat` metres out from him and `scale` times his size, as light on its edges. */
function shell(dog: Dog, fat: number, scale: number, pow: number, floor: number, wisp: number): THREE.SkinnedMesh {
  const of = dog.skin;
  // (Without his collar, which is the last of the mesh: corners in a row of their own.)
  const idx = of.geometry.index!.array;
  let n = idx.length;
  for (let last = of.geometry.getAttribute('position').count - 1; n > 0 && idx[n - 1] === last; last--) n--;
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'skinIndex', 'skinWeight']) g.setAttribute(name, of.geometry.getAttribute(name));
  g.setIndex(of.geometry.index);
  g.setDrawRange(0, n);
  const m = new THREE.SkinnedMesh(g, new THREE.ShaderMaterial({
    ...LAID, vertexShader: SHELL_VERT, fragmentShader: SHELL_FRAG,
    uniforms: { uFat: { value: fat }, uScale: { value: scale }, uAt: { value: new THREE.Vector3() }, uK: { value: 0 }, uTime: { value: 0 }, uPow: { value: pow }, uFloor: { value: floor }, uWisp: { value: wisp } },
  }));
  m.bind(of.skeleton, of.bindMatrix);
  m.frustumCulled = false;
  m.renderOrder = 4;
  of.parent!.add(m);
  return m;
}

export class WolfAura {
  private readonly rim: THREE.SkinnedMesh;
  private readonly great: THREE.SkinnedMesh;
  private readonly ruff: THREE.InstancedMesh;
  private readonly sparks: THREE.Points;
  private readonly pos = new Float32Array(SPARKS * 3);
  private readonly life = new Float32Array(SPARKS * 2).fill(1);
  private readonly vel = new Float32Array(SPARKS * 4);
  private nextSpark = 0;
  private due = 0;
  private readonly ring: THREE.Mesh;
  private ringT = 1;
  private readonly prints: THREE.InstancedMesh;
  private readonly ages = new Float32Array(PRINTS).fill(1);
  private nextPrint = 0;
  private readonly lastPrint = new THREE.Vector3(1e9, 0, 0);
  private side = 1;
  private readonly all: THREE.Object3D[];
  /** How bright it is now, 0..1, and how much of the great wolf there is. */
  k = 0;
  private bigK = 0;
  private flare = 0;
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly m4 = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();

  constructor(private readonly scene: THREE.Scene, private readonly dog: Dog) {
    this.rim = shell(dog, 0.012, 1, 1.5, 0.1, 0);
    this.great = shell(dog, 0.02, GREAT, 1.4, 0.07, 1);
    // The ruff: flames in three rows round his neck, laid back along it.
    const strand = new THREE.PlaneGeometry(1, 1, 1, 6);
    const n = strand.getAttribute('position').count;
    const at = new Float32Array(n);
    for (let i = 0; i < n; i++) at[i] = strand.getAttribute('uv').getY(i);
    strand.setAttribute('aT', new THREE.BufferAttribute(at, 1));
    this.ruff = new THREE.InstancedMesh(strand, new THREE.ShaderMaterial({ ...LAID, side: THREE.DoubleSide, vertexShader: RUFF_VERT, fragmentShader: RUFF_FRAG, uniforms: { uTime: { value: 0 }, uK: { value: 0 } } }), RUFF);
    const dir = new THREE.Vector3();
    for (let i = 0; i < RUFF; i++) {
      const row = i % 3;
      const a = (i / RUFF) * Math.PI * 2 * 3 + row * 0.35;
      dir.set(Math.cos(a) * (0.75 + row * 0.12), -0.62 + row * 0.12, Math.sin(a) * (0.75 + row * 0.12)).normalize();
      const len = 0.27 + ((i * 7) % 5) * 0.025;
      this.q.setFromUnitVectors(UP, dir);
      this.m4.compose(new THREE.Vector3(Math.cos(a) * 0.075, 0.1 - row * 0.075, Math.sin(a) * 0.085), this.q, new THREE.Vector3(len, len, len));
      this.ruff.setMatrixAt(i, this.m4);
    }
    this.ruff.frustumCulled = false;
    this.ruff.renderOrder = 5;

    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    pg.setAttribute('aLife', new THREE.BufferAttribute(this.life, 2).setUsage(THREE.DynamicDrawUsage));
    this.sparks = new THREE.Points(pg, new THREE.ShaderMaterial({ ...LAID, vertexShader: SPARK_VERT, fragmentShader: SPARK_FRAG, uniforms: { uPx: { value: 600 } } }));
    this.sparks.frustumCulled = false;
    this.sparks.renderOrder = 6;

    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(20, 20).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...LAID, vertexShader: FLAT_VERT, fragmentShader: RING_FRAG, uniforms: { uR: { value: 0 }, uA: { value: 0 } }, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.ring.renderOrder = 3;
    const print = new THREE.PlaneGeometry(0.2, 0.2).rotateX(-Math.PI / 2);
    print.setAttribute('aAge', new THREE.InstancedBufferAttribute(this.ages, 1).setUsage(THREE.DynamicDrawUsage));
    this.prints = new THREE.InstancedMesh(print, new THREE.ShaderMaterial({ ...LAID, vertexShader: PRINT_VERT, fragmentShader: PRINT_FRAG, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), PRINTS);
    this.prints.frustumCulled = false;
    this.prints.renderOrder = 3;
    scene.add(this.ruff, this.sparks, this.ring, this.prints);
    this.all = [this.rim, this.great, this.ruff, this.sparks, this.ring, this.prints];
    for (const o of this.all) o.visible = false;
  }

  /** It wakes: the ring goes out over the ground, and the sparks go up. */
  wake(): void {
    this.ringT = 0;
    this.flare = 1;
    for (let i = 0; i < 60; i++) this.spark(this.dog.root.position, 0.35, 1.7);
  }

  /** He has struck somebody at (x, z). */
  burst(x: number, z: number): void {
    this.a.set(x, 0.7, z);
    for (let i = 0; i < 16; i++) this.spark(this.a, 0.25, 1.5);
    this.flare = Math.max(this.flare, 0.5);
  }

  private spark(at: THREE.Vector3, spread: number, power: number): void {
    const i = this.nextSpark;
    this.nextSpark = (i + 1) % SPARKS;
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * spread;
    this.pos[i * 3] = at.x + Math.cos(a) * r;
    this.pos[i * 3 + 1] = at.y + 0.1 + Math.random() * 0.55;
    this.pos[i * 3 + 2] = at.z + Math.sin(a) * r;
    this.vel[i * 4] = Math.cos(a) * power * Math.random();
    this.vel[i * 4 + 1] = 0.35 + Math.random() * 0.9 * power;
    this.vel[i * 4 + 2] = Math.sin(a) * power * Math.random();
    this.vel[i * 4 + 3] = 1 / (0.9 + Math.random() * 0.9);
    this.life[i * 2] = 0;
    this.life[i * 2 + 1] = Math.random();
  }

  /**
   * `want`: how much of it there should be, 0..1 (a little of it shows in his coat before he is let go).
   * `big`: whether the great wolf stands about him.
   */
  update(dt: number, time: number, want: number, big: boolean, camera: THREE.PerspectiveCamera, height: number): void {
    this.k += (want - this.k) * Math.min(1, dt * (want > this.k ? 5 : 2.2));
    if (want === 0 && this.k < 0.004) this.k = 0;
    this.bigK += ((big ? 1 : 0) - this.bigK) * Math.min(1, dt * (big ? 3.5 : 3));
    if (!big && this.bigK < 0.004) this.bigK = 0;
    this.flare = Math.max(0, this.flare - dt * 1.7);
    const root = this.dog.root;
    const seen = root.visible && this.k > 0;
    const p = root.position;
    this.rim.visible = this.ruff.visible = seen;
    this.great.visible = seen && this.bigK > 0;
    if (seen) {
      for (const [m, k] of [[this.rim, this.k * (0.85 + this.flare * 0.8)], [this.great, this.bigK * this.k * (0.95 + this.flare * 0.5 + Math.sin(time * 5) * 0.05)]] as const) {
        const u = (m.material as THREE.ShaderMaterial).uniforms;
        u.uK!.value = k;
        u.uTime!.value = time;
        (u.uAt!.value as THREE.Vector3).copy(p);
      }
      root.updateMatrixWorld();
      this.dog.neck(this.a, this.b);
      this.ruff.position.copy(this.a);
      this.ruff.quaternion.setFromUnitVectors(UP, this.b);
      const u = (this.ruff.material as THREE.ShaderMaterial).uniforms;
      u.uTime!.value = time;
      u.uK!.value = Math.max(0, this.k * 1.15 - 0.15);
    }
    // Sparks go up off him, more of them the brighter he is.
    this.due += dt * (seen ? this.k * this.k * 46 : 0);
    while (this.due >= 1) {
      this.due--;
      this.spark(p, 0.28, 0.45);
    }
    let any = false;
    for (let i = 0; i < SPARKS; i++) {
      if (this.life[i * 2]! >= 1) continue;
      any = true;
      this.life[i * 2]! += dt * this.vel[i * 4 + 3]!;
      const drag = Math.max(0, 1 - dt * 1.8);
      this.vel[i * 4]! *= drag;
      this.vel[i * 4 + 2]! *= drag;
      this.pos[i * 3]! += (this.vel[i * 4]! + Math.sin(time * 3 + i) * 0.1) * dt;
      this.pos[i * 3 + 1]! += this.vel[i * 4 + 1]! * dt;
      this.pos[i * 3 + 2]! += this.vel[i * 4 + 2]! * dt;
    }
    this.sparks.visible = any;
    if (any) {
      this.sparks.geometry.getAttribute('position').needsUpdate = true;
      this.sparks.geometry.getAttribute('aLife').needsUpdate = true;
      (this.sparks.material as THREE.ShaderMaterial).uniforms.uPx!.value = height / Math.tan((camera.fov * Math.PI) / 360) / 2;
    }
    // The ring.
    this.ringT = Math.min(1, this.ringT + dt / 0.85);
    this.ring.visible = this.ringT < 1;
    if (this.ring.visible) {
      const u = (this.ring.material as THREE.ShaderMaterial).uniforms;
      u.uR!.value = 0.4 + (1 - Math.pow(1 - this.ringT, 2.4)) * 7;
      u.uA!.value = (1 - this.ringT) * 0.85;
      if (this.ringT <= dt * 2) this.ring.position.set(p.x, 0.05, p.z);
    }
    // Prints where he treads.
    let live = false;
    for (let i = 0; i < PRINTS; i++) {
      if (this.ages[i]! >= 1) continue;
      this.ages[i]! += dt / 2.6;
      live = true;
    }
    if (seen && big && p.y < 0.05 && this.lastPrint.distanceTo(p) > 0.34) {
      this.lastPrint.copy(p);
      this.side = -this.side;
      const i = this.nextPrint;
      this.nextPrint = (i + 1) % PRINTS;
      this.ages[i] = 0;
      live = true;
      this.q.setFromAxisAngle(UP, root.rotation.y + Math.PI);
      this.a.set(this.side * 0.09, 0, 0).applyQuaternion(this.q).add(p).setY(0.048);
      this.prints.setMatrixAt(i, this.m4.compose(this.a, this.q, this.b.setScalar(1)));
      this.prints.instanceMatrix.needsUpdate = true;
    }
    this.prints.visible = live;
    if (live) this.prints.geometry.getAttribute('aAge').needsUpdate = true;
    // And it falls on everything round him.
    wolfGlow.value.set(p.x, p.y + 0.6, p.z, seen ? this.k * (0.75 + this.flare * 0.9 + Math.sin(time * 9) * 0.03) * (0.35 + 0.65 * this.bigK) : 0);
  }

  /** Out at once: a new place, or the picture goes to somebody else. */
  clear(): void {
    this.k = this.bigK = this.flare = this.due = 0;
    this.ringT = 1;
    for (let i = 0; i < SPARKS; i++) this.life[i * 2] = 1;
    this.ages.fill(1);
    for (const o of this.all) o.visible = false;
    wolfGlow.value.w = 0;
  }

  dispose(): void {
    this.clear();
    for (const o of this.all) {
      o.removeFromParent();
      const m = o as THREE.Mesh;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.scene.remove(this.ruff, this.sparks, this.ring, this.prints);
  }
}
