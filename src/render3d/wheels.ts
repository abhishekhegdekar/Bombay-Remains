import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeoBuilder } from './geo';

/**
 * Wheels that turn. Vehicle models are built as one merged geometry, which can't spin a wheel, so
 * while the player's vehicle is being built its wheels are captured instead: each goes into its
 * own builder, centred on its axle, and `WheelRig` turns them into meshes that roll with the
 * vehicle's real speed, steer the front ones into lane changes, and keep the tyres on the road while
 * the body heaves, pitches and rolls on its springs above them.
 */
export interface WheelSpot {
  /** Axle centre in the vehicle's frame (nose to -z). */
  x: number;
  y: number;
  z: number;
  /** Rolling radius, metres. */
  r: number;
  geo: GeoBuilder;
}

let sink: WheelSpot[] | null = null;

/** Runs `fn` (which builds a vehicle) and collects its wheels separately from the body. */
export function captureWheels<T>(fn: () => T): {
  result: T;
  wheels: WheelSpot[];
} {
  const prev = sink;
  const list: WheelSpot[] = [];
  sink = list;
  try {
    return { result: fn(), wheels: list };
  } finally {
    sink = prev;
  }
}

/** True while a vehicle's wheels are being captured. */
export const capturingWheels = (): boolean => sink !== null;

/**
 * Where a wheel with its axle at (x, y, z) should be drawn: straight into `b` normally, or into a
 * builder of its own centred on the axle while capturing.
 */
export function wheelTarget(b: GeoBuilder, x: number, y: number, z: number, r: number): { b: GeoBuilder; x: number; y: number; z: number } {
  if (!sink) return { b, x, y, z };
  const geo = new GeoBuilder();
  sink.push({ x, y, z, r, geo });
  return { b: geo, x: 0, y: 0, z: 0 };
}

/**
 * Wheel nuts on both faces of a captured wheel: a plain tyre and hub look the same at any angle,
 * so without them you couldn't see it turn.
 */
export function wheelNuts(t: { b: GeoBuilder; x: number; y: number; z: number }, r: number, w: number, colour = '#d4d8de'): void {
  if (!sink) return;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      t.b.box(0.02, r * 0.1, r * 0.1, t.x + s * (w / 2 + 0.012), t.y + Math.cos(a) * r * 0.32, t.z + Math.sin(a) * r * 0.32, colour, a);
    }
    // A valve stem near the rim, for a mark that sweeps round at speed.
    t.b.box(0.02, r * 0.14, r * 0.06, t.x + s * (w / 2 + 0.012), t.y + r * 0.62, t.z, '#5a5e66');
  }
}

export interface WheelLook {
  /** Which face shows: +1 right, -1 left, 0 both (bikes, the auto's lone front wheel). */
  side?: -1 | 0 | 1;
  /** Rim colour: light metal by default, chrome on older cars, black on the rig. */
  rim?: string;
  /** Spokes on the rim; 0 for a plain steel wheel with holes. */
  spokes?: number;
  /** Chunky tread blocks round the tyre (off-road and bike tyres stand out more). */
  tread?: 'road' | 'chunky';
  /** A wheel that never turns (a spare on a door): drawn straight into the builder, never captured. */
  fixed?: boolean;
  /** A parked wheel only ever seen from the walking camera above: tyre, rim, holes and hub, but no
   *  tread blocks, nuts or valve, and fewer sides. */
  lite?: boolean;
}

const TYRE_C = '#17171a';
const WALL_C = '#34363b';
const WELL_C = '#3c4047';
const WELL_C_DEEP = '#16171a';

const faces = new Map<string, THREE.BufferGeometry>();

/**
 * The cast face of an alloy wheel of radius `r` (tyre outside), lying in the x-y plane facing +z:
 * an outer lip, a centre boss, and `spokes` tapering spokes, made by cutting one window between
 * each pair out of a disc. Built once per size and copied.
 */
