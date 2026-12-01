import * as THREE from 'three';
import { Rng } from '../core/rng';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mergeByMaterial } from './merge';
import { GeoBuilder } from './geo';
import { richWheel } from './wheels';
import { OBSTACLES, ObstacleKind } from '../data/obstacles';

const mat = (colour: THREE.ColorRepresentation, extra: THREE.MeshLambertMaterialParameters = {}): THREE.MeshLambertMaterial =>
  new THREE.MeshLambertMaterial({ color: colour, flatShading: true, ...extra });

function part(geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  return mesh;
}

/** Side profile (z, y pairs) extruded across the width, centred on x = 0. */
function sideExtrude(points: ReadonlyArray<readonly [number, number]>, width: number, bevel = 0.04): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  points.forEach(([z, y], i) => (i === 0 ? shape.moveTo(z, y) : shape.lineTo(z, y)));
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments: 6,
  });
  // Shape x is our z; extrusion runs along local z. Turn it so the extrusion runs across x.
  g.rotateY(-Math.PI / 2);
  g.translate(width / 2 - bevel, 0, 0);
  return g;
}

/** Shares the vertices of a bevelled extrusion and smooths its normals, so paint shades like a pressed panel instead of facets. */
function smoothPanel(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  const m = mergeVertices(g, 1e-4);
  m.computeVertexNormals();
  g.dispose();
  return m;
}

/** Points along an ellipse arc, from angle a0 to a1 (radians, 0 = +x, π/2 = up). */
function arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return out;
}

const darker = (hex: string, k: number): THREE.Color => new THREE.Color(hex).multiplyScalar(k);

/**
 * Low-poly auto-rickshaw, nose pointing to -z, wheels on y = 0. About 2.7 m long and 1.4 m wide.
 * `body` and `roof` repaint it (the electric one is blue and white); `electric` drops the
 * exhaust box and adds a charging port.
 */
