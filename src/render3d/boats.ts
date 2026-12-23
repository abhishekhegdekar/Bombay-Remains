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
  /** Filmed from close by: rounder, with more on it. The rest are seen from the road. */
  fine?: boolean;
  /** A trawler's motor hangs on its stern, instead of a rudder. */
  outboard?: boolean;
}

/** Inside a river boat, metres over its keel: the boards underfoot, the benches, and where along it they are (bow to -z). */
export const RIVER_BOAT = { floor: 0.2, bench: 0.47, benches: [1.95, 0.75, -0.45, -1.6] } as const;
/** How deep each kind sits in the water. */
export const sinks = (look: Pick<BoatLook, 'kind' | 'len'>): number => (look.kind === 'navy' ? look.len * 0.04 : look.kind === 'canoe' || look.kind === 'river' ? 0.2 : look.len * 0.055);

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

/** Points across one station, port gunwale to starboard gunwale through the keel. The sides swell a little by `round`. */
function row(s: Station, round: number): Array<[number, number, number]> {
  const bilge = s.keel + (s.sheer - s.keel) * 0.38;
  const side = (f: number): [number, number] => [s.w * (0.82 + 0.18 * f + round * Math.sin(Math.PI * f)), bilge + (s.sheer - bilge) * f];
  const half: [number, number][] = [side(1), side(0.66), side(0.33), side(0), [s.w * (0.41 + round * 1.6), s.keel + (bilge - s.keel) * (0.5 - round * 1.6)]];
  return [...half.map(([x, y]) => [-x, y, s.z] as [number, number, number]), [0, s.keel, s.z], ...half.reverse().map(([x, y]) => [x, y, s.z] as [number, number, number])];
}
/** Which of a row's points are where: the sides from the rail to the turn of the bilge, and the bottom between. */
const [PORT, BOTTOM, STARBOARD] = [[0, 3], [3, 7], [7, 10]] as const;

