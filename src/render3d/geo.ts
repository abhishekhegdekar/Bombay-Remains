import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { castLess, drawNear, tiersOf, type Tiers } from './farShape';

/** True when a lathe profile runs from the top down, which would turn its faces to the inside. */
function runsDown(pts: readonly THREE.Vector2[]): boolean {
  let volume = 0;
  let wide = 0;
  let tall = 0;
  for (let i = 0; i < pts.length; i++) {
    wide = Math.max(wide, pts[i]!.x);
    if (!i) continue;
    const [a, b] = [pts[i - 1]!, pts[i]!];
    volume += ((a.x * a.x + a.x * b.x + b.x * b.x) / 3) * (b.y - a.y);
    tall += Math.abs(b.y - a.y) + Math.abs(b.x - a.x);
  }
  // A disc or a flat ring holds nothing: it faces up when it is drawn from the rim inward.
  if (Math.abs(volume) < 0.05 * wide * wide * tall) return pts[pts.length - 1]!.x > pts[0]!.x;
  return volume < 0;
}

/**
 * Collects many simple shapes, each with a flat colour, into ONE geometry with vertex colours.
 * A whole street block then draws in a single call, which keeps phones fast.
 */
export class GeoBuilder {
  /** While true, rounded boxes are built as plain boxes (low-detail figures baked into the street). */
  static lowDetail = false;
  /** Big leaf puffs use the finer ball (see puff); off on Low graphics. */
  static leafFine = true;
  /** Window frames, grilles, ledges and roof parapets on city buildings; off on Low graphics. */
  static facade = true;
  /** While true, boxes thicker than a sliver come out with softened edges (people's clothes and kit). */
  static soft = false;
  /** When above 0, rounded parts (limbs, balls, bands, lathes) use at most this many sides: people baked into street crowds. */
  static segCap = 0;
  /**
   * How far to thin out things parked by the road, which are seen in passing and by the dozen:
   * 0 = as modelled, 1 = fewer sides on tubes and shells, 2 = fewer still (Low graphics).
   */
  static thin: 0 | 1 | 2 = 0;
  private readonly parts: THREE.BufferGeometry[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly c = new THREE.Color();
  /** Wind sway for parts added from now on (0 = still). Leaves use 1. */
  sway = 0;
  /** How high the ground is under what is added from now on: 0 on the road, more on a footpath (footway.ts). */
  lift = 0;
  /** Surface detail for parts added from now on (see Surf in surfaces.ts; 0 = generic). */
  surface = 0;
  /** Parts added from now on are only for seeing close by: the far view and the shadow go without. */
  closeOnly = false;

  private static sides(n: number): number {
    return GeoBuilder.segCap > 0 ? Math.min(n, GeoBuilder.segCap) : n;
  }

  box(w: number, h: number, d: number, x: number, y: number, z: number, colour: THREE.ColorRepresentation, rx = 0, ry = 0, rz = 0): void {
    const t = Math.min(w, h, d);
    if (GeoBuilder.soft && !GeoBuilder.lowDetail && t >= 0.04) {
      this.add(new RoundedBoxGeometry(w, h, d, 1, t * 0.4), colour, x, y, z, rx, ry, rz);
      return;
    }
    this.add(new THREE.BoxGeometry(w, h, d), colour, x, y, z, rx, ry, rz);
  }

  /** A box with rounded edges, for bodies and faces. The radius is kept below the smallest side. */
  rbox(w: number, h: number, d: number, x: number, y: number, z: number, colour: THREE.ColorRepresentation, radius: number, segments = 1, rx = 0, ry = 0, rz = 0): void {
    if (GeoBuilder.lowDetail || (GeoBuilder.thin && Math.min(w, h, d) < (GeoBuilder.thin === 2 ? 1 : 0.06))) {
      this.box(w, h, d, x, y, z, colour, rx, ry, rz);
      return;
    }
    if (GeoBuilder.thin) segments = 1;
    const r = Math.min(radius, Math.min(w, h, d) * 0.48);
    this.add(new RoundedBoxGeometry(w, h, d, segments, r), colour, x, y, z, rx, ry, rz);
  }

  cylinder(r: number, h: number, x: number, y: number, z: number, colour: THREE.ColorRepresentation, segments = 8, rTop = r): void {
    this.add(new THREE.CylinderGeometry(rTop, r, h, segments), colour, x, y, z);
  }

  /**
   * A weathered rock: a subdivided ball pushed in and out by a seeded hash so no two match, then
   * squashed by `sy`. Flat faces catch the light like split stone.
   */
  rock(r: number, x: number, y: number, z: number, colour: THREE.ColorRepresentation, sy = 0.7, seed = 0, ry = 0): void {
    if (GeoBuilder.lowDetail) {
      this.blob(r, x, y, z, colour, sy);
      return;
    }
    const g = new THREE.IcosahedronGeometry(r, 1);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      // Same corner, same push: the hash is of the position, so shared corners stay joined.
      const h = Math.sin(vx * 12.9898 + vy * 78.233 + vz * 37.719 + seed * 4.13) * 43758.5453;
      const k = 0.78 + (h - Math.floor(h)) * 0.4;
      p.setXYZ(i, vx * k, Math.max(vy * k, -r * 0.25), vz * k);
    }
    g.scale(1, sy, 1);
    g.computeVertexNormals();
    this.add(g, colour, x, y, z, 0, ry, 0);
  }