function alloyFace(r: number, spokes: number): THREE.BufferGeometry {
  const key = `${r.toFixed(3)}:${spokes}`;
  let g = faces.get(key);
  if (!g) {
    const outer = r * 0.66;
    const lip = r * 0.56;
    const boss = r * 0.2;
    const shape = new THREE.Shape();
    shape.absarc(0, 0, outer, 0, Math.PI * 2, false);
    // Spokes about as wide at the boss as a third of the gap, narrowing a little towards the lip.
    const step = (Math.PI * 2) / spokes;
    const wIn = Math.min(r * 0.1, boss * step * 0.4);
    const wOut = wIn * 0.75;
    for (let i = 0; i < spokes; i++) {
      const a0 = i * step;
      const a1 = a0 + step;
      const inA = Math.asin(Math.min(0.9, wIn / boss));
      const outA = Math.asin(Math.min(0.9, wOut / lip));
      const hole = new THREE.Path();
      const pts: Array<[number, number]> = [];
      const arc = (rad: number, from: number, to: number, n: number): void => {
        for (let k = 0; k <= n; k++) {
          const a = from + ((to - from) * k) / n;
          pts.push([Math.cos(a) * rad, Math.sin(a) * rad]);
        }
      };
      arc(boss * 1.15, a0 + inA, a1 - inA, 2);
      arc(lip, a1 - outA, a0 + outA, 5);
      hole.moveTo(pts[0]![0], pts[0]![1]);
      for (const [px, py] of pts.slice(1)) hole.lineTo(px, py);
      hole.closePath();
      shape.holes.push(hole);
    }
    // One flat face (no sides or back): the dark barrel just behind it gives the depth.
    g = new THREE.ShapeGeometry(shape, 12);
    faces.set(key, g);
  }
  return g.clone();
}

/**
 * A wheel built to be read from the driving camera: a rounded tyre with tread blocks round it and a
 * lighter sidewall ring, a dished rim with bold light spokes on a dark well, a hub cap, nuts and a
 * valve. The contrast between the spokes and the well is what makes the turn visible. Goes into
 * its own builder when the vehicle's wheels are being captured (see wheelTarget).
 */
