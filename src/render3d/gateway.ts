import * as THREE from 'three';
import { GeoBuilder } from './geo';
import { Surf } from './surfaces';
import { Rng } from '../core/rng';
import { CrowdBuilder, CrowdMode, crowdMesh } from './crowd';
import { Figure, type Look } from './rig';
import { zombieLook } from './zombieRig';
import { armyTruck, car, passerbyLook } from './props';
import { ambulance, overturnedCar, tippedCart } from './outbreak';
import { FireLayer } from './fire';
import { canopyTree } from './flora';
import { waterStrip } from './water';
import { LightBeam } from './beam';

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

const STONE = '#c6a26c';
const STONE_LIGHT = '#dcbd88';
const STONE_DEEP = '#5c4730';

/** A wall of width w and height h, `depth` thick, with a pointed (Indo-Saracenic) arch through it. */
function archWall(b: GeoBuilder, cx: number, cz: number, w: number, h: number, depth: number, aw: number, spring: number, col: string, soffit: string): number {
  const pier = (w - aw) / 2;
  for (const s of [-1, 1]) b.box(pier, h, depth, cx + s * (aw / 2 + pier / 2), h / 2, cz, col);
  // Two arcs of radius 0.75·aw meeting in a point: an equilateral-ish pointed arch.
  const R = aw * 0.75;
  const c0 = aw / 2 - R;
  const apex = spring + Math.sqrt(R * R - c0 * c0);
  const step = Math.max(0.18, aw / 36);
  for (let y = spring; y < apex; y += step) {
    const dy = y + step / 2 - spring;
    const edge = c0 + Math.sqrt(Math.max(0, R * R - dy * dy));
    const fill = aw / 2 - Math.max(0, edge);
    if (fill <= 0.01) continue;
    for (const s of [-1, 1]) {
      b.box(fill, step, depth, cx + s * (aw / 2 - fill / 2), y + step / 2, cz, col);
      // A carved moulding traces the arch on both faces.
      for (const fz of [-1, 1]) b.box(0.32, step, 0.12, cx + s * (Math.max(0, edge) + 0.16), y + step / 2, cz + fz * (depth / 2 + 0.04), STONE_LIGHT);
    }
  }
  for (const s of [-1, 1]) for (const fz of [-1, 1]) b.box(0.32, spring, 0.12, cx + s * (aw / 2 + 0.16), spring / 2, cz + fz * (depth / 2 + 0.04), STONE_LIGHT);
  b.box(aw, h - apex, depth, cx, (h + apex) / 2, cz, col);
  // The arch's inner face in shadow, so the opening reads deep.
  for (const s of [-1, 1]) b.box(0.05, spring, depth - 0.1, cx + s * (aw / 2 - 0.03), spring / 2, cz, soffit);
  return apex;
}

/** An octagonal turret with a small dome and a finial (a chhatri), standing on (x, y, z). */
function turret(b: GeoBuilder, x: number, y: number, z: number, r: number, h: number): void {
  b.add(new THREE.CylinderGeometry(r * 1.15, r * 1.15, 0.4, 8), STONE_LIGHT, x, y + 0.2, z);
  b.add(new THREE.CylinderGeometry(r, r, h, 8), STONE, x, y + 0.4 + h / 2, z);
  // Open arches round the top: dark slots between the posts.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    b.box(r * 0.55, h * 0.3, 0.06, x + Math.sin(a) * r * 0.97, y + 0.4 + h * 0.7, z + Math.cos(a) * r * 0.97, STONE_DEEP, 0, a, 0);
  }
  b.add(new THREE.CylinderGeometry(r * 1.25, r * 1.25, 0.25, 8), STONE_LIGHT, x, y + 0.5 + h, z);
  b.ellipsoid(r * 1.05, r * 1.1, r * 1.05, x, y + 0.6 + h, z, '#c9a874', 10);
  b.add(new THREE.ConeGeometry(r * 0.18, r * 1.1, 6), '#b8945a', x, y + 0.6 + h + r * 1.4, z);
}

