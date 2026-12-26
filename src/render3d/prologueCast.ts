import * as THREE from 'three';
import { PROLOGUE_AT as AT } from '../audio/cineScore';
import { Rng } from '../core/rng';
import { GeoBuilder } from './geo';
import { makeCast, makeDead, passerbyLook } from './props';
import { roomForBodies } from './bodyCache';
import { QUAY } from './docks';
import { gather } from './localTrain';
import { SET_X } from './prologue';
import { Figure, type Look } from './rig';
import { LOOKS } from './familyLooks';
import { zombieLook, zombiePose, type ZombieKind } from './zombieRig';
import type { SceneRide } from './sceneRide';
import { RUN_LANES } from './station';
import { passengerSeat, sitting, takeSeat, type SeatPose } from './seating';

/**
 * The people of "Three Days Before" who act rather than pass by: the sick docker shivering in the
 * back of Raj's taxi; Dr Meera at the casualty door and what sits up on the trolley behind her; the
 * crowd running down the platform with the infected in it; and, at the Gateway, one soldier of the
 * line with his rifle up while people run past him and the dead come off the road.
 */

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const ease = (k: number): number => {
  const x = Math.max(0, Math.min(1, k));
  return x * x * (3 - 2 * x);
};

const DOCKER: Look = {
  skin: '#8a6a56', hair: '#1a1410', hairStyle: 'messy', top: '#e0702a', top2: '#f2c230', topStyle: 'jacket',
  legs: '#2a3450', shoes: '#1c1c1e', extras: ['reflective', 'stubble'], longSleeves: true, wear: 0.4, height: 0.93,
};

/** A man of the cordon seen close: olive fatigues, webbing and a beret. */
const JAWAN: Look = {
  sex: 'm', skin: '#8a5a3e', hair: '#1a1410', hairStyle: 'beret', top: '#556040', top2: '#3e4630', topStyle: 'uniform',
  legs: '#4f5a3a', shoes: '#1c1c1e', longSleeves: true, build: 1.05, extras: ['moustache', 'badge', 'backpack'],
};

const MEERA: Look = { ...(LOOKS.meera as Look), wear: 0.3 };
/** The one on the trolley: a hospital gown. */
const PATIENT: Look = { ...zombieLook('walker', 1), topStyle: 'tshirt', top: '#8fb3ab', legs: '#8fb3ab', shoes: '#7f948c', extras: ['stubble'] };

/** Who runs, and what runs after them: down the platform, and across the plaza at the Gateway. */
function runners(): { platform: Look[]; chasing: Look[]; plaza: Look[]; after: Array<[ZombieKind, Look]> } {
  const rng = new Rng(4711);
  const anyone = (): Look => passerbyLook(rng, true);
  const { student, auntie, rider, guard } = LOOKS as Record<string, Look>;
  return {
    platform: [student!, auntie!, rider!, guard!, anyone(), anyone(), anyone(), anyone(), anyone()],
    chasing: Array.from({ length: 5 }, (_, i) => zombieLook('runner', i)),
    plaza: [anyone(), auntie!, student!, anyone()],
    after: Array.from({ length: 5 }, (_, i): [ZombieKind, Look] => {
      const kind = i % 3 === 2 ? 'walker' : 'runner';
      return [kind, zombieLook(kind, i + 3)];
    }),
  };
}

/**
 * Makes the people of the first film one at a time, a step each, while the menu is up: they are most of the
 * wait after New Game. Stops when there is no room to keep more of them (bodyCache.ts).
 */
export function* prologueAhead(): Generator<void> {
  const r = runners();
  const close = [...Object.values(QUAY), DOCKER, MEERA, PATIENT, JAWAN, ...r.platform, ...r.chasing, ...r.plaza, ...r.after.map(([, look]) => look)];
  const [mat, glow] = [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()];
  for (const look of close) {
    if (!roomForBodies()) break;
    new Figure(look, mat, glow).dispose();
    yield;
  }
  yield* gather();
  yield* makeCast();
  yield* makeDead();
}

