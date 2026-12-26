import * as THREE from 'three';
import type { Rng } from '../core/rng';
import { GeoBuilder } from './geo';
import { lampLit } from './masonry';
import { Surf } from './surfaces';

/**
 * What makes a street front a house and not a painted box: rooms with somebody's lamp and curtains
 * in them, doors, canvas over the shops, shutters, cornices, pipes and the marks of the rain.
 *
 * As in facade.ts, `face` is the wall's x on the street side and `side` which side of the road it
 * stands on, so out of the wall is -side. Flat things are quads: two triangles, not a box's twelve.
 * Where a thing was a plain lit rectangle before, it costs about as much now.
 */

const quadGeo = (w: number, h: number): THREE.BufferGeometry => new THREE.PlaneGeometry(w, h);
export const tone = (hex: string, k: number): string => `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;
export const blend = (a: string, b: string, k: number): string => `#${new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString()}`;
const pick = <T>(rng: Rng, a: readonly T[]): T => a[rng.int(0, a.length)]!;

/** A flat rectangle on the wall, `out` metres off it. */
export function flat(b: GeoBuilder, face: number, side: number, out: number, y: number, z: number, w: number, h: number, colour: string): void {
  b.add(quadGeo(w, h), colour, face - side * out, y, z, 0, (-side * Math.PI) / 2, 0);
}

/** Bulbs, tubes, a lamp under a shade, a television: no two rooms are lit alike. */
const ROOMS = ['#e8a860', '#d99a58', '#f0bb78', '#c98a50', '#e6c08c', '#b9c4b8', '#e0a566', '#7f90b4'];
const CLOTH = ['#7a3f2c', '#8a6a42', '#3f5a62', '#6a4a6e', '#8f8468', '#4e6a48', '#9a4a3a'];

/**
 * A pane with a room behind it. Lit: bright by its lamp and dim towards the floor, curtains drawn part
 * way, sometimes somebody there. Dark: glass, a little of the sky in its upper half.
 */
export function pane(b: GeoBuilder, glow: GeoBuilder, rng: Rng, face: number, side: number, out: number, y: number, z: number, w: number, h: number, lit: boolean, dark: string, warm: string): void {
  const x = face - side * out;
  const ry = (-side * Math.PI) / 2;
  const turned = (g: THREE.BufferGeometry, off = 0, dy = 0, dz = 0): THREE.BufferGeometry => g.rotateY(ry).translate(x - side * off, y + dy, z + dz);
  if (!lit) {
    const g = lampLit(quadGeo(w, h), blend(dark, '#7f93b8', 0.24), -h / 2, h / 2);
    // Down to the room's own dark, not to a lamp's brown.
    const [p, c, lo] = [g.getAttribute('position'), g.getAttribute('color') as THREE.BufferAttribute, new THREE.Color(dark)];
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) c.setXYZ(i, lo.r, lo.g, lo.b);
    b.addPainted(turned(g));
    return;
  }
  const room = blend(pick(rng, ROOMS), warm, 0.18);
  glow.addPainted(turned(lampLit(quadGeo(w, h), room, -h / 2, h / 2)));
  const cloth = blend(pick(rng, CLOTH), room, 0.3);
  const drawn = rng.next();
  if (drawn < 0.72) {
    // Both curtains back, or one across.
    const [l, r] = drawn < 0.42 ? [0.2, 0.2] : drawn < 0.57 ? [0.5, 0.14] : [0.14, 0.5];
    for (const [s, k] of [[-1, l], [1, r]] as const) glow.addPainted(turned(lampLit(quadGeo(w * k, h), cloth, -h * 0.9, h / 2), 0.008, 0, s * (w / 2 - (w * k) / 2)));
  } else if (drawn > 0.93 && h > 1) {
    // Somebody standing at it.
    flat(b, face, side, out + 0.012, y - h * 0.22, z + w * 0.08, w * 0.34, h * 0.56, '#17120f');
    b.add(new THREE.CircleGeometry(w * 0.11, 9), '#17120f', x - side * 0.012, y + h * 0.15, z + w * 0.08, 0, ry, 0);
  }
}

