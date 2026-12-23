import * as THREE from 'three';
import { AIR_PARS, CLOUD_PARS, registerAir } from './air';
import { MOOD_PARS } from './mood';

/**
 * The game's one look, applied inside every material's own shader (no extra pass, so it costs
 * the same on a phone as on a desktop):
 *
 * - **Aerial perspective.** Fog no longer fades straight to one flat colour: on its way there,
 *   distance turns cooler and bluer, so near things stay warm and far ridges and towers fall
 *   back into blue air, as they do in mountain light.
 * - **Valley haze.** Anything well below the road (a ghat valley, a river under a bridge) sits
 *   in a soft blue haze that thickens with depth, so drops read as drops.
 * - **Grade.** After tone mapping: shade leans cool blue, light leans warm, and colour is held
 *   back a touch, so nothing looks like bright plastic.
 *
 * The same grade runs as the last step of the Ultra post-processing chain (see post.ts), which
 * renders to a target and so skips the in-material tone mapping.
 * * The haze also takes the sun's colour when you look towards it, and slow cloud shadows drift over
 * the land: see air.ts.
 *
 * Call `installGrade()` once, before the first material compiles.
 */

/** The grade as a GLSL function of a tone-mapped, linear colour. Shared with post.ts. */
export const GRADE_GLSL = /* glsl */ `
${MOOD_PARS}
vec3 brGrade(vec3 c) {
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // Split tone: cool shade, warm light.
  float sh = 1.0 - smoothstep(0.0, 0.42, l);
  float hi = smoothstep(0.32, 0.95, l);
  c *= mix(vec3(1.0), vec3(0.97, 0.95, 1.05), sh * 0.45);
  c *= mix(vec3(1.0), vec3(1.07, 1.01, 0.9), hi * 0.55);
  // Muted, never plastic: pull saturation back a little, most in the brightest colours.
  float sat = 0.98 - hi * 0.06 + brMood.y * 0.1;
  // Fear drains the colour and chills the shade (mood.ts); red alone keeps its strength.
  float red = smoothstep(0.06, 0.3, c.r - max(c.g, c.b));
  sat *= 1.0 - 0.5 * brMood.x * (1.0 - red);
  c = mix(vec3(l), c, sat);
  c *= mix(vec3(1.0), vec3(0.8, 0.9, 1.0) * (1.0 - 0.16 * sh), brMood.x * (1.0 - red * 0.8));
  c *= mix(vec3(1.0), vec3(1.035, 1.01, 0.965), brMood.y * hi);
  // Blacks lift into deep blue rather than crushing to grey.
  c += vec3(0.003, 0.006, 0.014) * (1.0 - smoothstep(0.0, 0.2, l));
  return max(c, 0.0);
}
`;

let installed = false;

export function installGrade(): void {
  if (installed) return;
  installed = true;
  const C = THREE.ShaderChunk as unknown as Record<string, string>;

  C.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
	varying float vFogDepth;
	varying vec3 vFogRay;
#endif
`;
  // The ray from the eye in world space, from the view-space position, so it works in every shader that has fog,
  // including plain ShaderMaterials that have no world position of their own.
  C.fog_vertex = /* glsl */ `
#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
	vFogRay = transpose( mat3( viewMatrix ) ) * mvPosition.xyz;
#endif
`;
  C.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	varying vec3 vFogRay;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
	${AIR_PARS}
	${CLOUD_PARS}
	uniform vec2 brAirLow;
#endif
`;
  C.fog_fragment = /* glsl */ `
#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
		float fogMid = 1.0 - exp( - fogDensity * vFogDepth * 0.6 );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
		float fogMid = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	// Haze below the road, thickening with depth (valleys, rivers under bridges).
	float fogLow = ( 1.0 - smoothstep( brAirLow.x - 20.0, brAirLow.x, vFogRay.y + cameraPosition.y ) ) * smoothstep( 6.0, 30.0, vFogDepth );
	fogFactor = max( fogFactor, fogLow * brAirLow.y );
	// Towards the sun the haze is lit, and thick enough to see.
	vec3 fogDir = normalize( vFogRay );
	float fogSun = pow( max( dot( fogDir, brAirSun.xyz ), 0.0 ), 6.0 ) * brAirSun.w;
	// Air turns cooler and bluer on its way to the fog colour.
	vec3 fogHaze = mix( fogColor, fogColor * vec3( 0.8, 0.93, 1.12 ) + vec3( 0.0, 0.008, 0.024 ), 0.65 );
	vec3 fogTint = brAir( mix( fogHaze, fogColor, fogFactor * fogFactor ), fogDir );
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogTint, max( fogFactor, fogMid * ( 0.12 + 0.25 * fogSun ) ) );
#endif
`;
  // Drifting cloud shadows dim the sun, never the fill light.
  C.lights_fragment_begin = C.lights_fragment_begin!.replace(
    'getDirectionalLightInfo( directionalLight, directLight );',
    `getDirectionalLightInfo( directionalLight, directLight );
		#ifdef USE_FOG
			directLight.color *= brCloudShade( vFogRay.xz + cameraPosition.xz );
		#endif`,
  );
  C.tonemapping_pars_fragment = C.tonemapping_pars_fragment + GRADE_GLSL;
  C.tonemapping_fragment = /* glsl */ `
#if defined( TONE_MAPPING )
	gl_FragColor.rgb = brGrade( toneMapping( gl_FragColor.rgb ) );
#endif
`;
  registerAir();
}
