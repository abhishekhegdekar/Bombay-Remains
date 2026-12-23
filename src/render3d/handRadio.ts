import type * as THREE from 'three';
import { GeoBuilder } from './geo';

/** An army walkie-talkie, small enough for the fist: a speaker grille, a dial, a rubber aerial. */
export function handRadio(): THREE.BufferGeometry {
  const b = new GeoBuilder();
  b.rbox(0.062, 0.17, 0.038, 0, 0.035, 0, '#262a26', 0.008, 2);
  b.rbox(0.048, 0.052, 0.006, 0, 0.082, 0.019, '#15171a', 0.002, 1);
  for (let i = 0; i < 4; i++) b.box(0.036, 0.004, 0.003, 0, 0.066 + i * 0.011, 0.0225, '#4a504a');
  b.cylinder(0.009, 0.018, -0.018, 0.126, 0, '#3a3f3a', 10);
  b.cylinder(0.0065, 0.13, 0.019, 0.182, -0.004, '#121316', 10, 0.0045);
  b.box(0.008, 0.04, 0.02, -0.033, 0.045, 0, '#8a3a2a');
  return b.build();
}
