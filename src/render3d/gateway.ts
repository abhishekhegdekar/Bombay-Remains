import * as THREE from 'three';
import { GeoBuilder } from './geo';
import { Surf } from './surfaces';
import { Rng } from '../core/rng';
import { CrowdBuilder, CrowdMode, crowdMesh } from './crowd';
import { Figure, type Look } from './rig';
import { zombieLook } from './zombieRig';
import { armyTruck, car, dealCast } from './props';
import { ambulance, overturnedCar, tippedCart } from './outbreak';
import { FireLayer } from './fire';
import { canopyTree } from './flora';
import { waterStrip } from './water';
import { LightBeam } from './beam';
import { gatewayOfIndia, horseman, square } from './gatewayArch';
import { farBlock } from './masonry';
import { tajPalace, tajTower, waterfrontBlock } from './taj';

/**
 * The prologue's drone shot of South Mumbai's waterfront at sunset on day three: in from the
 * harbour over the ferries, up over the Gateway of India, down onto Apollo Bunder where the army
 * holds a line and people run for the last boats, with the Taj Mahal Palace and its tower behind.
 *
 * Built after the real layout (the Gateway on the quay facing the harbour, the Taj behind it and
 * to the left with its red central dome and corner towers, the Taj tower further left, the old
 * waterfront blocks along the road to the right) but stylised and procedural like the rest of
 * the game: no photographs, no downloaded models.
 *
 * Axes: x along the waterfront, +z out to sea; the quay edge runs along z = 0 and the sea is 2.2 m
 * below the promenade.
 */

export const SEA_Y = -2.2;

export interface GatewaySet {
  /** The harbour: a big flat strip for the water shader. */
  water: THREE.BufferGeometry;
  /** Ferries pulling away, packed with people: moved each frame. */
  ferries: THREE.Group[];
  /** The army helicopter and its searchlight. */
  heli: THREE.Group;
  rotor: THREE.Object3D;
  heliBeam: LightBeam;
  /** The army floodlight's beam over the plaza. */
  flood: LightBeam;
  /** Lights that flicker (the burning car). */
  fires: THREE.PointLight[];
  burning: FireLayer;
}

/** A Gateway ferry: white double-deck launch with a blue band and an awning over the top deck. */
function ferry(b: GeoBuilder, glow: GeoBuilder, x: number, y: number, z: number, yaw: number, packed: boolean): void {
  const g = new GeoBuilder();
  const gl = new GeoBuilder();
  g.box(4.4, 1.5, 13, 0, 0.55, 0, '#ecebe6');
  // The bow: a square turned on its corner, so it comes to a point.
  g.box(3.1, 1.5, 3.1, 0, 0.55, 6.4, '#ecebe6', 0, Math.PI / 4, 0);
  g.box(4.45, 0.35, 13.05, 0, 0.1, 0, '#2f5f9a');
  g.box(4.5, 0.12, 13.1, 0, 1.35, 0, '#c8281f');
  // The lower cabin with its row of windows, and the open upper deck under an awning.
  g.box(4.0, 1.7, 10, 0, 2.15, -0.6, '#f4f2ec');
  for (let k = 0; k < 7; k++) for (const s of [-1, 1]) (k % 3 ? gl : g).box(0.06, 0.7, 0.9, s * 2.01, 2.3, -4.6 + k * 1.35, k % 3 ? '#ffe2a8' : '#2a3038');
  g.box(4.2, 0.1, 10.4, 0, 3.05, -0.6, '#dcd8cc');
  for (const px of [-1.9, 1.9]) for (const pz of [-5.3, -1.8, 1.8, 4.2]) g.box(0.08, 1.6, 0.08, px, 3.9, pz, '#2a2a2e');
  g.box(4.4, 0.12, 10.6, 0, 4.75, -0.6, '#2f6fa8');
  g.box(0.06, 0.5, 10.2, 2.05, 3.35, -0.6, '#ecebe6');
  g.box(0.06, 0.5, 10.2, -2.05, 3.35, -0.6, '#ecebe6');
  // Lifebuoys on the cabin sides, the name board and a pennant on the awning.
  for (const s of [-1, 1]) for (const pz of [-3.2, 1.6]) g.add(new THREE.TorusGeometry(0.32, 0.09, 6, 12), '#f07a1a', s * 2.08, 2.5, pz, 0, Math.PI / 2, 0);
  for (const s of [-1, 1]) g.box(0.05, 0.4, 2.6, s * 2.04, 1.0, 3.6, '#2f5f9a');
  g.box(0.04, 1.4, 0.04, 0, 5.4, -5.6, '#2a2a2e');
  g.box(0.02, 0.4, 0.8, 0, 5.9, -6.0, '#e8641e');
  // Too many people on board: heads and shoulders packed along the rails.
  if (packed) {
    const cols = ['#c2185b', '#f4f0e6', '#3f7fd0', '#f2c230', '#2e7d6b', '#e05a47', '#e8e4d8', '#6a3a8a'];
    for (let i = 0; i < 26; i++) {
      const px = (i % 2 ? 1 : -1) * (1.2 + (i % 3) * 0.25);
      const pz = -5 + Math.floor(i / 2) * 0.75;
      g.box(0.42, 0.55, 0.3, px, 3.4, pz, cols[i % cols.length]!);
      g.ellipsoid(0.12, 0.14, 0.12, px, 3.82, pz, '#8a5a3e', 6);
    }
  }
  const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
  b.addBuilt(g.build(), m);
  glow.addBuilt(gl.build(), m);
}

