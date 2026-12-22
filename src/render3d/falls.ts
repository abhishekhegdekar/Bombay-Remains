import * as THREE from 'three';
import type { GeoBuilder } from './geo';

/**
 * A monsoon waterfall: sheets of water that tear into strands as they drop, spray drifting off the
 * foot, and a faint rainbow standing in the spray by day. One transparent mesh, one draw.
 *
 * The strands move as falling water does. The pattern is laid out by the time each drop has been in
 * the air, not by its height, so it is dense and slow at the lip and long and fast at the foot.
 */
export interface FallSpec {
  /** Middle of each sheet, across the cliff, and its width. */
  sheets: ReadonlyArray<readonly [x: number, width: number]>;
  height: number;
  /** How far the foot stands out from the lip. */
  throwOut?: number;
  rainbow?: boolean;
}

/** Slabs of dark, wet rock behind one sheet of water, broken up so no straight edge shows. */
export function wetRock(b: GeoBuilder, x: number, w: number, h: number, z: number): void {
  for (let k = 0; k * 1.5 < h; k++) {
    const j = Math.sin(k * 5.3 + x * 2.1);
    const r = 0.9 + w * 0.42;
    b.rock(r, x + j * 0.25, k * 1.5 + 0.4, z - r * 0.82 + j * 0.1, k % 2 ? '#2f3836' : '#38413d', 0.75, k + Math.round(x * 10));
  }
}

/** Vertex kinds, in `aFall.w`. */
const SHEET = 0;
const SPRAY = 1;
const BOW = 2;

const VERT_PARS = /* glsl */ `
attribute vec4 aFall;
varying vec4 vFall;
uniform float uFallT;
`;

/** Spray cards rise, swell and thin out, facing the camera. aFall = corner x, corner y, seed. */
const VERT_CARD = /* glsl */ `
#include <project_vertex>
vFall = aFall;
if (aFall.w > 0.5 && aFall.w < 1.5) {
  float life = fract(aFall.z * 7.31 + uFallT * (0.09 + 0.06 * aFall.z));
  float size = (1.0 + life * 2.4) * (0.7 + aFall.z * 0.6);
  mvPosition = viewMatrix * (modelMatrix * vec4(transformed + vec3(sin(aFall.z * 40.0 + uFallT * 0.3) * 0.5, life * 2.6, life * 1.9), 1.0));
  mvPosition.xy += aFall.xy * size;
  gl_Position = projectionMatrix * mvPosition;
  vFall.z = sin(life * 3.14159) * (0.55 + 0.45 * aFall.z);
}
`;

