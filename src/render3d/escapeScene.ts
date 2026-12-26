import * as THREE from 'three';
import { ESCAPE_AT as AT } from '../audio/cineScore';
import { HaloLayer } from './atmosphere';
import { LightBeam } from './beam';
import { signMesh, type SignReq } from './checkpoints';
import { CHUNK_M, type SightHook } from './city';
import { ParticleCloud } from './cloud';
import { GeoBuilder, setMesh } from './geo';
import { INDOOR_LIGHT } from './indoorSets';
import { NightStreet } from './nightStreet';
import { Figure } from './rig';
import { seatFamily, type Seats } from './seatedFamily';
import { zombieLook, zombiePose, type ZombieKind } from './zombieRig';
import type { SceneRide } from './sceneRide';
import { contactShadow } from './shadows';
import { govtSign, LOT, LOT_LAMPS, LOT_SUV, staffParking } from './staffParking';
import { closeUp, custom, ease, Reel } from './shots';
import { bins, boxGrill, acUnit, drainPipe, watchCabin } from './society';
import { Surf } from './surfaces';
import { Rng } from '../core/rng';

/** Half the road, its kerb and its footpath: where the street's buildings start. */
const LOT_X = 4.5 + 0.35 + 2.6;
/** The room's front wall and how thick it is. */
const ROOM_FRONT = 13;
/** The parking stands to the right of the road, its gate towards it: here +z is towards the gate, world -x. */
const GX = LOT_X + 0.35 + ROOM_FRONT;
/** The way out, across the room (room x). */
const EXIT_X = 1;
const EXIT_HALF = LOT.gate;

/** A point of the parking in the world. */
function at(x: number, z: number, y = 0): THREE.Vector3 {
  return new THREE.Vector3(GX - z, y, x);
}
/** Where the SUV stands in it: beside the gate, nose to the wall, as they found it. */
const BAY = [EXIT_X - LOT_SUV.x, ROOM_FRONT - LOT.depth - LOT_SUV.z] as const;

type Mind = 'back' | 'turn' | 'come' | 'thrown' | 'street' | 'gone';

/** One of the infected in the parking. */
interface Dead {
  fig: Figure;
  kind: ZombieKind;
  blob: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  yaw: number;
  phase: number;
  /** Set apart from the others in time, so no two nod together. */
  apart: number;
  /** When it turns round, seconds after the engine catches, and how fast it comes. */
  late: number;
  speed: number;
  mind: Mind;
  v: THREE.Vector3;
  roll: number;
  alert: number;
}

/** A piece of the barrier: still until the SUV hits it, then thrown. */
interface Bit {
  mesh: THREE.Object3D;
  v: THREE.Vector3;
  spin: THREE.Vector3;
  loose: boolean;
  rest: number;
}

/**
 * The night the family gets away. The government parking of the scene before, the same bay and
 * lamps: the infected have come in by the gate and stand about the lane with their backs turned.
 * The engine catches, they all turn round into the light, one hits Raj's window; he throws it into
 * reverse, swings back into the lane, and drives through them, through the barrier and out onto the
 * same wet street the first drive is played on.
 */
export class EscapeScene {
  readonly reel: Reel;
  /** The sky and fog the street shots want (the parking has none). */
  outside = false;
  /** Engine: on from the moment it catches; `rev` runs ahead of the speed while the wheels spin. */
  engine = false;
  rev = 0;
  speed = 0;
  /** How fast time runs: slowed as the barrier breaks. */
  slow = 1;

  private readonly suv = new THREE.Group();
  private readonly street: NightStreet;
  private readonly path: THREE.CatmullRomCurve3;
  private readonly pathLen: number;
  private readonly out: THREE.CatmullRomCurve3;
  private readonly outLen: number;
  /** How far it has backed out of its bay. */
  private backed = 0;
  /** The parking's board on its post, behind the tail: the first thing to go. */
  private readonly post = new THREE.Group();
  /** Distance along the path, and where on it the nose meets the barrier. */
  private s = 0;
  private readonly hitAt: number;
  private shot = -1;
  private readonly dead: Dead[] = [];
  private readonly bits: Bit[] = [];
  private readonly lamps: Array<{ light: THREE.PointLight; room: [THREE.Vector3, string, number]; road: [THREE.Vector3, string, number] }> = [];
  private readonly family: Seats;
  private readonly heads: THREE.SpotLight[] = [];
  private readonly beams: LightBeam[] = [];
  private readonly flare: THREE.Mesh | null;
  private readonly tail: THREE.Mesh | null;
  private readonly tubes: THREE.Mesh;
  private readonly dome: THREE.PointLight;
  private readonly smoke = new ParticleCloud(220, true);
  private readonly puffs: Array<{ p: THREE.Vector3; v: THREE.Vector3; age: number; life: number; size: number; a: number; col: string }> = [];
  private nextPuff = 0;
  /** Puffs owed: smoke comes by the second, whatever the frame rate. */
  private owed = 0;
  private broke = false;
  private readonly tmp = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly rng = new Rng(913);

