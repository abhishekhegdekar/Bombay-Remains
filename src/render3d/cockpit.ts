import * as THREE from 'three';
import { GeoBuilder } from './geo';
import { VEHICLES, type VehicleId } from '../data/vehicles';
import { cockpitEye, seatKind } from './views';

/**
 * What the driver sees of their own ride in the cockpit view: dashboard and gauges, the steering
 * wheel (handlebars on autos and two-wheelers) with the driver's hands on it, A-pillars, roof
 * edge, mirrors and the bonnet in the ride's own paint.
 *
 * It replaces the outside of the ride while the cockpit view is on (the outside keeps casting its
 * shadow). Everything is built in the ride's own space round the driver's eye (see cockpitEye), so
 * it leans, pitches and bounces with the body. About 3–4k triangles, in four draws.
 */
export class Cockpit {
  readonly group = new THREE.Group();
  /** The wheel or handlebars, turned by `update`. */
  private readonly wheel = new THREE.Group();
  private needle: THREE.Mesh | null = null;
  private fuelNeedle: THREE.Mesh | null = null;
  readonly eye: THREE.Vector3;
  private readonly owned: THREE.BufferGeometry[] = [];
  private steerNow = 0;

  constructor(readonly id: VehicleId, paint: string | undefined, mats: { interior: THREE.Material; paint: THREE.Material; glow: THREE.Material }) {
    const def = VEHICLES[id];
    const body = paint ?? def.paint ?? '#18181b';
    this.eye = cockpitEye(id);
    const kind = seatKind(id);
    const inside = new GeoBuilder();
    const shell = new GeoBuilder();
    const glow = new GeoBuilder();
    const wheel = new GeoBuilder();
    const wasSoft = GeoBuilder.soft;
    const wasLow = GeoBuilder.lowDetail;
    GeoBuilder.soft = false;
    GeoBuilder.lowDetail = false;
    try {
      if (kind === 'auto') this.buildAuto(inside, shell, glow, wheel, body, id === 'eauto');
      else if (kind === 'bike') this.buildBike(inside, shell, glow, wheel, body, id);
      else this.buildCar(inside, shell, glow, wheel, body, id, kind === 'open');
    } finally {
      GeoBuilder.soft = wasSoft;
      GeoBuilder.lowDetail = wasLow;
    }
    const add = (b: GeoBuilder, mat: THREE.Material, parent: THREE.Object3D, shade = false): THREE.Mesh => {
      const g = b.build();
      this.owned.push(g);
      const m = new THREE.Mesh(g, mat);
      m.castShadow = false;
      // The cabin would sit in the roof's shadow all day and read as a black hole: only the bonnet
      // (outside the glass) takes the sun's shadows.
      m.receiveShadow = shade;
      // Never culled: the parts sit right at the eye, where a bounding sphere test misjudges them.
      m.frustumCulled = false;
      parent.add(m);
      return m;
    };
    add(inside, mats.interior, this.group);
    add(shell, mats.paint, this.group, true);
    add(glow, mats.glow, this.group);
    add(wheel, mats.interior, this.wheel);
    this.group.add(this.wheel);
    // Needles: the speedometer and the fuel gauge, in front of the driver on cars.
    if (kind === 'car' || kind === 'open') {
      const e = this.eye;
      const ng = new THREE.BoxGeometry(0.006, 0.055, 0.004).translate(0, 0.026, 0);
      this.owned.push(ng);
      const nm = new THREE.MeshBasicMaterial({ color: '#ff5a2a' });
      const n = new THREE.Mesh(ng, nm);
      n.position.set(e.x - 0.085, e.y - 0.27, e.z - 0.622);
      n.rotation.x = -0.42;
      n.frustumCulled = false;
      this.group.add(n);
      this.needle = n;
      const f = new THREE.Mesh(ng, nm);
      f.position.set(e.x + 0.085, e.y - 0.27, e.z - 0.622);
      f.rotation.x = -0.42;
      f.scale.setScalar(0.8);
      f.frustumCulled = false;
      this.group.add(f);
      this.fuelNeedle = f;
    }
  }

