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