  /**
   * A faceted crag: a block of rock (w x h x d, centred at x, y, z) broken into flat, angled faces,
   * its upper edges cut back like weathered stone. Stylised rock reads from its facets catching
   * the sun, so the normals stay flat. Low detail builds a plain box.
   */
  crag(w: number, h: number, d: number, x: number, y: number, z: number, colour: THREE.ColorRepresentation, seed = 0, rz = 0): void {
    if (GeoBuilder.lowDetail) {
      this.box(w, h, d, x, y, z, colour, 0, 0, rz);
      return;
    }
    const g = new THREE.BoxGeometry(1, 1, 1, 1, 2, 2);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    const hash = (a: number, b: number, c: number, k: number): number => {
      const v = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719 + seed * 4.13 + k * 19.19) * 43758.5453;
      return v - Math.floor(v) - 0.5;
    };
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      // Same corner, same push, so the faces stay joined. The bottom stays flat to sit on the ground.
      const top = vy > 0.25 ? 1 : 0;
      const mid = Math.abs(vy) < 0.25 ? 1 : 0;
      const edge = Math.abs(vx) > 0.25 && Math.abs(vz) > 0.25 ? 1 : 0;
      // Pushes in metres, capped, so a deep slab's face never wanders far from where it was placed.
      // The two end faces stay true boxes: neighbouring crags overlap there, and a jittered face
      // could land on its neighbour's and flicker.
      const end = Math.abs(vz) > 0.25 ? 0 : 1;
      let nx = vx * w + hash(vx, vy, vz, 1) * Math.min(w * 0.22, 0.5) * end;
      let ny = vy * h + (vy > -0.25 ? hash(vx, vy, vz, 2) * Math.min(h * 0.3, 0.9) : 0);
      let nz = vz * d + hash(vx, vy, vz, 3) * Math.min(d * 0.16, 0.5) * end;
      // Weathered top: corners and rims pulled in and down; the middle band bulges a little.
      if (top && end) {
        nx -= Math.sign(vx) * Math.min(w * (0.11 + edge * 0.04), 0.6);
        nz *= 0.9;
        ny -= edge * Math.min(h * 0.12, 0.5);
      }
      if (mid && end) nx += Math.sign(vx) * Math.min(w * 0.03, 0.15);
      p.setXYZ(i, nx, ny, nz);
    }
    const flat = g.toNonIndexed();
    g.dispose();
    flat.computeVertexNormals();
    this.add(flat, colour, x, y, z, 0, 0, rz);
  }

  /**
   * A metal tube along a path of points, its corners bent round with radius `bend` (pipes, bull
   * bars, roll cages, rails). Smooth normals, so it catches a long highlight like real tube.
   * Low detail builds a box per straight run.
   */
  tube(points: ReadonlyArray<readonly [number, number, number]>, r: number, colour: THREE.ColorRepresentation, bend = 0.12, radial = 8): void {
    const P = points.map((q) => new THREE.Vector3(q[0], q[1], q[2]));
    if (GeoBuilder.lowDetail) {
      for (let i = 0; i + 1 < P.length; i++) {
        const a = P[i]!;
        const c = P[i + 1]!;
        const len = a.distanceTo(c);
        const g = new THREE.BoxGeometry(r * 2, len, r * 2);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.clone().sub(a).normalize());
        g.applyQuaternion(q);
        this.add(g, colour, (a.x + c.x) / 2, (a.y + c.y) / 2, (a.z + c.z) / 2);
      }
      return;
    }
    if (GeoBuilder.thin) radial = GeoBuilder.thin === 2 || r < 0.012 ? 3 : Math.min(radial, 5);
    const path = { curves: [] as THREE.Curve<THREE.Vector3>[], add(c: THREE.Curve<THREE.Vector3>): void { this.curves.push(c); } };
    let from = P[0]!.clone();
    for (let i = 1; i < P.length; i++) {
      const corner = P[i]!;
      const next = P[i + 1];
      if (!next) {
        path.add(new THREE.LineCurve3(from, corner.clone()));
        break;
      }
      const inLen = corner.distanceTo(from);
      const outLen = corner.distanceTo(next);
      const k = Math.min(bend, inLen * 0.45, outLen * 0.45);
      const enter = corner.clone().sub(from).normalize().multiplyScalar(-k).add(corner);
      const leave = next.clone().sub(corner).normalize().multiplyScalar(k).add(corner);
      if (enter.distanceTo(from) > 1e-4) path.add(new THREE.LineCurve3(from, enter));
      path.add(new THREE.QuadraticBezierCurve3(enter, corner.clone(), leave));
      from = leave;
    }
    // One piece per straight run and per bend, so the bends get the segments, not the straights.
    for (const c of path.curves) this.add(new THREE.TubeGeometry(c, c instanceof THREE.LineCurve3 ? 1 : [5, 3, 1][GeoBuilder.thin]!, r, radial, false), colour, 0, 0, 0);
  }

  /**
   * A soft, lumpy puff of leaves: a ball pushed in and out by a seeded hash, with smooth normals so
   * light rolls over it the way it does over a real crown, instead of the flat facets of blob().
   * Big puffs (over 1.15 m) get the finer ball for a rounder outline; smaller ones stay at 20 faces.
   */
  puff(r: number, x: number, y: number, z: number, colour: THREE.ColorRepresentation, sy = 1, seed = 0): void {
    const g0 = new THREE.IcosahedronGeometry(r, GeoBuilder.leafFine && r > 1.15 ? 1 : 0);
    g0.deleteAttribute('normal');
    g0.deleteAttribute('uv');
    const g = mergeVertices(g0);
    g0.dispose();
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      const h = Math.sin(vx * 12.9898 + vy * 78.233 + vz * 37.719 + seed * 7.31) * 43758.5453;
      const k = 0.86 + (h - Math.floor(h)) * 0.26;
      // The underside is flatter: leaves hang in a canopy, not a ball.
      p.setXYZ(i, vx * k, Math.max(vy * k, -r * 0.45), vz * k);
    }
    g.scale(1, sy, 1);
    g.computeVertexNormals();
    this.add(g, colour, x, y, z);
  }

  blob(r: number, x: number, y: number, z: number, colour: THREE.ColorRepresentation, sy = 1): void {
    const g = new THREE.IcosahedronGeometry(r, 0);
    g.scale(1, sy, 1);
    this.add(g, colour, x, y, z);
  }

  /**
   * A smooth ellipsoid with radii (rx, ry, rz): heads, hands, hair. `seg` sets how round it is
   * (12 for a head, 8 for a fingertip). Low detail builds a box of the same size.
   */
  ellipsoid(rx: number, ry: number, rz: number, x: number, y: number, z: number, colour: THREE.ColorRepresentation, seg = 12, ax = 0, ay = 0, az = 0): void {
    if (GeoBuilder.lowDetail) {
      this.box(rx * 2, ry * 2, rz * 2, x, y, z, colour, ax, ay, az);
      return;
    }
    // A crowd's tiny features (eyes, nose, lips) are a few pixels: a box does as well as a ball.
    if (GeoBuilder.segCap > 0 && Math.max(rx, ry, rz) < 0.03) {
      this.box(rx * 2, ry * 2, rz * 2, x, y, z, colour, ax, ay, az);
      return;
    }
    seg = GeoBuilder.segCap > 0 ? Math.min(seg, 6) : seg;
    const g = new THREE.SphereGeometry(1, seg, GeoBuilder.segCap > 0 ? 4 : Math.max(5, Math.round(seg * 0.7)));
    scaleSmooth(g, rx, ry, rz);
    this.add(g, colour, x, y, z, ax, ay, az);
  }

  /**
   * Part of an ellipsoid shell: the crown of a sphere down to `theta` radians from the top, tipped
   * back by `tilt` so it rides lower at the back than at the front. For hair and caps over a head.
   */
  shell(rx: number, ry: number, rz: number, theta: number, tilt: number, x: number, y: number, z: number, colour: THREE.ColorRepresentation, seg = 14): void {
    if (GeoBuilder.lowDetail) {
      this.box(rx * 2, ry * (1 - Math.cos(theta)), rz * 2, x, y + ry * 0.5, z, colour);
      return;
    }
    seg = GeoBuilder.segCap > 0 ? Math.min(seg, 8) : seg;
    const g = new THREE.SphereGeometry(1, seg, GeoBuilder.segCap > 0 ? 3 : Math.max(5, Math.round(seg * 0.6)), 0, Math.PI * 2, 0, theta);
    scaleSmooth(g, rx, ry, rz);
    this.add(g, colour, x, y, z, -tilt, 0, 0);
  }

  /**
   * A rounded limb hanging straight down, `len` long and centred at (x, y, z): `rTop` across at the
   * top, tapering to `rBot`, both ends domed. `depth` flattens it front to back.
   */
  limb(rTop: number, rBot: number, len: number, x: number, y: number, z: number, colour: THREE.ColorRepresentation, depth = 1, seg = 10, ax = 0, ay = 0, az = 0, rings = 0): void {
    if (GeoBuilder.lowDetail) {
      const r = Math.max(rTop, rBot);
      this.box(r * 2, len, r * 2 * depth, x, y, z, colour, ax, ay, az);
      return;
    }
    seg = GeoBuilder.sides(seg);
    const h = len / 2;
    const pts: THREE.Vector2[] = [];
    const steps = GeoBuilder.segCap > 0 ? 2 : 4;
    // Bottom dome, the straight run, then the top dome.
    for (let i = 0; i <= steps; i++) {
      const a = -Math.PI / 2 + (i / steps) * (Math.PI / 2);
      pts.push(new THREE.Vector2(Math.max(1e-4, Math.cos(a) * rBot), -h + rBot + Math.sin(a) * rBot));
    }
    // Extra rings down the straight run, so a limb skinned across a joint has vertices to bend there.
    for (let i = 1; i <= rings; i++) {
      const f = i / (rings + 1);
      const y0 = -h + rBot + f * (len - rBot - rTop);
      pts.push(new THREE.Vector2(rBot + f * (rTop - rBot), y0));
    }
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * (Math.PI / 2);
      pts.push(new THREE.Vector2(Math.max(1e-4, Math.cos(a) * rTop), h - rTop + Math.sin(a) * rTop));
    }
    const g = new THREE.LatheGeometry(pts, seg);
    if (depth !== 1) scaleSmooth(g, 1, 1, depth);
    this.add(g, colour, x, y, z, ax, ay, az);
  }

  /** A band round a body part: an elliptical ring `h` tall with radii (rx, rz). */
  ring(rx: number, rz: number, h: number, x: number, y: number, z: number, colour: THREE.ColorRepresentation, seg = 14, flare = 0): void {
    if (GeoBuilder.lowDetail) {
      this.box(rx * 2, h, rz * 2, x, y, z, colour);
      return;
    }
    const g = new THREE.CylinderGeometry(1, 1 + flare, h, GeoBuilder.sides(seg), 1, true);
    scaleSmooth(g, rx, 1, rz);
    this.add(g, colour, x, y, z);
  }

  /**
   * A body turned on a lathe from a (radius, height) profile, flattened front to back by `depth`.
   * The profile may run up or down: its faces look outward (a flat one looks up), or inward for a
   * lining seen from `inside`.
   */
  lathe(profile: Array<[number, number]>, x: number, y: number, z: number, colour: THREE.ColorRepresentation, depth = 1, seg = 16, inside = false): void {
    if (GeoBuilder.lowDetail) {
      const r = Math.max(...profile.map((p) => p[0]));
      const y0 = Math.min(...profile.map((p) => p[1]));
      const y1 = Math.max(...profile.map((p) => p[1]));
      this.box(r * 2, y1 - y0, r * 2 * depth, x, y + (y0 + y1) / 2, z, colour);
      return;
    }
    const pts = profile.map(([r, h]) => new THREE.Vector2(Math.max(1e-4, r), h));
    if (runsDown(pts) !== inside) pts.reverse();
    const g = new THREE.LatheGeometry(pts, GeoBuilder.sides(seg));
    if (depth !== 1) scaleSmooth(g, 1, 1, depth);
    this.add(g, colour, x, y, z);
  }

  add(geo: THREE.BufferGeometry, colour: THREE.ColorRepresentation, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): void {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    this.e.set(rx, ry, rz);
    this.q.setFromEuler(this.e);
    this.m.compose(new THREE.Vector3(x, y + this.lift, z), this.q, new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(this.m);
    this.c.set(colour);
    const n = g.getAttribute('position').count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      col[i * 3] = this.c.r;
      col[i * 3 + 1] = this.c.g;
      col[i * 3 + 2] = this.c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const sw = new Float32Array(n);
    if (this.sway) sw.fill(this.sway);
    g.setAttribute('sway', new THREE.BufferAttribute(sw, 1));
    const sf = new Float32Array(n);
    if (this.surface) sf.fill(this.surface);
    g.setAttribute('surf', new THREE.BufferAttribute(sf, 1));
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    if (this.closeOnly) g.userData.part = 'fine';
    this.parts.push(g);
  }

  /** Moves every point of what `draw` adds, once it is drawn: a crown pressed back from a wall. */
  reshape(draw: () => void, move: (p: THREE.Vector3) => void): void {
    const from = this.parts.length;
    draw();
    const v = new THREE.Vector3();
    for (const g of this.parts.slice(from)) {
      const p = g.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        move(v.fromBufferAttribute(p, i));
        p.setXYZ(i, v.x, v.y, v.z);
      }
    }
  }

  /** Adds a geometry that carries its own vertex colours (and `sway`, if it has any), where it stands. */
  addPainted(geo: THREE.BufferGeometry): void {
    const c = geo.getAttribute('color');
    const sway = geo.getAttribute('sway')?.clone() as THREE.BufferAttribute | undefined;
    const keep = c ? (c.array as Float32Array).slice() : null;
    const g = geo.index ? geo.toNonIndexed() : geo;
    const kc = g === geo ? keep : ((g.getAttribute('color')?.array as Float32Array | undefined)?.slice() ?? null);
    this.add(g === geo ? geo : g, '#ffffff', 0, 0, 0);
    const last = this.parts[this.parts.length - 1]!;
    if (kc) last.setAttribute('color', new THREE.BufferAttribute(kc, 3));
    if (sway) last.setAttribute('sway', sway);
  }

  /**
   * Adds a geometry that already carries colours (from another builder), moved by a matrix. One with
   * a rough copy of itself (`userData.rough`, see farShape) brings that along for the far view.
   */
  addBuilt(geo: THREE.BufferGeometry, matrix: THREE.Matrix4): void {
    if (this.lift) matrix = new THREE.Matrix4().makeTranslation(0, this.lift, 0).multiply(matrix);
    const rough = geo.userData.rough as THREE.BufferGeometry | undefined;
    if (rough) {
      for (const [from, part] of [[geo, 'fine'], [rough, 'rough']] as const) {
        const g = from.clone().applyMatrix4(matrix);
        g.userData = { part };
        this.parts.push(g);
      }
      return;
    }
    const g = geo.clone();
    g.applyMatrix4(matrix);
    if (!g.getAttribute('surf')) {
      const n = g.getAttribute('position').count;
      const sf = new Float32Array(n);
      if (this.surface) sf.fill(this.surface);
      g.setAttribute('surf', new THREE.BufferAttribute(sf, 1));
    }
    // Sorted already: keep its kinds of parts apart here too.
    const t = tiersOf(geo);
    const n = g.getAttribute('position').count;
    if (!t || g.index) {
      this.parts.push(g);
      return;
    }
    for (const [from, to, part] of [[0, t.far[0], 'fine'], [t.far[0], t.cast[0], 'rest'], [t.cast[0], t.near[1], 'cast'], [t.near[1], n, 'rough']] as const) {
      if (from === to) continue;
      const half = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(g.attributes)) half.setAttribute(name, new THREE.BufferAttribute(a.array.slice(from * a.itemSize, to * a.itemSize), a.itemSize, a.normalized));
      half.userData = { part };
      this.parts.push(half);
    }
    g.dispose();
  }

  /** Adds a part whose texture coordinates point at one cell of a texture atlas. */
  addAtlas(geo: THREE.BufferGeometry, cell: [number, number, number, number], x: number, y: number, z: number, ry = 0): void {
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, cell[0] + uv.getX(i) * cell[2], cell[1] + uv.getY(i) * cell[3]);
    this.add(geo, '#ffffff', x, y, z, 0, ry, 0);
  }

  /** How many vertices each part added so far has, in order (read before `build`, which merges them). */
  partCounts(): number[] {
    return this.parts.map((p) => p.getAttribute('position').count);
  }

  /**
   * Where something stands or lies on the ground (y = 0) among the parts so far: walls, wheels, steps, a
   * strip of tarmac. The answer is a test of any spot in the given bounds, to the nearest `cell`, with
   * that much again round each thing.
   */
  standing(x0: number, x1: number, z0: number, z1: number, cell = 0.15): (x: number, z: number) => boolean {
    const [nx, nz] = [Math.ceil((x1 - x0) / cell), Math.ceil((z1 - z0) / cell)];
    const taken = new Uint8Array(nx * nz);
    for (const g of this.parts) {
      const p = g.getAttribute('position');
      const ix = g.index;
      const n = ix ? ix.count : p.count;
      for (let i = 0; i + 2 < n; i += 3) {
        const [a, b, c] = ix ? [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)] : [i, i + 1, i + 2];
        const [ay, by, cy] = [p.getY(a), p.getY(b), p.getY(c)];
        // The ground itself is just under 0; what hangs higher than the grass is over it, not in it.
        if (Math.max(ay, by, cy) < 0.008 || Math.min(ay, by, cy) > 0.45) continue;
        const [ax, az, bx, bz, cx, cz] = [p.getX(a), p.getZ(a), p.getX(b), p.getZ(b), p.getX(c), p.getZ(c)];
        const [i0, i1] = [Math.max(0, Math.floor((Math.min(ax, bx, cx) - x0) / cell) - 1), Math.min(nx - 1, Math.floor((Math.max(ax, bx, cx) - x0) / cell) + 1)];
        const [j0, j1] = [Math.max(0, Math.floor((Math.min(az, bz, cz) - z0) / cell) - 1), Math.min(nz - 1, Math.floor((Math.max(az, bz, cz) - z0) / cell) + 1)];
        const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
        // A large triangle covers only its own half of the box round it.
        const big = Math.abs(area) > 1;
        const slack = big ? (Math.max(Math.hypot(bx - ax, bz - az), Math.hypot(cx - bx, cz - bz), Math.hypot(ax - cx, az - cz)) * cell * 1.5) / Math.abs(area) : 0;
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
          if (big) {
            const [x, z] = [x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell];
            const u = ((bx - x) * (cz - z) - (bz - z) * (cx - x)) / area;
            const v = ((cx - x) * (az - z) - (cz - z) * (ax - x)) / area;
            if (u < -slack || v < -slack || u + v > 1 + slack) continue;
          }
          taken[i * nz + j] = 1;
        }
      }
    }
    return (x, z) => {
      const [i, j] = [Math.floor((x - x0) / cell), Math.floor((z - z0) / cell)];
      return i >= 0 && j >= 0 && i < nx && j < nz && taken[i * nz + j] === 1;
    };
  }

  /**
   * Merges everything into one geometry. With `tiers`, the parts are sorted so that one run of them
   * is what casts a shadow (not those too small or too thin for it to show), one is what to draw
   * close by and one what to draw far off (`userData.tiers`, see farShape). Without, no rough copies.
   */
  build(tiers = false): THREE.BufferGeometry {
    const sorted: Record<'fine' | 'rest' | 'cast' | 'rough', THREE.BufferGeometry[]> = { fine: [], rest: [], cast: [], rough: [] };
    for (const p of this.parts) {
      const part = p.userData.part as keyof typeof sorted | undefined;
      sorted[part ?? (tiers && tooSmallToCast(p) ? 'rest' : 'cast')].push(p);
    }
    if (!tiers) sorted.rough = [];
    const all = tiers ? [...sorted.fine, ...sorted.rest, ...sorted.cast, ...sorted.rough] : this.parts.filter((p) => p.userData.part !== 'rough');
    if (all.length === 0) return new THREE.BufferGeometry();
    const merged = mergeGeometries(all, false);
    for (const p of this.parts) p.dispose();
    this.parts.length = 0;
    if (!merged) throw new Error('Could not merge geometry');
    merged.computeBoundingSphere();
    if (tiers) {
      const [fine, rest, cast, rough] = Object.values(sorted).map((l) => l.reduce((n, p) => n + (p.index ? p.index.count : p.getAttribute('position').count), 0)) as [number, number, number, number];
      merged.userData.tiers = {
        near: [0, fine + rest + cast],
        far: [fine, fine + rest + cast + rough],
        cast: [fine + rest, fine + rest + cast + rough],
      } satisfies Tiers;
      drawNear(merged);
    }
    return merged;
  }
}