  /**
   * `steer` is the lane change under way (-1 left .. 1 right), `speedK` 0..1 of top speed,
   * `fuel` 0..1 (1 when the drive has no fuel), `dt` the frame time.
   */
  update(dt: number, steer: number, speedK: number, fuel: number): void {
    // The wheel turns quickly into a lane change and back; never more than about a third of a turn.
    const want = Math.max(-1, Math.min(1, steer)) * 0.75;
    this.steerNow += (want - this.steerNow) * Math.min(1, dt * 12);
    this.wheel.rotation.z = -this.steerNow * (seatKind(this.id) === 'car' || seatKind(this.id) === 'open' ? 1 : 0.35);
    if (this.needle) this.needle.rotation.z = 2.2 - Math.max(0, Math.min(1, speedK)) * 3.6;
    if (this.fuelNeedle) this.fuelNeedle.rotation.z = 1.2 - Math.max(0, Math.min(1, fuel)) * 2.4;
  }

  dispose(): void {
    for (const g of this.owned) g.dispose();
    (this.needle?.material as THREE.Material | undefined)?.dispose();
    this.group.removeFromParent();
  }

  /** Raj's (or the driver's) hands and forearms, reaching from below the view to two points. */
  private hands(b: GeoBuilder, l: THREE.Vector3, r: THREE.Vector3, sleeve: string): void {
    const skin = '#8a5a3c';
    for (const [p, side] of [[l, -1], [r, 1]] as Array<[THREE.Vector3, number]>) {
      // The forearm runs back and down towards the elbow, out of view below the eye.
      const elbow: [number, number, number] = [p.x + side * 0.16, p.y - 0.3, p.z + 0.34];
      b.tube([elbow, [p.x + side * 0.03, p.y - 0.06, p.z + 0.08]], 0.042, sleeve, 0.12, 8);
      b.tube([[p.x + side * 0.03, p.y - 0.06, p.z + 0.08], [p.x, p.y - 0.01, p.z + 0.015]], 0.033, skin, 0.12, 8);
      // A closed fist round the rim.
      b.ellipsoid(0.042, 0.05, 0.045, p.x, p.y, p.z, skin, 8);
      b.ellipsoid(0.02, 0.022, 0.03, p.x - side * 0.028, p.y + 0.02, p.z - 0.02, skin, 8);
    }
  }

