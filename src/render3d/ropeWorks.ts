import * as THREE from 'three';
import { DOCK, PYLONS, SPAN } from '../systems/ride';
import { roundedBox } from './cars';
import { GeoBuilder } from './geo';
import { words } from './roadSigns';
import { wireY } from './ropeSite';
import { Surf } from './surfaces';

/**
 * Everything men built at Tiger Point: the station on the edge with its winch, the two pylons that
 * stand up out of the cloud, the wire, the yellow cabin and the service trolley. Whatever hangs from
 * the wire is built hanging from its origin, so that it swings about it.
 */

type P3 = readonly [number, number, number];
const STEEL = '#8d9298';
const DARK = '#3a3d42';
const YELLOW = '#f0b41e';
const CREAM = '#f1ead6';
const TEAL = '#2f7f82';
const RUST = '#8a5236';

/** Below the wire: the top of the trolley's plank, the cabin's roof, and its floor. */
export const PLANK = -2.3;
export const ROOF = -2.32;
export const CABIN_FLOOR = -4.42;
/** The cabin: half its width and its length. */
export const CABIN_HALF = { x: 1.12, z: 1.5 } as const;
/** Half the width of its doorway, and how far the door slides back from it. */
const DOORWAY = 0.385;
export const DOOR_SLIDES = 0.82;
/** The crank of the trolley: its axle below the wire, how far it is to the handle, and to each side. */
export const CRANK = { y: -1.22, z: -0.3, r: 0.19, x: 0.13 } as const;
/** The lever of the cabin's brake, on the foot of its hanger. */
export const BRAKE: P3 = [0.24, -1.98, 0.12];
/** The hanger he holds on to. */
export const HANGER = 0.13;
/** Where the dead stand on the first pylon: the edge of the planks, and their level below the wire. */
export const LEDGE = { x: 1.5, y: -2.3 } as const;

/** The platform's edge out over the valley, and half the slot that the cabins come into. */
export const EDGE = -8.2;
export const SLOT = 1.34;
/** Where the winch is worked: she stands behind these levers. */
export const LEVERS = { x: -2.75, z: -4.6 } as const;

const strut = (b: GeoBuilder, a: P3, c: P3, r: number, colour: string, sides = 5): void => b.tube([a, c], r, colour, 0, sides);

/** Lettering that faces the other way: out over the valley. */
function wordsOut(b: GeoBuilder, text: string, x: number, y: number, z: number, size: number, thick: number, colour: string, ry = Math.PI): void {
  const w = new GeoBuilder();
  w.surface = Surf.None;
  words(w, text, 0, 0, 0, size, thick, colour);
  b.addBuilt(w.build(), new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z));
}

