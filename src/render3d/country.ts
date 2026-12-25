import * as THREE from 'three';
import { Rng } from '../core/rng';
import { AIR_PARS, airUniforms } from './air';
import { GeoBuilder } from './geo';
import { valueNoise } from './peaks';

/**
 * Wide country seen from a high place: one sheet of ground, fine in the middle and coarse at the rim,
 * so it is one draw however far the eye goes; thousands of trees in four draws; and low mist. What the
 * land is like comes from a LandPlan (valley.ts round the camp, damSite.ts, gorge.ts).
 */
export interface LandPlan {
  /** The height of the land. */
  at(x: number, z: number): number;
  /** Its colour, `steep` being metres up for a metre along. */
  paint(x: number, z: number, h: number, steep: number, out: THREE.Color): void;
  /** Trees stand here: 0 open ground, 1 thick forest. */
  woods(x: number, z: number): number;
  /** How far it is laid out in fields, and cut in steps round the hills (0 to 1 each). */
  sown?(x: number, z: number, steep: number): number;
  steps?(x: number, z: number, steep: number): number;
  /** How far out it goes, and the middle of it. */
  rim: number;
  mid?: readonly [number, number];
}

const smooth = THREE.MathUtils.smoothstep;
const C = (hex: string): THREE.Color => new THREE.Color(hex);