export function buildAuto(opts: { body?: string; roof?: string; electric?: boolean } = {}): THREE.Group {
  const g = new THREE.Group();
  const bodyHex = opts.body ?? '#1d8a4a';
  const roofHex = opts.roof ?? '#f7c31a';
  const green = new THREE.MeshLambertMaterial({ color: bodyHex });
  const greenDark = mat(darker(bodyHex, 0.68));
  const yellow = new THREE.MeshLambertMaterial({ color: roofHex });
  const yellowDark = mat(darker(roofHex, 0.86));
  const black = mat('#18181c');
  const steel = mat('#9aa0a8');
  const chrome = mat('#d8dce2');
  const glass = new THREE.MeshLambertMaterial({ color: '#34506b', transparent: true, opacity: 0.72 });
  const seat = mat('#2a2a30');
  const canvas = mat('#26262b');
  const plate = mat('#f4e9a6');
  const head = mat('#fff4c8', { emissive: '#ffe9a0', emissiveIntensity: 1 });
  const tail = mat('#e8412c', { emissive: '#b01d10', emissiveIntensity: 0.7 });
  tail.name = 'tail';
  const amber = mat('#ff9d1c', { emissive: '#c25e00', emissiveIntensity: 0.5 });
  /** Small painted and trim parts, in vertex colours so they all draw together. */
  const deco = new GeoBuilder();

  // Rear tub: the wide passenger section with a rounded back.
  const tub = sideExtrude(
    [
      [-0.25, 0.3],
      [1.05, 0.3],
      ...arc(1.05, 0.5, 0.17, 0.2, -Math.PI / 2, 0, 3),
      [1.22, 0.86],
      [-0.25, 0.86],
    ],
    1.36,
    0.06,
  );
  const tubS = smoothPanel(tub);
  g.add(part(tubS, green, 0, 0, 0));
  // Belt line trim along the tub.
  g.add(part(new THREE.BoxGeometry(1.4, 0.06, 1.42), yellowDark, 0, 0.84, 0.5));

  // Front cowl: narrower, with the sloping nose that holds the headlight.
  const cowl = sideExtrude(
    [
      [-0.2, 0.32],
      [-0.2, 1.02],
      [-0.62, 1.04],
      [-0.86, 1.02],
      [-1.06, 0.96],
      [-1.22, 0.88],
      [-1.34, 0.77],
      [-1.41, 0.64],
      [-1.42, 0.52],
      [-1.39, 0.41],
      [-1.22, 0.3],
    ],
    0.9,
    0.08,
  );
  g.add(part(smoothPanel(cowl), green, 0, 0, 0));
  // Dark kick panel under the nose and a chrome guard bar.
  g.add(part(new THREE.BoxGeometry(0.7, 0.16, 0.12), greenDark, 0, 0.4, -1.42));
  g.add(part(new THREE.CylinderGeometry(0.025, 0.025, 0.86, 6), chrome, 0, 0.5, -1.5, 0, 0, Math.PI / 2));
  // Round headlight with a chrome ring, and two amber indicators.
  g.add(part(new THREE.CylinderGeometry(0.125, 0.14, 0.12, 18), chrome, 0, 0.72, -1.42, Math.PI / 2 - 0.3));
  g.add(part(new THREE.SphereGeometry(0.105, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), head, 0, 0.73, -1.47, -Math.PI / 2 - 0.3));
  g.add(part(new THREE.BoxGeometry(0.09, 0.06, 0.05), amber, -0.32, 0.86, -1.26));
  g.add(part(new THREE.BoxGeometry(0.09, 0.06, 0.05), amber, 0.32, 0.86, -1.26));

  // Canopy: a curved yellow hood on an arch, the shape everyone knows.
  const outer = arc(0, 1.3, 0.72, 0.56, 0.18, Math.PI - 0.18, 14);
  const inner = arc(0, 1.3, 0.66, 0.5, Math.PI - 0.2, 0.2, 14);
  const hood = new THREE.Shape();
  outer.forEach(([x, y], i) => (i === 0 ? hood.moveTo(x, y) : hood.lineTo(x, y)));
  inner.forEach(([x, y]) => hood.lineTo(x, y));
  hood.closePath();
  const hoodGeo = new THREE.ExtrudeGeometry(hood, { depth: 1.82, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 });
  hoodGeo.translate(0, 0, -0.6);
  g.add(part(smoothPanel(hoodGeo), yellow, 0, 0, 0));
  // Stitched seams on the roof, and a black edge band.
  for (const sx of [-0.28, 0.28]) {
    const seam = new THREE.BoxGeometry(0.03, 0.02, 1.8);
    g.add(part(seam, yellowDark, sx, 1.3 + 0.56 * Math.sqrt(1 - (sx / 0.72) ** 2) + 0.012, 0.31));
  }
  // Side curtains rolled up and strapped under the hood's edge.
  const band = new THREE.CylinderGeometry(0.045, 0.045, 1.84, 10);
  for (const sx of [-0.7, 0.7]) {
    g.add(part(band, canvas, sx, 1.4, 0.31, Math.PI / 2));
    for (const sz of [-0.3, 0.4, 1.0]) deco.box(0.1, 0.02, 0.03, sx, 1.4, sz, '#4a3a2a', 0, 0, 0);
  }

  // Back panel closing the hood, with a small rear window.
  const back = new THREE.Shape();
  arc(0, 1.3, 0.72, 0.56, 0.18, Math.PI - 0.18, 14).forEach(([x, y], i) => (i === 0 ? back.moveTo(x, y) : back.lineTo(x, y)));
  back.lineTo(-0.7, 0.86);
  back.lineTo(0.7, 0.86);
  back.closePath();
  const backGeo = new THREE.ExtrudeGeometry(back, { depth: 0.05, bevelEnabled: false });
  backGeo.translate(0, 0, 1.18);
  g.add(part(backGeo, canvas, 0, 0, 0));
  g.add(part(new THREE.BoxGeometry(0.7, 0.26, 0.02), glass, 0, 1.44, 1.24));
  // Hand-painted flowers on the back panel: a marigold, a pink lotus, a vine and dots.
  const petal = (c: string, cx: number, cy: number, r: number, n: number): void => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      deco.add(new THREE.CircleGeometry(r * 0.55, 8), c, cx + Math.cos(a) * r * 0.7, cy + Math.sin(a) * r * 0.7, 1.236);
    }
    deco.add(new THREE.CircleGeometry(r * 0.5, 10), '#ffe066', cx, cy, 1.238);
  };
  petal('#ff8a1c', -0.42, 1.06, 0.1, 7);
  petal('#ff6fa8', 0.42, 1.06, 0.1, 6);
  petal('#ffffff', 0, 1.0, 0.06, 6);
  for (let i = 0; i < 7; i++) deco.add(new THREE.CircleGeometry(0.018, 6), '#7fe0b0', -0.3 + i * 0.1, 0.94 + Math.sin(i) * 0.02, 1.237);
  g.add(part(new THREE.BoxGeometry(1.36, 0.05, 0.04), yellowDark, 0, 1.25, 1.24));
  // Rear side panels over the passenger bench (the front is open for the driver).
  for (const sx of [-0.69, 0.69]) g.add(part(new THREE.BoxGeometry(0.04, 0.58, 0.72), yellow, sx, 1.15, 0.82));
  // Grab rails and posts from tub to hood.
  const post = new THREE.CylinderGeometry(0.025, 0.025, 0.62, 6);
  for (const [px, pz] of [[-0.66, -0.5], [0.66, -0.5], [-0.66, 0.42], [0.66, 0.42]] as const) g.add(part(post, black, px, 1.15, pz));

  // Fringe of tassels hanging along the front edge of the hood, in festival colours.
  const tColours = ['#e8412c', '#ffd21c', '#2fb06a', '#ff6fa8'];
  for (let i = 0; i < 11; i++) {
    const tx = -0.6 + i * 0.12;
    const ty = 1.3 + 0.56 * Math.sqrt(Math.max(0, 1 - (tx / 0.72) ** 2)) - 0.07;
    deco.add(new THREE.ConeGeometry(0.025, 0.09, 5), tColours[i % 4]!, tx, ty, -0.63, Math.PI, 0, 0);
  }
  // The fare meter by the driver's left hand, with its red flag.
  deco.box(0.14, 0.12, 0.08, -0.38, 1.12, -0.42, '#18181c');
  deco.box(0.08, 0.04, 0.01, -0.38, 1.14, -0.465, '#c8f0a0');
  deco.box(0.02, 0.1, 0.07, -0.46, 1.22, -0.42, '#d8321f');

  // Windscreen, wiper and mirrors.
  g.add(part(new THREE.BoxGeometry(1.0, 0.56, 0.03), glass, 0, 1.32, -0.6, -0.12));
  g.add(part(new THREE.BoxGeometry(0.42, 0.02, 0.02), black, 0.1, 1.1, -0.63, 0, 0, 0.5));
  for (const sx of [-0.62, 0.62]) {
    g.add(part(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 4), black, sx, 1.14, -0.66, 0, 0, sx > 0 ? -0.6 : 0.6));
    g.add(part(new THREE.BoxGeometry(0.12, 0.08, 0.03), chrome, sx * 1.12, 1.24, -0.68));
  }

  // The handlebar with rubber grips, and the driver's seat.
  g.add(part(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 6), black, 0, 1.02, -0.48, 0, 0, Math.PI / 2));
  g.add(part(new THREE.BoxGeometry(0.34, 0.12, 0.34), seat, 0, 0.92, -0.12));
  // Driver in a khaki uniform shirt, leaning to the bar: rounded, like the people on foot.
  {
    const was = GeoBuilder.soft;
    GeoBuilder.soft = true;
    const d = deco;
    d.limb(0.17, 0.15, 0.46, 0, 1.2, -0.16, '#b9a26b', 0.72, 12, -0.18);
    d.limb(0.055, 0.05, 0.16, 0, 1.44, -0.2, '#7e5034', 1, 8);
    d.ellipsoid(0.105, 0.125, 0.115, 0, 1.56, -0.22, '#8a5a3c', 14);
    d.ellipsoid(0.11, 0.07, 0.115, 0, 1.63, -0.2, '#141012', 12);
    d.ellipsoid(0.04, 0.012, 0.012, 0, 1.52, -0.33, '#141012', 6);
    for (const sx of [-1, 1]) {
      d.limb(0.05, 0.042, 0.3, sx * 0.19, 1.24, -0.32, '#b9a26b', 1, 8, 1.1, 0, sx * 0.12);
      d.limb(0.04, 0.034, 0.28, sx * 0.24, 1.08, -0.44, '#8a5a3c', 1, 8, 0.4, 0, sx * 0.1);
      d.ellipsoid(0.04, 0.035, 0.045, sx * 0.25, 1.03, -0.5, '#8a5a3c', 8);
      d.limb(0.07, 0.06, 0.36, sx * 0.1, 0.98, -0.3, '#3a3a40', 1, 8, Math.PI / 2 - 0.1);
    }
    GeoBuilder.soft = was;
  }

  // A footboard along each side between the wheels, and mud flaps behind the rear wheels.
  for (const sx of [-0.7, 0.7]) {
    deco.box(0.08, 0.04, 0.9, sx, 0.31, 0.1, '#2a2a2e');
    deco.box(0.2, 0.18, 0.015, sx * 0.88, 0.2, 1.08, '#141416');
  }
  // A number plate on the nose.
  deco.box(0.32, 0.1, 0.015, 0, 0.5, -1.49, '#f4e9a6');
  // Passenger bench with a backrest.
  g.add(part(new THREE.BoxGeometry(1.2, 0.14, 0.48), seat, 0, 0.94, 0.72));
  g.add(part(new THREE.BoxGeometry(1.2, 0.42, 0.1), seat, 0, 1.18, 1.0, 0.12));

  // Rear: tail lights, plate, bumper bar.
  for (const sx of [-0.52, 0.52]) g.add(part(new THREE.BoxGeometry(0.16, 0.11, 0.05), tail, sx, 0.66, 1.275));
  g.add(part(new THREE.BoxGeometry(0.42, 0.16, 0.03), plate, 0, 0.5, 1.275));
  g.add(part(new THREE.BoxGeometry(0.34, 0.03, 0.035), black, 0, 0.52, 1.292));
  g.add(part(new THREE.CylinderGeometry(0.025, 0.025, 1.2, 6), steel, 0, 0.36, 1.33, 0, 0, Math.PI / 2));

  // Wheels: one at the front under a mudguard, two at the back. When the player's auto is built
  // they go apart so they can roll and steer (see wheels.ts); otherwise into one mesh here.
  const wheel = (x: number, z: number): void => {
    richWheel(deco, x, 0.25, z, 0.25, 0.16, { side: x > 0 ? 1 : x < 0 ? -1 : 0, rim: '#d0d5db' });
  };
  wheel(0, -1.06);
  wheel(-0.6, 0.78);
  wheel(0.6, 0.78);

  const guard = new THREE.CylinderGeometry(0.3, 0.3, 0.2, 12, 1, true, -Math.PI / 2, Math.PI);
  g.add(part(guard, black, 0, 0.27, -1.06, 0, 0, Math.PI / 2));
  for (const sx of [-0.62, 0.62]) g.add(part(guard, black, sx, 0.27, 0.78, 0, 0, Math.PI / 2));
  if (opts.electric) {
    // Battery pack under the bench, a glowing blue charging port with its flap, and blue accent stripes.
    g.add(part(new THREE.BoxGeometry(1.0, 0.16, 0.5), black, 0, 0.36, 0.7));
    const blue = '#3aaeff';
    deco.add(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 12), blue, 0.69, 0.66, 0.95, 0, 0, Math.PI / 2);
    deco.box(0.02, 0.15, 0.15, 0.705, 0.66, 1.06, '#d8dce2', 0, 0.6, 0);
    for (const sx of [-0.695, 0.695]) deco.box(0.02, 0.04, 1.2, sx, 0.56, 0.45, blue);
    deco.box(0.6, 0.04, 0.02, 0, 0.6, -1.39, blue);
  } else {
    // Spare-fuel style side box under the bench.
    g.add(part(new THREE.BoxGeometry(0.2, 0.14, 0.4), greenDark, 0.72, 0.42, 0.25));
  }

  // Paintwork, fringe, meter (and the wheels, unless they were built apart): one vertex-coloured mesh.
  g.add(part(deco.build(), new THREE.MeshLambertMaterial({ vertexColors: true }), 0, 0, 0));
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.receiveShadow = true;
  });
  // About forty parts become one mesh per material.
  return mergeByMaterial(g);
}

