import * as THREE from 'three';
import { Rng } from '../core/rng';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mergeByMaterial } from './merge';
import { GeoBuilder } from './geo';
import { plate as numberPlate } from './cars';
import { boxSurface, grid, hull } from './loft';
import { BodySkin, capturingLamps, LAMP_COLOUR, lampInto, panel, type Lamp } from './panels';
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
  const head = mat('#fff4c8', { emissive: '#ffe9a0', emissiveIntensity: 1 });
  const tail = mat('#e8412c', { emissive: '#b01d10', emissiveIntensity: 0.7 });
  tail.name = 'tail';
  const amber = mat('#ff9d1c', { emissive: '#c25e00', emissiveIntensity: 0.5 });
  /** Small painted and trim parts, in vertex colours so they all draw together. */
  const deco = new GeoBuilder();

  // Rear tub: the wide passenger section, one rounded pressing (its frame: front at +x).
  const turn = Math.PI / 2;
  const TUB = { l: 0.76, w: 0.7, h: 0.29, y: 0.58, z: 0.48 };
  g.add(part(grid(boxSurface(TUB.l, TUB.w, TUB.h, 7, 5), -Math.PI, Math.PI, 0, 1, 32, 10, { wrap: true }), green, 0, TUB.y, TUB.z, 0, turn));
  const tubSkin = BodySkin.box(TUB.l, TUB.w, TUB.h, TUB.y, 7, 5);
  const onTub = (geo: THREE.BufferGeometry, colour: string): void => deco.add(geo, colour, 0, 0, TUB.z, 0, turn, 0);
  // Belt line trim along the tub.
  g.add(part(grid(boxSurface(0.775, 0.715, 0.03, 7, 3), -Math.PI, Math.PI, 0, 1, 32, 4, { wrap: true }), yellowDark, 0, 0.85, TUB.z, 0, turn));

  // Front cowl: a rounded prow that narrows to the lamp, drawn through slices from nose to cab.
  g.add(part(hull([[-1.46, 0.07, 0.46, 0.66], [-1.4, 0.2, 0.37, 0.79], [-1.24, 0.33, 0.31, 0.93], [-1.0, 0.42, 0.3, 1.01], [-0.7, 0.47, 0.3, 1.05], [-0.4, 0.5, 0.3, 1.04], [-0.2, 0.52, 0.31, 1.0]], 3.6, 22), green, 0, 0, 0));
  // A chrome guard bar bent round the nose.
  g.add(part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.42, 0.52, -1.2], [-0.3, 0.47, -1.46], [0, 0.45, -1.54], [0.3, 0.47, -1.46], [0.42, 0.52, -1.2]].map((q) => new THREE.Vector3(...(q as [number, number, number])))), 18, 0.021, 7), chrome, 0, 0, 0));
  // Round headlight set into the prow behind a chrome bezel, and amber blinkers on the shoulders.
  const spill = new GeoBuilder();
  const lamp = (k: Lamp, geo: THREE.BufferGeometry, x: number, y: number, z: number, m: THREE.Material): void => {
    if (capturingLamps()) lampInto(spill, k).add(geo, LAMP_COLOUR[k], x, y, z);
    else g.add(part(geo, m, x, y, z));
  };
  g.add(part(new THREE.CylinderGeometry(0.125, 0.15, 0.16, 20), green, 0, 0.75, -1.38, -Math.PI / 2 + 0.12));
  g.add(part(new THREE.TorusGeometry(0.118, 0.018, 8, 24), chrome, 0, 0.76, -1.46, -0.12));
  lamp('head', new THREE.SphereGeometry(1, 18, 10).scale(0.112, 0.112, 0.035).rotateX(-0.12), 0, 0.76, -1.462, head);
  for (const sx of [-1, 1]) {
    deco.add(new THREE.SphereGeometry(1, 12, 8).scale(0.055, 0.042, 0.05), '#18181c', sx * 0.33, 0.86, -1.215);
    lamp(sx < 0 ? 'left' : 'right', new THREE.SphereGeometry(1, 12, 8).scale(0.044, 0.032, 0.045), sx * 0.335, 0.862, -1.235, amber);
  }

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
  for (const s of [-1, 1]) {
    // Mirrors on arms clamped to the windscreen frame.
    deco.tube([[s * 0.485, 1.06, -0.6], [s * 0.6, 1.1, -0.66], [s * 0.7, 1.24, -0.675]], 0.013, '#1c1c1f', 0.06, 7);
    deco.rbox(0.045, 0.07, 0.05, s * 0.49, 1.06, -0.605, '#1c1c1f', 0.012, 1);
    g.add(part(new THREE.SphereGeometry(1, 14, 9).scale(0.075, 0.052, 0.024), chrome, s * 0.7, 1.25, -0.68));
  }

  // The handlebar with rubber grips, and the driver's seat.
  g.add(part(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 6), black, 0, 1.02, -0.48, 0, 0, Math.PI / 2));
  g.add(part(new RoundedBoxGeometry(0.34, 0.12, 0.34, 2, 0.04), seat, 0, 0.92, -0.12));
  // A footboard along each side between the wheels, and mud flaps behind the rear wheels.
  for (const sx of [-0.7, 0.7]) {
    deco.box(0.08, 0.04, 0.9, sx, 0.31, 0.1, '#2a2a2e');
    deco.box(0.2, 0.18, 0.015, sx * 0.88, 0.2, 1.08, '#141416');
  }
  // A number plate under the lamp.
  deco.rbox(0.34, 0.1, 0.014, 0, 0.56, -1.5, '#f4e9a6', 0.006, 1);
  for (let i = 0; i < 7; i++) deco.box(0.022, i % 3 ? 0.052 : 0.036, 0.004, -0.115 + i * 0.038, 0.56, -1.509, '#22252b');
  // Passenger bench with a backrest.
  g.add(part(new RoundedBoxGeometry(1.2, 0.14, 0.48, 2, 0.05), seat, 0, 0.94, 0.72));
  g.add(part(new RoundedBoxGeometry(1.2, 0.42, 0.1, 2, 0.045), seat, 0, 1.18, 1.0, 0.12));

  // Rear: lamps let into the corners of the tub, a plate, a tube bumper.
  for (const s2 of [-1, 1]) {
    onTub(panel(tubSkin.rear, s2 * 0.55, 0.64, 0.24, 0.2, { lift: 0.006, round: 0.4 }), '#1c1012');
    const put = (k: Lamp, geo: THREE.BufferGeometry, m: THREE.Material): void => {
      geo.rotateY(turn);
      lamp(k, geo, 0, 0, TUB.z, m);
    };
    put('tail', panel(tubSkin.rear, s2 * 0.55, 0.675, 0.19, 0.085, { lift: 0.016, dome: 0.006, round: 0.4 }), tail);
    put(s2 < 0 ? 'left' : 'right', panel(tubSkin.rear, s2 * 0.55, 0.585, 0.19, 0.05, { lift: 0.016, dome: 0.004, round: 0.4 }), amber);
    // A pressed line down each flank.
    onTub(panel(tubSkin.side(s2), 0, 0.62, 1.1, 0.05, { lift: 0.008, dome: 0.004, round: 0.5, nu: 4 }), `#${darker(bodyHex, 0.8).getHexString()}`);
  }
  numberPlate(onTub, tubSkin.rear, 0.5, 0.006, '#f4e9a6', 0, 0.42);
  g.add(part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.62, 0.36, 1.12], [-0.52, 0.35, 1.31], [0, 0.35, 1.34], [0.52, 0.35, 1.31], [0.62, 0.36, 1.12]].map((q) => new THREE.Vector3(...(q as [number, number, number])))), 16, 0.022, 7), steel, 0, 0, 0));

  // Wheels: one at the front under a mudguard, two at the back. When the player's auto is built
  // they go apart so they can roll and steer (see wheels.ts); otherwise into one mesh here.
  const wheel = (x: number, z: number): void => {
    richWheel(deco, x, 0.25, z, 0.25, 0.16, { side: x > 0 ? 1 : x < 0 ? -1 : 0, rim: '#d0d5db', dish: 0.045 });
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
