import * as THREE from 'three';
import { GeoBuilder } from './geo';
import type { HandPlace } from './limbs';

export type SlungId = 'bat' | 'machete' | 'axe';

/** Where the handle of a weapon on Raj's back is, from his waist, and how his hand goes to it. */
const HANDLE = new THREE.Vector3(0.19, 0.6, -0.17);
export const REACH: HandPlace = { at: HANDLE.clone(), fingers: new THREE.Vector3(-0.35, -0.5, -0.6).normalize(), palm: new THREE.Vector3(-0.7, 0.3, 0.3).normalize(), pole: new THREE.Vector3(0.7, 0.9, 0.35) };

/**
 * Raj's weapon on his back, worn like a sword: the handle over the right shoulder, the head at the
 * left hip, its flat to his shirt, through a leather loop. Goes on his torso.
 */
export class BackWeapon {
  readonly group = new THREE.Group();
  readonly meshes: Record<SlungId, THREE.Mesh>;

  constructor(from: Record<SlungId, THREE.Mesh>, leather: THREE.Material) {
    this.meshes = { bat: from.bat.clone(), machete: from.machete.clone(), axe: from.axe.clone() };
    const down = new THREE.Vector3(-0.5, -0.86, -0.03).normalize();
    const out = new THREE.Vector3(0, 0, 1).addScaledVector(down, -down.z).normalize();
    this.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(out, new THREE.Vector3().crossVectors(down, out), down));
    this.group.position.copy(HANDLE);
    // (A bat is flat across its x, a blade across its y.)
    this.meshes.machete.rotation.z = this.meshes.axe.rotation.z = Math.PI / 2;
    const strap = new GeoBuilder();
    strap.add(new THREE.TorusGeometry(0.052, 0.006, 6, 20).scale(0.6, 1.25, 2.4), '#4e3521', 0, 0, 0.3);
    this.group.add(...Object.values(this.meshes), new THREE.Mesh(strap.build(), leather));
  }

  show(id: SlungId, on = true): void {
    for (const k of Object.keys(this.meshes) as SlungId[]) this.meshes[k].visible = on && k === id;
  }
}
