/**
 * What people at the story's stops hold: Kale's men their cricket bats, one of them a shotgun, a
 * grandmother her rolling pin, a priest his lamp. Things for the fist stand on the origin with their
 * handle along y (Figure.holdInFist); the guns lie along x.
 */
import * as THREE from 'three';
import type { Held } from './company';
import { addSteelGlint } from './finish';
import { GeoBuilder } from './geo';
import { handRadio } from './handRadio';
import type { Figure } from './rig';
import { Surf } from './surfaces';
import { dressWeapons, weaponModel } from './weapons';

/** Held across the body in both hands (or over the knees), not in the fist. */
export const LONG: ReadonlySet<Held> = new Set<Held>(['shotgun', 'rifle']);

let steel: THREE.MeshLambertMaterial | null = null;
/** The one material the bats share with the game's own weapons. */
function batMaterial(): THREE.MeshLambertMaterial {
  if (!steel) {
    steel = new THREE.MeshLambertMaterial({ vertexColors: true });
    addSteelGlint(steel);
    dressWeapons(steel);
  }
  return steel;
}

function shape(kind: Exclude<Held, 'bat' | 'lantern'>): THREE.BufferGeometry {
  if (kind === 'wireless') return handRadio();
  const b = new GeoBuilder();
  b.surface = Surf.None;
  const wood = '#6a4a2c';
  const iron = '#2c3034';
  const rod = (r: number, len: number, y: number, col: string, r2 = r): void => b.cylinder(r, len, 0, y, 0, col, 12, r2);
  switch (kind) {
    case 'shotgun':
      for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(0.0135, 0.0135, 0.72, 10).rotateZ(Math.PI / 2), iron, 0.3, 0.018, s * 0.0135);
      b.rbox(0.2, 0.05, 0.05, -0.1, 0.005, 0, '#4a4e52', 0.01, 1);
      b.rbox(0.28, 0.045, 0.045, 0.16, -0.012, 0, wood, 0.018, 2);
      b.rbox(0.34, 0.075, 0.042, -0.35, -0.045, 0, wood, 0.018, 2, 0, 0, 0.24);
      b.add(new THREE.TorusGeometry(0.03, 0.005, 6, 12), iron, -0.13, -0.035, 0);
      break;
    case 'rifle':
      b.add(new THREE.CylinderGeometry(0.011, 0.011, 0.62, 10).rotateZ(Math.PI / 2), iron, 0.42, 0.015, 0);
      b.rbox(0.62, 0.05, 0.045, 0.16, -0.006, 0, wood, 0.018, 2);
      b.rbox(0.36, 0.08, 0.044, -0.32, -0.045, 0, wood, 0.018, 2, 0, 0, 0.2);
      b.rbox(0.16, 0.03, 0.05, -0.04, 0.024, 0, iron, 0.008, 1);
      b.add(new THREE.CylinderGeometry(0.006, 0.006, 0.06, 8).rotateX(Math.PI / 2), iron, -0.08, 0.03, 0.04);
      b.rbox(0.07, 0.07, 0.03, 0.02, -0.05, 0, iron, 0.008, 1);
      b.box(0.008, 0.03, 0.006, 0.7, 0.04, 0, iron);
      break;
    case 'pin':
      rod(0.027, 0.24, 0.16, '#c49a68');
      for (const y of [0, 0.32]) rod(0.014, 0.09, y, '#a87c4c', 0.011);
      break;
    case 'spanner':
      b.rbox(0.032, 0.62, 0.014, 0, 0.18, 0, '#8d949a', 0.006, 1);
      for (const [y, s] of [[0.52, 1], [-0.15, -1]] as const) {
        b.add(new THREE.TorusGeometry(0.036, 0.016, 8, 16, Math.PI * 1.45), '#8d949a', 0, y + s * 0.02, 0, 0, 0, s > 0 ? -0.72 : 2.4);
      }
      break;
    case 'iron':
      // The bent kind: a long bar with a wheel-nut socket turned out at its end, the other end beaten flat.
      rod(0.0165, 0.6, 0.2, '#b4bbc0');
      b.add(new THREE.CylinderGeometry(0.017, 0.017, 0.13, 8).rotateZ(Math.PI / 2), '#b4bbc0', 0.055, 0.495, 0);
      b.add(new THREE.CylinderGeometry(0.031, 0.031, 0.06, 8).rotateZ(Math.PI / 2), '#8d949a', 0.13, 0.495, 0);
      b.rbox(0.04, 0.07, 0.01, 0, -0.13, 0, '#cfd4d7', 0.003, 1);
      break;
    case 'shovel':
      rod(0.018, 1.05, 0.3, '#8a6a42');
      b.rbox(0.12, 0.03, 0.03, 0, -0.23, 0, '#8a6a42', 0.012, 1);
      b.rbox(0.24, 0.32, 0.02, 0, 0.95, 0.012, '#4c5054', 0.03, 2, 0.12);
      break;
    case 'spear':
      rod(0.016, 2.0, 0.35, '#7a5a34', 0.013);
      for (const [x, h] of [[0, 0.2], [-0.035, 0.15], [0.035, 0.15]] as const) b.cylinder(0.006, h, x, 1.35 + h / 2, 0, '#8d949a', 8, 0.001);
      b.cylinder(0.02, 0.09, 0, 1.32, 0, '#4c5054', 10);
      break;
    case 'biscuit':
      b.cylinder(0.027, 0.012, 0, 0.03, 0.02, '#c48a44', 14);
      break;
    case 'flask':
      rod(0.045, 0.24, 0.04, '#b8342c');
      rod(0.034, 0.06, 0.19, '#d8d2c4');
      rod(0.046, 0.02, -0.08, '#c8ccd0');
      break;
  }
  b.surface = Surf.Generic;
  return b.build();
}

