import * as THREE from 'three';
import { BEND_PARS, bendUniform } from './bend';
import { wind, WIND_GLSL } from './wind';

/**
 * Floating motes of light over the verges: golden pollen by day, slow fireflies at night.
 * One draw call of points. Every mote's drift and twinkle runs in the vertex shader, so the CPU
 * only moves a single uniform per frame; the motes wrap around the camera as the road scrolls.
 */
export const MOTES_HIGH = 150;
export const MOTES_MEDIUM = 80;
const SPAN_Z = 48;

export class LightMotes {
  readonly points: THREE.Points;
  private readonly mat: THREE.ShaderMaterial;
  private count = 0;

  constructor(scene: THREE.Scene) {
    const n = MOTES_HIGH;
    const base = new Float32Array(n * 3);
    const seed = new Float32Array(n);
    let s = 12345;
    const rnd = (): number => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      // x is stored as distance beyond the kerb; the shader adds the road's half width.
      base[i * 3] = side * (0.4 + Math.pow(rnd(), 1.4) * 13);
      base[i * 3 + 1] = 0.3 + rnd() * 4.5;
      base[i * 3 + 2] = rnd() * SPAN_Z;
      seed[i] = rnd();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(base, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    // The points move in the shader; keep them from being culled by a stale bounding sphere.
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uCenterZ: { value: 0 },
        uHalf: { value: 4.5 },
        uScale: { value: 300 },
        uColA: { value: new THREE.Color('#ffe7a0') },
        uColB: { value: new THREE.Color('#fff4d0') },
        uOpacity: { value: 0.5 },
        uSize: { value: 0.16 },
        uFar: { value: 80 },
        uWind: wind.uWind,
        uWindT: wind.uWindT,
        brB: bendUniform,
      },
      vertexShader: /* glsl */ `
        attribute float seed;
        uniform float uTime, uCenterZ, uHalf, uScale, uSize, uFar;
        varying float vAlpha;
        varying float vMix;
        ${WIND_GLSL}
        ${BEND_PARS}
        void main() {
          vec3 p = position;
          p.x += sign(p.x) * uHalf;
          float t = uTime * (0.6 + seed * 0.5);
          p.x += sin(t * 0.7 + seed * 40.0) * 0.6;
          p.y += sin(t * 0.5 + seed * 17.0) * 0.5 + fract(uTime * 0.03 + seed) * 1.2;
          p.z += cos(t * 0.6 + seed * 23.0) * 0.6;
          // Carried by the shared wind: along the road the motes drift with it for good (the wrap
          // below brings them round again); across it they lean downwind as the gusts pass and
          // settle back, so they stay over the verges.
          float g = brGust(vec3(p.x, 0.0, p.z + uCenterZ)) * uWind.z;
          p.z += uWind.y * uWind.z * uWindT * (0.5 + seed * 0.4);
          p.x += uWind.x * g * (0.6 + 0.6 * sin(uWindT * 0.3 + seed * 9.0));
          // Wrap along the road so the field of motes always surrounds the camera.
          p.z = uCenterZ + mod(p.z - uCenterZ + ${SPAN_Z / 2}.0, ${SPAN_Z}.0) - ${SPAN_Z / 2}.0;
          vec4 mv = viewMatrix * vec4(brBend((modelMatrix * vec4(p, 1.0)).xyz), 1.0);
          float twinkle = 0.55 + 0.45 * sin(uTime * (1.5 + seed * 2.5) + seed * 60.0);
          float edge = 1.0 - smoothstep(${SPAN_Z / 2 - 6}.0, ${SPAN_Z / 2}.0, abs(p.z - uCenterZ));
          float dist = 1.0 - smoothstep(uFar * 0.6, uFar, -mv.z);
          vAlpha = twinkle * edge * dist;
          vMix = seed;
          gl_PointSize = uSize * uScale / max(-mv.z, 0.5);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColA, uColB;
        uniform float uOpacity;
        varying float vAlpha;
        varying float vMix;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float r = length(d) * 2.0;
          float a = smoothstep(1.0, 0.0, r);
          a = a * a * (0.6 + 0.4 * smoothstep(0.35, 0.0, r));
          gl_FragColor = vec4(mix(uColA, uColB, step(0.5, vMix)) * a * vAlpha * uOpacity, 1.0);
        }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    scene.add(this.points);
    this.setCount(0);
  }

  /** How many motes draw (0 hides them). */
  setCount(n: number): void {
    this.count = Math.max(0, Math.min(MOTES_HIGH, n));
    this.points.geometry.setDrawRange(0, this.count);
    this.points.visible = this.count > 0;
  }

  get visibleCount(): number {
    return this.points.visible ? this.count : 0;
  }

  /** Night gives slow cyan and amber fireflies; day gives faint golden pollen. */
  setMood(night: boolean, wet: boolean): void {
    const u = this.mat.uniforms;
    if (night) {
      (u.uColA!.value as THREE.Color).set('#7ff0d8');
      (u.uColB!.value as THREE.Color).set('#ffd27a');
      u.uOpacity!.value = wet ? 0.6 : 0.95;
      u.uSize!.value = 0.3;
    } else {
      (u.uColA!.value as THREE.Color).set('#fff0b8');
      (u.uColB!.value as THREE.Color).set('#ffffff');
      u.uOpacity!.value = wet ? 0.18 : 0.38;
      u.uSize!.value = 0.17;
    }
  }

  update(time: number, centerZ: number, roadHalf: number, viewportH: number, fov: number, far: number): void {
    const u = this.mat.uniforms;
    u.uTime!.value = time;
    u.uCenterZ!.value = centerZ;
    u.uHalf!.value = roadHalf;
    // Pixels per metre at distance 1.
    u.uScale!.value = viewportH / (2 * Math.tan((fov * Math.PI) / 360));
    u.uFar!.value = far;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.mat.dispose();
  }
}
