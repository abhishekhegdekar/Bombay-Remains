import * as THREE from 'three';
import { BEND_PARS, bendUniform } from './bend';

/**
 * Many soft round particles in one draw call: dust, sparks, smoke and exhaust.
 * Each particle has a position, colour, size (metres) and opacity; the shader turns each point
 * into a soft disc sized in world space, and fogs it like everything else.
 * Replaces one sprite (and one draw call) per particle.
 */
const VERT = /* glsl */ `
attribute float size;
attribute float alpha;
attribute vec3 tint;
uniform float uScale;
varying float vAlpha;
varying vec3 vTint;
#include <fog_pars_vertex>
${BEND_PARS}
void main() {
  vAlpha = alpha;
  vTint = tint;
  vec4 mvPosition = viewMatrix * vec4(brBend((modelMatrix * vec4(position, 1.0)).xyz), 1.0);
  // What drifts right past the lens thins out before it can hang there as a disc.
  vAlpha *= smoothstep(0.5, 4.5, -mvPosition.z);
  gl_PointSize = alpha > 0.0 ? size * uScale / max(0.1, -mvPosition.z) : 0.0;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAG = /* glsl */ `
varying float vAlpha;
varying vec3 vTint;
#include <fog_pars_fragment>
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = dot(c, c) * 4.0;
  if (d > 1.0) discard;
  #ifdef SOFT
    // Smoke: thins out all the way from its middle, so overlapping puffs never show a rim.
    float a = vAlpha * pow(1.0 - d, 1.7);
  #else
    float a = vAlpha * pow(1.0 - d, 1.25);
  #endif
  gl_FragColor = vec4(vTint, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

export class ParticleCloud {
  readonly points: THREE.Points;
  private readonly pos: Float32Array;
  private readonly tint: Float32Array;
  private readonly size: Float32Array;
  private readonly alpha: Float32Array;
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.ShaderMaterial;
  private readonly c = new THREE.Color();

  /** `soft` particles fade from the middle out (smoke seen close to); the others are small discs (dust, sparks). */
  constructor(readonly count: number, soft = false) {
    this.pos = new Float32Array(count * 3);
    this.tint = new Float32Array(count * 3);
    this.size = new Float32Array(count);
    this.alpha = new Float32Array(count);
    this.geo = new THREE.BufferGeometry();
    const dyn = (a: Float32Array, n: number): THREE.BufferAttribute => new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', dyn(this.pos, 3));
    this.geo.setAttribute('tint', dyn(this.tint, 3));
    this.geo.setAttribute('size', dyn(this.size, 1));
    this.geo.setAttribute('alpha', dyn(this.alpha, 1));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      defines: soft ? { SOFT: '' } : {},
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uScale: { value: 400 }, brB: bendUniform }]),
      transparent: true,
      depthWrite: false,
      fog: true,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    // Particles go everywhere along the road; the bounds would need updating every frame.
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
  }

  /** Sets particle `i`. An alpha of 0 hides it. */
  set(i: number, x: number, y: number, z: number, colour: string, size: number, alpha: number): void {
    const k = i * 3;
    this.pos[k] = x;
    this.pos[k + 1] = y;
    this.pos[k + 2] = z;
    this.c.set(colour);
    this.tint[k] = this.c.r;
    this.tint[k + 1] = this.c.g;
    this.tint[k + 2] = this.c.b;
    this.size[i] = size;
    this.alpha[i] = alpha;
  }

  hide(i: number): void {
    this.alpha[i] = 0;
  }

  /** Uploads this frame's particles. `camera` and the canvas height size the points. */
  commit(camera: THREE.PerspectiveCamera, heightPx: number): void {
    this.mat.uniforms.uScale!.value = heightPx / (2 * Math.tan((camera.fov * Math.PI) / 360));
    for (const name of ['position', 'tint', 'size', 'alpha']) (this.geo.getAttribute(name) as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}
