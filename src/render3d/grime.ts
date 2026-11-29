import type * as THREE from 'three';

/**
 * Procedural surface texture for the flat-coloured low-poly world, with no image textures:
 * soft blotches and fine grain from 3D value noise in world space, plus dirt that gathers at the
 * foot of walls. Costs a few noise lookups per pixel and no texture memory.
 */
const NOISE = /* glsl */ `
varying vec3 vGrimePos;
varying vec3 vGrimeN;
uniform float uGrime;
float gHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float gNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(gHash(i), gHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(gHash(i + vec3(0.0, 1.0, 0.0)), gHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(gHash(i + vec3(0.0, 0.0, 1.0)), gHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(gHash(i + vec3(0.0, 1.0, 1.0)), gHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
    f.z);
}
`;

/** Adds the grime to a shader in an onBeforeCompile hook (can be chained after other edits). */
export function grimeShader(shader: THREE.WebGLProgramParametersWithUniforms, strength: number): void {
  shader.uniforms.uGrime = { value: strength };
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vGrimePos;\nvarying vec3 vGrimeN;')
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vGrimePos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vGrimeN = normalize(mat3(modelMatrix) * objectNormal);`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${NOISE}`)
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      {
        float gn = gNoise(vGrimePos * 0.55) * 0.55 + gNoise(vGrimePos * 2.7) * 0.3 + gNoise(vGrimePos * 9.0) * 0.15;
        diffuseColor.rgb *= mix(1.0, 0.8 + 0.4 * gn, uGrime);
        float wall = 1.0 - abs(vGrimeN.y);
        float foot = 1.0 - smoothstep(0.0, 0.7, vGrimePos.y);
        diffuseColor.rgb *= 1.0 - uGrime * 0.35 * wall * foot;
      }`,
    );
}

/** Gives a material the grime; keeps any onBeforeCompile it already has. */
export function addGrime(mat: THREE.Material, strength = 1): void {
  const prev = mat.onBeforeCompile.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    grimeShader(shader, strength);
  };
  mat.customProgramCacheKey = () => `grime-${strength}-${mat.uuid}`;
}