/** A storm lantern hanging from its wire, the handle at the origin. */
function lamp(b: GeoBuilder, glow: GeoBuilder): void {
  b.surface = Surf.None;
  b.tube([[-0.07, -0.13, 0], [0, 0, 0], [0.07, -0.13, 0]], 0.006, '#3a3d40', 0.5, 6);
  b.cylinder(0.085, 0.045, 0, -0.15, 0, '#7a2f24', 14, 0.03);
  for (const s of [-1, 1]) b.tube([[s * 0.075, -0.17, 0], [s * 0.1, -0.26, 0], [s * 0.075, -0.35, 0]], 0.007, '#3a3d40', 0.3, 6);
  b.cylinder(0.088, 0.08, 0, -0.39, 0, '#7a2f24', 14, 0.078);
  b.surface = Surf.Generic;
  glow.lathe([[0.045, 0], [0.068, 0.075], [0.04, 0.17]], 0, -0.35, 0, '#ffdf9c', 1, 14);
}

/** Puts it in their hands. `light` is where a lamp's own light goes; the caller made it. */
export class InHand {
  readonly mesh: THREE.Object3D;

  constructor(readonly kind: Held, private readonly f: Figure, mat: THREE.Material, glowMat: THREE.Material, private readonly light?: THREE.PointLight) {
    if (kind === 'bat') {
      const m = new THREE.Mesh(weaponModel('bat').rotateX(-Math.PI / 2), batMaterial());
      this.mesh = m;
      f.holdInFist(m, Math.PI / 2);
    } else if (kind === 'lantern') {
      const [b, g] = [new GeoBuilder(), new GeoBuilder()];
      lamp(b, g);
      const flame = new THREE.Mesh(g.build(), glowMat);
      flame.userData.noCast = true;
      this.mesh = new THREE.Group().add(new THREE.Mesh(b.build(), mat), flame);
      f.root.add(this.mesh);
    } else {
      const m = new THREE.Mesh(shape(kind), mat);
      this.mesh = m;
      if (LONG.has(kind)) f.torso.add(m);
      else f.holdInFist(m, kind === 'wireless' ? 0.7 : undefined);
      if (kind === 'iron') {
        // And in the other hand, by its neck, the flask of tea.
        const tea = new THREE.Mesh(shape('flask'), mat);
        tea.position.copy(f.holdR).setX(-f.holdR.x);
        tea.position.y -= 0.17;
        tea.castShadow = true;
        f.handL.add(tea);
      }
    }
    this.mesh.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && !o.userData.noCast) o.castShadow = true;
    });
  }

  /** After the pose: a lamp hangs straight down from the hand, whatever the hand does. */
  update(t: number): void {
    if (this.kind !== 'lantern') return;
    const { root, handR } = this.f;
    root.updateMatrixWorld(true);
    const at = handR.localToWorld(this.f.holdR.clone());
    if (this.light) this.light.position.set(at.x, at.y - 0.3, at.z);
    this.mesh.position.copy(root.worldToLocal(at));
    this.mesh.rotation.set(Math.sin(t * 1.9) * 0.05, 0, Math.sin(t * 1.5 + 1) * 0.06);
    this.mesh.scale.setScalar(1 / root.scale.x);
  }
}