/** A figure covering ground: where it is, which way it goes and how fast. */
interface Mover {
  fig: Figure;
  kind: ZombieKind | null;
  x: number;
  z: number;
  /** Metres a second along x and z. */
  vx: number;
  vz: number;
  phase: number;
}

/** Steps turned into a phase: a walk covers 1.4 m a cycle, a run 2.5 m. */
const cadence = (v: number): number => (v * Math.PI * 2) / (v > 2.2 ? 2.5 : 1.4);

/** The fire at a rifle's muzzle: a white heart, a few ragged tongues round it and a warm glow, on a card. */
const flashMaterial = (): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uSeed: { value: 0 }, uPower: { value: 1 } },
    vertexShader: 'varying vec2 vP; void main() { vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
uniform float uSeed;
uniform float uPower;
varying vec2 vP;
void main() {
  float r = length(vP);
  float a = atan(vP.y, vP.x) + uSeed;
  float tongue = 0.34 + 0.2 * abs(sin(a * 2.5)) + 0.14 * sin(a * 3.0 + uSeed * 4.0) + 0.08 * sin(a * 7.0);
  float fire = smoothstep(1.0, 0.25, r / max(tongue * uPower, 0.05));
  float core = smoothstep(0.24 * uPower, 0.04, r);
  float halo = pow(max(1.0 - r, 0.0), 2.4) * 0.3 * uPower;
  vec3 c = vec3(1.0, 0.62, 0.22) * fire + vec3(1.0, 0.95, 0.8) * core + vec3(1.0, 0.6, 0.28) * halo;
  gl_FragColor = vec4(c, 1.0);
}`,
  });

export class PrologueCast {
  private readonly docker: Figure;
  private readonly seat: SeatPose;
  private readonly meera: Figure;
  private readonly patient: Figure;
  private readonly sheet: THREE.Mesh;
  private readonly platform: Mover[] = [];
  private readonly plaza: Mover[] = [];
  private readonly jawan: Figure;
  private readonly flash: THREE.Mesh;
  private readonly flashLight: THREE.PointLight;

  /** `meera`: where she stands. `jawan`: the soldier whose shoulder the last shot looks over. */
  constructor(private readonly scene: THREE.Scene, private readonly mat: THREE.Material, private readonly glow: THREE.Material, taxi: SceneRide, meera: THREE.Vector3, private readonly post: THREE.Vector3) {
    // In the back of the taxi, in the middle of the bench, where the windscreen shows him between the front seats.
    this.docker = new Figure(DOCKER, mat, glow);
    this.docker.setExpression('sad', true);
    this.seat = passengerSeat('classic', 4.05, 1, -0.1, DOCKER.height);
    takeSeat(this.docker, this.seat);
    taxi.group.add(this.docker.root);

    this.meera = new Figure(MEERA, mat, glow);
    this.meera.setExpression('tense', true);
    this.meera.root.position.copy(meera);
    this.meera.root.rotation.y = 0.35;
    scene.add(this.meera.root);
    [this.patient, this.sheet] = this.trolley(meera.x - 1.25, meera.z - 2.6);

    // Down the platform: the crowd, and the ones that are catching it up.
    const X3 = SET_X[3]!;
    const who = runners();
    who.platform.forEach((look, i) => {
      const f = this.add(look);
      f.setExpression('afraid', true);
      this.platform.push({ fig: f, kind: null, x: X3 + RUN_LANES.people[i % 5]! + Math.sin(i * 2.1) * 0.08, z: -15 - i * 2.9, vx: 0, vz: 3.3 + (i % 3) * 0.4, phase: i * 1.7 });
    });
    for (const [i, look] of who.chasing.entries()) this.platform.push({ fig: this.add(look), kind: 'runner', x: X3 + RUN_LANES.dead[i]!, z: -33.6 - i * 3.1, vx: 0, vz: 4.35 - (i % 2) * 0.25, phase: i * 2.3 });

    // At the Gateway: the man with the rifle, people running down on either side of him, the dead after them.
    this.jawan = this.add(JAWAN);
    this.jawan.setExpression('afraid', true);
    this.jawan.torso.add(this.rifle());
    this.flash = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), flashMaterial());
    this.flash.userData.noCast = true;
    this.flash.position.set(0.02, 0.475, 1.12);
    this.jawan.torso.add(this.flash);
    this.flashLight = new THREE.PointLight('#ffc878', 0, 12, 1.6);
    this.flashLight.position.set(post.x, 1.5, post.z - 1.4);
    this.flashLight.userData.power = 90;
    scene.add(this.flashLight);
    const [px, pz] = [post.x, post.z];
    for (const [i, [dx, dz]] of ([[-1.7, -7.5], [1.5, -10], [-2.6, -13], [2.6, -15.5]] as const).entries()) {
      const f = this.add(who.plaza[i]!);
      f.setExpression('afraid', true);
      this.plaza.push({ fig: f, kind: null, x: px + dx, z: pz + dz, vx: dx * 0.04, vz: 3.7 + (i % 2) * 0.5, phase: i * 1.9 });
    }
    for (const [i, [dx, dz]] of ([[0.6, -14.5], [-1.4, -17.5], [-4.2, -16.5], [-6.6, -19.5], [3.4, -20]] as const).entries()) {
      const [kind, look] = who.after[i]!;
      this.plaza.push({ fig: this.add(look), kind, x: px + dx, z: pz + dz, vx: -dx * 0.06, vz: kind === 'walker' ? 1.5 : 4.4, phase: i * 1.3 });
    }
    for (const m of [...this.platform, ...this.plaza]) m.fig.root.visible = false;
    this.jawan.root.visible = false;
  }

  private add(look: Look): Figure {
    const f = new Figure(look, this.mat, this.glow);
    this.scene.add(f.root);
    return f;
  }

  /** A hospital trolley against the wall, and on it one who died in the night: him and the sheet over his chest. */
  private trolley(x: number, z: number): [Figure, THREE.Mesh] {
    const b = new GeoBuilder();
    b.rbox(2.1, 0.09, 0.72, x, 0.86, z, '#aeb8bd', 0.03, 1);
    b.rbox(2.0, 0.09, 0.66, x, 0.94, z, '#5c8f96', 0.04, 1);
    b.rbox(0.42, 0.08, 0.5, x - 0.76, 1.0, z, '#d6dcd8', 0.035, 1);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      b.cylinder(0.022, 0.72, x + sx * 0.9, 0.48, z + sz * 0.3, '#9aa2a6', 8);
      b.cylinder(0.075, 0.04, x + sx * 0.9, 0.2, z + sz * 0.3, '#24262a', 12);
    }
    for (const sz of [-1, 1]) b.tube([[x - 0.35, 0.95, z + sz * 0.36], [x - 0.3, 1.16, z + sz * 0.36], [x + 0.6, 1.16, z + sz * 0.36], [x + 0.65, 0.95, z + sz * 0.36]], 0.014, '#b8c0c4', 0.12, 7);
    // His legs and feet under the sheet, which hangs over the side.
    const linen = '#c9d0cf';
    b.ellipsoid(0.66, 0.2, 0.29, x + 0.38, 1.07, z, linen, 20);
    b.ellipsoid(0.17, 0.27, 0.2, x + 0.83, 1.09, z, linen, 18, 0, 0, 0.25);
    b.rbox(1.24, 0.34, 0.02, x + 0.36, 0.83, z + 0.36, '#bcc4c4', 0.01, 1);
    const still = new THREE.Mesh(b.build(), this.mat);
    still.castShadow = still.receiveShadow = true;
    this.scene.add(still);
    // On his back with his head to -x: his up is -x, his front is up.
    const f = new Figure(PATIENT, this.mat, this.glow);
    const hip = f.torso.getWorldPosition(new THREE.Vector3()).y;
    f.root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, -1), V(-1, 0, 0), V(0, 1, 0)));
    // (His feet are under the sheet's far end, and must not poke through it.)
    for (const foot of [f.footL, f.footR]) foot.scale.setScalar(0.01);
    f.root.position.set(x - 0.06 + hip, 1.12, z);
    this.scene.add(f.root);
    // The sheet over his chest, hinged at the hips; it slips off him as he comes up.
    const c = new GeoBuilder();
    c.ellipsoid(0.34, 0.16, 0.29, -0.26, 0.02, 0, linen, 16);
    const sheet = new THREE.Mesh(c.build(), this.mat);
    sheet.position.set(x - 0.02, 1.06, z);
    this.scene.add(sheet);
    return [f, sheet];
  }

  /** A service rifle, held at the right shoulder: muzzle to +z in the chest's own space. */
  private rifle(): THREE.Mesh {
    const b = new GeoBuilder();
    const steel = '#23262a';
    b.rbox(0.045, 0.075, 0.42, 0.1, 0.46, 0.46, steel, 0.01, 1);
    b.rbox(0.05, 0.07, 0.3, 0.07, 0.465, 0.74, '#5a4630', 0.015, 1);
    b.add(new THREE.CylinderGeometry(0.012, 0.012, 0.4, 8), steel, 0.04, 0.475, 0.96, Math.PI / 2, -0.09, 0);
    b.rbox(0.045, 0.12, 0.3, 0.13, 0.435, 0.16, '#5a4630', 0.02, 1);
    b.rbox(0.03, 0.17, 0.07, 0.09, 0.35, 0.55, steel, 0.01, 1, 0.25);
    b.rbox(0.032, 0.11, 0.045, 0.11, 0.385, 0.36, steel, 0.01, 1, -0.3);
    b.box(0.012, 0.05, 0.02, 0.1, 0.52, 0.34, steel);
    b.box(0.01, 0.05, 0.015, 0.04, 0.505, 1.08, steel);
    const m = new THREE.Mesh(b.build(), this.mat);
    m.castShadow = true;
    return m;
  }

  /** `shot`: which of the six sets is on screen; `t`: the scene's clock. */
  update(shot: number, t: number, dt: number): void {
    if (shot === 1) this.ride(t);
    else if (shot === 2) this.ward(t);
    for (const m of this.platform) m.fig.root.visible = shot === 3;
    if (shot === 3) this.run(this.platform, t, dt, 1, t - AT.lunge);
    const near = shot === 4 && t >= AT.line;
    for (const m of this.plaza) m.fig.root.visible = near;
    this.jawan.root.visible = shot === 4;
    this.flashLight.intensity = 0;
    if (shot === 4) this.stand(t);
    if (near) this.run(this.plaza, t, dt, 0, -1);
  }

  /** He shivers, coughs into his chest, and by the end his head has dropped to one side. */
  private ride(t: number): void {
    const cough = Math.max(0, Math.sin((t - 10.4) * 2.1)) ** 8;
    const gone = ease((t - 15.2) / 1.6);
    const shiver = Math.sin(t * 41) * 0.012 * (1 - gone * 0.7);
    sitting(this.docker, { ...this.seat, lean: this.seat.lean + 0.32 + cough * 0.16 - gone * 0.12 }, shiver * 3, 0);
    this.docker.torso.rotation.z += shiver + gone * 0.16;
    this.docker.head.rotation.x += 0.18 + cough * 0.2;
    this.docker.head.rotation.z += gone * 0.4;
  }

  /** She says it to us; behind her the sheet moves, and sits up; she hears it. */
  private ward(t: number): void {
    const m = this.meera;
    const hears = ease((t - AT.sitUp - 0.7) / 0.45);
    m.pose({ phase: 0, stride: 0, time: t, lean: 0.03 });
    m.head.rotation.y += Math.sin(t * 0.8) * 0.06 - hears * 0.85;
    m.torso.rotation.y -= hears * 0.24;
    m.head.rotation.x += 0.04 + Math.sin(t * 2.7) * 0.025 * (1 - hears);
    if (hears > 0.4 && m.expression !== 'afraid') m.setExpression('afraid');
    // First a twitch, then up in one pull with a catch halfway, and the head goes over to one side.
    const twitch = t > AT.sitUp - 0.9 && t < AT.sitUp - 0.4 ? Math.sin(t * 60) * 0.03 : 0;
    const up = ease((t - AT.sitUp) / 0.55) * 0.55 + ease((t - AT.sitUp - 0.62) / 0.4) * 0.45;
    const p = this.patient;
    p.pose({ phase: 0, stride: 0, time: 0, lean: up * 1.3 + twitch });
    p.head.rotation.set(-0.1 - up * 0.35, up * 0.5, up * 0.42 + twitch * 2);
    p.legL.rotation.set(0, 0, 0);
    p.legR.rotation.set(0, 0, 0);
    for (const a of [p.armL, p.armR]) a.rotation.x = -up * 0.5;
    this.sheet.scale.set(1 - up * 0.72, 1 - up * 0.35, 1 - up * 0.1);
  }

  private run(list: readonly Mover[], t: number, dt: number, y: number, lunge: number): void {
    list.forEach((m, i) => {
      const v = Math.hypot(m.vx, m.vz);
      m.x += m.vx * dt;
      m.z += m.vz * dt;
      m.phase += dt * cadence(v);
      const r = m.fig.root;
      r.position.set(m.x, y, m.z);
      r.rotation.y = Math.atan2(m.vx, m.vz);
      if (!m.kind) m.fig.pose({ phase: m.phase, stride: 1, run: Math.min(1, (v - 1.8) / 1.6), time: t + i, lean: 0.05 });
      else {
        // The first of them goes for whoever holds the camera.
        const jump = i === list.findIndex((q) => q.kind) && lunge >= 0;
        zombiePose(m.fig, m.kind, m.phase, t + i, { lunge: jump ? Math.max(0.001, 0.8 - lunge) : 0, stagger: 0, windup: 0.8, move: 1, alert: 1 });
        m.fig.unsnap(dt);
      }
    });
  }

  /** Rifle up, two shots, and he gives half a step as they come on. */
  private stand(t: number): void {
    const f = this.jawan;
    const kick = AT.shots.reduce((k, at) => Math.max(k, t >= at ? Math.exp(-(t - at) * 16) : 0), 0);
    const back = ease((t - AT.shots[1]! - 0.2) / 0.5);
    f.root.position.set(this.post.x, 0, this.post.z + back * 0.35);
    f.root.rotation.y = Math.PI + 0.26;
    f.pose({ phase: 0, stride: 0, time: t, lean: 0.1 - kick * 0.07 });
    f.legL.rotation.x = -0.3;
    f.legR.rotation.x = 0.26;
    f.shinL.rotation.x = 0.24;
    f.torso.rotation.y += Math.sin(t * 1.9) * 0.05;
    f.head.rotation.set(0.06, 0.1, -0.12);
    f.hand('R', { at: V(0.11, 0.37, 0.35), fingers: V(-0.2, 0.25, 1), palm: V(-1, 0, 0), pole: V(1, -0.6, -0.4) }, 1, [0.8, 0.8, 0.6]);
    f.hand('L', { at: V(0.05, 0.43, 0.72), fingers: V(0.5, 0.2, 1), palm: V(0.3, 1, 0), pole: V(-0.6, -1, 0) }, 1, [0.6, 0.6, 0.5]);
    this.flash.visible = kick > 0.2;
    const u = (this.flash.material as THREE.ShaderMaterial).uniforms;
    u.uSeed!.value = Math.floor(t * 40) * 1.7;
    u.uPower!.value = 0.55 + kick * 0.6;
    this.flashLight.intensity = 90 * kick;
  }
}
