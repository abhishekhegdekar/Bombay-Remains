import * as THREE from 'three';
import { GeoBuilder } from './geo';
import type { HandPlace } from './limbs';
import { drapeRibbon } from './posedBody';
import type { Trunk } from './stances';

export type SlungId = 'bat' | 'machete' | 'axe';

/** Where it runs across his back, from his waist: past the right shoulder, down to the left hip. */
const TOP = [0.15, 0.57] as const;
const LOW = [-0.17, 0.02] as const;
/** Half the thickness of each as it lies there. */
const DEEP: Record<SlungId, number> = { bat: 0.024, machete: 0.012, axe: 0.02 };
const LEATHER = '#4a321f';

/**
 * Raj's weapon on his back, worn like a sword: the handle over the right shoulder, the head at the
 * left hip, its flat against him. It lies in a leather holster cut to his own back (a stiff strip
 * with two loops, on a belt over the shoulder and round the ribs), so nothing stands off his shirt.
 * Goes on his torso.
 */
export class BackWeapon {
  readonly group = new THREE.Group();
  readonly meshes: Record<SlungId, THREE.Mesh>;
  /** How his hand goes to the handle. */
  readonly reach: HandPlace;

  constructor(from: Record<SlungId, THREE.Mesh>, leather: THREE.Material, trunk: Trunk) {
    this.meshes = { bat: from.bat.clone(), machete: from.machete.clone(), axe: from.axe.clone() };
    // The line that clears his back all the way down, scarf and all, and touches it twice.
    const along = (q: number): [number, number] => [TOP[0] + (LOW[0] - TOP[0]) * q, TOP[1] + (LOW[1] - TOP[1]) * q];
    const skin = (x: number, y: number): number => trunk.back(Math.max(-0.13, Math.min(0.13, x)), Math.max(-0.02, Math.min(0.44, y)));
    const pts = Array.from({ length: 13 }, (_, i) => ({ q: 0.18 + (i / 12) * 0.82, z: skin(...along(0.18 + (i / 12) * 0.82)) }));
    let [z0, z1, best] = [0, 0, Infinity];
    for (const a of pts) for (const b of pts) {
      if (b.q - a.q < 0.3) continue;
      const m = (b.z - a.z) / (b.q - a.q);
      const [u, v] = [a.z - m * a.q, a.z + m * (1 - a.q)];
      if (pts.some((p) => u + m * p.q > p.z + 1e-4)) continue;
      const gap = pts.reduce((s, p) => s + p.z - (u + m * p.q), 0);
      if (gap < best) [z0, z1, best] = [u, v, gap];
    }
    if (best === Infinity) z0 = z1 = Math.min(...pts.map((p) => p.z));
    const PLATE = 0.022;
    const top = new THREE.Vector3(TOP[0], TOP[1], z0 - PLATE);
    const down = new THREE.Vector3(LOW[0], LOW[1], z1 - PLATE).sub(top).normalize();
    const out = new THREE.Vector3(0, 0, 1).addScaledVector(down, -down.z).normalize();
    this.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(out, new THREE.Vector3().crossVectors(down, out), down));
    this.group.position.copy(top);
    // (A bat is flat across its x, a blade across its y.)
    this.meshes.machete.rotation.z = this.meshes.axe.rotation.z = Math.PI / 2;
    // (Out of his back is the group's -x.)
    for (const id of Object.keys(DEEP) as SlungId[]) this.meshes[id].position.x = -DEEP[id];
    const b = new GeoBuilder();
    b.rbox(0.012, 0.085, 0.44, 0.004, 0, 0.36, LEATHER, 0.005, 1);
    for (const [z, w] of [[0.2, 0.034], [0.5, 0.05]] as const) {
      b.add(new THREE.TorusGeometry(0.05, 0.0075, 6, 20).scale(0.62, 1.12, w / 0.015), '#5d4029', -0.02, 0, z);
      b.rbox(0.008, 0.026, 0.026, -0.052, 0, z, '#b9975a', 0.003, 1);
    }
    this.group.add(...Object.values(this.meshes), new THREE.Mesh(b.build(), leather));
    this.belt = new THREE.Mesh(strap(trunk), leather);
    this.reach = { at: top.clone().addScaledVector(down, 0.02), fingers: new THREE.Vector3(-0.35, -0.5, -0.6).normalize(), palm: new THREE.Vector3(-0.7, 0.3, 0.3).normalize(), pole: new THREE.Vector3(0.7, 0.9, 0.35) };
  }

  /** The belt it hangs on, on his torso whether the weapon is there or in his hand. */
  readonly belt: THREE.Mesh;

  show(id: SlungId, on = true): void {
    for (const k of Object.keys(this.meshes) as SlungId[]) this.meshes[k].visible = on && k === id;
  }
}

/** Over the right shoulder and down across the chest to the left ribs, and up the back again. */
function strap(t: Trunk): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const path = (q: number): [number, number] => [0.135 - q * 0.3, 0.47 - q * 0.38];
  b.add(drapeRibbon(path, t.front, 0.036, 0, 0.016), LEATHER, 0, 0, 0);
  b.add(drapeRibbon(path, t.back, 0.036, 0, -0.016), LEATHER, 0, 0, 0);
  const [x, y] = path(0.42);
  b.rbox(0.045, 0.05, 0.01, x, y, t.front(x, y) + 0.022, '#b9975a', 0.003, 1, 0, 0, 0.66);
  return b.build();
}
