import * as THREE from 'three';
import { GeoBuilder } from './geo';
import { shareGeometry } from './bodyCache';
import { driverSeat, passengerSeat, sitting, takeSeat, type SeatPose } from './seating';
import { Figure, type Look } from './rig';
import { Dog } from './dogRig';
import { LOOKS, SURVIVOR_LOOKS } from './familyLooks';
import { bakeFigure } from './posedBody';

/** The family and the survivors sitting in the SUV, baked where they sit. */

/** Raj's SUV, as cars.ts builds it. */
const SUV = 4.6;

/** Someone settled in a seat of the SUV, baked where they sit into one mesh. They sit under the roof, so they cast no shadow. */
function inSeat(look: Look, mat: THREE.Material, p: SeatPose, turn: number): THREE.Group {
  const key = `${JSON.stringify(look)}|${JSON.stringify(p)}|${turn}`;
  return still(seated.get(key) ?? keepSeated(key, () => sat(look, mat, p, turn)), mat);
}

/** Everyone who rides in the SUV, as they sit there: the same seven in every scene with the SUV, so baked once. */
const seated = new Map<string, THREE.BufferGeometry>();

function keepSeated(key: string, bake: () => THREE.BufferGeometry): THREE.BufferGeometry {
  const g = bake();
  seated.set(key, g);
  return g;
}

function sat(look: Look, mat: THREE.Material, p: SeatPose, turn: number): THREE.BufferGeometry {
  // A full body, so the thigh lies on the seat and the knee bends over its edge. Bags would poke through the seat back.
  const f = new Figure({ ...look, rightArm: true, fist: undefined, extras: [...(look.extras ?? []).filter((e) => e !== 'satchel' && e !== 'backpack' && e !== 'torch'), 'seated'] }, mat);
  const [thumb, index, rest] = p.lap ? [0.25, 0.3, 0.35] as const : [0.7, 0.92, 0.95] as const;
  f.setFingers('L', thumb, index, rest);
  f.setFingers('R', thumb, index, rest);
  takeSeat(f, p);
  sitting(f, p, 0, turn);
  const b = new GeoBuilder();
  bakeFigure(f, b, 0, 0, 0);
  return b.build();
}

/** One mesh (one draw call) in a group of its own, over arrays that are kept for the next time. */
export function still(kept: THREE.BufferGeometry, mat: THREE.Material): THREE.Group {
  const out = new THREE.Group();
  const mesh = new THREE.Mesh(shareGeometry(kept), mat);
  mesh.castShadow = false;
  out.add(mesh);
  return out;
}

/** A skinned mesh's geometry as it is posed now, with the skeleton baked out. */
function posedGeometry(m: THREE.SkinnedMesh): THREE.BufferGeometry {
  const g = m.geometry.clone();
  const p = g.getAttribute('position').clone() as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...m.getVertexPosition(i, v).toArray());
  g.setAttribute('position', p);
  g.deleteAttribute('skinIndex');
  g.deleteAttribute('skinWeight');
  g.computeVertexNormals();
  const flat = g.toNonIndexed();
  g.dispose();
  return flat;
}

/** Sheru up on the bench between the back seats, sitting, nose to the road. */
function dogInSeat(mat: THREE.Material, y: number, z: number): THREE.Group {
  const key = `sheru|${y}|${z}`;
  return still(seated.get(key) ?? keepSeated(key, () => dogSat(mat, y, z)), mat);
}

function dogSat(mat: THREE.Material, y: number, z: number): THREE.BufferGeometry {
  const sheru = new Dog(mat, undefined, false);
  sheru.pose(0, 0, 0, 0, 0, 1);
  sheru.root.scale.setScalar(0.85);
  sheru.root.rotation.y = Math.PI;
  sheru.root.position.set(0, y, z);
  sheru.root.updateMatrixWorld(true);
  const b = new GeoBuilder();
  sheru.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible) return;
    if ((m as THREE.SkinnedMesh).isSkinnedMesh) b.addBuilt(posedGeometry(m as THREE.SkinnedMesh), m.matrixWorld);
    else {
      b.addBuilt(m.geometry, m.matrixWorld);
      m.geometry.dispose();
    }
  });
  return b.build();
}