/** The Gateway of India: a great central arch flanked by lower wings, four turrets on top, all yellow basalt. */
function gatewayOfIndia(b: GeoBuilder, glow: GeoBuilder, X: number, Z: number): void {
  b.surface = Surf.Concrete;
  // The plinth and its steps down to the quay.
  b.box(36, 0.7, 17, X, 0.35, Z, '#a8946e');
  for (let i = 0; i < 3; i++) b.box(16 - i * 0.6, 0.23, 0.5, X, 0.12 + i * 0.23, Z + 8.5 + 1.2 - i * 0.45, '#b4a07a');
  b.surface = Surf.Rock;
  const y0 = 0.7;
  const g = new GeoBuilder();
  // The central block: 15 m across, the arch nearly as tall as the cornice.
  const W = 15;
  const D = 13;
  const H = 16.5;
  archWall(g, 0, 0, W, H, D, 8, 8.6, STONE, STONE_DEEP);
  // Cornices and string courses wrap the block.
  g.box(W + 0.5, 0.6, D + 0.5, 0, H, 0, STONE_LIGHT);
  // String courses on the piers only: they stop at the arch.
  for (const [y, t] of [[11.5, 0.3], [4.2, 0.35]] as const) for (const s of [-1, 1]) g.box((W - 8) / 2 + 0.25, t, D + 0.5, s * (W / 4 + 2 + 0.125), y, 0, STONE_LIGHT);
  // Pilasters either side of the arch on both faces, with panels of lattice between.
  for (const fz of [-1, 1]) {
    for (const s of [-1, 1]) {
      g.box(0.7, H - 0.6, 0.4, s * 4.7, (H - 0.6) / 2, fz * (D / 2 + 0.15), STONE_LIGHT);
      g.box(0.7, H - 0.6, 0.4, s * 7.2, (H - 0.6) / 2, fz * (D / 2 + 0.15), STONE_LIGHT);
      // Jali: a recessed dark panel crossed by a stone grid.
      const px = s * 5.95;
      g.box(1.7, 4.5, 0.1, px, 7.2, fz * (D / 2 + 0.02), STONE_DEEP);
      for (let k = 0; k < 4; k++) g.box(1.7, 0.08, 0.12, px, 5.2 + k * 1.3, fz * (D / 2 + 0.05), STONE);
      for (let k = 0; k < 3; k++) g.box(0.08, 4.5, 0.12, px - 0.6 + k * 0.6, 7.2, fz * (D / 2 + 0.05), STONE);
      g.box(1.7, 2.4, 0.1, px, 13.5, fz * (D / 2 + 0.02), STONE_DEEP);
      g.box(1.9, 0.25, 0.4, px, 12.2, fz * (D / 2 + 0.15), STONE_LIGHT);
    }
    // A carved band over the arch.
    g.box(8.6, 0.5, 0.3, 0, 15.6, fz * (D / 2 + 0.1), STONE_LIGHT);
  }
  // Chhajja: a thin stone eave on carved brackets runs round under the parapet.
  g.box(W + 1.4, 0.18, D + 1.4, 0, H - 0.55, 0, STONE_LIGHT);
  for (let x = -W / 2 + 0.4; x <= W / 2 - 0.3; x += 0.75) for (const fz of [-1, 1]) g.box(0.16, 0.5, 0.45, x, H - 0.95, fz * (D / 2 + 0.22), STONE, fz * 0.5, 0, 0);
  // Fluted corner shafts up the block's edges.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let k = 0; k < 3; k++) {
    g.box(0.12, H - 0.8, 0.12, sx * (W / 2 + 0.05), (H - 0.8) / 2, sz * (D / 2 + 0.05) - sz * k * 0.22, STONE_LIGHT);
  }
  // The parapet: a low wall with a row of little merlons, and a raised panel in the middle.
  g.box(W + 0.3, 1.6, D + 0.3, 0, H + 1.1, 0, STONE);
  for (let x = -W / 2 + 0.6; x <= W / 2 - 0.5; x += 0.9) for (const fz of [-1, 1]) g.box(0.4, 0.5, 0.3, x, H + 2.15, fz * (D / 2), STONE_LIGHT);
  for (const fz of [-1, 1]) g.box(5, 1.6, 0.4, 0, H + 2.2, fz * (D / 2), STONE_LIGHT);
  // Four turrets at the corners of the roof.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) turret(g, sx * (W / 2 - 0.9), H + 1.9, sz * (D / 2 - 0.9), 1.0, 3.6);
  // The wings: lower halls either side, each with its own arch, a lattice window and corner turrets.
  for (const s of [-1, 1]) {
    const wx = s * (W / 2 + 3.4);
    archWall(g, wx, 0, 6.8, 11.5, 10.5, 3.2, 4.6, STONE, STONE_DEEP);
    g.box(7.2, 0.4, 10.9, wx, 11.5, 0, STONE_LIGHT);
    for (const k of [-1, 1]) g.box(2.0, 0.3, 10.9, wx + k * 2.6, 3.4, 0, STONE_LIGHT);
    for (const fz of [-1, 1]) {
      g.box(3.6, 2.6, 0.1, wx, 8.9, fz * 5.27, STONE_DEEP);
      for (let k = 0; k < 5; k++) g.box(0.07, 2.6, 0.12, wx - 1.4 + k * 0.7, 8.9, fz * 5.3, STONE);
      g.box(3.6, 0.07, 0.12, wx, 8.9, fz * 5.3, STONE);
    }
    g.box(7.0, 0.9, 10.7, wx, 12.15, 0, STONE);
    for (const sz of [-1, 1]) turret(g, s * (W / 2 + 6.5), 12.6, sz * 4.8, 0.55, 2.0);
  }
  const m = g.build();
  m.translate(X, y0, Z);
  b.addBuilt(m, new THREE.Matrix4());
  // Floodlit from below: a warm wash up the faces, brightest at the foot.
  for (const s of [-1, 1]) glow.box(0.8, 0.25, 0.5, X + s * 9, y0 + 0.15, Z + 7.4, '#ffe2a8');
  b.surface = Surf.Generic;
}

