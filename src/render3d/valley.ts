import * as THREE from 'three';
import { Rng } from '../core/rng';
import { AIR_PARS, airUniforms } from './air';
import { GeoBuilder } from './geo';
import { valueNoise } from './peaks';
import { WaterMaterial } from './water';

/**
 * The country round the camp as it is seen from the relay tower: a river that comes down from the
 * hills and goes past the fence, fields nobody has cut, forest, and row behind row of flat-topped
 * hills going pale with distance. One sheet of ground round the tower, fine near its feet and coarse
 * at the rim, so it is one draw however far the eye goes.
 */

/** Where the sun comes up: the way the river comes from, and what the dish has to look at. */
export const SUNRISE = new THREE.Vector3(-0.74, 0, -0.67).normalize();
/** The camp inside its fence, metres from the tower. */
export const YARD = { x0: -36, x1: 44, z0: -74, z1: 17 } as const;
const RIM = 2100;
const RIVER = -0.75;

const smooth = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;

/** The middle of the river, z metres along. It bends past the camp and climbs away towards the sunrise. */
export function riverX(z: number): number {
  const up = Math.max(0, -z - 170);
  return -92 + 30 * Math.sin(z / 150 + 0.6) + 13 * Math.sin(z / 57) - up * 0.92 + 60 * Math.sin(up / 210) - Math.max(0, z - 150) * 0.35;
}

/** How far a place is from the middle of the river, near enough. */
function fromRiver(x: number, z: number): number {
  const slope = (riverX(z + 2) - riverX(z - 2)) / 4;
  return Math.abs(x - riverX(z)) / Math.hypot(1, slope);
}

/** The road out of the camp gate, going east. */
function roadZ(x: number): number {
  return -22 + 46 * Math.sin((x - 44) / 170) + (x - 44) * 0.12;
}

const ROWS = [
  { r: 470, h: 62, w: 120, n: 150, seed: 3 },
  { r: 820, h: 128, w: 165, n: 230, seed: 11 },
  { r: 1230, h: 215, w: 210, n: 320, seed: 23 },
  { r: 1720, h: 330, w: 260, n: 430, seed: 41 },
] as const;

/** The height of the land. Flat in the yard, a bed for the river, hills beyond. */
export function landAt(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const out = Math.hypot(Math.max(YARD.x0 - x, 0, x - YARD.x1), Math.max(YARD.z0 - z, 0, z - YARD.z1));
  const loose = smooth(out, 8, 130);
  let h = loose * ((valueNoise(x / 118, z / 118, 5) - 0.32) * 21 + (valueNoise(x / 41, z / 41, 9) - 0.5) * 5);
  const river = fromRiver(x, z);
  // The hills stand back where the river comes through.
  const pass = 1 - 0.86 * Math.exp(-((river / (120 + r * 0.05)) ** 2));
  for (const o of ROWS) {
    const at = (r - o.r) / o.w;
    if (at < -2.4 || at > 2.4) continue;
    const a = valueNoise(x / o.n + 40, z / o.n, o.seed);
    const b = valueNoise(x / (o.n * 0.36), z / (o.n * 0.36), o.seed + 3);
    // Flat on top, as these hills are, and cut into by gullies on the way up.
    const crest = smooth(a * 0.78 + b * 0.32, 0.3, 0.68);
    h += o.h * crest * Math.exp(-at * at * 1.5) * pass * (0.86 + 0.28 * valueNoise(x / 60, z / 60, o.seed + 8));
  }
  return lerp(-2.6, h + 0.35 * smooth(river, 20, 60) * loose, smooth(river, 13, 34));
}

const C = (hex: string): THREE.Color => new THREE.Color(hex);
const PAINT = {
  yard: C('#8d7859'), grass: C('#6f9241'), lush: C('#4f7f3c'), dry: C('#a59a52'), wood: C('#39623c'), bank: C('#c0a878'), rock: C('#83705f'), top: C('#7f9150'),
};