export function station(b: GeoBuilder, glow: GeoBuilder): void {
  // The platform: two wings with the cabins' slot between them, on brackets out over the edge.
  b.surface = Surf.Concrete;
  for (const s of [-1, 1]) {
    b.box(5, 0.34, 22.2, s * (SLOT + 2.5), -0.17, EDGE + 11.1, '#a39c8f');
    b.surface = Surf.None;
    for (let z = EDGE + 0.4; z < 1.8; z += 0.8) b.box(0.22, 0.03, 0.42, s * (SLOT + 0.14), 0.005, z, '#e8b52a');
    b.surface = Surf.Concrete;
    for (const x of [SLOT + 0.5, SLOT + 4.4]) b.add(new THREE.BoxGeometry(0.5, 8.4, 0.6), '#8d867a', s * x, -3.2, EDGE + 3.6, 0.92);
  }
  b.box(SLOT * 2, 0.34, 11.6, 0, -0.17, 8.2, '#a39c8f');
  b.box(12.6, 7, 9, 0, -3.8, 5.5, '#837c70');
  // Rails along the open sides, painted once.
  b.surface = Surf.None;
  for (const s of [-1, 1]) {
    const x = s * (SLOT + 4.9);
    for (const y of [0.55, 1.05]) strut(b, [x, y, EDGE + 0.1], [x, y, 5], 0.035, TEAL);
    for (let z = EDGE + 0.1; z <= 5; z += 1.63) strut(b, [x, 0, z], [x, 1.05, z], 0.035, TEAL);
    for (const y of [0.55, 1.05]) strut(b, [s * (SLOT + 0.55), y, EDGE + 0.1], [x, y, EDGE + 0.1], 0.035, TEAL);
    strut(b, [s * (SLOT + 0.55), 0, EDGE + 0.1], [s * (SLOT + 0.55), 1.05, EDGE + 0.1], 0.035, TEAL);
  }
  // The roof over it, on six posts, a little crooked by now.
  for (const s of [-1, 1]) for (const z of [EDGE + 1.4, -0.6, 7]) {
    b.box(0.24, 6.6, 0.24, s * 4.6, 3.3, z, TEAL);
    strut(b, [s * 4.6, 5.2, z], [s * 3.2, 6.5, z], 0.06, TEAL);
  }
  for (const z of [EDGE + 1.4, -0.6, 7]) b.box(10.4, 0.26, 0.2, 0, 6.6, z, TEAL);
  b.surface = Surf.Metal;
  for (const s of [-1, 1]) b.box(6, 0.07, 19, s * 2.85, 7.35, 0.6, s > 0 ? '#9c6a50' : '#8f6f5a', 0, 0, -s * 0.2);
  b.surface = Surf.None;
  // The name over the way out, for whoever comes home; and again for whoever comes up the road.
  for (const [z, s] of [[EDGE + 1.2, -1], [9.95, 1]] as const) {
    b.box(8.4, 1.05, 0.08, 0, 7.1, z, CREAM);
    b.box(8.6, 1.25, 0.05, 0, 7.1, z - s * 0.03, '#b8432c');
    if (s < 0) wordsOut(b, 'TIGER POINT', 0, 6.78, z - 0.05, 0.68, 0.12, '#1f2a33');
    else words(b, 'TIGER POINT', 0, 6.78, z + 0.05, 0.68, 0.12, '#1f2a33');
  }
  // The big wheel the haul rope goes round, and its frame.
  b.add(new THREE.TorusGeometry(1.25, 0.11, 8, 36).rotateX(Math.PI / 2), '#a8432e', 0, 4.35, 2.4);
  for (let i = 0; i < 6; i++) b.box(2.4, 0.07, 0.1, 0, 4.35, 2.4, '#a8432e', 0, (i * Math.PI) / 6, 0);
  b.cylinder(0.16, 4.6, 0, 2.3, 2.4, DARK, 12);
  b.box(3.2, 0.2, 0.24, 0, 4.7, 2.4, DARK);
  for (const s of [-1, 1]) b.box(0.22, 4.8, 0.24, s * 1.6, 2.4, 2.4, DARK);
  // Where the wire is made fast.
  b.box(0.24, 0.3, 0.7, 0, wireY(0), 0.45, DARK);
  for (const s of [-1, 1]) strut(b, [s * 0.2, wireY(0), 0.5], [s * 1.6, 0, 4.6], 0.07, DARK);

  // The winch house on the left, its desk of levers in front of it.
  b.surface = Surf.Plaster;
  b.box(3.4, 3, 5.4, -4.5, 1.5, 3.4, '#d9cba4');
  b.surface = Surf.None;
  b.box(3.6, 0.14, 5.6, -4.5, 3.07, 3.4, RUST);
  for (const z of [1.9, 4.6]) {
    b.box(0.06, 1.1, 1.5, -2.79, 1.75, z, TEAL);
    glow.box(0.02, 0.94, 1.32, -2.755, 1.75, z, '#ffd690');
  }
  // To the car park it is the ticket window, its shutter half down, and what a ride used to cost.
  b.box(1.36, 0.95, 0.06, -5.42, 1.62, 6.11, DARK);
  b.surface = Surf.Metal;
  b.box(1.36, 0.52, 0.05, -5.42, 1.86, 6.14, '#8fa3a0');
  b.surface = Surf.Wood;
  b.box(1.5, 0.06, 0.36, -5.42, 1.12, 6.26, '#9a6a3c');
  b.surface = Surf.None;
  b.box(1.5, 0.42, 0.05, -5.42, 2.52, 6.12, '#b8432c');
  words(b, 'TICKETS', -5.42, 2.42, 6.15, 0.2, 0.036, CREAM);
  b.box(0.95, 1.2, 0.04, -3.55, 1.55, 6.12, '#f4c93a');
  for (let i = 0; i < 4; i++) b.box(i ? 0.6 - (i % 2) * 0.14 : 0.72, i ? 0.055 : 0.1, 0.02, -3.55, 1.97 - i * 0.24, 6.15, '#8a1f1a');
  // A door and a window down the side of it.
  b.box(0.06, 2.1, 0.95, -6.21, 1.05, 2.2, TEAL);
  b.box(0.05, 0.9, 1.3, -6.21, 1.75, 4.5, TEAL);
  glow.box(0.02, 0.74, 1.12, -6.245, 1.75, 4.5, '#ffd690');
  const { x, z } = LEVERS;
  roundedBox(b, 0.62, 0.95, 1.15, x + 0.62, 0.475, z - 0.1, '#4c6a5c', 0.05);
  b.box(0.7, 0.04, 1.25, x + 0.62, 0.96, z - 0.1, STEEL);
  for (const [k, c] of [['#c8332a', -0.42], ['#1f2326', -0.1], ['#1f2326', 0.2]] as const) {
    strut(b, [x + 0.52, 0.95, z + c], [x + 0.36, 1.33, z + c], 0.016, STEEL, 6);
    b.ellipsoid(0.035, 0.045, 0.035, x + 0.35, 1.35, z + c, k, 8);
  }
  b.cylinder(0.1, 0.03, x + 0.72, 1.0, z - 0.52, CREAM, 14);

  // The chikki stall, shut since Sunday; benches; a bin; a tyre of rope.
  b.surface = Surf.Wood;
  b.box(3, 1, 1.4, 4.7, 0.5, 4.6, '#b5412c');
  for (const s of [-1, 1]) b.box(0.1, 2.5, 0.1, 4.7 + s * 1.4, 1.25, 4, '#8a5a34');
  b.surface = Surf.None;
  for (let i = 0; i < 6; i++) b.box(0.55, 0.05, 1.9, 3.35 + i * 0.55, 2.52, 4.4, i % 2 ? '#f2e6c8' : '#e2a51e', 0.16);
  b.box(2.6, 0.5, 0.05, 4.7, 2.05, 3.62, '#f4c93a');
  wordsOut(b, 'CHIKKI', 4.7, 1.9, 3.58, 0.32, 0.06, '#8a1f1a');
  for (let i = 0; i < 9; i++) roundedBox(b, 0.34, 0.2, 0.26, 3.6 + (i % 5) * 0.46, 1.1 + (i > 4 ? 0.21 : 0), 4.5, ['#d8432f', '#f0c040', '#2f7f82'][i % 3]!, 0.02);
  b.surface = Surf.Wood;
  for (const z0 of [-5.4, -2.4]) {
    b.box(0.42, 0.06, 1.7, 5.4, 0.45, z0, '#9a6a3c');
    for (const s of [-1, 1]) b.box(0.4, 0.44, 0.06, 5.4, 0.22, z0 + s * 0.7, DARK);
  }
  b.surface = Surf.Generic;
}

