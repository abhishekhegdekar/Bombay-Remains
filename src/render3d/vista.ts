import type * as THREE from 'three';
import type { SetKit } from './checkpoints';
import { DAM_LIGHT, DamStop } from './damStop';
import { GeoBuilder } from './geo';
import { ROPE_LIGHT, RopeStop } from './ropeStop';

/** A stop of the story with a whole country behind it, the same one that is played there. */
export interface Vista {
  readonly group: THREE.Object3D;
  /** What stands where the camera has it, and not where the place is: a rainbow. */
  readonly sky: THREE.Object3D | null;
  update(t: number, dt: number, camera: THREE.Camera): void;
  dispose(): void;
}

/** What the stage gives it to be made from. */
export interface VistaSet {
  kit: SetKit;
  mat: THREE.Material;
  glowMat: THREE.Material;
  /** What was done there has been done. */
  after: boolean;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
}

interface VistaLight { sky: string; hemiSky: string; hemiGround: string; hemi: number; sun: string; sunI: number; fog: [near: number, far: number] }

/** The dam on the north road, Tiger Point on the south: their light, how far there is to see, and the place itself. */
export const VISTAS = {
  dam: {
    far: 2600,
    light: (after: boolean): VistaLight => DAM_LIGHT[after ? 'after' : 'before'],
    make: (s: VistaSet): Vista => new DamStop(s.kit, s.mat, GeoBuilder.leafFine, s.after, s.sun, s.hemi, DAM_LIGHT[s.after ? 'after' : 'before'].sky),
  },
  ropeway: {
    far: 4400,
    light: (): VistaLight => ROPE_LIGHT,
    make: (s: VistaSet): Vista => new RopeStop(s.kit, s.mat, s.glowMat, GeoBuilder.leafFine, s.after, s.sun),
  },
} as const;
export const isVista = (bg: string): bg is keyof typeof VISTAS => bg in VISTAS;
