import * as THREE from 'three';
import { GeoBuilder, setMesh } from './geo';
import { LOOKS } from './familyLooks';
import { SceneRide } from './sceneRide';
import { Rng } from '../core/rng';
import { MAPS } from '../data/maps';
import { buildBay } from './bay';
import { buildHospital } from './hospital';
import { NightStreet } from './nightStreet';
import { buildStation } from './station';
import type { Caption } from './cinematic';

/**
 * "Three Days Before": the prologue that shows how the outbreak reached Mumbai, before the siren
 * night of the opening. Five short shots, each on its own small set, far enough apart that the
 * fog hides one from the next:
 *   1. the docks at night, a cargo ship nobody expected, a cold container with its doors open (docks.ts);
 *   2. Raj's kaali-peeli taxi with his last fare of the night, a dock worker burning with fever;
 *   3. the hospital next morning, ambulances queued, and Dr Meera at the casualty door;
 *   4. day two, a railway platform, and the first attack in a crowd;
 *   5. day three at sunset, a drone shot in from the harbour over the Gateway of India to the army
 *      cordon on Apollo Bunder, the Taj behind (gateway.ts);
 *   6. that night, 2:40 am, the city's lights going out block by block.
 * The ship, the hospital and the station are made up and carry no real names; the waterfront in
 * shot 5 follows the real one.
 */

export const PROLOGUE_LEN = 58;

/** Where each shot's set stands (x offset), so the camera can cut between them. */
export const SET_X: readonly number[] = [0, 400, 800, 1200, 2600, 1600];
/** When each shot starts, seconds. */
export const SHOT_AT: readonly number[] = [0, 9.5, 18, 27, 36, 48];

export const PROLOGUE_CAPTIONS: Caption[] = [
  { from: 0.3, to: 1.7, text: 'Three days before' },
  { from: 1.9, to: 5.5, text: 'Mumbai docks, after midnight. A cargo ship nobody was expecting comes in.' },
  { from: 5.8, to: 9.4, text: 'Hold 4. The men in white suits pay triple, and nobody may read the labels.' },
  { from: 10.2, to: 13.9, text: 'Raj takes one last fare: a dock worker, shivering and burning up.' },
  { from: 14.3, to: 17.8, text: 'He drops him at the hospital, and drives home to sleep.' },
  { from: 18.6, to: 22.3, text: 'By morning the casualty ward is full.' },
  { from: 22.7, to: 26.8, text: 'Dr Meera: “They are not getting better. They are getting up.”' },
  { from: 27.6, to: 31.4, text: 'Day two. It reaches the trains.' },
  { from: 31.8, to: 35.6, text: 'Nobody on the news will say what it is.' },
  { from: 36.8, to: 41, text: 'Day three, sunset. The army closes off South Mumbai.' },
  { from: 41.4, to: 47.4, text: 'At the Gateway of India, thousands wait for the last ferries out.' },
  { from: 48.6, to: 52.4, text: 'That night. 2:40 in the morning.' },
  { from: 52.8, to: 57.6, text: 'The lights start going out, one suburb at a time. Not Sion. Not yet.' },
];

export interface PrologueSets {
  /** Glow meshes of the skyline, switched off one after another in the blackout. */
  blackout: THREE.Mesh[];
  bayWater: THREE.ShaderMaterial;
  /** The lights on the ambulances' roofs. */
  blinkers: THREE.PointLight[];
  /** Raj's taxi, which drives through shot 2. */
  taxi: THREE.Group;
  taxiRide: SceneRide;
  /** The taxi's street. */
  street: NightStreet;
}

export function buildPrologueSets(gl: THREE.WebGLRenderer, scene: THREE.Scene, mat: THREE.Material, glowMat: THREE.Material): PrologueSets {
  const rng = new Rng(3301);
  const blinkers: THREE.PointLight[] = [];
  const add = (b: GeoBuilder, glow = false): THREE.Mesh => {
    const m = glow ? new THREE.Mesh(b.build(), glowMat) : setMesh(b, mat);
    scene.add(m);
    return m;
  };
  const lamp = (col: string, i: number, d: number, x: number, y: number, z: number): THREE.PointLight => {
    const p = new THREE.PointLight(col, i, d, 1.5);
    p.position.set(x, y, z);
    scene.add(p);
    return p;
  };

  // 2. The street the taxi comes down: three days before, so nothing is broken yet and half the windows are lit.
  const street = new NightStreet(gl, mat, 9, { from: 28, blocks: GeoBuilder.leafFine ? 7 : 5, seed: 5200, style: { ...MAPS.mumbai.style, litRate: 0.34, taxis: false }, steady: true });
  street.group.position.x = SET_X[1]!;
  scene.add(street.group);
  const taxi = new THREE.Group();
  const taxiRide = new SceneRide('cab', undefined, mat, { top: '#1c2438', low: '#8a7a6a', ground: '#101014', lamps: 0.8, night: true }, LOOKS.raj);
  taxiRide.group.rotation.y = Math.PI;
  taxiRide.lamps(1);
  taxi.add(taxiRide.group);
  // Headlights pooled on the road ahead of it.
  const head = new THREE.SpotLight('#fff2d8', 90, 30, 0.5, 0.6, 1.2);
  head.position.set(0, 0.8, 1.8);
  head.target.position.set(0, 0, 12);
  taxi.add(head, head.target);
  taxi.position.set(SET_X[1]! + 2, 0, -120);
  scene.add(taxi);

  // 3. The hospital, the next morning (hospital.ts).
  {
    const X = SET_X[2]!;
    const h = buildHospital(rng, mat);
    for (const m of [add(h.solid), add(h.glow, true), h.crowd, ...(h.signs ? [h.signs] : [])]) {
      m.position.x = X;
      scene.add(m);
    }
    for (const [i, bar] of h.bars.entries()) blinkers.push(lamp(i % 2 ? '#ff4a32' : '#4a78ff', 0, 11, X + bar.x, 2.9, bar.z));
    lamp('#dceee2', 9, 16, X, 3.1, -22.5);
  }

  // 4. The railway platform at dusk, with a local held at it (station.ts).
  {
    const X = SET_X[3]!;
    const s = buildStation(rng);
    const parts = [add(s.solid), add(s.glow, true), ...(s.signs ? [s.signs] : [])];
    if (s.signs) scene.add(s.signs);
    for (const m of parts) m.position.x = X;
    for (let z = 10; z > -120; z -= 40) lamp('#fff0d8', 30, 22, X, 4.5, z);
  }

  // 5. The bay from a rooftop on the hill, its lights in blocks that go dark one after another (bay.ts).
  const bay = buildBay(rng);
  const dark = add(bay.solid);
  const blackout = bay.glows.map((g) => add(g, true));
  for (const m of [dark, bay.water, ...blackout]) {
    m.position.x = SET_X[5]!;
    scene.add(m);
  }
  return { blackout, bayWater: bay.water.material as THREE.ShaderMaterial, blinkers, taxi, taxiRide, street };
}