/** The two pylons, each beside the wire with an arm over it: the first on the left with a platform, the second on the right. */
export function pylons(b: GeoBuilder): void {
  PYLONS.forEach((s, i) => {
    const side = i ? 1 : -1;
    const [z, top] = [-s, wireY(s) + 1.5];
    const cx = side * 3.35;
    const half = (y: number): number => 0.8 + (top - y) * 0.036;
    const corner = (y: number, k: number): P3 => [cx + (k === 0 || k === 3 ? -1 : 1) * half(y), y, z + (k < 2 ? 1 : -1) * half(y)];
    b.surface = Surf.None;
    const levels: number[] = [top];
    while (levels[levels.length - 1]! > -54) levels.push(levels[levels.length - 1]! - Math.max(2.3, half(levels[levels.length - 1]!) * 1.9));
    levels.forEach((y0, n) => {
      const y1 = levels[n + 1];
      if (y1 === undefined) return;
      const paint = n % 4 < 2 ? '#a9acae' : '#8f8a80';
      for (let k = 0; k < 4; k++) {
        const j = (k + 1) % 4;
        strut(b, corner(y1, k), corner(y0, k), 0.12, paint, 6);
        strut(b, corner(y0, k), corner(y0, j), 0.05, paint, 4);
        strut(b, corner(y1, k), corner(y0, j), 0.045, n % 5 === 3 ? RUST : paint, 4);
        strut(b, corner(y1, j), corner(y0, k), 0.045, paint, 4);
      }
    });
    // The arm over the wire, the shoe the wire lies in, and a guide on each side for whatever passes.
    const y = wireY(s);
    b.box(5.4, 0.3, 0.42, side * 1.55, y + 1.36, z, '#a9acae');
    strut(b, [side * 2.5, y - 0.6, z], [-side * 0.3, y + 1.24, z], 0.06, '#a9acae');
    b.box(0.16, 1.2, 0.3, 0, y + 0.7, z, DARK);
    b.box(0.1, 0.12, 2.5, 0, y + 0.07, z, '#6a4a34');
    for (let k = -2; k <= 2; k++) b.add(new THREE.CylinderGeometry(0.13, 0.13, 0.07, 14).rotateZ(Math.PI / 2), '#b8432c', 0.07, y - 0.13, z + k * 0.5);
    for (const e of [-1, 1]) {
      const x = e * 1.16;
      strut(b, [x, y + 1.3, z], [x, y - 2.9, z], 0.05, e === side ? '#a9acae' : '#c9a02a', 6);
      strut(b, [x, y - 2.6, z - 1.5], [x, y - 2.6, z + 1.5], 0.045, '#c9a02a', 6);
      strut(b, [x, y - 2.6, z - 1.5], [x, y - 0.8, z], 0.03, '#c9a02a', 5);
      strut(b, [x, y - 2.6, z + 1.5], [x, y - 0.8, z], 0.03, '#c9a02a', 5);
    }
    // The planks the riggers stood on.
    const lie = y + LEDGE.y;
    b.surface = Surf.Wood;
    for (let k = 0; k < 9; k++) b.box(1.7, 0.06, 0.26, side * (LEDGE.x + 0.75), lie - 0.03, z - 1.2 + k * 0.3, k % 3 ? '#86684a' : '#6f543a');
    b.surface = Surf.None;
    for (const e of [-1, 1]) strut(b, [side * LEDGE.x, lie - 0.08, z + e * 1.3], [side * 3, lie - 1.2, z + e * 0.8], 0.04, STEEL);
    // A lamp, a number.
    b.box(0.5, 0.5, 0.04, side * 2.5, y + 0.9, z + 0.95, CREAM);
    words(b, i ? 'II' : 'I', side * 2.5, y + 0.74, z + 0.98, 0.32, 0.06, '#1f2a33');
  });
  b.surface = Surf.Generic;
}

