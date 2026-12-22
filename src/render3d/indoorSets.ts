import * as THREE from 'three';
import type { SignReq } from './checkpoints';
import type { Stain } from './stains';
import type { CarStyle } from './cars';
import type { GeoBuilder } from './geo';
import { roomWindow } from './shopfront';
import { noticeBoard, pot } from './society';
import { Surf } from './surfaces';
import { Rng } from '../core/rng';

/**
 * The rooms the story starts in, on the night of the sirens: Raj's flat, the landing outside its
 * door, and the government parking behind the building where the Colonel's SUV stands. And the
 * workshop, which borrows the garage screen's own room.
 *
 * The family stands round (1.5, 2) and the camera looks from +z, so each room has its back wall a
 * little behind them, walls down both sides, and an open front.
 */
export type Indoor = 'home' | 'landing' | 'basement' | 'workshop';

export interface IndoorKit {
  /** Furniture and everything else that throws a shadow. */
  b: GeoBuilder;
  /** Walls, ceiling and floor: lit, but they never shade the room from the lights outside it. */
  shell: GeoBuilder;
  glow: GeoBuilder;
  lamp(x: number, y: number, z: number, col: string, power: number, halo?: boolean): void;
  /** A soft glow round something bright. */
  halo(x: number, y: number, z: number, size: number, col: string): void;
  sign(s: SignReq): void;
  /** A soft mark on the floor: oil, damp, a puddle. Sets without them do without. */
  stain?(s: Stain): void;
}

/** How a room is lit before its own lamps: sky light, ground light, a key from above, the dark outside. */
export const INDOOR_LIGHT: Record<Indoor, { top: string; ground: string; hemi: number; key: string; keyI: number; dark: string }> = {
  home: { top: '#8f93b8', ground: '#5a4636', hemi: 0.75, key: '#ffdcae', keyI: 0.7, dark: '#0a0c14' },
  landing: { top: '#8ea2a8', ground: '#4a4438', hemi: 0.7, key: '#dff0ea', keyI: 0.6, dark: '#0a0d10' },
  basement: { top: '#7f8ea0', ground: '#3c3a36', hemi: 0.65, key: '#d6e6f2', keyI: 0.6, dark: '#0b0e13' },
  workshop: { top: '#ffe0bd', ground: '#4a3f3a', hemi: 0.95, key: '#ffd3a0', keyI: 1.5, dark: '#1c1a20' },
};

/** Where the SUV stands in the rooms that have one: x, z, yaw. */
export const INDOOR_SUV: Partial<Record<Indoor, [number, number, number]>> = {
  basement: [-2.9, -3.6, -2.15],
  workshop: [-0.6, -4.2, -2.3],
};

/** The other cars in the staff parking: x, z, yaw, and what they are. An officer's old Ambassador, a jeep, a hatchback. */
export const PARKED: ReadonlyArray<{ x: number; z: number; yaw: number; style: CarStyle; len: number; body: string; vintage?: boolean; hero?: boolean }> = [
  { x: 4.55, z: -6.15, yaw: Math.PI + 0.03, style: 'classic', len: 4.3, body: '#e6e2d6', vintage: true, hero: true },
  { x: -7.85, z: -6.3, yaw: -0.02, style: 'hatch', len: 3.7, body: '#7a2f2a' },
];

/** Where the workshop's room sits, so its ride stands on its turntable behind the family. */
export const WORKSHOP_AT = [-0.6, -4.2] as const;

interface Room { x0: number; x1: number; z0: number; z1: number; h: number }

/** Four sides of a room, with a painted dado, a skirting and a line between the two colours. */
function shellOf(s: GeoBuilder, r: Room, wall: string, dado: string, line: string, ceiling: string, gap?: readonly [x0: number, x1: number]): void {
  const [w, d] = [r.x1 - r.x0, r.z1 - r.z0];
  const [cx, cz] = [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];
  const cut = 1.15;
  s.surface = Surf.Generic;
  s.box(w, 0.2, d, cx, r.h + 0.1, cz, ceiling);
  // `gap`: a full-height opening in the back wall.
  const runs: Array<[number, number]> = gap ? [[r.x0, gap[0]], [gap[1], r.x1]] : [[r.x0, r.x1]];
  for (const [a, e] of runs) {
    const [rw, rx] = [e - a, (a + e) / 2];
    s.box(rw, r.h - cut, 0.2, rx, (r.h + cut) / 2, r.z0 - 0.1, wall);
    s.box(rw, cut, 0.2, rx, cut / 2, r.z0 - 0.1, dado);
    s.box(rw, 0.05, 0.03, rx, cut, r.z0 + 0.01, line);
    s.box(rw, 0.1, 0.03, rx, 0.05, r.z0 + 0.012, '#4a3a30');
  }
  for (const x of [r.x0 - 0.1, r.x1 + 0.1]) s.box(0.2, r.h - cut, d, x, (r.h + cut) / 2, cz, wall);
  for (const x of [r.x0 - 0.1, r.x1 + 0.1]) s.box(0.2, cut, d, x, cut / 2, cz, dado);
  for (const [x, k] of [[r.x0, 1], [r.x1, -1]] as const) s.box(0.03, 0.05, d, x + k * 0.01, cut, cz, line);
  for (const [x, k] of [[r.x0, 1], [r.x1, -1]] as const) s.box(0.03, 0.1, d, x + k * 0.012, 0.05, cz, '#4a3a30');
}

