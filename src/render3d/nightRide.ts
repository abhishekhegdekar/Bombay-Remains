/**
 * The last night on the road, told from inside the moving SUV: the family in their seats, the road
 * running away under them, lamps going by one at a time, the car that overtakes with Lara's note
 * in its windscreen, and what is standing in the headlights. The SUV stays at the origin with its
 * nose to -z; everything else goes past it.
 */
import * as THREE from 'three';
import type { Speaker } from '../data/campaign';
import { Rng } from '../core/rng';
import { HaloLayer } from './atmosphere';
import { LightBeam } from './beam';
import type { BeatName, View } from './blocking';
import { shapedCar } from './cars';
import { regionTree, type Region } from './checkpoints';
import { CrowdBuilder, crowdMesh, CrowdMode } from './crowd';
import { GeoBuilder, setMesh } from './geo';
import { speech } from './poses';
import { quilt } from './drape';
import { Dog } from './dogRig';
import { Figure, figureMaterial, type Expression, type Look } from './rig';
import { LOOKS } from './familyLooks';
import { skinIn } from './posedBody';
import { zombieLook } from './zombieRig';
import { contactShadow } from './shadows';
import { SceneRide, type RideSky } from './sceneRide';
import { driverSeat, passengerSeat, sitting, takeSeat, type SeatPose } from './seating';
import { Surf } from './surfaces';

export const SUV_LEN = 4.6;
/** The road repeats every so many metres, and this many lengths of it are laid. */
const CHUNK = 48;
const CHUNKS = 4;
/** Metres a second. */
const SPEED = 15;
/** How far off the crowd in the headlights is when it is seen, and where the SUV has slowed to by then. */
const CROWD_FAR = -54;
const CROWD_NEAR = -17;

/** How high the top of the back seat is. */
const BENCH = 0.905;

const smooth = (a: number, b: number, v: number): number => {
  const u = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Bags go in the back: somebody sitting down has nothing on their shoulders. */
const seatedLook = (l: Look): Look => ({ ...l, rightArm: true, fist: undefined, extras: [...(l.extras ?? []).filter((e) => e !== 'satchel' && e !== 'backpack' && e !== 'torch'), 'seated'] });

/** Lara's note, in her own hand: big wobbly capitals, and Sheru underneath. */
function noteTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  [c.width, c.height] = [256, 176];
  const g = c.getContext('2d')!;
  g.fillStyle = '#f6f1e0';
  g.fillRect(0, 0, 256, 176);
  g.strokeStyle = 'rgba(80,120,190,0.35)';
  for (let y = 34; y < 176; y += 26) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(256, y);
    g.stroke();
  }
  g.fillStyle = '#c8322a';
  g.font = 'bold 30px "Comic Sans MS", "Chalkboard SE", "Comic Neue", cursive, sans-serif';
  const line = (s: string, y: number, seed: number): void => {
    let x = 14;
    for (const [i, ch] of [...s].entries()) {
      g.save();
      g.translate(x, y + Math.sin(i * 2.3 + seed) * 3);
      g.rotate(Math.sin(i * 1.7 + seed) * 0.12);
      g.fillText(ch, 0, 0);
      g.restore();
      x += g.measureText(ch).width + 1.5;
    }
  };
  line('Head for the', 40, 1);
  line('CAMP!', 74, 2);
  g.fillStyle = '#2a4a8a';
  line('Lara + Sheru', 112, 4);
  // Sheru, as she draws him.
  g.strokeStyle = '#8a5a2a';
  g.lineWidth = 5;
  g.lineJoin = g.lineCap = 'round';
  g.beginPath();
  for (const [i, [x, y]] of ([[96, 164], [98, 142], [146, 140], [148, 164], [146, 140], [156, 126], [174, 130], [172, 138], [156, 142], [96, 142], [84, 126]] as const).entries()) (i ? g.lineTo(x, y) : g.moveTo(x, y));
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