/** The wire and the haul rope over it, from one place along it to another. `off` moves it to where it is hung from. */
export function wire(b: GeoBuilder, from: number, to: number = SPAN, off: P3 = [0, 0, 0]): void {
  b.surface = Surf.None;
  const line = (dx: number, dy: number, r: number, colour: string): void => {
    const pts: P3[] = [];
    for (let s = from; s <= to; s += s < 200 ? 4 : 10) pts.push([dx + off[0], wireY(s) + dy + off[1], -s + off[2]]);
    for (let i = 0; i < pts.length - 1; i++) strut(b, pts[i]!, pts[i + 1]!, r * (from + i * 4 > 160 ? 1.7 : 1), colour, 5);
  };
  line(0, 0, 0.034, '#3f4247');
  line(0.17, 0.42, 0.013, '#5a5d61');
}

/** The other side of the valley, shut and small. */
export function farStation(b: GeoBuilder): void {
  const [y, z] = [wireY(SPAN), -SPAN];
  b.surface = Surf.Concrete;
  b.box(9, 5, 10, 0, y - 6.6, z - 4, '#9a9387');
  b.surface = Surf.None;
  for (const s of [-1, 1]) for (const d of [0.6, -7]) b.box(0.3, 6, 0.3, s * 3.8, y - 1.1, z + d, TEAL);
  b.box(9.6, 0.3, 10.4, 0, y + 2, z - 3.4, '#9c6a50', 0.06);
  roundedBox(b, 2.2, 2.1, 2.9, 0, y - 3.2, z - 3, '#b8432c', 0.3);
  b.surface = Surf.Generic;
}

