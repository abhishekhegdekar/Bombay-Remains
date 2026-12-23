import * as THREE from 'three';
import { Rng } from '../core/rng';

/** Sparks from a wheel on a wire: where it runs, and how hard (0 for none). One draw, nothing moved but numbers. */
export function hiss(): { mesh: THREE.Points; update(t: number, at: THREE.Vector3, k: number): void } {
  const rng = new Rng(77);
  const n = 40;
  const seed = new Float32Array(n * 4);
  for (let i = 0; i < seed.length; i++) seed[i] = rng.next();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
  const u = { uT: { value: 0 }, uAt: { value: new THREE.Vector3() }, uK: { value: 0 } };
  const mesh = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    // Light laid on light; the picture's alpha is left alone, for it says what is sky.
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    uniforms: u,
    vertexShader: /* glsl */ `
attribute vec4 seed; uniform float uT; uniform vec3 uAt; uniform float uK; varying float vA;
void main() {
  float life = 0.45 + 0.4 * seed.w;
  float a = fract(uT / life + seed.x) * life;
  vec3 p = uAt + vec3((seed.y - 0.5) * 1.6, 0.5 * seed.z, (seed.x - 0.5) * 2.4) * a - vec3(0.0, 4.9 * a * a, 0.0);
  vA = (1.0 - a / life) * step(seed.z, uK);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = vA > 0.0 ? clamp(26.0 / -mv.z, 1.5, 9.0) : 0.0;
}`,
    fragmentShader: `varying float vA;
void main() { float r = length(gl_PointCoord - 0.5) * 2.0; if (vA <= 0.0 || r > 1.0) discard; gl_FragColor = vec4(vec3(1.0, 0.72, 0.3) * (1.0 - r * r) * vA * 1.6, 1.0); }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  mesh.userData.backdrop = mesh.userData.ownsMaterial = true;
  return {
    mesh,
    update(t, at, k) {
      u.uT.value = t;
      u.uAt.value.copy(at);
      u.uK.value = k;
    },
  };
}