/** A skin over the rows of points between two columns, smooth along and across, seen from both sides. */
function band(rows: Array<Array<[number, number, number]>>, c0: number, c1: number): THREE.BufferGeometry {
  const cols = c1 - c0 + 1;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flatMap((r) => r.slice(c0, c1 + 1).flat()), 3));
  const index: number[] = [];
  for (let i = 0; i < rows.length - 1; i++) for (let c = 0; c < cols - 1; c++) {
    const [a, d] = [i * cols + c, (i + 1) * cols + c];
    index.push(a, a + 1, d + 1, a, d + 1, d);
  }
  g.setIndex(index);
  g.computeVertexNormals();
  const [pos, nor] = [g.getAttribute('position'), g.getAttribute('normal')];
  const [p, n]: [number[], number[]] = [[], []];
  for (const back of [false, true]) for (let k = 0; k < index.length; k += 3) for (const q of back ? [0, 2, 1] : [0, 1, 2]) {
    const v = index[k + q]!;
    p.push(pos.getX(v), pos.getY(v), pos.getZ(v));
    const e = back ? -1 : 1;
    n.push(nor.getX(v) * e, nor.getY(v) * e, nor.getZ(v) * e);
  }
  g.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2));
  return out;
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
function transom(s: Station, round: number): THREE.BufferGeometry {
  const r = row(s, round);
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

/** A fishing boat's wheelhouse, `w` wide, its middle at `z` along the boat and standing on the deck at `y`; the way in is aft. */
function wheelhouse(b: GeoBuilder, w: number, z: number, y: number, trim: string, roof: string, fine: boolean): void {
  const [h, d] = [1.28, 1.6];
  b.rbox(w, h, d, 0, y + h / 2, z, '#f2eee4', 0.07, 2);
  b.rbox(w + 0.02, 0.2, d + 0.02, 0, y + 0.12, z, trim, 0.07, 1);
  // Panes in dark rubber: three looking forward, two on either side.
  const [sill, tall] = [y + 0.68, 0.38];
  const pane = (x: number, zz: number, across: number, side: boolean): void => {
    const [bw, bd] = side ? [0.02, across] : [across, 0.02];
    b.rbox(bw + (side ? 0 : 0.07), tall + 0.07, bd + (side ? 0.07 : 0), x, sill + tall / 2, zz, '#1b1e22', 0.01, 1);
    const out = side ? Math.sign(x) * 0.012 : 0;
    b.rbox(bw, tall, bd, x + out, sill + tall / 2, zz - (side ? 0 : 0.012), '#41586a', 0.008, 1);
    if (!fine) return;
    // The sky in its upper half.
    b.rbox(bw, tall * 0.36, bd, x + out * 1.3, sill + tall * 0.8, zz - (side ? 0 : 0.015), '#7f9aa8', 0.006, 1);
  };
  const front = (w - 0.26) / 3;
  for (const i of [-1, 0, 1]) pane(i * (front + 0.06), z - d / 2 - 0.004, front, false);
  for (const e of [-1, 1]) for (const zz of [-0.34, 0.32]) pane(e * (w / 2 + 0.004), z + zz, 0.5, true);
  // The door aft, a handle on it.
  b.rbox(0.62, 1.06, 0.03, 0, y + 0.55, z + d / 2 + 0.004, trim, 0.02, 1);
  b.rbox(0.3, 0.28, 0.034, 0, y + 0.82, z + d / 2 + 0.008, '#41586a', 0.02, 1);
  if (fine) b.ellipsoid(0.02, 0.02, 0.02, 0.22, y + 0.5, z + d / 2 + 0.03, '#c9ccd0', 8);
  // A roof with a brow over the windows, a lamp, the exhaust, and a ring to throw to somebody.
  b.rbox(w + 0.26, 0.09, d + 0.4, 0, y + h + 0.03, z - 0.06, roof, 0.04, 2);
  if (fine) b.rbox(w + 0.06, 0.06, d + 0.16, 0, y + h + 0.09, z - 0.06, roof, 0.03, 1);
  b.cylinder(0.07, 0.09, 0, y + h + 0.16, z - 0.5, '#3a3e42', fine ? 12 : 6);
  b.ellipsoid(0.075, 0.07, 0.075, 0, y + h + 0.24, z - 0.5, '#f2ead0', fine ? 12 : 5);
  b.tube([[w * 0.32, y + h, z + 0.6], [w * 0.32, y + h + 0.5, z + 0.6], [w * 0.32, y + h + 0.62, z + 0.72]], 0.035, '#4a4440', 0.4, fine ? 8 : 5);
  const ring = [new THREE.TorusGeometry(0.17, 0.045, fine ? 8 : 4, fine ? 20 : 8), '#e8641e'] as const;
  b.add(ring[0], ring[1], -w * 0.3 - 0.02, y + 0.62, z + d / 2 + 0.05);
}

/** An outboard motor clamped on the stern at (x, y, z): cowl, leg, propeller, and the tiller to steer it by. Tipped clear of the ground on a boat that is ashore. */
function outboard(to: GeoBuilder, x: number, y: number, z: number, ashore: boolean): void {
  const b = new GeoBuilder();
  b.surface = Surf.None;
  b.sway = to.sway;
  b.rbox(0.22, 0.26, 0.09, 0, -0.1, 0.05, '#2a2d31', 0.02, 1);
  const m = new GeoBuilder();
  m.surface = Surf.None;
  m.sway = to.sway;
  m.rbox(0.24, 0.3, 0.36, 0, 0.17, 0.2, '#31363c', 0.09, 3);
  m.rbox(0.245, 0.045, 0.365, 0, 0.13, 0.2, '#c8332a', 0.02, 1);
  m.rbox(0.08, 0.7, 0.15, 0, -0.3, 0.2, '#26292d', 0.03, 1);
  m.ellipsoid(0.05, 0.05, 0.15, 0, -0.62, 0.22, '#26292d', 12);
  for (let i = 0; i < 3; i++) m.add(new THREE.SphereGeometry(0.09, 8, 6).scale(0.42, 1, 0.12).translate(0, 0.08, 0).rotateZ((i * Math.PI * 2) / 3), '#8d9298', 0, -0.62, 0.38);
  m.tube([[0, 0.08, 0.06], [0.02, 0.12, -0.2], [0.04, 0.15, -0.42]], 0.018, '#26292d', 0.2, 8);
  const [clamp, motor] = [b.build(), m.build()];
  const tip = new THREE.Matrix4().makeRotationX(ashore ? -0.95 : 0).setPosition(x, y, z);
  to.addBuilt(clamp, new THREE.Matrix4().makeTranslation(x, y, z));
  to.addBuilt(motor, tip);
  clamp.dispose();
  motor.dispose();
}

/**
 * Builds one boat at the origin, bow towards -z, keel at y = 0. Returns a GeoBuilder's geometry
 * so callers can place it with addBuilt (or wrap it in a mesh).
 */
export function boatGeometry(rng: Rng, look: BoatLook): THREE.BufferGeometry {
  const was = GeoBuilder.thin;
  if (!look.fine) GeoBuilder.thin = 2;
  const g = shape(rng, look);
  GeoBuilder.thin = was;
  return g;
}

function shape(rng: Rng, look: BoatLook): THREE.BufferGeometry {
  const b = new GeoBuilder();
  // (Whoever sits in a river boat does not bob with it.)
  b.sway = look.afloat && look.kind !== 'river' ? -1 : 0;
  const L = look.len;
  const navy = look.kind === 'navy';
  const canoe = look.kind === 'canoe';
  const river = look.kind === 'river';
  const beam = navy ? L * 0.16 : canoe ? L * 0.17 : river ? L * 0.24 : L * 0.3;
  const depth = navy ? L * 0.11 : canoe ? 0.55 : river ? 0.6 : L * 0.12;
  const st = stations(L, beam, depth, navy ? 10 : river ? 14 : look.fine ? 12 : 8, navy ? 0.25 : canoe ? 0.5 : river ? 0.55 : 0.45);
  const rows = st.map((s) => row(s, river ? 0 : 0.05));
  const below = navy ? '#5a2a2a' : '#7a2e22';
  // Antifouling below the bilge line, then the topsides, then a stripe at the sheer.
  b.surface = river ? Surf.Wood : Surf.None;
  b.add(band(rows, ...BOTTOM), river ? '#2a221c' : below, 0, 0, 0);
  b.add(band(rows, ...PORT), look.paint, 0, 0, 0);
  b.add(band(rows, ...STARBOARD), look.paint, 0, 0, 0);
  b.add(transom(st[0]!, river ? 0 : 0.05), look.paint, 0, 0, 0);
  // Gunwale rail: a thin strip of trim colour along the top edge, both sides.
  const rail = st.map((s) => [[-s.w * 1.02, s.sheer, s.z], [-s.w * 1.02, s.sheer - depth * 0.16, s.z], [s.w * 1.02, s.sheer - depth * 0.16, s.z], [s.w * 1.02, s.sheer, s.z]] as Array<[number, number, number]>);
  b.add(band(rail, 0, 1), look.trim, 0, 0, 0);
  b.add(band(rail, 2, 3), look.trim, 0, 0, 0);
  if (river) {
    insides(b, st, look);
    return b.build();
  }
  // Deck, a little below the rail; wooden on fishing boats, grey on the navy boat.
  b.surface = navy ? Surf.None : Surf.Wood;
  b.add(deck(st, (s) => s.sheer - depth * 0.18, 0.04), navy ? '#7a7f84' : '#8a6a44', 0, 0, 0);
  b.surface = Surf.None;
  const mid = (t: number): Station => st[Math.round(t * (st.length - 1))]!;

  if (look.kind === 'trawler') {
    const s = mid(0.22);
    const dy = s.sheer - depth * 0.18;
    const roof = pickR(rng, ['#c8281f', '#2e6fb7', '#2f9e74']);
    wheelhouse(b, beam * 0.62, s.z, dy, look.trim, roof, !!look.fine);
    // The rail along the bulwark, a ring to throw to somebody, and the rudder.
    if (look.fine) for (const e of [-1, 1]) b.tube(st.slice(0, -1).map((q) => [e * q.w * 1.01, q.sheer + 0.012, q.z] as [number, number, number]), 0.035, look.trim, 0.2, 6);
    const back = st[0]!;
    if (look.outboard) outboard(b, back.w * -0.45, back.sheer, back.z + 0.02, !look.afloat);
    else b.rbox(0.05, back.sheer * 0.9, 0.32, 0, back.sheer * 0.42, back.z + 0.17, '#5a3a2a', 0.02, 1);
    // Mast forward with a boom, and the festival flags strung bow to stern.
    const m = mid(0.62);
    const my = m.sheer - depth * 0.18;
    b.cylinder(0.05, 3.6, 0, my + 1.8, m.z, '#6b4a2f', look.fine ? 10 : 6, 0.04);
    b.tube([[0, my + 1.15, m.z], [0, my + 1.75, m.z + 2.15]], 0.028, '#6b4a2f', 0, 6);
    b.tube([[0, my + 3.3, m.z], [0, my + 1.76, m.z + 2.1]], 0.008, '#2a2826', 0, 4);
    const flags = ['#e0412c', '#f2c230', '#2f9e74', '#3f7fd0', '#f07a1a', '#d94f9c'];
    const bow = st[st.length - 1]!;
    const top = my + 3.5;
    // Aft they come down to a staff on the wheelhouse roof.
    const staff = [dy + 1.9, s.z + 0.78] as const;
    b.cylinder(0.018, 0.56, 0, staff[0] - 0.26, staff[1], '#6b4a2f', 5);
    b.sway = look.afloat ? -1 : 0;
    for (const [ty, tz, n] of [[bow.sheer + 0.2, bow.z, 5], [...staff, 5]] as const) {
      // They hang from a line that dips between the mast and either end.
      const at = (k: number): [number, number, number] => [0, top + (ty - top) * k - Math.sin(k * Math.PI) * 0.3, m.z + (tz - m.z) * k];
      b.tube((look.fine ? [0, 0.25, 0.5, 0.75, 1] : [0, 0.5, 1]).map(at), 0.008, '#e8e0cc', 0.3, look.fine ? 4 : 3);
      for (let i = 1; i <= n; i++) {
        const [, y, z] = at(i / (n + 1));
        b.surface = Surf.Fabric;
        if (look.fine) b.box(0.012, 0.24, 0.2, 0, y - 0.125, z, flags[i % flags.length]!, 0, 0.12, 0);
        else for (const turn of [0.12, Math.PI + 0.12]) b.add(new THREE.PlaneGeometry(0.2, 0.24).rotateY(Math.PI / 2 + turn), flags[i % flags.length]!, 0, y - 0.125, z);
        b.surface = Surf.None;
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
        const g = new THREE.TorusGeometry(0.2, 0.07, look.fine ? 8 : 4, look.fine ? 16 : 8);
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
  b.surface = Surf.Generic;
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