export function richWheel(b0: GeoBuilder, x0: number, y0: number, z0: number, r: number, w: number, look: WheelLook = {}): void {
  const { b, x, y, z } = look.fixed ? { b: b0, x: x0, y: y0, z: z0 } : wheelTarget(b0, x0, y0, z0, r);
  const side = look.side ?? 0;
  const rim = look.rim ?? '#d3d8de';
  const spokes = look.spokes ?? 5;
  const lite = (look.lite === true && look.fixed === true) || (GeoBuilder.thin === 2 && !capturingWheels());
  // The player's own wheels get grooves, nuts and a rounder tyre; traffic's are never seen that close.
  const full = look.fixed || capturingWheels();
  const seg = lite || GeoBuilder.thin ? 12 : full ? 22 : GeoBuilder.leafFine ? 18 : 14;
  const rot = [0, 0, Math.PI / 2] as const;
  if (lite) {
    b.add(new THREE.CylinderGeometry(r * 0.97, r * 0.97, w * 0.86, seg), TYRE_C, x, y, z, ...rot);
    b.add(new THREE.CylinderGeometry(r * 0.9, r * 0.9, w, seg, 1, true), '#1d1d21', x, y, z, ...rot);
  } else {
    // A tyre with rounded shoulders: bulging sidewalls that roll over into the tread, the way a
    // real tyre catches light, instead of a sharp-edged drum.
    const prof: THREE.Vector2[] = [new THREE.Vector2(r * 0.62, -w / 2)];
    const sh = Math.min(w * 0.2, r * 0.12);
    // Two points per shoulder: smooth normals round the chamfer off, at a third of the cost of a true arc.
    prof.push(new THREE.Vector2(r * 0.97 - sh, -w / 2), new THREE.Vector2(r * 0.97, -w / 2 + sh));
    // Two grooves run round the tread.
    if (full && w > 0.15) for (const g of [-0.13, 0.13]) prof.push(new THREE.Vector2(r * 0.97, w * (g - 0.035)), new THREE.Vector2(r * 0.93, w * g), new THREE.Vector2(r * 0.97, w * (g + 0.035)));
    prof.push(new THREE.Vector2(r * 0.97, w / 2 - sh), new THREE.Vector2(r * 0.97 - sh, w / 2));
    prof.push(new THREE.Vector2(r * 0.62, w / 2));
    b.add(new THREE.LatheGeometry(prof, seg), TYRE_C, x, y, z, ...rot);
  }
  if (lite) {
    // Flat discs a few millimetres apart: sidewall, steel rim, its dark holes, the hub.
    for (const s of side === 0 ? [-1, 1] : [side]) {
      const f = x + s * (w / 2);
      const face = (rad: number, col: string, d: number, py = y, pz = z, n = 12): void => b.add(new THREE.CircleGeometry(rad, n), col, f + s * d, py, pz, 0, (s * Math.PI) / 2, 0);
      face(r * 0.86, WALL_C, 0.004);
      face(r * 0.62, rim, 0.01);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        face(r * 0.08, WELL_C, 0.016, y + Math.cos(a) * r * 0.36, z + Math.sin(a) * r * 0.36, 6);
      }
      face(r * 0.17, '#e9ecef', 0.022, y, z, 10);
    }
    return;
  }
  // Off-road tyres carry staggered blocks, low and close together, so the edge reads as rubber.
  const n = r > 0.3 ? 20 : 16;
  if (look.tread === 'chunky' && (full || GeoBuilder.leafFine)) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      b.box(w * 0.5, r * 0.06, r * 0.17, x + (i % 2 ? 1 : -1) * w * 0.17, y + Math.cos(a) * (r * 0.97), z + Math.sin(a) * (r * 0.97), TYRE_C, -a, 0, 0);
    }
  }
  const faces = side === 0 ? [-1, 1] : [side];
  for (const s of faces) {
    const f = x + s * (w / 2);
    // Sidewall ring, then the rim lip, the dark well and the spokes on top. Every layer sits clear
    // of the one below it (at least 6 mm at the face), so no two faces share a depth and flicker.
    const plateAt = (rad: number, n: number, d: number, colour: string): void => b.add(new THREE.CircleGeometry(rad, n), colour, f + s * d, y, z, 0, (s * Math.PI) / 2, 0);
    plateAt(r * 0.86, full ? 20 : 16, 0.006, WALL_C);
    if (spokes > 0) {
      // An alloy: a dark barrel behind, and one cast face in front with a window cut between
      // each pair of spokes, so the spokes read as solid metal against the dark.
      b.add(new THREE.CircleGeometry(r * 0.66, 16), WELL_C_DEEP, f + s * 0.012, y, z, 0, (s * Math.PI) / 2, 0);
      b.add(alloyFace(r, spokes), rim, f + s * 0.02, y, z, 0, (s * Math.PI) / 2, 0);
    } else {
      plateAt(r * 0.66, 16, 0.018, rim);
      plateAt(r * 0.58, 16, 0.024, WELL_C);
      // A plain steel wheel: a light disc with dark holes round it.
      plateAt(r * 0.54, 16, 0.03, rim);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        b.add(new THREE.CircleGeometry(r * 0.08, 8), WELL_C, f + s * 0.036, y + Math.cos(a) * r * 0.36, z + Math.sin(a) * r * 0.36, 0, (s * Math.PI) / 2, 0);
      }
    }
    b.add(new THREE.CylinderGeometry(r * 0.17, r * 0.19, 0.03, 10), '#e9ecef', f + s * 0.036, y, z, ...rot);
    if (!full) continue;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + Math.PI / 5;
      b.box(0.012, r * 0.05, r * 0.05, f + s * 0.053, y + Math.cos(a) * r * 0.11, z + Math.sin(a) * r * 0.11, '#4a4e56', a);
    }
    // A valve stem near the rim: one mark that sweeps round.
    b.box(0.014, r * 0.1, r * 0.05, f + s * 0.03, y + r * 0.62, z, '#e8a33a');
  }
}

