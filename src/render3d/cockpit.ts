import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeoBuilder } from './geo';
import { VEHICLES, type VehicleId } from '../data/vehicles';
import { cockpitEye, seatKind } from './views';
import { barHolds, DriverArms, MAX_TURN, wheelHolds, type Hold } from './driverArms';
import { DashScreen, DIALS, NO_INFO, screenPlane, type DashInfo, type Region } from './dashScreen';
import { hull } from './loft';
import { LOOKS } from './familyLooks';
import { type Look } from './rig';

/** A stretch of moulded trim: a side profile swept across the car. */
type Profile = ReadonlyArray<readonly [z: number, y: number]>;

/** The dials' panel, metres, and how far it leans back. */
const DIAL_W = 0.31;
const DIAL_H = 0.124;
const DIAL_TILT = -0.42;
/** The phone, metres. */
const PHONE_W = 0.112;
const PHONE_H = 0.199;

/**
 * What the driver sees of their own ride in the cockpit view: a padded dashboard with dials that
 * read true, vents, a radio and a glovebox; the wheel (handlebars on autos and two-wheelers) with the
 * driver's hands on it (driverArms.ts); a phone in a mount with the next checkpoint and the ride's
 * condition (dashScreen.ts); pillars, mirrors and the bonnet in the ride's own paint.
 *
 * It replaces the outside of the ride while the cockpit view is on (the outside keeps casting its
 * shadow). Everything is built in the ride's own space round the driver's eye (see cockpitEye), so
 * it leans, pitches and bounces with the body.
 */
export type ScreenShape = 'wide' | 'square' | 'tall';

/** Which of the three dash layouts suits a screen of this aspect (width over height). */
export const screenShape = (aspect: number): ScreenShape => (aspect < 0.85 ? 'tall' : aspect < 1.5 ? 'square' : 'wide');

export class Cockpit {
  readonly group = new THREE.Group();
  /** The wheel or handlebars, turned by `update`. */
  private readonly wheel = new THREE.Group();
  /** Where the hands go on the wheel, set by the build below. */
  private holds: { l: Hold; r: Hold } | null = null;
  private readonly arms: DriverArms | null = null;
  private needle: THREE.Mesh | null = null;
  private fuelNeedle: THREE.Mesh | null = null;
  /** Everything drawn: dials, phone, radio, mirrors. */
  readonly screen = new DashScreen();
  private readonly screens: THREE.BufferGeometry[] = [];
  /** What hangs from the mirror, swinging with the ride. */
  private charm: THREE.Group | null = null;
  private swing = 0;
  private swingV = 0;
  readonly eye: THREE.Vector3;
  private readonly owned: THREE.BufferGeometry[] = [];
  private steerNow = 0;

