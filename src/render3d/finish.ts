import * as THREE from 'three';

/**
 * Finishes for the player's ride: see-through window glass that catches the sky and the street
 * lights, and road dirt that builds up on the paint as a drive goes on.
 */

const GLASS_VERT = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vColour;
#include <fog_pars_vertex>
void main() {
  vColour = color;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const GLASS_FRAG = /* glsl */ `
uniform vec3 uSkyTop;
uniform vec3 uSkyLow;
uniform float uLamps;
uniform float uTime;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vColour;
#include <fog_pars_fragment>
void main() {
  vec3 n = normalize(vNormalW);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(cameraPosition - vWorld);
  float facing = clamp(dot(n, v), 0.0, 1.0);
  // Schlick's fresnel for glass: little reflection looking straight in, a lot at a glancing angle.
  float fres = 0.04 + 0.96 * pow(1.0 - facing, 5.0);
  vec3 r = reflect(-v, n);
  vec3 sky = mix(uSkyLow, uSkyTop, smoothstep(-0.1, 0.6, r.y));
  // Street lights sliding across the glass as the car moves under them: soft bands in world space.
  float band = pow(0.5 + 0.5 * sin(vWorld.z * 0.35 + r.x * 3.0), 18.0);
  vec3 lamps = vec3(1.0, 0.86, 0.62) * band * uLamps;
  // A bright streak of sky across the upper glass.
  float streak = smoothstep(0.82, 0.98, sin((vWorld.y * 2.2 + r.x * 1.3 + r.z * 0.8) * 3.0)) * 0.35;
  vec3 tint = vColour * 0.35;
  vec3 refl = sky * (0.12 + fres * 0.85) + lamps + sky * streak;
  float alpha = clamp(0.3 + fres * 0.6 + streak * 0.3 + band * uLamps * 0.3, 0.0, 0.95);
  gl_FragColor = vec4(tint + refl, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

/** One glass material for every player ride; `setSky` keeps its reflections in step with the map. */
export class GlassMaterial extends THREE.ShaderMaterial {
  constructor() {
    super({
      vertexShader: GLASS_VERT,
      fragmentShader: GLASS_FRAG,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          uSkyTop: { value: new THREE.Color('#9fb8d0') },
          uSkyLow: { value: new THREE.Color('#5a6a78') },
          uLamps: { value: 0 },
          uTime: { value: 0 },
        },
      ]),
    });
  }

  /** The sky the glass reflects: overhead and at the horizon. `night` brings out the street lights. */
  setSky(top: THREE.ColorRepresentation, low: THREE.ColorRepresentation, night: boolean): void {
    (this.uniforms.uSkyTop!.value as THREE.Color).set(top);
    (this.uniforms.uSkyLow!.value as THREE.Color).set(low);
    this.uniforms.uLamps!.value = night ? 0.55 : 0.12;
  }
}

/**
 * Road dirt on a body: mud that climbs from the sills as `dirt` goes from 0 (clean) to 1 (caked),
 * thickest behind the wheels, broken up by noise so it reads as splashes. Works in the model's own
 * space, so the dirt rides with the car. Chains onto any onBeforeCompile the material has.
 */
export function addRoadDirt(mat: THREE.Material): { set(dirt: number): void } {
  const u = { value: 0 };
  const prev = mat.onBeforeCompile.bind(mat);
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    shader.uniforms.uDirt = u;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDirtPos;\nvarying vec3 vDirtN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDirtPos = position;\nvDirtN = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uDirt;
varying vec3 vDirtPos;
varying vec3 vDirtN;
float dirtHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float dirtNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(dirtHash(i), dirtHash(i + vec2(1.0, 0.0)), f.x), mix(dirtHash(i + vec2(0.0, 1.0)), dirtHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      if (uDirt > 0.001) {
        vec2 q = vec2(vDirtPos.z, vDirtPos.y) * 6.0 + vec2(vDirtPos.x * 3.0, 0.0);
        float splash = dirtNoise(q) * 0.6 + dirtNoise(q * 2.7) * 0.4;
        float reach = 0.18 + uDirt * 0.62 + splash * 0.25;
        float mud = (1.0 - smoothstep(reach - 0.12, reach, vDirtPos.y)) * smoothstep(0.25, 0.55, splash + uDirt * 0.3);
        // A film of dust over the rest of the body, settling thickest on the roof and bonnet,
        // which is what the drive camera sees.
        vec2 qt = vDirtPos.xz * 11.0;
        float top = smoothstep(0.5, 0.9, normalize(vDirtN).y);
        float settle = mix(dirtNoise(q * 0.5), dirtNoise(qt) * 0.5 + dirtNoise(qt * 3.7) * 0.5, top);
        float dust = uDirt * mix(0.2, 0.38, top) * (0.35 + 0.65 * smoothstep(0.2, 0.8, settle));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.24, 0.17), clamp(mud * 0.85 * uDirt + dust, 0.0, 0.9));
      }`);
  };
  mat.customProgramCacheKey = () => `${prevKey()}|dirt`;
  return {
    set(dirt: number): void {
      u.value = Math.max(0, Math.min(1, dirt));
    },
  };
}
