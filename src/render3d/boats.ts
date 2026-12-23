import * as THREE from 'three';
import { GeoBuilder } from './geo';
import type { Rng } from '../core/rng';
import { Surf } from './surfaces';

/**
 * Boats for the Konkan coast, the lakes and the navy: real hull shapes (a lofted hull with a
 * rising bow, a waterline and a painted sheer stripe) instead of boxes.
 *
 * Boats on the water are built with a negative sway weight. The street block shader reads that
 * as "float": the boat heaves and rolls on the swell (see the bob in renderer3d.ts), while
 * leaves keep their positive weight for the wind and the leaf glow.
 */

/** `river`: an open plank boat with benches across it, that people sit down in. */
export type BoatKind = 'trawler' | 'canoe' | 'navy' | 'river';

export interface BoatLook {
  kind: BoatKind;
  /** Topsides paint. */
  paint: string;
  /** Sheer stripe and trim. */
  trim: string;
  /** Overall length in metres. */
  len: number;
  /** True for a boat afloat (it bobs); false for one pulled up on the sand. */
  afloat: boolean;
  /** A canoe's float: how far out it rides (m). */
  reach?: number;
  /** A river boat has its two oars aboard. */
  oars?: boolean;
}

/** Inside a river boat, metres over its keel: the boards underfoot, the benches, and where along it they are (bow to -z). */
export const RIVER_BOAT = { floor: 0.2, bench: 0.47, benches: [1.95, 0.75, -0.45, -1.6] } as const;
/** How deep each kind sits in the water. */
const sinks = (look: BoatLook): number => (look.kind === 'navy' ? look.len * 0.04 : look.kind === 'canoe' || look.kind === 'river' ? 0.2 : look.len * 0.035);

const KONKAN_PAINT = ['#2e6fb7', '#d8432f', '#2f9e74', '#f2c230', '#f4f2ee', '#6a3fa0'];
const KONKAN_TRIM = ['#f4f2ee', '#f2c230', '#d8432f', '#1f2a44', '#2f9e74'];

function pickR<T>(rng: Rng, a: readonly T[]): T {
  return a[Math.floor(rng.next() * a.length)]!;
}

/** A random fishing boat look. */
export function konkanLook(rng: Rng, afloat = true): BoatLook {
  const canoe = rng.chance(0.35);
  let trim = pickR(rng, KONKAN_TRIM);
  const paint = pickR(rng, KONKAN_PAINT);
  if (trim === paint) trim = '#1f2a44';
  return { kind: canoe ? 'canoe' : 'trawler', paint, trim, len: canoe ? rng.range(5, 6.5) : rng.range(7.5, 10), afloat };
}

interface Station { z: number; w: number; sheer: number; keel: number }

function stations(len: number, beam: number, depth: number, n: number, bowRise: number): Station[] {
  const out: Station[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    // t = 0 is the stern (+z), t = 1 the bow (-z).
    const w = (beam / 2) * Math.pow(Math.sin(Math.PI * (0.25 + 0.75 * t)), 0.75);
    const sheer = depth * (1 + bowRise * Math.pow(t, 2.4)) + depth * 0.06 * (1 - t) * (1 - t);
    const keel = t > 0.78 ? ((t - 0.78) / 0.22) * depth * 0.75 : 0;
    out.push({ z: len / 2 - t * len, w: Math.max(w, 0.0001), sheer, keel });
  }
  return out;
}

/** Points across one station, port gunwale to starboard gunwale through the keel. */
function row(s: Station): Array<[number, number, number]> {
  const bilge = s.keel + (s.sheer - s.keel) * 0.38;
  return [
    [-s.w, s.sheer, s.z],
    [-s.w * 0.82, bilge, s.z],
    [0, s.keel, s.z],
    [s.w * 0.82, bilge, s.z],
    [s.w, s.sheer, s.z],
  ];
}

