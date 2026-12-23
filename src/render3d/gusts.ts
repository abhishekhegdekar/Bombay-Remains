import * as THREE from 'three';
import { Rng } from '../core/rng';

/** Thin lines of blown dust across the view while a gust passes. */
export function gustLines(): { mesh: THREE.Mesh; now: { value: number }; k: { value: number } } {
  const [now, k] = [{ value: 0 }, { value: 0 }];
  const pos: number[] = [];
  const seed: number[] = [];
  const rng = new Rng(19);
  for (let i = 0; i < 46; i++) {
    const s = [rng.range(-1, 1), rng.range(-1, 1), rng.next(), rng.range(0.5, 1)];
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) {
      pos.push(a, b, 0);
      seed.push(...s);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 4));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: now, uK: k },
    vertexShader: /* glsl */ `
attribute vec4 seed; uniform float uTime; varying float vU; varying float vA;
void main() {
  float run = fract(uTime * (0.7 + seed.z * 0.6) + seed.z * 13.0);
  vec3 p = vec3((run * 2.4 - 1.2) * 11.0, seed.y * 4.6 + sin(run * 7.0 + seed.z * 20.0) * 0.35, 4.0 + seed.w * 7.0);
  p.x += position.x * (0.55 + seed.w * 0.7);
  p.y += position.y * 0.012;
  vU = position.x;
  vA = sin(run * 3.14159);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`,
    fragmentShader: `uniform float uK; varying float vU; varying float vA;
void main() { gl_FragColor = vec4(vec3(1.0, 0.96, 0.9), (1.0 - vU * vU) * vA * 0.5 * uK); if (gl_FragColor.a < 0.004) discard; }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  return { mesh, now, k };
}
