import * as THREE from 'three';
import { contactShadow } from './shadows';
import { DogBody, type DogCoat } from './dogBody';
import { GeoBuilder } from './geo';
import { Figure, figureMaterial } from './rig';
import { skinIn } from './posedBody';

/** Sheru, and every other dog: the joints of one body and how it stands, runs, sits and barks. */

/** Everything Sheru can be doing at once, each 0..1 unless said otherwise. */
export interface DogPose {
  /** Legs: radians, 2π per stride. */
  phase: number;
  /** 0 standing, 1 a full walk or trot. */
  stride: number;
  /** 0 walking, 1 flat out. */
  run: number;
  time: number;
  /** Counts down while he barks (seconds). */
  bark: number;
  /** How hard the tail goes: 0 still, 1 happy, 1.6 overjoyed. */
  wag: number;
  sit: number;
  /** Lying down, head up, forelegs out; and how far his chin has gone down on his paws. */
  lie: number;
  chin: number;
  /** Nose to the ground. */
  sniff: number;
  /** Something is wrong: stiff, head up, ears forward, tail raised and still. */
  alert: number;
  /** Teeth showing: head low, shoulders down, ears back. */
  growl: number;
  /** Hind leg up against a post. */
  mark: number;
  /** Shaking himself off, nose to tail. */
  shake: number;
  /** Turns the head: radians, + to his left; and up or down (+ down). */
  look: number;
  nod: number;
  /** Nose to the sky. */
  howl: number;
}

const DOG_REST_POSE: DogPose = { phase: 0, stride: 0, run: 0, time: 0, bark: 0, wag: 1, sit: 0, lie: 0, chin: 0, sniff: 0, alert: 0, growl: 0, mark: 0, shake: 0, look: 0, nod: 0, howl: 0 };
const DOG_COAT: DogCoat = { coat: '#a87440', light: '#dccbb0', saddle: '#5c3f27' };
const DOG_X = new THREE.Vector3(1, 0, 0);
const DOG_Y = new THREE.Vector3(0, 1, 0);
const DOG_Z = new THREE.Vector3(0, 0, 1);

/** The worn red collar with its brass tag, round the base of the neck (shared by every Sheru). */
let collarGeo: THREE.BufferGeometry | null = null;
function dogCollar(): THREE.BufferGeometry {
  if (!collarGeo) {
    const b = new GeoBuilder();
    const wasSoft = GeoBuilder.soft;
    GeoBuilder.soft = true;
    // An oval square to the neck, fitted to the baked mesh there.
    const ring: Array<[number, number, number]> = [];
    for (let i = 0; i <= 20; i++) {
      const t = (i / 20) * Math.PI * 2;
      const v = Math.sin(t) * 0.142 - 0.007;
      ring.push([Math.cos(t) * 0.087, 0.63 - 0.57 * v, 0.4 + 0.82 * v]);
    }
    ring.pop();
    b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ring.map((p) => new THREE.Vector3(...p)), true), 28, 0.013, 7, true), '#a3261d', 0, 0, 0);
    b.ellipsoid(0.016, 0.02, 0.008, 0, 0.527, 0.52, '#c9a040', 8);
    GeoBuilder.soft = wasSoft;
    collarGeo = b.build();
  }
  return collarGeo;
}

/**
 * Sheru: an Indian pariah dog (an "indie"), lean, ears up, tail curled over the back. His body and
 * gaits come from dogBody.ts; this class mixes them and lays what he feels on top: the look of the
 * head, the set of the ears and tail, sitting, lying down, growling, a leg up against a post.
 */
export class Dog {
  readonly root = new THREE.Group();
  readonly head: THREE.Bone;
  private readonly body: DogBody;
  private readonly coat: DogCoat;
  private readonly at: DogPose = { ...DOG_REST_POSE };
  /** World (root-local) rotation and position of each bone, refreshed by `fk`. */
  private readonly wq = new Map<THREE.Object3D, THREE.Quaternion>();
  private readonly wp = new Map<THREE.Object3D, THREE.Vector3>();
  private readonly q1 = new THREE.Quaternion();
  private readonly q2 = new THREE.Quaternion();