/** A tube light on its batten; `on` false for a dead one. */
function tube(k: IndoorKit, x: number, y: number, z: number, alongX: boolean, on: boolean, col = '#e4f4f0'): void {
  const [w, d] = alongX ? [1.25, 0.06] : [0.06, 1.25];
  k.b.box(w + 0.06, 0.06, d + 0.04, x, y + 0.05, z, '#d8d6cc');
  (on ? k.glow : k.b).box(w, 0.045, d, x, y, z, on ? col : '#8f959a');
  // The glow sits round the tube itself, not in the air where the set's light hangs.
  if (on) for (const s of [-1, 0, 1]) k.halo(x + (alongX ? s * 0.42 : 0), y - 0.03, z + (alongX ? 0 : s * 0.42), 0.62, '#9fb0ac');
}

/** A panelled flat door in its frame, on a wall facing +z, with a name plate, a peephole and a latch. */
export function flatDoor(k: Pick<IndoorKit, 'b' | 'shell' | 'sign'>, x: number, z: number, colour: string, name: string | null, open = 0): void {
  const { b } = k;
  b.surface = Surf.Wood;
  for (const s of [-1, 1]) b.box(0.1, 2.2, 0.14, x + s * 0.52, 1.1, z + 0.05, '#4a2f1e');
  b.box(1.14, 0.1, 0.14, x, 2.22, z + 0.05, '#4a2f1e');
  if (open > 0) {
    k.shell.box(0.94, 2.14, 0.02, x, 1.08, z + 0.015, '#07080a');
    const c = Math.cos(open);
    b.box(0.92, 2.12, 0.05, x - 0.46 + c * 0.46, 1.07, z + 0.08 + Math.sin(open) * 0.46, colour, 0, -open, 0);
    b.surface = Surf.Generic;
    return;
  }
  b.box(0.94, 2.14, 0.06, x, 1.08, z + 0.05, colour);
  b.surface = Surf.Generic;
  for (const y of [0.55, 1.5]) for (const s of [-1, 1]) b.rbox(0.34, y < 1 ? 0.7 : 0.85, 0.03, x + s * 0.21, y, z + 0.085, colour, 0.012, 1);
  b.add(knob(), '#c9a24a', x + 0.38, 1.02, z + 0.12);
  b.box(0.05, 0.2, 0.02, x + 0.38, 1.18, z + 0.09, '#8f959a');
  // A toran of marigolds and mango leaves over the frame.
  for (let i = 0; i < 11; i++) {
    const u = i / 10 - 0.5;
    b.ellipsoid(0.035, 0.035, 0.03, x + u * 1.02, 2.14 - Math.sin((u + 0.5) * Math.PI) * 0.09, z + 0.15, i % 2 ? '#f0941e' : '#f4c430', 7);
    if (i % 2) b.box(0.05, 0.12, 0.01, x + u * 1.02, 2.05 - Math.sin((u + 0.5) * Math.PI) * 0.09, z + 0.145, '#3f7a3a');
  }
  if (name) k.sign({ title: name, bg: '#2a2320', fg: '#e8c878', w: 0.46, h: 0.13, x, y: 1.72, z: z + 0.108 });
}

const knob = (): THREE.BufferGeometry => new THREE.SphereGeometry(0.035, 12, 8);

/** An orange road cone with its white sleeve. */
export function roadCone(b: GeoBuilder, x: number, z: number, y = 0, k = 1): void {
  b.rbox(0.34 * k, 0.035 * k, 0.34 * k, x, y + 0.018 * k, z, '#c8481c', 0.012 * k, 1);
  b.cylinder(0.125 * k, 0.5 * k, x, y + 0.28 * k, z, '#e8641e', 14, 0.026 * k);
  b.cylinder(0.092 * k, 0.12 * k, x, y + 0.3 * k, z, '#f2efe6', 14, 0.069 * k);
}

