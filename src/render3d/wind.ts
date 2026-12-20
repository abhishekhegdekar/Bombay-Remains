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
uniform vec4 uWind;
uniform float uWindT;
float brGust(vec3 wp) {
  float along = wp.x * uWind.x + wp.z * uWind.y;
  float front = sin((along - uWindT * ${FRONT_SPEED.toFixed(1)}) / ${FRONT.toFixed(1)} * 6.2831853);
  float swell = sin(uWindT * 0.23 + 1.3);
  return 1.0 + uWind.w * (0.65 * front + 0.35 * swell);
}
`;

export const WIND_GLSL = /* glsl */ `
${WIND_GUST_GLSL}
vec3 brWindLocal() {
  return normalize(vec3(uWind.x, 0.0, uWind.y) * mat3(modelMatrix));
}
`;

/** The one wind every renderer shares. */
export const wind = new Wind();