/** What the family took with them, stacked behind the back seats: rucksacks, bedding, water, a carton, a tin trunk. */
function luggage(b: GeoBuilder, y: number, z: number): void {
  b.rbox(0.62, 0.26, 0.4, -0.34, y + 0.13, z, '#3d5566', 0.02, 2);
  for (const e of [-1, 1]) b.box(0.03, 0.27, 0.41, -0.34 + e * 0.2, y + 0.131, z, '#8d9096');
  b.add(new THREE.CylinderGeometry(0.12, 0.12, 0.6, 14).rotateZ(Math.PI / 2), '#8a3f3a', -0.34, y + 0.38, z);
  for (const e of [-1, 1]) b.add(new THREE.CylinderGeometry(0.124, 0.124, 0.03, 14).rotateZ(Math.PI / 2), '#d8c9a4', -0.34 + e * 0.18, y + 0.38, z);
  b.rbox(0.38, 0.32, 0.36, 0.2, y + 0.16, z, '#a57f52', 0.012, 1);
  b.box(0.06, 0.322, 0.362, 0.2, y + 0.161, z, '#c9ab7c');
  // A rucksack leaning on the carton, and two water cans.
  b.rbox(0.32, 0.36, 0.22, 0.2, y + 0.49, z + 0.02, '#5b6b3a', 0.08, 2, 0.12);
  b.rbox(0.24, 0.16, 0.08, 0.2, y + 0.42, z + 0.15, '#4c5a30', 0.03, 1, 0.12);
  for (const e of [0, 1]) {
    b.rbox(0.17, 0.3, 0.2, 0.52, y + 0.15, z - 0.12 + e * 0.23, '#8fb3c4', 0.04, 2);
    b.cylinder(0.03, 0.04, 0.52, y + 0.32, z - 0.12 + e * 0.23, '#2f5f8a', 8);
  }
}

/**
 * Seats the family (and up to 3 survivors, hidden at first) in the SUV, which faces -z: Raj at the
 * wheel on the right, Tanvi beside him, Lara behind with Sheru, and their things in the back. Each is
 * one mesh: six people and a dog cost seven draw calls, not ninety. `load` shows while the back is free.
 */
export function seatFamily(g: THREE.Group, mat: THREE.Material): { tanvi: THREE.Group; survivors: THREE.Group[]; all: THREE.Group[]; load: THREE.Group; /** Lara and Sheru. */ kids: THREE.Group[] } {
  const add = (o: THREE.Group): THREE.Group => {
    g.add(o);
    return o;
  };
  const wheel = driverSeat('suv', SUV);
  const beside = (row: 0 | 1 | 2, x: number, look: Look, turn: number): THREE.Group => add(inSeat(look, mat, passengerSeat('suv', SUV, row, x, look.height ?? 1), turn));
  const raj = add(inSeat(LOOKS.raj, mat, wheel, 0));
  const tanvi = beside(0, -wheel.x, LOOKS.tanvi, -0.12);
  const lara = beside(1, 0.5, LOOKS.lara, -0.45);
  const survivors = [
    beside(1, -0.5, LOOKS[SURVIVOR_LOOKS[0]!], 0.35),
    beside(2, -0.38, LOOKS[SURVIVOR_LOOKS[1]!], 0.2),
    beside(2, 0.38, LOOKS[SURVIVOR_LOOKS[3]!], -0.2),
  ];
  for (const s of survivors) s.visible = false;
  const bench = passengerSeat('suv', SUV, 1, 0);
  const things = new GeoBuilder();
  luggage(things, bench.hipY - 0.085, passengerSeat('suv', SUV, 2, 0).hipZ - 0.1);
  const load = add(still(things.build(), mat));
  const sheru = add(dogInSeat(mat, bench.hipY - 0.085, bench.hipZ - 0.02));
  return { tanvi, survivors, all: [raj, tanvi, lara, sheru, ...survivors], load, kids: [lara, sheru] };
}