  /** `skinned` false: he is about to be baked still (in the SUV), so no patch under him. */
  /** His skin as it is now, in the space of `within`. */
  skinIn(within: THREE.Object3D): THREE.Vector3[] {
    return skinIn(this.body.mesh, within);
  }

  get skin(): THREE.SkinnedMesh {
    return this.body.mesh;
  }

  /** Where the middle of his neck is in the world, and which way it runs, up towards the head. */
  neck(at: THREE.Vector3, along: THREE.Vector3): void {
    this.body.bone('Neck1').getWorldPosition(at);
    this.head.getWorldPosition(along).sub(at);
    at.addScaledVector(along, 0.42);
    along.normalize();
  }

  constructor(baseMat: THREE.Material, coat: DogCoat = DOG_COAT, skinned = true) {
    this.body = new DogBody(figureMaterial(baseMat), coat, coat.stray ? null : dogCollar());
    this.coat = coat;
    this.root.add(this.body.root);
    this.head = this.body.bone('Head');
    for (const b of this.body.bones) {
      this.wq.set(b, new THREE.Quaternion());
      this.wp.set(b, new THREE.Vector3());
    }
    // The patch under him, long like his body, so he stands on the ground rather than over it.
    if (skinned && Figure.contactShadows) {
      const c = contactShadow(Figure.contactStrength * 0.9);
      c.scale.set(0.42, 1, 0.95);
      c.position.set(0, 0.035, 0.05);
      this.root.add(c);
    }
    this.act({});
  }

  /** The short form, for scenes: a gait, a bark, a wag and a sit. */
  pose(phase: number, stride: number, time: number, bark: number, wag = 1, sit = 0): void {
    this.act({ phase, stride, time, bark, wag, sit });
  }

  private fk(): void {
    for (const b of this.body.bones) {
      const q = this.wq.get(b)!;
      const p = this.wp.get(b)!;
      const par = b.parent && this.wq.get(b.parent);
      if (!par) {
        q.copy(b.quaternion);
        p.copy(b.position);
      } else {
        q.copy(par).multiply(b.quaternion);
        p.copy(b.position).applyQuaternion(par).add(this.wp.get(b.parent!)!);
      }
    }
  }

  /** Turns a bone by `angle` about an axis of the dog (not of the bone). */
  private turn(b: THREE.Bone, axis: THREE.Vector3, angle: number): void {
    if (Math.abs(angle) < 1e-4) return;
    const par = b.parent && this.wq.get(b.parent);
    this.q1.setFromAxisAngle(axis, angle);
    if (par) {
      this.q2.copy(par).invert();
      this.q1.premultiply(this.q2).multiply(par);
    }
    b.quaternion.premultiply(this.q1);
  }

  /** Swings the bone so that the line from it to `child` points at `angle` (0 ahead, π/2 up). */
  private aim(b: THREE.Bone, child: THREE.Bone, angle: number, k: number): void {
    this.fk();
    const p = this.wp.get(b)!;
    const c = this.wp.get(child)!;
    let d = angle - Math.atan2(c.y - p.y, c.z - p.z);
    d = Math.atan2(Math.sin(d), Math.cos(d));
    // About +x a turn takes +y towards +z, the other way round from this angle.
    this.turn(b, DOG_X, -d * k);
  }