/** The Taj Mahal Palace: a long stone facade of arched windows, a great red central dome, towers at the corners. */
function tajPalace(b: GeoBuilder, glow: GeoBuilder, rng: Rng, X: number, Z: number): void {
  const W = 84;
  const D = 22;
  const H = 26;
  const face = Z + D / 2;
  b.surface = Surf.Concrete;
  b.box(W, H, D, X, H / 2, Z, '#b7a284');
  // White string courses between the floors and a heavy cornice.
  for (let f = 1; f <= 6; f++) b.box(W + 0.4, 0.35, D + 0.4, X, f * 3.9, Z, '#ddd2bc');
  b.box(W + 1, 0.8, D + 1, X, H, Z, '#d8ccb4');
  b.surface = Surf.Generic;
  // Rows of arched windows, many lit; a white balcony under every other window on the middle floors.
  for (let f = 0; f < 6; f++) {
    for (let x = -W / 2 + 2.2; x < W / 2 - 1.5; x += 2.6) {
      const wx = X + x;
      const wy = 1.6 + f * 3.9;
      if (Math.abs(x) < 5 && f === 0) continue;
      const lit = rng.chance(f === 0 ? 0.75 : 0.5);
      (lit ? glow : b).box(1.1, 1.9, 0.1, wx, wy + 0.4, face + 0.04, lit ? (rng.chance(0.7) ? '#ffcf8a' : '#ffe6bc') : '#2c2a2e');
      // The pointed head of the arch.
      (lit ? glow : b).box(0.55, 0.55, 0.1, wx, wy + 1.4, face + 0.04, lit ? '#ffcf8a' : '#2c2a2e', 0, 0, Math.PI / 4);
      // A white surround and sill to every window.
      b.box(1.4, 0.14, 0.22, wx, wy - 0.6, face + 0.1, '#ece6da');
      for (const s of [-1, 1]) b.box(0.13, 2.1, 0.16, wx + s * 0.62, wy + 0.4, face + 0.08, '#e2dac8');
      if (f >= 1 && f <= 4 && Math.round(x / 2.6) % 2 === 0) {
        b.box(2.2, 0.15, 0.9, wx, wy - 0.6, face + 0.45, '#ece6da');
        b.box(2.2, 0.6, 0.06, wx, wy - 0.25, face + 0.88, '#ece6da');
      }
    }
  }
  // On the roof: water tanks, a railing round the edge, the odd aerial.
  for (let x = -W / 2 + 6; x < W / 2 - 6; x += 9) {
    if (Math.abs(x) < 10) continue;
    b.cylinder(1.1, 1.8, X + x, H + 1.3, Z - 4, '#3a3c40', 10);
  }
  for (let x = -W / 2 + 0.5; x < W / 2; x += 1.6) b.box(0.08, 0.9, 0.08, X + x, H + 0.85, face - 0.3, '#e6e0d2');
  b.box(W, 0.08, 0.08, X, H + 1.3, face - 0.3, '#e6e0d2');
  // The grand porch at the centre of the ground floor.
  b.box(10, 5, 3, X, 2.5, face + 1.5, '#cdbb9c');
  glow.box(4, 3.2, 0.1, X, 1.8, face + 3.04, '#ffd59a');
  // The central dome on its drum: terracotta red, a white band at its foot, a lantern and finial.
  b.add(new THREE.CylinderGeometry(6.3, 6.6, 4.5, 16), '#c7b394', X, H + 2.6, Z + 2);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    glow.box(0.7, 1.6, 0.08, X + Math.sin(a) * 6.45, H + 2.6, Z + 2 + Math.cos(a) * 6.45, '#ffcf8a', 0, a, 0);
  }
  b.add(new THREE.CylinderGeometry(6.9, 6.9, 0.4, 16), '#efe8da', X, H + 4.9, Z + 2);
  b.ellipsoid(6.6, 7.6, 6.6, X, H + 5, Z + 2, '#a9452f', 18);
  // Ribs down the dome, pale against the red.
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const e = Math.PI / 4;
    // Along the dome's curve at half height: tangent to it, just proud of the surface.
    const tan = new THREE.Vector3(-6.6 * Math.sin(e) * Math.sin(a), 7.6 * Math.cos(e), -6.6 * Math.sin(e) * Math.cos(a)).normalize();
    const rib = new THREE.BoxGeometry(0.2, 7.6, 0.2).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, tan));
    const k = 1.015;
    b.add(rib, '#d8b8a0', X + Math.sin(a) * 6.6 * Math.cos(e) * k, H + 5 + 7.6 * Math.sin(e) * k, Z + 2 + Math.cos(a) * 6.6 * Math.cos(e) * k);
  }
  b.add(new THREE.CylinderGeometry(1.1, 1.3, 2.2, 10), '#efe8da', X, H + 13.2, Z + 2);
  b.ellipsoid(1.2, 1.4, 1.2, X, H + 14.4, Z + 2, '#a9452f', 10);
  b.add(new THREE.ConeGeometry(0.22, 2.2, 6), '#d8b048', X, H + 16.4, Z + 2);
  // Corner towers and two lesser towers, each with its red dome.
  for (const [tx, th, r] of [[-W / 2 + 3.5, 33, 4], [W / 2 - 3.5, 33, 4], [-W / 4, 29.5, 2.6], [W / 4, 29.5, 2.6]] as Array<[number, number, number]>) {
    const x = X + tx;
    b.box(r * 2, th, r * 2, x, th / 2, face - r + 0.5, '#b9a487');
    b.box(r * 2 + 0.4, 0.5, r * 2 + 0.4, x, th, face - r + 0.5, '#efe8da');
    for (let f = 0; f < Math.floor(th / 3.9); f++) {
      const lit = rng.chance(0.5);
      (lit ? glow : b).box(r * 0.7, 1.6, 0.1, x, 2 + f * 3.9, face + 0.55, lit ? '#ffcf8a' : '#2c2a2e');
    }
    b.add(new THREE.CylinderGeometry(r * 0.95, r, 1.2, 12), '#c7b394', x, th + 0.85, face - r + 0.5);
    b.ellipsoid(r, r * 1.2, r, x, th + 1.4, face - r + 0.5, '#a9452f', 14);
    b.add(new THREE.ConeGeometry(0.15, 1.4, 6), '#d8b048', x, th + 1.4 + r * 1.2 + 0.6, face - r + 0.5);
  }
  // Gables over the bays between the towers.
  for (const gx of [-W * 0.37, -W * 0.13, W * 0.13, W * 0.37]) {
    b.add(new THREE.CylinderGeometry(0, 3.4, 2.8, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.2), '#d8ccb4', X + gx, H + 1.8, face);
  }
}