/** A soldier of the cordon: olive fatigues, a helmet, standing guard. */
function soldierLook(i: number): Look {
  return {
    sex: 'm',
    skin: ['#8a5a3e', '#a8724e', '#9a6a4a', '#7a4e34'][i % 4]!,
    hair: '#1a1410',
    hairStyle: 'helmet',
    helmet: i % 3 ? '#4c5636' : '#55603e',
    top: '#556040',
    top2: '#3e4630',
    topStyle: 'uniform',
    legs: '#4f5a3a',
    shoes: '#1c1c1e',
    longSleeves: true,
    build: 1.05,
    extras: i % 2 ? ['moustache'] : [],
  };
}

/** The top of Apollo Bunder's tar, a little above the paving. */
const ROAD_TOP = 0.045;
const BAKE = new THREE.MeshBasicMaterial();

export function buildGatewaySet(scene: THREE.Scene, mat: THREE.Material, glowMat: THREE.Material, X: number): GatewaySet {
  const rng = new Rng(1924);
  const b = new GeoBuilder();
  const glow = new GeoBuilder();
  // The promenade (Apollo Bunder): stone paving out to the sea wall, the road behind it.
  b.surface = Surf.Concrete;
  b.box(560, 0.4, 900, X, -0.2, -450, '#8a8072');
  b.surface = Surf.Asphalt;
  b.box(520, 0.05, 14, X, ROAD_TOP - 0.025, -52, '#2e2f33');
  b.surface = Surf.Generic;
  for (let x = -250; x < 250; x += 6) b.box(3, 0.02, 0.15, X + x, 0.05, -52, '#d8d2c2');
  // The sea wall down to the water, and the stone balustrade along the edge, broken where the
  // jetty steps go down to the boats.
  b.surface = Surf.Rock;
  b.box(520, 2.6, 1.6, X, -1.1, -0.8, '#4f4a42');
  b.surface = Surf.Generic;
  const jetties = [-24, 24];
  for (let x = -250; x < 250; x += 2.4) {
    if (jetties.some((j) => Math.abs(x - j) < 4)) continue;
    b.box(0.3, 0.9, 0.3, X + x, 0.45, -0.3, '#a89c86');
  }
  for (const [a, c] of [[-250, -28], [-20, 20], [28, 250]] as Array<[number, number]>) b.box(c - a, 0.18, 0.4, X + (a + c) / 2, 0.95, -0.3, '#bdb29c');
  // Jetty steps down to the water.
  for (const j of jetties) for (let i = 0; i < 9; i++) b.box(6, 0.25, 0.5, X + j, -0.15 - i * 0.25, 0.25 + i * 0.5, '#7a7264');
  // Lamp posts along the promenade.
  for (let x = -120; x <= 120; x += 16) {
    if (Math.abs(x) < 20) continue;
    b.box(0.16, 4.4, 0.16, X + x, 2.2, -2.2, '#2a2a2e');
    glow.blob(0.28, X + x, 4.55, -2.2, '#ffe6b0');
  }
  // Rain trees along the road, dark canopies against the sky.
  for (let x = -180; x <= 180; x += 13) {
    if (Math.abs(x) < 30) continue;
    canopyTree(b, rng, ['#3f5f34', '#4a6a38', '#38563a'], '#4a3626', X + x, -44, x % 32 ? 1 : -1, rng.range(1.25, 1.6));
  }
  square(b, rng, X);
  gatewayOfIndia(b, glow, rng, X, -9);
  tajPalace(b, glow, rng, X - 46, -61);
  tajTower(b, glow, rng, X - 112, -86);
  for (let x = 12; x < 240; x += 24) waterfrontBlock(b, glow, rng, X + x + rng.range(-1, 1), -61, rng.range(18, 21), x < 60);
  for (let x = -250; x < -140; x += 24) waterfrontBlock(b, glow, rng, X + x, -63, 20, false);
  // The rest of South Mumbai behind: blocks and a few towers going back into the haze.
  for (let i = 0; i < 70; i++) {
    const x = X + rng.range(-260, 260);
    const z = rng.range(-130, -420);
    if (Math.abs(x - X + 60) < 90 && z > -110) continue;
    const h = rng.chance(0.12) ? rng.range(60, 120) : rng.range(14, 40);
    const w = rng.range(12, 24);
    farBlock(b, glow, rng, x, z, w, w * 0.8, h, ['#6e6660', '#7a7068', '#665f62', '#746656'][i % 4]!);
  }
  horseman(b, X - 2, -42 + 3.2);
  // Pigeons on the paving by the Gateway, as there always are; the vendors' things left where
  // they dropped them: carts, balloon bunches, a ticket kiosk for the ferries, bags and cases.
  for (let i = 0; i < 70; i++) {
    const px = X + rng.range(-18, 18);
    const pz = rng.range(-1.5, -26);
    if (Math.abs(px - X) < 9 && pz < -2 && pz > -16) continue;
    b.ellipsoid(0.1, 0.07, 0.14, px, 0.07, pz, i % 5 ? '#6a6e78' : '#8a8a90', 5, 0, rng.range(0, 6), 0);
  }
  for (const [cx, cz] of [[-15, -18], [13, -22], [-20, -6]] as Array<[number, number]>) tippedCart(b, rng, X + cx, cz);
  for (const [bx, bz] of [[16, -12], [-12, -27]] as Array<[number, number]>) {
    b.box(0.03, 1.6, 0.03, X + bx, 0.8, bz, '#d8d4c8');
    for (let k = 0; k < 6; k++) b.ellipsoid(0.22, 0.27, 0.22, X + bx + Math.sin(k * 2.4) * 0.35, 1.75 + (k % 3) * 0.22, bz + Math.cos(k * 2.4) * 0.35, ['#e04a3a', '#f2c230', '#3a8ad0', '#e05aa0', '#4ac060', '#f07a1a'][k]!, 8);
  }
  b.box(2.4, 2.4, 1.8, X + 19, 1.2, -4, '#2f6a8a');
  b.box(2.7, 0.2, 2.1, X + 19, 2.5, -4, '#c8281f');
  glow.box(1.6, 0.6, 0.05, X + 19, 1.7, -3.08, '#fff0c8');
  for (let i = 0; i < 16; i++) {
    const lx = X + (i % 2 ? 1 : -1) * rng.range(18, 30);
    const lz = rng.range(-2, -10);
    b.box(0.6, 0.4, 0.3, lx, 0.2, lz, ['#3a4250', '#5a3a2e', '#2f4a3a', '#7a2e2a', '#6a5a48'][i % 5]!, 0, rng.range(0, 3), 0);
  }
  // Ambulances drawn up by the hotel's porch, lights going.
  const onRoad = (put: () => void): void => {
    b.lift = glow.lift = ROAD_TOP;
    put();
    b.lift = glow.lift = 0;
  };
  onRoad(() => {
    ambulance(b, glow, X - 46, -56, 1, true);
    ambulance(b, glow, X - 55, -57, 1, true);
  });
  // The army on Apollo Bunder: trucks drawn up, sandbag posts either side of the plaza, coils of
  // wire, and a floodlight on a truck pointed up the road.
  armyTruck(b, X - 24, -30, 7.6, 1);
  armyTruck(b, X - 31, -31, 7.6, 2);
  armyTruck(b, X + 23, -30, 7.6, 3);
  armyTruck(b, X + 30, -32, 7.6, 4);
  for (const s of [-1, 1]) {
    for (let row = 0; row < 3; row++) {
      for (let k = 0; k < 14; k++) {
        b.ellipsoid(0.36, 0.16, 0.22, X + s * (13 + k * 0.62 + (row % 2) * 0.31), 0.16 + row * 0.3, -35, row % 2 ? '#a8987a' : '#9c8c6c', 8);
      }
    }
    for (let k = 0; k < 8; k++) b.box(1.6, 0.05, 0.05, X + s * (14 + k * 1.2), 0.55, -37.5, '#3a3a3e', 0.6 * (k % 2 ? 1 : -1), 0.3, 0);
  }
  b.box(0.3, 4.5, 0.3, X + 23, 4.5, -33.5, '#2a2c26');
  b.box(1.4, 0.9, 0.7, X + 23, 6.9, -33.5, '#2a2c26');
  glow.box(1.2, 0.7, 0.05, X + 23, 6.9, -33.86, '#f4f8ff');
  // The road beyond the line: cars left where people jumped out of them, one burning.
  for (const [cx, cz, col] of [[-14, -50, '#c8281f'], [8, -53, '#e8e4da'], [17, -49, '#2f5f9a'], [-36, -54, '#f2c230']] as Array<[number, number, string]>) {
    onRoad(() => car(b, X + cx, cz, col, cx > 0 ? 1 : -1, false, 4.2));
  }
  onRoad(() => overturnedCar(b, rng, X - 4, -56, glow));
  const burning = new FireLayer();
  burning.blaze(X - 14, 0.95, -50, 2.3, 0.7);
  burning.add(X - 13.1, 0.05, -48.9, 0.8);
  scene.add(burning.build()!);
  // Ferries: four tied up at the jetties, two pulling away packed with people.
  ferry(b, glow, X - 31, SEA_Y + 0.4, 9, 0.12, true);
  ferry(b, glow, X + 31, SEA_Y + 0.4, 9, -0.1, true);
  ferry(b, glow, X - 54, SEA_Y + 0.4, 12, 0.4, false);
  ferry(b, glow, X + 52, SEA_Y + 0.4, 14, -0.5, false);
  const main = new THREE.Mesh(b.build(), mat);
  const lit = new THREE.Mesh(glow.build(), glowMat);
  scene.add(main, lit);
  const ferries: THREE.Group[] = [];
  for (const [fx, fz, yaw] of [[-10, 40, 0.25], [22, 70, -0.15]] as Array<[number, number, number]>) {
    const fb = new GeoBuilder();
    const fg = new GeoBuilder();
    ferry(fb, fg, 0, 0, 0, 0, true);
    const grp = new THREE.Group();
    grp.add(new THREE.Mesh(fb.build(), mat), new THREE.Mesh(fg.build(), glowMat));
    grp.position.set(X + fx, SEA_Y + 0.4, fz);
    grp.rotation.y = yaw;
    grp.userData.start = grp.position.clone();
    scene.add(grp);
    ferries.push(grp);
  }
  // People, soldiers and the infected, animated by the crowd shader in one draw call.
  const crowd = new CrowdBuilder();
  const someone = dealCast(rng);
  // Families crowding the jetty steps, waiting for a boat.
  for (const j of jetties) {
    for (let i = 0; i < 10; i++) {
      const f = new Figure(someone(), BAKE, undefined, 'crowd');
      const px = X + j + rng.range(-5, 5);
      const pz = rng.range(-2.5, -9);
      crowd.add(f, px, pz, rng.range(-0.6, 0.6), { mode: rng.chance(0.3) ? CrowdMode.Phone : CrowdMode.Idle, seed: rng.range(0, 1) });
    }
  }
  // The cordon: soldiers spaced along the line facing up the road, letting people through.
  for (let i = 0; i < 14; i++) {
    const sx = X - 26 + i * 4 + rng.range(-0.4, 0.4);
    // (One of them is the man the last shot stands behind: prologueCast.ts.)
    if (i === 4) continue;
    crowd.add(new Figure(soldierLook(i), BAKE, undefined, 'crowd'), sx, -33.5, Math.PI + rng.range(-0.3, 0.3), { mode: CrowdMode.Idle, seed: rng.range(0, 1) });
  }
  // People running down from the road towards the water, between the soldiers.
  for (let i = 0; i < 22; i++) {
    // (Lanes clear of the statue's garden.)
    let lane = X - 28 + (i % 14) * 4;
    if (Math.abs(lane - (X - 2)) < 5.5) lane += 7;
    // (And of the man the last shot stands behind, who has figures of his own to run past him.)
    if (Math.abs(lane - (X - 12)) < 5) lane += 28;
    const z0 = -46 + rng.range(0, 8);
    const range = -z0 - rng.range(5, 12);
    crowd.add(new Figure(someone(), BAKE, undefined, 'crowd'), lane + rng.range(-0.8, 0.8), z0, rng.range(-0.15, 0.15), { mode: CrowdMode.Walk, seed: rng.range(0, 1), speed: rng.range(3.4, 4.6), range });
  }
  // The infected coming down the road behind them, on its tar.
  crowd.lift = ROAD_TOP;
  for (let i = 0; i < 18; i++) {
    const v = rng.int(0, 11);
    // On the road (the hotel and the old blocks stand right behind it).
    let zx = X + rng.range(-30, 40);
    if (Math.abs(zx - (X - 2)) < 5.5) zx += 9;
    const zz = rng.range(-56, -47);
    const f = new Figure(zombieLook(v % 4 === 3 ? 'brute' : 'walker', v), BAKE, undefined, 'crowd');
    crowd.add(f, zx, zz, rng.range(-0.3, 0.3), i % 4 === 0 ? { mode: CrowdMode.ZombieShuffle, seed: rng.range(0, 1) } : { mode: CrowdMode.ZombieWalk, seed: rng.range(0, 1), speed: rng.range(0.7, 1.3), range: rng.range(4, 9) });
  }
  // The people stand at the origin in the geometry and the shader walks them to their places, so
  // the mesh's bounds don't know where they are: never cull it.
  const people = crowdMesh(crowd.build());
  people.frustumCulled = false;
  scene.add(people);
  // An army helicopter circling with its searchlight on the crowd.
  const heli = new THREE.Group();
  {
    const hb = new GeoBuilder();
    hb.ellipsoid(1.3, 1.2, 3.0, 0, 0, 0, '#4a5236', 12);
    hb.ellipsoid(1.0, 0.8, 1.2, 0, 0.2, 2.2, '#1c2430', 10);
    hb.box(0.35, 0.45, 6, 0, 0.3, -4.2, '#4a5236');
    hb.box(0.1, 1.4, 0.8, 0, 0.9, -7, '#4a5236');
    for (const s of [-1, 1]) {
      hb.box(0.08, 0.08, 3.6, s * 0.9, -1.4, 0.2, '#2a2c26');
      for (const dz of [-1, 1.2]) hb.box(0.06, 0.6, 0.06, s * 0.8, -1.1, dz, '#2a2c26');
    }
    hb.box(0.4, 0.5, 0.4, 0, 1.3, 0, '#2a2c26');
    heli.add(new THREE.Mesh(hb.build(), mat));
    const rb = new GeoBuilder();
    rb.box(11, 0.05, 0.35, 0, 0, 0, '#1c1c1e');
    rb.box(0.35, 0.05, 11, 0, 0, 0, '#1c1c1e');
    const rotor = new THREE.Mesh(rb.build(), mat);
    rotor.position.y = 1.6;
    heli.add(rotor);
    const tb = new GeoBuilder();
    tb.box(0.05, 2, 0.3, 0, 0, 0, '#1c1c1e');
    tb.box(0.05, 0.3, 2, 0, 0, 0, '#1c1c1e');
    const tail = new THREE.Mesh(tb.build(), mat);
    tail.position.set(0.2, 0.9, -7);
    heli.add(tail);
    heli.userData.tail = tail;
    // Over its own set from the start: at the origin it lay across the docks of the first shot.
    heli.position.set(X, 30, -46);
    scene.add(heli);
    heli.userData.rotor = rotor;
  }
  const heliBeam = new LightBeam(60, 7, '#eef4ff');
  heliBeam.strength = 0.09;
  heliBeam.mesh.visible = true;
  scene.add(heliBeam.mesh);
  const flood = new LightBeam(70, 9, '#f4f8ff');
  flood.strength = 0.07;
  flood.mesh.visible = true;
  flood.aim(new THREE.Vector3(X + 23, 6.9, -34), new THREE.Vector3(X + 6, 0, -95));
  scene.add(flood.mesh);
  // Light: the Gateway floodlit warm from the quay, the army's floodlight, the burning car.
  const gwLight = new THREE.PointLight('#ffc98a', 130, 60, 1.3);
  gwLight.position.set(X, 2, 9);
  const fire = new THREE.PointLight('#ff8a3a', 60, 24, 1.5);
  fire.position.set(X - 14, 2.2, -50);
  scene.add(gwLight, fire);
  return {
    water: waterStrip(X - 400, X + 400, 0.8, 600, SEA_Y, '#2c6f80', false),
    ferries,
    heli,
    rotor: heli.userData.rotor as THREE.Object3D,
    heliBeam,
    flood,
    fires: [fire],
    burning,
  };
}