  act(p: Partial<DogPose>): void {
    const a = Object.assign(this.at, DOG_REST_POSE, p);
    const B = this.body;
    const bone = (n: Parameters<DogBody['bone']>[0]): THREE.Bone => B.bone(n);
    const stride = THREE.MathUtils.clamp(a.stride, 0, 1);
    const run = THREE.MathUtils.clamp(a.run, 0, 1) * stride;
    const still = 1 - stride;
    const down = THREE.MathUtils.clamp(Math.max(a.sit, a.lie), 0, 1) * still;
    const lie = down > 0 ? (THREE.MathUtils.clamp(a.lie, 0, 1) * still) / Math.max(down, 1e-3) : 0;
    const sniff = THREE.MathUtils.clamp(a.sniff, 0, 1) * (1 - down);
    const u = a.phase / (Math.PI * 2);
    B.play([
      { clip: 'Idle', u: a.time / 3.33, w: still * (1 - sniff) + 0.001 },
      { clip: 'Eating', u: a.time / 2.5, w: still * sniff },
      { clip: 'Walk', u, w: stride * (1 - run) },
      { clip: 'Gallop', u, w: run },
    ]);
    this.fk();
    const back = bone('Back');
    if (down > 0.005) this.settle(down, lie, a.chin);
    // Nose down on the move: the neck drops while the legs keep walking.
    const drop = sniff * stride;
    const low = a.growl * (1 - down);
    if (drop > 0 || low > 0) {
      for (const n of ['Neck1', 'Neck2', 'Neck3'] as const) this.turn(bone(n), DOG_X, drop * 0.42 + low * 0.2);
      this.fk();
      this.turn(bone('Head'), DOG_X, drop * 0.15 - low * 0.42);
      back.position.y -= low * 0.03;
    }
    // Head: up when alert, thrown up with each bark, and wherever he is looking.
    const bk = a.bark > 0 ? Math.abs(Math.sin(a.bark * 13)) : 0;
    const yaw = THREE.MathUtils.clamp(a.look, -1.35, 1.35);
    this.fk();
    this.turn(bone('Neck1'), DOG_Y, yaw * 0.22);
    this.turn(bone('Neck1'), DOG_X, -a.alert * 0.16 + bk * 0.1);
    this.fk();
    this.turn(bone('Neck3'), DOG_Y, yaw * 0.28);
    this.fk();
    this.turn(this.head, DOG_Y, yaw * 0.5);
    this.turn(this.head, DOG_X, a.nod - bk * 0.42 + a.alert * 0.1);
    this.turn(this.head, DOG_Z, Math.sin(a.time * 0.37) * 0.05 * still);
    if (bk > 0) back.position.z += bk * 0.018;
    // A howl: the whole neck goes up, and the nose after it, trembling with the breath.
    if (a.howl > 0) {
      const h = a.howl * (1 + Math.sin(a.time * 23) * 0.015);
      for (const [n, by] of [['Neck1', 0.3], ['Neck2', 0.26], ['Neck3', 0.24], ['Head', 0.42]] as const) {
        this.fk();
        this.turn(bone(n), DOG_X, -by * h);
      }
    }
    // Ears: pricked forward when alert, laid back in a growl or flat out, one flicking now and then.
    const back1 = Math.max(a.growl, run * 0.8) * 0.75 - a.alert * 0.2 + (a.wag > 1.2 ? 0.3 : 0);
    const flick = Math.pow(Math.max(0, Math.sin(a.time * 0.9)), 40) * 0.5;
    this.fk();
    for (const [n, f] of [['Ear1L', flick], ['Ear1R', 0]] as const) this.turn(bone(n), DOG_X, -back1 - f);
    if (this.coat.fold) {
      this.fk();
      for (const [n, k] of [['Ear2L', 0], ['Ear2R', 1]] as const) this.turn(bone(n), DOG_X, this.coat.fold[k]! * 1.9);
    }
    // The mouth: wide on a bark, a crack in a growl, and he pants when he has been running.
    const pant = Math.max(run, a.wag > 1.1 ? 0.5 : 0) * (1 - a.growl) * (1 - sniff);
    B.gape(Math.max(bk * 0.62, a.growl * (0.17 + Math.sin(a.time * 31) * 0.02), pant * (0.24 + Math.sin(a.time * 15) * 0.05), a.howl * 0.4));
    // Tail: wags from the root, stiff and high on guard, low when he slinks.
    const wag = Math.sin(a.time * (7 + a.wag * 6)) * 0.42 * a.wag * (1 - a.alert * 0.85) * (1 - a.growl);
    // (A tail that hangs down has nowhere to hang on the floor.)
    const hang = (this.coat.drop ?? 0) * (1 - down * lie);
    this.turn(bone('Tail1'), DOG_Y, wag);
    this.turn(bone('Tail1'), DOG_X, a.alert * 0.25 - a.growl * 0.7 - hang * 1.5);
    if (hang > 0.001) {
      this.fk();
      this.turn(bone('Tail2'), DOG_X, -hang * 0.9);
      this.fk();
      this.turn(bone('Tail3'), DOG_X, -hang * 1.1);
    }
    this.fk();
    this.turn(bone('Tail2'), DOG_Y, wag * 0.7);
    if (a.wag > 1.1) this.turn(back, DOG_Y, -wag * 0.12);
    // A hind leg cocked against a post, weight on the other three.
    if (a.mark > 0) {
      const m = a.mark * still;
      this.turn(back, DOG_Z, m * 0.14);
      this.fk();
      this.turn(bone('BackLegL'), DOG_Z, m * 1.15);
      this.fk();
      this.turn(bone('BackLowerLegL'), DOG_X, m * 0.7);
    }
    // Shaking himself off, from the head back.
    if (a.shake > 0) {
      const s = a.shake * Math.sin(a.time * 34);
      this.fk();
      this.turn(back, DOG_Z, s * 0.16);
      this.turn(bone('Neck1'), DOG_Z, s * 0.4);
      this.turn(bone('Ear1L'), DOG_Z, s * 0.6);
      this.turn(bone('Ear1R'), DOG_Z, s * 0.6);
    }
  }

