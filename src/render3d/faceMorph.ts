import { WIND_GUST_GLSL, wind } from './wind';
import * as THREE from 'three';
import { HAND_ROW, type FaceData } from './human';
import { FLOW_UV } from './hair';

/**
 * Face shapes for real bodies, on the GPU without three's morph targets. three packs a mesh's morph
 * targets into a float texture per geometry, so every dressed person would carry a texture of their
 * own (half a megabyte, and a texture slot, each). Instead each vertex names up to four columns of
 * its body type's shared FaceData texture (`aFaceI`, stored negative so the attribute's default
 * (0, 0, 0, 1) on meshes without it means "none") with weights (`aFaceW`), and the person's six
 * shape weights ride on their own copy of the material. Same look, one small texture per body type.
 *
 * Hands work the same way: each finger curls by its own amount (`Curl`) along a smooth curve from
 * open, through half closed, to a fist, and its normals turn with it.
 */

/** How far each finger is closed, 0 open to 1 a fist: thumb, index and the other three, right hand then left. */
export type Curl = [number, number, number, number, number, number];
/** A hand at rest: nobody's fingers hang dead straight. */
export const RELAXED: Readonly<Curl> = [0.16, 0.2, 0.3, 0.16, 0.2, 0.3];

/** The shape weights, in HUMAN_MORPHS order, that a mesh's material reads before each draw. */
interface FaceUniforms {
  uFaceTex: { value: THREE.Texture };
  uFaceA: { value: THREE.Vector3 };
  uFaceB: { value: THREE.Vector3 };
  uFaceScale: { value: THREE.Vector3 };
  uCurlR: { value: THREE.Vector3 };
  uCurlL: { value: THREE.Vector3 };
  /** The person's own skin, for the picture on their face; w is 1 for people, 0.5 for the infected. */
  uSkin: { value: THREE.Vector4 };
  uIris: { value: THREE.Color };
  uFlow: { value: THREE.Vector2 };
}

/** Before the normal is skinned: work out this vertex's moves, and turn its normal with its finger. */
const FACE_NORMAL = /* glsl */ `
vec3 brFace = vec3(0.0);
#ifdef USE_SKINNING
  if (aFaceI.x < -0.5) {
    vec3 fd = vec3(0.0);
    float digit = texelFetch(uFaceTex, ivec2(int(-aFaceI.x) - 1, ${HAND_ROW}), 0).w;
    if (digit > 0.5) {
      float t = digit < 1.5 ? uCurlR.x : digit < 2.5 ? uCurlR.y : digit < 3.5 ? uCurlR.z : digit < 4.5 ? uCurlL.x : digit < 5.5 ? uCurlL.y : uCurlL.z;
      // The curve through open (0), half closed and a fist (1).
      float a = 4.0 * t * (1.0 - t);
      float b = t * (2.0 * t - 1.0);
      vec3 nd = vec3(0.0);
      for (int j = 0; j < 4; j++) {
        int at = int(-aFaceI[j]) - 1;
        if (at < 0) continue;
        fd += (texelFetch(uFaceTex, ivec2(at, ${HAND_ROW}), 0).xyz * a + texelFetch(uFaceTex, ivec2(at, ${HAND_ROW + 1}), 0).xyz * b) * aFaceW[j];
        nd += (texelFetch(uFaceTex, ivec2(at, ${HAND_ROW + 2}), 0).xyz * a + texelFetch(uFaceTex, ivec2(at, ${HAND_ROW + 3}), 0).xyz * b) * aFaceW[j];
      }
      objectNormal += nd;
    } else for (int k = 0; k < 6; k++) {
      float fw = k < 3 ? uFaceA[k] : uFaceB[k - 3];
      if (fw == 0.0) continue;
      for (int j = 0; j < 4; j++) {
        float id = -aFaceI[j];
        if (id < 0.5) continue;
        fd += texelFetch(uFaceTex, ivec2(int(id) - 1, k), 0).xyz * (aFaceW[j] * fw);
      }
    }
    brFace = fd * uFaceScale;
  }
  if (uv.x > ${(FLOW_UV - 1).toFixed(1)}) {
    // A scarf's end: it lifts and streams behind with speed, and stirs in the breeze when still.
    float along = uv.y;
    float fast = uFlow.y;
    float side = uv.x - ${FLOW_UV.toFixed(1)};
    float w = uFlow.x - along * 5.5 + side * 1.7;
    float amp = along * along * (0.02 + 0.035 * fast);
    brFace += vec3(sin(w + 1.0) * amp * 1.2, along * (0.09 * fast) + cos(w) * amp * 0.7, -along * (0.13 * fast) - sin(w) * amp - amp);
    // The wind has it too: it swings out to the side the air is going, never into the back behind it,
    // rises in a gust and flaps along its length.
    float air = clamp(uWind.z * brGust(modelMatrix[3].xyz) - 0.25, 0.0, 1.6);
    vec3 way = normalize(vec3(uWind.x, 0.0, uWind.y) * mat3(modelMatrix));
    way = vec3(way.x + (way.x < 0.0 ? -0.35 : 0.35) * max(way.z, 0.0), 0.0, min(way.z, 0.0) - 0.12);
    float reach = along * sqrt(along) * air;
    float flap = uWindT * 5.2 - along * 6.5 + side * 2.3 + modelMatrix[3].x;
    brFace += way * reach * (0.17 + 0.035 * sin(flap * 0.43)) + vec3(0.0, reach * (0.075 + 0.02 * sin(flap)), -abs(sin(flap)) * reach * 0.035);
    brFace.x += cos(flap) * reach * 0.022;
  }
#endif
`;