  private buildCar(inside: GeoBuilder, shell: GeoBuilder, glow: GeoBuilder, wheel: GeoBuilder, body: string, id: VehicleId, open: boolean): void {
    const def = VEHICLES[id];
    const W = def.width;
    const L = def.length;
    const e = this.eye;
    const military = id === 'rig';
    const trim = military ? '#59604b' : id === 'cab' ? '#4a4038' : '#4a4c52';
    const dark = military ? '#363b2e' : '#2a2b2f';
    const dashTop = e.y - 0.3;
    const dashNear = e.z - 0.6;
    const wsBase = e.z - 1.1;
    // Dashboard: a long padded top, a lower panel, the instrument hood in front of the driver.
    inside.rbox(W - 0.14, 0.3, 0.52, 0, dashTop - 0.15, (dashNear + wsBase) / 2, trim, 0.06, 1);
    inside.rbox(W - 0.1, 0.05, 0.56, 0, dashTop - 0.01, (dashNear + wsBase) / 2 - 0.01, dark, 0.02, 1);
    inside.rbox(0.4, 0.09, 0.2, e.x, dashTop + 0.03, dashNear - 0.08, dark, 0.04, 2);
    // Air vents and the centre stack with a radio.
    for (const vx of [-W * 0.32, -0.12, 0.12, e.x + 0.3]) inside.rbox(0.12, 0.05, 0.02, vx, dashTop - 0.08, dashNear + 0.005, '#101113', 0.01, 1);
    inside.rbox(0.32, 0.34, 0.34, 0, dashTop - 0.33, dashNear + 0.02, trim, 0.05, 1);
    glow.box(0.18, 0.06, 0.01, 0, dashTop - 0.17, dashNear + 0.19, '#5fb8ff');
    // Gauges: two lit dials in the hood, facing the driver.
    for (const gx of [-0.085, 0.085]) {
      glow.add(new THREE.CylinderGeometry(0.056, 0.056, 0.006, 24), '#f4e9cf', e.x + gx, dashTop + 0.03, e.z - 0.625, Math.PI / 2 - 0.42, 0, 0);
      inside.add(new THREE.TorusGeometry(0.06, 0.008, 6, 24), '#b0b3b8', e.x + gx, dashTop + 0.03, e.z - 0.621, -0.42, 0, 0);
    }
    // Glove box line and a sticker of a god on the dash, as in every Indian car.
    inside.box(0.36, 0.006, 0.01, -W * 0.28, dashTop - 0.19, dashNear + 0.006, '#141518');
    inside.rbox(0.03, 0.04, 0.02, -0.08, dashTop + 0.02, wsBase + 0.22, '#e8962a', 0.008, 1);
    inside.ellipsoid(0.016, 0.016, 0.014, -0.08, dashTop + 0.05, wsBase + 0.22, '#f0b040', 8);
    // A phone in a dash mount, showing the route north (Raj's map since the alert).
    inside.rbox(0.1, 0.17, 0.014, e.x - 0.36, dashTop + 0.1, dashNear - 0.12, '#141416', 0.012, 1, -0.25, 0.3, 0);
    inside.tube([[e.x - 0.36, dashTop + 0.02, dashNear - 0.14], [e.x - 0.36, dashTop - 0.01, dashNear - 0.2]], 0.01, '#141416', 0.05, 6);
    glow.box(0.085, 0.15, 0.002, e.x - 0.358, dashTop + 0.1, dashNear - 0.112, '#3f8f6a', -0.25, 0.3, 0);
    glow.box(0.012, 0.11, 0.003, e.x - 0.352, dashTop + 0.1, dashNear - 0.11, '#ffd24a', -0.25, 0.3, 0.3);
    // The cowl under the windscreen, and the bonnet in the ride's paint.
    inside.box(W - 0.06, 0.05, 0.12, 0, dashTop - 0.04, wsBase - 0.02, '#0d0e10');
    const nose = -L / 2 + 0.1;
    const hoodLen = Math.max(0.3, wsBase - 0.06 - nose);
    const slope = id === 'hatch' || id === 'cab' ? 0.2 : 0.07;
    const hoodY = dashTop - 0.01;
    const tilt = Math.atan(slope);
    const hz = wsBase - 0.06 - hoodLen / 2;
    shell.rbox(W - 0.1, 0.16, hoodLen, 0, hoodY - 0.08 - (hoodLen / 2) * slope, hz, body, 0.07, 2, tilt, 0, 0);
    // Two soft creases along the bonnet catch the light and show speed.
    const crease = new THREE.Color(body).offsetHSL(0, 0, 0.06).getStyle();
    for (const cx of [-W * 0.22, W * 0.22]) shell.box(0.05, 0.012, hoodLen * 0.9, cx, hoodY + 0.003 - (hoodLen / 2) * slope, hz, crease, tilt, 0, 0);
    if (military) {
      // A matte anti-glare strip and two bonnet latches on the officer's SUV.
      shell.box(0.42, 0.014, hoodLen * 0.92, 0, hoodY + 0.006 - (hoodLen / 2) * slope, hz, '#2d3226', tilt, 0, 0);
      for (const lx of [-W * 0.4, W * 0.4]) shell.box(0.08, 0.03, 0.05, lx, hoodY + 0.01 - hoodLen * 0.85 * slope, nose + hoodLen * 0.15, '#1b1d18');
    }
    // Door tops (beltline) at either side.
    for (const s of [-1, 1]) inside.rbox(0.09, 0.08, 1.0, s * (W / 2 - 0.05), dashTop - 0.06, e.z - 0.2, trim, 0.03, 1);
    // Side mirrors on the doors, body coloured, with dark glass facing in.
    for (const s of [-1, 1]) {
      shell.rbox(0.2, 0.13, 0.08, s * (W / 2 + 0.1), e.y - 0.17, wsBase + 0.32, body, 0.04, 1);
      inside.tube([[s * (W / 2 - 0.02), e.y - 0.25, wsBase + 0.36], [s * (W / 2 + 0.04), e.y - 0.2, wsBase + 0.33]], 0.015, dark, 0.05, 6);
      inside.box(0.17, 0.1, 0.005, s * (W / 2 + 0.1), e.y - 0.17, wsBase + 0.365, '#7d90a2');
    }
    if (open) {
      // The open jeep: an upright windscreen frame and no roof.
      inside.tube([[-W / 2 + 0.1, dashTop, wsBase], [-W / 2 + 0.1, e.y + 0.24, wsBase - 0.08], [W / 2 - 0.1, e.y + 0.24, wsBase - 0.08], [W / 2 - 0.1, dashTop, wsBase]], 0.03, dark, 0.04, 8);
    } else {
      // A-pillars, the roof's front edge with the headliner, and the rear-view mirror.
      for (const s of [-1, 1]) inside.tube([[s * (W / 2 - 0.1), dashTop - 0.02, wsBase + 0.02], [s * (W / 2 - 0.15), e.y + 0.3, e.z - 0.42]], 0.036, trim, 0.1, 8);
      inside.box(W - 0.18, 0.06, 0.8, 0, e.y + 0.3, e.z - 0.05, military ? '#5a5f4c' : '#cfc8ba');
      inside.box(W - 0.2, 0.08, 0.06, 0, e.y + 0.27, e.z - 0.43, trim);
      inside.box(0.02, 0.08, 0.02, 0, e.y + 0.21, e.z - 0.5, dark);
      inside.rbox(0.26, 0.075, 0.03, 0, e.y + 0.16, e.z - 0.51, dark, 0.02, 1);
      inside.box(0.23, 0.055, 0.004, 0, e.y + 0.16, e.z - 0.493, '#7d90a2');
      // A string of rudraksha beads and a marigold hanging from the mirror.
      for (let i = 0; i < 6; i++) inside.ellipsoid(0.009, 0.009, 0.009, -0.02 + (i % 2) * 0.006, e.y + 0.11 - i * 0.022, e.z - 0.5, '#6a3a1e', 6);
      inside.ellipsoid(0.022, 0.018, 0.022, -0.017, e.y - 0.025, e.z - 0.5, '#f29a18', 8);
      // Sun visors folded up against the roof.
      for (const s of [-1, 1]) inside.rbox(0.36, 0.02, 0.17, s * W * 0.24, e.y + 0.26, e.z - 0.33, military ? '#4c5240' : '#bdb5a5', 0.01, 1);
    }
    // The steering wheel: a rim, a hub and three spokes, its face tilted up towards the driver.
    this.wheel.position.set(e.x, e.y - 0.36, e.z - 0.47);
    this.wheel.rotation.x = -0.6;
    wheel.add(new THREE.TorusGeometry(0.185, 0.022, 8, 30), '#18181a', 0, 0, 0);
    wheel.add(new THREE.CylinderGeometry(0.06, 0.07, 0.05, 16), '#202024', 0, 0, -0.02, Math.PI / 2, 0, 0);
    for (const a of [0, Math.PI, -Math.PI / 2]) wheel.box(0.13, 0.034, 0.02, Math.cos(a) * 0.115, Math.sin(a) * 0.115, -0.01, '#222226', 0, 0, a);
    wheel.add(new THREE.CylinderGeometry(0.028, 0.028, 0.01, 12), military ? '#c9b46a' : '#9aa0a8', 0, 0, 0.012, Math.PI / 2, 0, 0);
    // The steering column under the wheel.
    inside.tube([[e.x, e.y - 0.37, e.z - 0.5], [e.x, e.y - 0.5, e.z - 0.72]], 0.035, dark, 0.1, 8);
    this.hands(wheel, new THREE.Vector3(-0.15, 0.09, 0.02), new THREE.Vector3(0.15, 0.09, 0.02), military ? '#2f5f9e' : '#3b4a5c');
  }

