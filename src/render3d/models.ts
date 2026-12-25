import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeByMaterial } from './merge';
import { GeoBuilder } from './geo';
import { plate as numberPlate } from './cars';
import { boxSurface, grid } from './loft';
import { BodySkin, capturingLamps, LAMP_COLOUR, lampInto, panel, type Lamp } from './panels';
import { richWheel } from './wheels';

const mat = (colour: THREE.ColorRepresentation, extra: THREE.MeshLambertMaterialParameters = {}): THREE.MeshLambertMaterial =>
  new THREE.MeshLambertMaterial({ color: colour, flatShading: true, ...extra });

function part(geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  return mesh;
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

  green.side = yellow.side = THREE.DoubleSide;
  // Rear tub: the box under the passengers' bench, one rounded pressing (its frame: front at +x).
  const turn = Math.PI / 2;
  const TUB = { l: 0.41, w: 0.69, h: 0.26, y: 0.62, z: 0.83 };
  g.add(part(grid(boxSurface(TUB.l, TUB.w, TUB.h, 9, 6), -Math.PI, Math.PI, 0, 1, 32, 10, { wrap: true }), green, 0, TUB.y, TUB.z, 0, turn));
  const tubSkin = BodySkin.box(TUB.l, TUB.w, TUB.h, TUB.y, 9, 6);
  const onTub = (geo: THREE.BufferGeometry, colour: string): void => deco.add(geo, colour, 0, 0, TUB.z, 0, turn, 0);
  // Belt line trim along the tub.
  g.add(part(grid(boxSurface(TUB.l + 0.012, TUB.w + 0.012, 0.024, 9, 3), -Math.PI, Math.PI, 0, 1, 32, 4, { wrap: true }), yellowDark, 0, 0.855, TUB.z, 0, turn));

  // The floor, with a ribbed mat and a sill down each side, and the plate behind the driver with its rail.
  const dark = `#${darker(bodyHex, 0.62).getHexString()}`;
  deco.rbox(1.2, 0.07, 1.06, 0, 0.36, 0.19, '#2a2b2f', 0.02, 1);
  deco.rbox(0.76, 0.07, 0.5, 0, 0.36, -0.52, '#2a2b2f', 0.02, 1);
  for (let i = 0; i < 6; i++) deco.box(0.9, 0.006, 0.03, 0, 0.399, -0.5 + i * 0.1, '#1b1c1f');
  for (const sx of [-1, 1]) {
    g.add(part(new RoundedBoxGeometry(0.07, 0.15, 1.0, 2, 0.03), green, sx * 0.615, 0.37, 0.0));
    deco.rbox(0.05, 0.02, 0.62, sx * 0.65, 0.31, 0.02, '#9aa0a8', 0.008, 1);
  }
  g.add(part(new RoundedBoxGeometry(1.14, 0.42, 0.035, 2, 0.015), green, 0, 0.62, 0.2));
  deco.tube([[-0.6, 0.42, 0.21], [-0.6, 0.92, 0.21], [-0.55, 0.97, 0.21], [0.55, 0.97, 0.21], [0.6, 0.92, 0.21], [0.6, 0.42, 0.21]], 0.018, '#17181b', 0.05, 7);

  // The front: one sheet of steel bent round the driver's knees, full at the waist and drawn in over the wheel.
  const DASH = 1.0;
  const apronHalf = (v: number): number => 0.43 + 0.17 * THREE.MathUtils.smoothstep(v, 0, 0.8);
  const apronNose = (v: number): number => -0.9 - 0.36 * v + 0.55 * v * v;
  const apron = (a: number, v: number, out: THREE.Vector3): THREE.Vector3 => {
    const [c, n] = [Math.cos(a), Math.sin(a)];
    const door = -0.36;
    return out.set(apronHalf(v) * Math.sign(n) * Math.abs(n) ** 0.72, 0.34 + (DASH - 0.34) * v, door + (apronNose(v) - door) * Math.max(0, c) ** 0.62);
  };
  g.add(part(grid(apron, Math.PI / 2, -Math.PI / 2, 0, 1, 30, 12), green, 0, 0, 0));
  // Its rolled top edge, the shelf behind it, and a rubber strip down each door edge.
  const edge = Array.from({ length: 17 }, (_, i) => apron(-Math.PI / 2 + (i / 16) * Math.PI, 1, new THREE.Vector3()));
  deco.tube(edge.map((p) => [p.x, p.y, p.z] as [number, number, number]), 0.016, dark, 0, 7);
  const shelf = new THREE.Shape(edge.map((p) => new THREE.Vector2(p.x, -p.z)));
  deco.add(new THREE.ShapeGeometry(shelf), '#232428', 0, DASH - 0.012, 0, -Math.PI / 2, 0, 0);
  for (const sx of [-1, 1]) {
    const line = Array.from({ length: 7 }, (_, i) => apron((sx * Math.PI) / 2, i / 6, new THREE.Vector3()));
    deco.tube(line.map((p) => [p.x, p.y, p.z] as [number, number, number]), 0.014, '#17181b', 0, 6);
  }
  /** On the front sheet, `x` across and `v` up it, standing `lift` off it. */
  const onApron = (x: number, v: number, lift = 0): THREE.Vector3 => {
    const a = Math.asin(Math.min(1, Math.abs(x) / apronHalf(v)) ** (1 / 0.72)) * Math.sign(x || 1);
    const p = apron(a, v, new THREE.Vector3());
    return p.setZ(p.z - lift);
  };
  // Round headlight in a chrome bezel, and amber blinkers either side.
  const spill = new GeoBuilder();
  const lamp = (k: Lamp, geo: THREE.BufferGeometry, x: number, y: number, z: number, m: THREE.Material): void => {
    if (capturingLamps()) lampInto(spill, k).add(geo, LAMP_COLOUR[k], x, y, z);
    else g.add(part(geo, m, x, y, z));
  };
  const lit = onApron(0, 0.62);
  g.add(part(new THREE.CylinderGeometry(0.112, 0.135, 0.12, 22), green, 0, lit.y, lit.z - 0.025, -Math.PI / 2));
  g.add(part(new THREE.TorusGeometry(0.108, 0.016, 8, 26), chrome, 0, lit.y, lit.z - 0.086));
  lamp('head', new THREE.SphereGeometry(1, 18, 10).scale(0.102, 0.102, 0.035), 0, lit.y, lit.z - 0.084, head);
  for (const sx of [-1, 1]) {
    const q = onApron(sx * 0.37, 0.66);
    deco.add(new THREE.SphereGeometry(1, 12, 8).scale(0.055, 0.042, 0.04), '#18181c', q.x, q.y, q.z);
    lamp(sx < 0 ? 'left' : 'right', new THREE.SphereGeometry(1, 12, 8).scale(0.044, 0.032, 0.036), q.x, q.y, q.z - 0.014, amber);
  }
  // Two pressed ribs down the sheet, as the makers stamp them.
  for (const sx of [-1, 1]) deco.tube([0.12, 0.3, 0.48].map((v) => { const q = onApron(sx * 0.24, v, 0.002); return [q.x, q.y, q.z] as [number, number, number]; }), 0.009, dark, 0, 5);

  // Mudguard over the front wheel, on its fork.
  const FRONT = { y: 0.25, z: -1.06 };
  g.add(part(grid((a, v, out) => {
    const across = v * 2 - 1;
    const r = 0.3 - 0.075 * across ** 4;
    return out.set(across * 0.118, FRONT.y + Math.sin(a) * r, FRONT.z - Math.cos(a) * r);
  }, Math.PI * 0.94, 0.16, 0, 1, 18, 8), green, 0, 0, 0));
  for (const sx of [-1, 1]) deco.tube([[sx * 0.11, 0.25, FRONT.z], [sx * 0.125, 0.4, FRONT.z + 0.07], [sx * 0.11, 0.62, FRONT.z + 0.2]], 0.018, '#24262a', 0.03, 7);

  // The hood: canvas over hoops, square-shouldered, falling a little at the back.
  const HOOD = { z0: -0.76, z1: 1.27, base: 1.3 };
  const hoodAt = (a: number, v: number, out: THREE.Vector3, off = 0): THREE.Vector3 => {
    const back = THREE.MathUtils.smoothstep(v, 0.84, 1);
    const front = 1 - THREE.MathUtils.smoothstep(v, 0, 0.1);
    const half = 0.71 - 0.015 * back + off;
    const tall = 0.53 - 0.1 * back * back - 0.02 * front + off;
    const [c, n] = [Math.cos(a), Math.sin(a)];
    return out.set(half * Math.sign(c) * Math.abs(c) ** 0.66, HOOD.base + tall * Math.max(0, n) ** 0.66, HOOD.z0 + (HOOD.z1 - HOOD.z0) * v);
  };
  g.add(part(grid(hoodAt, Math.PI, 0, 0, 1, 30, 14), yellow, 0, 0, 0));
  const hoop = (v: number, r: number, colour: string, off = 0.004): void =>
    deco.tube(Array.from({ length: 19 }, (_, i) => { const q = hoodAt((i / 18) * Math.PI, v, new THREE.Vector3(), off); return [q.x, q.y, q.z] as [number, number, number]; }), r, colour, 0, 6);
  hoop(0, 0.02, '#1b1c1f');
  hoop(1, 0.02, '#1b1c1f');
  const seamed = `#${darker(roofHex, 0.8).getHexString()}`;
  hoop(0.34, 0.008, seamed);
  hoop(0.68, 0.008, seamed);
  // The fascia over the windscreen, and the back, closed with canvas and a small window.
  const closing = (v: number, low: number): THREE.Shape => {
    const pts = Array.from({ length: 21 }, (_, i) => hoodAt((i / 20) * Math.PI, v, new THREE.Vector3(), -0.01)).filter((p) => p.y > low);
    return new THREE.Shape([new THREE.Vector2(pts[0]!.x, low), ...pts.map((p) => new THREE.Vector2(p.x, p.y)), new THREE.Vector2(pts[pts.length - 1]!.x, low)]);
  };
  g.add(part(new THREE.ExtrudeGeometry(closing(0, 1.6), { depth: 0.03, bevelEnabled: false }), yellow, 0, 0, HOOD.z0 + 0.01));
  const back = closing(1, 1.31);
  g.add(part(new THREE.ExtrudeGeometry(back, { depth: 0.04, bevelEnabled: false }), canvas, 0, 0, 1.215));
  g.add(part(new THREE.BoxGeometry(1.39, 0.46, 0.04), canvas, 0, 1.09, 1.215));
  deco.rbox(0.76, 0.25, 0.016, 0, 1.5, 1.262, '#0f1012', 0.02, 1);
  g.add(part(new THREE.BoxGeometry(0.68, 0.18, 0.02), glass, 0, 1.5, 1.262));
  // Side curtains: buttoned down beside the bench, rolled up and strapped over the doorways.
  for (const sx of [-1, 1]) {
    g.add(part(new RoundedBoxGeometry(0.03, 0.47, 0.6, 1, 0.012), yellow, sx * 0.695, 1.09, 0.95));
    deco.tube([[sx * 0.705, 0.87, 0.65], [sx * 0.705, 1.32, 0.65], [sx * 0.705, 1.32, 1.24]], 0.014, '#1b1c1f', 0.03, 6);
    // A window of clear plastic in it, stitched round.
    deco.rbox(0.012, 0.22, 0.32, sx * 0.71, 1.12, 0.95, seamed, 0.04, 2);
    deco.rbox(0.014, 0.18, 0.28, sx * 0.713, 1.12, 0.95, '#39444c', 0.035, 2);
    for (let i = 0; i < 5; i++) deco.add(new THREE.SphereGeometry(0.009, 6, 5), '#c8ccd2', sx * 0.713, 0.89, 0.72 + i * 0.12);
    g.add(part(new THREE.CylinderGeometry(0.036, 0.036, 1.36, 10), canvas, sx * 0.69, 1.31, -0.05, Math.PI / 2));
    for (const sz of [-0.5, 0.0, 0.45]) deco.rbox(0.09, 0.09, 0.025, sx * 0.69, 1.31, sz, '#4a3a2a', 0.03, 1);
    // Pillars: by the windscreen, and behind the driver.
    deco.tube([[sx * 0.585, DASH - 0.02, -0.5], [sx * 0.63, 1.35, -0.62], [sx * 0.64, 1.5, -0.68]], 0.021, '#1b1c1f', 0.02, 7);
    deco.tube([[sx * 0.63, 0.42, 0.21], [sx * 0.665, 1.32, 0.21]], 0.018, '#1b1c1f', 0, 7);
  }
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
  g.add(part(new THREE.BoxGeometry(1.38, 0.045, 0.05), yellowDark, 0, 1.315, 1.222));
  // Fringe of tassels hanging along the front edge of the hood, in festival colours.
  const tColours = ['#e8412c', '#ffd21c', '#2fb06a', '#ff6fa8'];
  for (let i = 0; i < 11; i++) deco.add(new THREE.ConeGeometry(0.02, 0.075, 5), tColours[i % 4]!, -0.55 + i * 0.11, 1.565, -0.775, Math.PI, 0, 0);
  // The fare meter by the driver's left hand, with its red flag.
  deco.rbox(0.14, 0.13, 0.09, -0.4, DASH + 0.06, -0.52, '#18181c', 0.015, 1);
  deco.box(0.08, 0.04, 0.01, -0.4, DASH + 0.08, -0.472, '#c8f0a0');
  deco.box(0.02, 0.1, 0.06, -0.48, DASH + 0.14, -0.52, '#d8321f');

  // Windscreen, bent a little, in a rubber frame, with its wiper; the mirrors stand off the pillars.
  const screenAt = (x: number, y: number): THREE.Vector3 => new THREE.Vector3(x * (1 + (y - DASH) * 0.08), y, -0.735 + (x / 0.6) ** 2 * 0.13 - (y - DASH) * 0.04);
  g.add(part(grid((a, v, out) => out.copy(screenAt(-0.57 + (a / Math.PI) * 1.14, DASH + 0.02 + v * 0.58)), 0, Math.PI, 0, 1, 10, 2), glass, 0, 0, 0));
  const frame = [[-0.57, 1.02], [-0.3, 1.01], [0, 1.01], [0.3, 1.01], [0.57, 1.02], [0.57, 1.3], [0.57, 1.58], [0.3, 1.6], [0, 1.6], [-0.3, 1.6], [-0.57, 1.58], [-0.57, 1.3], [-0.57, 1.02]].map(([x, y]) => screenAt(x!, y!));
  deco.tube(frame.map((p) => [p.x, p.y, p.z] as [number, number, number]), 0.014, '#17181b', 0, 6);
  deco.tube([[0.02, 1.03, -0.76], [0.2, 1.18, -0.755], [0.36, 1.34, -0.735]], 0.007, '#17181b', 0, 5);
  for (const s of [-1, 1]) {
    deco.tube([[s * 0.605, 1.12, -0.55], [s * 0.7, 1.16, -0.66], [s * 0.76, 1.27, -0.68]], 0.011, '#1c1c1f', 0.05, 7);
    g.add(part(new THREE.SphereGeometry(1, 14, 9).scale(0.08, 0.055, 0.024), chrome, s * 0.77, 1.29, -0.685));
  }

  // The handlebar with rubber grips on its column, and the driver's seat on its box.
  deco.tube([[-0.36, 0.97, -0.44], [-0.2, 0.995, -0.49], [0.2, 0.995, -0.49], [0.36, 0.97, -0.44]], 0.015, '#3a3c42', 0.05, 7);
  for (const s of [-1, 1]) deco.limb(0.02, 0.02, 0.12, s * 0.31, 0.98, -0.455, '#141416', 1, 8, 0, 0, Math.PI / 2);
  deco.tube([[0, 0.99, -0.49], [0, 0.42, -0.7]], 0.026, '#24262a', 0, 8);
  deco.rbox(0.5, 0.3, 0.32, 0, 0.53, 0.0, dark, 0.03, 1);
  g.add(part(new RoundedBoxGeometry(0.62, 0.11, 0.36, 2, 0.045), seat, 0, 0.73, 0.0));
  // Mud flaps behind the rear wheels.
  for (const sx of [-1, 1]) deco.box(0.2, 0.2, 0.015, sx * 0.6, 0.23, 1.09, '#141416');
  // A number plate under the glass.
  const num = onApron(0, 0.86);
  const lean = -0.42;
  deco.rbox(0.36, 0.1, 0.014, 0, num.y, num.z - 0.012, '#f4e9a6', 0.006, 1, lean);
  for (let i = 0; i < 7; i++) deco.box(0.024, i % 3 ? 0.052 : 0.036, 0.004, -0.12 + i * 0.04, num.y, num.z - 0.022, '#22252b', lean);
  // Passenger bench with a backrest.
  g.add(part(new RoundedBoxGeometry(1.2, 0.13, 0.5, 2, 0.05), seat, 0, 0.9, 0.78));
  g.add(part(new RoundedBoxGeometry(1.2, 0.36, 0.1, 2, 0.045), seat, 0, 1.12, 1.09, 0.12));

  // Rear: lamps let into the corners of the tub, a plate, a tube bumper.
  for (const s2 of [-1, 1]) {
    onTub(panel(tubSkin.rear, s2 * 0.53, 0.66, 0.24, 0.2, { lift: 0.006, round: 0.4 }), '#1c1012');
    const put = (k: Lamp, geo: THREE.BufferGeometry, m: THREE.Material): void => {
      geo.rotateY(turn);
      lamp(k, geo, 0, 0, TUB.z, m);
    };
    put('tail', panel(tubSkin.rear, s2 * 0.53, 0.695, 0.19, 0.085, { lift: 0.016, dome: 0.006, round: 0.4 }), tail);
    put(s2 < 0 ? 'left' : 'right', panel(tubSkin.rear, s2 * 0.53, 0.605, 0.19, 0.05, { lift: 0.016, dome: 0.004, round: 0.4 }), amber);
    // A pressed line down each flank.
    onTub(panel(tubSkin.side(s2), 0, 0.66, 0.6, 0.04, { lift: 0.008, dome: 0.004, round: 0.5, nu: 4 }), `#${darker(bodyHex, 0.8).getHexString()}`);
  }
  numberPlate(onTub, tubSkin.rear, 0.5, 0.006, '#f4e9a6', 0, 0.42);
  g.add(part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.62, 0.36, 1.12], [-0.52, 0.35, 1.31], [0, 0.35, 1.34], [0.52, 0.35, 1.31], [0.62, 0.36, 1.12]].map((q) => new THREE.Vector3(...(q as [number, number, number])))), 16, 0.022, 7), steel, 0, 0, 0));

  // Wheels: one at the front under a mudguard, two at the back. When the player's auto is built
  // they go apart so they can roll and steer (see wheels.ts); otherwise into one mesh here.
  const wheel = (x: number, z: number): void => {
    richWheel(deco, x, 0.25, z, 0.25, 0.16, { side: x > 0 ? 1 : x < 0 ? -1 : 0, rim: '#c9ced4', style: 'steel', dish: 0.03 });
  };
  wheel(0, FRONT.z);
  wheel(-0.6, 0.78);
  wheel(0.6, 0.78);

  const guard = new THREE.CylinderGeometry(0.3, 0.3, 0.2, 14, 1, true, -Math.PI / 2, Math.PI);
  for (const sx of [-0.61, 0.61]) g.add(part(guard, black, sx, 0.27, 0.78, 0, 0, Math.PI / 2));
  if (opts.electric) {
    // Battery pack under the bench, a glowing blue charging port with its flap, and blue accent stripes.
    g.add(part(new THREE.BoxGeometry(1.0, 0.16, 0.5), black, 0, 0.36, 0.7));
    const blue = '#3aaeff';
    deco.add(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 12), blue, 0.695, 0.72, 0.95, 0, 0, Math.PI / 2);
    deco.box(0.02, 0.13, 0.13, 0.71, 0.72, 1.05, '#d8dce2', 0, 0.6, 0);
    for (const sx of [-1, 1]) deco.box(0.012, 0.03, 0.7, sx * 0.69, 0.54, 0.83, blue);
    const stripe = Array.from({ length: 11 }, (_, i) => onApron(-0.5 + i * 0.1, 0.42, 0.004));
    deco.tube(stripe.map((p) => [p.x, p.y, p.z] as [number, number, number]), 0.013, blue, 0, 5);
  } else {
    // Spare-fuel style side box under the bench.
    g.add(part(new THREE.BoxGeometry(0.2, 0.14, 0.4), greenDark, 0.6, 0.29, 0.4));
  }

  // Paintwork, fringe, meter (and the wheels, unless they were built apart): one vertex-coloured mesh.
  g.add(part(deco.build(), new THREE.MeshLambertMaterial({ vertexColors: true }), 0, 0, 0));
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.receiveShadow = true;
  });
  // About forty parts become one mesh per material.
  return mergeByMaterial(g);
}
