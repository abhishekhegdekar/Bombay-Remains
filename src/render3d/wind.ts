import * as THREE from 'three';
import type { CityStyle, Weather } from '../data/maps';

/**
 * One wind for the whole world. Before this, every moving thing had its own idea of the breeze:
 * leaves on the blocks swayed on a sine of their own, drifting leaves and ash had another gust
 * on another beat, rain slanted a fixed way, smoke leaned by a per-fire constant and the motes
 * wandered with no wind at all. A gust now runs down the road as one front, and the trees bend,
 * the bunting flicks, the ash skitters, the rain slants and the smoke leans together, all the
 * same way, harder on the coast and on the ghats than between city blocks.
 *
 * The field is cheap: a direction, a strength, a gustiness and a clock. The same formula runs
 * on the CPU (gust, velocity) for particles and in GLSL (WIND_GLSL) for vertex sway.
 */

export type WindPlace = CityStyle['terrain'];

/** Mean strength by place (1 = the old breeze), how gusty it is, and where it comes from (radians, 0 = blowing towards +x). */
export const WIND_PLACE: Record<WindPlace, { strength: number; gusty: number; angle: number }> = {
  // Sheltered between buildings: light, but it eddies.
  city: { strength: 0.75, gusty: 0.45, angle: 0.35 },
  highway: { strength: 1, gusty: 0.35, angle: 0.15 },
  // Up on the ghats it comes in gusts down the valley.
  ghat: { strength: 1.3, gusty: 0.6, angle: -0.25 },
  // On the coast: strong and steady off the sea.
  coast: { strength: 1.45, gusty: 0.25, angle: Math.PI - 0.2 },
};

/** Extra strength by weather: rain comes with wind, snow with a slow steady drift. */
export const WIND_WEATHER: Record<Weather, number> = { clear: 0, wet: 0.1, drizzle: 0.2, rain: 0.45, snow: -0.25 };

/** A gust front's spacing along the wind (m) and its speed down the road (m/s). */
const FRONT = 70;
const FRONT_SPEED = 9;

export class Wind {
  /** Unit direction the air moves, in world x/z. */
  readonly dir = new THREE.Vector2(1, 0);
  strength = 1;
  gusty = 0.4;
  time = 0;
  /** For shaders: (dir.x, dir.z, strength, gustiness) and the clock. */
  readonly uWind = { value: new THREE.Vector4(1, 0, 1, 0.4) };
  readonly uWindT = { value: 0 };

  /** Sets the wind for a place and its weather. */
  setPlace(place: WindPlace, weather: Weather = 'clear'): void {
    const p = WIND_PLACE[place] ?? WIND_PLACE.city;
    this.set(p.angle, Math.max(0.2, p.strength + WIND_WEATHER[weather]), p.gusty);
  }

  set(angle: number, strength: number, gusty: number): void {
    this.dir.set(Math.cos(angle), Math.sin(angle));
    this.strength = strength;
    this.gusty = gusty;
    this.sync();
  }

  update(dt: number): void {
    this.time += dt;
    this.sync();
  }

  /**
   * How strong the wind is here, now, as a multiple of the mean: gust fronts travelling
   * downwind, plus a slow swell over the whole field. Between 1 - gusty and 1 + gusty.
   */
  gust(x: number, z: number): number {
    return gustAt(this.time, this.dir.x, this.dir.y, this.gusty, x, z);
  }

  /** Air velocity at a point (m/s), for drifting things. A strength of 1 is about 2.5 m/s. */
  at(x: number, z: number, out: THREE.Vector2): THREE.Vector2 {
    return out.copy(this.dir).multiplyScalar(2.5 * this.strength * this.gust(x, z));
  }

  private sync(): void {
    this.uWind.value.set(this.dir.x, this.dir.y, this.strength, this.gusty);
    this.uWindT.value = this.time;
  }
}

/** The gust formula, shared with WIND_GLSL (keep the two the same). */
export function gustAt(t: number, dx: number, dz: number, gusty: number, x: number, z: number): number {
  const along = x * dx + z * dz;
  const front = Math.sin(((along - t * FRONT_SPEED) / FRONT) * Math.PI * 2);
  const swell = Math.sin(t * 0.23 + 1.3);
  const g = 0.65 * front + 0.35 * swell;
  return 1 + gusty * g;
}

/**
 * GLSL for vertex shaders: the uniforms and the same gust. `brWindLocal` turns the wind's
 * direction into the mesh's own space (transpose of the model rotation, so mirrored blocks bend
 * the same way as the rest).
 */
/** The uniforms and the gust alone: safe in fragment shaders too (no modelMatrix). */
export const WIND_GUST_GLSL = /* glsl */ `
#ifndef BR_GUST
#define BR_GUST
uniform vec4 uWind;
uniform float uWindT;
float brGust(vec3 wp) {
  float along = wp.x * uWind.x + wp.z * uWind.y;
  float front = sin((along - uWindT * ${FRONT_SPEED.toFixed(1)}) / ${FRONT.toFixed(1)} * 6.2831853);
  float swell = sin(uWindT * 0.23 + 1.3);
  return 1.0 + uWind.w * (0.65 * front + 0.35 * swell);
}
#endif
`;

