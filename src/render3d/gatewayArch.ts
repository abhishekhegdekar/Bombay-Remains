import * as THREE from 'three';
import type { Rng } from '../core/rng';
import { stillBody } from './crowdBody';
import { palm, shrub } from './flora';
import { GeoBuilder } from './geo';
import { bayWall, chhatri, surround, Wall, type Opening } from './masonry';
import type { Look } from './rig';
import { Surf } from './surfaces';

/**
 * The Gateway of India and the square round it: the arch in yellow basalt with its halls either
 * side, lattice stone screens, a bracketed eave and turrets; the paving, the lawns and the horseman.
 */

const BASALT = '#b08c58';
const PALE = '#cdb084';
const DOME = '#a8875a';
const DEEP = '#2c2118';

/** A pierced stone screen set back in the wall: a square lattice laid cornerwise, night behind it. */
function screen(wall: Wall, x: number, y: number, w: number, h: number, back: number): void {
  const { b } = wall;
  b.box(w, h, 0.04, x, y + h / 2, -back, DEEP);
  const step = GeoBuilder.facade ? 0.34 : 0.7;
  const n = Math.ceil((w + h) / step);
  for (let i = 1; i < n; i++) for (const s of [-1, 1]) {
    // The line x·s + y = c, cut off at the edges of the opening.
    const c = i * step;
    const [x0, x1] = [Math.max(0, c - h), Math.min(w, c)];
    const len = (x1 - x0) * Math.SQRT2;
    if (len < 0.1) continue;
    const mx = (x0 + x1) / 2;
    b.box(0.075, len, 0.08, x + s * (mx - w / 2), y + c - mx, -back + 0.07, PALE, 0, 0, (s * Math.PI) / 4);
  }
}

/** A tall panel of a pier: a blind arch below, a screen over it, a small screen at the top. */
function pier(wall: Wall, x: number, w: number): void {
  const niche: Opening = { w: w * 0.62, sill: 0.35, spring: 3.1, head: 'pointed' };
  const tall: Opening = { w: w * 0.58, sill: 0.5, spring: 4.6, head: 'pointed' };
  const small: Opening = { w: w * 0.58, sill: 0.45, spring: 2.5, head: 'flat' };
  let y = 0;
  for (const [o, h, open] of [[niche, 5.3, false], [tall, 6.8, true], [small, 3.4, true]] as const) {
    wall.b.add(bayWall(w, h, o, 0.4), BASALT, x, y, 0);
    wall.b.add(surround(o, 0.16, 0.1), PALE, x, y, 0);
    if (open) screen(wall, x, y + o.sill - 0.05, o.w + 0.05, (o.head === 'flat' ? o.spring : o.spring + o.w * 0.72) - o.sill + 0.1, 0.36);
    else wall.b.box(o.w + 0.1, 4.4, 0.04, x, 2.4, -0.38, '#8f7046');
    y += h;
    if (y < 15) wall.course(x, y, w + 0.1, 0.4, 0.3);
  }
  for (const s of [-1, 1]) {
    // Slim shafts with a foot and a head run up either side.
    wall.b.cylinder(0.13, 15.2, x + s * (w / 2), 7.8, 0.1, PALE, 8);
    for (const at of [0.3, 5.3, 12.1, 15.1]) wall.b.add(new THREE.CylinderGeometry(0.2, 0.2, 0.28, 8), PALE, x + s * (w / 2), at, 0.1);
  }
}