/** Trees stand here: 0 open ground, 1 thick forest. */
function woods(x: number, z: number): number {
  const river = fromRiver(x, z);
  if (river < 38) return 0;
  const out = Math.hypot(Math.max(YARD.x0 - x, 0, x - YARD.x1), Math.max(YARD.z0 - z, 0, z - YARD.z1));
  if (out < 9 || Math.abs(z - roadZ(x)) < 9 && x > 40) return 0;
  const n = valueNoise(x / 92, z / 92, 61) * 0.72 + valueNoise(x / 27, z / 27, 67) * 0.28;
  return smooth(n + 0.16 * smooth(Math.hypot(x, z), 260, 560) + 0.3 * Math.exp(-(((river - 52) / 13) ** 2)), 0.5, 0.66);
}

function paint(x: number, z: number, h: number, steep: number, out: THREE.Color): void {
  const n = valueNoise(x / 19, z / 19, 71);
  out.copy(PAINT.grass).lerp(PAINT.lush, valueNoise(x / 60, z / 60, 73)).lerp(PAINT.dry, 0.35 * n);
  out.lerp(PAINT.wood, 0.85 * woods(x, z));
  out.lerp(PAINT.top, 0.6 * smooth(h, 60, 180));
  out.lerp(PAINT.rock, 0.75 * smooth(steep, 0.5, 0.95));
  const inYard = 1 - smooth(Math.hypot(Math.max(YARD.x0 - x, 0, x - YARD.x1), Math.max(YARD.z0 - z, 0, z - YARD.z1)), 0, 7);
  out.lerp(PAINT.yard, inYard * (0.72 + 0.28 * n));
  const river = fromRiver(x, z);
  out.lerp(PAINT.bank, (1 - smooth(river, 21, 29)) * 0.85);
  // (Under the trees it is darker than it is out in the open.)
  out.multiplyScalar(0.86 + 0.24 * valueNoise(x / 7, z / 7, 89));
}

/** How far a place is laid out in fields: flat land, away from the camp, the river and the trees. */
function sown(x: number, z: number, steep: number): number {
  const out = Math.hypot(Math.max(YARD.x0 - x, 0, x - YARD.x1), Math.max(YARD.z0 - z, 0, z - YARD.z1));
  const patch = smooth(valueNoise(x / 130, z / 130, 83), 0.36, 0.44);
  return patch * (1 - smooth(steep, 0.12, 0.26)) * smooth(out, 26, 40) * smooth(fromRiver(x, z), 40, 50) * (1 - 0.9 * woods(x, z)) * (1 - smooth(Math.hypot(x, z), 560, 760));
}

