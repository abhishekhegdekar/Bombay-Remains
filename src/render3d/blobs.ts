import * as THREE from 'three';
import { blobTexture } from './shadows';

/**
 * Contact shadows for crowds: one instanced draw for every soft dark patch under a group of
 * people, zombies or a dog, whatever the graphics quality.
 *
 * A shadow map alone leaves people looking pasted on: its shadow falls a body length away, and
 * where the sun is behind the camera it hides under the body. The patch right under the feet is
 * what tells the eye a body stands on the ground, so everyone gets one, on every quality. Each
 * patch has its own strength (it fades as a body lifts off the ground, or under a shadow map,
 * where it only needs to be a touch).
 *
 * Fill it every frame between begin() and end(). Geometry, texture and material are shared.
 */

let blobMat: THREE.MeshBasicMaterial | null = null;
const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

function material(): THREE.MeshBasicMaterial {
  if (blobMat) return blobMat;
  blobMat = new THREE.MeshBasicMaterial({
    color: 0x000000, map: blobTexture(), transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  // The instance colour's red channel is the patch's strength: it scales alpha, not colour.
  blobMat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#ifdef USE_COLOR\n  diffuseColor.a *= vColor.r;\n#endif');
  };
  blobMat.customProgramCacheKey = () => 'blob-layer';
  return blobMat;
}

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpP = new THREE.Vector3();
const tmpS = new THREE.Vector3();
const tmpC = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

export class BlobLayer {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;

  constructor(readonly max: number) {
    this.mesh = new THREE.InstancedMesh(blobGeo, material(), max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, tmpC.setRGB(1, 1, 1));
    this.mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.renderOrder = 1;
    this.mesh.name = 'blob-layer';
    this.mesh.userData.shared = true;
  }

  /** How many patches are filled in this frame. */
  get count(): number {
    return this.n;
  }

  begin(): void {
    this.n = 0;
  }

  /**
   * One patch centred at (x, y, z), `sx` wide across `yaw` and `sz` long along it, `strength` 0–1.
   * Returns false when the layer is full.
   */
  add(x: number, y: number, z: number, sx: number, sz: number, strength: number, yaw = 0): boolean {
    if (this.n >= this.max || strength <= 0.01) return this.n < this.max;
    tmpQ.setFromAxisAngle(UP, yaw);
    tmpM.compose(tmpP.set(x, y, z), tmpQ, tmpS.set(sx, 1, sz));
    this.mesh.setMatrixAt(this.n, tmpM);
    this.mesh.setColorAt(this.n, tmpC.setRGB(Math.min(1, strength), 0, 0));
    this.n++;
    return true;
  }

  end(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.dispose();
  }
}

/**
 * How strong a person's contact patch is: full where nothing else grounds them, a lighter touch
 * under a shadow map, fading as the feet leave the ground (`lift` in metres).
 */
export function blobStrength(shadowMap: boolean, lift = 0): number {
  const base = shadowMap ? 0.52 : 0.7;
  return base * Math.max(0, 1 - lift / 1.2);
}