/** Raj's flat, a quarter to three in the morning: the sirens outside, one lamp lit. */
function home(k: IndoorKit): void {
  const { b, shell, glow } = k;
  const r: Room = { x0: -3.9, x1: 5.6, z0: -2.7, z1: 10.5, h: 3 };
  shellOf(shell, r, '#9fb8a4', '#4f7d78', '#e2d8bc', '#d5d0c0');
  shell.surface = Surf.Tile;
  shell.box(r.x1 - r.x0, 0.1, r.z1 - r.z0, 0.85, -0.05, 3.9, '#a89a84');
  shell.surface = Surf.Generic;
  // The window on the city: grille, curtains, the sky red over the far blocks.
  const wx = 2.55;
  const wz = r.z0 + 0.02;
  glow.box(1.9, 1.35, 0.02, wx, 1.75, wz, '#101a34');
  glow.box(1.9, 0.5, 0.02, wx, 1.36, wz + 0.004, '#2a2038');
  glow.box(1.9, 0.2, 0.02, wx, 1.2, wz + 0.008, '#5a2a30');
  for (const [i, h] of [0.5, 0.75, 0.42, 0.9, 0.6, 0.7].entries()) {
    const x = wx - 0.8 + i * 0.32;
    glow.box(0.27, h, 0.01, x, 1.08 + h / 2, wz + 0.016, '#090d18');
    for (let j = 0; j < 3; j++) if ((i * 3 + j * 5) % 4 === 1) glow.box(0.04, 0.05, 0.006, x - 0.07 + (j % 2) * 0.13, 1.2 + j * 0.18, wz + 0.024, j % 2 ? '#c89a50' : '#7f97a8');
  }
  for (let i = 0; i <= 8; i++) b.box(0.018, 1.35, 0.018, wx - 0.95 + i * 0.2375, 1.75, wz + 0.09, '#2c2e33');
  for (const y of [1.3, 1.75, 2.2]) b.box(1.9, 0.02, 0.018, wx, y, wz + 0.09, '#2c2e33');
  b.surface = Surf.Wood;
  for (const s of [-1, 1]) b.box(0.09, 1.5, 0.12, wx + s * 0.98, 1.75, wz + 0.06, '#6a4630');
  for (const y of [1.04, 2.46]) b.box(2.05, 0.09, 0.14, wx, y, wz + 0.06, '#6a4630');
  b.surface = Surf.Fabric;
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) b.cylinder(0.07, 1.75, wx + s * (1.0 + i * 0.085 - 0.2), 1.68, wz + 0.2 + (i % 2) * 0.03, i % 2 ? '#8a5a3e' : '#9c6a48', 8, 0.055);
  b.surface = Surf.Generic;
  b.tube([[wx - 1.45, 2.58, wz + 0.2], [wx + 1.45, 2.58, wz + 0.2]], 0.018, '#c2a060', 0, 8);
  // The bed, sheets thrown back, and a trunk under it.
  b.surface = Surf.Wood;
  b.rbox(1.9, 0.3, 2.3, -2.7, 0.32, 0.2, '#5a3a26', 0.03);
  b.rbox(1.95, 0.95, 0.09, -2.7, 0.62, -0.98, '#6a4630', 0.04);
  b.surface = Surf.Fabric;
  b.rbox(1.82, 0.2, 2.2, -2.7, 0.56, 0.22, '#d8d2c4', 0.08, 3);
  for (const s of [-1, 1]) b.rbox(0.68, 0.17, 0.44, -2.7 + s * 0.44, 0.73, -0.6, s < 0 ? '#e8e2d2' : '#c9d6d2', 0.08, 3, 0.12, s * 0.12, 0);
  b.rbox(1.2, 0.14, 1.2, -2.95, 0.7, 0.75, '#3a5f86', 0.07, 3, 0.03, 0.3, 0.05);
  b.rbox(0.7, 0.16, 0.6, -2.35, 0.74, 1.05, '#3a5f86', 0.08, 3, -0.1, -0.4, 0.1);
  b.surface = Surf.Generic;
  // Bedside: a lamp left on, a glass of water, the phone's charger.
  b.surface = Surf.Wood;
  b.rbox(0.5, 0.55, 0.45, -1.35, 0.28, -0.85, '#6a4630', 0.02);
  b.surface = Surf.Generic;
  b.cylinder(0.08, 0.04, -1.35, 0.58, -0.9, '#8a6a3a', 14);
  b.cylinder(0.018, 0.24, -1.35, 0.7, -0.9, '#8a6a3a', 8);
  glow.cylinder(0.16, 0.2, -1.35, 0.9, -0.9, '#e8b468', 18, 0.1);
  b.cylinder(0.03, 0.1, -1.2, 0.6, -0.74, '#a8c0c8', 10);
  k.lamp(-1.35, 1.15, -0.3, '#ffb866', 6);
  // The steel cupboard every Mumbai flat has, a suitcase on top, a mirror on its door.
  b.rbox(1.05, 2.0, 0.5, -0.05, 1.0, r.z0 + 0.3, '#6f8590', 0.03);
  b.box(0.012, 1.86, 0.01, -0.05, 1.0, r.z0 + 0.556, '#3a464c');
  b.box(0.34, 0.95, 0.012, 0.21, 1.3, r.z0 + 0.558, '#a9bcc4');
  b.box(0.03, 0.16, 0.03, -0.1, 1.02, r.z0 + 0.57, '#c2c7ce');
  b.rbox(0.8, 0.24, 0.4, -0.05, 2.13, r.z0 + 0.3, '#7a2f2a', 0.05, 2);
  // Television on a low unit, its red light on; schoolbooks and a globe by it.
  b.surface = Surf.Wood;
  b.rbox(1.5, 0.42, 0.42, 4.55, 0.3, r.z0 + 0.3, '#5a3a26', 0.02);
  b.surface = Surf.Generic;
  b.rbox(1.05, 0.62, 0.05, 4.55, 0.86, r.z0 + 0.28, '#0f1114', 0.02);
  b.box(0.3, 0.03, 0.18, 4.55, 0.53, r.z0 + 0.3, '#1a1c20');
  glow.box(0.02, 0.012, 0.01, 4.98, 0.58, r.z0 + 0.312, '#ff3a2a');
  for (const [i, c] of ['#c8482e', '#3a6aa8', '#e0a830', '#3f7a5a'].entries()) b.box(0.24, 0.035, 0.18, 4.0, 0.53 + i * 0.036, r.z0 + 0.32, c, 0, i * 0.15, 0);
  // The wall: a clock at 2:47, the family's photograph, a calendar, a shelf with the gods.
  b.add(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 28).rotateX(Math.PI / 2), '#7a2f2a', 1.05, 2.3, r.z0 + 0.03);
  b.add(new THREE.CircleGeometry(0.145, 28), '#f2ecdc', 1.05, 2.3, r.z0 + 0.054);
  const hand = (turn: number, len: number, w: number): void => b.box(w, len, 0.006, 1.05 + Math.sin(turn) * len * 0.42, 2.3 + Math.cos(turn) * len * 0.42, r.z0 + 0.06, '#1c1c1e', 0, 0, -turn);
  hand(((2 + 47 / 60) / 12) * Math.PI * 2, 0.075, 0.014);
  hand((47 / 60) * Math.PI * 2, 0.115, 0.009);
  b.box(0.52, 0.4, 0.03, -2.0, 1.95, r.z0 + 0.02, '#5a3a26');
  b.box(0.44, 0.32, 0.012, -2.0, 1.95, r.z0 + 0.04, '#c9b48c');
  for (const [i, h] of [0.2, 0.17, 0.11].entries()) {
    const c = ['#2f4f7a', '#c8482e', '#e0a830'][i]!;
    b.box(0.09, h * 0.7, 0.006, -2.12 + i * 0.12, 1.79 + h * 0.35, r.z0 + 0.05, c);
    b.ellipsoid(0.028, 0.034, 0.005, -2.12 + i * 0.12, 1.81 + h * 0.86, r.z0 + 0.05, '#8a5a3a', 10);
  }
  b.box(0.3, 0.42, 0.01, 3.95, 2.1, r.z0 + 0.012, '#f0e8d4');
  b.box(0.3, 0.17, 0.012, 3.95, 2.22, r.z0 + 0.014, '#d8742a');
  // A round rug under the family, slippers where they were kicked off, Lara's bag half packed.
  b.surface = Surf.Fabric;
  b.cylinder(2.1, 0.02, 1.5, 0.012, 2.2, '#8a3b2c', 40);
  b.cylinder(1.8, 0.024, 1.5, 0.014, 2.2, '#c9a468', 40);
  b.cylinder(1.65, 0.028, 1.5, 0.016, 2.2, '#7a3428', 40);
  b.surface = Surf.Generic;
  for (const [x, z, a] of [[-1.35, 1.2, 0.4], [-1.15, 1.45, -0.7]] as const) b.rbox(0.1, 0.035, 0.26, x, 0.03, z, '#3a6aa8', 0.016, 1, 0, a, 0);
  b.rbox(0.36, 0.44, 0.22, 4.3, 0.22, 1.1, '#d8582e', 0.08, 2, -0.15, 0.5, 0);
  b.rbox(0.26, 0.2, 0.08, 4.38, 0.18, 1.23, '#f2c230', 0.03, 1, -0.15, 0.5, 0);
  // The front door in the right wall, bolted, a chair shoved under its handle.
  b.surface = Surf.Wood;
  b.box(0.06, 2.12, 0.98, r.x1 - 0.03, 1.06, 0.6, '#7a4a2e');
  for (const s of [-1, 1]) b.box(0.12, 2.2, 0.1, r.x1 - 0.05, 1.1, 0.6 + s * 0.54, '#4a2f1e');
  b.box(0.42, 0.05, 0.42, r.x1 - 0.42, 0.62, 0.62, '#5a3a26', 0, 0, 0.35);
  for (const s of [-1, 1]) {
    b.box(0.04, 0.95, 0.04, r.x1 - 0.24, 0.75, 0.62 + s * 0.18, '#5a3a26', 0, 0, 0.35);
    b.box(0.04, 0.5, 0.04, r.x1 - 0.62, 0.3, 0.62 + s * 0.18, '#5a3a26', 0, 0, 0.35);
  }
  b.surface = Surf.Generic;
  // The ceiling fan, stopped with the power dipping, and the tube light over the cupboard.
  b.cylinder(0.02, 0.35, 1.4, 2.83, 2.2, '#e0dccf', 8);
  b.cylinder(0.12, 0.1, 1.4, 2.62, 2.2, '#e0dccf', 16);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.4;
    b.box(0.62, 0.012, 0.14, 1.4 + Math.cos(a) * 0.42, 2.6, 2.2 - Math.sin(a) * 0.42, '#c9c2b0', 0.08, a, 0);
  }
  k.lamp(3.6, 2.3, 4.6, '#9fb4ff', 7, false);
  // Red and blue from the street, washing in at the window.
  k.lamp(wx, 1.9, r.z0 + 1.1, '#ff5a4a', 2, false);
}