interface Rider {
  who: Speaker;
  fig: Figure;
  seat: SeatPose;
}

export class NightRide {
  private readonly suv = new THREE.Group();
  private readonly riders: Rider[] = [];
  private readonly dog: Dog;
  private readonly chunks: THREE.Group[] = [];
  private readonly passing = new THREE.PointLight('#ffb36b', 0, 26, 1.3);
  private readonly other: SceneRide;
  private readonly otherLamps: THREE.Mesh | null;
  private readonly crowd = new THREE.Group();
  /** The glare of its own lamps, for whoever is out in front of it. */
  private readonly flare: THREE.Object3D | null;
  private readonly ride: SceneRide;
  private gone = 0;
  private who: Speaker = 'narrator';
  private beat: BeatName | null = null;
  private bark = 0;
  /** How far through waking up Lara and Sheru are: once awake they stay awake. */
  private awake = 0;
  /** What Tanvi has put over her. It slides off as she sits up. */
  private quilt: THREE.Mesh | null = null;

  constructor(scene: THREE.Scene, private readonly mat: THREE.Material, glowMat: THREE.Material, paint: string | undefined, region: Region | undefined, sky: RideSky) {
    this.ride = new SceneRide('rig', paint, mat, sky);
    this.ride.lamps(1, 0.3);
    this.suv.add(this.ride.group);
    const under = contactShadow(0.55);
    under.position.y = 0.02;
    under.scale.set(2.6, 1, 5.2);
    this.suv.add(under);
    // Main beam: one light on the road for the pair of lamps, and the two shafts in the dust.
    // (Lamps are aimed so that the road is lit evenly a long way out: no falloff, or it is white by the bumper with a hard edge.)
    const head = new THREE.SpotLight('#ffedc2', 11, 60, 0.62, 1, 0);
    head.position.set(0, 1.0, -2.45);
    head.target.position.set(0, 0.2, -14);
    this.suv.add(head, head.target);
    const flare = new HaloLayer();
    for (const x of [-0.62, 0.62]) {
      const beam = new LightBeam(10, 1.9, '#fff0cc');
      beam.mesh.position.set(x, 0.98, -2.45);
      beam.mesh.rotation.set(0.05, Math.PI, 0);
      beam.strength = 0.14;
      this.suv.add(beam.mesh);
      flare.add(x, 0.98, -2.5, 0.8, '#ffe9b8');
    }
    const f = flare.build(0.9);
    if (f) this.suv.add(f);
    this.flare = f;
    // The dials on their faces, and a little of the roof lamp.
    const dials = new THREE.PointLight('#9fd8d0', 0.55, 2.2, 1.4);
    dials.position.set(0.1, 1.2, -0.95);
    const dome = new THREE.PointLight('#ffd9a0', 0.62, 2.8, 1.4);
    dome.position.set(0, 1.62, 0.2);
    this.suv.add(dials, dome);

    const wheel = driverSeat('suv', SUV_LEN);
    const sit = (who: Speaker, look: Look, seat: SeatPose, grip: readonly [number, number, number]): void => {
      const fig = new Figure(seatedLook(look), mat);
      fig.setFingers('L', ...grip);
      fig.setFingers('R', ...grip);
      takeSeat(fig, seat);
      this.suv.add(fig.root);
      this.riders.push({ who, fig, seat });
    };
    sit('raj', LOOKS.raj, wheel, [0.7, 0.92, 0.95]);
    sit('tanvi', LOOKS.tanvi, passengerSeat('suv', SUV_LEN, 0, -wheel.x), [0.25, 0.3, 0.35]);
    sit('lara', LOOKS.lara, passengerSeat('suv', SUV_LEN, 1, 0.5, LOOKS.lara.height ?? 1), [0.25, 0.3, 0.35]);
    this.dog = new Dog(mat, undefined, false);
    this.dog.root.scale.setScalar(0.85);
    this.suv.add(this.dog.root);
    scene.add(this.suv);

    for (let i = 0; i < CHUNKS; i++) {
      const c = this.stretch(i, region, glowMat);
      this.chunks.push(c);
      scene.add(c);
    }
    scene.add(this.passing);

    // A family's old saloon, with a sheet of paper taped inside its windscreen.
    this.other = new SceneRide(() => {
      const b = new GeoBuilder();
      shapedCar(b, 0, 0, { style: 'sedan', len: 4.3, body: '#9a3f36', vintage: true });
      return b.build();
    }, undefined, mat, sky);
    this.other.lamps(1, 0.4);
    const lamps = new HaloLayer();
    for (const x of [-0.6, 0.6]) lamps.add(x, 0.68, -2.2, 1.0, '#fff0c8');
    this.otherLamps = lamps.build(1);
    if (this.otherLamps) this.other.group.add(this.otherLamps);
    const tail = new HaloLayer();
    for (const x of [-0.62, 0.62]) tail.add(x, 0.72, 2.2, 0.5, '#ff3a24');
    const tm = tail.build(0.9);
    if (tm) this.other.group.add(tm);
    const shade = contactShadow(0.5);
    shade.position.y = 0.02;
    shade.scale.set(2.3, 1, 4.8);
    this.other.group.add(shade);
    this.tape(this.other.group);
    this.other.group.visible = false;
    scene.add(this.other.group);

    this.buildCrowd(glowMat);
    scene.add(this.crowd);
    this.pose(0, 0);
    this.cover();
  }