/** One face of the middle block and its two halls. */
function face(rng: Rng): Wall {
  const wall = new Wall(rng, BASALT, PALE);
  const { b } = wall;
  const [W, H] = [15, 15.5];
  const o: Opening = { w: 8, sill: 0.02, spring: 7.6, head: 'pointed' };
  // Half way through: the other face brings the other half.
  b.add(bayWall(8.9, H, o, 6.5, 28), BASALT, 0, 0, 0);
  b.add(surround(o, 0.45, 0.16, 28), PALE, 0, 0, 0);
  b.add(surround({ ...o, w: 7.3, spring: 7.6 }, 0.35, 0.02, 28), PALE, 0, 0, -0.7);
  // Rosettes in the corners over the arch, and a carved band.
  for (const s of [-1, 1]) {
    b.add(new THREE.CylinderGeometry(0.62, 0.62, 0.14, 16).rotateX(Math.PI / 2), PALE, s * 3.5, 12.9, 0.05);
    b.add(new THREE.CylinderGeometry(0.4, 0.4, 0.2, 8).rotateX(Math.PI / 2), BASALT, s * 3.5, 12.9, 0.08);
    pier(wall, s * (W / 2 - 1.52), 3.04);
  }
  wall.course(0, 14.7, 8.9, 0.5, 0.25, true);
  // The eave on its brackets, the parapet and its merlons.
  const step = GeoBuilder.facade ? 0.62 : 1.24;
  for (let x = -W / 2 + 0.3; x < W / 2; x += step) b.box(0.18, 0.62, 0.95, x, H - 0.42, 0.42, PALE, -0.5, 0, 0);
  b.box(W + 2.4, 0.16, 1.7, 0, H + 0.02, 0.45, PALE, 0.12, 0, 0);
  b.box(W + 0.2, 1.7, 0.6, 0, H + 0.95, -0.2, BASALT);
  wall.course(0, H + 1.75, W + 0.4, 0.3, 0.35);
  for (let x = -W / 2 + 0.45; x < W / 2; x += 0.9) b.add(new THREE.CylinderGeometry(0.02, 0.36, 0.75, 4).rotateY(Math.PI / 4).scale(1, 1, 0.5), PALE, x, H + 2.25, -0.1);
  // The halls: an arch, a band, a long screen over it.
  for (const s of [-1, 1]) {
    const x = s * (W / 2 + 3.4);
    const door: Opening = { w: 3.3, sill: 0.02, spring: 4, head: 'pointed' };
    const g = new Wall(rng, BASALT, PALE);
    g.b.add(bayWall(6.8, 7.3, door, 5.2, 16), BASALT, 0, 0, 0);
    g.b.add(surround(door, 0.28, 0.12, 16), PALE, 0, 0, 0);
    const long: Opening = { w: 4.7, sill: 0.45, spring: 2.75, head: 'flat' };
    g.b.add(bayWall(6.8, 3.8, long, 0.35), BASALT, 0, 7.3, 0);
    g.b.add(surround(long, 0.16, 0.1), PALE, 0, 7.3, 0);
    screen(g, 0, 7.7, 4.75, 2.4, 0.32);
    for (const k of [-1, 1]) g.b.box(0.16, 2.4, 0.14, k * 0.8, 8.9, -0.2, PALE);
    g.course(0, 7.3, 6.8, 0.4, 0.3);
    for (const k of [-1, 1]) g.b.cylinder(0.12, 10.8, k * 2.95, 5.4, 0.08, PALE, 8);
    for (let k = -3.2; k < 3.3; k += step) g.b.box(0.15, 0.45, 0.7, k, 10.8, 0.28, PALE, -0.5, 0, 0);
    g.b.box(7.6, 0.13, 1.2, 0, 11.15, 0.3, PALE, 0.12, 0, 0);
    g.b.box(6.8, 1, 0.5, 0, 11.7, -0.2, BASALT);
    for (let k = -3; k < 3.3; k += 0.8) g.b.add(new THREE.CylinderGeometry(0.02, 0.3, 0.6, 4).rotateY(Math.PI / 4).scale(1, 1, 0.5), PALE, k, 12.5, -0.1);
    g.place(b, wall.glow, x, 0, -1.25);
  }
  return wall;
}