  constructor(
    gl: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly mat: THREE.Material,
    private readonly glowMat: THREE.Material,
    private readonly ride: SceneRide,
    private readonly hemi: THREE.HemisphereLight,
    private readonly moon: THREE.DirectionalLight,
  ) {
    // The street: three blocks behind the exit, and on down the road the SUV takes.
    const way: SightHook = { bare: false, clear: 1, build: () => undefined };
    this.street = new NightStreet(gl, mat, 9, { from: 12 + CHUNK_M, blocks: 6, seed: 9100, hooks: new Map([[1, way]]), litRate: 0.08 });
    scene.add(this.street.group);
    this.tubes = this.buildParking();
    this.buildFront();

    // The SUV in the bay it stood in a moment ago: the way it backs out into the lane (drawn nose
    // first, so that it is taken from its end), and the way from there to the street.
    const curve = (list: [number, number][]): THREE.CatmullRomCurve3 => new THREE.CatmullRomCurve3(list.map(([x, z]) => at(x, z)), false, 'centripetal');
    const [bx, bz] = BAY;
    this.out = curve([[EXIT_X, -4], [0.5, 0], [-1.9, 4.2], [bx, bz - 2.2], [bx, bz]]);
    this.outLen = this.out.getLength();
    this.path = curve([
        [0.8, -7.2], [0.95, -4], [EXIT_X, 0], [EXIT_X, 7.5], [EXIT_X, 12], [EXIT_X, 16],
        [0.5, 19.6], [-1.9, 22.0], [-5.0, 22.8], [-9, 22.9], [-20, 22.9], [-45, 22.9], [-90, 22.9],
    ]);
    this.path.arcLengthDivisions = 600;
    this.pathLen = this.path.getLength();
    this.hitAt = this.along((p) => p.x < GX - (ROOM_FRONT + 0.9) + 2.7);
    this.suv.add(ride.group);
    const family = this.family = seatFamily(this.suv, mat, true);
    family.feel('tense', 'afraid');
    // Sheru joins them at the toll plaza.
    family.all[3]!.visible = false;
    for (const sx of [-0.62, 0.62]) {
      const l = new THREE.SpotLight('#ffedc2', 0, 46, 0.5, 0.75, 1.25);
      l.position.set(sx, 1.0, -2.45);
      l.target.position.set(sx * 2.4, 0.25, -14);
      this.suv.add(l, l.target);
      this.heads.push(l);
      const beam = new LightBeam(10, 1.9, '#fff0cc');
      beam.mesh.position.set(sx, 0.98, -2.45);
      beam.mesh.rotation.set(0.05, Math.PI, 0);
      beam.strength = 0.16;
      this.suv.add(beam.mesh);
      this.beams.push(beam);
    }
    const flare = new HaloLayer();
    for (const sx of [-0.62, 0.62]) flare.add(sx, 0.98, -2.5, 0.85, '#ffe9b8');
    this.flare = flare.build(0.9);
    if (this.flare) this.suv.add(this.flare);
    const tail = new HaloLayer();
    for (const sx of [-0.72, 0.72]) tail.add(sx, 0.95, 2.35, 0.55, '#ff3a24');
    this.tail = tail.build(0.9);
    if (this.tail) this.suv.add(this.tail);
    this.dome = new THREE.PointLight('#ffd9a0', 1.6, 2.6, 1.5);
    this.dome.position.set(0, 1.5, -0.95);
    this.suv.add(this.dome);
    const under = contactShadow(0.55);
    under.position.y = 0.02;
    under.scale.set(2.6, 1, 5.2);
    this.suv.add(under);
    scene.add(this.suv);
    scene.add(this.smoke.points);

    this.buildDead();
    this.reverse(0);
    this.reel = this.shots();
  }

  /** Where the SUV is and how it stands, for shadows and tests. */
  get rideAt(): THREE.Object3D {
    return this.suv;
  }

  // ---------------------------------------------------------------- the set

  /** The room of the parking scene, turned to face the road. Returns its tube lights. */
  private buildParking(): THREE.Mesh {
    const b = new GeoBuilder();
    const shell = new GeoBuilder();
    const glow = new GeoBuilder();
    const signs: SignReq[] = [];
    const halos = new HaloLayer();
    staffParking({ b, shell, glow, sign: (q) => signs.push(q) }, 0, 0, { lane: false, right: true });
    const lights: Array<[THREE.Vector3, string, number]> = [];
    // From the level's own frame: its gate wall onto the front of the building.
    const deep = (z: number): number => ROOM_FRONT - LOT.depth - z;
    for (const [x, z] of LOT_LAMPS) {
      lights.push([at(EXIT_X - x, deep(z), 2.7), '#dcecf6', 18]);
      for (const s of [-1, 0, 1]) halos.add(x + s * 0.42, 3.17, z, 0.7, '#9fb0c8');
    }
    lights.push([at(EXIT_X - 0.5, 10.6, 2.6), '#e8e4c8', 10]);
    const room = new THREE.Group();
    room.rotation.y = Math.PI / 2;
    room.position.set(GX - deep(0), 0, EXIT_X);
    room.add(setMesh(b, this.mat));
    const walls = new THREE.Mesh(shell.build(), this.mat);
    walls.userData.noCast = true;
    const tubes = new THREE.Mesh(glow.build(), this.glowMat);
    room.add(walls, tubes);
    const hm = halos.build(0.7);
    if (hm) room.add(hm);
    const sm = signMesh(signs);
    if (sm) room.add(sm);
    this.scene.add(room);
    const [x, z] = BAY;
    const board = govtSign();
    // It tips over about its foot.
    board.position.set(-1.5, 0, -3.1);
    this.post.add(board);
    this.post.position.copy(at(x - 1.5, z - 3.1));
    this.post.rotation.y = Math.PI / 2;
    this.scene.add(this.post);
    // The room's lamps become the street's once the camera is out there: one set of lights for both.
    const road: Array<[THREE.Vector3, string, number]> = [
      [new THREE.Vector3(6.2, 5.2, 9), '#ffb060', 34],
      [new THREE.Vector3(-5.6, 5.4, -6), '#ffb060', 40],
      [new THREE.Vector3(-5.2, 5.4, 15), '#ffb060', 26],
    ];
    for (let i = 0; i < 3; i++) {
      const [p, col, power] = lights[i] ?? [at(0, 0, 2.5), '#dcecf6', 8];
      const light = new THREE.PointLight(col, power, 20, 1.5);
      light.position.copy(p);
      this.scene.add(light);
      this.lamps.push({ light, room: [p, col, power], road: road[i]! });
    }
    return tubes;
  }