/** Bars, trims, frames against a wall and anything lying on the ground: no shadow worth drawing. */
function tooSmallToCast(p: THREE.BufferGeometry): boolean {
  p.computeBoundingBox();
  const { min, max } = p.boundingBox!;
  const [thin, mid, long] = [max.x - min.x, max.y - min.y, max.z - min.z].sort((a, b) => a - b) as [number, number, number];
  return long < 0.3 || mid < 0.09 || max.y < 0.08 || (thin < 0.09 && long < 2.2);
}

/**
 * A shape with nothing in it, for a mesh that gets its real one later. It has the attributes of the
 * real ones: three.js writes a shader for the attributes it finds, so one compiled ahead of time on
 * a bare geometry is flat-shaded, and the right one was compiled again the first time it was needed.
 */
export function noShape(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'color']) g.setAttribute(k, new THREE.Float32BufferAttribute([], 3));
  // Never in view.
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), -Infinity);
  return g;
}

/** One still mesh of everything in a builder, whose shadow pass skips the small stuff. */
export function setMesh(b: GeoBuilder, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(b.build(true), mat);
  castLess(m);
  return m;
}

/** Scales a geometry and keeps its normals right, so a squashed sphere still shades smoothly. */
function scaleSmooth(g: THREE.BufferGeometry, sx: number, sy: number, sz: number): void {
  g.scale(sx, sy, sz);
  const n = g.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (!n) return;
  const v = new THREE.Vector3();
  for (let i = 0; i < n.count; i++) {
    v.set(n.getX(i) / sx, n.getY(i) / sy, n.getZ(i) / sz).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  n.needsUpdate = true;
}
