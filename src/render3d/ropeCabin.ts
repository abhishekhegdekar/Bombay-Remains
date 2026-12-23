import * as THREE from 'three';
import { Rng } from '../core/rng';
import { CrowdBuilder, crowdMesh, CrowdMode } from './crowd';
import { EXTRA_LOOKS } from './extraLooks';
import type { GeoBuilder } from './geo';
import { NAMED } from './namedLooks';
import { Figure } from './rig';
import { CABIN_FLOOR } from './ropeWorks';

/** The school trip from Akola, Om last; and where each of them stands in the cabin: across, along, and which way. */
export const SIX = [...['trip1', 'trip2', 'trip3', 'trip4', 'trip5'].map((k) => EXTRA_LOOKS[k]!), NAMED.Om!];
export const WINDOWS: ReadonlyArray<readonly [number, number, number]> = [[0.72, 0.85, 0.9], [0.74, -0.8, 1.9], [-0.7, 0.75, -1.2], [-0.72, -0.75, -1.9], [0.25, 1.12, 0.1], [-0.3, 1.1, -0.2]];
/** The seats they stand on, to see out. */
export const SEAT = CABIN_FLOOR + 0.3;

/** All of them at the windows, up on the seats, in one draw: for far off. */
export function atWindows(mat: THREE.Material, low: boolean): THREE.Mesh {
  const rng = new Rng(616);
  const crowd = new CrowdBuilder();
  SIX.forEach((look, i) => {
    if (low && i % 2) return;
    const [x, z, ry] = WINDOWS[i]!;
    crowd.add(new Figure(look, mat, undefined, 'crowd'), x, z, ry, { mode: i % 3 ? CrowdMode.Idle : CrowdMode.Cheer, seed: rng.next() }, SEAT);
  });
  const m = crowdMesh(crowd.build());
  m.frustumCulled = false;
  m.castShadow = false;
  return m;
}

/** The cabin's glass, over whoever is behind it. */
export function panes(glass: GeoBuilder): THREE.Mesh {
  const m = new THREE.Mesh(glass.build(), new THREE.MeshBasicMaterial({ color: '#d8eef6', transparent: true, opacity: 0.16, depthWrite: false }));
  m.renderOrder = 3;
  m.userData.backdrop = m.userData.ownsMaterial = true;
  return m;
}
