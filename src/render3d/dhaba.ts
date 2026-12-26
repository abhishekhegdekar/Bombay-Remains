/**
 * The dhaba by the highway where the family stops at dusk: a tin roof over an open kitchen, the
 * chai still on the fire, biscuit jars along the counter, string cots for the drivers in front, and
 * the diesel for its generator in a drum round the side.
 */
import * as THREE from 'three';
import type { SetKit } from './checkpoints';
import { against } from './footExits';
import { GeoBuilder } from './geo';
import { plasticChair } from './society';
import { Surf } from './surfaces';

/** Its middle, and how far in front of that the counter's face is. */
export const DHABA = { x: 3.4, z: -13.2, counter: { x: -1.9, z: 2.25, w: 3.9, top: 0.98 }, drum: { x: 5.15, z: 0.55 } } as const;

/** Where something in the dhaba's own frame stands in the scene. */
export const inDhaba = (x: number, z: number): [number, number] => [DHABA.x + x, DHABA.z + z];

/** A string cot: a wooden frame on turned legs, its webbing woven both ways. */
function cot(b: GeoBuilder, x: number, z: number, ry: number): void {
  const [c, s] = [Math.cos(ry), Math.sin(ry)];
  const at = (u: number, v: number): [number, number] => [x + u * c + v * s, z - u * s + v * c];
  const [L, W, H] = [1.85, 0.86, 0.42];
  b.surface = Surf.Wood;
  for (const u of [-1, 1]) for (const v of [-1, 1]) {
    const [px, pz] = at((u * L) / 2, (v * W) / 2);
    b.lathe([[0.03, 0], [0.045, 0.1], [0.03, 0.18], [0.05, 0.32], [0.045, H + 0.06]], px, 0, pz, '#6a4a2a', 1, 10);
  }
  for (const v of [-1, 1]) b.add(new THREE.CylinderGeometry(0.032, 0.032, L, 10).rotateZ(Math.PI / 2), '#7a5632', at(0, (v * W) / 2)[0], H, at(0, (v * W) / 2)[1], 0, ry, 0);
  for (const u of [-1, 1]) b.add(new THREE.CylinderGeometry(0.03, 0.03, W, 10).rotateX(Math.PI / 2), '#7a5632', at((u * L) / 2, 0)[0], H, at((u * L) / 2, 0)[1], 0, ry, 0);
  b.surface = Surf.Fabric;
  b.rbox(L - 0.06, 0.02, W - 0.05, x, H - 0.005, z, '#cdbf9c', 0.008, 1, 0, ry, 0);
  b.surface = Surf.None;
  for (let i = 0; i < 9; i++) {
    const [px, pz] = at(-L / 2 + 0.2 + i * 0.18, 0);
    b.box(0.05, 0.008, W - 0.05, px, H + 0.008, pz, i % 2 ? '#a8432f' : '#e4d8b8', 0, ry, 0);
  }
}

/** A glass of chai, or a clean one upside down. */
function glass(b: GeoBuilder, x: number, y: number, z: number, full: boolean): void {
  b.cylinder(0.026, 0.085, x, y + 0.043, z, '#b9c6c4', 10, 0.032);
  if (full) b.cylinder(0.029, 0.004, x, y + 0.084, z, '#b07a48', 10);
}

/** A big jar of biscuits with a red lid. */
function jar(b: GeoBuilder, x: number, y: number, z: number, what: string): void {
  b.cylinder(0.105, 0.24, x, y + 0.12, z, '#cfdcd8', 16, 0.105);
  for (let i = 0; i < 4; i++) b.cylinder(0.107, 0.034, x, y + 0.035 + i * 0.05, z, i % 2 ? what : '#d9a862', 16);
  b.cylinder(0.095, 0.05, x, y + 0.262, z, '#b8281f', 16);
}