/** Triangles between rows for columns [c0, c1), both windings (hulls are seen from all sides). */
function band(rows: Array<Array<[number, number, number]>>, c0: number, c1: number): THREE.BufferGeometry {
  const p: number[] = [];
  const tri = (a: number[], b: number[], c: number[]): void => {
    p.push(...a, ...b, ...c, ...a, ...c, ...b);
  };
  for (let i = 0; i < rows.length - 1; i++) {
    for (let c = c0; c < c1; c++) {
      const a = rows[i]![c]!;
      const b = rows[i]![c + 1]!;
      const d = rows[i + 1]![c]!;
      const e = rows[i + 1]![c + 1]!;
      tri(a, b, e);
      tri(a, e, d);
    }
  }
  return finish(p);
}

function finish(p: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2));
  return g;
}

/** A flat panel across the hull at height `y` (deck), between stations i0..i1, inset a little. */
function deck(st: Station[], y: (s: Station) => number, inset: number): THREE.BufferGeometry {
  const p: number[] = [];
  for (let i = 0; i < st.length - 1; i++) {
    const a = st[i]!;
    const b = st[i + 1]!;
    const wa = Math.max(0, a.w - inset);
    const wb = Math.max(0, b.w - inset);
    const ya = y(a);
    const yb = y(b);
    p.push(-wa, ya, a.z, wa, ya, a.z, wb, yb, b.z, -wa, ya, a.z, wb, yb, b.z, -wb, yb, b.z);
  }
  return finish(p);
}

/** The transom: the flat stern panel. */
function transom(s: Station): THREE.BufferGeometry {
  const r = row(s);
  const p: number[] = [];
  for (let c = 0; c < r.length - 1; c++) {
    const a = r[c]!;
    const b = r[c + 1]!;
    const top = [0, s.sheer, s.z];
    p.push(...a, ...b, ...top, ...a, ...top, ...b);
  }
  return finish(p);
}

/** An open boat from the inside: boards along the bottom, ribs up the sides, benches, a thicker rail and an oar or two. */
function insides(b: GeoBuilder, st: Station[], look: BoatLook): void {
  const { floor, bench, benches } = RIVER_BOAT;
  const bilgeOf = (s: Station): number => s.keel + (s.sheer - s.keel) * 0.38;
  /** Half its width on the inside, so far over the keel. */
  const half = (s: Station, y: number): number => {
    const bilge = bilgeOf(s);
    return Math.max(0, y < bilge ? (s.w * 0.82 * (y - s.keel)) / (bilge - s.keel) : s.w * (0.82 + (0.18 * (y - bilge)) / (s.sheer - bilge))) - 0.03;
  };
  /** The same anywhere along it, between two of its ribs. */
  const halfAt = (z: number, y: number): number => {
    const i = Math.max(1, st.findIndex((s) => s.z <= z));
    const [a, c] = [st[i - 1]!, st[i]!];
    const k = (a.z - z) / (a.z - c.z);
    return half(a, y) * (1 - k) + half(c, y) * k;
  };
  b.surface = Surf.Wood;
  const inside = st.filter((s) => s.keel < floor - 0.03);
  const [aft, fore] = [inside[0]!.z - 0.06, inside[inside.length - 1]!.z];
  // Boards end to end, each cut to the shape of the hull.
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.15;
    const on = inside.filter((s) => half(s, floor) > Math.abs(x) + 0.05);
    if (on.length < 2) continue;
    const [z0, z1] = [Math.min(aft, on[0]!.z), Math.max(fore, on[on.length - 1]!.z)];
    b.rbox(0.146, 0.03, z0 - z1, x, floor - 0.015, (z0 + z1) / 2, i % 2 ? '#7a6044' : '#6c543b', 0.008, 1);
  }
  for (const z of benches) {
    const w = Math.min(...[-0.13, 0, 0.13].map((d) => halfAt(z + d, bench - 0.045)));
    b.rbox(w * 2, 0.045, 0.26, 0, bench - 0.022, z, '#8b6d4a', 0.012, 1);
  }
  b.surface = Surf.None;
  for (let i = 1; i < st.length - 1; i += 1) {
    const s = st[i]!;
    const up = [bilgeOf(s) - 0.03, bilgeOf(s) + 0.05, (bilgeOf(s) + s.sheer) / 2, s.sheer - 0.01];
    if (s.w > 0.12) for (const e of [-1, 1]) b.tube(up.map((y) => [e * half(s, y), y, s.z] as [number, number, number]), 0.017, '#5a4430', 0.2, 5);
  }
  // The rail, all the way round.
  for (const e of [-1, 1]) b.tube(st.map((s) => [e * s.w, s.sheer, s.z] as [number, number, number]), 0.03, look.trim, 0.2, 6);
  const back = st[0]!;
  b.tube([[-back.w, back.sheer, back.z], [back.w, back.sheer, back.z]], 0.03, look.trim, 0.2, 6);
  if (look.oars) for (const e of [-1, 1]) {
    // Shipped: along the benches, blades to the stern.
    b.tube([[e * 0.34, bench + 0.03, -1.3], [e * 0.4, bench + 0.03, 1.3]], 0.02, '#a88a5c', 0, 6);
    b.rbox(0.13, 0.018, 0.55, e * 0.41, bench + 0.03, 1.55, '#b8986a', 0.008, 1);
  }
  b.surface = Surf.Generic;
}