  constructor(readonly id: VehicleId, paint: string | undefined, mats: { interior: THREE.Material; paint: THREE.Material; glow?: THREE.Material; person?: THREE.Material }, readonly shape: ScreenShape = 'wide') {
    const def = VEHICLES[id];
    const body = paint ?? def.paint ?? '#18181b';
    this.eye = cockpitEye(id);
    const kind = seatKind(id);
    const inside = new GeoBuilder();
    const shell = new GeoBuilder();
    const wheel = new GeoBuilder();
    const charm = new GeoBuilder();
    const wasSoft = GeoBuilder.soft;
    const wasLow = GeoBuilder.lowDetail;
    GeoBuilder.soft = false;
    GeoBuilder.lowDetail = false;
    try {
      if (kind === 'auto') this.buildAuto(inside, shell, wheel, body, id === 'eauto');
      else if (kind === 'bike') this.buildBike(inside, shell, wheel, body, id);
      else this.buildCar(inside, shell, wheel, charm, body, id, kind === 'open');
    } finally {
      GeoBuilder.soft = wasSoft;
      GeoBuilder.lowDetail = wasLow;
    }
    const mesh = (g: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, shade = false): THREE.Mesh => {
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
    mesh(inside.build(), mats.interior, this.group);
    mesh(shell.build(), mats.paint, this.group, true);
    mesh(wheel.build(), mats.interior, this.wheel);
    this.group.add(this.wheel);
    const shown = mergeGeometries(this.screens)!;
    for (const g of this.screens) g.dispose();
    mesh(shown, this.screen.material, this.group);
    if (this.charm) {
      mesh(charm.build(), mats.interior, this.charm);
      this.group.add(this.charm);
    }
    if (this.holds && mats.person) {
      this.arms = new DriverArms(driverLook(id), mats.interior, this.eye, this.wheel, this.holds);
      this.group.add(this.arms.root);
      this.arms.update();
    }
  }

  /**
   * `steer` is the lane change under way (-1 left .. 1 right), `info` what the dials and the phone
   * say, `dt` the frame time.
   */
  update(dt: number, steer: number, info: DashInfo = NO_INFO): void {
    // The wheel turns quickly into a lane change and back; never more than about a third of a turn.
    const want = Math.max(-1, Math.min(1, steer)) * MAX_TURN;
    const was = this.steerNow;
    this.steerNow += (want - this.steerNow) * Math.min(1, dt * 12);
    this.wheel.rotation.z = -this.steerNow * (seatKind(this.id) === 'car' || seatKind(this.id) === 'open' ? 1 : 0.35);
    this.arms?.update();
    if (this.needle) {
      const top = Math.ceil(info.topSpeed / 20) * 20;
      const { from, to } = DIALS.speed;
      // Alive: the needle trembles a hair with the engine.
      const k = Math.max(0, Math.min(1, info.speed / top)) + (info.speed > 2 ? Math.sin(performance.now() * 0.045) * 0.0025 : 0);
      this.needle.rotation.z += (from + (to - from) * k - this.needle.rotation.z) * Math.min(1, dt * 9);
    }
    if (this.fuelNeedle) {
      const { from, to } = DIALS.fuel;
      this.fuelNeedle.rotation.z = from + (to - from) * Math.max(0, Math.min(1, info.fuel ?? 1));
    }
    if (this.charm && dt > 0) {
      // A damped pendulum, thrown by the steering.
      const h = Math.min(dt, 0.05);
      this.swingV += (-(this.swing * 42) - this.swingV * 1.6 + ((this.steerNow - was) / h) * 0.9) * h;
      this.swing = Math.max(-0.6, Math.min(0.6, this.swing + this.swingV * h));
      this.charm.rotation.z = this.swing;
    }
    this.screen.update(dt, info);
  }

  /** How far each hand is from its place on the wheel (for tests). */
  get handMisses(): number[] {
    return this.arms?.misses() ?? [];
  }

  dispose(): void {
    this.arms?.dispose();
    this.screen.dispose();
    for (const g of this.owned) g.dispose();
    (this.needle?.material as THREE.Material | undefined)?.dispose();
    this.group.removeFromParent();
  }

  /** Puts a drawn picture on the dash. */
  private show(region: Region, w: number, h: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, round = 0): void {
    const g = screenPlane(region, w, h, round);
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)));
    this.screens.push(g.index ? g.toNonIndexed() : g);
  }

  /** A phone in a clamp, its screen facing the driver; `foot` is where its arm is fixed. */
  private phone(b: GeoBuilder, x: number, y: number, z: number, rx: number, ry: number, foot: [number, number, number], k = 1): void {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')), new THREE.Vector3(k, k, k));
    const p = new GeoBuilder();
    p.rbox(PHONE_W + 0.01, PHONE_H + 0.012, 0.011, 0, 0, -0.0062, '#16181c', 0.005, 1);
    p.rbox(PHONE_W + 0.013, PHONE_H * 0.7, 0.006, 0, 0, -0.0075, '#8f979f', 0.003, 1);
    // The clamp: two padded jaws and a back plate on a ball joint.
    for (const s of [-1, 1]) p.rbox(0.012, 0.05, 0.022, s * (PHONE_W / 2 + 0.011), -0.01, -0.006, '#23262b', 0.005, 1);
    p.rbox(PHONE_W + 0.02, 0.034, 0.01, 0, -0.01, -0.018, '#23262b', 0.004, 1);
    p.add(new THREE.SphereGeometry(0.012, 12, 8), '#30343a', 0, -0.01, -0.03);
    const g = p.build();
    b.addBuilt(g, m);
    g.dispose();
    const joint = new THREE.Vector3(0, -0.01, -0.03).applyMatrix4(m);
    b.tube([[joint.x, joint.y, joint.z], [(joint.x + foot[0]) / 2, Math.min(joint.y, foot[1]) + 0.012, (joint.z + foot[2]) / 2 - 0.01], foot], 0.006, '#23262b', 0.03, 7);
    b.add(new THREE.CylinderGeometry(0.02, 0.026, 0.012, 16), '#23262b', foot[0], foot[1], foot[2]);
    const at = new THREE.Vector3(0, 0, 0.0004).applyMatrix4(m);
    this.show('phone', PHONE_W * k, PHONE_H * k, at.x, at.y, at.z, rx, ry, 0, 0.1);
  }

  private buildCar(inside: GeoBuilder, shell: GeoBuilder, wheel: GeoBuilder, charm: GeoBuilder, body: string, id: VehicleId, open: boolean): void {
    const def = VEHICLES[id];
    const W = def.width;
    const L = def.length;
    const e = this.eye;
    const military = id === 'rig';
    // The cabin's colours: a soft-touch top, a lighter lower half, and a strip of wood or metal between.
    const [pad, trim, band, light] = military ? ['#4d5344', '#7d8168', '#a89a72', '#8d9078']
      : id === 'cab' ? ['#4a3a30', '#a58a6a', '#6d3f24', '#c2ab8a']
      : id === 'jeep' ? ['#4b5038', '#6c7350', '#9aa0a0', '#7c8360']
      : id === 'van' ? ['#4a4d53', '#8b8e92', '#5f646b', '#a5a8ab']
      : ['#43464d', '#9a948a', '#b4bac1', '#b5aea2'];
    const black = '#1f2125';
    const hw = W / 2 - 0.06;
    const top = e.y - 0.3;
    const near = e.z - 0.62;
    const ws = e.z - 1.1;
    // The pad swells over the driver's dials; everything along the dash follows this.
    const swell = (x: number): number => 0.018 * Math.exp(-(((x - e.x) / 0.26) ** 2)) - 0.02 * (x / hw) ** 4;
    const sweep = (profile: Profile, colour: string): void => inside.add(sweepAcross(profile, hw, swell), colour, 0, 0, 0);
    sweep([[ws - 0.04, top - 0.03], [ws + 0.06, top - 0.008], [(ws + near) / 2, top + 0.004], [near - 0.05, top], [near - 0.012, top - 0.008], [near + 0.006, top - 0.026], [near + 0.004, top - 0.045], [near - 0.02, top - 0.054]], pad);
    sweep([[near - 0.016, top - 0.05], [near - 0.008, top - 0.056], [near - 0.008, top - 0.076], [near - 0.018, top - 0.082]], band);
    sweep([[near - 0.02, top - 0.08], [near + 0.006, top - 0.092], [near + 0.02, top - 0.13], [near + 0.022, top - 0.2], [near - 0.01, top - 0.27], [near - 0.1, top - 0.33]], trim);
    // Stitching along the pad's edge.
    for (let x = -hw + 0.06; x < hw - 0.04; x += 0.045) inside.box(0.022, 0.0022, 0.0022, x, top - 0.0065 + swell(x), near - 0.013, light, 0, 0, 0);
    // Air vents: a dark mouth, slats, a chrome ring and a thumb wheel.
    for (const [vx, vw] of [[-hw + 0.13, 0.14], [0.02, 0.13], [e.x + (hw - e.x) * 0.72, 0.1]] as const) {
      const y = top - 0.125;
      const z = near + 0.02;
      inside.rbox(vw + 0.016, 0.07, 0.014, vx, y, z, band, 0.012, 1);
      inside.rbox(vw, 0.056, 0.012, vx, y, z + 0.004, '#0b0c0e', 0.01, 1);
      for (let i = 0; i < 4; i++) inside.rbox(vw - 0.012, 0.004, 0.012, vx, y - 0.019 + i * 0.0127, z + 0.009, '#3a3e45', 0.0018, 1, 0.5);
      inside.rbox(0.008, 0.02, 0.008, vx + vw * 0.18, y, z + 0.015, '#c9ced4', 0.003, 1);
    }
    // The centre stack: a radio with its display, two knobs and a row of keys, then the heater dials.
    const cx = (e.x - 0.42) * 0.5 - 0.02;
    const cz = near + 0.03;
    inside.rbox(0.25, 0.085, 0.02, cx, top - 0.215, cz, black, 0.01, 1);
    this.show('radio', 0.13, 0.0325, cx, top - 0.2, cz + 0.0108);
    for (const s of [-1, 1]) {
      inside.add(new THREE.CylinderGeometry(0.0125, 0.0135, 0.014, 20), '#c2c7ce', cx + s * 0.095, top - 0.206, cz + 0.016, Math.PI / 2, 0, 0);
      inside.box(0.002, 0.009, 0.002, cx + s * 0.095, top - 0.201, cz + 0.0235, '#23262b');
    }
    for (let i = 0; i < 6; i++) inside.rbox(0.02, 0.01, 0.006, cx - 0.065 + i * 0.026, top - 0.24, cz + 0.011, '#4b5058', 0.002, 1);
    inside.rbox(0.028, 0.016, 0.006, cx, top - 0.115, near + 0.022, '#c8281f', 0.004, 1);
    for (let i = -1; i <= 1; i++) {
      inside.add(new THREE.CylinderGeometry(0.02, 0.022, 0.014, 20), black, cx + i * 0.066, top - 0.29, near + 0.012, Math.PI / 2 - 0.4, 0, 0);
      inside.box(0.003, 0.016, 0.003, cx + i * 0.066, top - 0.286, near + 0.021, '#e8ecef', -0.4, 0, i * 0.5);
    }
    // Glovebox: a lid with a shadow gap and a latch.
    const gx = -hw + 0.3;
    inside.rbox(0.42, 0.13, 0.012, gx, top - 0.215, near + 0.018, shade(trim, 0.55), 0.016, 1, 0.05);
    inside.rbox(0.41, 0.12, 0.014, gx, top - 0.215, near + 0.0205, shade(trim, 1.04), 0.014, 1, 0.05);
    inside.rbox(0.06, 0.016, 0.01, gx, top - 0.172, near + 0.029, '#b9bec5', 0.005, 1);
    // The dials in their hood, square on to the driver.
    const dy = e.y - 0.318;
    const dz = e.z - 0.588;
    inside.rbox(DIAL_W + 0.05, DIAL_H + 0.05, 0.05, e.x, dy - 0.006, dz - 0.03, black, 0.024, 2, DIAL_TILT);
    this.show('dials', DIAL_W, DIAL_H, e.x, dy, dz, DIAL_TILT, 0, 0, 0.35);
    inside.add(hoodArc(DIAL_W / 2 + 0.03, DIAL_H / 2 + 0.018, 0.1), pad, e.x, dy, dz - 0.03, DIAL_TILT * 0.4, 0, 0);
    this.dialNeedles(e.x, dy, dz, DIAL_W, DIAL_H, DIAL_TILT);
    // A small brass Ganesha on the dash, as in every Indian car, with a flower beside him.
    this.idol(inside, -0.03, top + 0.004, ws + 0.3, 1);
    // The phone, within reach of the left hand. A tall screen sees little to the sides, so there it
    // stands on the dash just left of the wheel; on a squarer one it sits clear of the touch buttons.
    if (this.shape === 'tall') this.phone(inside, e.x - 0.135, top + 0.088, near - 0.03, -0.3, 0.2, [e.x - 0.15, top + 0.01, near - 0.12], 0.86);
    else if (this.shape === 'square') this.phone(inside, e.x - 0.335, top + 0.088, near + 0.02, -0.24, 0.46, [e.x - 0.36, top + 0.008, near - 0.1]);
    else this.phone(inside, e.x - 0.372, top + 0.05, near + 0.045, -0.2, 0.5, [e.x - 0.4, top + 0.006, near - 0.09]);
    // The cowl under the windscreen, its wipers at rest.
    inside.rbox(W - 0.08, 0.04, 0.12, 0, top - 0.045, ws - 0.05, '#17191c', 0.015, 1);
    for (const s of [-0.55, 0.12]) {
      inside.tube([[s * W * 0.5, top - 0.02, ws - 0.09], [s * W * 0.5 + 0.5, top + 0.012, ws - 0.075]], 0.006, '#15171a', 0, 6);
      inside.rbox(0.46, 0.008, 0.006, s * W * 0.5 + 0.3, top + 0.008, ws - 0.064, '#0c0d0f', 0.002, 1, 0, 0, 0.06);
    }
    this.bonnet(shell, inside, body, W, top - 0.012, ws - 0.1, -L / 2 + 0.12, id);
    // Doors: a sill with a grab handle, and the window's rubber.
    for (const s of [-1, 1]) {
      inside.add(hull([[e.z - 0.95, 0.03, top - 0.2, top - 0.06], [e.z - 0.6, 0.05, top - 0.32, top - 0.035], [e.z - 0.1, 0.055, top - 0.36, top - 0.03], [e.z + 0.4, 0.05, top - 0.36, top - 0.03]], 5, 12, 2), trim, s * (W / 2 - 0.05), 0, 0);
      inside.tube([[s * (W / 2 - 0.05), top - 0.028, e.z - 0.98], [s * (W / 2 - 0.05), top - 0.022, e.z + 0.3]], 0.009, '#15171a', 0, 6);
      inside.tube([[s * (W / 2 - 0.1), top - 0.08, e.z - 0.5], [s * (W / 2 - 0.14), top - 0.075, e.z - 0.46], [s * (W / 2 - 0.14), top - 0.075, e.z - 0.24], [s * (W / 2 - 0.1), top - 0.08, e.z - 0.2]], 0.011, black, 0.03, 7);
      // Door mirrors: a body-coloured shell round a real glass.
      const mx = s * (W / 2 + 0.13);
      const my = e.y - 0.17;
      const mz = ws + 0.34;
      shell.add(hull([[-0.1, 0.05, -0.04, 0.045], [-0.05, 0.1, -0.066, 0.07], [0, 0.108, -0.072, 0.076], [0.012, 0.106, -0.07, 0.074]], 4, 18, 3), body, mx, my, mz);
      inside.rbox(0.196, 0.128, 0.008, mx, my + 0.002, mz + 0.011, black, 0.03, 1, 0, -s * 0.1);
      this.show('mirror', 0.18, 0.112, mx, my + 0.002, mz + 0.0165, 0, -s * 0.1, 0, 0.45);
      // The arm: a moulded foot bolted to the top of the door, a stout neck, and into the shell.
      const footX = s * (W / 2 - 0.045);
      inside.add(hull([[-0.12, 0.012, -0.03, 0.004], [-0.08, 0.034, -0.03, 0.026], [0.0, 0.04, -0.03, 0.034], [0.07, 0.03, -0.03, 0.02], [0.1, 0.01, -0.03, 0.002]], 3, 14, 3), black, footX, top - 0.034, mz);
      inside.tube([[footX, top - 0.03, mz - 0.03], [footX + s * 0.04, my - 0.07, mz - 0.04], [mx - s * 0.02, my - 0.02, mz - 0.045]], 0.024, black, 0.05, 10);
    }
    if (open) {
      // The open jeep: an upright windscreen frame and no roof.
      inside.tube([[-W / 2 + 0.1, top - 0.02, ws], [-W / 2 + 0.1, e.y + 0.24, ws - 0.08], [W / 2 - 0.1, e.y + 0.24, ws - 0.08], [W / 2 - 0.1, top - 0.02, ws]], 0.026, shade(body, 0.8), 0.05, 10);
    } else {
      // Pillars, padded and fatter at the foot; the headliner; visors; the mirror and what hangs off it.
      const liner = military ? '#8a8c74' : '#d8d1c2';
      for (const s of [-1, 1]) inside.tube([[s * (W / 2 - 0.085), top - 0.1, ws - 0.01], [s * (W / 2 - 0.115), e.y - 0.02, (ws + e.z - 0.42) / 2 - 0.02], [s * (W / 2 - 0.16), e.y + 0.31, e.z - 0.42]], 0.031, light, 0.2, 10);
      inside.rbox(W - 0.18, 0.06, 0.86, 0, e.y + 0.315, e.z - 0.02, liner, 0.028, 1);
      for (const s of [-1, 1]) {
        inside.rbox(0.38, 0.018, 0.16, s * W * 0.23, e.y + 0.275, e.z - 0.35, shade(liner, 0.94), 0.009, 1, 0.12);
        inside.box(0.12, 0.002, 0.05, s * W * 0.23, e.y + 0.2645, e.z - 0.345, '#4a4d52', 0.12);
      }
      inside.tube([[0, e.y + 0.29, e.z - 0.47], [0, e.y + 0.2, e.z - 0.54]], 0.009, black, 0, 8);
      inside.rbox(0.27, 0.082, 0.024, 0, e.y + 0.165, e.z - 0.545, black, 0.022, 2, 0.1, 0.28);
      this.show('mirror', 0.252, 0.064, 0.0038, e.y + 0.1645, e.z - 0.532, 0.1, 0.28, 0, 0.5);
      // Rudraksha beads, a tassel and a marigold on a thread.
      this.charm = new THREE.Group();
      this.charm.position.set(-0.01, e.y + 0.125, e.z - 0.55);
      charm.tube([[0, 0, 0], [0, -0.13, 0]], 0.0012, '#7a1f16', 0, 4);
      for (let i = 0; i < 9; i++) charm.add(new THREE.SphereGeometry(0.0056, 6, 4), i % 3 === 2 ? '#c99a3a' : '#6a3a1e', 0, -0.022 - i * 0.0105, 0);
      for (let i = 0; i < 10; i++) charm.add(new THREE.SphereGeometry(0.0062, 5, 4), i % 2 ? '#f7a81c' : '#ef8a12', Math.cos(i * 2.4) * 0.008, -0.128 + Math.sin(i * 1.7) * 0.006, Math.sin(i * 2.4) * 0.008);
      for (let i = 0; i < 5; i++) charm.tube([[(i - 2) * 0.0012, -0.135, 0], [(i - 2) * 0.003, -0.168, 0]], 0.001, '#b3261c', 0, 4);
    }
    // The wheel: a leather rim with finger bumps and stitching, three spokes, a padded boss with keys.
    this.wheel.position.set(e.x, e.y - 0.375, e.z - 0.47);
    this.wheel.rotation.x = -0.6;
    const rim = military ? '#6a5340' : id === 'cab' ? '#4a3a33' : '#4a4e56';
    const R = 0.185;
    wheel.add(new THREE.TorusGeometry(R, 0.0155, 9, 44), rim, 0, 0, 0);
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      wheel.box(0.0022, 0.0095, 0.002, Math.cos(a) * (R - 0.0118), Math.sin(a) * (R - 0.0118), 0.0105, military ? '#c9b48c' : '#8d939b', 0, 0, a + 0.35);
    }
    for (const a of [0.06, Math.PI - 0.06, -Math.PI / 2]) {
      const down = a < 0;
      for (const o of down ? [-0.028, 0.028] : [0]) {
        const g = new THREE.CapsuleGeometry(down ? 0.0085 : 0.013, 0.1, 4, 10).rotateZ(Math.PI / 2).scale(1, 1, 0.55);
        wheel.add(g, '#5a5f67', Math.cos(a) * 0.115 + o, Math.sin(a) * 0.115, -0.006, 0, 0, a + (down ? o * 4 : 0));
      }
    }
    wheel.add(hull([[-0.03, 0.05, -0.05, 0.045], [0, 0.074, -0.066, 0.058], [0.016, 0.068, -0.06, 0.052], [0.022, 0.05, -0.044, 0.036]], 3, 22, 3), shade(rim, 1.15), 0, 0, 0);
    wheel.add(new THREE.CylinderGeometry(0.017, 0.017, 0.004, 22), military ? '#c9a94a' : '#c9ced4', 0, 0, 0.025, Math.PI / 2, 0, 0);
    wheel.add(new THREE.TorusGeometry(0.0115, 0.0016, 6, 20), black, 0, 0, 0.0275);
    for (const s of [-1, 1]) for (const y of [-0.01, 0.012]) wheel.rbox(0.02, 0.012, 0.006, s * 0.092, y + 0.004, 0.006, black, 0.004, 1);
    // The column and its two stalks.
    inside.add(hull([[-0.3, 0.05, -0.05, 0.04], [-0.12, 0.052, -0.06, 0.04], [0, 0.04, -0.045, 0.035]], 4, 16, 2), black, e.x, e.y - 0.4, e.z - 0.5, -0.45);
    for (const s of [-1, 1]) {
      inside.tube([[e.x + s * 0.03, e.y - 0.385, e.z - 0.545], [e.x + s * 0.155, e.y - 0.352, e.z - 0.56]], 0.0065, black, 0, 7);
      inside.add(new THREE.CapsuleGeometry(0.0085, 0.026, 4, 8), '#3a3e45', e.x + s * 0.165, e.y - 0.349, e.z - 0.56, 0, 0, Math.PI / 2 + s * 0.25);
    }
    this.holds = wheelHolds(R);
  }

  /** The bonnet ahead of the glass, crowned across and falling to the nose, with pressed lines. */
  private bonnet(shell: GeoBuilder, inside: GeoBuilder, body: string, W: number, y0: number, z0: number, nose: number, id: VehicleId): void {
    const slope = id === 'hatch' || id === 'cab' ? 0.17 : id === 'van' ? 0.3 : 0.06;
    const hw = W / 2 - 0.07;
    const nx = 24;
    const nz = 10;
    const len = z0 - nose;
    const pos: number[] = [];
    const idx: number[] = [];
    const height = (u: number, k: number): number => {
      const x = u * hw;
      // Crown, a raised centre panel, rolled wings, and the drop at the nose.
      const ridge = 0.012 * (1 - THREE.MathUtils.smoothstep(Math.abs(x), hw * 0.44, hw * 0.52));
      return y0 - slope * k * len - 0.03 * u * u + ridge - 0.12 * Math.max(0, Math.abs(u) - 0.86) ** 1.4 * 3 - 0.35 * Math.max(0, k - 0.8) ** 2;
    };
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const u = -1 + (2 * i) / nx;
      const k = j / nz;
      pos.push(u * hw * (1 - 0.05 * k * k), height(u, k), z0 - len * k);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const q = j * (nx + 1) + i;
      idx.push(q, q + 1, q + nx + 1, q + 1, q + nx + 2, q + nx + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    shell.add(g, body, 0, 0, 0);
    if (id === 'rig') {
      // Raj's SUV: bonnet pins, a snorkel by the pillar and the ram bar's hoop over the nose.
      for (const s of [-1, 1]) {
        inside.add(new THREE.CylinderGeometry(0.014, 0.018, 0.014, 12), '#b9bec5', s * hw * 0.7, height(0.7, 0.9) + 0.008, z0 - len * 0.9);
        inside.tube([[s * hw * 0.7, height(0.7, 0.9) + 0.016, z0 - len * 0.9], [s * (hw * 0.7 + 0.04), height(0.7, 0.9) + 0.01, z0 - len * 0.9 + 0.02]], 0.0025, '#d0d4d9', 0, 5);
      }
      inside.tube([[-hw, y0 - 0.25, nose - 0.24], [-hw, y0 + 0.02, nose - 0.26], [hw, y0 + 0.02, nose - 0.26], [hw, y0 - 0.25, nose - 0.24]], 0.035, '#666b70', 0.12, 9);
    } else if (id === 'cab') {
      // The old taxi's chrome mascot line.
      shell.tube([[0, height(0, 0) + 0.006, z0], [0, height(0, 0.5) + 0.006, z0 - len * 0.5], [0, height(0, 1) + 0.006, nose]], 0.008, '#d6dade', 0, 6);
    }
  }

  private dialNeedles(x: number, y: number, z: number, w: number, h: number, tilt: number): void {
    const mat = new THREE.MeshBasicMaterial({ color: '#ff5a2a' });
    const make = (d: { x: number; y: number; from: number; len: number }): THREE.Mesh => {
      const b = new GeoBuilder();
      const l = d.len * h;
      b.add(new THREE.ConeGeometry(0.0026, l, 4).translate(0, l / 2, 0).scale(1, 1, 0.4), '#ff5a2a', 0, 0, 0.0012);
      b.add(new THREE.CylinderGeometry(0.0062, 0.0062, 0.003, 14).rotateX(Math.PI / 2), '#14161a', 0, 0, 0.0022);
      const g = b.build();
      this.owned.push(g);
      const m = new THREE.Mesh(g, mat);
      m.position.set((d.x - 0.5) * w, (0.5 - d.y) * h, 0.0012).applyEuler(new THREE.Euler(tilt, 0, 0)).add(new THREE.Vector3(x, y, z));
      m.rotation.set(tilt, 0, d.from);
      m.frustumCulled = false;
      this.group.add(m);
      return m;
    };
    this.needle = make(DIALS.speed);
    this.fuelNeedle = make({ ...DIALS.fuel, len: 0.3 });
  }

  /** A little seated Ganesha in brass on a wooden base, a marigold at his feet. */
  private idol(b: GeoBuilder, x: number, y: number, z: number, k: number): void {
    const brass = '#d9a441';
    const deep = '#b57d28';
    const ball = (r: number, dx: number, dy: number, dz: number, c: string, sx = 1, sy = 1, sz = 1): void => b.add(new THREE.SphereGeometry(r * k, 9, 6).scale(sx, sy, sz), c, x + dx * k, y + dy * k, z + dz * k);
    b.add(new THREE.CylinderGeometry(0.027 * k, 0.03 * k, 0.008 * k, 20), '#6b3a20', x, y + 0.004 * k, z);
    ball(0.02, 0, 0.018, 0, brass, 1.1, 0.8, 1);
    ball(0.0155, 0, 0.032, 0.002, brass, 1, 1, 0.95);
    ball(0.0125, 0, 0.051, 0.002, brass);
    for (const s of [-1, 1]) {
      ball(0.0095, s * 0.0155, 0.052, 0, deep, 1, 1.15, 0.3);
      ball(0.0065, s * 0.018, 0.03, 0.006, brass, 0.8, 1.5, 0.8);
      ball(0.0085, s * 0.015, 0.0135, 0.012, brass, 1.4, 0.7, 0.9);
    }
    b.tube([[x, y + 0.05 * k, z + 0.012 * k], [x + 0.001 * k, y + 0.039 * k, z + 0.02 * k], [x + 0.008 * k, y + 0.033 * k, z + 0.018 * k]], 0.0034 * k, deep, 0.008 * k, 7);
    b.add(new THREE.ConeGeometry(0.0085 * k, 0.016 * k, 10), '#f0c65a', x, y + 0.069 * k, z + 0.001 * k);
    for (let i = 0; i < 6; i++) ball(0.0045, 0.034 + Math.cos(i * 1.05) * 0.005, 0.006, 0.012 + Math.sin(i * 1.05) * 0.005, i % 2 ? '#f7a81c' : '#ef7f12');
  }

  private buildAuto(inside: GeoBuilder, shell: GeoBuilder, wheel: GeoBuilder, body: string, electric: boolean): void {
    const e = this.eye;
    const canopy = electric ? '#d8d6cc' : '#2a2a2c';
    const top = e.y - 0.3;
    // The cowl: one pressing that swells ahead of the driver and narrows to the nose.
    shell.add(hull([[e.z - 1.3, 0.12, top - 0.5, top - 0.2], [e.z - 1.1, 0.3, top - 0.52, top - 0.09], [e.z - 0.85, 0.46, top - 0.52, top - 0.035], [e.z - 0.62, 0.52, top - 0.5, top - 0.02], [e.z - 0.52, 0.52, top - 0.48, top - 0.04]], 3.4, 26, 3), body, 0, 0, 0);
    // A shelf behind the glass with a rubber mat, and the instrument pod standing on it.
    inside.rbox(0.92, 0.03, 0.17, 0, top - 0.005, e.z - 0.6, '#2b2d31', 0.012, 1);
    for (let i = 0; i < 9; i++) inside.box(0.86, 0.002, 0.004, 0, top + 0.011, e.z - 0.67 + i * 0.016, '#3c3f45');
    const pod = (w: number, h: number, x: number, y: number, z: number, tilt: number): void => inside.rbox(w, h, 0.05, x, y, z - 0.027, '#202226', 0.02, 2, tilt);
    pod(0.17, 0.09, -0.02, top + 0.045, e.z - 0.56, -0.4);
    this.show('small', 0.13, 0.066, -0.02, top + 0.046, e.z - 0.5585, -0.4, 0, 0, 0.2);
    for (const s of [-1, 1]) inside.add(new THREE.CylinderGeometry(0.005, 0.005, 0.006, 10), s < 0 ? '#5fd07a' : '#ffb020', -0.02 + s * 0.073, top + 0.075, e.z - 0.548, Math.PI / 2 - 0.4, 0, 0);
    // The fare meter: a steel box with a flag.
    inside.rbox(0.1, 0.075, 0.07, -0.24, top + 0.045, e.z - 0.6, '#8d949c', 0.012, 1, -0.1, 0.25);
    inside.rbox(0.082, 0.034, 0.004, -0.232, top + 0.05, e.z - 0.565, '#1b0f0d', 0.004, 1, -0.1, 0.25);
    for (let i = 0; i < 4; i++) inside.box(0.0085, 0.018, 0.002, -0.262 + i * 0.0185, top + 0.05, e.z - 0.5545 - i * 0.0045, '#ff4a30', -0.1, 0.25);
    inside.rbox(0.045, 0.02, 0.006, -0.24, top + 0.098, e.z - 0.6, '#c8281f', 0.004, 1, 0, 0.25);
    const px = this.shape === 'tall' ? 0.15 : 0.235;
    this.phone(inside, px, top + 0.075, e.z - 0.53, -0.25, this.shape === 'tall' ? -0.24 : -0.38, [px + 0.015, top + 0.012, e.z - 0.62], 0.92);
    this.idol(inside, 0.1, top + 0.012, e.z - 0.63, 0.9);
    // Windscreen frame, wiper, side poles and the canopy with its lining and fringe.
    const steel = '#3a3c42';
    inside.tube([[-0.49, top - 0.02, e.z - 0.66], [-0.6, e.y + 0.27, e.z - 0.57], [0.6, e.y + 0.27, e.z - 0.57], [0.49, top - 0.02, e.z - 0.66]], 0.021, steel, 0.1, 10);
    inside.tube([[-0.1, top + 0.005, e.z - 0.7], [0.18, top + 0.03, e.z - 0.69]], 0.005, '#15171a', 0, 6);
    for (const s of [-1, 1]) {
      inside.tube([[s * 0.66, e.y - 0.55, e.z - 0.42], [s * 0.66, e.y + 0.32, e.z - 0.35]], 0.017, '#d8b430', 0.1, 9);
      inside.tube([[s * 0.55, e.y - 0.02, e.z - 0.62], [s * 0.7, e.y - 0.05, e.z - 0.66], [s * 0.76, e.y - 0.07, e.z - 0.655]], 0.012, steel, 0.03, 6);
      inside.rbox(0.13, 0.09, 0.016, s * 0.77, e.y - 0.07, e.z - 0.65, '#202226', 0.03, 2, 0, -s * 0.15);
      this.show('mirror', 0.115, 0.076, s * 0.77, e.y - 0.07, e.z - 0.6405, 0, -s * 0.15, 0, 0.7);
    }
    inside.add(hull([[e.z - 0.6, 0.68, e.y + 0.3, e.y + 0.4], [e.z - 0.2, 0.7, e.y + 0.31, e.y + 0.44], [e.z + 0.8, 0.7, e.y + 0.31, e.y + 0.44]], 4, 18, 2), canopy, 0, 0, 0);
    inside.tube([[-0.66, e.y + 0.3, e.z - 0.6], [0.66, e.y + 0.3, e.z - 0.6]], 0.02, electric ? '#ecebe4' : '#d8b430', 0, 9);
    for (let i = 0; i < 15; i++) inside.add(new THREE.ConeGeometry(0.03, 0.062, 4).rotateX(Math.PI).scale(1, 1, 0.12), ['#d23a2a', '#f0b62a', '#2f9e74'][i % 3]!, -0.55 + i * 0.0786, e.y + 0.252, e.z - 0.6);
    // Handlebar: chrome tube, ribbed grips, levers and a switch box on the left.
    this.wheel.position.set(0, e.y - 0.315, e.z - 0.52);
    this.handlebar(wheel, 0.36, 0.014, 0.06, '#b4b9c0', 0.29);
    wheel.add(hull([[-0.05, 0.05, -0.03, 0.022], [0, 0.062, -0.036, 0.026], [0.04, 0.045, -0.028, 0.018]], 3, 16, 2), '#2b2d31', 0, 0, 0);
    wheel.cylinder(0.022, 0.3, 0, -0.16, -0.03, '#4a4e55', 12);
  }

  /** Bars from -half to half with grips, levers and switchgear; the hands go at ±grip. */
  private handlebar(b: GeoBuilder, half: number, rise: number, back: number, colour: string, grip: number): void {
    const ends = (s: number): [number, number, number] => [s * half, rise, back];
    const knee = half * 0.52;
    b.tube([ends(-1), [-knee, 0, 0], [knee, 0, 0], ends(1)], 0.0115, colour, 0.06, 10);
    const along = (x: number): [number, number] => {
      const k = Math.max(0, (Math.abs(x) - knee) / (half - knee));
      return [rise * k, back * k];
    };
    const [gy, gz] = along(grip);
    const yaw = Math.atan2(back, half - knee);
    for (const s of [-1, 1]) {
      const turn = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.rotateZ(Math.PI / 2).rotateY(-s * yaw);
      b.add(turn(new THREE.CylinderGeometry(0.0165, 0.0165, 0.125, 18)), '#26282c', s * grip, gy, gz);
      for (const o of [-0.06, 0.062]) b.add(turn(new THREE.CylinderGeometry(0.021, 0.021, 0.006, 18)), '#1a1c1f', s * (grip + o * Math.cos(yaw)), gy, gz + o * Math.sin(yaw));
      // Lever ahead of the grip, and its clamp.
      b.tube([[s * (grip - 0.09), gy + 0.004, gz - 0.028], [s * (grip - 0.05), gy - 0.002, gz - 0.058], [s * (grip + 0.06), gy - 0.008, gz - 0.02]], 0.0048, '#c9ced4', 0.03, 7);
      b.rbox(0.034, 0.03, 0.04, s * (grip - 0.092), gy, gz - 0.036, '#2b2d31', 0.008, 1, 0, -s * yaw);
      b.rbox(0.01, 0.007, 0.006, s * (grip - 0.09), gy + 0.004, gz - 0.013, s < 0 ? '#ffb020' : '#c8281f', 0.002, 1);
    }
    this.holds = barHolds(grip, gy, gz, Math.tan(yaw));
  }

  private buildBike(inside: GeoBuilder, shell: GeoBuilder, wheel: GeoBuilder, body: string, id: VehicleId): void {
    const e = this.eye;
    const scooter = id === 'scooter';
    const sports = id === 'sportsbike';
    if (scooter) {
      // The apron falling away to the floorboard.
      shell.add(hull([[e.z - 0.78, 0.1, e.y - 1.05, e.y - 0.5], [e.z - 0.7, 0.23, e.y - 1.08, e.y - 0.47], [e.z - 0.62, 0.24, e.y - 1.08, e.y - 0.5]], 3.4, 22, 3), body, 0, 0, 0);
    } else {
      // The tank between the knees, its filler cap and a stripe.
      shell.add(hull([[e.z - 0.56, 0.08, e.y - 0.72, e.y - 0.54], [e.z - 0.42, 0.155, e.y - 0.76, e.y - 0.475], [e.z - 0.24, 0.165, e.y - 0.78, e.y - 0.48], [e.z - 0.02, 0.1, e.y - 0.76, e.y - 0.57]], 2.6, 26, 4), body, 0, 0, 0);
      shell.add(new THREE.CylinderGeometry(0.036, 0.04, 0.012, 22), '#c9ced4', 0, e.y - 0.475, e.z - 0.34, 0.03);
      shell.add(new THREE.CylinderGeometry(0.008, 0.008, 0.006, 10), '#2b2d31', 0, e.y - 0.467, e.z - 0.33);
    }
    // Dials: a pod with a lit display on commuters and scooters, a clear screen ahead of it on the sports bike.
    const py = e.y - 0.305;
    const pz = e.z - 0.68;
    inside.rbox(0.2, 0.11, 0.06, 0, py - 0.0185, pz - 0.0265, '#24262a', 0.026, 2, -0.6);
    this.show('small', 0.15, 0.078, 0, py + 0.001, pz, -0.6, 0, 0, 0.3);
    for (const s of [-1, 1]) inside.add(new THREE.CylinderGeometry(0.0045, 0.0045, 0.004, 10), s < 0 ? '#5fd07a' : '#ffb020', s * 0.086, py + 0.03, pz - 0.014, Math.PI / 2 - 0.6, 0, 0);
    // Headlamp shell or fairing seen over the bars.
    if (sports) shell.add(hull([[e.z - 1.22, 0.05, e.y - 0.62, e.y - 0.5], [e.z - 1.05, 0.17, e.y - 0.7, e.y - 0.4], [e.z - 0.86, 0.22, e.y - 0.76, e.y - 0.37], [e.z - 0.74, 0.21, e.y - 0.76, e.y - 0.41]], 2.8, 26, 4), body, 0, 0, 0);
    else shell.add(hull([[e.z - 0.98, 0.07, e.y - 0.56, e.y - 0.43], [e.z - 0.9, 0.12, e.y - 0.6, e.y - 0.39], [e.z - 0.78, 0.11, e.y - 0.58, e.y - 0.4], [e.z - 0.72, 0.06, e.y - 0.53, e.y - 0.43]], 2.6, 22, 3), scooter ? body : '#2c2e33', 0, 0, 0);
    // Fork tops and the yoke, and the front mudguard ahead below.
    inside.rbox(0.2, 0.024, 0.08, 0, e.y - 0.4, e.z - 0.6, '#565b63', 0.01, 1);
    for (const s of [-1, 1]) {
      inside.tube([[s * 0.085, e.y - 0.37, e.z - 0.6], [s * 0.085, e.y - 1.1, e.z - 0.98]], 0.019, '#b9bec5', 0, 10);
      inside.add(new THREE.CylinderGeometry(0.02, 0.02, 0.016, 14), '#2b2d31', s * 0.085, e.y - 0.368, e.z - 0.6);
    }
    shell.add(hull([[e.z - 1.36, 0.03, e.y - 1.1, e.y - 1.02], [e.z - 1.2, 0.06, e.y - 1.02, e.y - 0.94], [e.z - 1.0, 0.06, e.y - 0.99, e.y - 0.91]], 2.6, 12, 2), body, 0, 0, 0);
    this.phone(inside, -0.17, e.y - 0.245, e.z - 0.62, -0.42, 0.24, [-0.14, e.y - 0.345, e.z - 0.62], 0.8);
    // Cables looping from the levers.
    for (const s of [-1, 1]) inside.tube([[s * 0.2, e.y - 0.34, e.z - 0.6], [s * 0.15, e.y - 0.3, e.z - 0.72], [s * 0.04, e.y - 0.42, e.z - 0.74]], 0.004, '#17191c', 0.06, 6);
    this.wheel.position.set(0, e.y - 0.325, e.z - 0.59);
    this.handlebar(wheel, sports ? 0.33 : 0.36, sports ? -0.03 : 0.022, 0.07, '#3a3d43', sports ? 0.265 : 0.29);
    // Mirrors on bent stalks.
    for (const s of [-1, 1]) {
      const [my, mz] = [e.y - 0.33, e.z - 0.59];
      inside.tube([[s * 0.19, my + 0.01, mz], [s * 0.21, my + 0.11, mz - 0.03], [s * 0.27, my + 0.165, mz - 0.045]], 0.0085, '#2b2d31', 0.05, 7);
      inside.add(new THREE.SphereGeometry(1, 18, 10).scale(0.062, 0.042, 0.016), '#2b2d31', s * 0.292, my + 0.185, mz - 0.045, 0, -s * 0.12, 0);
      this.show('mirror', 0.108, 0.07, s * 0.292, my + 0.185, mz - 0.0275, 0, -s * 0.12, 0, 1);
    }
  }
}

