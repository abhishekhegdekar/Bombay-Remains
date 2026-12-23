import * as THREE from 'three';
import { wind } from './wind';

/**
 * Butterflies over the flowers by day. Each one beats its wings in bursts and glides between them,
 * wanders in loops, faces the way it is going and settles for a moment now and then. All of it runs
 * in the vertex shader, so the whole swarm is one draw and one number per frame.
 */
export const BUTTERFLIES = 26;

/** Along the road the swarm wraps round the camera over this many metres. */
const SPAN = 44;

/** Common ones here: lime, plain tiger, blue Mormon, emigrant, crimson rose. */
const COLOURS = ['#f4e04a', '#ff8a24', '#4aa8ff', '#fff6d8', '#ff4a5a'] as const;

const PARS = /* glsl */ `
attribute vec4 aHome;
attribute vec3 aTint;
attribute float aEdge;
varying vec3 vTint;
varying float vEdge;
uniform float uFlyT;
uniform float uFlySize;
uniform vec3 uFlyAt;
uniform vec2 uFlyWind;
vec3 flyPath(vec4 home, float t) {
  float s = home.w * 6.283;
  vec3 p;
  p.x = sin(t * 0.61 + s * 3.0) * 1.1 + sin(t * 1.43 + s * 7.0) * 0.45;
  p.z = cos(t * 0.47 + s * 5.0) * 1.4 + sin(t * 1.17 + s) * 0.5;
  // Low over the flowers, up over a bush, and down again.
  p.y = 0.75 + 0.45 * sin(t * 0.53 + s * 2.0) + 0.2 * sin(t * 1.9 + s * 9.0);
  return p;
}
`;

const MOVE = /* glsl */ `
float flySeed = aHome.w;
// Time slows to a stop now and then: it has settled.
float flyClock = uFlyT * (0.8 + flySeed * 0.5) + flySeed * 90.0;
float flyT = flyClock + 0.9 * sin(flyClock * 0.8);
vec3 flyP = flyPath(aHome, flyT);
vec3 flyV = flyPath(aHome, flyT + 0.12) - flyP;
float flyYaw = atan(-flyV.x, -flyV.z);
float flying = smoothstep(0.03, 0.14, length(flyV) * (1.0 + 0.9 * 0.8 * cos(flyClock * 0.8)));
float burst = smoothstep(-0.35, 0.25, sin(flyT * 2.1 + flySeed * 20.0));
float beat = sin(uFlyT * (26.0 + flySeed * 9.0) + flySeed * 50.0);
float flap = mix(1.05 + 0.25 * sin(uFlyT * 1.7 + flySeed * 9.0), mix(0.25, 0.35 + beat * 0.95, burst), flying);
vec3 q = position * (0.8 + flySeed * 0.5) * uFlySize;
float wing = abs(q.x);
q = vec3(sign(q.x) * wing * cos(flap), wing * sin(flap) + beat * burst * flying * -0.03, q.z);
float cy = cos(flyYaw), sy = sin(flyYaw);
q = vec3(q.x * cy + q.z * sy, q.y, -q.x * sy + q.z * cy);
vec3 home = aHome.xyz;
home.x += sign(home.x) * uFlyAt.y;
if (uFlyAt.z > 0.5) home.z = uFlyAt.x + mod(home.z - uFlyAt.x + ${SPAN / 2}.0, ${SPAN}.0) - ${SPAN / 2}.0;
vec3 flyC = home + flyP + vec3(uFlyWind.x, 0.0, uFlyWind.y) * 0.35;
// One that strays right up to the lens would fill the picture: it is gone before that.
q *= smoothstep(0.7, 1.6, distance((modelMatrix * vec4(flyC, 1.0)).xyz, cameraPosition));
vec3 transformed = flyC + q;
vTint = aTint;
vEdge = aEdge;
`;

export class Butterflies {
  readonly mesh: THREE.Mesh;
  private readonly geo: THREE.InstancedBufferGeometry;
  private readonly t = { value: 0 };
  private readonly at = { value: new THREE.Vector3() };
  private readonly lean = { value: new THREE.Vector2() };
  private readonly span = { value: 1 };