  private buildAuto(inside: GeoBuilder, shell: GeoBuilder, glow: GeoBuilder, wheel: GeoBuilder, body: string, electric: boolean): void {
    const e = this.eye;
    const roof = electric ? '#ecebe4' : '#1a1a1a';
    const canopy = electric ? '#d8d6cc' : '#151515';
    // The front cowl: a curved metal panel in the auto's colour that narrows to the nose, with the
    // meter in the middle and the windscreen frame rising from it.
    const top = e.y - 0.3;
    shell.rbox(1.0, 0.36, 0.3, 0, top - 0.18, e.z - 0.62, body, 0.12, 3);
    shell.rbox(0.62, 0.5, 0.42, 0, top - 0.32, e.z - 0.92, body, 0.18, 3);
    inside.rbox(0.9, 0.05, 0.08, 0, top + 0.01, e.z - 0.5, '#202020', 0.02, 1);
    inside.rbox(0.2, 0.1, 0.07, 0, top + 0.03, e.z - 0.56, '#1d1d1f', 0.03, 2, -0.5, 0, 0);
    glow.add(new THREE.CylinderGeometry(0.04, 0.04, 0.008, 20), '#c9b88a', -0.04, top + 0.045, e.z - 0.53, Math.PI / 2 - 0.5, 0, 0);
    glow.box(0.05, 0.022, 0.008, 0.05, top + 0.045, e.z - 0.53, '#6fd08a', -0.5, 0, 0);
    inside.add(new THREE.TorusGeometry(0.043, 0.007, 6, 20), '#c0c4ca', -0.04, top + 0.045, e.z - 0.526, -0.5, 0, 0);
    // Windscreen frame and canopy: the black roof edge overhead and the side poles.
    for (const s of [-1, 1]) {
      inside.tube([[s * 0.47, top, e.z - 0.62], [s * 0.6, e.y + 0.3, e.z - 0.55]], 0.025, '#2a2a2a', 0.1, 8);
      inside.tube([[s * 0.66, e.y - 0.55, e.z - 0.42], [s * 0.66, e.y + 0.32, e.z - 0.35]], 0.02, '#d8b430', 0.1, 8);
    }
    inside.tube([[-0.6, e.y + 0.3, e.z - 0.55], [0.6, e.y + 0.3, e.z - 0.55]], 0.025, '#2a2a2a', 0.1, 8);
    inside.box(1.34, 0.04, 1.4, 0, e.y + 0.36, e.z + 0.15, canopy);
    shell.box(1.38, 0.05, 0.1, 0, e.y + 0.34, e.z - 0.58, roof);
    // A fringe of tassels along the canopy edge, and a small god on the meter hood.
    for (let i = 0; i < 9; i++) inside.box(0.04, 0.07, 0.01, -0.5 + i * 0.125, e.y + 0.28, e.z - 0.6, i % 2 ? '#d23a2a' : '#f0b62a');
    inside.rbox(0.026, 0.035, 0.018, 0.17, top + 0.05, e.z - 0.6, '#e8962a', 0.006, 1);
    inside.ellipsoid(0.014, 0.014, 0.012, 0.17, top + 0.075, e.z - 0.6, '#f0b040', 8);
    // Handlebars with rubber grips, brake lever and the hands on them.
    this.wheel.position.set(0, e.y - 0.27, e.z - 0.5);
    wheel.tube([[-0.36, 0.02, 0.06], [-0.2, 0, 0], [0.2, 0, 0], [0.36, 0.02, 0.06]], 0.016, '#9ea3aa', 0.2, 8);
    for (const s of [-1, 1]) wheel.add(new THREE.CylinderGeometry(0.022, 0.022, 0.11, 10), '#141414', s * 0.32, 0.016, 0.045, 0, 0, Math.PI / 2 - s * 0.2);
    wheel.box(0.12, 0.01, 0.015, 0.27, 0.035, 0.0, '#555a60', 0, -0.25, 0);
    wheel.cylinder(0.025, 0.3, 0, -0.15, -0.04, '#2a2a2a');
    this.hands(wheel, new THREE.Vector3(-0.32, 0.03, 0.05), new THREE.Vector3(0.32, 0.03, 0.05), '#6a5c4a');
  }

