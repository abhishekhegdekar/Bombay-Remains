import * as THREE from 'three';

/**
 * Winding roads without touching the game's straight-line world.
 *
 * The drive is laid out on a straight line: lanes, collisions, spawns and the see-through cut all
 * work in that space. Here that line is laid along a road that really winds: at every distance `s`
 * along the drive the road has one fixed heading and one fixed height, so a bend is a place, the way
 * it is in a map. The camera rides along it. Seen from the ride the world only ever turns and slides
 * past as one solid piece; nothing stretches or sways as it comes nearer.
 *
 * The heading is the sum of two slow waves, θ(s) = a₁cos(w₁s + p₁) + a₂cos(w₂s + p₂). Its integral
 * (where the road has got to) has a closed form, so every vertex can find its place on its own.
 * A point `x` to the side of the road sits `x` along the road's own sideways direction there. Far
 * out (past SIDE metres) that direction stops turning, so land inside a tight bend never folds.
 *
 * It is done in the vertex stage of every built-in material, including the shadow depth pass, so
 * shadows, fog and lighting stay with the bent shapes. Shaders of our own call `brBend` themselves.
 */
export interface RoadCurve {
  /** Heading waves: how far the road turns either way (radians) and how long each wave is (m). */
  turn: readonly [readonly [number, number], readonly [number, number]];
  /** The hills: steepest slope (rise over run) and length of a wave (m). */
  hill: readonly [number, number];
}

/** Metres either side of the road that turn with it. */
export const SIDE = 70;

/** Tight, irregular bends on a ghat; long, open ones in the country and by the sea. */
export const CURVES: Partial<Record<string, RoadCurve>> = {
  ghat: { turn: [[0.3, 520], [0.16, 210]], hill: [0.03, 430] },
  highway: { turn: [[0.16, 900], [0.06, 340]], hill: [0.012, 620] },
  coast: { turn: [[0.18, 760], [0.06, 310]], hill: [0.008, 540] },
};

/**
 * [a₁, w₁, sin p₁, cos p₁], [a₂, w₂, sin p₂, cos p₂], [height, w, sin p, cos p],
 * [z of the ride, sin θ₀, cos θ₀, on], [G₀, 1/(w₁−w₂), 1/(w₁+w₂), 0], phases taken at the ride.
 */
const B = new Float32Array(20);
/** The uniform for shaders of our own (shared, so one write reaches them all). */
export const bendUniform = { value: B };

/** Declares the uniform and `vec3 brBend(vec3 world)`. */
export const BEND_PARS = /* glsl */ `
uniform vec4 brB[5];
vec3 brBend(vec3 w) {
	if (brB[3].w == 0.0) return w;
	float d = brB[3].x - w.z;
	vec2 a1 = vec2(sin(brB[0].y * d), cos(brB[0].y * d));
	vec2 a2 = vec2(sin(brB[1].y * d), cos(brB[1].y * d));
	float s1 = brB[0].z * a1.y + brB[0].w * a1.x;
	float c1 = brB[0].w * a1.y - brB[0].z * a1.x;
	float s2 = brB[1].z * a2.y + brB[1].w * a2.x;
	float c2 = brB[1].w * a2.y - brB[1].z * a2.x;
	float A1 = brB[0].x;
	float A2 = brB[1].x;
	float th = A1 * c1 + A2 * c2;
	float side = A1 / brB[0].y * (s1 - brB[0].z) + A2 / brB[1].y * (s2 - brB[1].z);
	float g = A1 * A1 * s1 * c1 / (2.0 * brB[0].y) + A2 * A2 * s2 * c2 / (2.0 * brB[1].y)
		+ A1 * A2 * ((s1 * c2 - c1 * s2) * brB[4].y + (s1 * c2 + c1 * s2) * brB[4].z);
	float along = d - 0.5 * (g - brB[4].x + 0.5 * (A1 * A1 + A2 * A2) * d);
	float st = th * (1.0 - th * th / 6.0);
	float ct = 1.0 - 0.5 * th * th * (1.0 - th * th / 12.0);
	float x = clamp(w.x, -${SIDE.toFixed(1)}, ${SIDE.toFixed(1)});
	float qx = side + x * ct + (w.x - x);
	float qf = along - x * st;
	float h = brB[2].z * (cos(brB[2].y * d) - 1.0) + brB[2].w * (sin(brB[2].y * d) - brB[2].y * d);
	return vec3(qx * brB[3].z - qf * brB[3].y, w.y + brB[2].x * h, brB[3].x - (qx * brB[3].y + qf * brB[3].z));
}
`;

let installed = false;

