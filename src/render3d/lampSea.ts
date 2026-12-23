import * as THREE from 'three';
import { Rng } from '../core/rng';
import { MIST, ROCKS } from '../systems/beam';
import { forest, landPaint, landSheet, type LandPlan, type TreeSpot } from './country';
import { GeoBuilder } from './geo';
import { valueNoise } from './peaks';
import { Surf } from './surfaces';
import { WaterMaterial } from './water';

/**
 * The sea off Jaitapur at nightfall, for the lamp that is turned by hand (systems/beam.ts): the
 * headland with the light on it at the origin, the open sea towards -z, the reef in its two broken
 * rings, a cove with a jetty on the right, and the coast going away on both sides.
 */

const smooth = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;
const C = (hex: string): THREE.Color => new THREE.Color(hex);
const bump = (x: number, at: number, w: number): number => Math.exp(-(((x - at) / w) ** 2));

/** The top of the headland, where the tower stands. */
export const HEAD = 24.6;
/** The jetty: from the beach of the cove out along the moorings, and how high its planks are. */
export const JETTY = { from: { x: 82, z: 14 }, to: { x: 117, z: -29 }, y: 1.5, half: 1.5 } as const;

/** Where the land ends, across. */
function shoreZ(x: number): number {
  const wide = 18 - 34 * bump(x, 0, 46) - 44 * bump(x, 150, 24) - 56 * bump(x, -214, 72);
  return wide - 285 * bump(x, 900, 270) - 250 * bump(x, -1010, 300) + 9 * (valueNoise(x / 23, 3.1, 7) - 0.5) + 60 * bump(x, 420, 170);
}
/** How far inland a place is; below 0, how far out. */
const inland = (x: number, z: number): number => z - shoreZ(x);

export function headlandAt(x: number, z: number): number {
  const d = inland(x, z);
  const head = bump(x, 0, 62);
  const cove = bump(x, 92, 36) * (1 - smooth(d, 34, 110));
  const n = valueNoise(x / 46, z / 46, 11);
  const top = (15 + 9.6 * head + 9 * (n - 0.4) * (1 - head)) * (1 - 0.9 * cove);
  const run = lerp(lerp(30, 13, head), 46, cove);
  let h = -3.4 + (top + 3.4) * smooth(d, -3, run);
  const far = smooth(Math.hypot(x, z), 260, 900);
  h += (60 + 150 * smooth(d, 60, 900)) * far * smooth(d, 20, 420) * smooth(valueNoise(x / 210, z / 210, 23), 0.25, 0.8);
  // Level under the tower and the cottage.
  return lerp(h, HEAD, (1 - smooth(Math.hypot(x - 6, (z - 6) * 1.1), 9, 19)) * smooth(d, 4, 12));
}

const PAINT = { rock: C('#3d3833'), wet: C('#1f1f20'), grass: C('#5d6b3b'), dry: C('#857c4c'), sand: C('#a08a68'), wood: C('#2f4a34') };

const woods = (x: number, z: number): number => {
  const d = inland(x, z);
  if (d < 34 || Math.hypot(x, z) < 46 || (Math.abs(x - 92) < 26 && d < 60)) return 0;
  return smooth(valueNoise(x / 70, z / 70, 61) * 0.7 + valueNoise(x / 24, z / 24, 67) * 0.3, 0.42, 0.62);
};

const PLAN: LandPlan = {
  at: headlandAt,
  woods,
  rim: 2300,
  mid: [18, 10],
  paint(x, z, h, steep, out) {
    const n = valueNoise(x / 13, z / 13, 71);
    out.copy(PAINT.grass).lerp(PAINT.dry, 0.7 * n).lerp(PAINT.wood, 0.8 * woods(x, z));
    const cove = bump(x, 92, 34) * (1 - smooth(inland(x, z), 14, 34));
    out.lerp(PAINT.sand, smooth(cove, 0.4, 0.7));
    out.lerp(PAINT.rock, smooth(steep, 0.55, 1.05) * (1 - smooth(cove, 0.4, 0.7)));
    out.lerp(PAINT.wet, 0.8 * (1 - smooth(h, 0.4, 2.6 + 2 * n)));
    out.multiplyScalar(0.84 + 0.3 * valueNoise(x / 6, z / 6, 89));
  },
};

const NOISE = /* glsl */ `
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
`;

