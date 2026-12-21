import * as THREE from 'three';
import type { FaceData } from './human';

/**
 * Face shapes for real bodies, on the GPU without three's morph targets. three packs a mesh's morph
 * targets into a float texture per geometry, so every dressed person would carry a texture of their
 * own (half a megabyte, and a texture slot, each). Instead each vertex names up to four columns of
 * its body type's shared FaceData texture (`aFaceI`, stored negative so the attribute's default
 * (0, 0, 0, 1) on meshes without it means "none") with weights (`aFaceW`), and the person's six
 * shape weights ride on their own copy of the material. Same look, one small texture per body type.
 */

/** The shape weights, in HUMAN_MORPHS order, that a mesh's material reads before each draw. */
interface FaceUniforms {
  uFaceTex: { value: THREE.Texture };
  uFaceA: { value: THREE.Vector3 };
  uFaceB: { value: THREE.Vector3 };
  uFaceScale: { value: THREE.Vector3 };
}

const FACE_VERTEX = /* glsl */ `
#ifdef USE_SKINNING
  if (aFaceI.x < -0.5) {
    vec3 fd = vec3(0.0);
    for (int k = 0; k < 6; k++) {
      float fw = k < 3 ? uFaceA[k] : uFaceB[k - 3];
      if (fw == 0.0) continue;
      for (int j = 0; j < 4; j++) {
        float id = -aFaceI[j];
        if (id < 0.5) continue;
        fd += texelFetch(uFaceTex, ivec2(int(id) - 1, k), 0).xyz * (aFaceW[j] * fw);
      }
    }
    transformed += fd * uFaceScale;
  }
#endif
`;

/**
 * A person's own copy of the shared figure material, with face shapes. Programs are shared (one
 * cache key for every face), only the uniforms differ, and three uploads a material's uniforms
 * whenever it switches materials between draws, so each person draws with their own face.
 */
export function faceMaterial(shared: THREE.Material, face: FaceData, scale: THREE.Vector3): THREE.Material {
  const m = shared.clone();
  const u: FaceUniforms = {
    uFaceTex: { value: face.texture() },
    uFaceA: { value: new THREE.Vector3() },
    uFaceB: { value: new THREE.Vector3() },
    uFaceScale: { value: scale.clone() },
  };
  m.userData.face = u;
  m.onBeforeCompile = (shader, renderer) => {
    shared.onBeforeCompile(shader, renderer);
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 aFaceI;\nattribute vec4 aFaceW;\nuniform sampler2D uFaceTex;\nuniform vec3 uFaceA;\nuniform vec3 uFaceB;\nuniform vec3 uFaceScale;',
      )
      .replace('#include <morphtarget_vertex>', '#include <morphtarget_vertex>\n' + FACE_VERTEX);
  };
  m.customProgramCacheKey = () => `${shared.customProgramCacheKey()}|face1`;
  return m;
}

/** Copies a mesh's shape weights into its face material just before it draws. */
export function driveFace(mesh: THREE.Mesh): void {
  const u = (mesh.material as THREE.Material).userData.face as FaceUniforms | undefined;
  const inf = mesh.morphTargetInfluences;
  if (!u || !inf) return;
  u.uFaceA.value.set(inf[0] ?? 0, inf[1] ?? 0, inf[2] ?? 0);
  u.uFaceB.value.set(inf[3] ?? 0, inf[4] ?? 0, inf[5] ?? 0);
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
export function faceOffset(g: THREE.BufferGeometry, i: number, inf: ArrayLike<number>, out: THREE.Vector3): THREE.Vector3 {
  out.set(0, 0, 0);
  const face = g.userData.face as FaceData | undefined;
  const fi = g.getAttribute('aFaceI');
  const fw = g.getAttribute('aFaceW');
  if (!face || !fi || !fw) return out;
  const scale = (g.userData.faceScale as THREE.Vector3 | undefined) ?? new THREE.Vector3(1, 1, 1);
  for (let k = 0; k < inf.length; k++) {
    const w = inf[k] ?? 0;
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