  constructor() {
    // One wing pair: a broad fore wing and a rounder hind wing each side, dark at the rim.
    const outline: Array<[number, number]> = [[0, -0.03], [0.07, -0.105], [0.135, -0.1], [0.13, -0.03], [0.09, 0.005], [0.105, 0.06], [0.06, 0.1], [0, 0.03]];
    const pos: number[] = [];
    const edge: number[] = [];
    for (const s of [-1, 1]) for (let i = 0; i < outline.length - 1; i++) {
      const [ax, az] = outline[i]!;
      const [bx, bz] = outline[i + 1]!;
      pos.push(s * 0.004, 0, -0.005, s * ax, 0, az, s * bx, 0, bz);
      edge.push(0, ax > 0 ? 1 : 0.3, bx > 0 ? 1 : 0.3);
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1));
    let s = 777;
    const rnd = (): number => ((s = (s * 16807) % 2147483647) / 2147483647);
    const home = new Float32Array(BUTTERFLIES * 4);
    const tint = new Float32Array(BUTTERFLIES * 3);
    const c = new THREE.Color();
    for (let i = 0; i < BUTTERFLIES; i++) {
      home.set([(i % 2 ? 1 : -1) * (0.8 + rnd() * 6), 0, rnd() * SPAN, rnd()], i * 4);
      c.set(COLOURS[Math.floor(rnd() * COLOURS.length)]!).toArray(tint, i * 3);
    }
    g.setAttribute('aHome', new THREE.InstancedBufferAttribute(home, 4));
    g.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
    g.instanceCount = 0;
    this.geo = g;
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uFlyT = this.t;
      shader.uniforms.uFlyAt = this.at;
      shader.uniforms.uFlyWind = this.lean;
      shader.uniforms.uFlySize = this.span;
      shader.vertexShader = PARS + shader.vertexShader.replace('#include <begin_vertex>', MOVE);
      // Thin wings let the light through, so they glow a little against it.
      shader.fragmentShader = `varying vec3 vTint;\nvarying float vEdge;\n${shader.fragmentShader}`
        .replace('#include <color_fragment>', 'diffuseColor.rgb = mix(vTint, vec3(0.03, 0.02, 0.03), smoothstep(0.78, 0.92, vEdge));')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.22;');
    };
    mat.customProgramCacheKey = () => 'butterflies2';
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.userData.backdrop = true;
  }

  /** How big they are: 1 along the road, where they go by in a blink; near life size beside people. */
  set size(k: number) {
    this.span.value = k;
  }

  /** How many fly (0 hides them). */
  setCount(n: number): void {
    this.geo.instanceCount = Math.max(0, Math.min(BUTTERFLIES, Math.round(n)));
    this.mesh.visible = this.geo.instanceCount > 0;
  }

  get count(): number {
    return this.geo.instanceCount;
  }

  /** Scatters them over a place on foot or in a scene, instead of along a road. */
  scatter(spots: ReadonlyArray<readonly [x: number, z: number]>): void {
    const h = this.geo.getAttribute('aHome') as THREE.InstancedBufferAttribute;
    for (let i = 0; i < BUTTERFLIES; i++) {
      const [x, z] = spots[i % spots.length]!;
      h.setXYZ(i, x + Math.sin(i * 2.4) * 0.8, 0, z + Math.cos(i * 3.7) * 0.8);
    }
    h.needsUpdate = true;
    this.at.value.set(0, 0, 0);
  }

  /** `road`: the camera's z and the clear width each side, or null where they were scattered. */
  update(time: number, road: { z: number; half: number } | null): void {
    this.t.value = time;
    if (road) this.at.value.set(road.z, road.half, 1);
    const w = wind.uWind.value as THREE.Vector4 | THREE.Vector3;
    this.lean.value.set(w.x * w.z, w.y * w.z);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geo.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
