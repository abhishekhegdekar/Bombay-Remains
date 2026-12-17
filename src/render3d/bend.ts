import * as THREE from 'three';

/**
 * Winding roads without touching the game's straight-line world.
 *
 * The drive is laid out on a straight line: lanes, collisions, spawns and the see-through cut all
 * work in that space. What the camera sees ahead is bent sideways (and a little up or down) by an
 * amount that grows with distance past the player, so the road ahead sweeps into a bend, and
 * straightens out by the time it reaches the car. The bend's direction and strength drift as the
 * drive goes on, so the road winds left and right like a ghat road.
 *
 * It is done in the vertex stage of every built-in material, including the shadow depth pass, so
 * shadows, fog and lighting stay with the bent shapes. Near the player nothing moves at all.
 *
 * `BEND` = [sideways per m², sideways per m³, z where the bend begins, up/down per m²].
 * All zero (the default) is no bend.
 */
const BEND = new Float32Array(4);

const BEND_GLSL = /* glsl */ `
	if ( brBend.x != 0.0 || brBend.y != 0.0 || brBend.w != 0.0 ) {
		float brD = max( brBend.z - brW.z, 0.0 );
		brW.x += brBend.x * brD * brD + brBend.y * brD * brD * brD;
		brW.y += brBend.w * brD * brD;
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
  C.clipping_planes_pars_vertex = `${C.clipping_planes_pars_vertex}\nuniform vec4 brBend;\n`;
  C.project_vertex = C.project_vertex!.replace(
    'mvPosition = modelViewMatrix * mvPosition;',
    `vec4 brW = modelMatrix * mvPosition;
${BEND_GLSL}
	mvPosition = viewMatrix * brW;`,
  );
  // World position feeds shadow lookups: bend it the same way, or shadows would slide off.
  C.worldpos_vertex = C.worldpos_vertex!.replace(
    'worldPosition = modelMatrix * worldPosition;',
    `worldPosition = modelMatrix * worldPosition;
	{
		vec4 brW = worldPosition;
${BEND_GLSL}
		worldPosition = brW;
	}`,
  );
  // Built-in materials take their uniforms from ShaderLib (cloned per material, but a typed array
  // is shared by reference, so one write reaches every material).
  for (const lib of Object.values(THREE.ShaderLib)) (lib.uniforms as Record<string, THREE.IUniform>).brBend = { value: BEND };
}

/** Sets the bend for this frame (see BEND). */
export function setBend(side2: number, side3: number, fromZ: number, up2: number): void {
  BEND[0] = side2;
  BEND[1] = side3;
  BEND[2] = fromZ;
  BEND[3] = up2;
}

/** Turns the bend off (story sets, on foot and cut scenes never bend). */
export function clearBend(): void {
  BEND.fill(0);
}