  /**
   * The building over the parking, seen from the road: the way out with its height bar and sign, a
   * watchman's cabin, the barrier arm and the police stands across it; flats with grills and
   * balconies above.
   */
  private buildFront(): void {
    const b = new GeoBuilder();
    const glow = new GeoBuilder();
    const rng = new Rng(505);
    const x = LOT_X + 0.17;
    const lo = EXIT_X - EXIT_HALF;
    const hi = EXIT_X + EXIT_HALF;
    const top = 3.35;
    const wall = '#b9a98c';
    b.surface = Surf.Plaster;
    b.box(0.34, top, lo + 12, x, top / 2, (lo - 12) / 2, wall);
    b.box(0.34, top, 12 - hi, x, top / 2, (hi + 12) / 2, wall);
    b.box(0.34, top - 2.75, EXIT_HALF * 2, x, (top + 2.75) / 2, EXIT_X, wall);
    b.surface = Surf.Plaster;
    // Four floors of government quarters over it, set back a hand's width.
    b.box(9, 13, 24, LOT_X + 4.75, top + 6.55, 0, '#c4b596');
    b.surface = Surf.Concrete;
    b.box(0.5, 0.95, lo + 12, x - 0.06, 0.475, (lo - 12) / 2, '#7d7a72');
    b.box(0.5, 0.95, 12 - hi, x - 0.06, 0.475, (hi + 12) / 2, '#7d7a72');
    for (let f = 0; f <= 4; f++) b.box(0.55, 0.22, 24.2, LOT_X + 0.12, top + 0.05 + f * 3.1, 0, '#8d8470');
    // The ramp over the footpath, worn dark by tyres, and the drain across it.
    b.box(3.1, 0.24, EXIT_HALF * 2 + 0.6, LOT_X - 1.4, 0.115, EXIT_X, '#6c6963');
    b.surface = Surf.Generic;
    for (const s of [-0.9, 0.9]) b.box(3.0, 0.006, 0.34, LOT_X - 1.4, 0.239, EXIT_X + s, '#45434a');
    b.box(0.3, 0.012, EXIT_HALF * 2, LOT_X - 0.25, 0.24, EXIT_X, '#2a2b2e');
    // Jambs painted as every such gate is, and the hanging height bar.
    for (const z of [lo - 0.14, hi + 0.14]) for (let k = 0; k < 9; k++) b.box(0.42, 0.3, 0.28, x, 0.15 + k * 0.3, z, k % 2 ? '#1f2022' : '#d8a92a');
    for (let k = 0; k < 10; k++) b.cylinder(0.055, 0.5, x - 0.55, 2.62, lo + 0.25 + k * 0.5, k % 2 ? '#e8e2d2' : '#c8281f', 10);
    for (const z of [lo + 0.5, hi - 0.5]) b.box(0.02, 0.35, 0.02, x - 0.55, 2.85, z, '#2a2a2c');
    // Flats: framed windows with grills, coolers and washing, a few still lit.
    const windows: Array<[number, number]> = [];
    for (let f = 0; f < 4; f++) {
      for (let k = 0; k < 7; k++) {
        const z = -10.3 + k * 3.4;
        const y = top + 1.75 + f * 3.1;
        const lit = rng.chance(0.14);
        (lit ? glow : b).box(0.06, 1.35, 1.25, LOT_X + 0.22, y, z, lit ? '#d99a4c' : '#18202c');
        for (const dz of [-0.68, 0.68]) b.box(0.14, 1.55, 0.1, LOT_X + 0.2, y, z + dz, '#e4dcc8');
        for (const dy of [-0.74, 0.74]) b.box(0.16, 0.1, 1.46, LOT_X + 0.2, y + dy, z, '#e4dcc8');
        b.box(0.1, 1.35, 0.06, LOT_X + 0.19, y, z, '#e4dcc8');
        b.box(0.42, 0.07, 1.6, LOT_X + 0.02, y + 0.92, z, '#8d8470');
        windows.push([z, y]);
        const r = rng.next();
        if (r < 0.42) boxGrill(b, rng, '-x', LOT_X + 0.24, 0, z, y, 1.25, 1.35);
        else if (r < 0.7) acUnit(b, '-x', LOT_X + 0.24, 0, z + 1.15, y - 0.45);
      }
    }
    for (const z of [-11.6, 5.6, 11.5]) drainPipe(b, '-x', LOT_X + 0.24, 0, z, 0.2, top + 12.4);
    // Torn notices, a bin, the cabin, and a tube over the way out.
    b.surface = Surf.Fabric;
    for (let k = 0; k < 7; k++) b.box(0.02, 0.62, 0.44, x - 0.19, 1.62 + (k % 3) * 0.12, -9.4 + k * 0.62 + (k % 2) * 0.1, ['#d9cba6', '#b9c4c8', '#cfa48f', '#e2ddcc'][k % 4]!, (rng.next() - 0.5) * 0.16, 0, 0);
    b.surface = Surf.Generic;
    bins(b, LOT_X - 0.7, -4.6);
    const cabin = new GeoBuilder();
    const cabinGlow = new GeoBuilder();
    watchCabin(cabin, cabinGlow, 0, 0, 1);
    const turn = new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(LOT_X - 1.15, 0.16, hi + 1.75);
    const cg = cabin.build();
    const cgg = cabinGlow.build();
    b.addBuilt(cg, turn);
    glow.addBuilt(cgg, turn);
    cg.dispose();
    cgg.dispose();
    b.box(0.16, 0.12, 1.5, x - 0.3, 3.05, EXIT_X, '#50555a');
    glow.box(0.08, 0.05, 1.4, x - 0.3, 2.97, EXIT_X, '#eaf4ff');
    // The barrier's post and its counterweight.
    b.rbox(0.42, 1.12, 0.42, LOT_X - 0.55, 0.72, hi - 0.12, '#e0b020', 0.05);
    b.rbox(0.5, 0.36, 0.3, LOT_X - 0.55, 1.12, hi + 0.42, '#3a3c40', 0.04);
    const front = setMesh(b, this.mat);
    front.userData.noCast = true;
    const lights = new THREE.Mesh(glow.build(), this.glowMat);
    this.scene.add(front, lights);
    const sm = signMesh([
      { title: 'GOVERNMENT STAFF PARKING', sub: 'Exit · Headlamps on · Max height 2.6 m', bg: '#1f3f66', fg: '#f2ecdc', w: 4.4, h: 0.62, x: LOT_X - 0.2, y: 3.86, z: EXIT_X, ry: -Math.PI / 2 },
    ]);
    if (sm) this.scene.add(sm);
    const halo = new HaloLayer();
    halo.add(x - 0.35, 2.97, EXIT_X, 1.1, '#dcecff');
    const hm = halo.build(0.6);
    if (hm) this.scene.add(hm);

    // What the SUV takes with it: the arm in three pieces, and three police stands.
    const arm = hi - 0.35 - lo;
    for (let i = 0; i < 3; i++) {
      const g = new GeoBuilder();
      const len = arm / 3;
      for (let k = 0; k < 3; k++) g.rbox(0.09, 0.13, len / 3 - 0.004, 0, 0, (k - 1) * (len / 3), (i * 3 + k) % 2 ? '#c8281f' : '#efe9da', 0.015);
      if (i === 1) g.add(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 18).rotateZ(Math.PI / 2), '#c8281f', -0.06, 0, 0);
      this.bit(g, LOT_X - 0.55, 1.16, hi - 0.35 - len * (i + 0.5));
    }
    for (let i = 0; i < 3; i++) {
      const g = new GeoBuilder();
      const w = 1.35;
      for (const s of [-1, 1]) {
        g.tube([[0, -0.5, s * w * 0.5], [0, 0.52, s * w * 0.5]], 0.028, '#c9b02a', 0, 8);
        g.tube([[-0.28, -0.5, s * w * 0.5], [0.28, -0.5, s * w * 0.5]], 0.028, '#c9b02a', 0, 8);
      }
      g.rbox(0.035, 0.46, w, 0, 0.26, 0, '#e8c22a', 0.01);
      for (let k = 0; k < 5; k++) g.box(0.042, 0.13, 0.15, 0, 0.12, -w / 2 + 0.17 + k * 0.25, k % 2 ? '#e8c22a' : '#c8281f', 0.5, 0, 0);
      g.box(0.042, 0.12, 0.8, 0, 0.36, 0, '#22252a');
      g.box(0.03, 0.06, w, 0, -0.1, 0, '#c9b02a');
      this.bit(g, LOT_X - 1.55 - (i % 2) * 0.35, 0.76, EXIT_X - 1.55 + i * 1.5, (rng.next() - 0.5) * 0.3);
    }
  }

  private bit(g: GeoBuilder, x: number, y: number, z: number, yaw = 0): void {
    const mesh = setMesh(g, this.mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    this.scene.add(mesh);
    this.bits.push({ mesh, v: new THREE.Vector3(), spin: new THREE.Vector3(), loose: false, rest: 0 });
  }

  /** The infected: in by the gate, a loose crowd in the lane, facing the street and its sirens. */
  private buildDead(): void {
    const few = GeoBuilder.lowDetail || !GeoBuilder.facade;
    const list: Array<[number, number, ZombieKind, number, number, number]> = [
      // room x, room z, kind, outfit, turns after (s), speed
      [2.7, 8.9, 'walker', 1, 1.1, 0.9],
      [0.7, 10.4, 'runner', 0, 0.95, 1.9],
      [1.5, 7.9, 'walker', 11, 1.3, 0.9],
      [0.1, 7.2, 'runner', 6, 1.15, 2.2],
      [-0.4, 5.4, 'walker', 2, 1.5, 0.9],
      [3.5, 11.2, 'walker', 4, 1.45, 0.9],
      [4.1, 5.0, 'runner', 9, 1.25, 2.3],
    ];
    for (const [x, z, kind, v, late, speed] of few ? list.slice(0, 5) : list) this.addDead(x, z, kind, v, late, speed);
    // The one nobody saw, waiting by Raj's door.
    const w = this.addDead(-60, -60, 'walker', 12, 99, 0);
    w.mind = 'gone';
    w.fig.root.visible = w.blob.visible = false;
  }

  private addDead(x: number, z: number, kind: ZombieKind, variant: number, late: number, speed: number): Dead {
    const fig = new Figure(zombieLook(kind, variant), this.mat, this.glowMat);
    const p = at(x, z);
    const blob = contactShadow(0.5);
    blob.scale.set(0.8, 1, 0.8);
    this.scene.add(fig.root, blob);
    const d: Dead = { fig, kind, blob, x: p.x, y: 0, z: p.z, yaw: -Math.PI / 2 + (this.rng.next() - 0.5) * 0.7, phase: this.rng.next() * 6, apart: this.dead.length * 3.7, late, speed, mind: 'back', v: new THREE.Vector3(), roll: 0, alert: 0 };
    this.dead.push(d);
    return d;
  }

  // ---------------------------------------------------------------- the drive

  /** The first distance along the path where `test` holds. */
  private along(test: (p: THREE.Vector3) => boolean): number {
    for (let i = 0; i <= 600; i++) if (test(this.path.getPointAt(i / 600, this.tmp))) return (i / 600) * this.pathLen;
    return this.pathLen;
  }

  private place(s: number): void {
    const u = Math.max(0, Math.min(1, s / this.pathLen));
    this.path.getPointAt(u, this.suv.position);
    this.path.getTangentAt(u, this.tmp);
    this.suv.rotation.y = Math.atan2(-this.tmp.x, -this.tmp.z);
  }

  /** Backed out of its bay by so many metres, nose still ahead. */
  private reverse(m: number): void {
    const u = Math.max(0, 1 - m / this.outLen);
    this.out.getPointAt(u, this.suv.position);
    this.out.getTangentAt(u, this.tmp);
    this.suv.rotation.y = Math.atan2(-this.tmp.x, -this.tmp.z);
    this.post.children[0]!.parent!.rotation.x = 1.45 * ease((m - 0.6) / 0.9);
  }

  /** A point in the SUV's own space (nose to -z), in the world. */
  private on(x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    this.suv.updateMatrixWorld();
    return this.suv.localToWorld(out.set(x, y, z));
  }

  private shots(): Reel {
    const p = new THREE.Vector3();
    const q = new THREE.Vector3();
    const pan = new THREE.Vector3();
    return new Reel([
      // On the floor behind the feet of the ones who stand there, the SUV beyond them, someone in it.
      custom('establish', AT.key, (u, _l, out) => {
        out.pos.copy(at(3.6 - 0.7 * ease(u), 2.2 + 0.8 * ease(u), 0.5 + 0.12 * u));
        out.look.copy(at(-1.6, 9.6, 1.15));
        out.fov = out.narrow ? 54 : 44;
      }, 'the parking, and who is in it'),
      closeUp('close', AT.lamps - AT.key, () => this.on(0.02, 1.27, -0.35, p), this.dirOf(0.2, 0.1, -1), 2.6, { push: 0.35, rise: 0.02, beat: 'Raj turns the key' }),
      custom('insert', AT.turn - AT.lamps, (u, _l, out) => {
        this.on(-2.9 + 0.2 * u, 0.7, -2.75, out.pos);
        this.on(-0.2, 1.0, -1.9, out.look);
        out.fov = 48;
      }, 'the engine catches, the headlamps come up'),
      // Across the bonnet, at the lane and the gate.
      custom('ots', AT.window - AT.turn, (u, _l, out) => {
        this.on(0.25 - 0.3 * ease(u), 1.72, -1.75 - 0.2 * ease(u), out.pos);
        out.look.copy(at(1.9, 8.0, 1.0));
        out.fov = out.narrow ? 60 : 50;
      }, 'they turn round'),
      custom('reaction', AT.wheels - AT.window, (u, _l, out) => {
        this.on(-0.78 + 0.1 * u, 1.5, -2.0 + 0.12 * u, out.pos);
        this.on(out.narrow ? 1.05 : 0.74, 1.3, -0.38, out.look);
        out.fov = out.narrow ? 46 : 34;
      }, 'at the window'),
      custom('insert', AT.push - AT.wheels, (u, _l, out) => {
        this.on(-1.75, 0.34, 2.9 - 0.3 * u, out.pos);
        this.on(-0.7, 0.55, 0.4, out.look);
        out.fov = 44;
      }, 'the wheels spin, and back out of the bay'),
      custom('track', AT.street - AT.push, (u, _l, out) => {
        this.on(1.5 - 0.7 * u, 0.95 + 0.35 * u, -6.6 - 0.4 * u, out.pos);
        this.on(0, 1.05, 0, out.look);
        out.fov = 44;
      }, 'through them'),
      // Across the road, low, looking back in at the barrier as the light grows behind it; then round
      // with the SUV as it swings away.
      custom('track', AT.road - AT.street, (u, local, out) => {
        const gone = ease((local - (AT.burst - AT.street)) / 2.2);
        out.pos.set(-3.75 + 0.7 * gone, 0.62 + 0.55 * gone, 6.6 - 0.8 * gone);
        q.set(this.suv.position.x, 0.95, this.suv.position.z);
        const door = pan.set(LOT_X - 0.4, 1.35, EXIT_X);
        this.aim.copy(door).lerp(q, ease((local - (AT.burst - AT.street) + 0.2) / 0.9));
        out.look.copy(this.aim);
        out.fov = 46;
        void u;
      }, 'the barrier breaks; away down the road'),
      // Up over the road as they pour out after it.
      custom('establish', AT.end - AT.road, (u, _l, out) => {
        const k = ease(u);
        out.pos.set(-0.6 + 0.4 * k, 1.5 + 5.6 * k, 9.5 + 2.5 * k);
        out.look.set(-1.4, 1.6 + 0.6 * k, -24);
        out.fov = 48;
      }, 'the city behind, the road ahead'),
    ]);
  }

  /** A direction given in the SUV's space as it stands in the bay, in the world. */
  private dirOf(x: number, y: number, z: number): THREE.Vector3 {
    return new THREE.Vector3(x, y, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.suv.rotation.y);
  }

  // ---------------------------------------------------------------- the scene, frame by frame

  /** Moves everything to scene time t. The camera follows from `reel` afterwards. */
  step(t: number, dt: number): void {
    const starts = [0, AT.key, AT.lamps, AT.turn, AT.window, AT.wheels, AT.push, AT.street, AT.road];
    let shot = 0;
    starts.forEach((a, i) => { if (t >= a) shot = i; });
    if (shot !== this.shot) this.enter(shot);
    this.shot = shot;
    this.outside = shot >= 7;
    this.engine = t >= AT.catch;
    // Slow for a heartbeat as the barrier goes.
    const since = t - AT.burst;
    this.slow = since > -0.05 && since < 1.25 ? 0.26 + 0.74 * ease((since - 0.7) / 0.55) : 1;
    const d = dt * this.slow;
    this.family.ride(t);

    // The drive: each shot says how fast the SUV goes.
    const local = t - starts[shot]!;
    let want = 0;
    if (shot === 5) want = local < 0.5 ? -0.25 : -4.8;
    else if (shot === 6) want = 4.6 + local * 1.7;
    else if (shot === 7) want = since < 0 ? 9.6 : 8.2 + Math.min(5, Math.max(0, since - 1.2) * 3);
    else if (shot === 8) want = 7.5 + local * 1.4;
    this.speed += (want - this.speed) * Math.min(1, dt * (shot >= 7 ? 12 : 5));
    if (want === 0) this.speed = 0;
    if (shot < 6) this.reverse((this.backed -= this.speed * d));
    else this.place((this.s += this.speed * d));
    this.rev = shot === 5 ? 0.85 : this.engine && t < AT.turn ? 0.55 - 0.3 * ease((t - AT.catch) / 0.8) : -1;

    // How the body moves on its springs: the starter's shudder, the squat, the lean out of the turn.
    const suv = this.suv;
    const crank = this.cranking(t);
    suv.position.y = (crank ? Math.sin(t * 74) * 0.006 : this.engine && shot < 5 ? Math.sin(t * 46) * 0.0022 : 0) + this.ramp(suv.position.x);
    suv.rotation.z = crank ? Math.sin(t * 61) * 0.004 : 0;
    suv.rotation.x = shot === 5 ? 0.02 * ease(local / 0.5) : shot === 7 && since > -0.02 && since < 0.7 ? -0.035 * Math.sin(Math.min(1, since / 0.7) * Math.PI) : 0;
    if (shot === 7) {
      const p = suv.position;
      const turning = p.x < 4.5 && p.z > -8 ? Math.sin(Math.min(1, (4.5 - p.x) / 6.5) * Math.PI) : 0;
      suv.rotation.z = -0.05 * turning;
      // The back steps out on the wet road.
      suv.rotation.y -= 0.24 * turning;
    }
    // Wheels: spinning on the spot in their own shot, rolling with the ground in the rest.
    this.ride.wheels.update(d, shot === 5 && local < 0.9 ? -13 : this.speed, suv.rotation.y, { lift: 0, pitch: 0, roll: 0 });

    this.light(t, shot);
    this.walkDead(t, shot, local, d);
    this.breakBarrier(t, d);
    this.blow(t, shot, local, d);
  }

  /** The ramp over the footpath lifts the SUV a hand's width on its way out. */
  private ramp(x: number): number {
    const up = ease((LOT_X + 0.9 - x) / 1.2);
    const down = ease((LOT_X - 2.1 - x) / 1.2);
    return 0.23 * (up - down);
  }

  private cranking(t: number): boolean {
    return (t > AT.cough && t < AT.cough + 1.05) || (t > AT.catch - 0.75 && t < AT.catch);
  }

  /** Cuts: the SUV and the infected take their marks for the next shot. */
  private enter(shot: number): void {
    if (shot === 5) this.backed = 0;
    if (shot === 6) {
      // Back in the lane, facing the gate, and all of them between.
      this.s = 0;
      this.speed = 0;
      this.place(this.s);
      const marks = [[1.6, 1.4], [0.3, 2.6], [2.3, 3.8], [-0.3, 4.9], [1.3, 6.0], [2.7, 7.4], [0.5, 8.8]] as const;
      this.dead.slice(0, -1).forEach((q, i) => {
        const [x, z] = marks[i]!;
        const p = at(x, z);
        [q.x, q.z, q.yaw, q.mind, q.alert] = [p.x, p.z, Math.PI / 2 + ((i % 3) - 1) * 0.25, 'come', 1];
      });
    }
    if (shot === 7) {
      this.s = this.hitAt - 9.6 * (AT.burst - AT.street) - 0.1;
      this.speed = 9.6;
    }
    if (shot === 4) {
      // Raj's side of the cab: the face at the glass.
      const w = this.dead[this.dead.length - 1]!;
      const p = this.on(2.1, 0, -0.5, this.tmp);
      w.x = p.x;
      w.z = p.z;
      w.yaw = this.suv.rotation.y - Math.PI / 2;
      w.mind = 'come';
      w.speed = 0;
      w.alert = 1;
      w.fig.root.visible = w.blob.visible = true;
    }
    if (shot === 5) this.gone(this.dead[this.dead.length - 1]!);
    if (shot === 8) {
      this.s = this.hitAt + 21;
      this.speed = 7.5;
      // Those still on their feet come out after them, over the ones who are not.
      let k = 0;
      for (const d of this.dead) {
        d.mind = 'street';
        d.fig.root.visible = d.blob.visible = true;
        d.y = d.roll = 0;
        d.x = [5.4, 3.1, 1.6, 6.6, 4.4, 2.4, 0.2, 5.9][k % 8]!;
        d.z = [2.6, 0.6, 2.4, 4.1, -1.2, 4.4, -0.4, 0.4][k % 8]!;
        d.v.set(-0.12 * (d.x - 0.5), 0, -(d.kind === 'runner' ? 3.6 : 1.7));
        d.alert = 1;
        k++;
      }
    }
  }

  private gone(d: Dead): void {
    d.mind = 'gone';
    d.fig.root.visible = d.blob.visible = false;
  }

  private light(t: number, shot: number): void {
    const L = INDOOR_LIGHT.basement;
    const lampsOn = t >= AT.catch;
    // The starter drags the lamps down with it before they come up.
    const up = lampsOn ? ease((t - AT.catch) / 0.22) : this.cranking(t) ? 0.05 : 0;
    for (const h of this.heads) h.intensity = up * (this.outside ? 120 : 52);
    for (const b of this.beams) {
      b.mesh.visible = up > 0.2;
      b.strength = (this.outside ? 0.075 : 0.1) * up;
    }
    if (this.flare) this.flare.visible = up > 0.2;
    if (this.tail) this.tail.visible = up > 0.2;
    this.ride.lamps(up, shot === 6 ? 0.15 : 0.35 * up);
    this.dome.intensity = this.outside ? 0.5 : 2.6 - (this.cranking(t) ? 1.4 : 0);
    if (this.outside) {
      this.hemi.color.set('#6f7fb4');
      this.hemi.groundColor.set('#33291f');
      this.hemi.intensity = 0.95;
      this.moon.color.set('#a9bcff');
      this.moon.intensity = 0.9;
    } else {
      // The parking's own light, a shade darker than when they stood in it talking; the headlamps
      // bounce off the far wall and lift the whole room.
      this.hemi.color.set(L.top);
      this.hemi.groundColor.set(L.ground);
      this.hemi.intensity = L.hemi * (0.85 + 0.75 * up);
      this.moon.color.set(L.key);
      this.moon.intensity = L.keyI * 0.8;
    }
    // One tube is failing.
    const bad = Math.sin(t * 31) + Math.sin(t * 17.3 + 1) > 0.5 || Math.sin(t * 2.1) > 0.2;
    this.lamps.forEach((l, i) => {
      const [p, col, power] = this.outside ? l.road : l.room;
      l.light.position.copy(p);
      l.light.color.set(col);
      l.light.intensity = power * (this.outside ? 1 : i === 1 && !bad ? 0.12 : 0.85);
      if (shot === 5 && i === 2) {
        // The tail lamps wash the smoke and the wheel arch red.
        this.on(-1.7, 0.75, 3.1, l.light.position);
        l.light.color.set('#ff5a3a');
        l.light.intensity = 3.5;
      }
    });
    this.street.group.visible = true;
    this.street.update(t);
    this.tubes.visible = true;
  }

  private walkDead(t: number, shot: number, local: number, dt: number): void {
    const suv = this.suv;
    for (const d of this.dead) {
      if (d.mind === 'gone') continue;
      const toX = suv.position.x - d.x;
      const toZ = suv.position.z - d.z;
      const face = Math.atan2(toX, toZ);
      if (d.mind === 'back' && t > AT.catch + d.late) d.mind = 'turn';
      let move = 0;
      let lunge = 0;
      if (d.mind === 'turn' || d.mind === 'come') {
        const gap = Math.atan2(Math.sin(face - d.yaw), Math.cos(face - d.yaw));
        // The head finds the light first, then the body comes round.
        d.alert = Math.min(1, d.alert + dt * 2.6);
        if (shot !== 4) d.yaw += Math.max(-3.4 * dt, Math.min(3.4 * dt, gap));
        if (d.mind === 'turn' && Math.abs(gap) < 0.25 && t > AT.catch + d.late + 0.9) d.mind = 'come';
        // At the side of it they stop, and claw.
        const there = shot < 6 && Math.hypot(toX, toZ) < 2.3;
        if (there) lunge = 0.35 + 0.3 * Math.sin(t * 9 + d.apart);
        if (d.mind === 'come' && d.speed > 0 && !there) {
          const v = d.speed * Math.min(1, (t - AT.catch - d.late - 0.9) / 0.8);
          d.x += Math.sin(d.yaw) * v * dt;
          d.z += Math.cos(d.yaw) * v * dt;
          move = Math.min(1, v / (d.kind === 'runner' ? 2.4 : 1));
          d.phase += dt * (d.kind === 'runner' ? 9 : 5.5) * Math.sqrt(move);
        }
        if (d === this.dead[this.dead.length - 1]) {
          // It hits the glass once, hard, then claws at it.
          const k = (t - AT.slam + 0.3) / 0.55;
          lunge = k > 0 && k < 1 ? 1 - k : 0.35 + 0.3 * Math.sin(t * 11);
          const near = 2.1 - 0.56 * ease(k / 0.55);
          const p = this.on(near, 0, -0.5 - 0.05 * Math.sin(t * 3), this.tmp);
          d.x = p.x;
          d.z = p.z;
        } else if (shot === 6) {
          // Under the bumper: thrown off the way they stood.
          const p = this.tmp.set(d.x, 0, d.z);
          suv.updateMatrixWorld();
          suv.worldToLocal(p);
          if (p.z > -2.75 && p.z < 1 && Math.abs(p.x) < 1.25) {
            d.mind = 'thrown';
            const side = p.x < 0 ? -1 : 1;
            const out = this.tmp.set(side, 0, -0.55).normalize().applyAxisAngle(UP, suv.rotation.y);
            d.v.set(out.x * 6.4, 2.6 + this.rng.next() * 1.2, out.z * 6.4);
            d.roll = 0.001 * side;
            this.puff(d.x, 0.4, d.z, 6, 0.5, '#8c8880', 0.22);
          }
        }
      } else if (d.mind === 'thrown') {
        d.v.y -= 9.8 * dt;
        d.x += d.v.x * dt;
        d.y += d.v.y * dt;
        d.z += d.v.z * dt;
        d.roll += Math.sign(d.roll) * dt * 6.5;
        if (Math.abs(d.roll) > Math.PI / 2) d.roll = (Math.sign(d.roll) * Math.PI) / 2;
        if (d.y < 0) {
          d.y = 0;
          d.v.multiplyScalar(0.25);
          d.v.y = 0;
          d.roll = (Math.sign(d.roll) * Math.PI) / 2;
        }
      } else if (d.mind === 'street') {
        d.x += d.v.x * dt;
        d.z += d.v.z * dt;
        d.yaw = Math.atan2(d.v.x, d.v.z);
        move = 1;
        d.phase += dt * (d.kind === 'runner' ? 10 : 6);
        void local;
      }
      const near = d.kind;
      zombiePose(d.fig, near, d.phase, t + d.apart, {
        lunge, stagger: d.mind === 'thrown' ? 0.3 : 0, windup: 1, move: Math.sqrt(move), alert: d.alert,
        look: d.mind === 'turn' ? Math.atan2(Math.sin(face - d.yaw), Math.cos(face - d.yaw)) : undefined,
      });
      d.fig.unsnap(dt);
      const r = d.fig.root;
      const ground = this.ramp(d.x) * (Math.abs(d.z - EXIT_X) < EXIT_HALF + 0.3 ? 1 : 0);
      r.position.set(d.x, d.y + ground + (d.roll ? 0.16 * Math.min(1, Math.abs(d.roll)) : 0), d.z);
      r.rotation.set(0, d.yaw, d.roll);
      d.blob.position.set(d.x, ground + 0.02, d.z);
    }
  }

  /** The nose reaches the barrier: the arm snaps, the stands go flying. */
  private breakBarrier(t: number, dt: number): void {
    if (!this.broke && t >= AT.burst) {
      this.broke = true;
      this.bits.forEach((b, i) => {
        b.loose = true;
        const off = b.mesh.position.z - EXIT_X;
        b.v.set(-(6.5 + this.rng.next() * 4.5), 2.4 + this.rng.next() * 2.8, off * 1.7 + (this.rng.next() - 0.5) * 1.6);
        b.spin.set((this.rng.next() - 0.5) * 9, (this.rng.next() - 0.5) * 12, i < 3 ? 4 + this.rng.next() * 6 : 2.5 + this.rng.next() * 5);
      });
      for (let i = 0; i < 26; i++) this.spark();
      this.puff(LOT_X - 0.8, 0.6, EXIT_X, 14, 1.1, '#a79f92', 0.3);
    }
    for (const b of this.bits) {
      if (!b.loose || b.rest > 1) continue;
      b.v.y -= 9.8 * dt;
      b.mesh.position.addScaledVector(b.v, dt);
      b.mesh.rotation.x += b.spin.x * dt;
      b.mesh.rotation.y += b.spin.y * dt;
      b.mesh.rotation.z += b.spin.z * dt;
      if (b.mesh.position.y < 0.12 && b.v.y < 0) {
        b.mesh.position.y = 0.12;
        b.v.set(b.v.x * 0.5, Math.abs(b.v.y) * 0.32, b.v.z * 0.5);
        b.spin.multiplyScalar(0.5);
        if (Math.abs(b.v.y) < 0.6) {
          b.rest++;
          b.spin.set(0, 0, 0);
          b.v.set(0, 0, 0);
          // Lying flat, whichever way it fell.
          b.mesh.rotation.x = 0;
          b.mesh.rotation.z = Math.PI / 2;
          b.mesh.position.y = 0.06;
        }
      }
    }
  }

  // ---------------------------------------------------------------- smoke, spray and sparks

  private add(p: { x: number; y: number; z: number }, v: THREE.Vector3, life: number, size: number, a: number, col: string): void {
    const q = { p: new THREE.Vector3(p.x, p.y, p.z), v, age: 0, life, size, a, col };
    if (this.puffs.length < this.smoke.count) this.puffs.push(q);
    else this.puffs[this.nextPuff++ % this.smoke.count] = q;
  }

  private puff(x: number, y: number, z: number, n: number, size: number, col: string, a: number): void {
    for (let i = 0; i < n; i++) {
      const r = (): number => this.rng.next() - 0.5;
      this.add({ x: x + r() * 0.8, y: y + r() * 0.5, z: z + r() * 1.6 }, new THREE.Vector3(r() * 2.4, 0.4 + this.rng.next() * 0.9, r() * 2.4), 0.9 + this.rng.next() * 0.9, size * (0.7 + this.rng.next() * 0.8), a, col);
    }
  }

  private spark(): void {
    const r = (): number => this.rng.next() - 0.5;
    this.add({ x: LOT_X - 0.6 + r() * 0.3, y: 0.9 + r() * 0.5, z: EXIT_X + r() * 3 }, new THREE.Vector3(-4 - this.rng.next() * 7, 1 + this.rng.next() * 4, r() * 8), 0.4 + this.rng.next() * 0.6, 0.075, 1, '#ffd890');
  }

  private blow(t: number, shot: number, local: number, dt: number): void {
    if (shot === 2 && t > AT.catch && t < AT.catch + 0.6) {
      // The first cough of the exhaust, blue-grey, out from under the tail.
      const p = this.on(-0.6, 0.35, 2.4, this.tmp);
      this.puff(p.x, p.y, p.z, 1, 0.5, '#7d828c', 0.14);
    }
    this.owed += dt * (shot === 5 ? 80 * Math.min(1, local * 3) : shot >= 7 && this.speed > 4 && this.suv.position.x < LOT_X - 2 ? 34 : 0);
    for (; this.owed >= 1; this.owed--) {
      const sx = this.rng.next() < 0.5 ? -0.78 : 0.78;
      const r = (): number => this.rng.next() - 0.5;
      if (shot === 5) {
        // Burnt rubber off the back tyres.
        const p = this.on(sx + r() * 0.25, 0.1, 1.55, this.tmp);
        const back = this.on(sx, 0.1, 0, new THREE.Vector3()).sub(p).normalize();
        this.add(p, new THREE.Vector3(back.x * 0.9 + r() * 0.8, 0.45 + this.rng.next() * 0.6, back.z * 0.9 + r() * 0.8), 1.6, 0.42 + this.rng.next() * 0.4, 0.34, '#c9c0b8');
      } else {
        // Spray off the wet road.
        this.add(this.on(sx, 0.15, 2.0, this.tmp), new THREE.Vector3(r() * 1.2, 1 + this.rng.next() * 1.3, r() * 1.2), 0.5, 0.26 + this.rng.next() * 0.3, 0.2, '#a9b6cc');
      }
    }
    this.puffs.forEach((q, i) => {
      q.age += dt;
      if (q.age >= q.life) {
        this.smoke.hide(i);
        return;
      }
      const k = q.age / q.life;
      const hot = q.size < 0.1;
      if (hot) q.v.y -= 9 * dt;
      else q.v.multiplyScalar(Math.max(0, 1 - 1.6 * dt));
      q.p.addScaledVector(q.v, dt);
      if (q.p.y < 0.03) q.p.y = 0.03;
      this.smoke.set(i, q.p.x, q.p.y, q.p.z, q.col, hot ? q.size : q.size * (0.6 + 1.6 * k), q.a * (hot ? 1 - k * k : Math.min(1, k * 7) * (1 - k)));
    });
  }

  /** Sizes this frame's smoke for the camera about to draw it. */
  commit(camera: THREE.PerspectiveCamera, heightPx: number): void {
    this.smoke.commit(camera, heightPx);
  }

  dispose(): void {
    this.street.dispose();
  }
}

const UP = new THREE.Vector3(0, 1, 0);
