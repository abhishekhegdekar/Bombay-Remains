import type * as THREE from 'three';

/**
 * Street lamps where the power is failing. Every lamp head, its halo and the pool of light under
 * it carry the lamp's own seed (0..1, in the geometry's `sway` attribute, which the glow and pool
 * materials don't otherwise use), so the three dim and stutter together. How many lamps misbehave
 * is one uniform per drive: none on a normal night, a stray buzzing tube in the city, and on the
 * outbreak roads a third of them dead and more stuttering as the grid browns out.
 *
 * It all runs in the vertex shader of the two materials that were drawing the lamps anyway, so it
 * costs no draw call and no CPU per lamp.
 */

/** Share of lamps that fail, by kind of road: a lamp with seed below this flickers, below a third of it is dead. */
export const LAMP_FAIL = { normal: 0.06, outbreak: 0.5 } as const;

/** Shared by every lamp material: how many fail, and the clock. */
export const lampUniforms = {
  uLampFail: { value: 0 },
  uLampT: { value: 0 },
  /** How wet the road is (0 dry, 1 pouring): the strength of lamp streaks on the asphalt. */
  uWet: { value: 0 },
};

/** How strongly lamps streak on the road, by weather. */
export function wetness(weather: string): number {
  return weather === 'rain' ? 1 : weather === 'wet' ? 0.85 : weather === 'drizzle' ? 0.65 : 0;
}

/**
 * The same stutter as the shader, for tests and the CPU: 1 = steady, 0 = out. A failing lamp
 * mostly burns, drops out in short bursts and hums a little; a dead one only glows faintly.
 */
export function lampLevel(seed: number, fail: number, t: number): number {
  if (seed <= 0 || seed >= fail) return 1;
  if (seed < fail / 3) return 0.06;
  const n = Math.sin(t * 7.3 + seed * 91) + 0.6 * Math.sin(t * 17.1 + seed * 37) + 1.2 * Math.sin(t * 1.3 + seed * 13);
  const on = n > -1.5 ? 1 : 0.1;
  return on * (0.86 + 0.14 * Math.sin(t * 50 + seed * 300));
}

/** A lamp's streak as it is built, metres: across and along the road, centred on the lamp's foot. */
export const STREAK = { w: 0.9, len: 12 } as const;

const VERT = /* glsl */ `
attribute float sway;
uniform float uLampFail;
uniform float uLampT;
uniform float uWet;
varying float vLamp;
varying float vWetA;
`;

const LEVEL = /* glsl */ `
  vLamp = 1.0;
  // 2 + seed marks a lamp's streak on the wet road: as strong as the road is wet. Strength goes in
  // alpha, since colour is tone-mapped before it is added and can't go past white.
  float brSeed = sway >= 2.0 ? sway - 2.0 : sway;
  vWetA = sway >= 2.0 ? uWet * 2.4 : 1.0;
  if (sway >= 2.0) {
    // The streak lies between the lamp's foot and whoever is looking, wherever they stand, as a
    // reflection does: upright on the screen, under its lamp. (Built as a quad along the road.)
    vec2 brAt = vec2(uv.x - 0.5, 0.5 - uv.y);
    vec3 brFoot = (modelMatrix * vec4(transformed.x - brAt.x * ${STREAK.w.toFixed(1)}, transformed.y, transformed.z - brAt.y * ${STREAK.len.toFixed(1)}, 1.0)).xyz;
    vec2 brTo = cameraPosition.xz - brFoot.xz;
    float brD = max(length(brTo), 0.01);
    brTo /= brD;
    float brLen = clamp(brD * 0.45, 3.0, 16.0);
    transformed.x += brTo.x * (brD * 0.5 + brAt.y * brLen) - brTo.y * brAt.x * ${STREAK.w.toFixed(1)} - brAt.x * ${STREAK.w.toFixed(1)};
    transformed.z += brTo.y * (brD * 0.5 + brAt.y * brLen) + brTo.x * brAt.x * ${STREAK.w.toFixed(1)} - brAt.y * ${STREAK.len.toFixed(1)};
  }
  if (brSeed > 0.0 && brSeed < uLampFail) {
    if (brSeed < uLampFail / 3.0) vLamp *= 0.06;
    else {
      float n = sin(uLampT * 7.3 + brSeed * 91.0) + 0.6 * sin(uLampT * 17.1 + brSeed * 37.0) + 1.2 * sin(uLampT * 1.3 + brSeed * 13.0);
      vLamp *= (n > -1.5 ? 1.0 : 0.1) * (0.86 + 0.14 * sin(uLampT * 50.0 + brSeed * 300.0));
    }
  }
`;

/** Makes a vertex-coloured glow material dim its lamps as they fail. Keeps any patch it already has. */
export function addLampFlicker(mat: THREE.Material): void {
  const prev = mat.onBeforeCompile.bind(mat);
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    shader.uniforms.uLampFail = lampUniforms.uLampFail;
    shader.uniforms.uLampT = lampUniforms.uLampT;
    shader.uniforms.uWet = lampUniforms.uWet;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${LEVEL}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLamp;\nvarying float vWetA;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= vLamp;\n  diffuseColor.a = min(1.0, diffuseColor.a * vWetA);');
  };
  mat.customProgramCacheKey = () => `${prevKey()}-lamp2`;
}