/** Patches three's shader chunks once, before any material compiles. */
export function installBend(): void {
  if (installed) return;
  installed = true;
  const C = THREE.ShaderChunk as unknown as Record<string, string>;
  // Every built-in vertex shader includes this at global scope (and only the vertex stage does,
  // so the uniform never has to agree on precision with a fragment shader).
  C.clipping_planes_pars_vertex = `${C.clipping_planes_pars_vertex}\n${BEND_PARS}`;
  C.project_vertex = C.project_vertex!.replace(
    'mvPosition = modelViewMatrix * mvPosition;',
    `vec4 brW = modelMatrix * mvPosition;
	brW.xyz = brBend( brW.xyz );
	mvPosition = viewMatrix * brW;`,
  );
  // World position feeds shadow lookups: bend it the same way, or shadows would slide off.
  C.worldpos_vertex = C.worldpos_vertex!.replace(
    'worldPosition = modelMatrix * worldPosition;',
    `worldPosition = modelMatrix * worldPosition;
	worldPosition.xyz = brBend( worldPosition.xyz );`,
  );
  // Built-in materials take their uniforms from ShaderLib (cloned per material, but a typed array
  // is shared by reference, so one write reaches every material).
  for (const lib of Object.values(THREE.ShaderLib)) (lib.uniforms as Record<string, THREE.IUniform>).brB = { value: B };
}

/** Where the bends start, so a drive does not open mid-corner. */
const P1 = 1.9;
const P2 = 4.4;
const P3 = 0.6;
const TAU = Math.PI * 2;

/** Puts the ride `s` metres along a winding road (its scene z is `-s`). */
export function setBend(curve: RoadCurve, s: number): void {
  const [[a1, l1], [a2, l2]] = curve.turn;
  const [slope, l3] = curve.hill;
  const w1 = TAU / l1;
  const w2 = TAU / l2;
  const w3 = TAU / l3;
  // Phases are taken at the ride in doubles, so the shader's floats stay small and steady.
  const p1 = (w1 * s + P1) % TAU;
  const p2 = (w2 * s + P2) % TAU;
  const p3 = (w3 * s + P3) % TAU;
  const s1 = Math.sin(p1);
  const c1 = Math.cos(p1);
  const s2 = Math.sin(p2);
  const c2 = Math.cos(p2);
  const th = a1 * c1 + a2 * c2;
  const d1 = 1 / (w1 - w2);
  const d2 = 1 / (w1 + w2);
  B.set([a1, w1, s1, c1, a2, w2, s2, c2, slope / w3, w3, Math.sin(p3), Math.cos(p3), -s, Math.sin(th), Math.cos(th), 1]);
  B[16] = (a1 * a1 * s1 * c1) / (2 * w1) + (a2 * a2 * s2 * c2) / (2 * w2) + a1 * a2 * ((s1 * c2 - c1 * s2) * d1 + (s1 * c2 + c1 * s2) * d2);
  B[17] = d1;
  B[18] = d2;
}

/** Turns the bend off (story sets, on foot and cut scenes never bend). */
export function clearBend(): void {
  B.fill(0);
}

/** Which way the road points under the ride, radians to the right of the drive's first direction. */
export function roadHeading(): number {
  return B[15] ? Math.atan2(B[13]!, B[14]!) : 0;
}

/** How sharply the road turns under the ride, 1/m (positive to the right). */
export function roadCurve(): number {
  return B[15] ? -(B[0]! * B[1]! * B[2]! + B[4]! * B[5]! * B[6]!) : 0;
}

/** Moves a scene point to where the shaders draw it (the same sums as `brBend`). */
export function bendPoint(v: THREE.Vector3): THREE.Vector3 {
  if (!B[15]) return v;
  const [A1, w1, sp1, cp1, A2, w2, sp2, cp2, hA, w3, sp3, cp3, z0, st0, ct0] = B as unknown as number[] as [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number];
  const d = z0 - v.z;
  const s1 = sp1 * Math.cos(w1 * d) + cp1 * Math.sin(w1 * d);
  const c1 = cp1 * Math.cos(w1 * d) - sp1 * Math.sin(w1 * d);
  const s2 = sp2 * Math.cos(w2 * d) + cp2 * Math.sin(w2 * d);
  const c2 = cp2 * Math.cos(w2 * d) - sp2 * Math.sin(w2 * d);
  const th = A1 * c1 + A2 * c2;
  const side = (A1 / w1) * (s1 - sp1) + (A2 / w2) * (s2 - sp2);
  const g = (A1 * A1 * s1 * c1) / (2 * w1) + (A2 * A2 * s2 * c2) / (2 * w2) + A1 * A2 * ((s1 * c2 - c1 * s2) * B[17]! + (s1 * c2 + c1 * s2) * B[18]!);
  const along = d - 0.5 * (g - B[16]! + 0.5 * (A1 * A1 + A2 * A2) * d);
  const x = Math.max(-SIDE, Math.min(SIDE, v.x));
  const qx = side + x * Math.cos(th) + (v.x - x);
  const qf = along - x * Math.sin(th);
  const h = sp3 * (Math.cos(w3 * d) - 1) + cp3 * (Math.sin(w3 * d) - w3 * d);
  return v.set(qx * ct0 - qf * st0, v.y + hA * h, z0 - (qx * st0 + qf * ct0));
}
