import * as THREE from 'three';
import { BEND_PARS, bendUniform } from './bend';

/**
 * Fire: each a flame that licks and breaks up, drawn on a card that turns to the camera about its
 * upright axis. All the fires of a scene (or of a stretch of road) are one draw call, with no texture.
 */
const VERT = /* glsl */ `
attribute vec4 aFire;   // x, y (of its foot), z, height
varying vec2 vUv;
varying float vSeed;
#include <fog_pars_vertex>
${BEND_PARS}
void main() {
  vUv = vec2(position.x, position.y);
  vSeed = fract(aFire.x * 0.37 + aFire.z * 0.71) * 40.0;
  vec3 to = cameraPosition - brBend((modelMatrix * vec4(aFire.xyz, 1.0)).xyz);
  vec2 side = normalize(vec2(to.z, -to.x) + 1e-5);
  vec3 at = brBend((modelMatrix * vec4(aFire.xyz, 1.0)).xyz) + vec3(side.x, 0.0, side.y) * position.x * aFire.w * 0.42;
  // From above, the card leans back so the flame is never seen as a line.
  float over = clamp(to.y / max(length(to), 1e-3), 0.0, 1.0);
  vec2 back = -normalize(to.xz + 1e-5) * over * 0.55;
  at += vec3(back.x, 1.0 - over * 0.25, back.y) * position.y * aFire.w;
  vec4 mvPosition = viewMatrix * vec4(at, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying float vSeed;
#include <fog_pars_fragment>
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float t = uTime + vSeed;
  vec2 p = vUv;
  // The whole flame bends one way and back; its edges tear upward.
  float slow = vn(vec2(vSeed, p.y * 1.1 - t * 1.1)) - 0.5;
  float n1 = vn(vec2(p.x * 2.6 + vSeed, p.y * 2.4 - t * 2.3));
  float n2 = vn(vec2(p.x * 6.0 - vSeed, p.y * 5.0 - t * 4.1));
  p.x += slow * p.y * 0.9 + (n2 - 0.5) * 0.16 * p.y;
  float tall = 0.78 + 0.22 * vn(vec2(t * 1.7, vSeed));
  float y = p.y / tall;
  float width = 0.74 * pow(max(1.0 - y, 0.0), 0.72) * (0.72 + 0.5 * smoothstep(0.0, 0.22, y));
  float body = 1.0 - abs(p.x) / max(width, 1e-3);
  float f = body * 1.15 - (1.0 - n1) * (0.25 + y * 0.95) - (1.0 - n2) * 0.22 * y;
  float a = smoothstep(0.0, 0.3, f) * smoothstep(0.0, 0.05, p.y);
  if (a < 0.01) discard;
  // Red at the torn edges, orange through the body, pale yellow low in the heart of it.
  float heat = clamp(f * 1.25 + (0.45 - y) * 0.55, 0.0, 1.0);
  vec3 col = mix(vec3(0.72, 0.13, 0.03), vec3(1.0, 0.45, 0.08), smoothstep(0.02, 0.38, heat));
  col = mix(col, vec3(1.0, 0.83, 0.42), smoothstep(0.42, 0.85, heat));
  col = mix(col, vec3(1.0, 0.96, 0.78), smoothstep(0.85, 1.0, heat));
  #ifdef USE_FOG
    a *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  gl_FragColor = vec4(col * a, a * 0.72);
}
`;

export class FireLayer {
  private readonly at: number[] = [];
  private mat: THREE.ShaderMaterial | null = null;
  mesh: THREE.Mesh | null = null;

  /** A fire standing at (x, y, z), `h` metres to the tips of its flames. */
  add(x: number, y: number, z: number, h: number): void {
    this.at.push(x, y, z, h);
  }

  /** A bigger or a rougher fire: a tall flame with smaller ones crowding round its foot. */
  blaze(x: number, y: number, z: number, h: number, spread: number): void {
    this.add(x, y, z, h);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1 + x;
      this.add(x + Math.cos(a) * spread, y, z + Math.sin(a) * spread, h * (0.58 + (i % 2) * 0.14));
    }
  }

  /** `room`: how many fires it must be able to hold, for a layer that is filled again as it goes (see refill). */
  build(room = 0): THREE.Mesh | null {
    const n = this.at.length / 4;
    if (!n && !room) return null;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    const spots = new Float32Array(Math.max(n, room) * 4);
    spots.set(this.at);
    const held = new THREE.InstancedBufferAttribute(spots, 4);
    if (room) held.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aFire', held);
    g.instanceCount = n;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true,
      // Adds its light and hides a little of what is behind, so a flame shows by day too. The
      // picture's own alpha is left alone: the light rays read the sky from it.
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: { value: 0 }, brB: bendUniform },
    });
    const m = new THREE.Mesh(g, this.mat);
    m.frustumCulled = false;
    m.renderOrder = 4;
    m.userData.ownsMaterial = m.userData.backdrop = m.userData.noCast = true;
    this.mesh = m;
    return m;
  }

  /** Fires that come and go: call `put` for each one burning now. */
  refill(each: (put: (x: number, y: number, z: number, h: number) => void) => void): void {
    const g = this.mesh?.geometry as THREE.InstancedBufferGeometry | undefined;
    if (!g) return;
    const held = g.getAttribute('aFire') as THREE.InstancedBufferAttribute;
    let n = 0;
    each((x, y, z, h) => {
      if (n < held.count) held.setXYZW(n++, x, y, z, h);
    });
    g.instanceCount = n;
    this.mesh!.visible = n > 0;
    held.needsUpdate = true;
  }

  update(time: number): void {
    if (this.mat) this.mat.uniforms.uTime!.value = time;
  }

  dispose(): void {
    this.mesh?.geometry.dispose();
    this.mat?.dispose();
    this.mesh = this.mat = null;
    this.at.length = 0;
  }
}