  /** Folds him down: haunches under him, forelegs straight (a sit) or out in front (lying down). */
  private settle(k: number, lie: number, chin: number): void {
    const B = this.body;
    const back = B.bone('Back');
    const mix = (s: number, l: number): number => s + (l - s) * lie;
    back.position.y -= mix(0.3, 0.36) * k;
    back.position.z -= mix(0.03, 0) * k;
    // (Lying, his chest is up on his elbows and his haunches are on the floor.)
    this.turn(back, DOG_X, -mix(0.66, 0.17) * k);
    this.fk();
    // The head comes back to level.
    for (const n of ['Torso3', 'Neck1'] as const) {
      this.turn(B.bone(n), DOG_X, mix(0.18, 0.05) * k);
      this.fk();
    }
    this.turn(B.bone('Neck3'), DOG_X, mix(0.2, 0) * k);
    for (const s of ['L', 'R'] as const) {
      const up = B.bone(`FrontUpperLeg${s}`);
      const lo = B.bone(`FrontLowerLeg${s}`);
      const paw = B.bone(`FF${s}`);
      this.aim(up, lo, mix(-1.72, -0.95), k);
      this.aim(lo, paw, mix(-1.5, -0.06), k);
      const th = B.bone(`BackLeg${s}`);
      const kn = B.bone(`BackUpperLeg${s}`);
      const ho = B.bone(`BackLowerLeg${s}`);
      const hp = B.bone(`FFB${s}`);
      this.aim(th, kn, mix(1.15, 0.3), k);
      this.aim(kn, ho, mix(-2.0, -2.75), k);
      this.aim(ho, hp, -0.16, k);
      // Haunches spread a little, as the weight comes down on them.
      this.fk();
      this.turn(th, DOG_Y, (s === 'L' ? 1 : -1) * 0.16 * k);
    }
    if (chin > 0) {
      for (const [n, by] of [['Torso3', 0.12], ['Neck1', 0.5], ['Neck2', 0.4], ['Neck3', 0.3], ['Head', -1.0]] as const) {
        this.fk();
        this.turn(B.bone(n), DOG_X, by * chin * lie * k);
      }
    }
    // The tail lies out behind instead of curling into the floor.
    this.fk();
    this.turn(B.bone('Tail1'), DOG_X, mix(0.5, 0.1) * k);
    this.fk();
    // Lying, he lets it go flat on the floor.
    if (lie > 0) {
      for (const [n, by] of [['Tail1', -1.35], ['Tail2', -0.3], ['Tail3', -0.25]] as const) {
        this.turn(B.bone(n), DOG_X, by * lie * k);
        this.fk();
      }
    }
  }

  dispose(): void {
    this.body.dispose();
  }
}