export function dhaba(k: SetKit): void {
  const { dark } = k;
  const { x, z } = DHABA;
  k.hold(x, z - 0.2, 4.6, 2.9, 'dhaba');
  against(k, x, z, 0, (q) => {
    const { b, glow } = q;
    // The floor, and three walls round the kitchen.
    b.surface = Surf.Concrete;
    b.box(8.8, 0.1, 6.4, 0, 0.05, 0.4, '#8f887a');
    b.surface = Surf.Plaster;
    b.box(8.2, 2.75, 0.18, 0, 1.45, -2.1, '#c9a46a');
    for (const s of [-1, 1]) b.box(0.18, 2.75, 3.6, s * 4.1, 1.45, -0.35, '#c08a4e');
    b.box(8.22, 0.9, 0.2, 0, 0.55, -2.08, '#4f7d6a');
    for (const s of [-1, 1]) {
      b.box(0.2, 0.9, 3.62, s * 4.1, 0.55, -0.35, '#4f7d6a');
      b.box(0.205, 0.06, 3.63, s * 4.1, 1.02, -0.35, '#e8dcc0');
    }
    // The wall between the kitchen and the store, with its doorway.
    b.box(0.14, 2.75, 1.5, 1.1, 1.45, -1.3, '#c9a46a');
    // Posts, a beam, and the tin roof out over the front.
    b.surface = Surf.Wood;
    for (const px of [-4.1, -0.05, 4.1]) b.cylinder(0.075, 2.7, px, 1.42, 3.25, '#5f442a', 10);
    b.box(8.5, 0.14, 0.14, 0, 2.76, 3.25, '#5f442a');
    b.surface = Surf.Metal;
    const ribs = 34;
    for (let i = 0; i < ribs; i++) b.box(9 / ribs + 0.01, 0.035, 6.3, -4.5 + (i + 0.5) * (9 / ribs), 3.02 + (i % 2) * 0.03, 0.5, i % 9 === 4 ? '#94603e' : i % 2 ? '#7f878c' : '#8f979c', 0.07);
    // Tyres and stones, so that the wind leaves it where it is.
    b.surface = Surf.None;
    for (const [tx, tz] of [[-2.7, 0.4], [2.9, -0.7]] as const) b.add(new THREE.TorusGeometry(0.29, 0.11, 10, 22).rotateX(Math.PI / 2 + 0.07), '#1b1b1d', tx, 3.17 - tz * 0.07 + 0.035, tz);
    // The board along the front of it.
    b.box(5.4, 0.86, 0.07, 0, 3.32, 3.6, '#7d1f1c');
    // On the coast they cook what the boats bring.
    const [title, sub] = k.region === 'coast' ? ['SAGAR FISH THALI', 'Surmai · Bangda · Sol kadhi · Open all night'] : ['SHIV SHAKTI DHABA', 'Chai · Dal fry · Tandoori roti · Open all night'];
    q.sign({ title: title!, sub, bg: '#a02a20', fg: '#ffe7b0', w: 5.2, h: 0.72, x: 0, y: 3.32, z: 3.65 });

    // The counter: brick under a stone top, two fires let into it.
    const C = DHABA.counter;
    b.surface = Surf.Brick;
    b.box(C.w, C.top - 0.16, 0.78, C.x, (C.top - 0.06) / 2 + 0.05, C.z, '#a5583c');
    b.surface = Surf.Concrete;
    b.rbox(C.w + 0.12, 0.08, 0.92, C.x, C.top - 0.02, C.z, '#6d6a64', 0.02, 1);
    b.surface = Surf.None;
    const y = C.top + 0.02;
    for (const [i, fx] of [-3.15, -2.3].entries()) {
      b.cylinder(0.24, 0.07, fx, y + 0.035, C.z, '#26282b', 18);
      (i ? b : glow).cylinder(0.16, 0.02, fx, y + 0.068, C.z, i ? '#17181a' : '#ff7a2a', 16);
      for (let r = 0; r < 3; r++) b.box(0.3, 0.03, 0.03, fx + Math.cos(r * 2.09) * 0.06, y + 0.085, C.z + Math.sin(r * 2.09) * 0.06, '#3a3d40', 0, -r * 2.09, 0);
    }
    // The chai, on the one that is still hot: a wide brass pot, half full, and the ladle standing in it.
    b.lathe([[0.12, 0], [0.19, 0.03], [0.225, 0.13], [0.2, 0.23], [0.215, 0.26], [0.19, 0.255], [0.18, 0.2]], -3.15, y + 0.1, C.z, '#c08a3c', 1, 22);
    b.cylinder(0.186, 0.006, -3.15, y + 0.3, C.z, '#a86c3c', 20);
    b.tube([[-3.06, y + 0.26, C.z], [-2.96, y + 0.5, C.z + 0.03], [-2.93, y + 0.58, C.z + 0.04]], 0.009, '#b8bcc0', 0, 6);
    for (const s of [-1, 1]) b.add(new THREE.TorusGeometry(0.045, 0.01, 6, 12), '#a87832', -3.15 + s * 0.24, y + 0.27, C.z, 0, 0, 0);
    // The kettle beside it, a tray of glasses, one of them never drunk.
    b.lathe([[0.1, 0], [0.13, 0.03], [0.12, 0.12], [0.06, 0.17], [0.055, 0.19], [0, 0.2]], -2.3, y + 0.1, C.z, '#9aa0a4', 1, 18);
    b.tube([[-2.19, y + 0.17, C.z], [-2.1, y + 0.24, C.z], [-2.08, y + 0.28, C.z]], 0.014, '#9aa0a4', 0, 6);
    b.add(new THREE.TorusGeometry(0.075, 0.009, 6, 14, Math.PI), '#26282b', -2.3, y + 0.28, C.z);
    b.rbox(0.5, 0.02, 0.32, -1.7, y + 0.01, C.z + 0.14, '#aeb4b8', 0.01, 1);
    for (let i = 0; i < 6; i++) glass(b, -1.86 + (i % 3) * 0.15, y + 0.02, C.z + 0.07 + Math.floor(i / 3) * 0.13, i === 1 || i === 5);
    for (const [i, c] of ['#c48a44', '#8a5a30', '#d8b070', '#c48a44'].entries()) jar(b, -1.1 + i * 0.27, y, C.z - 0.12, c);
    // One packet out already, torn open.
    b.rbox(0.2, 0.05, 0.07, -0.72, y + 0.025, C.z + 0.26, '#d8a02a', 0.015, 1, 0, 0.4, 0);
    b.box(0.07, 0.052, 0.072, -0.72, y + 0.025, C.z + 0.26, '#b8281f', 0, 0.4, 0);

    // Behind it: shelves of steel, sacks, bottles, a calendar.
    for (const sy of [1.35, 1.85]) {
      b.surface = Surf.Wood;
      b.box(4.4, 0.05, 0.3, -1.6, sy, -1.85, '#6a4a2c');
      b.surface = Surf.None;
      for (let i = 0; i < 11; i++) {
        const bx = -3.6 + i * 0.4;
        if (sy < 1.6) b.cylinder(0.11, 0.05 + (i % 3) * 0.05, bx, sy + 0.05 + (i % 3) * 0.025, -1.85, '#a8aeb2', 14);
        else b.cylinder(0.04, 0.22, bx, sy + 0.135, -1.85, ['#c8842a', '#3f7a4a', '#a83a2c', '#d8d2c0'][i % 4]!, 10, 0.03);
      }
    }
    b.box(0.42, 0.56, 0.02, 2.4, 1.75, -1.98, '#e8e0cc');
    b.box(0.38, 0.26, 0.025, 2.4, 1.88, -1.975, '#d9782a');
    b.surface = Surf.Fabric;
    for (const [sx, sz, h] of [[2.2, -1.5, 0.62], [2.9, -1.55, 0.7], [2.55, -1.0, 0.55]] as const) b.rbox(0.56, h, 0.42, sx, 0.1 + h / 2, sz, h > 0.6 ? '#cbb88c' : '#b8a272', 0.14, 2);
    // Bulbs down the front, and one over the fires.
    b.surface = Surf.None;
    for (let i = 0; i < 12; i++) {
      const at = (n: number): [number, number, number] => [-4.1 + n * (8.2 / 12), 2.66 - Math.abs(Math.sin((n / 6) * Math.PI)) * 0.22, 3.36];
      b.tube([at(i), at(i + 1)], 0.009, '#1c1c1f', 0, 4);
      if (i) {
        const [bx, by, bz] = at(i);
        glow.ellipsoid(0.05, 0.062, 0.05, bx, by - 0.07, bz, ['#ffd890', '#ff9a5a', '#ffe9b8'][i % 3]!, 8);
      }
    }
    b.tube([[-1.9, 2.85, 1.6], [-1.9, 2.25, 1.6]], 0.008, '#1c1c1f', 0, 4);
    glow.ellipsoid(0.06, 0.08, 0.06, -1.9, 2.19, 1.6, '#ffe2a0', 10);

    // Round the side: the drum, its hand pump and a funnel, and the generator it feeds.
    const D = DHABA.drum;
    b.cylinder(0.3, 0.9, D.x, 0.45, D.z, '#2f5f9a', 20);
    for (const yy of [0.02, 0.31, 0.6, 0.89]) b.ring(0.302, 0.302, 0.022, D.x, yy, D.z, '#274f80', 20);
    b.cylinder(0.03, 0.44, D.x + 0.1, 1.1, D.z, '#8d949a', 10);
    b.tube([[D.x + 0.1, 1.22, D.z], [D.x + 0.26, 1.27, D.z + 0.05], [D.x + 0.42, 1.1, D.z + 0.1], [D.x + 0.44, 0.5, D.z + 0.12]], 0.018, '#1c1c1e', 0.2, 6);
    b.box(0.26, 0.025, 0.04, D.x + 0.02, 1.33, D.z, '#b8281f', 0, 0.5, 0.2);
    b.surface = Surf.Metal;
    b.rbox(0.62, 0.6, 1.05, D.x, 0.42, D.z - 1.4, '#c89a2a', 0.04, 1);
    b.surface = Surf.None;
    for (let i = 0; i < 5; i++) b.box(0.64, 0.03, 0.5, D.x, 0.28 + i * 0.07, D.z - 1.32, '#6a5218');
    b.tube([[D.x + 0.1, 0.7, D.z - 1.75], [D.x + 0.1, 1.15, D.z - 1.75], [D.x + 0.2, 1.22, D.z - 1.75]], 0.03, '#3a3d40', 0, 7);
    b.tube([[D.x - 0.1, 0.7, D.z - 1.2], [D.x - 0.5, 1.9, D.z - 1.0], [4.05, 2.5, 0.6]], 0.012, '#1c1c1f', 0.25, 4);
    q.sign({ title: 'DIESEL', bg: '#274f80', fg: '#f4f1e6', w: 0.36, h: 0.13, x: D.x, y: 0.47, z: D.z + 0.302 });
    b.surface = Surf.Generic;
  });
  // The cots and the tables out in front.
  const { b } = k;
  cot(b, x + 2.55, z + 4.35, 0.12);
  cot(b, x + 6.7, z + 3.5, -0.5);
  b.surface = Surf.None;
  const [tx, tz] = [x - 5.2, z + 3.6];
  b.rbox(0.9, 0.04, 0.9, tx, 0.74, tz, '#d8d4c8', 0.015, 1, 0, 0.2, 0);
  for (const [dx, dz] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]] as const) b.cylinder(0.025, 0.72, tx + dx, 0.36, tz + dz, '#b8b4a8', 8);
  glass(b, tx - 0.15, 0.76, tz + 0.1, true);
  glass(b, tx + 0.2, 0.76, tz - 0.16, true);
  b.cylinder(0.11, 0.015, tx + 0.02, 0.768, tz + 0.27, '#aeb4b8', 16);
  plasticChair(b, tx + 0.95, tz + 0.1, -Math.PI / 2 + 0.25, '#b8382c');
  // And one that went over when they got up.
  plasticChair(b, tx - 0.95, tz - 0.05, Math.PI / 2 + 0.5, '#e4e0d6');
  b.surface = Surf.Generic;
  // Lit against the evening, inside and along the front.
  k.lamp(x - 1.9, 2.1, z + 1.9, '#ffb868', dark ? 13 : 9);
  k.lamp(x + 1.6, 2.4, z + 3.9, '#ffb060', dark ? 12 : 7);
  k.halo(x - 1.9, 2.19, z + 1.6, 0.7, '#ffc070');
  k.halo(x - 3.15, 1.1, z + 2.25, 0.5, '#ff8a3a', 0.8);
}
