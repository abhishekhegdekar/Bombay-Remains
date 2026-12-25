import * as THREE from 'three';
import { wind } from './wind';

/**
 * What the wind carries: leaves, petals, straw or ash, whatever the place has lying about. One draw of
 * small bent leaves that live entirely in the shader: they fill a box round the camera, travel with the
 * shared wind (so they go the way the trees lean and faster in a gust), fall, slide along the ground for
 * a while and come round again.
 */

export type Litter = 'dry' | 'green' | 'coast' | 'petals' | 'straw' | 'ash' | 'street';

interface Mix {
  /** Four colours, picked leaf by leaf. */
  col: readonly [string, string, string, string];
  /** Length (m), and how round: 0 a blade of straw, 1 a petal. */
  size: number;
  round: number;
  /** How fast it comes down (m/s) and how readily the wind takes it. */
  fall: number;
  light: number;
}

export const LITTER: Record<Litter, Mix> = {
  dry: { col: ['#b5883a', '#9a5f2c', '#cfa650', '#7f7038'], size: 0.2, round: 0.5, fall: 0.55, light: 0.62 },
  green: { col: ['#7aa53e', '#98b64c', '#c2a03c', '#557f36'], size: 0.19, round: 0.55, fall: 0.5, light: 0.6 },
  coast: { col: ['#cdbd84', '#94a550', '#dfd6aa', '#a5955c'], size: 0.18, round: 0.2, fall: 0.5, light: 0.75 },
  petals: { col: ['#f0941e', '#f6c93a', '#e86a28', '#86a544'], size: 0.13, round: 0.95, fall: 0.38, light: 0.7 },
  straw: { col: ['#dcc070', '#cbaa54', '#e6d394', '#93a04a'], size: 0.22, round: 0.16, fall: 0.45, light: 0.72 },
  ash: { col: ['#6a6560', '#4a4744', '#958c82', '#a87f3c'], size: 0.1, round: 0.8, fall: 0.28, light: 0.8 },
  street: { col: ['#b5883a', '#d8d2c2', '#93592a', '#8a7a40'], size: 0.19, round: 0.55, fall: 0.55, light: 0.62 },
};

/** The box they fill (m), its middle ahead of the camera. */
const BOX = new THREE.Vector3(26, 6.5, 26);
export const LITTER_MOST = 220;

const ahead = new THREE.Vector3();
const air = new THREE.Vector2();