const FRAG_PARS = /* glsl */ `
varying vec4 vFall;
uniform float uFallT;
uniform float uBow;
uniform float uFallH;
float fallHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float fallNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fallHash(i), fallHash(i + vec2(1.0, 0.0)), f.x), mix(fallHash(i + vec2(0.0, 1.0)), fallHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

const FRAG_COLOUR = /* glsl */ `
#include <color_fragment>
if (vFall.w < 0.5) {
  // aFall = metres across from the middle, metres fallen, half width.
  float air = sqrt(max(vFall.y, 0.0) * 0.204);
  float along = (air - uFallT) * 3.4;
  // Strands wander a little sideways as the drops spread.
  float across = vFall.x + (fallNoise(vec2(vFall.x * 0.8, along * 0.7)) - 0.5) * 0.3 * air;
  float broad = fallNoise(vec2(across * 2.4 + 3.7, along * 1.8));
  float fine = fallNoise(vec2(across * 7.0, along * 4.6));
  float hair = fallNoise(vec2(across * 19.0, along * 8.0 + 11.0));
  float strand = broad * 0.42 + fine * 0.36 + hair * 0.22;
  // Churned to foam where it lands.
  strand += 0.25 * smoothstep(uFallH - 1.6, uFallH, vFall.y);
  float torn = 0.1 + 0.24 * clamp(air / 1.5, 0.0, 1.0);
  float edge = (vFall.z - abs(vFall.x)) / 0.35 + (fine - 0.5) * 1.6;
  diffuseColor.a = smoothstep(torn, torn + 0.24, strand) * smoothstep(0.0, 1.0, edge) * 0.95 * smoothstep(uFallH, uFallH - 0.5 - fine * 0.9, vFall.y);
  diffuseColor.rgb = mix(vec3(0.42, 0.6, 0.68), vec3(0.97, 1.0, 1.0), smoothstep(0.3, 0.68, strand));
} else if (vFall.w < 1.5) {
  float r = length(vFall.xy);
  float puff = smoothstep(1.0, 0.0, r);
  diffuseColor.a = puff * puff * vFall.z * 0.42;
  diffuseColor.rgb = vec3(0.93, 0.97, 1.0);
}
`;

/** Premultiplied output, so the rainbow can add its light without covering what is behind it. */
const FRAG_BOW = /* glsl */ `
#include <premultiplied_alpha_fragment>
if (vFall.w > 1.5) {
  float t = vFall.x;
  vec3 hue = clamp(vec3(smoothstep(0.35, 0.95, t) + smoothstep(0.2, 0.0, t) * 0.45, 1.0 - abs(t - 0.48) * 2.6, smoothstep(0.55, 0.1, t)), 0.0, 1.0);
  float band = smoothstep(0.0, 0.25, t) * smoothstep(1.0, 0.75, t);
  float fade = smoothstep(0.0, 0.3, vFall.y) * smoothstep(1.0, 0.55, vFall.y);
  gl_FragColor = vec4(hue * band * fade * uBow * (0.85 + 0.15 * sin(uFallT * 0.5)), 0.0);
}
`;

function buildGeometry(spec: FallSpec): THREE.BufferGeometry {
  const pos: number[] = [];
  const fall: number[] = [];
  const idx: number[] = [];
  const vert = (x: number, y: number, z: number, a: number, b: number, c: number, kind: number): number => {
    pos.push(x, y, z);
    fall.push(a, b, c, kind);
    return pos.length / 3 - 1;
  };
  const quad = (a: number, b: number, c: number, d: number): void => void idx.push(a, b, c, a, c, d);
  const H = spec.height;
  const out = spec.throwOut ?? 1;
  const seed = (i: number): number => { const v = Math.sin(i * 91.7 + 4.1) * 43758.5453; return v - Math.floor(v); };
  const ROWS = 12;
  for (const [cx, w] of spec.sheets) {
    let last: [number, number] | null = null;
    for (let r = 0; r <= ROWS; r++) {
      const k = r / ROWS;
      const down = H * k * k;
      // Over the lip and away from the rock, spreading a little on the way.
      const z = out * k;
      const half = (w / 2) * (1 + 0.35 * k);
      const a = vert(cx - half, H - down, z, -half, down, half, SHEET);
      const b = vert(cx + half, H - down, z, half, down, half, SHEET);
      if (last) quad(last[0], a, b, last[1]);
      last = [a, b];
    }
    const cards = Math.max(4, Math.round(w * 6));
    for (let i = 0; i < cards; i++) {
      const s = seed(i + cx * 13);
      const x = cx + (seed(i * 3 + 1) - 0.5) * (w + 1.4);
      const at = (dx: number, dy: number): number => vert(x, 0.2, out + seed(i * 5 + 2) * 0.9, dx, dy, s, SPRAY);
      quad(at(-1, -1), at(1, -1), at(1, 1), at(-1, 1));
    }
  }
  if (spec.rainbow) {
    const R = Math.min(5, H * 0.42);
    const SEG = 22;
    let last: [number, number] | null = null;
    for (let i = 0; i <= SEG; i++) {
      const k = i / SEG;
      const a = Math.PI * (0.06 + 0.7 * k);
      const p = (r: number, t: number): number => vert(-0.5 + Math.cos(a) * r * 1.15, 0.1 + Math.sin(a) * r, out + 1.6, t, k, 0, BOW);
      const pair: [number, number] = [p(R * 0.9, 0), p(R, 1)];
      if (last) quad(last[0], last[1], pair[1], pair[0]);
      last = pair;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aFall', new THREE.Float32BufferAttribute(fall, 4));
  // Lit as if facing up and out, so it takes the sky's light evenly.
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => [0, 0.7, 0.714][i % 3]!), 3));
  g.setIndex(idx);
  return g;
}

export class Falls {
  readonly mesh: THREE.Mesh;
  private readonly t = { value: 0 };

  constructor(spec: FallSpec) {
    const mat = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uFallT = this.t;
      shader.uniforms.uFallH = { value: spec.height };
      shader.uniforms.uBow = { value: 0.17 };
      shader.vertexShader = VERT_PARS + shader.vertexShader.replace('#include <project_vertex>', VERT_CARD);
      shader.fragmentShader = FRAG_PARS + shader.fragmentShader
        .replace('#include <color_fragment>', FRAG_COLOUR)
        .replace('#include <premultiplied_alpha_fragment>', FRAG_BOW);
    };
    mat.customProgramCacheKey = () => 'falls3';
    this.mesh = new THREE.Mesh(buildGeometry(spec), mat);
    this.mesh.renderOrder = 2;
    this.mesh.userData.backdrop = true;
  }

  update(time: number): void {
    this.t.value = time;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
