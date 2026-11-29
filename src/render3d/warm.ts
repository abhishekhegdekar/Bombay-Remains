import * as THREE from 'three';

/**
 * Compiles the shaders for everything in a scene, including meshes that are hidden now
 * (pools of zombies, power-ups, set pieces), so their first appearance doesn't stall a frame.
 * WebGLRenderer.compile only looks at visible objects, so hidden ones are shown for the call.
 */
export function warmScene(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
  const hidden: THREE.Object3D[] = [];
  scene.traverse((o) => {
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