const shade = (hex: string, k: number): string => `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;

/** Sweeps a side profile across the car, from -hw to hw, its height eased by `lift`. */
function sweepAcross(profile: Profile, hw: number, lift: (x: number) => number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(profile.map(([z, y]) => new THREE.Vector3(0, y, z)), false, 'centripetal');
  const line = curve.getPoints(Math.ceil((profile.length - 1) * 1.5));
  const nx = 20;
  const pos: number[] = [];
  const idx: number[] = [];
  for (const p of line) for (let i = 0; i <= nx; i++) {
    const x = -hw + (2 * hw * i) / nx;
    // The ends curve forward a little, wrapping the driver.
    pos.push(x, p.y + lift(x), p.z + 0.05 * (x / hw) ** 4);
  }
  for (let j = 0; j + 1 < line.length; j++) for (let i = 0; i < nx; i++) {
    const q = j * (nx + 1) + i;
    idx.push(q, q + nx + 1, q + 1, q + 1, q + nx + 1, q + nx + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The hood over the dials: half an oval, `depth` long towards the driver, with a rolled lip. */
function hoodArc(rx: number, ry: number, depth: number): THREE.BufferGeometry {
  const n = 28;
  // Outside forward, round the lip, and back along the inside.
  const rows: Array<[z: number, out: number]> = [[-depth * 0.5, 0.012], [depth * 0.35, 0.012], [depth * 0.48, 0.007], [depth * 0.5, 0], [depth * 0.46, -0.004], [-depth * 0.2, -0.004]];
  const pos: number[] = [];
  const idx: number[] = [];
  for (const [z, out] of rows) for (let i = 0; i <= n; i++) {
    const a = -0.12 + ((Math.PI + 0.24) * i) / n;
    const s = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.62;
    const t = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.62;
    pos.push(s * (rx + out), t * (ry + out), z);
  }
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < n; i++) {
    const q = j * (n + 1) + i;
    idx.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Who is driving: Raj in the SUV; on the city's rides, a driver in what goes with the job. */
function driverLook(id: VehicleId): Look {
  if (id === 'rig') return LOOKS.raj;
  const kind = seatKind(id);
  return { ...LOOKS.raj, topStyle: 'office', longSleeves: true, top: kind === 'auto' ? '#a08a5c' : kind === 'bike' ? '#3a4250' : '#5c7690' };
}