/** How far each kind of suspension can droop or compress, metres. */
export function wheelTravel(id: string): number {
  if (id === 'scooter' || id === 'bike' || id === 'sportsbike') return 0.05;
  if (id === 'suv' || id === 'rig' || id === 'jeep' || id === 'van') return 0.1;
  return 0.07;
}

interface Wheel {
  steer: THREE.Group;
  spin: THREE.Mesh;
  /** Speed blur over the rim faces (see WheelRig.blur). */
  blur: THREE.Mesh[];
  x: number;
  y: number;
  z: number;
  r: number;
  front: boolean;
}

/** The body's motion this frame, as applied to the vehicle group. */
export interface BodyPose {
  lift: number;
  pitch: number;
  roll: number;
}

/** Angular speeds (rad/s) between which the spokes give way to the blurred rim. */
export const BLUR_FROM = 13;
export const BLUR_FULL = 30;

let blurTexture: THREE.CanvasTexture | null = null;

/**
 * What a five-spoke rim looks like turning fast: a light hub, a grey blur where the spokes and the
 * dark well average out, faint rings from the spoke edges, and the bright rim lip at the edge.
 */
function blurTex(): THREE.CanvasTexture | null {
  if (blurTexture) return blurTexture;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  if (!g) return null;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(236,238,241,1)');
  grd.addColorStop(0.24, 'rgba(214,218,223,1)');
  grd.addColorStop(0.3, 'rgba(122,127,135,1)');
  grd.addColorStop(0.78, 'rgba(112,117,125,1)');
  grd.addColorStop(0.86, 'rgba(206,211,217,1)');
  grd.addColorStop(0.96, 'rgba(196,201,207,1)');
  grd.addColorStop(1, 'rgba(196,201,207,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  g.globalAlpha = 0.18;
  g.strokeStyle = '#e4e7eb';
  for (const rr of [26, 34, 41, 47]) {
    g.beginPath();
    g.arc(64, 64, rr, 0, Math.PI * 2);
    g.lineWidth = 1.2;
    g.stroke();
  }
  blurTexture = new THREE.CanvasTexture(c);
  blurTexture.colorSpace = THREE.SRGBColorSpace;
  return blurTexture;
}

export class WheelRig {
  readonly group = new THREE.Group();
  private readonly blurMat: THREE.MeshLambertMaterial;
  private blurNow = 0;
  private readonly wheels: Wheel[] = [];
  /** Distance between the front and rear axles, metres. */
  readonly wheelbase: number;
  private steerAngle = 0;
  private lastYaw: number | null = null;
  /** The wheel whose tyre is flat (rear left), or null while all four hold air. */
  private flat: Wheel | null = null;

  constructor(
    spots: WheelSpot[],
    material: THREE.Material,
    private readonly travel: number,
    blurTint: THREE.ColorRepresentation = '#ffffff',
  ) {
    // Lit like the rim it stands in for, or the wheels glow white at night.
    this.blurMat = new THREE.MeshLambertMaterial({
      map: blurTex(), color: blurTint, transparent: true, opacity: 0, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const minZ = Math.min(...spots.map((s) => s.z));
    const maxZ = Math.max(...spots.map((s) => s.z));
    this.wheelbase = Math.max(0.5, maxZ - minZ);
    for (const s of spots) {
      const steer = new THREE.Group();
      steer.position.set(s.x, s.y, s.z);
      const spin = new THREE.Mesh(s.geo.build(), material);
      // The body's shadow already covers the wheels' (they sit under the arches), so skip a shadow draw per wheel.
      spin.castShadow = false;
      spin.receiveShadow = true;
      steer.add(spin);
      // Blur discs just outside each rim face that shows (both faces when the wheel is centred).
      spin.geometry.computeBoundingBox();
      const bb = spin.geometry.boundingBox!;
      const faces = Math.abs(bb.max.x + bb.min.x) < 0.03 ? [-1, 1] : [bb.max.x + bb.min.x > 0 ? 1 : -1];
      const blur: THREE.Mesh[] = [];
      for (const f of faces) {
        const disc = new THREE.Mesh(new THREE.CircleGeometry(s.r * 0.7, 28), this.blurMat);
        disc.rotation.y = (f * Math.PI) / 2;
        disc.position.x = (f > 0 ? bb.max.x : bb.min.x) + f * 0.004;
        disc.visible = false;
        disc.renderOrder = 2;
        steer.add(disc);
        blur.push(disc);
      }
      this.group.add(steer);
      this.wheels.push({
        steer,
        spin,
        blur,
        x: s.x,
        y: s.y,
        z: s.z,
        r: s.r,
        front: s.z < minZ + 0.3,
      });
    }
  }

  get count(): number {
    return this.wheels.length;
  }

  /**
   * Advances the wheels by `dt` seconds. `speed` is the forward speed (m/s, negative in reverse),
   * `yaw` the body's heading as drawn this frame (rad, + to the left), `pose` what the body springs
   * did. Rolls each wheel through speed / radius, steers the front ones to the angle that turns the
   * body at the rate it is turning, and holds each wheel on the road under the moving body, within
   * its suspension travel.
   */
  update(dt: number, speed: number, yaw: number, pose: BodyPose): void {
    // Kinematic bicycle model: a body turning at yaw rate r at speed v has its front wheels at
    // atan(L·r / v). The wheels lead the turn in and unwind as the body straightens.
    const rate = dt > 0 && this.lastYaw !== null ? (yaw - this.lastYaw) / dt : 0;
    this.lastYaw = yaw;
    const v = Math.max(3, Math.abs(speed));
    const want = Math.abs(speed) < 0.3 ? 0 : Math.max(-0.5, Math.min(0.5, Math.atan((this.wheelbase * rate) / v)));
    // A steering rack can't snap: follow the wanted angle quickly but smoothly.
    if (dt > 0) this.steerAngle += (want - this.steerAngle) * (1 - Math.exp(-dt * 16));
    // Speed blur, eased so it never pops: by BLUR_FULL the spokes are a smooth grey disc.
    const omega = this.wheels.length ? Math.abs(speed) / this.wheels[0]!.r : 0;
    const k = Math.max(0, Math.min(1, (omega - BLUR_FROM) / (BLUR_FULL - BLUR_FROM)));
    const blurWant = k * k * (3 - 2 * k) * 0.94;
    if (dt > 0) this.blurNow += (blurWant - this.blurNow) * (1 - Math.exp(-dt * 10));
    this.blurMat.opacity = this.blurNow;
    for (const w of this.wheels) {
      for (const d of w.blur) {
        d.visible = this.blurNow > 0.02;
        // The blur turns a little, so the rings shimmer like a real spinning rim.
        d.rotation.x -= (speed / w.r) * dt * 0.05;
      }
      w.spin.rotation.x -= (speed / w.r) * dt;
      // Keep the angle small so it doesn't lose precision over a long run.
      if (Math.abs(w.spin.rotation.x) > 1000) w.spin.rotation.x %= Math.PI * 2;
      w.steer.rotation.y = w.front ? this.steerAngle : 0;
      // Where the body's heave, pitch and roll would carry this axle, and the spring taking it back.
      const carried = pose.lift - w.z * Math.sin(pose.pitch) + w.x * Math.sin(pose.roll);
      w.steer.position.y = w.y - Math.max(-this.travel, Math.min(this.travel, carried));
      // A flat tyre sits squashed on its rim.
      if (w === this.flat) w.steer.position.y -= w.r * 0.14;
    }
  }

  /**
   * Lets the air out of the rear left tyre (heavy damage), or pumps it back up. The wheel squashes
   * top to bottom; it keeps rolling, since the squash is applied outside its spin.
   */
  setFlat(on: boolean): void {
    const want = on ? this.wheels.filter((w) => !w.front).sort((a, b) => a.x - b.x)[0] ?? null : null;
    if (want === this.flat) return;
    if (this.flat) this.flat.steer.scale.y = 1;
    this.flat = want;
    if (want) want.steer.scale.y = 0.86;
  }

  /** True while a tyre is flat, for tests. */
  get isFlat(): boolean {
    return this.flat !== null;
  }

  /** Front wheel steering angle (rad, + to the left). */
  get steering(): number {
    return this.steerAngle;
  }

  /** How strongly the rims are blurred now (0 to about 1), for tests. */
  get blurAmount(): number {
    return this.blurNow;
  }

  /** How far each wheel spun so far (rad), for tests. */
  spins(): number[] {
    return this.wheels.map((w) => w.spin.rotation.x);
  }

  dispose(): void {
    for (const w of this.wheels) {
      w.spin.geometry.dispose();
      for (const d of w.blur) d.geometry.dispose();
    }
    this.blurMat.dispose();
  }
}

/** Adds a wheel built elsewhere (a part placed with a transform) to the wheels being captured. */
export function pushWheel(spot: WheelSpot): void {
  sink?.push(spot);
}

/**
 * Traffic: moving vehicles share one geometry per model, so their wheels can't be meshes of their
 * own. Instead each wheel vertex carries its axle and how fast it turns per metre the player
 * drives (traffic moves at a fixed fraction of the player's speed, `motion`), and the traffic
 * material spins it in the vertex shader from the distance driven. Returns the body and wheels
 * merged into one geometry.
 */
export function bakeSpinningWheels(body: THREE.BufferGeometry, wheels: WheelSpot[], motion: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const spinAttr = (g: THREE.BufferGeometry, y: number, z: number, rate: number): void => {
    const n = g.getAttribute('position')?.count ?? 0;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      a[i * 3] = y;
      a[i * 3 + 1] = z;
      a[i * 3 + 2] = rate;
    }
    g.setAttribute('aSpin', new THREE.BufferAttribute(a, 3));
  };
  if (body.getAttribute('position')) {
    spinAttr(body, 0, 0, 0);
    parts.push(body);
  }
  for (const w of wheels) {
    const g = w.geo.build();
    if (!g.getAttribute('position')) continue;
    g.translate(w.x, w.y, w.z);
    spinAttr(g, w.y, w.z, motion / w.r);
    parts.push(g);
  }
  if (parts.length < 2) return body;
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('Could not merge traffic wheels');
  merged.computeBoundingSphere();
  return merged;
}

/** Total distance the player has driven (m), which turns every traffic wheel. */
export const roadDistance = { value: 0 };

/** The traffic material: `base`'s look, with wheels that spin (see bakeSpinningWheels). */
export function trafficMaterial(base: THREE.MeshLambertMaterial): THREE.MeshLambertMaterial {
  const m = base.clone();
  m.onBeforeCompile = (s) => {
    s.uniforms.uRoad = roadDistance;
    s.vertexShader = s.vertexShader
      .replace(
        'void main() {',
        `attribute vec3 aSpin;
uniform float uRoad;
vec3 spinWheel(vec3 p) {
  if (aSpin.z == 0.0) return p;
  // Moving forward (-z) rolls the top of the wheel forward: a negative turn about x.
  float a = -mod(uRoad * aSpin.z, 6.2832);
  float c = cos(a), s = sin(a);
  vec2 q = p.yz - aSpin.xy;
  return vec3(p.x, aSpin.x + q.x * c - q.y * s, aSpin.y + q.x * s + q.y * c);
}
void main() {`,
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = spinWheel(vec3(position));');
  };
  m.customProgramCacheKey = () => 'traffic-wheels';
  return m;
}