/**
 * Builds one boat at the origin, bow towards -z, keel at y = 0. Returns a GeoBuilder's geometry
 * so callers can place it with addBuilt (or wrap it in a mesh).
 */
export function boatGeometry(rng: Rng, look: BoatLook): THREE.BufferGeometry {
  const b = new GeoBuilder();
  // (Whoever sits in a river boat does not bob with it.)
  b.sway = look.afloat && look.kind !== 'river' ? -1 : 0;
  const L = look.len;
  const navy = look.kind === 'navy';
  const canoe = look.kind === 'canoe';
  const river = look.kind === 'river';
  const beam = navy ? L * 0.16 : canoe ? L * 0.17 : river ? L * 0.24 : L * 0.3;
  const depth = navy ? L * 0.11 : canoe ? 0.55 : river ? 0.6 : L * 0.12;
  const st = stations(L, beam, depth, navy ? 10 : river ? 14 : 8, navy ? 0.25 : canoe ? 0.5 : river ? 0.55 : 0.45);
  const rows = st.map(row);
  const below = navy ? '#5a2a2a' : '#7a2e22';
  // Antifouling below the bilge line, then the topsides, then a stripe at the sheer.
  b.add(band(rows, 1, 3), river ? '#2a221c' : below, 0, 0, 0);
  b.add(band(rows, 0, 1), look.paint, 0, 0, 0);
  b.add(band(rows, 3, 4), look.paint, 0, 0, 0);
  b.add(transom(st[0]!), look.paint, 0, 0, 0);
  // Gunwale rail: a thin strip of trim colour along the top edge, both sides.
  const rail = st.map((s) => [[-s.w * 1.02, s.sheer, s.z], [-s.w * 1.02, s.sheer - depth * 0.16, s.z], [s.w * 1.02, s.sheer - depth * 0.16, s.z], [s.w * 1.02, s.sheer, s.z]] as Array<[number, number, number]>);
  b.add(band(rail, 0, 1), look.trim, 0, 0, 0);
  b.add(band(rail, 2, 3), look.trim, 0, 0, 0);
  if (river) {
    insides(b, st, look);
    return b.build();
  }
  // Deck, a little below the rail; wooden on fishing boats, grey on the navy boat.
  b.add(deck(st, (s) => s.sheer - depth * 0.18, 0.04), navy ? '#7a7f84' : '#8a6a44', 0, 0, 0);
  const mid = (t: number): Station => st[Math.round(t * (st.length - 1))]!;

  if (look.kind === 'trawler') {
    // Wheelhouse towards the stern, with a band of windows and a red roof.
    const s = mid(0.22);
    const dy = s.sheer - depth * 0.18;
    b.box(beam * 0.62, 1.25, 1.6, 0, dy + 0.62, s.z, '#f4f2ee');
    b.box(beam * 0.64, 0.32, 1.62, 0, dy + 0.9, s.z, '#2d3a4a');
    b.box(beam * 0.72, 0.1, 1.9, 0, dy + 1.3, s.z, pickR(rng, ['#c8281f', '#2e6fb7', '#2f9e74']));
    // Mast forward with a boom, and the festival flags strung bow to stern.
    const m = mid(0.62);
    const my = m.sheer - depth * 0.18;
    b.cylinder(0.06, 3.6, 0, my + 1.8, m.z, '#6b4a2f', 6);
    b.box(0.05, 0.05, 2.2, 0, my + 1.4, m.z + 1.0, '#6b4a2f', 0.25, 0, 0);
    const flags = ['#e0412c', '#f2c230', '#2f9e74', '#3f7fd0', '#f07a1a', '#d94f9c'];
    const bow = st[st.length - 1]!;
    const stern = st[0]!;
    const top = my + 3.5;
    b.sway = look.afloat ? -1 : 0;
    for (const [to, n] of [[bow, 5], [stern, 7]] as Array<[Station, number]>) {
      for (let i = 1; i <= n; i++) {
        const k = i / (n + 1);
        const y = top + (to.sheer + 0.2 - top) * k - Math.sin(k * Math.PI) * 0.35;
        const z = m.z + (to.z - m.z) * k;
        b.box(0.02, 0.26, 0.2, 0, y - 0.13, z, flags[i % flags.length]!);
      }
    }
    // Nets heaped amidships, orange floats, and old tyres hung over the side as fenders.
    const n = mid(0.45);
    const ny = n.sheer - depth * 0.18;
    b.blob(0.55, 0.1, ny + 0.2, n.z, pickR(rng, ['#3f6a5a', '#4a5a7a', '#6a4a3a']), 0.5);
    for (let i = 0; i < 4; i++) b.blob(0.12, rng.range(-0.4, 0.4), ny + 0.4, n.z + rng.range(-0.5, 0.5), '#f07a1a');
    for (const sx of [-1, 1]) {
      for (const t of [0.35, 0.55]) {
        const s2 = mid(t);
        const g = new THREE.TorusGeometry(0.2, 0.07, 5, 10);
        g.rotateY(Math.PI / 2);
        b.add(g, '#1c1c1f', sx * (s2.w + 0.06), s2.sheer - depth * 0.35, s2.z);
      }
    }
  } else if (canoe) {
    // Hodi: a narrow dugout with an outrigger float on two poles, a paddle, and a basket.
    const s1 = mid(0.3);
    const s2 = mid(0.65);
    const fy = depth * 0.35;
    const out = look.reach ?? 2.3;
    // Bent poles lashed across both sides of the hull, down to a float shaped at its ends.
    for (const s of [s1, s2]) b.tube([[-s.w - 0.1, s.sheer + 0.02, s.z], [s.w + 0.1, s.sheer + 0.03, s.z], [out * 0.75, s.sheer - 0.02, s.z], [out, fy + 0.1, s.z]], 0.034, '#6b4a2f', 0.2, 5);
    const fl = L * 0.6;
    const spindle = [[0.01, 0], [0.07, 0.12], [0.11, 0.4], [0.115, fl / 2], [0.11, fl - 0.4], [0.07, fl - 0.12], [0.01, fl]].map(([r, y]) => new THREE.Vector2(r!, y! - fl / 2));
    b.add(new THREE.LatheGeometry(spindle, 8).rotateX(Math.PI / 2), '#8a6a44', out, fy, (s1.z + s2.z) / 2);
    for (const s of [s1, s2]) b.add(new THREE.CylinderGeometry(0.122, 0.122, 0.12, 8, 1, true).rotateX(Math.PI / 2), '#d8c89a', out, fy, s.z);
    b.box(0.08, 0.04, 1.6, -0.1, s1.sheer - 0.02, s1.z - 0.6, '#5a3e26', 0, 0.3, 0);
    b.blob(0.22, 0, depth * 0.7, mid(0.5).z, '#a8864a', 0.6);
  } else {
    // A grey patrol boat: stepped bridge, mast with a radar bar, a small deck gun, a number.
    const s = mid(0.42);
    const dy = s.sheer - depth * 0.18;
    const grey = '#8a9096';
    b.box(beam * 0.7, 1.6, L * 0.22, 0, dy + 0.8, s.z, grey);
    b.box(beam * 0.6, 1.0, L * 0.12, 0, dy + 2.0, s.z - L * 0.03, '#9aa0a6');
    b.box(beam * 0.62, 0.28, L * 0.11, 0, dy + 2.15, s.z - L * 0.03 - 0.05, '#1f2a36');
    b.cylinder(0.08, 3.0, 0, dy + 3.9, s.z + 0.4, '#6a7076', 6);
    b.box(1.6, 0.1, 0.12, 0, dy + 4.6, s.z + 0.4, '#3a3e44');
    b.box(0.5, 0.18, 0.1, 0, dy + 5.0, s.z + 0.4, '#3a3e44');
    const g = mid(0.78);
    const gy = g.sheer - depth * 0.18;
    b.cylinder(0.35, 0.35, 0, gy + 0.2, g.z, '#6a7076', 10);
    b.box(0.08, 0.08, 1.3, 0, gy + 0.32, g.z - 0.65, '#3a3e44');
    // Hull number: white blocks on both bows (a made-up number, no real ship).
    const h = mid(0.86);
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) b.box(0.03, 0.5, 0.28, sx * (h.w + 0.02), h.sheer - depth * 0.55, h.z + 0.5 - i * 0.4, '#f4f2ee');
    // Liferafts in white canisters.
    for (const sx of [-1, 1]) b.add(new THREE.CylinderGeometry(0.22, 0.22, 0.7, 8).rotateX(Math.PI / 2), '#f4f2ee', sx * beam * 0.3, dy + 0.25, s.z + L * 0.14);
  }
  b.sway = 0;
  return b.build();
}

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const ONE = new THREE.Vector3(1, 1, 1);