const linear = (hex: string): string => {
  const c = C(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};

/**
 * The land's own paint is only as fine as its corners, which are far apart out there. The plots, their
 * banks and furrows, and the steps cut into the hills are drawn per pixel, and fade before they shimmer.
 */
export function landPaint(): THREE.MeshLambertMaterial {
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
  // Close to: tufts and bare earth on what lies flat, and beds of rock breaking through where it is steep.
  float up = inverseTransformDirection(normalize(vNormal), viewMatrix).y;
  float mid = 1.0 - smoothstep(0.35, 1.3, px);
  float fineBit = 1.0 - smoothstep(0.1, 0.4, px);
  float cliff = smoothstep(0.93, 0.74, up) * (1.0 - vCrop.x);
  float tuft = (ln(q * 0.95 + 5.0) - 0.5) * 0.42 * mid + (ln(q * 3.1) - 0.5) * 0.4 * fineBit;
  diffuseColor.rgb *= 1.0 + tuft * (1.0 - 0.6 * cliff);
  float worn = smoothstep(0.62, 0.8, ln(q * 0.23 + 31.0)) * mid * (1.0 - cliff) * (1.0 - vCrop.x);
  diffuseColor.rgb = mix(diffuseColor.rgb, ${linear('#7d6f4c')}, worn * 0.35);
  if (cliff > 0.01) {
    float bend = ln(q * 0.06) * 5.0;
    float bed1 = ln(vec2((q.x + q.y) * 0.13, vLand.y * 0.62 + bend));
    float bed2 = ln(vec2((q.x - q.y) * 0.55, vLand.y * 1.9 + bend * 2.0));
    float bare = smoothstep(0.34, 0.62, ln(q * 0.085 + 17.0) * 0.6 + bed1 * 0.5) * cliff;
    vec3 stone = ${linear('#7a7166')} * (0.55 + 0.55 * bed1 + 0.4 * (bed2 - 0.5) * mid);
    diffuseColor.rgb = mix(diffuseColor.rgb, stone, bare * 0.8);
  }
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
  m.customProgramCacheKey = () => 'land2';
  return m;
}

/** The ground, in rings round the middle of the plan. */
export function landSheet(plan: LandPlan, rings: number, sides: number): THREE.BufferGeometry {
  const pos = new Float32Array((rings * sides + 1) * 3);
  const col = new Float32Array(pos.length);
  const crop = new Float32Array(rings * sides * 2 + 2);
  const c = new THREE.Color();
  const [mx, mz] = plan.mid ?? [0, 0];
  const put = (i: number, x: number, z: number): void => {
    const h = plan.at(x, z);
    const e = 3;
    const steep = Math.hypot(plan.at(x + e, z) - h, plan.at(x, z + e) - h) / e;
    pos.set([x, h, z], i * 3);
    plan.paint(x, z, h, steep, c);
    c.toArray(col, i * 3);
    crop[i * 2] = plan.sown?.(x, z, steep) ?? 0;
    crop[i * 2 + 1] = plan.steps?.(x, z, steep) ?? 0;
  };
  put(0, mx, mz);
  for (let j = 0; j < rings; j++) {
    const r = 5 + (plan.rim - 5) * Math.pow(j / (rings - 1), 2.15);
    for (let i = 0; i < sides; i++) {
      const a = ((i + (j % 2) * 0.5) / sides) * Math.PI * 2;
      put(1 + j * sides + i, mx + Math.sin(a) * r, mz + Math.cos(a) * r);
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
export function ribbon(at: ReadonlyArray<readonly [number, number]>, half: number, y: (x: number, z: number) => number, hex: string): THREE.BufferGeometry {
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

/** Where a tree stands, and how far that is from the middle. */
export type TreeSpot = readonly [x: number, z: number, r: number];

/** A wood of more trees than this is cut into slices, like a cake, so those behind you are not drawn. */
const SLICED = 160;
const SLICES = 8;

/** The forest: near trees in a few more faces than the far ones. `near`: where the change comes. */
export function forest(plan: LandPlan, spots: readonly TreeSpot[], rng: Rng, near: number): THREE.InstancedMesh[] {
  const greens = ['#4f8440', '#639a45', '#437a48', '#79ab4c', '#3c6c46', '#9ab552'].map(C);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const at = new THREE.Object3D();
  const n = Math.max(1, spots.length);
  const [mx, mz] = [spots.reduce((s, p) => s + p[0], 0) / n, spots.reduce((s, p) => s + p[1], 0) / n];
  return ([[false, false], [true, false], [false, true], [true, true]] as const).flatMap(([tall, far]) => {
    const mine = spots.filter(([, , r], i) => (i % 3 === 0) === tall && r > near === far);
    const slices: Array<Array<{ at: THREE.Matrix4; tone: THREE.Color }>> = Array.from({ length: mine.length > SLICED ? SLICES : 1 }, () => []);
    for (const [x, z, r] of mine) {
      // Far off, one stands for a few.
      const s = (tall ? 9 : 7.5) * rng.range(0.75, 1.3) * (1 + 0.9 * smooth(r, 260, 800));
      at.position.set(x, plan.at(x, z) - 0.3, z);
      at.rotation.set(0, rng.range(0, 6), 0);
      at.scale.set(s * (tall ? 1 : 1.12), s, s * (tall ? 1 : 1.12));
      at.updateMatrix();
      // (In the instance's colour space the leaves are lit from white.)
      const tone = greens[Math.floor(rng.next() * greens.length)]!.clone().multiplyScalar(rng.range(0.85, 1.2));
      const turn = (Math.atan2(x - mx, z - mz) / (Math.PI * 2) + 1) % 1;
      slices[Math.floor(turn * slices.length) % slices.length]!.push({ at: at.matrix.clone(), tone });
    }
    const shape = treeShape(tall, far);
    return slices.filter((l) => l.length).map((l) => {
      const m = new THREE.InstancedMesh(shape, mat, l.length);
      l.forEach((t, i) => {
        m.setMatrixAt(i, t.at);
        m.setColorAt(i, t.tone);
      });
      m.userData.backdrop = m.userData.ownsMaterial = true;
      return m;
    });
  });
}

/** Lays one flat sheet of mist: its middle, half its size across and along, and a number that makes it its own. */
export type LayMist = (x: number, y: number, z: number, w: number, d: number, seed: number) => void;

/** Low fog lying in the hollows, breaking up as the sun reaches it. `lay` puts its sheets down. */
export function mist(clock: { value: number }, sun: { value: number }, lay: (sheet: LayMist, rng: Rng) => void): THREE.Mesh {
  const pos: number[] = [];
  const uv: number[] = [];
  const seed: number[] = [];
  const rng = new Rng(771);
  const sheet: LayMist = (x, y, z, w, d, s) => {
    for (const [a, b] of [[-1, -1], [-1, 1], [1, 1], [-1, -1], [1, 1], [1, -1]] as const) {
      pos.push(x + a * w, y, z + b * d);
      uv.push(a, b);
      seed.push(s);
    }
  };
  lay(sheet, rng);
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

/** Gives the mist the colour of the air (it is mixed in after the picture is developed, so as shown). */
export function tintMist(m: THREE.Mesh, air: THREE.Color, white: number): void {
  air.getRGB(shown, THREE.SRGBColorSpace);
  ((m.material as THREE.ShaderMaterial).uniforms.uTone!.value as THREE.Color).setRGB(shown.r, shown.g, shown.b, THREE.LinearSRGBColorSpace).lerp(WHITE, white);
}
const shown = new THREE.Color();
const WHITE = new THREE.Color(1, 1, 1);