/** What the sea and what is on it are lit by, besides the sky: shared by everything here. */
interface Lit {
  clock: { value: number };
  /** x, z, radius and power of the light on the water. */
  lamp: { value: THREE.Vector4 };
  lampCol: { value: THREE.Color };
  /** What white water shows without the lamp. */
  pale: { value: THREE.Color };
}

const over = (m: THREE.Mesh, order: number): THREE.Mesh => {
  m.frustumCulled = false;
  m.renderOrder = order;
  m.userData.backdrop = m.userData.ownsMaterial = true;
  return m;
};

/** White water round every stone of the reef, breathing with the swell: it is what shows where they are. */
function foam(lit: Lit): THREE.Mesh {
  const pos: number[] = [];
  const uv: number[] = [];
  const seed: number[] = [];
  ROCKS.forEach((o, i) => {
    const s = o.r * 2.1;
    for (const [a, b] of [[-1, -1], [-1, 1], [1, 1], [-1, -1], [1, 1], [1, -1]] as const) {
      pos.push(o.x + a * s, 0.16, o.z + b * s);
      uv.push(a * 2.1, b * 2.1);
      seed.push((i * 0.618) % 1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
    vertexShader: /* glsl */ `
attribute float seed; varying vec2 vUv; varying float vSeed; varying vec2 vW;
#include <fog_pars_vertex>
void main() { vUv = uv; vSeed = seed; vW = position.xz; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: /* glsl */ `
uniform float uTime; uniform vec4 uLamp; uniform vec3 uLampCol; uniform vec3 uPale;
varying vec2 vUv; varying float vSeed; varying vec2 vW;
#include <fog_pars_fragment>
${NOISE}
void main() {
  float q = length(vUv);
  vec2 dir = vUv / max(q, 0.001);
  // The swell comes in from the open sea: the white stands up on that side first.
  float beat = sin(uTime * 0.85 + vSeed * 6.28 + dir.y * 1.3);
  float rag = n2(dir * 2.6 + vSeed * 20.0 + uTime * 0.07);
  float e = q - (0.86 + 0.3 * rag + 0.1 * beat);
  float lace = n2(vW * 0.55 + vec2(uTime * 0.22, -uTime * 0.1)) * 0.6 + n2(vW * 1.7 - uTime * 0.3) * 0.4;
  float ring = smoothstep(-0.42, -0.05, e) * (1.0 - smoothstep(0.0, 0.55 + 0.25 * beat, e));
  float a = ring * smoothstep(0.18, 0.62, lace + 0.42 * ring - 0.12) * (0.72 + 0.28 * beat);
  // A second, thinner one that runs out from it.
  float run = fract(uTime * 0.11 + vSeed);
  a = max(a, smoothstep(0.09, 0.0, abs(q - 1.1 - run * 0.85 - rag * 0.1)) * (1.0 - run) * 0.5 * smoothstep(0.35, 0.65, lace));
  float d = length(vW - uLamp.xy) / uLamp.z;
  vec3 col = uPale + uLampCol * uLamp.w * (smoothstep(1.2, 0.4, d) * 0.85 + 0.2 * exp(-d * d * 0.5));
  gl_FragColor = vec4(col, a * 0.92);
  #include <fog_fragment>
}`,
  });
  Object.assign(m.uniforms, { uTime: lit.clock, uLamp: lit.lamp, uLampCol: lit.lampCol, uPale: lit.pale });
  return over(new THREE.Mesh(g, m), 2);
}

/** The bank of mist that comes off the land: a few flat sheets that go with it, lit from inside where the lamp is. */
function bank(lit: Lit, at: { value: THREE.Vector4 }, tone: { value: THREE.Color }): THREE.Mesh {
  const pos: number[] = [];
  const uv: number[] = [];
  const lift: number[] = [];
  const R = MIST.r * 1.75;
  for (let k = 0; k < 5; k++) for (const [a, b] of [[-1, -1], [-1, 1], [1, 1], [-1, -1], [1, 1], [1, -1]] as const) {
    pos.push(a * R, 1.2 + k * 2.3, b * R);
    uv.push(a, b);
    lift.push(k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('lift', new THREE.Float32BufferAttribute(lift, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
attribute float lift; uniform vec4 uAt; varying vec2 vUv; varying vec3 vW; varying float vLift;
void main() { vUv = uv; vLift = lift; vW = position + vec3(uAt.x, 0.0, uAt.y); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
    fragmentShader: /* glsl */ `
uniform float uTime; uniform vec4 uAt; uniform vec3 uTone; uniform vec4 uLamp; uniform vec3 uLampCol;
varying vec2 vUv; varying vec3 vW; varying float vLift;
${NOISE}
void main() {
  vec2 p = vW.xz * 0.03 + vec2(uTime * 0.02, uTime * 0.012) + vLift * 5.3;
  float w = n2(p) * 0.6 + n2(p * 2.4 + 3.0) * 0.28 + n2(p * 5.3) * 0.12;
  float a = (1.0 - smoothstep(0.3, 1.0, length(vUv) + 0.3 * (w - 0.5))) * smoothstep(0.26 + vLift * 0.05, 0.8, w) * 0.5 * uAt.z;
  if (a < 0.004) discard;
  float d = length(vW.xz - uLamp.xy) / uLamp.z;
  vec3 col = uTone + uLampCol * uLamp.w * 0.75 * exp(-d * d * 0.8);
  gl_FragColor = vec4(col, a);
}`,
    uniforms: { uTime: lit.clock, uAt: at, uTone: tone, uLamp: lit.lamp, uLampCol: lit.lampCol },
  });
  return over(new THREE.Mesh(g, m), 4);
}

/** A flat sheet of sea, fine near the headland, that knows how far each place is from the shore. */
function seaSheet(rings: number, sides: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const shore: number[] = [];
  const col: number[] = [];
  // (As the screen shows them: the water's shader hands its colours straight on.)
  const shown = (hex: string): THREE.Color => C(C(hex).getStyle()).convertLinearToSRGB();
  const [deep, near] = [shown('#1d5c78'), shown('#3f8f92')];
  const c = new THREE.Color();
  const put = (x: number, z: number): void => {
    const d = -inland(x, z);
    pos.push(x, 0, z);
    shore.push(Math.max(-6, Math.min(99, d)) + 1.5);
    c.copy(near).lerp(deep, smooth(d, 0, 70)).toArray(col, col.length);
  };
  put(20, -60);
  for (let j = 0; j < rings; j++) {
    const r = 4 + 4600 * Math.pow(j / (rings - 1), 3.1) + j * 1.2;
    for (let i = 0; i < sides; i++) {
      const a = ((i + (j % 2) * 0.5) / sides) * Math.PI * 2;
      put(20 + Math.sin(a) * r, -60 + Math.cos(a) * r);
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < sides; i++) idx.push(0, 1 + i, 1 + ((i + 1) % sides));
  for (let j = 0; j < rings - 1; j++) for (let i = 0; i < sides; i++) {
    const k = (i + 1) % sides;
    const [a, b, p, q] = [1 + j * sides + i, 1 + j * sides + k, 1 + (j + 1) * sides + i, 1 + (j + 1) * sides + k];
    idx.push(a, p, b, b, p, q);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('shoreDist', new THREE.Float32BufferAttribute(shore, 1));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/** Black basalt, wet to where the swell reaches, whitened on top by the birds. */
function reef(b: GeoBuilder): void {
  const rng = new Rng(731);
  b.surface = Surf.Rock;
  for (const o of ROCKS) {
    const main = o.r * 0.66;
    const tall = rng.range(0.55, 0.95);
    b.rock(main, o.x, -0.5, o.z, rng.chance(0.5) ? '#38332f' : '#302d2b', tall, rng.range(0, 90), rng.range(0, 6));
    b.rock(main * 0.62, o.x + rng.range(-0.8, 0.8), main * tall * 0.42, o.z + rng.range(-0.8, 0.8), '#4a4540', 0.8, rng.range(0, 90));
    if (rng.chance(0.55)) b.rock(main * 0.3, o.x + rng.range(-0.7, 0.7), main * tall * 0.86, o.z + rng.range(-0.7, 0.7), '#8d8779', 0.7, rng.range(0, 90));
    const n = rng.int(2, 5);
    for (let k = 0; k < n; k++) {
      const a = rng.range(0, 6.28);
      const r = rng.range(0.16, 0.34) * o.r;
      b.rock(r, o.x + Math.cos(a) * (o.r - r * 0.8), -0.2, o.z + Math.sin(a) * (o.r - r * 0.8), '#292726', rng.range(0.6, 1.1), rng.range(0, 90));
    }
  }
}

/** Fallen blocks along the foot of the headland, where the waves break. */
function boulders(b: GeoBuilder): void {
  const rng = new Rng(88);
  for (let i = 0; i < 46; i++) {
    const x = rng.range(-78, 60);
    const r = rng.range(1, 3.2);
    b.rock(r, x, rng.range(-0.6, 0.5), shoreZ(x) + rng.range(-3.5, 3), rng.chance(0.5) ? '#35302c' : '#423c37', rng.range(0.6, 1), rng.range(0, 90));
  }
}

export interface SeaLight { lamp: THREE.Vector3; r: number; power: number }

export class LampSea {
  readonly group = new THREE.Group();
  private readonly water = new WaterMaterial(true);
  private readonly lit: Lit = { clock: { value: 0 }, lamp: { value: new THREE.Vector4(0, -100, 14, 0) }, lampCol: { value: C('#ffedc4') }, pale: { value: new THREE.Color() } };
  private readonly mistAt = { value: new THREE.Vector4(0, 0, 0, 0) };
  private readonly mistTone = { value: new THREE.Color() };

  /** `fine`: not Low graphics. `mat` is the scene's own, for the stones. */
  constructor(fine: boolean, mat: THREE.Material) {
    const land = new THREE.Mesh(fine ? landSheet(PLAN, 92, 170) : landSheet(PLAN, 60, 104), landPaint());
    land.userData.backdrop = land.userData.ownsMaterial = true;
    land.receiveShadow = true;
    const sea = new THREE.Mesh(fine ? seaSheet(74, 132) : seaSheet(48, 90), this.water);
    sea.frustumCulled = false;
    sea.userData.backdrop = sea.userData.ownsMaterial = true;
    this.water.uniforms.uLamp = this.lit.lamp;
    this.water.uniforms.uLampCol = this.lit.lampCol;
    this.water.uniforms.uCalm!.value = 0.78;
    if (!fine) this.water.uniforms.uDetail!.value = 0.5;
    this.group.add(land, sea);

    const b = new GeoBuilder();
    reef(b);
    boulders(b);
    const stones = new THREE.Mesh(b.build(), mat);
    stones.receiveShadow = true;
    this.group.add(stones, foam(this.lit), bank(this.lit, this.mistAt, this.mistTone));

    const rng = new Rng(616);
    const spots: TreeSpot[] = [];
    const want = fine ? 1500 : 480;
    for (let tries = 0; spots.length < want && tries < want * 16; tries++) {
      const [x, r] = [rng.range(-1, 1), 60 + 760 * Math.pow(rng.next(), 1.4)];
      const at = [x * r * 1.3, shoreZ(x * r * 1.3) + rng.range(30, 60 + r * 0.6)] as const;
      if (rng.next() < woods(at[0], at[1])) spots.push([at[0], at[1], Math.hypot(at[0], at[1])]);
    }
    const trees = forest(PLAN, spots, rng, fine ? 170 : 100);
    // Nearly night: there is no green left in them.
    for (const m of trees) (m.material as THREE.MeshLambertMaterial).color.set('#7f7f9c');
    this.group.add(...trees);
  }

  /** `path`: towards the last light in the sky, and its colour on the water. */
  update(t: number, air: THREE.Color, sky: THREE.Color, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight, path: THREE.Vector3, glow: THREE.Color, at: SeaLight, lampY: number, mist: { x: number; z: number; k: number }): void {
    this.lit.clock.value = t;
    this.lit.lamp.value.set(at.lamp.x, at.lamp.z, at.r, at.power);
    this.lit.pale.value.copy(sky).lerp(WHITE, 0.32);
    (this.water.uniforms.uLampAt!.value as THREE.Vector3).set(0, lampY, 0);
    this.water.sync(t, sky, sun, hemi);
    (this.water.uniforms.uSunCol!.value as THREE.Color).multiplyScalar(0.3);
    this.water.path(path, glow);
    this.mistAt.value.set(mist.x, mist.z, mist.k, 0);
    this.mistTone.value.copy(air).lerp(WHITE, 0.12).multiplyScalar(0.8);
  }
}

const WHITE = new THREE.Color('#ffffff');