/**
 * A lift that hasn't run for weeks, on a wall facing +z: a collapsible gate over a dark shaft, the
 * call plate, the maintenance board tied across it with tape, a cone and the lift man's open toolbox.
 */
export function deadLift(k: Pick<IndoorKit, 'b' | 'shell' | 'glow' | 'sign'>, lx: number, z: number): void {
  const { b } = k;
  k.shell.box(1.3, 2.25, 0.02, lx, 1.12, z + 0.012, '#0a0b0d');
  for (const s of [-1, 1]) b.box(0.14, 2.35, 0.12, lx + s * 0.72, 1.17, z + 0.06, '#6f747a');
  b.box(1.58, 0.16, 0.12, lx, 2.4, z + 0.06, '#6f747a');
  for (let i = 0; i <= 8; i++) b.box(0.022, 2.2, 0.03, lx - 0.6 + i * 0.15, 1.12, z + 0.1, '#4a4f55');
  for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) b.box(0.012, 0.56, 0.012, lx - 0.525 + i * 0.15, 0.32 + j * 0.54, z + 0.125, '#3a3e44', 0, 0, (i + j) % 2 ? 0.27 : -0.27);
  b.rbox(0.12, 0.24, 0.03, lx + 0.95, 1.25, z + 0.02, '#c2c7ce', 0.01);
  k.glow.box(0.03, 0.03, 0.01, lx + 0.95, 1.2, z + 0.04, '#ff3a2a');
  // Out of use: a board tied across the gate, tape, and the lift man's cone and open toolbox.
  k.sign({ title: 'LIFT UNDER MAINTENANCE', sub: 'PLEASE USE THE STAIRS', bg: '#f2c230', fg: '#1c1c1e', w: 1.02, h: 0.36, x: lx, y: 1.55, z: z + 0.2 });
  b.box(1.08, 0.42, 0.02, lx, 1.55, z + 0.185, '#1c1c1e');
  for (const s of [-1, 1]) b.tube([[lx + s * 0.44, 1.76, z + 0.19], [lx + s * 0.4, 1.95, z + 0.13]], 0.006, '#d8d2c2', 0, 6);
  for (const [y0, y1] of [[0.62, 0.98], [1.02, 0.66]] as const) {
    const len = Math.hypot(1.5, y1 - y0);
    const a = Math.atan2(y1 - y0, 1.5);
    b.box(len, 0.075, 0.006, lx, (y0 + y1) / 2, z + 0.15 + (y0 > y1 ? 0.012 : 0), '#f2c230', 0, 0, a);
    for (let i = 0; i < 9; i++) {
      const u = (i - 4) * (len / 9);
      b.box(0.05, 0.076, 0.004, lx + Math.cos(a) * u, (y0 + y1) / 2 + Math.sin(a) * u, z + 0.155 + (y0 > y1 ? 0.012 : 0), '#1c1c1e', 0, 0, a);
    }
  }
  roadCone(b, lx - 0.62, z + 0.62);
  b.rbox(0.42, 0.16, 0.22, lx + 0.5, 0.08, z + 0.6, '#b8281f', 0.02, 1, 0, 0.25, 0);
  b.box(0.36, 0.02, 0.16, lx + 0.5, 0.165, z + 0.6, '#26282c', 0, 0.25, 0);
  b.box(0.42, 0.012, 0.2, lx + 0.46, 0.25, z + 0.49, '#b8281f', -1.2, 0.25, 0);
  b.box(0.03, 0.02, 0.26, lx + 0.12, 0.012, z + 0.78, '#aeb4ba', 0, 0.7, 0);
}

