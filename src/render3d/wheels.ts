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

/** How far each kind of suspension can droop or compress, metres. */
export function wheelTravel(id: string): number {
  if (id === 'scooter' || id === 'bike' || id === 'sportsbike') return 0.05;
  if (id === 'suv' || id === 'rig' || id === 'jeep' || id === 'van') return 0.1;
  return 0.07;
}

interface Wheel {
  steer: THREE.Group;
  spin: THREE.Mesh;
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

export class WheelRig {
  readonly group = new THREE.Group();
  private readonly wheels: Wheel[] = [];
  /** Distance between the front and rear axles, metres. */
  readonly wheelbase: number;
  private steerAngle = 0;
  private lastYaw: number | null = null;

  constructor(
    spots: WheelSpot[],
    material: THREE.Material,
    private readonly travel: number,
  ) {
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
      this.group.add(steer);
      this.wheels.push({
        steer,
        spin,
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
    for (const w of this.wheels) {
      w.spin.rotation.x -= (speed / w.r) * dt;
      // Keep the angle small so it doesn't lose precision over a long run.
      if (Math.abs(w.spin.rotation.x) > 1000) w.spin.rotation.x %= Math.PI * 2;
      w.steer.rotation.y = w.front ? this.steerAngle : 0;
      // Where the body's heave, pitch and roll would carry this axle, and the spring taking it back.
      const carried = pose.lift - w.z * Math.sin(pose.pitch) + w.x * Math.sin(pose.roll);
      w.steer.position.y = w.y - Math.max(-this.travel, Math.min(this.travel, carried));
    }
  }

  /** Front wheel steering angle (rad, + to the left). */
  get steering(): number {
    return this.steerAngle;
  }

  /** How far each wheel spun so far (rad), for tests. */
  spins(): number[] {
    return this.wheels.map((w) => w.spin.rotation.x);
  }

  dispose(): void {
    for (const w of this.wheels) w.spin.geometry.dispose();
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