  /** Lara's quilt, from the shoulder down, over her knees and a corner of Sheru. */
  private cover(): void {
    const { fig, seat } = this.riders.find((r) => r.who === 'lara')!;
    if (!fig.body) return;
    const out = new Set([fig.head, fig.armR, fig.foreR, fig.handR] as unknown as THREE.Bone[]);
    const edge = seat.foot[2] + 0.14;
    const b = new GeoBuilder();
    quilt(b, [...skinIn(fig.body, this.suv, out), ...this.dog.skinIn(this.suv)], {
      x: [0.2, 0.74], z: [edge - 0.17, seat.hipZ + 0.19], patch: 0.096, thread: '#e8dcc0',
      floor: (_x, z) => (z > edge ? BENCH : BENCH - (edge - z) * 1.6),
      patches: ['#7a3a40', '#c09a58', '#48606c', '#a8654a', '#6a7052', '#cdbd9c'],
    });
    this.quilt = setMesh(b, figureMaterial(this.mat));
    this.suv.add(this.quilt);
  }

  /** The note goes on the glass wherever this car's glass is, lying along it. */
  private tape(car: THREE.Group): void {
    car.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(V(-0.34, 1.13, -4), V(0, 0, 1));
    const hit = ray.intersectObject(car, true).find((h) => h.face && h.face.normal.y > 0.2);
    const note = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.29), new THREE.MeshBasicMaterial({ map: noteTexture(), color: '#c9c0ac' }));
    const n = hit ? hit.face!.normal.clone().transformDirection(hit.object.matrixWorld) : V(0, 0.55, -0.83);
    const at = hit ? hit.point : V(-0.34, 1.13, -0.6);
    note.position.copy(at).addScaledVector(n, 0.012);
    note.lookAt(note.position.clone().add(n));
    note.rotateZ(0.06);
    car.add(note);
  }

  /** One stretch of the highway: tar, paint, verges, a lamp that still works, one that does not, trees, and a few of the dead. */
  private stretch(i: number, region: Region | undefined, glowMat: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    const rng = new Rng(4100 + i * 17);
    const b = new GeoBuilder();
    const glow = new GeoBuilder();
    const m = CHUNK / 2;
    b.surface = Surf.Sand;
    const dirt = region === 'coast' ? '#5e4636' : '#4a4234';
    for (const s of [-1, 1]) b.box(60, 0.02, CHUNK, s * 35.2, -0.02, m, dirt);
    b.surface = Surf.Asphalt;
    b.box(10.6, 0.04, CHUNK, 1.4, -0.012, m, '#34353a');
    b.surface = Surf.None;
    for (let z = 1.5; z < CHUNK; z += 6) b.box(0.14, 0.012, 3, 1.75, 0.012, z + 1.5, '#cfcac0');
    for (const x of [-3.5, 6.3]) b.box(0.12, 0.012, CHUNK, x, 0.012, m, '#b8b3a8');
    b.surface = Surf.Generic;
    // Stones along the edge, white and black by turns.
    for (let z = 3; z < CHUNK; z += 6) b.rbox(0.16, 0.42, 0.16, -4.6, 0.2, z, (z / 3) % 4 === 1 ? '#d8d4c8' : '#c8a028', 0.03, 1);
    for (const [z, lit] of [[m, true], [m - 24, false]] as const) {
      b.cylinder(0.09, 6.4, -5.4, 3.2, z + 0.01, '#6f747a', 12, 0.055);
      b.tube([[-5.4, 6.3, z], [-5.2, 6.75, z], [-3.7, 6.85, z]], 0.045, '#6f747a', 0.2, 6);
      b.rbox(0.66, 0.1, 0.24, -3.5, 6.82, z, '#4c5054', 0.03, 1);
      if (lit) glow.box(0.5, 0.03, 0.18, -3.5, 6.76, z, '#ffd9a0');
    }
    for (let q = 0; q < 6; q++) {
      const side = q % 2 ? 1 : -1;
      regionTree(b, rng, region, side * rng.range(10, 19) + 1.4, 4 + q * 8 + rng.range(-2, 2), rng.range(0.8, 1.2));
    }
    for (let q = 0; q < 9; q++) {
      const r = rng.range(0.3, 0.6);
      b.surface = Surf.Leaf;
      b.puff(r, (q % 2 ? 1 : -1) * rng.range(6.2, 9) + 1.4, r * 0.45, rng.range(1, CHUNK - 1), region === 'coast' ? '#4f6a34' : '#6a6440', 0.75, q);
    }
    b.surface = Surf.Generic;
    // Fixed to the mesh, so the tar runs past under them and does not slide over itself.
    const road = setMesh(b, figureMaterial(this.mat));
    road.receiveShadow = true;
    g.add(road, new THREE.Mesh(glow.build(), glowMat));
    const halo = new HaloLayer();
    halo.add(-3.5, 6.7, m, 1.7, '#ffb36b');
    const hm = halo.build(1);
    if (hm) g.add(hm);
    const dead = new CrowdBuilder();
    for (let q = 0; q < 4; q++) {
      const side = q % 2 ? 1 : -1;
      dead.add(new Figure(zombieLook(q === 3 ? 'runner' : 'walker', rng.int(0, 60)), this.mat, undefined, 'crowd'), side * rng.range(6.6, 9) + 1.4, 5 + q * 11 + rng.range(-3, 3), -side * rng.range(0.9, 2.1), { mode: CrowdMode.ZombieIdle, seed: rng.next() });
    }
    g.add(crowdMesh(dead.build()));
    return g;
  }

  /** What is standing across the road: all of them turned this way, and their eyes. */
  private buildCrowd(glowMat: THREE.Material): void {
    const rng = new Rng(77);
    const low = GeoBuilder.lowDetail || !GeoBuilder.facade;
    const c = new CrowdBuilder();
    const eyes = new GeoBuilder();
    const shine = new HaloLayer();
    for (let i = 0; i < (low ? 22 : 40); i++) {
      const row = i % 5;
      const x = -6.6 + ((i * 0.618) % 1) * 16 + rng.range(-0.3, 0.3);
      const z = -row * 1.5 - rng.range(0, 0.9);
      const look = zombieLook(i % 9 === 4 ? 'brute' : i % 4 === 1 ? 'runner' : 'walker', rng.int(0, 60));
      const f = new Figure(look, this.mat, undefined, 'crowd');
      const h = 1.62 * (look.height ?? 1);
      const yaw = Math.atan2(-x, -z + 20) + rng.range(-0.15, 0.15);
      c.add(f, x, z, yaw, { mode: CrowdMode.ZombieIdle, seed: rng.next() });
      // Well out in front of the face, which nods and rolls behind them.
      const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
      for (const e of [-1, 1]) {
        const [ex, ez] = [x + fx * 0.26 + fz * e * 0.042, z + fz * 0.26 - fx * e * 0.042];
        eyes.ellipsoid(0.024, 0.024, 0.024, ex, h - 0.03, ez, '#f2ffc8', 6);
        shine.add(ex, h - 0.03, ez, 0.17, '#d8ff8a');
      }
    }
    this.crowd.add(crowdMesh(c.build()), new THREE.Mesh(eyes.build(), glowMat));
    const m = shine.build(0.9);
    if (m) this.crowd.add(m);
    this.crowd.visible = false;
  }

  /** The shot for a line that has none of its own: through the windscreen, on whoever is talking. */
  view(who: Speaker, tall: boolean): View {
    const back = tall ? 0.75 : 0;
    if (who === 'raj') return { from: [-0.42, 1.62, -2.75 - back], to: [-0.3, 1.6, -2.5 - back], look: [0.24, 1.4, -0.3] };
    if (who === 'tanvi') return { from: [0.42, 1.62, -2.75 - back], to: [0.3, 1.6, -2.5 - back], look: [-0.24, 1.4, -0.3] };
    if (who === 'lara' || who === 'sheru') return { from: [-0.1, 1.66, -0.5], to: [-0.08, 1.63, -0.38], look: [0.24, 1.2, 0.9] };
    return { from: [0.05, 1.7, -3.3 - back], to: [0.05, 1.66, -2.9 - back], look: [0, 1.36, 0] };
  }

  line(who: Speaker, beat: BeatName | null, face: (w: Speaker) => Expression): void {
    [this.who, this.beat] = [who, beat];
    if (who === 'sheru') this.bark = 0.9;
    if (beat === 'glass' || beat === 'growl' || beat === 'eyes') this.awake = 1;
    for (const r of this.riders) r.fig.setExpression(face(r.who));
  }

  update(dt: number, t: number, lineT: number): void {
    // Everything goes by at the speed of the SUV, which drops as the headlights find the crowd.
    const slow = this.beat === 'eyes';
    const reach = CROWD_NEAR - CROWD_FAR;
    const v = slow ? (reach / 3.2) * Math.exp(-lineT / 3.2) : SPEED;
    this.gone += v * dt;
    this.crowd.visible = slow;
    if (this.flare) this.flare.visible = !slow;
    this.crowd.position.z = CROWD_FAR + reach * (1 - Math.exp(-lineT / 3.2));
    let near = Infinity;
    for (const [i, c] of this.chunks.entries()) {
      c.position.z = ((i * CHUNK + this.gone) % (CHUNK * CHUNKS)) - CHUNK * (CHUNKS - 1);
      const lamp = c.position.z + CHUNK / 2;
      if (Math.abs(lamp) < Math.abs(near)) near = lamp;
    }
    // One lamp after another: over the bonnet, through the cabin, out at the back.
    this.passing.position.set(-3.5, 6.2, near);
    this.passing.intensity = 95 * (1 - smooth(6, CHUNK / 2 - 1, Math.abs(near)));
    this.ride.wheels.update(dt, v, 0, { lift: 0, pitch: 0, roll: 0 });
    this.suv.position.y = Math.sin(t * 9.1) * 0.004 + Math.sin(t * 5.3) * 0.005;
    this.suv.rotation.z = Math.sin(t * 2.3) * 0.004;
    this.suv.rotation.x = slow ? -0.02 * Math.exp(-lineT) : 0;
    this.overtake(dt, lineT);
    this.pose(t, lineT);
    this.bark = Math.max(0, this.bark - dt);
    if (this.who === 'sheru' && this.bark === 0 && lineT < 3) this.bark = 0.9;
  }

  /** It comes up behind, flashes twice, pulls out and goes by on the right. */
  private overtake(dt: number, lineT: number): void {
    const car = this.other.group;
    const b = this.beat;
    car.visible = b === 'flash' || b === 'taped' || b === 'pressed' || b === 'glass';
    if (!car.visible) return;
    let [x, z] = [3.35, 0];
    if (b === 'flash') {
      x = 0.2 + 3.15 * smooth(1.6, 3.4, lineT);
      z = 15.5 - 14.2 * smooth(1.9, 6.6, lineT);
    } else if (b === 'taped') z = 1.7 - 0.3 * smooth(0, 5, lineT);
    else if (b === 'pressed') z = 3.2 - 2.4 * smooth(0, 6, lineT);
    else z = 0.8 - 14 * smooth(0.4, 6, lineT) - Math.max(0, lineT - 6) * 5;
    car.position.set(x, 0, z);
    car.rotation.y = b === 'flash' ? -0.09 * smooth(1.6, 2.4, lineT) * (1 - smooth(2.7, 3.5, lineT)) : 0;
    // Twice, the way people on these roads do.
    const on = b !== 'flash' || lineT > 1.6 || (lineT > 0.35 && lineT < 0.65) || (lineT > 0.95 && lineT < 1.25);
    // Their glare is seen from ahead and far off; beside it, only the lamps.
    this.other.lamps(!on ? 0.12 : b === 'flash' ? 1 : 0.45, 0.4);
    if (this.otherLamps) this.otherLamps.visible = on && b === 'flash';
    this.other.wheels.update(dt, SPEED + 2, 0, { lift: 0, pitch: 0, roll: 0 });
  }

  private pose(t: number, lineT: number): void {
    const wide = this.beat === 'eyes';
    // She wakes with the line that says so.
    if (this.beat === 'pressed') this.awake = Math.max(this.awake, smooth(0.15, 1.1, lineT));
    for (const [i, { who, fig: f, seat }] of this.riders.entries()) {
      f.pose({ phase: 0, stride: 0, time: t + i * 1.9 });
      const speaking = who === this.who;
      const s = speaking && lineT < 3 ? speech(t, i * 2.1) : { talk: 0, emph: 0 };
      // Raj has the road to look at; Tanvi looks at him.
      let look = 0;
      if (who === 'tanvi') look = wide ? 0 : -0.5 + Math.sin(t * 0.7) * 0.06;
      if (who === 'raj') look = (this.who === 'tanvi' || speaking) && !wide ? 0.42 * smooth(0.6, 1.1, lineT) * (1 - smooth(2.0, 2.5, lineT)) : 0;
      if (who === 'lara') look = this.beat === 'growl' ? 0.6 : 0;
      const place = who === 'lara' ? { ...seat, x: seat.x + this.shift } : seat;
      f.root.position.x = place.x;
      sitting(f, place, Math.sin(t * 0.9) * 0.12, look);
      f.talk = s.talk;
      f.emph = s.emph;
      if (who === 'lara') this.child(f, t);
      if (who === 'tanvi' && wide) {
        // One hand out to the dashboard as the SUV brakes.
        const e = smooth(0, 0.35, lineT);
        f.torso.rotation.x += 0.12 * e;
        f.handOn('R', { at: V(-0.56, 1.2, -0.86), fingers: V(0.1, 0.55, -1), palm: V(0, -0.5, -0.8), pole: V(-0.8, -1, 0.3) }, e, [0.1, 0.12, 0.16]);
      }
    }
    if (this.quilt) {
      const off = smooth(0, 0.8, this.awake);
      this.quilt.visible = off < 1;
      this.quilt.position.set(0.06 * off, -0.34 * off, -0.2 * off);
    }
    // Sheru lies along the bench until something wakes him.
    const up = this.awake;
    const d = this.dog;
    if (up < 0.5) {
      d.root.position.set(-0.14, BENCH, 0.8);
      d.root.rotation.y = -Math.PI / 2 - 0.08;
      d.act({ time: t * 0.6, lie: 1, chin: 1, look: -1.2, wag: 0 });
    } else {
      // Up at the front of the cushion, his back clear of the seat's (and over by the far window while she is at hers, or while the road ahead is seen between the seats).
      d.root.position.set(this.beat === 'growl' ? -0.1 : -0.46, BENCH + 0.005, this.beat === 'growl' ? 0.62 : 0.68);
      d.root.rotation.y = Math.PI - (this.beat === 'growl' ? -0.25 : 0.5);
      d.act({ time: t, sit: 1, bark: this.bark > 0 ? 1 + t : 0, growl: this.beat === 'growl' ? 0.9 : 0, wag: this.beat === 'glass' ? 1.4 : 0 });
    }
  }

  /** Across the bench: over towards Sheru, or along to the window. */
  private get shift(): number {
    if (this.beat === 'pressed' || this.beat === 'glass') return -0.06 * (1 - this.awake) + 0.16 * this.awake;
    return this.awake > 0.5 ? -0.1 : -0.06;
  }

  /** Lara: down on Sheru, fast asleep; or up at the window with her hands on the glass; or holding on to him. */
  private child(f: Figure, t: number): void {
    const down = 1 - this.awake;
    const window = this.beat === 'pressed' || this.beat === 'glass';
    f.setEyes(down > 0.5);
    if (down > 0) {
      f.torso.rotation.z -= (1.12 + Math.sin(t * 1.3) * 0.012) * down;
      f.torso.rotation.x += 0.05 * down;
      f.head.rotation.z -= 0.3 * down;
      f.handOn('R', { at: V(-0.1, 1.13, 0.6), fingers: V(-1, -0.1, 0.1), palm: V(0, -0.6, 0.8), pole: V(0.2, -1, -0.6) }, down, [0.2, 0.25, 0.3]);
    }
    if (window && this.awake > 0) {
      const k = this.awake;
      // Nose to the glass; then round to the front seats, with one hand left where it was.
      const round = this.beat === 'glass' ? 1 : 0;
      f.torso.rotation.y -= (0.95 - 0.75 * round) * k;
      f.torso.rotation.z += 0.2 * (1 - round) * k;
      f.head.rotation.y -= (0.35 - 0.6 * round) * k;
      f.handOn('L', { at: V(0.86, 1.36, 0.92), fingers: V(0, 1, 0.12), palm: V(1, 0, 0), pole: V(-0.2, -1, 0.5) }, k, [0.05, 0.05, 0.08]);
      f.handOn('R', { at: V(0.86, 1.34, 0.56), fingers: V(0, 1, -0.12), palm: V(1, 0, 0), pole: V(-0.2, -1, -0.5) }, k * (1 - round), [0.05, 0.05, 0.08]);
      return;
    }
    if (down > 0) return;
    f.torso.rotation.z -= 0.18;
    f.handOn('R', { at: V(0.0, 1.24, 0.7), fingers: V(-1, 0, 0.1), palm: V(-0.2, 0, 1), pole: V(0.1, -1, -0.6) }, 1, [0.2, 0.3, 0.35]);
  }

  /** The car that goes by. */
  get overtaking(): THREE.Object3D {
    return this.other.group;
  }

  /** Where the nearest of the dead across the road stand, along it. */
  get crowdAhead(): number {
    return this.crowd.position.z;
  }
}