/**
 * A dog-leg stair in its well behind the back wall: nine steps down into the dark on the left, nine
 * up to the half landing on the right, where the flight turns under a pierced window on the night.
 */
function stairwell(k: IndoorKit, w: { x0: number; x1: number; mid: number; z: number; back: number }, h: number): void {
  const { b, shell, glow } = k;
  const [rise, run, n] = [0.17, 0.27, 9];
  const top = rise * n;
  const wall = '#a29d7c';
  // The well's own walls, on down below the floor, and its ceiling.
  const deep = -2.4;
  const cx = (w.x0 + w.x1) / 2;
  // Behind the room's back wall, tucked into its thickness.
  const front = w.z - 2.46;
  shell.box(w.x1 - w.x0 + 0.2, h, 0.2, cx, h / 2, w.back - 0.1, wall);
  shell.box(0.2, h, w.z - w.back, w.x1 + 0.1, h / 2, (w.z + w.back) / 2, wall);
  shell.box(0.2, h, front - w.back, w.x0 - 0.1, h / 2, (w.back + front) / 2, wall);
  // Below the floor the light gives out.
  shell.box(w.x1 - w.x0, -deep, 0.1, cx, deep / 2, w.back + 0.05, '#28332d');
  shell.box(0.1, -deep, w.z - w.back, w.x0 - 0.05, deep / 2, (w.z + w.back) / 2, '#48604f');
  shell.box(0.1, -deep, w.z - w.back, w.mid + 0.05, deep / 2, (w.z + w.back) / 2, '#3c5044');
  shell.box(w.x1 - w.x0 + 0.2, 0.2, front + 0.08 - w.back, cx, h + 0.101, (w.back + front + 0.08) / 2, '#8a8778');
  // Down, each step darker than the one above it.
  shell.surface = Surf.Concrete;
  const wl = w.mid - w.x0 - 0.06;
  for (let i = 0; i < n; i++) {
    const c = new THREE.Color('#8d8776').multiplyScalar(Math.max(0.16, 1 - i * 0.1));
    shell.box(wl, 0.4, run + 0.01, w.x0 + wl / 2, -rise * (i + 1) - 0.2, w.z - run * (i + 0.5), `#${c.getHexString()}`);
  }
  // Up: solid steps to the half landing, a nosing on each, a slab where it turns.
  const wr = w.x1 - w.mid;
  const ux = (w.mid + w.x1) / 2;
  b.surface = Surf.Concrete;
  for (let i = 0; i < n; i++) {
    const y = rise * (i + 1);
    b.box(wr, y, run, ux, y / 2, w.z - run * (i + 0.5), i % 2 ? '#97917f' : '#9d9785');
    b.box(wr, 0.03, 0.05, ux, y - 0.012, w.z - run * i + 0.012, '#7d7768');
  }
  b.box(w.x1 - w.x0, 0.14, w.z - run * n - w.back, cx, top - 0.07, (w.z - run * n + w.back) / 2, '#97917f');
  b.surface = Surf.Generic;
  // The pierced window over the half landing, the night behind it.
  const vx = cx + 0.2;
  glow.box(1.1, 0.9, 0.02, vx, top + 1.02, w.back + 0.012, '#26344e');
  for (let i = 0; i <= 5; i++) b.box(0.05, 0.96, 0.07, vx - 0.55 + i * 0.22, top + 1.02, w.back + 0.04, '#b9b49a');
  for (let i = 0; i <= 4; i++) b.box(1.15, 0.05, 0.07, vx, top + 0.57 + i * 0.225, w.back + 0.04, '#b9b49a');
  // Railings: up beside the flight, and round the open side of the well.
  const rail = '#7a3428';
  const post = (x: number, y: number, z: number, t = 0.9): void => b.box(0.028, t, 0.028, x, y + t / 2, z, '#3a5a50');
  for (let i = 0; i < n; i++) post(w.mid, rise * (i + 1), w.z - run * (i + 0.5));
  b.tube([[w.mid, rise + 0.9, w.z - run * 0.2], [w.mid, top + 0.98, w.z - run * n + 0.05]], 0.032, rail, 0, 10);
  b.box(0.09, 1.12, 0.09, w.mid, 0.56, w.z + 0.06, rail);
  b.add(new THREE.SphereGeometry(0.065, 12, 8), rail, w.mid, 1.16, w.z + 0.06);
  for (let i = 0; i <= 11; i++) post(w.x0 - 0.02, 0, w.z - 0.04 - i * 0.2);
  b.tube([[w.x0 - 0.02, 0.92, w.z + 0.05], [w.x0 - 0.02, 0.92, -2.86]], 0.032, rail, 0, 10);
  b.box(0.08, 1.02, 0.08, w.x0 - 0.02, 0.51, w.z + 0.02, rail);
  k.lamp(vx, top + 1.1, w.back + 0.7, '#7f9ad0', 1.6, false);
}