export function gatewayOfIndia(b: GeoBuilder, glow: GeoBuilder, rng: Rng, X: number, Z: number): void {
  const was = b.surface;
  const y0 = 0.7;
  const D = 13;
  b.surface = Surf.Rock;
  // Rounds of steps up to it, and its floor.
  for (let i = 0; i < 3; i++) b.box(38 - i * 0.9, 0.24, 19.5 - i * 0.9, X, 0.12 + i * 0.23, Z, i % 2 ? '#a2916f' : '#96866a');
  for (const [dz, ry] of [[D / 2, 0], [-D / 2, Math.PI]] as const) face(rng).place(b, glow, X, y0, Z + dz, ry);
  // The outer ends: three niches each. The block's own sides over the halls' roofs.
  for (const s of [-1, 1]) {
    const end = new Wall(rng, BASALT, PALE);
    const o: Opening = { w: 1.9, sill: 0.4, spring: 4.2, head: 'pointed' };
    for (const k of [-1, 0, 1]) {
      end.b.add(bayWall(3.5, 7.3, o, 0.35), BASALT, k * 3.5, 0, 0);
      end.b.add(surround(o, 0.16, 0.1), PALE, k * 3.5, 0, 0);
      screen(end, k * 3.5, 0.4, 1.95, 5.1, 0.32);
      end.b.box(3.5, 3.8, 0.3, k * 3.5, 9.2, -0.15, BASALT);
    }
    end.course(0, 7.3, 10.5, 0.4, 0.3);
    end.b.box(11.2, 0.13, 1.2, 0, 11.15, 0.3, PALE, 0.12, 0, 0);
    end.b.box(10.5, 1, 0.5, 0, 11.7, -0.2, BASALT);
    end.place(b, glow, X + s * 14.3, y0, Z, (s * Math.PI) / 2);
    const side = new Wall(rng, BASALT, PALE);
    side.b.box(D, 5.2, 0.4, 0, 13.2, -0.2, BASALT);
    for (const k of [-3.6, 0, 3.6]) {
      side.b.add(surround({ w: 2.2, sill: 0.5, spring: 1.9, head: 'pointed' }, 0.16, 0.1), PALE, k, 11.8, 0);
      side.b.box(2.2, 1.5, 0.06, k, 13, 0.02, '#8f7046');
    }
    side.b.box(D + 1.6, 0.16, 1.7, 0, 15.52, 0.45, PALE, 0.12, 0, 0);
    side.b.box(D, 1.7, 0.6, 0, 16.45, -0.2, BASALT);
    for (let k = -D / 2 + 0.45; k < D / 2; k += 0.9) side.b.add(new THREE.CylinderGeometry(0.02, 0.36, 0.75, 4).rotateY(Math.PI / 4).scale(1, 1, 0.5), PALE, k, 17.75, -0.1);
    side.place(b, glow, X + s * 7.5, y0, Z, (s * Math.PI) / 2);
    b.surface = Surf.Rock;
    b.box(6.8, 0.3, 10.3, X + s * 10.9, y0 + 11.25, Z, '#97794c');
    for (const dz of [-1, 1]) {
      turret(b, X + s * 13.4, y0 + 11.3, Z + dz * 4.3, 0.62, 1.3, 1.5);
      turret(b, X + s * 6.3, y0 + 15.8, Z + dz * 5.3, 1.12, 2.7, 2.7);
    }
  }
  b.box(14.6, 0.3, D - 0.4, X, y0 + 15.9, Z, '#97794c');
  // The low dome over the hall, seen only from the air.
  b.ellipsoid(4.6, 1.7, 4.6, X, y0 + 16, Z, '#9d7f50', 24);
  // The floodlights at its foot: small lamps in housings, sunk into the plinth.
  b.surface = Surf.None;
  for (const s of [-1, 1]) for (const k of [6.1, 13]) {
    b.box(0.7, 0.35, 0.5, X + s * k, y0 + 0.15, Z + 8.1, '#26262a', -0.4);
    glow.box(0.5, 0.03, 0.3, X + s * k, y0 + 0.34, Z + 8, '#ffe2a8', -0.4);
  }
  b.surface = was;
}

/** A turret: an eight-sided shaft with a moulded foot and head, an open pavilion on it. */
function turret(b: GeoBuilder, x: number, y: number, z: number, r: number, shaft: number, h: number): void {
  b.add(new THREE.CylinderGeometry(r * 1.2, r * 1.3, 0.4, 8).rotateY(Math.PI / 8), PALE, x, y + 0.2, z);
  b.add(new THREE.CylinderGeometry(r, r * 1.06, shaft, 8).rotateY(Math.PI / 8), BASALT, x, y + shaft / 2, z);
  b.add(new THREE.CylinderGeometry(r * 1.12, r * 1.12, 0.18, 8).rotateY(Math.PI / 8), PALE, x, y + shaft * 0.55, z);
  chhatri(b, x, y + shaft, z, r, h, BASALT, PALE, DOME);
}