/** Places a boat into a street block builder. `y` is the water line (afloat) or the sand; `pitch` tips it with the slope it lies on. */
export function addBoat(b: GeoBuilder, rng: Rng, look: BoatLook, x: number, y: number, z: number, yaw: number, roll = 0, pitch = 0): void {
  const g = boatGeometry(rng, look);
  // Sit the hull so about a third of its depth is under water.
  const sink = look.afloat ? sinks(look) : -0.05;
  tmpE.set(pitch, yaw, roll);
  tmpQ.setFromEuler(tmpE);
  tmpM.compose(new THREE.Vector3(x, y - sink, z), tmpQ, ONE);
  b.addBuilt(g, tmpM);
  g.dispose();
  // A short white wake fanning out behind a boat under way (the trawlers only).
  if (look.afloat && look.kind !== 'canoe' && look.kind !== 'river' && rng.chance(0.5)) {
    const back = new THREE.Vector3(0, 0, look.len / 2).applyQuaternion(tmpQ);
    const sx = x + back.x;
    const sz = z + back.z;
    for (let i = 0; i < 5; i++) {
      const d = 0.6 + i * 1.1;
      const spread = 0.35 + i * 0.32;
      for (const s of [-1, 1]) {
        const off = new THREE.Vector3(s * spread, 0, d).applyQuaternion(tmpQ);
        b.box(0.5 - i * 0.06, 0.02, 0.9, sx + off.x, y + 0.03, sz + off.z, i < 2 ? '#f4f8fa' : '#cfe0e6', 0, yaw + s * 0.35, 0);
      }
    }
  }
}