export const WIND_GLSL = /* glsl */ `
${WIND_GUST_GLSL}
vec3 brWindLocal() {
  return normalize(vec3(uWind.x, 0.0, uWind.y) * mat3(modelMatrix));
}
`;

/**
 * How plants move, by their vertex's `sway`: a chain of cases, for a vertex shader that has `transformed`,
 * the wind (WIND_GLSL) and `uBladeFar`. Over 1.4 a blade of grass, up to that leaves and fronds.
 */
export const SWAY_PLANTS = /* glsl */ `
if (sway > 1.4 && sway < 2.0) {
  // A blade of grass bows from the root, further in a gust, with a quick shiver of its own;
  // it sinks into the ground with distance.
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float g = brGust(wp.xyz);
  vec3 dw = brWindLocal();
  float ph = uWindT * 2.6 + wp.x * 0.9 + wp.z * 0.6;
  float up = position.y * (1.0 - smoothstep(uBladeFar * 0.55, uBladeFar, distance(cameraPosition, wp.xyz)));
  float bow = clamp(uWind.z * g * (0.42 + 0.2 * sin(ph) + 0.08 * sin(ph * 2.7)), 0.0, 1.1);
  transformed = vec3(position.x, up * (1.0 - 0.3 * bow * bow), position.z) + dw * up * bow;
} else if (sway > 0.0 && sway < 1.5) {
  // Canopies lean downwind as a gust front passes and flutter across it, so every tree in
  // sight bends the same way at once.
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float s = sway * uWind.z * brGust(wp.xyz);
  vec3 dw = brWindLocal();
  vec3 across = vec3(-dw.z, 0.0, dw.x);
  float ph = uWindT * 1.7 + wp.x * 0.35 + wp.z * 0.23;
  transformed += dw * s * (0.1 + sin(ph) * 0.09 + sin(ph * 2.3) * 0.035);
  transformed += across * s * cos(ph * 0.8) * 0.07;
  transformed.y += s * sin(ph * 1.3) * 0.045;
  // Single leaves at the edge of a crown (over 1) shiver as well, each in its own time.
  float shiver = max(sway - 0.95, 0.0) * uWind.z;
  transformed += (across + vec3(0.0, 0.6, 0.0)) * shiver * 0.16 * sin(uWindT * 7.3 + wp.x * 6.1 + wp.y * 4.7 + wp.z * 5.3);
}`;

/**
 * Leaves glow softly from within: a little light of their own, strongest at the edges where light
 * would pass through a leaf, so canopies read as luminous at dusk and night.
 */
export function leafLit(fragment: string): string {
  return fragment
    .replace('#include <common>', '#include <common>\nvarying float vSway;\nuniform vec3 uLeafGlow;')
    .replace(
      '#include <opaque_fragment>',
      `if (vSway > 0.01) {
        float rim = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
        float k = min(vSway, 1.0) * (0.35 + 0.9 * rim * rim);
        outgoingLight += diffuseColor.rgb * uLeafGlow * k + uLeafGlow * 0.12 * k;
      }
      #include <opaque_fragment>`,
    );
}

const NIGHT_LEAF = new THREE.Color('#58d8c0').multiplyScalar(0.1);
const DAY_LEAF = new THREE.Color('#fff0b0').multiplyScalar(0.15);

/** The light in the leaves of a scene, from day (0) to night (1); none where `fine` is false. */
export function leafLight(out: THREE.Color, night: number, fine: boolean): void {
  if (fine) out.lerpColors(DAY_LEAF, NIGHT_LEAF, night);
  else out.setScalar(0);
}

/** The one wind every renderer shares. */
export const wind = new Wind();

/**
 * Plants in this material's meshes (those with a `sway`) move with the wind and glow a little, as
 * along the road. Call it before addGrime or addSurfaces, or after: each keeps what is there.
 */
export function addSway(mat: THREE.Material, glow: { value: THREE.Color }, bladeFar: { value: number }): void {
  const before = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (shader, gl) => {
    before.call(mat, shader, gl);
    shader.uniforms.uLeafGlow = glow;
    shader.uniforms.uBladeFar = bladeFar;
    shader.uniforms.uWind = wind.uWind;
    shader.uniforms.uWindT = wind.uWindT;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float sway;\nuniform float uBladeFar;\nvarying float vSway;\n' + WIND_GLSL)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvSway = sway >= 2.0 ? 0.0 : sway;\n${SWAY_PLANTS}`);
    shader.fragmentShader = leafLit(shader.fragmentShader);
  };
  mat.customProgramCacheKey = () => key.call(mat) + '|sway';
}