/** Apollo Bunder's square: stone laid in a pattern round the arch, two lawns with palms, a kerb to the road. */
export function square(b: GeoBuilder, rng: Rng, X: number): void {
  const was = b.surface;
  const flat = (w: number, d: number, x: number, y: number, z: number, c: string): void => b.add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), c, X + x, y, z);
  b.surface = Surf.Concrete;
  // Slabs of two greys, with pale bands between, over the middle of the square.
  for (let i = -8; i < 8; i++) for (let k = 0; k < 6; k++) {
    if ((i + k) % 2) flat(6.6, 6.6, i * 7 + 3.5, 0.008, -4.6 - k * 7, rng.chance(0.5) ? '#7d7468' : '#786f66');
  }
  for (let i = -8; i <= 8; i++) flat(0.42, 41.5, i * 7, 0.014, -22, '#a89c88');
  for (let k = 0; k < 7; k++) flat(112, 0.42, 0, 0.018, -1.1 - k * 7, '#a89c88');
  for (const s of [-1, 1]) for (let x = 60; x < 250; x += 9.5) flat(0.3, 41.5, s * x, 0.014, -22, '#988c7a');
  // The kerb and gutter on both sides of the road.
  for (const [z, w] of [[-44.9, 0.35], [-59.1, 0.35]] as const) b.box(520, 0.2, w, X, 0.08, z, '#9a9284');
  for (let x = -250; x < 250; x += 2.4) flat(1.1, 0.02, x, 0.19, -44.9, '#d8d0be');
  // Lawns behind low hedges.
  for (const [x0, x1] of [[-84, -62], [40, 76]] as const) {
    const [w, cx] = [x1 - x0, (x0 + x1) / 2];
    b.surface = Surf.Grass;
    flat(w, 22, cx, 0.12, -25, '#4d6a35');
    b.surface = Surf.Rock;
    for (const z of [-14, -36]) b.box(w + 0.6, 0.32, 0.3, X + cx, 0.16, z, '#a89c86');
    for (const x of [x0, x1]) b.box(0.3, 0.32, 22, X + x, 0.16, -25, '#a89c86');
    b.surface = Surf.Leaf;
    for (const z of [-15, -35]) for (let x = x0 + 1.2; x < x1 - 1; x += 1.05) b.puff(0.52, X + x, 0.5, z, rng.chance(0.5) ? '#3f6231' : '#47703a', 0.9, x);
    for (let x = x0 + 5; x < x1; x += 11) palm(b, rng, X + x, -25 + rng.range(-3, 3), rng.range(-0.4, 0.4));
    for (let i = 0; i < 5; i++) shrub(b, rng, X + rng.range(x0 + 2, x1 - 2), rng.range(-32, -18), rng.range(0.8, 1.2));
  }
  b.surface = was;
}

const BRONZE = '#4a3c28';

