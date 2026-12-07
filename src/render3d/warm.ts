import * as THREE from 'three';

/**
 * Compiles the shaders for everything in a scene, including meshes that are hidden now
 * (pools of zombies, power-ups, set pieces), so their first appearance doesn't stall a frame.
 * WebGLRenderer.compile only looks at visible objects, so hidden ones are shown for the call.
 */
export function warmScene(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
  const hidden: THREE.Object3D[] = [];
  scene.traverse((o) => {
    // Glows, halos and light shafts are light, not matter: they cast no shadow. Each one that did
    // cost a draw in the shadow pass and stamped a dark disc under a lamp.
    const m = o as THREE.Mesh;
    if (m.isMesh && m.castShadow && glowing(m.material)) m.castShadow = false;
    if (!o.visible) {
      hidden.push(o);
      o.visible = true;
    }
  });
  try {
    gl.compile(scene, camera);
  } catch (err) {
    console.warn('Shader warm-up skipped', err);
  } finally {
    for (const o of hidden) o.visible = false;
  }
}

/** An unlit see-through or additive material: a glow, never a solid. */
function glowing(mat: THREE.Material | THREE.Material[]): boolean {
  const all = Array.isArray(mat) ? mat : [mat];
  return all.every((x) => (x as THREE.MeshBasicMaterial).isMeshBasicMaterial && (x.transparent || x.blending === THREE.AdditiveBlending));
}