const linear = (hex: string): string => {
  const c = C(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};

/**
 * The land's own paint is only as fine as its corners, which are far apart out there. The plots, their
 * banks and furrows, and the steps cut into the hills are drawn per pixel, and fade before they shimmer.
 */
function landPaint(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 crop;\nvarying vec2 vCrop;\nvarying vec3 vLand;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrop = crop;\nvLand = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
varying vec2 vCrop;
varying vec3 vLand;
float lh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ln(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(lh(i), lh(i + vec2(1.0, 0.0)), f.x), mix(lh(i + vec2(0.0, 1.0)), lh(i + vec2(1.0, 1.0)), f.x), f.y); }
vec3 cropCol(float k) {
  if (k < 0.2) return ${linear('#c9b45a')};
  if (k < 0.36) return ${linear('#8fae48')};
  if (k < 0.52) return ${linear('#6f9a3e')};
  if (k < 0.66) return ${linear('#a07f4e')};
  if (k < 0.84) return ${linear('#b3c05a')};
  return ${linear('#5b8a40')};
}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
{
  vec2 q = vLand.xz;
  float px = max(length(dFdx(q)), length(dFdy(q)));
  float near = 1.0 - smoothstep(0.7, 2.6, px);
  diffuseColor.rgb *= 0.9 + 0.2 * ln(q * 0.09) + 0.22 * (ln(q * 0.52) - 0.5) * near;
  if (vCrop.x > 0.01) {
    vec2 f = vec2(q.x * 0.94 + q.y * 0.34, q.y * 0.94 - q.x * 0.34) + (vec2(ln(q * 0.021), ln(q * 0.021 + 9.0)) - 0.5) * 34.0;
    vec2 size = vec2(41.0, 29.0);
    vec2 id = floor(f / size);
    // Some plots are cut in two, one way or the other.
    float cut = lh(id + 3.0);
    if (cut > 0.62) size.x *= 0.5; else if (cut < 0.3) size.y *= 0.5;
    id = floor(f / size);
    vec2 in01 = fract(f / size);
    vec2 edge = min(in01, 1.0 - in01) * size;
    float k = lh(id * 1.7 + 0.3);
    float along = lh(id + 7.7) > 0.5 ? f.x : f.y;
    float rows = sin(along * 3.1) * (1.0 - smoothstep(0.25, 0.8, px));
    vec3 c = cropCol(k) * (0.94 + 0.1 * rows + 0.14 * (ln(q * 0.2 + k * 30.0) - 0.5));
    float bank = 1.0 - smoothstep(0.55, 0.75 + px, min(edge.x, edge.y));
    c = mix(c, ${linear('#4c6b35')}, bank * 0.75);
    diffuseColor.rgb = mix(diffuseColor.rgb, c, vCrop.x);
  }
  // Old steps cut round the hills, one above the other.
  float lift = vLand.y / 5.2 + 0.5 * ln(q * 0.035);
  float w = max(abs(dFdx(lift)), abs(dFdy(lift)));
  float at = abs(fract(lift) - 0.5) * 2.0;
  diffuseColor.rgb *= 1.0 - 0.26 * vCrop.y * (1.0 - smoothstep(0.02, 0.2 + w * 2.0, at)) * (1.0 - smoothstep(0.16, 0.42, w));
  diffuseColor.rgb *= 1.0 + 0.1 * vCrop.y * smoothstep(0.7, 1.0, at) * (1.0 - smoothstep(0.16, 0.42, w));
}`);
  };
  m.customProgramCacheKey = () => 'land';
  return m;
}

function ground(fine: boolean): THREE.BufferGeometry {
  const [rings, sides] = fine ? [104, 184] : [68, 112];
  const pos = new Float32Array((rings * sides + 1) * 3);
  const col = new Float32Array(pos.length);
  const crop = new Float32Array(rings * sides * 2 + 2);
  const c = new THREE.Color();
  pos[1] = 0;
  const put = (i: number, x: number, z: number): void => {
    const h = landAt(x, z);
    const e = 3;
    const steep = Math.hypot(landAt(x + e, z) - h, landAt(x, z + e) - h) / e;
    pos.set([x, h, z], i * 3);
    paint(x, z, h, steep, c);
    c.toArray(col, i * 3);
    crop[i * 2] = sown(x, z, steep);
    crop[i * 2 + 1] = smooth(steep, 0.12, 0.3) * (1 - smooth(steep, 0.7, 1)) * (1 - 0.8 * woods(x, z)) * (1 - smooth(Math.hypot(x, z), 700, 1000));
  };
  put(0, 0, 0);
  for (let j = 0; j < rings; j++) {
    const r = 5 + (RIM - 5) * Math.pow(j / (rings - 1), 2.15);
    for (let i = 0; i < sides; i++) {
      const a = ((i + (j % 2) * 0.5) / sides) * Math.PI * 2;
      put(1 + j * sides + i, Math.sin(a) * r, Math.cos(a) * r);
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < sides; i++) idx.push(0, 1 + i, 1 + ((i + 1) % sides));
  for (let j = 0; j < rings - 1; j++) {
    for (let i = 0; i < sides; i++) {
      const k = (i + 1) % sides;
      const [a, b, p, q] = [1 + j * sides + i, 1 + j * sides + k, 1 + (j + 1) * sides + i, 1 + (j + 1) * sides + k];
      if (j % 2) idx.push(a, q, b, a, p, q);
      else idx.push(a, p, b, b, p, q);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('crop', new THREE.BufferAttribute(crop, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A ribbon laid along a line of places, `lift` over the land (or at a height of its own). */
function ribbon(at: ReadonlyArray<readonly [number, number]>, half: number, y: (x: number, z: number) => number, hex: string): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const shore: number[] = [];
  const c = new THREE.Color(hex);
  const rows = at.map(([x, z], i) => {
    const [ax, az] = at[Math.max(0, i - 1)]!;
    const [bx, bz] = at[Math.min(at.length - 1, i + 1)]!;
    const len = Math.hypot(bx - ax, bz - az) || 1;
    const [nx, nz] = [(bz - az) / len, -(bx - ax) / len];
    return [-1, 0, 1].map((s) => [x + nx * half * s, z + nz * half * s] as const);
  });
  for (let i = 0; i < rows.length - 1; i++) {
    for (let s = 0; s < 2; s++) {
      const [a, b, p, q] = [rows[i]![s]!, rows[i]![s + 1]!, rows[i + 1]![s]!, rows[i + 1]![s + 1]!];
      for (const v of [a, b, p, b, q, p]) {
        pos.push(v[0], y(v[0], v[1]), v[1]);
        col.push(c.r, c.g, c.b);
        shore.push(99);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('shoreDist', new THREE.Float32BufferAttribute(shore, 1));
  g.computeVertexNormals();
  return g;
}

/** A round-headed tree in few faces, a metre high: there are thousands of them. `far`: fewer still. */
function treeShape(tall: boolean, far: boolean): THREE.BufferGeometry {
  const b = new GeoBuilder();
  b.add(new THREE.CylinderGeometry(0.025, 0.05, 0.4, far ? 3 : 4, 1, true), '#8a7a68', 0, 0.2, 0);
  const crown = (r: number, x: number, y: number, z: number, sy: number, hex: string): void => {
    const g = new THREE.IcosahedronGeometry(r, far ? 0 : 1);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    const n = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const k = 1 + 0.2 * (valueNoise(p.getX(i) * 9 + 5, p.getY(i) * 9 + p.getZ(i) * 7, 7) - 0.5);
      n.set([p.getX(i) / r, p.getY(i) / r + 0.25, p.getZ(i) / r], i * 3);
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * sy, p.getZ(i) * k);
    }
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    b.add(g, hex, x, y, z);
  };
  // White here, so each tree takes the colour it is given; darker below.
  if (tall) {
    crown(0.24, 0, 0.5, 0, 1.2, '#c8c8c8');
    crown(0.19, 0.03, 0.78, 0.02, 1.15, '#ffffff');
  } else {
    crown(0.4, 0, 0.52, 0, 0.62, '#c4c4c4');
    crown(0.27, 0.1, 0.74, 0.06, 0.7, '#ffffff');
  }
  return b.build();
}

/** Low fog lying over the river and between the hills, breaking up as the sun reaches it. */
function mist(clock: { value: number }, sun: { value: number }): THREE.Mesh {
  const pos: number[] = [];
  const uv: number[] = [];
  const seed: number[] = [];
  const rng = new Rng(771);
  const sheet = (x: number, y: number, z: number, w: number, d: number, s: number): void => {
    for (const [a, b] of [[-1, -1], [-1, 1], [1, 1], [-1, -1], [1, 1], [1, -1]] as const) {
      pos.push(x + a * w, y, z + b * d);
      uv.push(a, b);
      seed.push(s);
    }
  };
  for (let z = 330; z > -1180; z -= 74) for (const k of [0, 1]) sheet(riverX(z) + rng.range(-20, 20), 2.4 + k * 4.2 + rng.range(0, 2), z + rng.range(-12, 12), 72 + rng.range(0, 34), 62, rng.next());
  for (let i = 0; i < 22; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = rng.range(170, 780);
    const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
    sheet(x, Math.min(26, landAt(x, z)) + rng.range(5, 11), z, rng.range(90, 170), rng.range(70, 120), rng.next());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 1));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, airUniforms(), { uTime: clock, uSun: sun, uTone: { value: new THREE.Color() } }]),
    vertexShader: /* glsl */ `
attribute float seed; varying vec2 vUv; varying float vSeed; varying vec3 vW;
void main() { vUv = uv; vSeed = seed; vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
uniform float uTime; uniform float uSun; uniform vec3 uTone;
varying vec2 vUv; varying float vSeed; varying vec3 vW;
${AIR_PARS}
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 p = vW.xz * 0.021 + vec2(uTime * 0.014, -uTime * 0.008) + vSeed * 9.0;
  float w = n(p) * 0.6 + n(p * 2.3 + 4.0) * 0.28 + n(p * 5.1) * 0.12;
  float edge = 1.0 - smoothstep(0.35, 1.0, length(vUv));
  vec3 ray = normalize(vW - cameraPosition);
  // Seen along its own level a sheet would be a line: it thins out there.
  float a = edge * smoothstep(0.34, 0.74, w) * smoothstep(0.015, 0.16, abs(ray.y)) * mix(0.62, 0.5, uSun);
  a *= smoothstep(24.0, 90.0, distance(vW, cameraPosition));
  vec3 lit = brAir(uTone, ray);
  gl_FragColor = vec4(lit, a);
}`,
  }));
  // (Shared, not the copies that merging made.)
  const u = (m.material as THREE.ShaderMaterial).uniforms;
  Object.assign(u, airUniforms(), { uTime: clock, uSun: sun });
  m.frustumCulled = false;
  m.renderOrder = 3;
  m.userData.backdrop = m.userData.ownsMaterial = true;
  return m;
}

export class Valley {
  readonly group = new THREE.Group();
  private readonly water = new WaterMaterial();
  private readonly clock = { value: 0 };
  private readonly sunUp = { value: 0 };
  private readonly mist: THREE.Mesh;

  /** `fine`: not Low graphics. */
  constructor(fine: boolean) {
    const land = new THREE.Mesh(ground(fine), landPaint());
    land.userData.backdrop = land.userData.ownsMaterial = true;
    land.receiveShadow = true;
    this.group.add(land);

    const line: Array<[number, number]> = [];
    for (let z = 760; z > -1700; z -= 13) line.push([riverX(z), z]);
    this.water.uniforms.uCalm!.value = 1;
    const river = new THREE.Mesh(ribbon(line, 40, () => RIVER, '#3f6f7c'), this.water);
    river.userData.backdrop = river.userData.ownsMaterial = true;
    this.group.add(river);

    const b = new GeoBuilder();
    // The road, out of the gate and away east.
    const road: Array<[number, number]> = [];
    for (let x = YARD.x1 - 2; x < 640; x += 7) road.push([x, roadZ(x)]);
    const lift = (x: number, z: number): number => landAt(x, z) + 0.12 + Math.min(1.1, Math.hypot(x, z) * 0.003);
    const tar = ribbon(road, 3.4, lift, '#55524f');
    tar.deleteAttribute('shoreDist');
    const plain = new THREE.MeshLambertMaterial({ vertexColors: true });
    const strip = new THREE.Mesh(tar, plain);
    strip.userData.backdrop = strip.userData.ownsMaterial = true;
    this.group.add(strip);
    this.farms(b);
    const built = new THREE.Mesh(b.build(), plain);
    built.userData.backdrop = true;
    this.group.add(built);

    this.forest(fine);
    this.mist = mist(this.clock, this.sunUp);
    this.group.add(this.mist);
  }

  /** Little farmhouses among the fields, their roofs fallen in or not. */
  private farms(b: GeoBuilder): void {
    const rng = new Rng(404);
    for (let i = 0; i < 26; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(125, 380);
      const [cx, cz] = [Math.sin(a) * r, Math.cos(a) * r];
      if (fromRiver(cx, cz) < 55 || woods(cx, cz) > 0.3) continue;
      for (let k = 0; k < 3; k++) {
        const [x, z, turn] = [cx + rng.range(-14, 14), cz + rng.range(-14, 14), rng.range(0, 3)];
        const y = landAt(x, z);
        const [w, d] = [rng.range(5, 8), rng.range(4, 6)];
        b.box(w, 3, d, x, y + 1.3, z, rng.chance(0.5) ? '#c9b48e' : '#a98a6a', 0, turn, 0);
        const roof = new THREE.CylinderGeometry(0.01, d * 0.78, 2, 4, 1).rotateY(Math.PI / 4).scale((w + 1) / (d * 1.1), 1, 1);
        b.add(roof, rng.chance(0.6) ? '#9c4f38' : '#6d5a48', x, y + 3.7, z, 0, turn, 0);
      }
    }
  }

  private forest(fine: boolean): void {
    const rng = new Rng(5150);
    const want = fine ? 4200 : 1300;
    const spots: Array<[number, number, number]> = [];
    for (let tries = 0; spots.length < want && tries < want * 14; tries++) {
      const a = rng.range(0, Math.PI * 2);
      const r = 46 + 900 * Math.pow(rng.next(), 1.25);
      const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
      if (rng.next() < woods(x, z) * 0.92 + 0.012 * (fromRiver(x, z) > 34 ? 1 : 0)) {
        const out = Math.hypot(Math.max(YARD.x0 - x, 0, x - YARD.x1), Math.max(YARD.z0 - z, 0, z - YARD.z1));
        if (out > 7 && !(x > 38 && Math.abs(z - roadZ(x)) < 8)) spots.push([x, z, r]);
      }
    }
    const greens = ['#4f8440', '#639a45', '#437a48', '#79ab4c', '#3c6c46', '#9ab552'].map(C);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const at = new THREE.Object3D();
    const tone = new THREE.Color();
    for (const [tall, far] of [[false, false], [true, false], [false, true], [true, true]] as const) {
      const mine = spots.filter(([, , r], i) => (i % 3 === 0) === tall && r > (fine ? 190 : 110) === far);
      const m = new THREE.InstancedMesh(treeShape(tall, far), mat, mine.length);
      mine.forEach(([x, z, r], i) => {
        // Far off, one stands for a few.
        const s = (tall ? 9 : 7.5) * rng.range(0.75, 1.3) * (1 + 0.9 * smooth(r, 260, 800));
        at.position.set(x, landAt(x, z) - 0.3, z);
        at.rotation.set(0, rng.range(0, 6), 0);
        at.scale.set(s * (tall ? 1 : 1.12), s, s * (tall ? 1 : 1.12));
        at.updateMatrix();
        m.setMatrixAt(i, at.matrix);
        // (In the instance's colour space the leaves are lit from white.)
        m.setColorAt(i, tone.copy(greens[Math.floor(rng.next() * greens.length)]!).multiplyScalar(rng.range(0.85, 1.2)));
      });
      m.frustumCulled = false;
      m.userData.backdrop = m.userData.ownsMaterial = true;
      this.group.add(m);
    }
  }

  /** `up`: 0 before dawn, 1 the sun over the hills. */
  update(t: number, up: number, air: THREE.Color, sky: THREE.Color, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight, dir: THREE.Vector3, glow: THREE.Color): void {
    this.clock.value = t;
    this.sunUp.value = up;
    this.water.sync(t, sky, sun, hemi);
    this.water.path(dir, glow);
    // Fog is mixed in after the picture is developed, so the mist takes the air's colour as shown.
    air.getRGB(tone, THREE.SRGBColorSpace);
    ((this.mist.material as THREE.ShaderMaterial).uniforms.uTone!.value as THREE.Color).setRGB(tone.r, tone.g, tone.b, THREE.LinearSRGBColorSpace).lerp(WHITE, 0.16 + 0.12 * up);
  }
}

const tone = new THREE.Color();
const WHITE = new THREE.Color(1, 1, 1);