/** Chhatrapati Shivaji Maharaj on horseback, sword raised, on his pedestal in a ring of garden. */
export function horseman(b: GeoBuilder, x: number, z: number): void {
  const was = b.surface;
  b.surface = Surf.Grass;
  b.cylinder(4.2, 0.3, x, 0.15, z, '#48653a', 28);
  b.surface = Surf.Rock;
  b.add(new THREE.TorusGeometry(4.25, 0.16, 6, 36).rotateX(Math.PI / 2), '#a89c86', x, 0.3, z);
  for (const [w, h, d, y, c] of [[4, 0.5, 6, 0.55, '#8d8374'], [3.3, 0.5, 5.2, 1.05, '#a0958a'], [2.5, 3.5, 4.3, 3, '#b8ac98'], [2.9, 0.28, 4.7, 4.85, '#cdc2ae'], [2.6, 0.3, 4.4, 5.1, '#a0958a']] as const) b.box(w, h, d, x, y, z, c);
  for (const s of [-1, 1]) {
    b.box(0.05, 1.7, 2.8, x + s * 1.27, 3.1, z, '#5a4a30');
    b.box(1.5, 1.7, 0.05, x, 3.1, z + s * 2.17, '#5a4a30');
  }
  // The horse, 1.15 times life, one foreleg lifted, head up.
  const g = new GeoBuilder();
  g.surface = Surf.None;
  const k = 1.15;
  const limb = (pts: Array<[number, number, number]>, r: number): void => g.tube(pts.map(([a, c, d]) => [a * k, c * k, d * k] as [number, number, number]), r * k, BRONZE, 0.2, 9);
  const ball = (rx: number, ry: number, rz: number, a: number, c: number, d: number, tilt = 0): void => g.ellipsoid(rx * k, ry * k, rz * k, a * k, c * k, d * k, BRONZE, 14, tilt);
  ball(0.36, 0.4, 0.78, 0, 1.36, 0);
  ball(0.37, 0.42, 0.42, 0, 1.42, -0.55);
  ball(0.33, 0.43, 0.4, 0, 1.38, 0.52);
  ball(0.2, 0.48, 0.3, 0, 1.72, 0.84, 0.75);
  ball(0.15, 0.34, 0.2, 0, 1.98, 1.06, 0.6);
  ball(0.125, 0.17, 0.32, 0, 2.08, 1.32, 0.75);
  ball(0.085, 0.09, 0.14, 0, 1.9, 1.52, 0.75);
  for (const s of [-1, 1]) {
    g.add(new THREE.ConeGeometry(0.05 * k, 0.17 * k, 6), BRONZE, s * 0.08 * k, 2.31 * k, 1.17 * k, 0.1, 0, -s * 0.2);
    limb([[s * 0.2, 1.35, -0.62], [s * 0.21, 0.95, -0.5], [s * 0.21, 0.55, -0.78], [s * 0.21, 0.12, -0.7]], 0.075);
    ball(0.17, 0.34, 0.24, s * 0.19, 1.16, -0.6);
    if (s > 0) limb([[0.18, 1.2, 0.6], [0.19, 1.02, 1.02], [0.19, 0.66, 0.92], [0.19, 0.5, 0.78]], 0.066);
    else limb([[-0.18, 1.2, 0.56], [-0.19, 0.66, 0.62], [-0.19, 0.12, 0.6]], 0.066);
    ball(0.13, 0.26, 0.17, s * 0.18, 1.12, 0.56);
    g.cylinder(0.085 * k, 0.12 * k, s * 0.21 * k, 0.06 * k, -0.68 * k, BRONZE, 8);
  }
  g.cylinder(0.085 * k, 0.12 * k, -0.19 * k, 0.06 * k, 0.62 * k, BRONZE, 8);
  // Mane and tail, the saddle cloth, the reins.
  for (let i = 0; i < 9; i++) ball(0.05, 0.15, 0.1, (i % 2 ? 1 : -1) * 0.03, 2.22 - i * 0.075, 1.02 - i * 0.075, 0.7);
  limb([[0, 1.62, -0.9], [0, 1.6, -1.15], [0.05, 1.2, -1.32], [0, 0.72, -1.25]], 0.1);
  g.rbox(0.8 * k, 0.5 * k, 0.72 * k, 0, 1.5 * k, -0.02, '#54442c', 0.2, 2);
  // The rider, from the same bodies as everyone else, cast in the same metal.
  const look: Look = { sex: 'm', skin: BRONZE, hair: BRONZE, hairStyle: 'turban', top: BRONZE, topStyle: 'kurta', legs: BRONZE, shoes: BRONZE, longSleeves: true, build: 1.1, extras: ['beard'] } as unknown as Look;
  const rider = stillBody(look, (f) => {
    f.legL.rotation.set(-1.05, 0, 0.55);
    f.legR.rotation.set(-1.05, 0, -0.55);
    f.shinL.rotation.x = f.shinR.rotation.x = 1.15;
    f.torso.rotation.x = -0.04;
    f.armR.rotation.set(-2.5, 0, -0.35);
    f.foreR.rotation.x = -0.35;
    f.armL.rotation.set(-0.6, 0, 0.2);
    f.foreL.rotation.x = -0.9;
    f.setFingers('L', 0.7, 0.9, 0.95);
    f.setFingers('R', 0.7, 0.9, 0.95);
  }, 'mid');
  const metal = new THREE.Color(BRONZE);
  const col = rider.getAttribute('color');
  for (let i = 0; i < col.count; i++) col.setXYZ(i, metal.r, metal.g, metal.b);
  const plain = rider.index ? rider.toNonIndexed() : rider;
  g.addBuilt(plain, new THREE.Matrix4().makeTranslation(0, 0.98, -0.05).multiply(new THREE.Matrix4().makeScale(1.25, 1.25, 1.25)));
  b.addBuilt(g.build(), new THREE.Matrix4().makeRotationY(0).setPosition(x, 5.25, z));
  b.surface = was;
}
