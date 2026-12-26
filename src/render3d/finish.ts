import * as THREE from 'three';
import { BEND_PARS, bendUniform } from './bend';

/**
 * Finishes for the player's ride: see-through window glass that catches the sky and the street
 * lights, and road dirt that builds up on the paint as a drive goes on.
 */

const GLASS_VERT = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vColour;
#include <fog_pars_vertex>
${BEND_PARS}
void main() {
  vColour = color;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 mvPosition = viewMatrix * vec4(brBend(w.xyz), 1.0);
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
  // (Only the side windows: across a rear window it would stand as a white bar.)
  float band = pow(0.5 + 0.5 * sin(vWorld.z * 0.35 + r.x * 3.0), 18.0) * smoothstep(0.45, 0.8, abs(n.x)) * 0.7;
  vec3 lamps = vec3(1.0, 0.86, 0.62) * band * uLamps;
  // A bright streak of sky across the upper glass.
  float streak = smoothstep(0.82, 0.98, sin((vWorld.y * 2.2 + r.x * 1.3 + r.z * 0.8) * 3.0)) * 0.35;
  // Smoked a little, more round the sides than in the windscreen: it darkens what is behind it. (Pale
  // glass laid a mist over the whole cabin, and the roof seemed to float on it.)
  float side = smoothstep(0.35, 0.8, abs(n.x));
  vec3 tint = vColour * 0.12;
  vec3 refl = sky * (0.03 + fres * 0.85) + lamps + sky * streak * 0.6;
  float alpha = clamp(mix(0.34, 0.5, side) + fres * 0.6 + streak * 0.2 + band * uLamps * 0.3, 0.0, 0.95);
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
          brB: bendUniform,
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

const paintSet = () => ({
  uPaintTop: { value: new THREE.Color('#9fb8d0') },
  uPaintLow: { value: new THREE.Color('#c8d2da') },
  uPaintGround: { value: new THREE.Color('#2c2a2a') },
  uPaintLamps: { value: 0 },
  uPaintGloss: { value: 1 },
});
export type PaintUniforms = ReturnType<typeof paintSet>;
/** Shared by the ride's paint on the road: the sky it reflects and how glossy this ride's paint is. */
export const paintUniforms: PaintUniforms = paintSet();
/** A set of its own for a ride somewhere else (a cut scene, the menu), under another sky. */
export const newPaintUniforms: () => PaintUniforms = paintSet;

/**
 * Clear-coat paint on the ride: every panel mirrors the sky above and the road below with a
 * fresnel rise towards glancing angles, a bright horizon line runs along the flanks, and at night
 * the street lamps slide over the body as you drive under them. Dark trim and tyres take only a
 * plastic sheen. One mesh, a few instructions: on every quality. Chains onto any earlier patch.
 * Traffic passes its own `gloss` so the ride's per-vehicle value doesn't change every car; scenes
 * pass a whole `set` of their own.
 */
export function addPaintGloss(mat: THREE.Material, gloss?: { value: number }, set: PaintUniforms = paintUniforms): void {
  const prev = mat.onBeforeCompile.bind(mat);
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    Object.assign(shader.uniforms, set, { uPaintGloss: gloss ?? set.uPaintGloss });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPaintW;\nvarying vec3 vPaintN;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
  vPaintW = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vPaintN = normalize(mat3(modelMatrix) * objectNormal);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uPaintTop;
uniform vec3 uPaintLow;
uniform vec3 uPaintGround;
uniform float uPaintLamps;
uniform float uPaintGloss;
varying vec3 vPaintW;
varying vec3 vPaintN;`)
      .replace('#include <opaque_fragment>', `{
    vec3 pn = normalize(vPaintN);
    vec3 pv = normalize(cameraPosition - vPaintW);
    float facing = clamp(dot(pn, pv), 0.0, 1.0);
    float fres = 0.05 + 0.95 * pow(1.0 - facing, 5.0);
    vec3 pr = reflect(-pv, pn);
    vec3 sky = mix(uPaintLow, uPaintTop, smoothstep(0.0, 0.55, pr.y));
    sky = mix(uPaintGround, sky, smoothstep(-0.22, 0.02, pr.y));
    // The bright line where the sky meets the land, running along the flanks.
    sky += uPaintLow * 0.45 * (1.0 - smoothstep(0.0, 0.09, abs(pr.y - 0.01)));
    // Street lamps passing overhead at night.
    float band = pow(0.5 + 0.5 * sin(vPaintW.z * 0.35 + pr.x * 2.0), 24.0) * smoothstep(0.1, 0.5, pr.y);
    sky += vec3(1.0, 0.86, 0.62) * band * uPaintLamps;
    // Paint gets the full coat; near-black trim and rubber only a sheen.
    float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    float g = uPaintGloss * mix(0.25, 1.0, smoothstep(0.006, 0.05, lum));
    outgoingLight = mix(outgoingLight, sky, clamp(fres * g * 0.75, 0.0, 0.6)) + sky * g * 0.03;
  }
  #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `${prevKey()}|paint`;
}

/** Light that weapons pick up: the room or sky above, the floor below, and a key highlight. */
export const glintUniforms = {
  uGlintTop: { value: new THREE.Color('#8fa0c8') },
  uGlintLow: { value: new THREE.Color('#1a1c22') },
  uGlintCol: { value: new THREE.Color('#dfe6ff') },
  uGlintDir: { value: new THREE.Vector3(0.3, 1, 0.4).normalize() },
};

/**
 * A lamp right beside a surface (a torch by the hand that swings through its beam) would burn it out
 * to flat white. This eases the brightest direct light off, leaving everything up to full sun alone.
 */
export const SOFT_CLOSE_LIGHT = /* glsl */ `
      {
        // How strongly the lamps light it, whatever its own colour.
        float cl = dot(reflectedLight.directDiffuse, vec3(0.3, 0.55, 0.15)) / max(0.004, dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)));
        if (cl > 1.05) reflectedLight.directDiffuse *= (1.05 + 0.4 * (1.0 - exp((1.05 - cl) / 0.4))) / cl;
      }`;

/** The same for a plain material: boards, cones and carts in the headlamps keep their colours. */
export function addSoftCloseLight(mat: THREE.Material): void {
  const prev = mat.onBeforeCompile.bind(mat);
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${SOFT_CLOSE_LIGHT}`);
  };
  mat.customProgramCacheKey = () => `${prevKey()}|soft`;
}

/**
 * Bare steel on weapons: a machete blade, an axe's ground edge, a pistol's sights. Light grey,
 * unsaturated colours reflect the room (bright above, dark below, like brushed metal) and catch a
 * sharp highlight that flashes as the blade turns through a swing. Everything else on the weapon
 * (a willow bat, a rubber grip, red paint) gets a faint sheen only. For smooth-shaded geometry.
 */
export function addSteelGlint(mat: THREE.Material): void {
  const prev = mat.onBeforeCompile.bind(mat);
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    Object.assign(shader.uniforms, glintUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGlintW;\nvarying vec3 vGlintN;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
  vGlintW = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vGlintN = normalize(mat3(modelMatrix) * objectNormal);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uGlintTop;
uniform vec3 uGlintLow;
uniform vec3 uGlintCol;
uniform vec3 uGlintDir;
varying vec3 vGlintW;
varying vec3 vGlintN;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${SOFT_CLOSE_LIGHT}`)
      .replace('#include <opaque_fragment>', `{
    vec3 gn = normalize(vGlintN);
    if (!gl_FrontFacing) gn = -gn;
    vec3 gv = normalize(cameraPosition - vGlintW);
    vec3 gr = reflect(-gv, gn);
    vec3 dc = diffuseColor.rgb;
    float lum = dot(dc, vec3(0.2126, 0.7152, 0.0722));
    float sat = max(max(dc.r, dc.g), dc.b) - min(min(dc.r, dc.g), dc.b);
    float steel = smoothstep(0.22, 0.45, lum) * (1.0 - smoothstep(0.05, 0.14, sat));
    vec3 env = mix(uGlintLow, uGlintTop, smoothstep(-0.25, 0.65, gr.y));
    // Brushed streaks along the blade break the reflection up a little.
    env *= 0.85 + 0.15 * sin(dot(vGlintW, vec3(41.0, 23.0, 57.0)));
    float fres = 0.35 + 0.65 * pow(1.0 - clamp(dot(gn, gv), 0.0, 1.0), 3.0);
    float spec = pow(max(dot(gr, uGlintDir), 0.0), 48.0);
    outgoingLight = mix(outgoingLight, env * (0.6 + dc), steel * 0.6 * fres)
      + uGlintCol * spec * (steel * 1.6 + 0.12);
  }
  #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `${prevKey()}|steel2`;
}