  private buildBike(inside: GeoBuilder, shell: GeoBuilder, glow: GeoBuilder, wheel: GeoBuilder, body: string, id: VehicleId): void {
    const e = this.eye;
    const scooter = id === 'scooter';
    // The tank (or the scooter's front apron), in the bike's paint.
    if (scooter) shell.rbox(0.48, 0.5, 0.18, 0, e.y - 0.82, e.z - 0.6, body, 0.12, 3);
    else shell.ellipsoid(0.17, 0.12, 0.3, 0, e.y - 0.66, e.z - 0.3, body, 16);
    // Instrument cluster with a lit speedometer, and the headlamp shell below it.
    inside.rbox(0.22, 0.1, 0.1, 0, e.y - 0.36, e.z - 0.66, '#1a1a1c', 0.03, 2);
    glow.add(new THREE.CylinderGeometry(0.045, 0.045, 0.006, 20), '#f2e6c4', -0.04, e.y - 0.32, e.z - 0.63, Math.PI / 2 - 0.6, 0, 0);
    glow.box(0.06, 0.03, 0.006, 0.055, e.y - 0.33, e.z - 0.63, '#7fe08a', -0.6, 0, 0);
    shell.ellipsoid(0.13, 0.12, 0.1, 0, e.y - 0.48, e.z - 0.76, scooter ? body : '#1d1d20', 14);
    // Forks down to the front wheel.
    for (const s of [-1, 1]) inside.tube([[s * 0.1, e.y - 0.4, e.z - 0.66], [s * 0.1, e.y - 1.1, e.z - 0.98]], 0.022, '#b9bdc2', 0.05, 8);
    // Handlebars, grips, mirrors on stalks and the hands.
    this.wheel.position.set(0, e.y - 0.31, e.z - 0.56);
    wheel.tube([[-0.34, 0.04, 0.05], [-0.16, 0, 0], [0.16, 0, 0], [0.34, 0.04, 0.05]], 0.014, '#2a2a2c', 0.2, 8);
    for (const s of [-1, 1]) {
      wheel.add(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 10), '#121212', s * 0.3, 0.035, 0.04, 0, 0, Math.PI / 2 - s * 0.25);
      wheel.tube([[s * 0.2, 0.02, 0], [s * 0.26, 0.24, -0.04]], 0.007, '#2a2a2c', 0.05, 6);
      wheel.rbox(0.1, 0.07, 0.02, s * 0.27, 0.27, -0.045, '#1a1a1c', 0.02, 1);
      wheel.box(0.085, 0.055, 0.004, s * 0.27, 0.27, -0.033, '#5d6b7a');
    }
    this.hands(wheel, new THREE.Vector3(-0.3, 0.05, 0.05), new THREE.Vector3(0.3, 0.05, 0.05), '#3a3f4a');
    void inside;
  }
}