/** The yellow cabin, hanging from the wire by its two arms. `glass`: the panes, in a mesh of their own. */
export function cabin(b: GeoBuilder, glass: GeoBuilder, paint = YELLOW): void {
  b.surface = Surf.None;
  // Four wheels on the wire, in a frame.
  for (const z of [-0.62, -0.22, 0.22, 0.62]) {
    b.add(new THREE.CylinderGeometry(0.15, 0.15, 0.09, 18).rotateZ(Math.PI / 2), '#55595f', 0, 0.16, z);
    b.add(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 10).rotateZ(Math.PI / 2), RUST, 0, 0.16, z);
  }
  for (const s of [-1, 1]) roundedBox(b, 0.04, 0.2, 1.62, s * 0.075, 0.1, 0, '#b8432c', 0.03);
  // The hanger, and the brake that has rusted shut at the foot of it.
  for (const s of [-1, 1]) {
    b.tube([[s * 0.08, 0.05, 0], [s * HANGER, -0.35, 0], [s * HANGER, ROOF + 0.4, 0], [s * 0.42, ROOF, 0]], 0.045, CREAM, 0.2, 8);
  }
  for (const y of [-0.7, -1.4]) b.box(HANGER * 2, 0.07, 0.07, 0, y, 0, CREAM);
  const [bx, by, bz] = BRAKE;
  roundedBox(b, 0.34, 0.24, 0.4, 0, by, 0, RUST, 0.04);
  strut(b, [0.05, by, bz], [bx, by + 0.02, bz], 0.03, '#c8332a', 7);
  b.box(0.08, 0.16, 0.12, bx, by, bz, '#c8332a');
  // The roof: a shallow lid with ribs, a rail round it for the luggage.
  const { x: hx, z: hz } = CABIN_HALF;
  roundedBox(b, hx * 2, 0.24, hz * 2, 0, ROOF - 0.12, 0, paint, 0.1);
  for (const z of [-1.05, -0.55, 0.55, 1.05]) roundedBox(b, hx * 1.7, 0.03, 0.07, 0, ROOF + 0.005, z, '#c98f12', 0.012);
  for (const s of [-1, 1]) strut(b, [s * (hx - 0.12), ROOF + 0.13, -hz + 0.2], [s * (hx - 0.12), ROOF + 0.13, hz - 0.2], 0.02, STEEL);
  for (const s of [-1, 1]) for (const z of [-1.2, 0, 1.2]) strut(b, [s * (hx - 0.12), ROOF, z], [s * (hx - 0.12), ROOF + 0.13, z], 0.016, STEEL);
  // The body: a tub below, posts between the windows, a cream band and a red one.
  const [sill, head] = [CABIN_FLOOR + 0.86, ROOF - 0.2];
  const tub = new THREE.Shape();
  const r = 0.3;
  tub.moveTo(-hx + r, -hz).lineTo(hx - r, -hz).absarc(hx - r, -hz + r, r, -Math.PI / 2, 0, false).lineTo(hx, hz - r).absarc(hx - r, hz - r, r, 0, Math.PI / 2, false).lineTo(-hx + r, hz).absarc(-hx + r, hz - r, r, Math.PI / 2, Math.PI, false).lineTo(-hx, -hz + r).absarc(-hx + r, -hz + r, r, Math.PI, 1.5 * Math.PI, false);
  const pts = tub.getPoints(7).filter((p, i, all) => i === 0 || p.distanceTo(all[i - 1]!) > 1e-4);
  if (pts[0]!.distanceTo(pts[pts.length - 1]!) < 1e-4) pts.pop();
  // Which way is out at each of them, so that bands laid over the wall follow it round the corners with no gaps.
  // The side towards the platform has a doorway in it.
  const near = pts.findIndex((p, i) => p.x === hx && pts[i + 1]?.x === hx);
  pts.splice(near + 1, 0, new THREE.Vector2(hx, -DOORWAY), new THREE.Vector2(hx, DOORWAY));
  const outward = pts.map((_p, i) => {
    const [p, q] = [pts[(i + pts.length - 1) % pts.length]!, pts[(i + 1) % pts.length]!];
    return new THREE.Vector2(q.y - p.y, p.x - q.x).normalize();
  });
  const ring = (out: number, y0: number, y1: number, colour: string, whole = false): void => {
    const g = new THREE.BufferGeometry();
    const pos: number[] = [];
    const nor: number[] = [];
    pts.forEach((p, i) => {
      if (!whole && i === near + 1) return;
      const j = (i + 1) % pts.length;
      const [q, np, nq] = [pts[j]!, outward[i]!, outward[j]!];
      // Outside, and the inside of the same wall.
      for (const s of [1, -1]) {
        const at = (v: THREE.Vector2, n: THREE.Vector2, y: number): readonly [number[], number[]] => [[v.x + n.x * out * s, y, v.y + n.y * out * s], [n.x * s, 0, n.y * s]];
        const [a, b0, c, d] = [at(p, np, y0), at(q, nq, y0), at(q, nq, y1), at(p, np, y1)];
        for (const [v, n] of s > 0 ? [a, c, b0, a, d, c] : [a, b0, c, a, c, d]) pos.push(...v), nor.push(...n);
      }
    });
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    b.add(g, colour, 0, 0, 0);
  };
  ring(0.02, CABIN_FLOOR - 0.05, sill, paint);
  ring(0.03, sill - 0.24, sill - 0.08, CREAM);
  ring(0.032, sill - 0.36, sill - 0.3, '#b8432c');
  ring(0.02, head - 0.1, ROOF - 0.05, paint, true);
  roundedBox(b, hx * 2, 0.16, hz * 2, 0, CABIN_FLOOR - 0.05, 0, DARK, 0.06);
  const posts: P3[] = [[hx, 0, -0.42], [hx, 0, 0.42], [-hx, 0, -0.42], [-hx, 0, 0.42], [0, 0, hz], [0, 0, -hz]];
  for (const [x, , z] of posts) {
    const foot = x === hx ? CABIN_FLOOR : sill;
    b.box(0.07, head - foot + 0.1, 0.07, x, (head + foot) / 2, z, paint);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cylinder(0.05, head - sill + 0.1, sx * (hx - 0.1), (head + sill) / 2, sz * (hz - 0.1), paint, 8);
  for (const s of [-1, 1]) strut(b, [hx - 0.1, sill + 0.03, s * (hz - 0.3)], [hx - 0.1, sill + 0.03, s * 0.45], 0.02, STEEL);
  // What the door runs on.
  b.box(0.05, 0.05, 1.7, hx + 0.055, head + 0.03, 0.42, STEEL);
  words(b, 'I', -0.42, CABIN_FLOOR + 0.2, hz + 0.035, 0.3, 0.06, '#1f2a33');
  b.surface = Surf.Generic;
  glass.box(0.008, head - sill, hz * 1.62, -hx, (head + sill) / 2, 0, '#bfe0ea');
  for (const s of [-1, 1]) {
    glass.box(0.008, head - sill, 0.8, hx, (head + sill) / 2, s * 0.82, '#bfe0ea');
    glass.box(hx * 1.5, head - sill, 0.008, 0, (head + sill) / 2, s * hz, '#bfe0ea');
  }
}