export class Breeze {
  readonly mesh: THREE.Mesh;
  private readonly geo: THREE.InstancedBufferGeometry;
  private readonly u = {
    uAt: { value: new THREE.Vector3() },
    uDrift: { value: new THREE.Vector2() },
    uWindT: wind.uWindT,
    /** 1 high up, where there is no ground for them to come down on. */
    uAloft: { value: 0 },
    uMix: { value: new THREE.Vector4() },
    uCols: { value: [0, 1, 2, 3].map(() => new THREE.Color()) },
  };

  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    // A leaf folded along its rib: x across, z along, the fold in y.
    const [a, l, r, e] = [[0, 0, -0.5], [-0.27, 0.07, 0.02], [0.27, 0.07, 0.02], [0, 0.03, 0.5]];
    g.setAttribute('position', new THREE.Float32BufferAttribute([a!, e!, l!, a!, r!, e!].flat(), 3));
    g.computeVertexNormals();
    const seed = new Float32Array(LITTER_MOST * 4);
    let s = 7;
    for (let i = 0; i < seed.length; i++) {
      s = (s * 16807) % 2147483647;
      seed[i] = s / 2147483647;
    }
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    g.instanceCount = 0;
    this.geo = g;
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
attribute vec4 aSeed;
uniform vec3 uAt;
uniform vec2 uDrift;
uniform float uWindT;
uniform float uAloft;
uniform vec4 uMix;
uniform vec3 uCols[4];
varying vec3 vLeaf;
vec3 leafAt;
float leafSize;`)
        .replace('#include <beginnormal_vertex>', `
  // Down from the top of the box, then along the ground for the last of its time, then round again.
  float turn = uWindT * uMix.z / ${(BOX.y * 1.45).toFixed(2)} * (0.75 + aSeed.w * 0.5) + aSeed.y * 7.0;
  float life = fract(turn);
  float high = mix(max(0.0, 1.0 - life * 1.45), 1.0 - life, uAloft);
  float down = (1.0 - smoothstep(0.0, 0.03, high)) * (1.0 - uAloft);
  float roam = floor(turn) * 0.37;
  float t = uWindT * (0.8 + aSeed.z * 0.7) + aSeed.x * 40.0;
  // The wind takes some further than others; on the ground it only pushes them in fits.
  vec2 go = (fract(aSeed.xz + roam) * ${BOX.x.toFixed(1)}) + uDrift * (0.55 + aSeed.w * 0.6) + vec2(sin(t * 0.9), cos(t * 0.7)) * (0.5 * (1.0 - down));
  leafAt = vec3(uAt.x + mod(go.x - uAt.x, ${BOX.x.toFixed(1)}) - ${(BOX.x / 2).toFixed(1)}, uAt.y + 0.02 + high * ${BOX.y.toFixed(1)} + (1.0 - down) * sin(t * 2.1) * 0.12, uAt.z + mod(go.y - uAt.z, ${BOX.z.toFixed(1)}) - ${(BOX.z / 2).toFixed(1)});
  // Not on the lens, and coming and going at the edges of the box and of its time.
  vec2 edge = abs(leafAt.xz - uAt.xz) / ${(BOX.x / 2).toFixed(1)};
  leafSize = uMix.x * (0.65 + aSeed.w * 0.7) * smoothstep(0.0, 0.04, life) * (1.0 - smoothstep(0.95, 1.0, life)) * (1.0 - smoothstep(0.86, 1.0, max(edge.x, edge.y))) * smoothstep(2.6, 5.5, distance(cameraPosition, leafAt));
  // Tumbling as it falls; flat and only trembling once it is down.
  float roll = mix(t * 2.6, sin(t * 3.0) * 0.18, down);
  float tip = mix(sin(t * 1.7) * 1.2, 0.0, down);
  float yaw = aSeed.x * 6.28 + t * mix(0.9, 0.12, down);
  mat3 leafTurn = mat3(cos(yaw), 0.0, -sin(yaw), 0.0, 1.0, 0.0, sin(yaw), 0.0, cos(yaw)) * mat3(1.0, 0.0, 0.0, 0.0, cos(tip), sin(tip), 0.0, -sin(tip), cos(tip)) * mat3(cos(roll), sin(roll), 0.0, -sin(roll), cos(roll), 0.0, 0.0, 0.0, 1.0);
  vec3 objectNormal = leafTurn * normal;
  int pick = int(aSeed.z * 3.999);
  vLeaf = uCols[pick] * (0.82 + aSeed.y * 0.36);`)
        .replace('#include <begin_vertex>', `
  vec3 transformed = position;
  // A petal is as broad as it is long, a straw is thin.
  transformed.x *= mix(0.22, 1.7, uMix.y);
  transformed = leafTurn * (transformed * leafSize) + leafAt;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vLeaf;\nuniform vec4 uMix;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vLeaf;')
        // Light comes through a leaf: its dark side is never black.
        .replace('#include <opaque_fragment>', 'outgoingLight = max(outgoingLight, reflectedLight.indirectDiffuse * (1.0 + uMix.w));\n#include <opaque_fragment>');
    };
    mat.customProgramCacheKey = () => 'breeze';
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
  }

  /** What blows about here, and how much of it (0..1). */
  set(kind: Litter | null, much: number): void {
    this.geo.instanceCount = kind ? Math.round(LITTER_MOST * Math.min(1, much)) : 0;
    this.mesh.visible = this.geo.instanceCount > 0;
    if (!kind) return;
    const m = LITTER[kind];
    this.u.uMix.value.set(m.size, m.round, m.fall, m.light);
    m.col.forEach((c, i) => this.u.uCols.value[i]!.set(c));
  }

  /** `ground`: the height it lies at; null high above it. */
  update(dt: number, camera: THREE.Camera, ground: number | null = 0): void {
    if (!this.mesh.visible) return;
    camera.getWorldPosition(this.u.uAt.value);
    camera.getWorldDirection(ahead);
    const flat = Math.hypot(ahead.x, ahead.z) || 1;
    this.u.uAt.value.x += (ahead.x / flat) * BOX.x * 0.38;
    this.u.uAt.value.z += (ahead.z / flat) * BOX.z * 0.38;
    this.u.uAt.value.y = ground ?? this.u.uAt.value.y - BOX.y * 0.55;
    this.u.uAloft.value = ground === null ? 1 : 0;
    wind.at(this.u.uAt.value.x, this.u.uAt.value.z, air);
    this.u.uDrift.value.addScaledVector(air, dt);
  }

  dispose(): void {
    this.geo.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
