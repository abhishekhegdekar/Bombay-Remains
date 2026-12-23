import * as THREE from 'three';
import { STORY_ROAD } from '../data/story';
import { buildBlock, CHUNK_M } from './city';
import { FireLayer } from './fire';
import { GeoBuilder, setMesh } from './geo';
import { SceneRide } from './sceneRide';
import { Surf } from './surfaces';
import { Rng } from '../core/rng';
import { car } from './props';
import type { Caption } from './cinematic';

/**
 * "Three Days Before": the prologue that shows how the outbreak reached Mumbai, before the siren
 * night of the opening. Five short shots, each on its own small set, far enough apart that the
 * fog hides one from the next:
 *   1. the docks at night, a cargo ship nobody expected, a container with its seal broken;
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
  { from: 0.6, to: 4.4, text: 'Three days before' },
  { from: 4.8, to: 9.2, text: 'Mumbai docks, after midnight. A cargo ship nobody was expecting comes in.' },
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
  /** Ambulance and train lights that blink. */
  blinkers: THREE.PointLight[];
  /** Raj's taxi, which drives through shot 2. */
  taxi: THREE.Group;
  taxiRide: SceneRide;
  /** The broken container door in shot 1, which swings. */
  door: THREE.Mesh;
  /** What burns in the taxi's street. */
  streetFires: FireLayer;
}

const CONTAINER = ['#b5361d', '#2e6fb7', '#2f8a6a', '#d8a530', '#8a8f96', '#6a3f8a', '#c86a2a'];

/** One container's pressed-steel skin, folded once and shared: ribbed sides and end, flat roof. */
let ribs: { side: THREE.BufferGeometry; end: THREE.BufferGeometry } | null = null;
function pressed(len: number, h: number, folds: number): THREE.BufferGeometry {
  // Trapezoid ribs, as they are rolled: out, along, in, along.
  const n = folds * 4;
  const g = new THREE.PlaneGeometry(len, h, n, 1);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setZ(i, (i % (n + 1)) % 4 < 2 ? 0 : -0.07);
  g.computeVertexNormals();
  return g;
}

/** A shipping container: corner posts and rails round ribbed steel, lock rods on its door end. */
function container(b: GeoBuilder, x: number, y: number, z: number, col: string, ry = 0): void {
  ribs ??= { side: pressed(5.7, 2.36, 11), end: pressed(2.16, 2.36, 4) };
  const was = b.surface;
  b.surface = Surf.None;
  const dark = new THREE.Color(col).multiplyScalar(0.78).getStyle();
  for (const s of [-1, 1]) {
    b.add(ribs.side.clone(), col, x + s * 1.18, y + 1.3, z, 0, (s * Math.PI) / 2 + ry, 0);
    b.add(ribs.end.clone(), col, x, y + 1.3, z + s * 2.97, 0, (s > 0 ? 0 : Math.PI) + ry, 0);
    for (const e of [-1, 1]) b.box(0.13, 2.6, 0.13, x + s * 1.14, y + 1.3, z + e * 2.94, dark);
    for (const ey of [0.07, 2.53]) b.box(0.12, 0.13, 5.9, x + s * 1.15, y + ey, z, dark);
  }
  b.box(2.2, 0.05, 5.86, x, y + 2.55, z, col);
  for (const dx of [-0.72, -0.3, 0.3, 0.72]) b.box(0.04, 2.3, 0.04, x + dx, y + 1.3, z + 3.02, '#b8b4aa');
  b.surface = was;
}