/** Its door, shut: on the right side going out, hung outside the wall, so that it slides back along it. */
export function cabinDoor(b: GeoBuilder, glass: GeoBuilder, paint = YELLOW): void {
  const x = CABIN_HALF.x + 0.055;
  const [foot, sill, head] = [CABIN_FLOOR - 0.02, CABIN_FLOOR + 0.86, ROOF - 0.2];
  const wide = DOORWAY * 2 + 0.1;
  b.surface = Surf.None;
  roundedBox(b, 0.036, sill - foot, wide, x, (sill + foot) / 2, 0, paint, 0.012);
  b.box(0.044, 0.16, wide, x, sill - 0.16, 0, CREAM);
  b.box(0.046, 0.06, wide, x, sill - 0.33, 0, '#b8432c');
  for (const s of [-1, 1]) b.box(0.036, head - sill, 0.07, x, (head + sill) / 2, s * (wide / 2 - 0.035), paint);
  b.box(0.036, 0.08, wide, x, head - 0.03, 0, paint);
  b.box(0.05, 0.04, 0.16, x + 0.03, sill - 0.42, -0.22, STEEL);
  b.surface = Surf.Generic;
  glass.box(0.008, head - sill, wide - 0.12, x, (head + sill) / 2, 0, '#bfe0ea');
}