/**
 * A person's own copy of the shared figure material, with face shapes. Programs are shared (one
 * cache key for every face), only the uniforms differ, and three uploads a material's uniforms
 * whenever it switches materials between draws, so each person draws with their own face.
 */
export function faceMaterial(shared: THREE.Material, face: FaceData, scale: THREE.Vector3, L: { skin: string; iris?: string; eyes?: string }): THREE.Material {
  const m = shared.clone();
  const skin = new THREE.Color(L.skin);
  const u: FaceUniforms = {
    uFaceTex: { value: face.texture() },
    uFaceA: { value: new THREE.Vector3() },
    uFaceB: { value: new THREE.Vector3() },
    uFaceScale: { value: scale.clone() },
    uCurlR: { value: new THREE.Vector3(RELAXED[0], RELAXED[1], RELAXED[2]) },
    uCurlL: { value: new THREE.Vector3(RELAXED[3], RELAXED[4], RELAXED[5]) },
    uSkin: { value: new THREE.Vector4(skin.r, skin.g, skin.b, L.eyes ? 0.5 : 1) },
    uIris: { value: new THREE.Color(L.iris ?? '#4a2a16') },
    uFlow: { value: new THREE.Vector2() },
  };
  m.userData.face = u;
  m.onBeforeCompile = (shader, renderer) => {
    Object.assign(shader.uniforms, u, { uWind: wind.uWind, uWindT: wind.uWindT });
    shared.onBeforeCompile(shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 aFaceI;\nattribute vec4 aFaceW;\nuniform sampler2D uFaceTex;\nuniform vec3 uFaceA;\nuniform vec3 uFaceB;\nuniform vec3 uFaceScale;\nuniform vec3 uCurlR;\nuniform vec3 uCurlL;\nuniform vec2 uFlow;\n' + WIND_GUST_GLSL,
      )
      .replace('#include <morphnormal_vertex>', '#include <morphnormal_vertex>\n' + FACE_NORMAL)
      .replace('#include <morphtarget_vertex>', '#include <morphtarget_vertex>\ntransformed += brFace;');
  };
  m.customProgramCacheKey = () => `${shared.customProgramCacheKey()}|face5`;
  return m;
}

/** Copies a mesh's shape weights into its face material just before it draws. */
export function driveFace(mesh: THREE.Mesh): void {
  const u = (mesh.material as THREE.Material).userData.face as FaceUniforms | undefined;
  const inf = mesh.morphTargetInfluences;
  if (!u || !inf) return;
  u.uFaceA.value.set(inf[0] ?? 0, inf[1] ?? 0, inf[2] ?? 0);
  u.uFaceB.value.set(inf[3] ?? 0, inf[4] ?? 0, inf[5] ?? 0);
  const flow = mesh.userData.flow as [number, number] | undefined;
  if (flow) u.uFlow.value.set(flow[0] % (Math.PI * 200), flow[1]);
  const c = mesh.userData.curl as Curl | undefined;
  if (c) {
    u.uCurlR.value.set(c[0], c[1], c[2]);
    u.uCurlL.value.set(c[3], c[4], c[5]);
  }
}

/** Gives a geometry with no face (a kit part) empty face attributes, so it can merge with a body. */
export function noFace(g: THREE.BufferGeometry): void {
  const n = g.getAttribute('position').count;
  g.setAttribute('aFaceI', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4));
  g.setAttribute('aFaceW', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4));
}

/**
 * The face shapes, weighted by `inf`, added on the CPU to vertex `i` of `g` (for baking a posed
 * person into a statue). `scale` is the size the body was built at.
 */
export function faceOffset(g: THREE.BufferGeometry, i: number, inf: ArrayLike<number>, out: THREE.Vector3, curl?: Readonly<Curl>): THREE.Vector3 {
  out.set(0, 0, 0);
  const face = g.userData.face as FaceData | undefined;
  const fi = g.getAttribute('aFaceI');
  const fw = g.getAttribute('aFaceW');
  if (!face || !fi || !fw) return out;
  const scale = (g.userData.faceScale as THREE.Vector3 | undefined) ?? new THREE.Vector3(1, 1, 1);
  const first = Math.round(-fi.getX(i)) - 1;
  if (first < 0) return out;
  const t = face.digit[first] ? (curl ?? RELAXED)[face.digit[first]! - 1]! : -1;
  for (let k = 0; k < HAND_ROW + 2; k++) {
    // A hand follows its finger's curve; a face takes its shapes.
    const hand = k - HAND_ROW;
    const w = t >= 0 ? (hand === 0 ? 4 * t * (1 - t) : hand === 1 ? t * (2 * t - 1) : 0) : hand < 0 ? (inf[k] ?? 0) : 0;
    if (!w) continue;
    for (let j = 0; j < 4; j++) {
      const id = -fi.getComponent(i, j);
      if (id < 0.5) continue;
      const at = (k * face.count + Math.round(id) - 1) * 3;
      const ww = fw.getComponent(i, j) * w;
      out.x += face.deltas[at]! * ww;
      out.y += face.deltas[at + 1]! * ww;
      out.z += face.deltas[at + 2]! * ww;
    }
  }
  return out.multiply(scale);
}
