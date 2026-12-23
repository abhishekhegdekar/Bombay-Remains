import * as THREE from 'three';
import { moodUniforms } from './mood';

/**
 * The air between the camera and everything else, shared by every material and by the sky:
 *
 * - **Sunlit haze.** Looking towards the sun, distant haze takes the sun's colour; looking away it
 *   stays cool. The sky's horizon uses the very same sum, so far hills melt into it with no edge.
 * - **Cloud shadows.** Slow, soft patches of shade drift over the land on fair days, by dimming
 *   the sun (never the fill light) with a cheap two-wave noise.
 *
 * It lives in shader chunks (see grade.ts), driven by three shared arrays, so it adds no pass, no
 * texture and no draw call, and phones get it too. A scene asks for it each frame (`SkyDome.update`
 * sets the sun, the drive sets the clouds) and `present()` clears it after the draw, so one
 * scene's air never leaks into the next.
 */

/** The direction to the sun in world space, and how strongly it lights the haze (0 = off). */
const SUN = new Float32Array(4);
/** The lit haze's colour, as shown on screen (sRGB), because fog is mixed in after tone mapping. */
const TINT = new Float32Array(3);
/** Cloud shadows: drift along x and z in metres, strength (0 = off), and patches per metre. */
const CLOUD = new Float32Array(4);
/** The haze that lies low, in valleys and on rivers under bridges: gone at this height, thickest 20 m below it, and how thick. */
const LOW = new Float32Array([-6, 0.72]);

const shown = new THREE.Color();

export const AIR_PARS = /* glsl */ `
uniform vec4 brAirSun;
uniform vec3 brAirTint;
vec3 brAir( vec3 haze, vec3 ray ) {
  float c = max( dot( ray, brAirSun.xyz ), 0.0 );
  float c4 = c * c * c * c;
  return mix( haze, brAirTint, brAirSun.w * ( c4 * 0.42 + c4 * c4 * c4 * 0.4 ) );
}
`;

export const CLOUD_PARS = /* glsl */ `
uniform vec4 brCloud;
float brCloudShade( vec2 at ) {
  if ( brCloud.z <= 0.0 ) return 1.0;
  vec2 p = ( at + brCloud.xy ) * brCloud.w;
  p += 0.7 * sin( p.yx * vec2( 1.7, 1.3 ) + vec2( 0.4, 2.1 ) );
  float n = sin( p.x ) * sin( p.y ) + 0.35 * sin( p.x * 2.3 + 1.0 ) * sin( p.y * 2.9 );
  return 1.0 - brCloud.z * smoothstep( 0.05, 0.6, n );
}
`;

/** The uniforms, for a material that is not built from three's own shader library. */
export const airUniforms = (): Record<string, THREE.IUniform> => ({
  brAirSun: { value: SUN },
  brAirTint: { value: TINT },
  brCloud: { value: CLOUD },
  brAirLow: { value: LOW },
});

/** What the light-ray pass needs to know about this frame's sun. */
export interface RaySun {
  dir: THREE.Vector3;
  colour: THREE.Color;
  /** 0 = no rays this frame. */
  strength: number;
}
export const raySun: RaySun = { dir: new THREE.Vector3(0, 1, 0), colour: new THREE.Color(), strength: 0 };

/** What the sky writes to alpha: 0 marks it for the light-ray pass, 1 is plain opaque. */
export const skyAlpha: THREE.IUniform<number> = { value: 1 };

/** Lights this frame's haze from the sun, and offers the same sun to the light-ray pass. */
export function setAir(dir: THREE.Vector3, colour: THREE.Color, haze: number, rays: number): void {
  SUN[0] = dir.x;
  SUN[1] = dir.y;
  SUN[2] = dir.z;
  SUN[3] = haze;
  colour.getRGB(shown, THREE.SRGBColorSpace);
  TINT[0] = shown.r;
  TINT[1] = shown.g;
  TINT[2] = shown.b;
  raySun.dir.copy(dir);
  raySun.colour.setRGB(shown.r, shown.g, shown.b, THREE.LinearSRGBColorSpace);
  raySun.strength = rays;
}

/** Cloud shadows this frame. `t` in seconds. */
export function setClouds(strength: number, t: number): void {
  // About 2.5 m a second, wrapped far out so the sines keep their precision on phones.
  CLOUD[0] = (t * 2.2) % 6000;
  CLOUD[1] = (t * 1.2) % 6000;
  CLOUD[2] = strength;
  CLOUD[3] = 0.075;
}

/** Where the low haze lies this frame, for a place whose floor is not at 0. */
export function setLowHaze(top: number, thick: number): void {
  LOW[0] = top;
  LOW[1] = thick;
}

/** How strong the drifting shadows are, for a road's light and weather. */
export function cloudShade(weather: string, night: boolean): number {
  if (night || weather === 'rain' || weather === 'snow') return 0;
  return weather === 'drizzle' || weather === 'wet' ? 0.3 : 0.5;
}

/** Still, unlit air: called after every draw. */
export function clearAir(): void {
  SUN[3] = 0;
  CLOUD[2] = 0;
  raySun.strength = 0;
  setLowHaze(-6, 0.72);
}

/** Hands the uniforms to three's library, so every built-in material shares them. */
export function registerAir(): void {
  for (const lib of [...Object.values(THREE.ShaderLib).map((l) => l.uniforms), THREE.UniformsLib.fog]) Object.assign(lib, airUniforms(), moodUniforms());
}