/** The landing outside: two doors, a dead lift, the stairs going down into the dark. */
function landing(k: IndoorKit): void {
  const { b, shell } = k;
  const rng = new Rng(3021);
  const r: Room = { x0: -4.6, x1: 6.2, z0: -2.9, z1: 10.5, h: 3.05 };
  // The stairwell opens the back wall on the right: down on its left side, up on its right.
  const well = { x0: 3.4, x1: r.x1, mid: 4.76, z: r.z0 + 2.4, back: r.z0 - 1.5 };
  shellOf(shell, r, '#b9b48e', '#5d7f6c', '#7a3428', '#b8b4a2', [well.x0, well.x1]);
  shell.surface = Surf.Tile;
  shell.box(well.x0 - r.x0, 0.1, r.z1 - r.z0, (r.x0 + well.x0) / 2, -0.05, 3.8, '#8f8a7c');
  // (The two halves of the floor overlap, one a hair lower, so no light shows through the join.)
  shell.box(r.x1 - well.x0 + 0.1, 0.1, r.z1 - well.z, (r.x1 + well.x0 - 0.1) / 2, -0.0515, (r.z1 + well.z) / 2, '#8f8a7c');
  shell.surface = Surf.Generic;
  flatDoor(k, -3.3, r.z0, '#7a4a2e', 'R. SAWANT');
  flatDoor(k, -1.1, r.z0, '#3f6a72', 'DESAI', 1.1);
  deadLift(k, 1.55, r.z0);
  k.sign({ title: '4', bg: '#7a3428', fg: '#f2ecdc', w: 0.32, h: 0.32, x: 2.95, y: 2.2, z: r.z0 + 0.03 });
  stairwell(k, well, r.h);
  // Meter board, a bulb of wires, the fire bucket, shoes by the doors, a plant, a fallen dabba.
  b.rbox(0.75, 0.6, 0.12, -2.2, 1.85, r.z0 + 0.06, '#5a4a3a', 0.02);
  for (let i = 0; i < 4; i++) {
    b.rbox(0.14, 0.2, 0.07, -2.46 + i * 0.175, 1.85, r.z0 + 0.15, '#23262b', 0.02);
    b.add(new THREE.CircleGeometry(0.045, 14), '#c9d2d0', -2.46 + i * 0.175, 1.88, r.z0 + 0.188);
  }
  b.tube([[-2.2, 2.15, r.z0 + 0.05], [-2.2, 2.7, r.z0 + 0.05], [3.4, 2.72, r.z0 + 0.05]], 0.016, '#2a2c30', 0.08, 6);
  b.cylinder(0.12, 0.24, 2.75, 1.35, r.z0 + 0.16, '#c8281f', 14, 0.15);
  for (const [i, c] of ['#3a3030', '#8a4a2a', '#2f5a86', '#d8582e', '#26282c'].entries()) {
    for (const s of [-1, 1]) b.rbox(0.09, 0.06, 0.25, -4.0 + i * 0.3 + s * 0.06, 0.035, r.z0 + 0.36 + (i % 2) * 0.1, c, 0.025, 1, 0, s * 0.12 + i * 0.1, 0);
  }
  pot(b, rng, -0.3, 0, r.z0 + 0.3, true);
  noticeBoard(b, rng, r.x0 + 0.12, 1.2, Math.PI / 2);
  for (const [x, z] of [[-1.7, 0.4], [-1.45, 0.7]] as const) b.cylinder(0.1, 0.09, x, 0.05, z, '#aeb4ba', 16);
  for (let i = 0; i < 9; i++) b.box(rng.range(0.14, 0.28), 0.006, rng.range(0.18, 0.3), rng.range(-3.8, 3.2), 0.006 + i * 0.0006, rng.range(-1.8, 5.5), i % 3 ? '#e0dac8' : '#c9b48c', 0, rng.range(0, 3), 0);
  // One good tube, one dead, and the torch-dark well.
  tube(k, 0.4, 2.86, 0.8, true, true);
  tube(k, -3.2, 2.86, 3.2, true, false);
  k.lamp(1.2, 2.5, 3.6, '#dff4ea', 9, false);
  k.lamp(-1.1, 1.4, r.z0 + 0.5, '#ff8a5a', 1.2, false);
}

