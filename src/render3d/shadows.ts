import * as THREE from 'three';

const right = new THREE.Vector3();
const up = new THREE.Vector3();
const dir = new THREE.Vector3();
const aim = new THREE.Vector3();

/**
 * Points a shadow-casting directional light at `target` from `offset` away, with the follow
 * snapped to whole shadow-map texels across the light's view. A light that slides by fractions
 * of a texel as the camera follows the player makes every shadow edge crawl and shimmer; snapped,
 * the shadows hold still. The light's direction must stay fixed (only its position follows).
 */
export function followShadow(light: THREE.DirectionalLight, target: THREE.Vector3, offset: THREE.Vector3): void {
  dir.copy(offset).normalize();
  // The shadow camera looks along -dir with +y up, so these are its x and y axes.
  right.set(0, 1, 0).cross(dir).normalize();
  up.copy(dir).cross(right).normalize();
  const sc = light.shadow.camera;
  const texel = (sc.right - sc.left) / light.shadow.mapSize.x;
  const r = target.dot(right);
  const u = target.dot(up);
  aim.copy(target).addScaledVector(right, Math.round(r / texel) * texel - r).addScaledVector(up, Math.round(u / texel) * texel - u);
  light.target.position.copy(aim);
  light.position.copy(aim).add(offset);
}

/**
 * The layer for shadow stand-ins: rough shapes drawn only into shadow maps, never by the camera.
 * A person's skin is 10–12k triangles; a shadow 4 cm a texel across can't show that, so the
 * shadow pass draws a few hundred triangles of soft blobs on the same bones instead.
 */
export const SHADOW_ONLY = 1;

/** Lets a shadow-casting light see the stand-ins. Call once for each light that casts shadows. */
export function seeStandIns(light: THREE.DirectionalLight | THREE.SpotLight): void {
  light.shadow.camera.layers.enable(SHADOW_ONLY);
}

let blobTex: THREE.DataTexture | null = null;
const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const blobMats = new Map<number, THREE.MeshBasicMaterial>();

/** A soft dark disc, densest in the middle, built once in code. */
export function blobTexture(): THREE.DataTexture {
  if (blobTex) return blobTex;
  const n = 64;
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = (x + 0.5) / n * 2 - 1;
      const dy = (y + 0.5) / n * 2 - 1;
      const r = Math.min(1, Math.hypot(dx, dy));
      // A dense core under the body, then a soft fall-off to the rim.
      const t = Math.max(0, (r - 0.2) / 0.8);
      const a = (1 - t) * (1 - t) * (1 - r * 0.2);
      d.set([0, 0, 0, Math.round(a * 255)], (y * n + x) * 4);
    }
  }
  blobTex = new THREE.DataTexture(d, n, n);
  blobTex.magFilter = THREE.LinearFilter;
  blobTex.minFilter = THREE.LinearFilter;
  blobTex.needsUpdate = true;
  return blobTex;
}

/**
 * A contact shadow: the soft darkening right under a car or a person where it meets the ground.
 * Drawn where the shadow map is off (Low and Medium), so nothing floats. Unit size: scale it to
 * the footprint. The geometry, texture and material are shared, so one costs a single small draw.
 */
export function contactShadow(opacity: number): THREE.Mesh {
  const key = Math.round(opacity * 100);
  let mat = blobMats.get(key);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({
      color: 0x000000, map: blobTexture(), transparent: true, opacity, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    blobMats.set(key, mat);
  }
  const m = new THREE.Mesh(blobGeo, mat);
  m.castShadow = false;
  m.receiveShadow = false;
  m.renderOrder = 1;
  m.name = 'contact-shadow';
  m.userData.shared = true;
  return m;
}

/**
 * Steadier shadow edges for every material (call once, before any material compiles).
 *
 * three's PCF turns its 5 taps by a per-pixel noise (IGN) and leaves the noise for temporal
 * anti-aliasing to smooth out. This game has none, so every soft edge was a grain of dots that
 * crawled whenever the camera moved: the "glitching" shadows. Here the taps are 9 in a fixed
 * pattern (each a hardware 2x2 compare), so an edge is a smooth, still ramp.
 *
 * The shadow map also covers only a box round the player. Where a tree's shadow left that box it
 * used to vanish along a hard line; now shadows fade out over the outer 7% of the box.
 */
let filterInstalled = false;
export const SHADOW_TAPS = 9;

export function installShadowFilter(): void {
  if (filterInstalled) return;
  filterInstalled = true;
  const C = THREE.ShaderChunk as unknown as Record<string, string>;
  let s = C.shadowmap_pars_fragment!;
  const pcfStart = s.indexOf('float getShadow( sampler2DShadow shadowMap');
  if (pcfStart < 0) return;
  const pcfEnd = s.indexOf('#elif', pcfStart);
  let pcf = s.slice(pcfStart, pcfEnd);
  const sum = /shadow = \(\s*[\s\S]*?\) \* 0\.2;/;
  if (!sum.test(pcf)) return;
  pcf = pcf
    .replace('float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;', 'float phi = 0.61;')
    .replace(
      sum,
      `shadow = 0.0;
				for ( int i = 0; i < ${SHADOW_TAPS}; i ++ ) {
					shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, ${SHADOW_TAPS}, phi ) * radius, shadowCoord.z ) );
				}
				shadow *= ${(1 / SHADOW_TAPS).toFixed(6)};`,
    )
    .replace(
      'return mix( 1.0, shadow, shadowIntensity );',
      `vec2 brEdge = min( shadowCoord.xy, 1.0 - shadowCoord.xy );
			float brFade = smoothstep( 0.0, 0.07, min( brEdge.x, brEdge.y ) );
			return mix( 1.0, shadow, shadowIntensity * brFade );`,
    );
  s = s.slice(0, pcfStart) + pcf + s.slice(pcfEnd);
  C.shadowmap_pars_fragment = s;
}
