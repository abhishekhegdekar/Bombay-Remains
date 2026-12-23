import * as THREE from 'three';

/**
 * Keeps the road around the ride in view under anything overhead: rail bridges, gantries, arches,
 * station canopies, branches. The driving camera sits high behind the ride, so a deck at 6 m comes
 * between it and the road for the whole time the ride passes under, hiding obstacles and crashes.
 *
 * Each pixel above the ride's roof is followed along the camera's line of sight down to the ground.
 * If it lands on the play area (the road from just behind the ride to some way ahead), the pixel is
 * cut away, with a dithered edge so the structure fades in and out instead of popping. Walls and
 * everything at road level are left alone, and shadows still fall, since the shadow pass draws
 * with its own material.
 */
export const seeThrough = {
  /** Play area on the ground: centre x, half width, nearest z (behind the ride), furthest z (ahead). */
  box: { value: new THREE.Vector4(0, 6, 6, -30) },
  /** 0 off (menu, garage, photo mode), 1 on. */
  on: { value: 0 },
};

/** Height above the ground under which nothing is cut: the tallest rides stand below it. */
const ROOF = 3.0;

function inject(shader: THREE.WebGLProgramParametersWithUniforms, leaves: boolean): void {
  shader.uniforms.uSeeBox = seeThrough.box;
  shader.uniforms.uSeeOn = seeThrough.on;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vSeeW;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvSeeW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vSeeW;\nuniform vec4 uSeeBox;\nuniform float uSeeOn;')
    .replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
      // Only things that stand over the road itself (not the footpath trees and lamps beside it)
      // and, on the world's material, not leaves: a canopy that overhangs the kerb stays whole.
      if (uSeeOn > 0.5 && vSeeW.y > ${ROOF.toFixed(1)} && vSeeW.y < cameraPosition.y - 0.5 && abs(vSeeW.x - uSeeBox.x) < uSeeBox.y + 1.0${leaves ? ' && vSway <= 0.01' : ''}) {
        // Where the line from the camera through this pixel meets the ground.
        vec3 g = cameraPosition + (vSeeW - cameraPosition) * (cameraPosition.y / (cameraPosition.y - vSeeW.y));
        float dx = abs(g.x - uSeeBox.x) - uSeeBox.y;
        float dz = max(g.z - uSeeBox.z, uSeeBox.w - g.z);
        float out_ = max(dx, dz);
        // Fully cut inside, fading out over 2 m past the edge, and in over the first half metre up.
        float cut = (1.0 - smoothstep(0.0, 2.0, out_)) * smoothstep(${ROOF.toFixed(1)}, ${(ROOF + 0.5).toFixed(1)}, vSeeW.y);
        // Interleaved gradient noise: a fine, even dither that reads as a fade.
        float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        if (cut > n) discard;
      }`,
    );
}

/**
 * Lets a world material be seen through over the road; keeps any onBeforeCompile it already has.
 * `leaves`: the material carries the wind's vSway (the street blocks), and leaves are never cut.
 */
export function addSeeThrough(mat: THREE.Material, leaves = false): void {
  const prev = mat.onBeforeCompile.bind(mat);
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    inject(shader, leaves);
  };
  mat.customProgramCacheKey = () => `${prevKey()}-see`;
}

/**
 * On foot: anything high up (a tree's crown) that comes between the camera and Raj thins out in a
 * soft round window about him, so he is never lost under a tree.
 * So does whatever stands close behind his shoulder in the low view, such as a trunk.
 */
export const heroWindow = { value: new THREE.Vector3(0, 1, 0) };

export function addHeroWindow(mat: THREE.Material): void {
  const prev = mat.onBeforeCompile.bind(mat);
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    shader.uniforms.uHero = heroWindow;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHeroW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvHeroW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHeroW;\nuniform vec3 uHero;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      // Heights above the floor he stands on (uHero is 1 m up from it).
      float up = vHeroW.y - uHero.y + 1.0;
      if (up > 0.3) {
        vec3 line = uHero - cameraPosition;
        float along = dot(vHeroW - cameraPosition, line) / dot(line, line);
        if (along > 0.0 && along < 0.97) {
          float off = length(vHeroW - cameraPosition - line * along);
          float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          // Overhead: a wide window. Behind his shoulder (a trunk, a post): a narrow one.
          float over = (1.0 - smoothstep(0.9, 1.7, off / (0.2 + 0.8 * along))) * smoothstep(2.1, 2.5, up);
          // (Both narrow towards the camera: what is beside the line of sight hides nothing of him.)
          float behind = (1.0 - smoothstep(0.55, 0.85, off / (0.15 + 0.95 * along))) * (1.0 - smoothstep(0.72, 0.86, along));
          // (A trace of it would only pepper a wall with specks.)
          if (max(over, behind) > 0.12 + 0.88 * n) discard;
        }
      }`);
  };
  mat.customProgramCacheKey = () => `${prevKey()}-hero5`;
}