/** The government parking: a low slab on painted columns, the Colonel's SUV in its bay. */
function basement(k: IndoorKit): void {
  const { b, shell, glow } = k;
  const rng = new Rng(7707);
  const r: Room = { x0: -11, x1: 10, z0: -9.5, z1: 13, h: 3.3 };
  shellOf(shell, r, '#9a9c96', '#6f7672', '#d8b030', '#7d7f7c');
  shell.surface = Surf.Concrete;
  shell.box(r.x1 - r.x0, 0.1, r.z1 - r.z0, -0.5, -0.05, 1.75, '#6d6f70');
  // Beams under the slab.
  for (const x of [-7.2, -0.2, 6.6]) shell.box(0.5, 0.36, r.z1 - r.z0, x, r.h - 0.18, 1.75, '#74767a');
  for (const x of [-7.2, -0.2, 6.6]) for (const z of [-7.2, 5.6]) {
    if (x === -0.2 && z > 0) continue;
    b.surface = Surf.Concrete;
    b.rbox(0.55, r.h, 0.55, x, r.h / 2, z, '#a5a6a0', 0.04);
    b.surface = Surf.None;
    for (let i = 0; i < 4; i++) b.rbox(0.575, 0.22, 0.575, x, 0.2 + i * 0.22, z, i % 2 ? '#1f2022' : '#d8a92a', 0.04);
    b.surface = Surf.Generic;
  }
  // Bays: painted lines, wheel stops, numbers on the wall, oil where cars have stood.
  for (let i = 0; i < 6; i++) b.box(0.1, 0.008, 4.8, -9.4 + i * 3.1, 0.006, -6.6, '#cfcab8');
  for (let i = 0; i < 5; i++) {
    const x = -7.85 + i * 3.1;
    b.surface = Surf.Concrete;
    b.rbox(1.7, 0.13, 0.2, x, 0.065, -8.6, '#b9b7ac', 0.04);
    b.surface = Surf.Generic;
    k.sign({ title: `G ${11 + i}`, bg: '#6f7672', fg: '#e8d9a0', w: 0.6, h: 0.3, x, y: 0.85, z: r.z0 + 0.03 });
    k.stain?.({ x: x + rng.range(-0.4, 0.4), z: -6 + rng.range(-0.8, 0.8), rx: rng.range(0.35, 0.8), rz: rng.range(0.3, 0.55), ry: rng.range(0, 3), col: '#17181a', a: 0.5 });
  }
  k.sign({ title: 'GOVERNMENT STAFF PARKING', bg: '#1f3f66', fg: '#f2ecdc', w: 3.6, h: 0.44, x: 1.9, y: 2.35, z: r.z0 + 0.04 });
  // Pipes and a cable tray along the slab, a leak and its puddle.
  for (const [y, z, rad, c] of [[2.88, -8.9, 0.08, '#b8281f'], [2.98, -8.5, 0.055, '#7f8a90'], [2.92, -9.2, 0.07, '#5f6a70']] as const) b.tube([[r.x0, y, z], [r.x1, y, z]], rad, c, 0, 10);
  b.box(r.x1 - r.x0, 0.05, 0.26, -0.5, 2.8, -7.9, '#4f555b');
  k.stain?.({ x: 7.6, z: -5.2, rx: 1.5, rz: 1.0, ry: 0.4, col: '#1d2125', a: 0.55 });
  k.stain?.({ x: 7.7, z: -5.2, rx: 0.8, rz: 0.5, ry: 0.4, col: '#2a3036', a: 0.85, water: true });
  for (const [x, z, a] of [[-3.2, 0.6, 0.2], [2.4, 3.2, 0.9], [5.8, 1.4, 1.6], [-6.4, 5.8, 0.4]] as const) k.stain?.({ x, z, rx: 1.7, rz: 0.9, ry: a, col: '#2c2e30', a: 0.24 });
  // (The cars in the bays are real ones: PARKED below.) Stores, tyres, the guard's table and chair.
  for (let i = 0; i < 6; i++) b.rbox(0.62, 0.42, 0.5, 8.7 + (i % 2) * 0.1, 0.21 + Math.floor(i / 2) * 0.43, -7.6 + (i % 2) * 0.62, i % 3 ? '#6a5a3a' : '#5a6340', 0.02, 1, 0, (i % 3) * 0.08, 0);
  for (let i = 0; i < 4; i++) b.add(new THREE.TorusGeometry(0.27, 0.1, 10, 22).rotateX(Math.PI / 2), '#1a1b1d', -9.9, 0.1 + i * 0.2, -4.9);
  b.surface = Surf.Wood;
  b.rbox(1.1, 0.05, 0.6, 7.6, 0.76, -1.6, '#6a4630', 0.01);
  b.surface = Surf.Generic;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.05, 0.74, 0.05, 7.6 + sx * 0.5, 0.37, -1.6 + sz * 0.25, '#3a3c40');
  b.cylinder(0.05, 0.13, 7.35, 0.85, -1.6, '#b8c0c4', 12);
  b.box(0.3, 0.03, 0.22, 7.75, 0.8, -1.55, '#7a2f2a', 0, 0.3, 0);
  roomWindow(b, glow, [0, 1], 8.0, 1.75, r.z0 + 0.01, 1.2, 0.9, 10);
  // Lights: every other tube is out.
  for (const [x, z, on] of [[-3.7, -2.2, true], [3.2, -2.2, false], [-3.7, 4.5, false], [3.2, 4.2, true], [-8.8, -6, false], [3.2, -8.3, true]] as const) tube(k, x, 3.02, z, true, on);
  k.lamp(-3.7, 2.6, -1.4, '#dcecf6', 15, false);
  k.lamp(3.2, 2.4, 4.6, '#dcecf6', 12, false);
  k.lamp(3.2, 2.5, -6.6, '#e8e4c8', 7, false);
}

export const BUILD_INDOOR: Record<Exclude<Indoor, 'workshop'>, (k: IndoorKit) => void> = { home, landing, basement };