/** The service trolley: "a plank with two wheels." */
export function trolley(b: GeoBuilder): void {
  b.surface = Surf.None;
  for (const z of [-0.4, 0.4]) {
    b.add(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 18).rotateZ(Math.PI / 2), '#55595f', 0, 0.17, z);
    b.add(new THREE.CylinderGeometry(0.05, 0.05, 0.15, 10).rotateZ(Math.PI / 2), RUST, 0, 0.17, z);
    b.box(0.05, 0.5, 0.09, 0.09, -0.02, z, '#c9a02a');
  }
  b.box(0.05, 0.1, 1.05, 0.1, -0.24, 0, '#c9a02a');
  // Two rods down to the ends of the plank, the crank on an arm from the front one, and its chain up to the wheel.
  for (const z of [-0.62, 0.62]) b.tube([[0.1, -0.24, z * 0.72], [0.02, -0.55, z], [0, PLANK, z]], 0.026, STEEL, 0.12, 8);
  strut(b, [0, CRANK.y, -0.62], [0, CRANK.y, CRANK.z + 0.08], 0.03, '#c9a02a', 7);
  for (const s of [-1, 1]) strut(b, [0.1, 0.1, -0.4 + s * 0.09], [0.05, CRANK.y, CRANK.z + s * 0.06], 0.009, DARK, 4);
  b.surface = Surf.Wood;
  b.box(0.44, 0.05, 1.62, 0, PLANK - 0.025, 0, '#a87c4a');
  b.surface = Surf.None;
  for (const z of [-0.62, 0.62]) b.box(0.48, 0.03, 0.08, 0, PLANK - 0.06, z, STEEL);
  b.surface = Surf.Generic;
}

/** The crank by itself, about its own axle. */
export function crank(b: GeoBuilder): void {
  b.surface = Surf.None;
  b.add(new THREE.TorusGeometry(0.1, 0.014, 6, 20).rotateY(Math.PI / 2), DARK, 0.05, 0, 0);
  strut(b, [-CRANK.x, 0, 0], [CRANK.x, 0, 0], 0.016, STEEL, 7);
  for (const s of [-1, 1]) {
    strut(b, [s * CRANK.x, 0, 0], [s * CRANK.x, s * CRANK.r, 0], 0.014, STEEL, 6);
    strut(b, [s * CRANK.x, s * CRANK.r, 0], [s * (CRANK.x + 0.13), s * CRANK.r, 0], 0.022, '#6a4a2c', 8);
  }
  b.surface = Surf.Generic;
}

/** Where the cabin's floor is level with the platform. */
export const DOCK_FLOOR = wireY(DOCK) + CABIN_FLOOR;
