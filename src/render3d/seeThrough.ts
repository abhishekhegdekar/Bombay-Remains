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

/**
 * What the ride leaves behind: in the low views the camera follows close to the road, and would go
 * through a bus or a lorry as it falls back. x: the camera's x; y: the ride's z; z: 1 when on.
 */
export const passing = { value: new THREE.Vector3(0, 0, 0) };

/** Fades a whole vehicle out, by where its middle is, once it is beside the camera's path and level with the ride. */
export function addPassing(mat: THREE.Material): void {
  const prev = mat.onBeforeCompile.bind(mat);
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    shader.uniforms.uPassing = passing;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uPassing;\nvarying float vPassed;')
      .replace('#include <project_vertex>', `#include <project_vertex>
      vPassed = uPassing.z * smoothstep(-1.5, 1.6, modelMatrix[3].z - uPassing.y) * (1.0 - smoothstep(2.2, 3.0, abs(modelMatrix[3].x - uPassing.x)));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vPassed;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (vPassed > 0.0 && vPassed >= fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;`);
  };
  mat.customProgramCacheKey = () => `${prevKey()}-pass`;
}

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

/**
 * At night Raj carries a little light of his own: his torch throws its beam ahead and leaves him
 * black in the views from above. This warms him, and the ground within a few steps, just enough to
 * read. Black by day. Worked out in the materials, so it costs no light.
 */
export const heroGlow = { value: new THREE.Color(0) };

/** At night a thin cool edge on everybody, near or far, so the dead stand out from the ground. Black by day. */
export const nightRim = { value: new THREE.Color(0) };

/** Sheru as Little Wolf: where he is, and (w) how brightly it falls on what is round him. */
export const wolfGlow = { value: new THREE.Vector4(0, 0, 0, 0) };

/** Where the pixel is in the world, and Raj: once per material, whichever of the two asks first. */
function heroPars(shader: THREE.WebGLProgramParametersWithUniforms): void {
  if (shader.uniforms.uHero) return;
  shader.uniforms.uHero = heroWindow;
  shader.uniforms.uHeroGlow = heroGlow;
  shader.uniforms.uWolf = wolfGlow;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vHeroW;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvHeroW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vHeroW;\nuniform vec3 uHero;\nuniform vec3 uHeroGlow;\nuniform vec4 uWolf;')
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      {
        float far = length((vHeroW - uHero) * vec3(1.0, 0.8, 1.0));
        reflectedLight.directDiffuse += diffuseColor.rgb * uHeroGlow * (1.0 - smoothstep(0.2, 3.2, far)) * (0.55 + 0.45 * max(normal.z, 0.0));
        if (uWolf.w > 0.0) {
          float off = length(vHeroW - uWolf.xyz);
          float lit = uWolf.w * (1.0 - smoothstep(0.0, 7.0, off));
          reflectedLight.directDiffuse += (diffuseColor.rgb * 1.7 + 0.03) * vec3(1.0, 0.66, 0.24) * lit * lit;
        }
      }`);
}

/** The glow alone, for people and what they carry. */
export function addHeroGlow(mat: THREE.Material): void {
  const prev = mat.onBeforeCompile.bind(mat);
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    heroPars(shader);
    shader.uniforms.uNightRim = nightRim;
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uNightRim;');
    // And a rim of light round his own edges: he wears dark clothes on dark ground.
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `{
        float rim = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
        outgoingLight += uHeroGlow * rim * rim * 0.6 * (1.0 - smoothstep(0.75, 1.15, length(vHeroW - uHero)));
        outgoingLight += uNightRim * (rim * rim + 0.16) * (0.35 + diffuseColor.rgb);
      }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `${prevKey()}-glow4`;
}

export function addHeroWindow(mat: THREE.Material): void {
  const prev = mat.onBeforeCompile.bind(mat);
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    heroPars(shader);
    shader.fragmentShader = shader.fragmentShader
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
          float over = (1.0 - smoothstep(1.5, 2.6, off / (0.2 + 0.8 * along))) * smoothstep(1.9, 2.3, up);
          // (Both narrow towards the camera: what is beside the line of sight hides nothing of him.)
          float behind = (1.0 - smoothstep(0.6, 0.95, off / (0.15 + 0.95 * along))) * (1.0 - smoothstep(0.84, 0.94, along));
          // (A trace of it would only pepper a wall with specks.)
          if (max(over, behind) > 0.12 + 0.88 * n) discard;
        }
      }`);
  };
  mat.customProgramCacheKey = () => `${prevKey()}-hero8`;
}