export function buildPrologueSets(scene: THREE.Scene, mat: THREE.Material, glowMat: THREE.Material): PrologueSets {
  const rng = new Rng(3301);
  const blinkers: THREE.PointLight[] = [];
  const add = (b: GeoBuilder, glow = false): THREE.Mesh => {
    const m = glow ? new THREE.Mesh(b.build(), glowMat) : setMesh(b, mat);
    scene.add(m);
    return m;
  };
  const lamp = (col: string, i: number, d: number, x: number, y: number, z: number): THREE.PointLight => {
    const p = new THREE.PointLight(col, i, d, 1.5);
    p.userData.power = i;
    p.position.set(x, y, z);
    scene.add(p);
    return p;
  };

  let door!: THREE.Mesh;
  let streetFires!: FireLayer;
  // 1. The docks.
  {
    const X = SET_X[0]!;
    const b = new GeoBuilder();
    const glow = new GeoBuilder();
    b.surface = Surf.Concrete;
    b.box(120, 0.4, 220, X + 40, -0.2, -40, '#3a3c40');
    b.surface = Surf.Generic;
    b.box(200, 0.2, 260, X - 90, -1.4, -40, '#14202c');
    // Quay edge with bollards.
    b.box(1.2, 0.5, 220, X - 20, 0.05, -40, '#55585e');
    for (let z = 40; z > -140; z -= 12) b.cylinder(0.3, 0.7, X - 19.6, 0.35, z, '#2a2a2e', 8);
    // The ship: a long black hull, a red band at the waterline, containers stacked on deck.
    const sx = X - 30;
    // Weathered steel, lit from the quay: rust runs down from the deck and the hull plates show.
    b.surface = Surf.None;
    b.box(16, 9, 100, sx, 3, -60, '#3e4652');
    b.box(16.1, 1.6, 100.1, sx, -0.6, -60, '#7a2a22');
    b.add(new THREE.CylinderGeometry(8, 8, 9, 3, 1).rotateY(Math.PI / 6), '#3e4652', sx, 3, -112);
    b.surface = Surf.Generic;
    b.box(16.2, 0.4, 100.2, sx, 7.6, -60, '#a8a498');
    for (let z = -14; z > -108; z -= 6.5) {
      b.box(0.06, 9, 0.12, sx + 8.02, 3, z, '#353c46');
      if (rng.chance(0.6)) b.box(0.05, rng.range(1.5, 4), rng.range(0.2, 0.6), sx + 8.04, 7.6 - rng.range(1, 2.2), z + rng.range(1, 5), '#6a4a34');
    }
    // A row of portholes, a few lit, and deck lamps along the side towards the quay.
    for (let z = -10; z > -108; z -= 3.2) {
      if (rng.chance(0.35)) glow.box(0.08, 0.45, 0.45, sx + 8.05, 5.6, z, '#ffe2a8');
      else b.box(0.08, 0.45, 0.45, sx + 8.03, 5.6, z, '#1c2028');
    }
    for (let z = -12; z > -108; z -= 8) glow.box(0.3, 0.3, 0.3, sx + 8.2, 8.2, z, '#ffd9a0');
    // The deck rail, catching the lamps.
    glow.box(0.06, 0.06, 98, sx + 8.1, 8.6, -60, '#8a8478');
    lamp('#ffd9a0', 120, 40, sx + 9, 10, -30);
    // Floodlit from the quay, so the hull reads against the night instead of as a black wall.
    lamp('#cfd8e8', 160, 46, sx + 15, 7, -50);
    // Mooring lines from the bollards up to the deck, and the gangway.
    const rope = (ax: number, ay: number, az: number, bx: number, by: number, bz: number): void => {
      const a = new THREE.Vector3(ax, ay, az);
      const d = new THREE.Vector3(bx, by, bz).sub(a);
      const g = new THREE.CylinderGeometry(0.05, 0.05, d.length(), 5);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
      b.add(g, '#c8b890', ax + d.x / 2, ay + d.y / 2, az + d.z / 2);
    };
    for (const z of [-16, -28, -88, -100]) rope(X - 19.6, 0.7, z, sx + 7.6, 7.4, z + (z > -60 ? 6 : -6));
    b.box(1.2, 0.12, 9, sx + 11.5, 3.9, -46, '#7a7c80', 0.8, Math.PI / 2, 0);
    // The dark water between hull and quay, with the lamps' reflections broken by the swell.
    for (let i = 0; i < 26; i++) glow.box(rng.range(0.4, 1.6), 0.02, 0.12, sx + 9 + rng.range(0, 2.5), -1.28, -10 - i * 3.7 + rng.range(-1, 1), i % 3 ? '#4a4030' : '#7a6440');
    for (let r = 0; r < 12; r++) {
      for (let c = -2; c <= 2; c++) {
        const h = rng.int(1, 4);
        for (let k = 0; k < h; k++) container(b, sx + c * 2.6, 7.8 + k * 2.65, -22 - r * 6.4, CONTAINER[rng.int(0, CONTAINER.length)]!);
      }
    }
    // Bridge at the stern, with a band of lit windows.
    b.surface = Surf.None;
    b.box(14, 12, 9, sx, 13.5, -4, '#cfcabd');
    b.box(15, 0.5, 10, sx, 19.7, -4, '#b2ada0');
    glow.box(14.1, 1.2, 9.1, sx, 17.5, -4, '#ffe2a8');
    // Four decks of accommodation: a walkway and rail at each, cabin windows, a stair between them.
    for (let d = 0; d < 3; d++) {
      const y = 8.2 + d * 2.9;
      b.box(15.6, 0.16, 10.6, sx, y + 2.75, -4, '#8f8b80');
      for (const h of [0.5, 0.95]) b.box(15.7, 0.05, 10.7, sx, y + 2.8 + h, -4, '#5b5e63');
      for (let k = -3; k <= 3; k++) {
        const on = rng.chance(0.3);
        (on ? glow : b).box(1, 0.8, 0.06, sx + k * 1.9, y + 1.4, 0.53, on ? '#ffd89a' : '#1f2730');
        if (Math.abs(k) < 3) (on ? glow : b).box(0.06, 0.8, 0.9, sx + 7.03, y + 1.4, -4 + k * 1.4, on ? '#ffd89a' : '#1f2730');
      }
      b.box(0.14, 3.6, 0.7, sx + 7.6, y + 1.4, -5 + (d % 2) * 2, '#6d6f73', d % 2 ? 0.75 : -0.75, 0, 0);
    }
    // Radar mast and the funnel behind it.
    b.box(3.4, 5, 3.4, sx - 2.6, 22, -6.4, '#7a2a22');
    b.box(3.5, 0.9, 3.5, sx - 2.6, 23.4, -6.4, '#d8d2c2');
    b.box(3.2, 0.2, 0.3, sx, 25.4, -2, '#c8c4b8', 0, 0.5, 0);
    b.surface = Surf.Generic;
    b.box(1.2, 6, 1.2, sx, 23, -2, '#c8281f');
    // Two gantry cranes over the quay, booms out over the ship.
    for (const cz of [-30, -70]) {
      for (const lx of [-16, -2]) for (const lz of [-5, 5]) b.box(1, 26, 1, X + lx, 13, cz + lz, '#d8a530');
      // Cross-bracing between the legs, so they read as a steel frame and not four poles.
      for (const lx of [-16, -2]) for (const y of [7, 17]) b.box(0.4, 13, 0.4, X + lx, y, cz, '#c8901e', 0.72, 0, 0);
      for (const lz of [-5, 5]) b.box(0.5, 0.6, 14, X - 9, 12, cz + lz, '#c8901e', 0, Math.PI / 2, 0);
      b.box(16, 1.6, 12, X - 9, 26, cz, '#d8a530');
      b.box(2.2, 1.6, 40, X - 9, 27.4, cz, '#c8901e', 0, Math.PI / 2, 0);
      // The trolley and the driver's cab under the boom, its window lit; the spreader on its cables.
      b.box(3, 2.4, 3, X - 26, 25.4, cz, '#3a3c42');
      glow.box(0.1, 1, 2.2, X - 24.45, 25.4, cz, '#ffe2a8');
      for (const dz of [-0.8, 0.8]) b.box(0.06, 8, 0.06, X - 26, 20.2, cz + dz, '#2a2a2e');
      b.box(2.6, 0.5, 6.2, X - 26, 16, cz, '#e8c020');
      glow.box(0.5, 0.5, 0.5, X - 9, 28.6, cz, '#ff4a3a');
    }
    // Container stacks on the quay.
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 4; c++) {
        const h = rng.int(1, 4);
        for (let k = 0; k < h; k++) container(b, X + 4 + c * 2.6, k * 2.65, -16 - r * 7, CONTAINER[rng.int(0, CONTAINER.length)]!);
      }
    }
    // The open container: seal tape cut, hazard stripes, a dark inside.
    const ox = X - 6;
    const oz = -6;
    container(b, ox, 0, oz, '#5a6a56');
    b.box(2.2, 2.4, 0.1, ox, 1.3, oz - 3.02, '#0c0c0e');
    for (let i = 0; i < 6; i++) b.box(0.42, 0.18, 0.08, ox - 1 + i * 0.4, 2.2, oz - 3.08, i % 2 ? '#f2c230' : '#1c1c1e', 0, 0, 0.5);
    b.box(0.6, 0.02, 0.3, ox + 0.6, 0.02, oz - 3.6, '#d8432f');
    // Dock lights on masts.
    for (const [lx, lz] of [[X - 12, 10], [X - 12, -40], [X + 2, -12]] as Array<[number, number]>) {
      b.box(0.4, 14, 0.4, lx, 7, lz, '#55585e');
      b.box(2, 0.5, 1, lx, 14.2, lz, '#2a2a2e');
      glow.box(1.8, 0.1, 0.8, lx, 13.9, lz, '#fff0c8');
      lamp('#ffd9a0', 160, 40, lx, 13, lz);
    }
    const doorB = new GeoBuilder();
    doorB.box(1.1, 2.4, 0.08, 0.55, 1.3, 0, '#5a6a56');
    door = new THREE.Mesh(doorB.build(), mat);
    door.position.set(ox - 1.1, 0, oz - 3.05);
    scene.add(door);
    add(b);
    add(glow, true);

    // 2. A street at night for the taxi (built below, shared builder for its lamps).
    const X2 = SET_X[1]!;
    const s = new GeoBuilder();
    const sg = new GeoBuilder();
    s.surface = Surf.Asphalt;
    s.box(9, 0.02, 220, X2, 0, -60, '#222327');
    s.surface = Surf.Generic;
    for (let z = 40; z > -160; z -= 6) s.box(0.15, 0.03, 3, X2, 0.01, z, '#cfcac0');
    s.box(300, 0.02, 300, X2, -0.2, -60, '#1e2024');
    const fires = new FireLayer();
    // The city's own blocks, as on the drives: shops with their shutters down, balconies, trees.
    for (let i = 0; i < 7; i++) {
      const g = buildBlock({ ...STORY_ROAD.style, litRate: 0.12 }, 5200 + i * 7, 9);
      const z = 28 - i * CHUNK_M;
      for (const [geo, m] of [[g.main, mat], [g.glow, glowMat]] as const) {
        const mesh = new THREE.Mesh(geo, m);
        mesh.position.set(X2, 0, z);
        scene.add(mesh);
      }
      for (const geo of [g.pools, g.signs, g.water, g.crowd]) geo.dispose();
      for (let f = 0; f < g.fires.length; f += 4) fires.add(X2 + g.fires[f]!, g.fires[f + 1]!, z + g.fires[f + 2]!, g.fires[f + 3]!);
    }
    const burning = fires.build();
    if (burning) scene.add(burning);
    streetFires = fires;
    for (const side of [-1, 1]) {
      for (let z = 20; z > -140; z -= 24) {
        s.box(0.16, 6, 0.16, X2 + side * 5, 3, z, '#2a2c30');
        sg.box(0.5, 0.15, 0.3, X2 + side * 4.6, 6, z, '#fff0c4');
      }
    }
    for (let z = 20; z > -140; z -= 48) lamp('#ffb36b', 26, 18, X2 - 4.6, 5.6, z);
    add(s);
    add(sg, true);
  }
  const taxi = new THREE.Group();
  const taxiRide = new SceneRide('cab', undefined, mat, { top: '#1c2438', low: '#8a7a6a', ground: '#101014', lamps: 0.8, night: true }, true);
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

  // 3. The hospital, the next morning: a long block, a canopy over the casualty door, ambulances.
  {
    const X = SET_X[2]!;
    const b = new GeoBuilder();
    const glow = new GeoBuilder();
    b.surface = Surf.Concrete;
    b.box(200, 0.2, 200, X, -0.1, -40, '#5a5c60');
    b.surface = Surf.Generic;
    // Cream plaster with a teal band per floor; by day the windows are glass that holds the grey
    // sky (lit only where a ward light is on), not glowing panels that burn the shot out to white.
    b.box(60, 18, 16, X, 9, -36, '#d6cfbd');
    b.box(60.12, 1.15, 16.12, X, 0.57, -36, '#5f8f8a');
    for (let f = 0; f < 5; f++) {
      b.box(60.2, 0.3, 16.2, X, 3.4 + f * 3.4, -36, '#5f8f8a');
      for (let k = -9; k <= 9; k++) {
        if (f === 0 && Math.abs(k) < 3) continue;
        const wx = X + k * 3.1;
        const wy = 1.9 + f * 3.4;
        if (rng.chance(0.22)) glow.box(2, 1.6, 0.1, wx, wy, -27.95, '#e9e4cf');
        else b.box(2, 1.6, 0.1, wx, wy, -27.95, rng.chance(0.5) ? '#6d8190' : '#7f93a2');
        b.box(2.2, 0.12, 0.2, wx, wy - 0.86, -27.9, '#e8e2d2');
        b.box(0.08, 1.6, 0.12, wx, wy, -27.88, '#b8b2a2');
      }
    }
    // The casualty entrance: canopy, doors, a ramp.
    b.box(14, 0.4, 8, X, 4, -24, '#f4f2ee');
    for (const s of [-1, 1]) b.box(0.3, 4, 0.3, X + s * 6.5, 2, -20.5, '#c8c4b8');
    // Glass doors with a frame, the corridor light showing through them.
    b.box(6, 3, 0.1, X, 1.6, -27.9, '#8fa7b4');
    glow.box(5.2, 2.4, 0.05, X, 1.5, -27.95, '#cfe0e0');
    for (const dx of [-3, 0, 3]) b.box(0.12, 3, 0.16, X + dx, 1.6, -27.82, '#9a9c9e');
    b.box(8, 0.12, 8, X, 0.06, -24, '#8a8c90');
    // Sign on the roof: white plus on blue (a plain sign, not any organisation's emblem).
    b.box(8, 3, 0.4, X, 19.6, -28.3, '#1f5fa8');
    glow.box(0.6, 2, 0.1, X - 2.6, 19.6, -28.05, '#ffffff');
    glow.box(2, 0.6, 0.1, X - 2.6, 19.6, -28.05, '#ffffff');
    for (let i = 0; i < 4; i++) glow.box(0.5, 1.4, 0.1, X - 0.6 + i * 0.9, 19.6, -28.05, '#ffffff');
    // The overflow: wheelchairs and plastic chairs along the wall, a trolley with a covered shape,
    // a rope holding the queue back, and a tarp put up for those still waiting.
    for (let i = 0; i < 8; i++) {
      const cx = X + 7 + i * 0.9;
      b.box(0.5, 0.06, 0.5, cx, 0.45, -27, '#c8281f');
      b.box(0.5, 0.5, 0.06, cx, 0.7, -27.25, '#c8281f');
      for (const dx of [-0.2, 0.2]) b.box(0.04, 0.45, 0.04, cx + dx, 0.22, -26.85, '#a82018');
    }
    for (const [wx, wz] of [[X - 7.5, -25.5], [X - 8.6, -24.8]] as const) {
      b.box(0.6, 0.06, 0.55, wx, 0.55, wz, '#2a2c30');
      b.box(0.6, 0.6, 0.06, wx, 0.85, wz - 0.28, '#2a2c30');
      for (const s of [-1, 1]) b.add(new THREE.TorusGeometry(0.3, 0.03, 5, 14).rotateY(Math.PI / 2), '#8a8c90', wx + s * 0.34, 0.3, wz);
    }
    b.box(0.7, 0.08, 2, X + 4, 0.85, -19.5, '#c8ccd0', 0, 0.3, 0);
    for (const dz of [-0.8, 0.8]) b.box(0.05, 0.85, 0.05, X + 4 + dz * 0.3, 0.42, -19.5 + dz, '#8a8c90');
    b.ellipsoid(0.32, 0.16, 0.9, X + 4, 1.02, -19.5, '#dfe6ea', 10, 0, 0.3, 0);
    for (let i = 0; i < 6; i++) b.box(0.08, 0.9, 0.08, X - 6 + i * 2.4, 0.45, -16.5, '#c8c0a8');
    b.box(12, 0.04, 0.04, X - 0, 0.82, -16.5, '#c8281f');
    b.box(10, 0.1, 6, X + 14, 2.8, -20, '#2f6fb7', 0.08, 0, 0);
    for (const [px, pz] of [[9, -17], [19, -17], [9, -23], [19, -23]] as const) b.box(0.1, 2.8, 0.1, X + px, 1.4, pz, '#5a5c60');
    // Ambulances queued, white with red stripes and light bars.
    for (let i = 0; i < 4; i++) {
      const ax = X - 14 + i * 5.5;
      const az = -12 + (i % 2) * 2;
      car(b, ax, az, '#f4f2ee', -1, false, 4.6, null, 'suv');
      b.box(2.05, 0.25, 4.62, ax, 1.05, az, '#c8281f');
      glow.box(1.2, 0.2, 0.4, ax, 2.4, az + 1.2, i % 2 ? '#ff3a2a' : '#3a6aff');
      blinkers.push(lamp(i % 2 ? '#ff3a2a' : '#3a6aff', 40, 18, ax, 3, az + 1.2));
    }
    add(b);
    add(glow, true);
    lamp('#dceee2', 26, 26, X + 2.4, 3.7, -21);
  }

  // 4. The railway platform: a long canopy, a stopped local train, signboards.
  {
    const X = SET_X[3]!;
    const b = new GeoBuilder();
    const glow = new GeoBuilder();
    b.surface = Surf.Concrete;
    b.box(10, 1, 200, X, 0.5, -60, '#8a8478');
    b.box(0.4, 0.05, 200, X + 4.8, 1.02, -60, '#f2c230');
    b.surface = Surf.Generic;
    b.box(60, 0.1, 220, X, -0.05, -60, '#3a3630');
    for (const rx of [X + 7, X + 8.4]) b.box(0.12, 0.16, 220, rx, 0.1, -60, '#8a8c90');
    for (let z = 30; z > -150; z -= 8) {
      b.box(0.3, 4.2, 0.3, X, 3, z, '#3f6a5a');
    }
    // Canopy: corrugated roof on steel trusses, light enough underneath to read in the morning.
    b.box(11, 0.18, 200, X + 0.5, 5.25, -60, '#8a958f', 0, 0, -0.06);
    for (let z = 30; z > -150; z -= 8) {
      b.box(10.4, 0.16, 0.16, X + 0.5, 4.95, z, '#3f6a5a', 0, 0, -0.06);
      for (const s2 of [-1, 1]) b.box(3.2, 0.1, 0.1, X + s2 * 1.6, 4.55, z, '#3f6a5a', 0, 0, s2 * 0.45);
    }
    // Station boards: yellow with a black band, as on Mumbai's locals, and the clock.
    for (let z = 20; z > -140; z -= 32) {
      b.box(0.1, 0.8, 3.6, X - 0.1, 4.2, z, '#1c1c1e');
      glow.box(0.12, 0.6, 3.4, X - 0.12, 4.2, z, '#f2c230');
      b.box(0.14, 0.12, 3.4, X - 0.14, 4.1, z, '#1c1c1e');
      b.cylinder(0.35, 0.08, X + 0.2, 3.9, z + 6, '#e8e4da', 16);
    }
    // Benches, dustbins and a water cooler along the platform.
    for (let z = 14; z > -140; z -= 16) {
      b.box(1.8, 0.08, 0.5, X - 2.6, 1.48, z, '#5a6a8a');
      b.box(1.8, 0.5, 0.08, X - 2.6, 1.75, z - 0.25, '#5a6a8a');
      for (const dz of [-0.75, 0.75]) b.box(0.08, 0.45, 0.45, X - 2.6 + dz, 1.22, z, '#3a3a3e');
      b.cylinder(0.25, 0.8, X - 2.6, 1.4, z + 4, '#2f7a4a', 10);
    }
    // Dropped things from the panic: bags, a shoe, newspapers.
    for (let i = 0; i < 18; i++) {
      const z = 10 - i * 7.3;
      const x = X - 3 + ((i * 37) % 60) / 10;
      b.box(0.35, 0.18, 0.25, x, 1.09, z, i % 3 ? '#7a2a2a' : '#2a3a5a', 0, i * 0.7);
      if (i % 2) b.box(0.5, 0.01, 0.35, x + 0.6, 1.01, z + 1, '#d8d4c8', 0, i);
    }
    // The other side: a second line and platform, and the overhead wires on their masts.
    b.surface = Surf.Concrete;
    b.box(6, 1, 200, X - 12, 0.5, -60, '#8a8478');
    b.box(0.4, 0.05, 200, X - 9.2, 1.02, -60, '#f2c230');
    b.surface = Surf.Generic;
    for (const rx of [X - 6.4, X - 7.8]) b.box(0.12, 0.16, 220, rx, 0.1, -60, '#8a8c90');
    for (let z = 30; z > -150; z -= 12) {
      b.box(0.08, 0.12, 2.4, X - 7.1, 0.05, z, '#4a4038');
      b.box(0.2, 7, 0.2, X + 10.2, 3.5, z, '#5a5e66');
      b.box(4, 0.12, 0.12, X + 8.4, 6.6, z, '#5a5e66');
    }
    b.box(0.03, 0.03, 200, X + 7.7, 6.2, -60, '#2a2a2e');
    // The local train: nine coaches with open doors and a window band.
    for (let i = 0; i < 9; i++) {
      const z = 20 - i * 21;
      b.box(3.6, 3.6, 20.4, X + 7.7, 2.3, z, '#8a2f3a');
      b.box(3.62, 0.5, 20.42, X + 7.7, 3.2, z, '#f2c230');
      // The window band: lit from the ceiling, bars across it, people standing inside.
      const side = X + 7.7 - 1.8;
      glow.box(0.04, 0.95, 18, side - 0.01, 2.6, z, '#86724e');
      glow.box(0.04, 0.26, 18, side - 0.02, 2.95, z, '#d8c08c');
      b.box(0.06, 0.07, 18, side - 0.03, 3.09, z, '#5c1f28');
      b.box(0.06, 0.07, 18, side - 0.03, 2.11, z, '#5c1f28');
      for (let w = -9; w <= 9; w += 1.5) b.box(0.06, 0.95, 0.28, side - 0.03, 2.6, z + w, '#7a2a34');
      for (const bar of [2.35, 2.52, 2.69]) b.box(0.03, 0.025, 18, side - 0.035, bar, z, '#3a2a2a');
      for (let w = 0; w < 14; w++) {
        const at = z - 8.4 + ((w * 7 + i * 5) % 17) + (w % 3) * 0.2;
        const tall = 2.66 + ((w * 5 + i) % 4) * 0.05;
        b.box(0.02, tall - 2.12, 0.4, side - 0.022, (2.12 + tall) / 2 - 0.09, at, '#241c1e');
        b.ellipsoid(0.02, 0.13, 0.1, side - 0.022, tall + 0.02, at, '#1c1517', 8);
      }
      for (const dz of [-6, 6]) b.box(3.66, 2.6, 1.4, X + 7.7, 1.9, z + dz, '#1c1c1e');
      b.box(3.4, 0.3, 20.2, X + 7.7, 4.25, z, '#6a6a70');
    }
    add(b);
    add(glow, true);
    for (let z = 10; z > -120; z -= 40) blinkers.push(lamp('#fff0d8', 50, 24, X, 4.6, z));
  }

  // 5. The skyline from a rooftop, split into blocks whose windows go dark one after another.
  const blackout: THREE.Mesh[] = [];
  {
    const X = SET_X[5]!;
    const b = new GeoBuilder();
    b.surface = Surf.Concrete;
    b.box(16, 0.3, 12, X, 18, 10, '#4a4c50');
    b.box(16, 1, 0.3, X, 18.6, 4.2, '#5a5c60');
    b.surface = Surf.Generic;
    // Our own rooftop in the foreground: water tanks on their stand, a dish, an aerial and a line
    // of washing, black against the city.
    for (const [tx, tz] of [[-3.6, 4.9], [-2.1, 5.6]] as const) {
      b.cylinder(0.75, 1.7, X + tx, 19.75, tz, '#1a1c20', 14);
      b.box(1.7, 0.6, 1.7, X + tx, 18.45, tz, '#24262a');
    }
    b.ellipsoid(0.55, 0.55, 0.1, X + 3.2, 19.9, 5, '#2a2c30', 12, -0.4, 0.5, 0);
    b.box(0.06, 3.4, 0.06, X + 2.4, 20.3, 4.7, '#2a2c30');
    for (const y of [21.2, 21.7]) b.box(1.4, 0.04, 0.04, X + 2.4, y, 4.7, '#2a2c30');
    b.box(800, 0.2, 800, X, -0.1, -200, '#14161a');
    const walls = ['#2e323c', '#363238', '#30363a', '#3a3630', '#2c303a'];
    const blocks = 9;
    const glows: GeoBuilder[] = Array.from({ length: blocks }, () => new GeoBuilder());
    // Back Bay and Marine Drive: the Queen's Necklace, the long curve of street lights round the
    // bay, seen from up the hill at its north end. The sea fills the curve; the drive's lamps,
    // their reflections and the old Art Deco fronts along it go out with the rest of the city.
    const BX = X - 230;
    const BZ = -170;
    const BR = 230;
    const inBay = (x: number, z: number, pad: number): boolean => Math.hypot(x - BX, z - BZ) < BR + pad;
    {
      const sea = new THREE.CircleGeometry(BR - 3, 64);
      b.add(sea, '#0b121c', BX, 0.15, BZ, -Math.PI / 2, 0, 0);
      const a0 = 0.78;
      const a1 = -0.95;
      const n = 140;
      for (let i = 0; i < n; i++) {
        const a = a0 + ((a1 - a0) * (i + 0.5)) / n;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const seg = (BR * Math.abs(a1 - a0)) / n;
        const along = Math.atan2(-sa, ca) + Math.PI / 2;
        // Sea wall, promenade and the drive's six lanes, outward from the water.
        b.box(seg + 0.05, 1.2, 1.2, BX + ca * (BR - 1.5), 0.6, BZ + sa * (BR - 1.5), '#7a7468', 0, -a + Math.PI / 2, 0);
        b.box(seg + 0.05, 0.3, 5, BX + ca * (BR + 1.5), 0.15, BZ + sa * (BR + 1.5), '#5a5650', 0, -a + Math.PI / 2, 0);
        b.box(seg + 0.05, 0.2, 20, BX + ca * (BR + 14), 0.1, BZ + sa * (BR + 14), '#24252a', 0, -a + Math.PI / 2, 0);
        void along;
        const g = glows[Math.min(blocks - 1, Math.floor((i / n) * blocks))]!;
        if (i % 2 === 0) {
          // A lamp on each side of the drive, and its reflection broken on the water.
          for (const off of [4.5, 23.5]) g.box(1.3, 0.6, 1.3, BX + ca * (BR + off), 7.5, BZ + sa * (BR + off), '#ffd27a');
          // Reflections run across the water towards the viewer on the hill, broken by the swell.
          if (i % 4 === 0) {
            const rx = BX + ca * (BR - 10);
            const rz = BZ + sa * (BR - 10);
            g.box(0.7, 0.04, 9 + (i % 3) * 4, rx, 0.2, rz, '#8a6430', 0, Math.atan2(X - 30 - rx, 60 - rz), 0);
          }
        }
        // The Art Deco fronts facing the sea, cream and pale pastels, lit floor by floor.
        if (i % 6 === 3) {
          const h = rng.range(16, 26);
          const fx = BX + ca * (BR + 36);
          const fz = BZ + sa * (BR + 36);
          b.box(seg * 5.6, h, 14, fx, h / 2, fz, ['#8e8676', '#857c6c', '#8a7e72', '#828274'][i % 4]!, 0, -a + Math.PI / 2, 0);
          // Balconies wrapped round the corners, dark glass between them, a stair tower up the middle,
          // and the roof as it is seen from the hill: tarred, with its parapet, tanks and a hut.
          const turned = -a + Math.PI / 2;
          const w5 = seg * 5.6;
          const put = (w: number, y0: number, hh: number, d: number, along: number, out: number, col: string): void =>
            b.box(w, hh, d, fx - ca * out - sa * along, y0, fz - sa * out + ca * along, col, 0, turned, 0);
          for (let f = 0; f < h / 3.2 - 0.4; f++) {
            put(w5 + 0.7, f * 3.2 + 2.95, 0.5, 14.7, 0, 0, i % 4 ? '#a39a86' : '#97a097');
            put(w5 + 0.12, f * 3.2 + 1.7, 1.5, 14.12, 0, 0, '#1a2029');
          }
          put(2.4, h / 2 + 1.2, h + 2.4, 1.2, 0, 7.2, '#a89f8a');
          put(w5 + 0.5, h + 0.1, 0.3, 14.5, 0, 0, '#3a3b40');
          for (const o of [-7, 7]) put(w5 + 0.6, h + 0.5, 0.9, 0.3, 0, o, '#8a8272');
          for (const o of [-1, 1]) put(0.3, h + 0.5, 0.9, 14.3, (o * w5) / 2, 0, '#8a8272');
          put(3, h + 1.5, 2.6, 3.4, w5 * 0.2, -3, '#7a7466');
          b.cylinder(1.1, 1.8, fx - ca * 2 + sa * w5 * 0.22, h + 1.2, fz - sa * 2 - ca * w5 * 0.22, '#15161a', 10);
          for (let f = 1; f < h / 3.2; f++) if (rng.chance(0.6)) g.box(seg * 4.4, 0.9, 0.1, fx - ca * 7.1, f * 3.2, fz - sa * 7.1, rng.chance(0.6) ? '#ffd08a' : '#ffe8c0', 0, -a + Math.PI / 2, 0);
        }
      }
      // Nariman Point at the far end of the curve: the tall towers.
      for (const [dx, dz, h] of [[-4, -6, 86], [12, 4, 70], [-18, 10, 64], [6, 22, 92], [24, -10, 58]] as Array<[number, number, number]>) {
        const ex = BX + Math.cos(a1 - 0.08) * (BR + 30) + dx;
        const ez = BZ + Math.sin(a1 - 0.08) * (BR + 30) + dz;
        b.box(14, h, 14, ex, h / 2, ez, '#2e323c');
        const g = glows[blocks - 1]!;
        for (let f = 2; f < h / 3.5; f++) if (rng.chance(0.45)) g.box(9, 1, 0.1, ex, f * 3.5, ez + 7.05, '#ffe0a8');
        glows[blocks - 1]!.box(0.6, 0.6, 0.6, ex, h + 1, ez, '#ff3a2a');
      }
    }
    for (let gx = -220; gx <= 220; gx += 14) {
      for (let gz = -20; gz >= -360; gz -= 14) {
        if (rng.chance(0.15)) continue;
        if (inBay(X + gx, gz, 52)) continue;
        const w = rng.range(7, 11);
        const d = rng.range(7, 11);
        const far = -gz / 360;
        const h = rng.chance(0.1) ? rng.range(40, 70) : rng.range(10, 30) + far * 10;
        const x = X + gx + rng.range(-2, 2);
        const z = gz + rng.range(-2, 2);
        b.box(w, h, d, x, h / 2, z, walls[rng.int(0, walls.length)]!);
        // Lit windows on the face towards the camera; which block of the grid decides when they go.
        const g = glows[Math.min(blocks - 1, Math.floor(((gx + 220) / 440) * blocks))]!;
        // Street lamps on the road in front of the block go out with it.
        if (rng.chance(0.5)) g.box(0.5, 0.25, 0.5, x + rng.range(-3, 3), 6, z + d / 2 + 3.5, '#ffc27a');
        const floors = Math.floor(h / 3);
        for (let f = 0; f < floors; f++) {
          for (let k = -1; k <= 1; k++) {
            if (!rng.chance(0.55)) continue;
            g.box(1.2, 1.1, 0.1, x + k * (w / 3), 1.8 + f * 3, z + d / 2 + 0.06, rng.chance(0.6) ? '#ffd08a' : '#ffe8c0');
          }
        }
      }
    }
    add(b);
    for (const g of glows) blackout.push(add(g, true));
  }
  return { blackout, blinkers, taxi, taxiRide, door, streetFires };
}