/** Pre-made pothole shapes: [kind][variant] → rim, hole and optional puddle geometries, flat on the road. */
export interface PotholeShape {
  rim: THREE.BufferGeometry;
  hole: THREE.BufferGeometry;
  /** Darker inner part, shifted toward the viewer, so the hole reads as deep. */
  deep: THREE.BufferGeometry;
  water: THREE.BufferGeometry | null;
}

function blobShape(rx: number, rz: number, pts: number[]): THREE.Shape {
  const s = new THREE.Shape();
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a) * rx * pts[i]!;
    const y = Math.sin(a) * rz * pts[i]!;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

function flat(shape: THREE.Shape, y: number): THREE.BufferGeometry {
  const g = new THREE.ShapeGeometry(shape);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  return g;
}

export function buildPotholeShapes(): PotholeShape[][] {
  const rng = new Rng(7331);
  const out: PotholeShape[][] = [];
  for (const kind of [ObstacleKind.SmallPothole, ObstacleKind.LargePothole]) {
    const def = OBSTACLES[kind];
    const list: PotholeShape[] = [];
    for (let v = 0; v < def.variants; v++) {
      const pts = Array.from({ length: 14 }, () => rng.range(0.78, 1));
      const rx = def.w / 2;
      const rz = def.h / 2;
      list.push({
        rim: flat(blobShape(rx * 1.15, rz * 1.2, pts), 0.012),
        hole: flat(blobShape(rx, rz, pts), 0.02),
        deep: flat(blobShape(rx * 0.8, rz * 0.7, pts), 0.024).translate(0, 0, rz * 0.12),
        water: rng.chance(0.5) ? flat(blobShape(rx * 0.6, rz * 0.5, pts), 0.028) : null,
      });
    }
    out[kind] = list;
  }
  return out;
}