/** The Taj tower beside the old hotel: tall and plain, rows of windows with arched heads. */
function tajTower(b: GeoBuilder, glow: GeoBuilder, rng: Rng, x: number, z: number): void {
  const W = 30;
  const D = 18;
  const H = 70;
  b.box(W, H, D, x, H / 2, z, '#d2c5ac');
  for (let f = 0; f < 21; f++) {
    for (let k = 0; k < 10; k++) {
      const lit = rng.chance(0.38);
      (lit ? glow : b).box(1.6, 2.0, 0.1, x - W / 2 + 1.8 + k * 2.95, 2.4 + f * 3.25, z + D / 2 + 0.05, lit ? '#ffd59a' : '#2e3034');
    }
  }
  // The crown: a band of arches at the top.
  b.box(W + 0.6, 2.6, D + 0.6, x, H + 1.3, z, '#c4b698');
  for (let k = 0; k < 10; k++) b.box(1.8, 1.6, 0.1, x - W / 2 + 1.8 + k * 2.95, H + 1.2, z + D / 2 + 0.36, '#6a5a44');
}

/** An old waterfront block: an arcade at the foot, balconies, lit windows, a cornice. */
function waterfrontBlock(b: GeoBuilder, glow: GeoBuilder, rng: Rng, x: number, z: number, w: number): void {
  const h = rng.range(16, 28);
  const col = ['#c9b28a', '#b8a48c', '#d2c2a0', '#a89478', '#c4a890'][rng.int(0, 4)]!;
  const face = z + 7;
  b.box(w, h, 14, x, h / 2, z, col);
  b.box(w + 0.5, 0.6, 14.5, x, h, z, '#e6dccb');
  for (let k = 0; k < Math.floor(w / 3); k++) {
    const ax = x - w / 2 + 1.5 + k * 3;
    b.box(2.2, 3, 0.1, ax, 1.5, face + 0.04, '#26242a');
    for (let f = 1; f < Math.floor(h / 3.4); f++) {
      const lit = rng.chance(0.3);
      (lit ? glow : b).box(1.2, 1.6, 0.1, ax, 1.8 + f * 3.4, face + 0.04, lit ? '#ffd08a' : '#2e3034');
      if (f % 2 === 1) b.box(2.6, 0.12, 0.8, ax, 0.9 + f * 3.4, face + 0.4, '#e6dccb');
    }
  }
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
  gatewayOfIndia(b, glow, X, -9);
  tajPalace(b, glow, rng, X - 46, -72);
  tajTower(b, glow, rng, X - 112, -86);
  for (let x = 12; x < 240; x += 24) waterfrontBlock(b, glow, rng, X + x + rng.range(-1, 1), -68, rng.range(18, 21));
  for (let x = -250; x < -140; x += 24) waterfrontBlock(b, glow, rng, X + x, -70, 20);
  // The rest of South Mumbai behind: blocks and a few towers going back into the haze.
  for (let i = 0; i < 70; i++) {
    const x = X + rng.range(-260, 260);
    const z = rng.range(-130, -420);
    if (Math.abs(x - X + 60) < 90 && z > -110) continue;
    const h = rng.chance(0.12) ? rng.range(60, 120) : rng.range(14, 40);
    const w = rng.range(12, 24);
    b.box(w, h, w, x, h / 2, z, ['#5e5a60', '#6a6462', '#56565e', '#625a58'][i % 4]!);
    for (let f = 0; f < h / 6; f++) if (rng.chance(0.3)) glow.box(w * 0.5, 0.9, 0.1, x + rng.range(-w / 4, w / 4), 3 + f * 6, z + w / 2 + 0.05, '#ffcf8a');
  }
  // Chhatrapati Shivaji Maharaj on horseback, on his tall pedestal facing the Gateway across the
  // plaza, in dark bronze; a ring of railings and garden round it.
  {
    const sx = X - 2;
    const sz = -42;
    b.cylinder(4.2, 0.6, sx, 0.3, sz, '#3f5a34', 16);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      b.box(0.06, 0.8, 0.06, sx + Math.sin(a) * 4.3, 0.4, sz + Math.cos(a) * 4.3, '#2a2a2e');
    }
    b.box(2.6, 4.6, 4.2, sx, 2.9, sz, '#cfc6b4');
    b.box(3, 0.4, 4.6, sx, 0.8, sz, '#bdb4a2');
    b.box(3, 0.35, 4.6, sx, 5.3, sz, '#bdb4a2');
    const bronze = '#3a3226';
    // The horse, rearing a little, head up, tail streaming.
    b.ellipsoid(0.55, 0.6, 1.25, sx, 6.9, sz, bronze, 12, -0.25, 0, 0);
    b.ellipsoid(0.28, 0.75, 0.32, sx, 7.7, sz + 1.05, bronze, 10, -0.55, 0, 0);
    b.ellipsoid(0.2, 0.22, 0.45, sx, 8.25, sz + 1.45, bronze, 8, -0.3, 0, 0);
    for (const [lx, lz, r] of [[-0.3, -0.8, 0.15], [0.3, -0.8, 0.1], [-0.3, 0.8, -0.7], [0.3, 0.75, -0.9]] as Array<[number, number, number]>) b.box(0.14, 1.1, 0.14, sx + lx, 6.1, sz + lz, bronze, r, 0, 0);
    b.box(0.12, 0.9, 0.12, sx, 6.9, sz - 1.4, bronze, 0.9, 0, 0);
    // The rider, upright, a sword raised.
    b.box(0.5, 0.7, 0.35, sx, 7.85, sz + 0.1, bronze);
    b.ellipsoid(0.16, 0.19, 0.17, sx, 8.4, sz + 0.12, bronze, 8);
    b.ellipsoid(0.22, 0.1, 0.22, sx, 8.58, sz + 0.12, bronze, 8);
    b.box(0.08, 0.55, 0.08, sx + 0.35, 8.25, sz + 0.25, bronze, -0.5, 0, -0.4);
    b.box(0.04, 1.0, 0.03, sx + 0.52, 8.95, sz + 0.55, '#6a6256', -0.6, 0, -0.2);
  }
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
  // Families crowding the jetty steps, waiting for a boat.
  for (const j of jetties) {
    for (let i = 0; i < 10; i++) {
      const f = new Figure(passerbyLook(rng, true), BAKE, undefined, 'crowd');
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
    crowd.add(new Figure(passerbyLook(rng, true), BAKE, undefined, 'crowd'), lane + rng.range(-0.8, 0.8), z0, rng.range(-0.15, 0.15), { mode: CrowdMode.Walk, seed: rng.range(0, 1), speed: rng.range(3.4, 4.6), range });
  }
  // The infected coming down the road behind them, on its tar.
  crowd.lift = ROAD_TOP;
  for (let i = 0; i < 18; i++) {
    const v = rng.int(0, 11);
    // On the road (the hotel and the old blocks stand right behind it).
    let zx = X + rng.range(-30, 40);
    if (Math.abs(zx - (X - 2)) < 5.5) zx += 9;
    const zz = rng.range(-56, -47);
    const f = new Figure(zombieLook(v % 4 === 3 ? 'brute' : v % 3 === 0 ? 'runner' : 'walker', v), BAKE, undefined, 'crowd');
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
  heliBeam.strength = 0.22;
  heliBeam.mesh.visible = true;
  scene.add(heliBeam.mesh);
  const flood = new LightBeam(70, 9, '#f4f8ff');
  flood.strength = 0.16;
  flood.mesh.visible = true;
  flood.aim(new THREE.Vector3(X + 23, 6.9, -34), new THREE.Vector3(X + 6, 0, -95));
  scene.add(flood.mesh);
  // Light: the Gateway floodlit warm from the quay, the army's floodlight, the burning car.
  const gwLight = new THREE.PointLight('#ffd9a0', 260, 46, 1.3);
  gwLight.position.set(X, 3, 2);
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