/** Two leaves of old louvred shutter, folded back against the wall. */
export function louvres(b: GeoBuilder, face: number, side: number, y: number, z: number, w: number, h: number, colour: string): void {
  const lw = w * 0.42;
  for (const s of [-1, 1]) {
    const at = z + s * (w / 2 + lw / 2 + 0.06);
    b.box(0.05, h, lw, face - side * 0.045, y, at, colour);
    b.closeOnly = true;
    for (let k = 0; k < 5; k++) flat(b, face, side, 0.073, y - h * 0.38 + k * h * 0.19, at, lw * 0.76, 0.05, tone(colour, 0.6));
    b.closeOnly = false;
  }
}

type At = [number, number, number];

/** The colours of canvas over a shop: a stripe and its other half. */
const CANVAS: Record<string, string> = {};
const other = (c: string): string => (CANVAS[c] ??= blend(c, '#efe6d0', 0.72));

/**
 * Canvas over a shop on its iron rods: striped or plain, sagging a little between them, sun-faded
 * towards the edge, with a scalloped strip hanging from it.
 */
export function awning(b: GeoBuilder, rng: Rng, face: number, side: number, y: number, cz: number, w: number, colour: string, deep = 1.4): void {
  const was = b.surface;
  b.surface = Surf.Fabric;
  const striped = rng.chance(0.55);
  const n = Math.max(2, Math.round(w / 0.46));
  const sw = w / n;
  const [y0, y1] = [y + 0.26, y - 0.24];
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  const at = (u: number, k: number): At => {
    const z = cz - w / 2 + k * sw;
    return [face - side * (0.04 + u * deep), y0 + (y1 - y0) * u - Math.sin(u * Math.PI) * 0.05 * (k % 3 ? 1 : 0.2), z];
  };
  const tri = (p: Array<At>, shade: number[]): void => {
    const list = side > 0 ? p : [p[0]!, p[2]!, p[1]!];
    const sh = side > 0 ? shade : [shade[0]!, shade[2]!, shade[1]!];
    list.forEach((v, i) => {
      pos.push(...v);
      col.push(c.r * sh[i]!, c.g * sh[i]!, c.b * sh[i]!);
    });
  };
  for (let k = 0; k < n; k++) {
    c.set(striped && k % 2 ? other(colour) : colour);
    for (const [u0, u1, a, z] of [[0, 0.5, 0.78, 0.95], [0.5, 1, 0.95, 1.08]] as const) {
      const [p, q, r, s] = [at(u0, k), at(u1, k), at(u1, k + 1), at(u0, k + 1)];
      tri([p, r, q], [a, z, z]);
      tri([p, s, r], [a, a, z]);
      // Its underside, in its own shade.
      tri([p, q, r], [0.42, 0.42, 0.42]);
      tri([p, r, s], [0.42, 0.42, 0.42]);
    }
    // The strip along its edge, a point to each stripe.
    const [q, r] = [at(1, k), at(1, k + 1)];
    const low: At = [q[0], q[1] - 0.24, (q[2] + r[2]) / 2];
    const ql: At = [q[0], q[1] - 0.1, q[2]];
    const rl: At = [r[0], r[1] - 0.1, r[2]];
    for (const back of [false, true]) {
      const f = (u: At, v: At, w2: At): void => tri(back ? [u, w2, v] : [u, v, w2], back ? [0.5, 0.5, 0.5] : [0.98, 0.98, 0.98]);
      f(q, r, ql);
      f(r, rl, ql);
      f(ql, rl, low);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  b.addPainted(g);
  b.surface = Surf.None;
  b.closeOnly = true;
  for (const s of [-1, 1]) {
    const z = cz + s * (w / 2 - 0.03);
    b.box(deep * 1.02, 0.03, 0.03, face - side * (deep / 2), y0 - 0.62, z, '#33343a', 0, 0, side * -0.28);
  }
  b.closeOnly = false;
  b.surface = was;
}

/** A shop shut for the night: ribbed steel rolled down out of its box, a painted name or none, two padlocks. */
export function shutterDown(b: GeoBuilder, rng: Rng, face: number, side: number, cz: number, w: number, top = 2.3): void {
  const was = b.surface;
  const steel = pick(rng, ['#8e9399', '#7a8088', '#5f7f8c', '#8c6a50', '#6d7f62']);
  const h = top - 0.12;
  b.surface = Surf.None;
  b.box(0.08, h, w, face - side * 0.03, 0.12 + h / 2, cz, steel);
  const n = Math.floor(h / 0.17);
  for (let i = 0; i < n; i++) flat(b, face, side, 0.074, 0.24 + i * 0.17, cz, w - 0.06, 0.045, tone(steel, 0.66));
  b.rbox(0.3, 0.32, w + 0.1, face - side * 0.13, top + 0.1, cz, tone(steel, 0.8), 0.04);
  for (const s of [-1, 1]) {
    b.box(0.11, h, 0.09, face - side * 0.06, 0.12 + h / 2, cz + s * (w / 2), tone(steel, 0.5));
    b.closeOnly = true;
    b.box(0.06, 0.1, 0.08, face - side * 0.1, 0.26, cz + s * w * 0.3, '#b08d3a');
    b.closeOnly = false;
  }
  if (rng.chance(0.5)) flat(b, face, side, 0.08, 1.35, cz + rng.range(-0.1, 0.1) * w, Math.min(1.7, w * 0.55), 0.62, pick(rng, ['#c9a23a', '#b9503c', '#d8d2c0', '#3f6f9a']));
  b.surface = was;
}

/** The ground floor of a house with no shop in it: its door up a step, a window behind bars, the meters, old bills. */
export function groundFloor(b: GeoBuilder, glow: GeoBuilder, rng: Rng, face: number, side: number, cz: number, w: number, wall: string, trim: string, lit: number, dark: string, warm: string): void {
  const s = rng.chance(0.5) ? 1 : -1;
  const door = cz + s * w * 0.24;
  const paint = pick(rng, ['#3f5a4a', '#5a4030', '#2f4d66', '#6e3a30', '#4a4a50']);
  b.box(0.1, 2.35, 1.22, face - side * 0.02, 1.22, door, trim);
  b.box(0.06, 2.1, 0.96, face - side * 0.06, 1.16, door, paint);
  for (const y of [0.72, 1.5]) for (const k of [-1, 1]) flat(b, face, side, 0.094, y, door + k * 0.23, 0.34, 0.6, tone(paint, 0.7));
  // The fanlight over it: somebody has left the stairs lit.
  pane(b, glow, rng, face, side, 0.095, 2.08, door, 0.86, 0.22, rng.chance(0.6), dark, warm);
  b.surface = Surf.Concrete;
  b.box(0.5, 0.16, 1.4, face - side * 0.25, 0.2, door, '#8d8778');
  b.surface = Surf.None;
  if (w > 3) {
    const at = cz - s * w * 0.2;
    b.box(0.08, 1.36, 1.26, face - side * 0.02, 1.62, at, trim);
    pane(b, glow, rng, face, side, 0.066, 1.62, at, 1.1, 1.2, rng.chance(lit), dark, warm);
    b.closeOnly = true;
    for (let k = -3; k <= 3; k++) b.box(0.02, 1.24, 0.02, face - side * 0.12, 1.62, at + k * 0.17, '#2c2d31');
    b.closeOnly = false;
    b.box(0.16, 0.42, 0.62, face - side * 0.08, 1.5, cz + s * (w * 0.24 - 0.98), '#6d7278');
  }
  for (let i = rng.int(0, 4); i > 0; i--) flat(b, face, side, 0.012 + i * 0.003, rng.range(1.1, 1.9), cz - s * w * rng.range(0.4, 0.46), 0.34, 0.46, pick(rng, ['#c9bf9c', '#a9b7bd', '#c79a86', '#b8c2a0']));
  void wall;
}

/** What ties a house's front together: a dado, bands and corner strips in its second colour, the cornice, a rain pipe, stains. */
export function dressFront(b: GeoBuilder, rng: Rng, face: number, side: number, cz: number, w: number, h: number, fh: number, wall: string, trim: string, shop: boolean, india: boolean): void {
  if (!GeoBuilder.facade) return;
  const was = b.surface;
  b.surface = india ? Surf.Plaster : Surf.Concrete;
  const second = rng.chance(0.5) ? blend(wall, trim, 0.6) : tone(wall, 0.74);
  if (!shop) flat(b, face, side, 0.008, 0.48, cz, w, 0.96, tone(wall, 0.6));
  else if (india && rng.chance(0.4)) flat(b, face, side, 0.006, fh / 2 + 0.2, cz, w, fh + 0.3, second);
  for (const s of [-1, 1]) b.box(0.12, h - 0.5, 0.26, face - side * 0.03, h / 2 + 0.15, cz + s * (w / 2 - 0.145), second);
  // The cornice, two steps out.
  b.box(0.3, 0.2, w + 0.08, face - side * 0.12, h - 0.16, cz, second);
  b.box(0.46, 0.12, w + 0.16, face - side * 0.2, h + 0.02, cz, trim);
  b.surface = Surf.None;
  if (india) {
    const z = cz + (rng.chance(0.5) ? 1 : -1) * (w / 2 - 0.36);
    b.cylinder(0.055, h - 0.3, face - side * 0.12, h / 2 - 0.1, z, pick(rng, ['#6f6a62', '#7d5a48', '#55606a']), 6);
    // Green and black under the parapet and the sills, longest where the pipe leaks.
    for (let i = 0; i < 5; i++) {
      const long = rng.range(0.5, i ? 1.7 : 3.4);
      const y = i < 3 ? h - 0.28 : fh * rng.int(1, Math.max(2, Math.floor(h / fh))) + 0.62;
      flat(b, face, side, 0.012 + i * 0.003, y - long / 2, i ? cz + rng.range(-0.42, 0.42) * w : z, rng.range(0.14, 0.55), long, tone(wall, rng.range(0.66, 0.84)));
    }
  }
  b.surface = was;
}

/** One floor of an old wooden gallery along a chawl: its edge, turned posts, balusters between two rails, brackets. */
export function gallery(b: GeoBuilder, rng: Rng, face: number, side: number, y: number, fh: number, cz: number, w: number, wood: string): void {
  const out = 1.12;
  const x = face - side * out;
  const was = b.surface;
  b.surface = Surf.Wood;
  b.box(0.1, 0.26, w, x, y - 0.02, cz, tone(wood, 0.8));
  for (const [ry, t] of [[1, 0.08], [0.24, 0.05]] as const) b.box(0.07, t, w, x, y + ry, cz, wood);
  const n = Math.max(2, Math.round(w / 2.1));
  for (let i = 0; i <= n; i++) {
    const z = cz - w / 2 + 0.06 + ((w - 0.12) * i) / n;
    b.box(0.11, fh - 0.2, 0.11, x, y + fh / 2 + 0.02, z, wood);
    // The bracket under the next floor's edge.
    if (GeoBuilder.facade) for (const s of i === 0 ? [1] : i === n ? [-1] : [-1, 1]) b.box(0.06, 0.07, 0.52, x, y + fh - 0.34, z + s * 0.2, wood, s * 0.75);
  }
  b.surface = Surf.None;
  const m = Math.floor(w / 0.24);
  b.closeOnly = true;
  for (let k = 1; k < m; k++) b.add(quadGeo(0.05, 0.76), tone(wood, 0.92), x - side * 0.01, y + 0.62, cz - w / 2 + (k * w) / m, 0, (-side * Math.PI) / 2, 0);
  b.closeOnly = false;
  // What hangs on it: a sheet, a row of clothes, a pot of tulsi.
  b.surface = Surf.Fabric;
  for (let z = cz - w / 2 + 0.7; z < cz + w / 2 - 0.7; z += rng.range(0.7, 2.6)) {
    const r = rng.next();
    const cloth = pick(rng, ['#c0503f', '#3f74b8', '#d8ab38', '#e4dcc8', '#3f8a68', '#8a5aa8', '#d88a9a']);
    if (r < 0.3) b.box(0.03, rng.range(0.6, 0.85), rng.range(0.7, 1.1), x - side * 0.05, y + 0.68, z, cloth);
    else if (r < 0.55) b.box(0.02, rng.range(0.4, 0.62), 0.36, x + side * 0.1, y + fh - 0.95, z, cloth);
    else if (r < 0.66) {
      b.surface = Surf.None;
      b.cylinder(0.13, 0.2, x, y + 1.14, z, '#a0573a', 8, 0.1);
      b.blob(0.18, x, y + 1.36, z, '#4c7f3c', 0.9);
      b.surface = Surf.Fabric;
    }
  }
  b.surface = was;
}

/** Iron bars round a balcony, `out` metres off the wall, from its floor at `y` up. */
export function railing(b: GeoBuilder, face: number, side: number, y: number, cz: number, w: number, out: number, colour: string): void {
  const was = b.surface;
  b.surface = Surf.None;
  const x = face - side * out;
  for (const up of [0.12, 0.92]) {
    b.box(0.045, 0.045, w, x, y + up, cz, colour);
    for (const s of [-1, 1]) b.box(out, 0.04, 0.04, face - side * (out / 2), y + up, cz + s * (w / 2 - 0.02), colour);
  }
  // (The bars from both sides, and only from close by.)
  b.closeOnly = true;
  const n = Math.round(w / 0.17);
  for (let i = 0; i <= n; i++) b.box(0.02, 0.8, 0.02, x, y + 0.52, cz - w / 2 + (i * w) / n, colour);
  for (const s of [-1, 1]) for (let k = 1; k < 5; k++) b.box(0.02, 0.8, 0.02, face - side * (k * out) / 5, y + 0.52, cz + s * (w / 2 - 0.02), colour);
  b.closeOnly = false;
  b.surface = was;
}

/** The front of a block of flats: on every floor a balcony to each flat with the room behind it, and a window beside. */
export function flatsFront(b: GeoBuilder, glow: GeoBuilder, rng: Rng, face: number, side: number, cz: number, w: number, floors: number, fh: number, wall: string, lit: number, dark: string, warm: string): void {
  const cols = Math.max(1, Math.round(w / 4.2));
  const cw = w / cols;
  const rail = pick(rng, ['#8fa3b0', '#a9a294', '#6f8a8e', '#b08a72']);
  const trim = blend(wall, '#f0ebe0', 0.5);
  for (let f = 1; f < floors; f++) {
    const y = f * fh;
    b.surface = Surf.Concrete;
    b.box(0.14, 0.16, w, face - side * 0.04, y, cz, trim);
    for (let c = 0; c < cols; c++) {
      const s = c % 2 ? -1 : 1;
      const z0 = cz - w / 2 + cw * (c + 0.5);
      const [bal, win] = [z0 - s * cw * 0.2, z0 + s * cw * 0.29];
      const bw = cw * 0.52;
      pane(b, glow, rng, face, side, 0.02, y + 1.25, bal, bw * 0.86, 2.1, rng.chance(lit), dark, warm);
      pane(b, glow, rng, face, side, 0.05, y + 1.6, win, cw * 0.26, 1.15, rng.chance(lit), dark, warm);
      b.surface = Surf.Concrete;
      b.box(1.1, 0.14, bw, face - side * 0.55, y + 0.05, bal, trim);
      b.surface = Surf.None;
      b.box(0.05, 0.86, bw, face - side * 1.07, y + 0.6, bal, rail);
      if (rng.chance(0.3)) b.box(0.03, 0.55, bw * rng.range(0.25, 0.5), face - side * 1.13, y + 0.74, bal + rng.range(-0.2, 0.2), pick(rng, ['#c0503f', '#3f74b8', '#d8ab38', '#e4dcc8', '#3f8a68']));
      else if (rng.chance(0.3)) b.box(0.32, 0.5, 0.75, face - side * 0.2, y + 0.65, win, '#c9c7be');
    }
  }
  b.surface = Surf.Generic;
}
