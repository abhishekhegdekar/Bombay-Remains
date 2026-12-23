import * as THREE from 'three';
import { ROPE_AT, type CineName } from '../audio/cineScore';
import { Rng } from '../core/rng';
import { BLOWS, CABIN, DOCK, LAST, PYLONS, REACH, type Ride } from '../systems/ride';
import type { Caption } from './cinematic';
import { CrowdBuilder, crowdMesh, CrowdMode } from './crowd';
import { EXTRA_LOOKS } from './extraLooks';
import { GeoBuilder } from './geo';
import { gustLines } from './gusts';
import { crouch } from './hunt3d';
import { InHand } from './held';
import { strike } from './poses';
import { Dog, Figure, LOOKS, wornLook, zombieLook, zombiePose, type ZombieKind } from './rig';
import { CLOUD, RopeSite, wireY } from './ropeSite';
import { BRAKE, cabin, CABIN_FLOOR, CABIN_HALF, CRANK, crank, EDGE, farStation, HANGER, LEDGE, LEVERS, PLANK, pylons, ROOF, SLOT, station, trolley, wire } from './ropeWorks';
import { custom, ease, portraitFov, Reel } from './shots';
import { hiss } from './sparks';
import { NAMED } from './stage';
import { shoveHand } from './stances';
import { span, WideScene } from './wideScene';
import { leafLight } from './wind';

const T = ROPE_AT;
const CAPTIONS: readonly Caption[] = [
  { from: 0.5, to: 4, text: 'Three strands in the wire. Two. One.' },
  { from: 5.4, to: 10.2, text: 'Asmita: “Four! Five! Six! And you, Uncle, now!”' },
  { from: 13, to: 16, text: '#Forty years it carried people out to look at the view.' },
  { from: 20.5, to: 23.2, text: 'Om, nine years old: “Can we go again?”' },
  { from: 24.6, to: 29.6, text: 'At Tiger Point, when the wind is right, the water falls up.' },
];

/** Nine in the morning, the sun over the plain behind the station, and white cloud from here to the sea. */
const AIR = new THREE.Color('#c3d9ea');
const TOP = new THREE.Color('#2a72c8');
const SUN = new THREE.Vector3(0.3, 0.56, 0.78).normalize();
const SUN_COL = new THREE.Color('#fff0d2');
/** The cloud's own light and shade, as the screen shows them. */
const LIT = new THREE.Color(1, 0.975, 0.93);
const DARK = new THREE.Color(0.6, 0.68, 0.82);

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const Z = V(0, 0, 1);
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

/** Where he is, for the picture: standing on the plank, down at the brake, or holding on to the hanger on the way home. */
type Stand = 'plank' | 'brake' | 'roof';
const STANDS: Record<Stand, { at: THREE.Vector3; yaw: number }> = {
  plank: { at: V(0, PLANK, 0.2), yaw: Math.PI },
  brake: { at: V(0.66, ROOF, 0.44), yaw: Math.atan2(BRAKE[0] - 0.66, BRAKE[2] - 0.44) },
  roof: { at: V(0, ROOF, -0.5), yaw: 0 },
};

/** The school trip from Akola, Om last; and where each of them stands in the cabin: across, along, and which way. */
const SIX = [...['trip1', 'trip2', 'trip3', 'trip4', 'trip5'].map((k) => EXTRA_LOOKS[k]!), NAMED.Om!];
const WINDOWS: ReadonlyArray<readonly [number, number, number]> = [[0.72, 0.85, 0.9], [0.74, -0.8, 1.9], [-0.7, 0.75, -1.2], [-0.72, -0.75, -1.9], [0.25, 1.12, 0.1], [-0.3, 1.1, -0.2]];

/** The camera from the wire over whatever it follows: how far it stands off, and what it looks at. */
interface Eye { off: THREE.Vector3; to: THREE.Vector3; lens: number }
const EYES: Record<'dock' | 'out' | 'step' | 'clamp' | 'back' | 'last', Eye> = {
  dock: { off: V(2.5, -1.5, 3), to: V(-0.3, -2.1, -7), lens: 52 },
  out: { off: V(1.55, 0.7, 4.7), to: V(-0.1, -2.6, -7), lens: 52 },
  step: { off: V(1.9, 0.5, 4.3), to: V(0, -2.1, -3.2), lens: 46 },
  clamp: { off: V(4.1, -0.7, -3.4), to: V(0.1, -2.5, 0), lens: 44 },
  back: { off: V(-1.6, 0.6, -5.4), to: V(0.2, -2.3, 7), lens: 54 },
  last: { off: V(-2.1, 0.3, -5.2), to: V(0.3, -1.6, 9), lens: 50 },
};

/** Where each of the six stands once off the cabin: across, along, and which way. */
const WAITING: ReadonlyArray<readonly [number, number, number]> = [[3.5, -1.7, -2.4], [4.3, -2.7, -2.0], [3.0, -0.5, -2.7], [5, -1.5, -2.2], [4.1, -0.4, -2.6], [3.3, -2.9, -1.9]];
/** And at the end, all along the rail over the valley: Om at the gap in it. */
const RAIL = EDGE + 0.42;
const ALONG = [2.42, 2.95, 3.5, 4.02, 4.55, 1.72] as const;

/**
 * The ropeway at Tiger Point: Raj out along the wire over a sea of cloud on a plank with two wheels,
 * across to the yellow cabin, and home on its roof (systems/ride.ts has the rules). Then the cut scene:
 * six children, one last strand, and what is left of the ropeway.
 */
export class RopeScene extends WideScene {
  readonly current: CineName = 'rope';
  readonly captions = CAPTIONS;
  private readonly site: RopeSite;
  private readonly trolley = new THREE.Group();
  private readonly crank: THREE.Mesh;
  private readonly cabin = new THREE.Group();
  private readonly inside: THREE.Mesh;
  /** The stretch of wire between the station and the first pylon, hung from the pylon: it comes down when the wire parts. */
  private readonly nearWire = new THREE.Group();
  private readonly strap: THREE.Mesh;
  private readonly gusts = gustLines();
  private readonly sparks = hiss();

  private readonly raj: Figure;
  private readonly tool: InHand;
  private readonly dead: Figure[] = [];
  private readonly girl: Figure;
  private readonly tanvi: Figure;
  private readonly lara: Figure;
  private readonly dog: Dog;
  private readonly six: Figure[] = [];

  private readonly shades = [new THREE.Vector4(), new THREE.Vector4()];
  private readonly ring = { at: V(0, 0, 0), k: 1 };
  /** Which way home is drawn: 1 facing out, -1 facing the station; it goes over slowly, for left and right change sides with it. */
  private facing = 1;
  private stand: Stand = 'plank';
  /** Going over from one place to stand to another: from where, and how far he has got. */
  private readonly from = { at: V(0, 0, 0), turn: new THREE.Quaternion() };
  private over = 1;
  private turned = 0;
  private lastS = 2;
  private swingT = 9;
  private hitT = 9;
  /** Hanging by the harness, 0 to 1. */
  private hanging = 0;
  private slipped = false;
  private own = { a: 0, v: 0 };
  /** The two on the pylon: waiting there, dropping on to the roof, or gone over the side; for how long. */
  private readonly foes = [{ on: 'ledge' as 'ledge' | 'roof' | 'gone', t: 0, at: V(0, 0, 0) }, { on: 'ledge' as 'ledge' | 'roof' | 'gone', t: 0, at: V(0, 0, 0) }];
  private readonly eye = { off: EYES.out.off.clone(), to: EYES.out.to.clone(), lens: 52 };
  private readonly look = V(0, 0, -1);
  private shake = 0;
  private placed = false;
  private windy = 0;
  private hole = 0;

  constructor(gl: THREE.WebGLRenderer, opts: { low: boolean; wear: number }) {
    super(gl, { sky: { horizon: AIR, zenith: TOP, sun: SUN_COL, glow: 0.8, sunDir: SUN, night: 0, rays: 0.35, clouds: 0.3 }, fog: [140, 3700], haze: 0.75, exposure: 1.16, shadow: 10 });
    const s = this.scene;
    this.air.copy(AIR);
    (s.fog as THREE.Fog).color.copy(AIR);
    this.hemi.color.set('#dcebff');
    // (Light comes up off the cloud, nearly as much as down out of the sky.)
    this.hemi.groundColor.set('#c9d6e6');
    this.hemi.intensity = 1.4;
    this.key.color.set('#fff0d6');
    this.key.intensity = 2.5;
    this.keyDir.copy(SUN);
    leafLight(this.leafGlow.value, 0.9, GeoBuilder.leafFine);

    this.site = new RopeSite(!opts.low);
    s.add(this.site.group);
    const b = new GeoBuilder();
    const glow = new GeoBuilder();
    station(b, glow);
    pylons(b);
    farStation(b);
    this.mesh(b, true);
    s.add(new THREE.Mesh(glow.build(), this.glowMat));
    const w = new GeoBuilder();
    wire(w, PYLONS[0]);
    this.mesh(w, false).userData.backdrop = true;
    const n = new GeoBuilder();
    wire(n, 0, PYLONS[0], [0, -wireY(PYLONS[0]), PYLONS[0]]);
    this.nearWire.add(this.mesh(n, false));
    this.nearWire.position.set(0, wireY(PYLONS[0]), -PYLONS[0]);
    s.add(this.nearWire);

    const tb = new GeoBuilder();
    trolley(tb);
    const cb = new GeoBuilder();
    crank(cb);
    this.crank = this.mesh(cb, true);
    this.crank.position.set(0, CRANK.y, CRANK.z);
    this.trolley.add(this.mesh(tb, true), this.crank);
    const [yb, gb] = [new GeoBuilder(), new GeoBuilder()];
    cabin(yb, gb);
    const pane = new THREE.Mesh(gb.build(), new THREE.MeshBasicMaterial({ color: '#d8eef6', transparent: true, opacity: 0.16, depthWrite: false }));
    pane.renderOrder = 3;
    pane.userData.backdrop = true;
    this.inside = this.children(opts.low);
    this.cabin.add(this.mesh(yb, true), pane, this.inside);
    s.add(this.trolley, this.cabin, this.gusts.mesh, this.sparks.mesh);
    this.strap = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 5).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: '#d8622a' }));
    this.strap.userData.ownsMaterial = true;
    s.add(this.strap);

    const someone = (look: ConstructorParameters<typeof Figure>[0]): Figure => {
      const f = new Figure({ ...look, rightArm: true }, this.mat, this.glowMat);
      s.add(f.root);
      return f;
    };
    this.raj = someone(wornLook(LOOKS.raj, opts.wear));
    this.tool = new InHand('spanner', this.raj, this.mat, this.glowMat);
    this.girl = someone(NAMED.Asmita!);
    this.tanvi = someone(wornLook(LOOKS.tanvi, opts.wear));
    this.lara = someone(wornLook(LOOKS.lara, opts.wear));
    this.six.push(...SIX.map(someone));
    this.dog = new Dog(this.mat);
    s.add(this.dog.root);
    // The riggers who went up on Sunday to see to the wire.
    (['walker', 'runner'] as ZombieKind[]).forEach((kind, i) => this.dead.push(someone(zombieLook(kind, 5 + i * 6, { hair: '#2a2420', hairStyle: 'helmet', helmet: i ? '#d8dce0' : '#e0b030', top: i ? '#3a6a8a' : '#d8742a', top2: '#e8e2c0', topStyle: 'jacket', legs: '#3a4a6a', shoes: '#3a2a1e', extras: ['reflective', 'torn'] }))));
    this.shadows();
    this.reel = this.shots();
  }

  /** Those in the cabin, at its windows, up on the benches: all in one draw, for far off. */
  private children(low: boolean): THREE.Mesh {
    const rng = new Rng(616);
    const crowd = new CrowdBuilder();
    SIX.forEach((look, i) => {
      if (low && i % 2) return;
      const [x, z, ry] = WINDOWS[i]!;
      crowd.add(new Figure(look, this.mat, undefined, 'crowd'), x, z, ry, { mode: i % 3 ? CrowdMode.Idle : CrowdMode.Cheer, seed: rng.next() }, CABIN_FLOOR + 0.3);
    });
    const m = crowdMesh(crowd.build());
    m.frustumCulled = false;
    m.castShadow = false;
    return m;
  }

  /** The same six as themselves, while he is close enough to see their faces. */
  private aboard(close: boolean, dt: number): void {
    this.inside.visible = !close;
    this.six.forEach((f, i) => {
      f.root.visible = close;
      if (!close) return;
      const [x, z, ry] = WINDOWS[i]!;
      f.root.position.copy(this.cabin.localToWorld(V(x, CABIN_FLOOR + 0.3, z)));
      f.root.quaternion.copy(this.cabin.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(UP, ry));
      f.pose({ phase: 0, stride: 0, time: this.t + i * 1.7, lean: 0.04 });
      if (i % 3 === 0) strike(f, 'cheer', 0, 0, undefined, null, this.t, 9, i);
      else f.head.rotation.x -= 0.34;
      f.setExpression(i % 3 ? 'curious' : 'warm');
      f.unsnap(dt);
    });
  }

  /** Which way the camera looks, degrees from north, for the compass: out over the valley is west. */
  get heading(): number {
    return (((270 + (Math.atan2(this.look.x, -this.look.z) * 180) / Math.PI) % 360) + 360) % 360;
  }

  restart(): void {
    this.placed = false;
    this.film = -1;
    this.facing = 1;
    this.stand = 'plank';
    this.over = 1;
    this.hanging = this.shake = this.hole = this.windy = 0;
    this.swingT = this.hitT = 9;
    this.lastS = 2;
    this.own = { a: 0, v: 0 };
    for (const f of this.foes) Object.assign(f, { on: 'ledge', t: 0 });
    this.cabin.visible = this.trolley.visible = this.inside.visible = true;
    this.nearWire.rotation.x = 0;
    this.site.hole(0, 0, 0);
  }

  jolt(k: number): void {
    this.shake = Math.max(this.shake, k);
  }

  /** Draws the play. */
  play(g: Ride, dt: number): void {
    this.t += dt;
    const home = g.phase === 'back' || g.phase === 'done';
    this.facing += clamp((home ? -1 : 1) - this.facing, -dt * 1.6, dt * 1.6);
    if (!this.placed) this.facing = home ? -1 : 1;
    this.windy += ((g.gust === 'blow' ? g.wind : g.gust === 'warn' ? 0.5 : 0.1) - this.windy) * Math.min(1, dt * 3);
    const onTrolley = g.phase === 'out' || g.phase === 'step';
    this.hang(this.cabin, onTrolley ? CABIN : g.s, (onTrolley ? g.hang : g.swing) * this.facing);
    // Left to itself the trolley swings on its own hook, pushed along in front of the cabin.
    this.own.v += (-3.05 * this.own.a - 0.5 * this.own.v + (onTrolley ? 0 : 0.4 * g.swing * this.facing + g.wind * 0.1 * Math.sin(this.t * 1.3))) * dt;
    this.own.a = onTrolley ? g.swing : this.own.a + this.own.v * dt;
    this.hang(this.trolley, onTrolley ? g.s : g.s - REACH, this.own.a);
    this.turned += (g.s - this.lastS) / 0.32;
    this.lastS = g.s;
    this.crank.rotation.x = -this.turned;

    this.swingT = g.events.blow1 ? 0 : this.swingT + dt;
    this.hitT = g.events.hit ? 0 : this.hitT + dt;
    if (g.events.slip) this.slipped = true;
    if (g.stuck <= 0) this.slipped = false;
    this.hanging += ((this.slipped ? 1 : 0) - this.hanging) * Math.min(1, dt * (this.slipped ? 9 : 5));
    this.him(g, dt);
    this.pylonDead(g, dt);
    this.platform();
    this.aboard(g.phase === 'step' || g.phase === 'clamp', dt);
    this.follow(g, dt);
    this.placed = true;
    this.shades[1]!.set(this.trolley.position.x, this.trolley.position.y - 2, this.trolley.position.z, 1.5);
    this.ring.at.copy(onTrolley ? this.trolley.position : this.cabin.position).y -= 1.5;
    const speed = Math.abs(g.v);
    this.sparks.update(this.t, V(0, wireY(g.s) - 0.02, -g.s), home ? clamp(g.strain * 1.4 - 0.2, 0, 1) * Math.min(1, speed / 2) : 0);
    this.frame(dt);
  }

  /** Hangs a thing from the wire, `s` along it and swung `a` to the right of straight down (to the right going out). */
  private hang(o: THREE.Group, s: number, a: number): void {
    o.position.set(0, wireY(s), -s);
    o.rotation.set(0, 0, a);
    o.updateMatrixWorld(true);
  }

  /** Raj: wherever he has to stand, his weight against the swing, his hands on what there is to hold. */
  private him(g: Ride, dt: number): void {
    const f = this.raj;
    const want: Stand = g.phase === 'out' || g.phase === 'step' ? 'plank' : g.phase === 'clamp' ? 'brake' : 'roof';
    if (want !== this.stand) {
      this.stand = want;
      this.over = this.placed ? 0 : 1;
      this.from.at.copy(f.root.position);
      this.from.turn.copy(f.root.quaternion);
    }
    const hop = want === 'brake';
    this.over = Math.min(1, this.over + dt / (hop ? 0.62 : 0.8));
    this.settle(want, g.lean * this.facing, dt);
    f.setExpression(g.reached || g.aboard > 0 || this.hanging > 0.3 ? 'afraid' : g.gust === 'blow' || g.left >= 0 ? 'tense' : 'neutral');
  }

  private settle(want: Stand, lean: number, dt: number): void {
    const f = this.raj;
    const on = want === 'plank' ? this.trolley : this.cabin;
    const { at, yaw } = STANDS[want];
    const drop = this.hanging * (want === 'plank' ? 1.62 : 1.0);
    const k = ease(this.over);
    const place = on.localToWorld(at.clone().add(V(want === 'plank' ? 0 : this.hanging * 1.3, -drop, 0)));
    // (Leaning is from the feet: over to the right as he sees it.)
    const turn = on.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(Z, -lean * 0.3 * (want === 'brake' ? 0 : 1) * (1 - this.hanging))).multiply(new THREE.Quaternion().setFromAxisAngle(UP, yaw));
    f.root.visible = true;
    f.root.position.lerpVectors(this.from.at, place, k).y += Math.sin(Math.PI * this.over) * (want === 'brake' ? 0.5 : 0.08);
    f.root.quaternion.slerpQuaternions(this.from.turn, turn, k);
    if (this.over >= 1) f.root.position.copy(place), f.root.quaternion.copy(turn);
    this.tool.mesh.visible = want === 'brake';
    const mid = Math.sin(Math.PI * this.over);
    const right = V(1, 0, 0).applyQuaternion(f.root.quaternion);
    const ahead = V(0, 0, 1).applyQuaternion(f.root.quaternion);
    // (Local +x is a figure's left.)
    const pole = (s: number, down = 1): THREE.Vector3 => right.clone().multiplyScalar(-s * 0.7).add(V(0, -down, 0)).addScaledVector(ahead, -0.3);
    if (this.over < 0.9 && want === 'brake') {
      f.pose({ phase: 1.35 + this.over * 0.6, stride: 0.9 * mid + 0.1, run: 0.6, time: this.t, lean: 0.2 });
      for (const [side, s] of [['L', -1], ['R', 1]] as const) f.handOn(side, { at: on.localToWorld(V(s * -HANGER, -1.05, 0.1)), fingers: ahead, palm: V(0, -1, 0), pole: pole(s) }, ease(this.over / 0.9), [0.5, 0.6, 0.6]);
      f.unsnap(dt);
      return;
    }
    if (want === 'brake') {
      // Down on one knee at the lever, and the big spanner coming down on it.
      const u = this.swingT;
      const lift = u < 0.09 ? 1 - u / 0.09 : u < 0.2 ? 0 : Math.min(1, (u - 0.2) / 0.2);
      f.pose({ phase: 0, stride: 0, time: this.t, lean: 0.2 + 0.14 * (1 - lift) });
      crouch(f, 0.92, 0, 0);
      f.root.updateMatrixWorld(true);
      const lever = on.localToWorld(V(...BRAKE));
      f.handOn('R', { at: lever.clone().addScaledVector(ahead, -0.34).add(V(0, 0.1 + 0.42 * lift, 0)).addScaledVector(right, -0.02), fingers: ahead.clone().add(V(0, 0.5 * lift, 0)), palm: right.clone().multiplyScalar(1).add(V(0, -0.1, 0)), pole: pole(1, 0.6) }, 1, [0.85, 0.95, 1]);
      f.handOn('L', { at: on.localToWorld(V(HANGER, -1.62, 0.02)), fingers: ahead, palm: right.clone().multiplyScalar(-1), pole: pole(-1) }, 1, [0.8, 0.95, 1]);
      f.unsnap(dt);
      return;
    }
    if (this.hanging > 0.02) {
      // Both hands on the edge, his legs over nothing.
      f.pose({ phase: this.t * 5, stride: 0.45 * this.hanging, time: this.t, lean: -0.05 });
      f.head.rotation.x -= 0.4 * this.hanging;
      f.root.updateMatrixWorld(true);
      for (const [side, s] of [['L', -1], ['R', 1]] as const) {
        const grip = want === 'plank' ? V(s * 0.24, PLANK + 0.01, 0.02 - s * 0.1) : V(CABIN_HALF.x - 0.12, ROOF + 0.14, -0.5 + s * 0.22);
        f.handOn(side, { at: on.localToWorld(grip), fingers: V(0, 1, 0).addScaledVector(ahead, 0.5), palm: V(0, -0.3, 0).addScaledVector(ahead, 1), pole: pole(s, 0.4) }, 1, [0.9, 1, 1]);
      }
      f.unsnap(dt);
      return;
    }
    f.pose({ phase: 0, stride: 0, time: this.t, lean: want === 'plank' ? 0.16 : 0.1 });
    // Knees a little bent, his feet apart: nobody stands straight up there.
    f.hips.position.y -= 0.045;
    for (const [leg, shin, s] of [[f.legL, f.shinL, 1], [f.legR, f.shinR, -1]] as const) {
      leg.rotation.x -= 0.3;
      shin.rotation.x += 0.52;
      leg.rotation.z += s * (want === 'plank' ? 0.02 : 0.12);
    }
    f.root.updateMatrixWorld(true);
    if (want === 'plank') {
      this.crank.updateMatrixWorld(true);
      for (const [side, s] of [['L', -1], ['R', 1]] as const) {
        f.handOn(side, { at: this.crank.localToWorld(V(s * (CRANK.x + 0.08), s * CRANK.r, 0)), fingers: ahead, palm: V(0, -1, 0), pole: pole(s) }, k, [0.85, 0.95, 1]);
      }
    } else {
      const shove = this.hitT < 0.34 ? Math.sin(Math.PI * Math.min(1, this.hitT / 0.34)) : 0;
      if (shove > 0) {
        f.torso.rotation.x += 0.24 * shove;
        for (const [side, s] of [['L', -1], ['R', 1]] as const) f.hand(side, shoveHand(s), 0.35 + 0.65 * shove, [0.05, 0.05, 0.05]);
      } else for (const [side, s] of [['L', -1], ['R', 1]] as const) {
        f.handOn(side, { at: on.localToWorld(V(s * -HANGER, -1.24 + s * 0.09, -0.03)), fingers: ahead.clone().add(right.clone().multiplyScalar(-s * 0.4)), palm: right.clone().multiplyScalar(s), pole: pole(s) }, k, [0.85, 0.95, 1]);
      }
    }
    f.unsnap(dt);
  }

  /** The harness: from his belt to the wire. */
  private clip(on: THREE.Group): void {
    this.strap.visible = this.raj.root.visible && on.visible;
    if (!this.strap.visible) return;
    const belt = this.raj.root.localToWorld(V(0.12, 0.98, 0.04));
    span(this.strap, belt, on.localToWorld(V(0.1, -0.24, on === this.trolley ? 0.2 : 0)));
  }

  /** The two on the first pylon: after him as he goes by, then down on to the roof with him. */
  private pylonDead(g: Ride, dt: number): void {
    const p = PYLONS[0];
    if (g.events.board) this.foes.forEach((o, i) => (Object.assign(o, { on: 'roof', t: 0 }), o.at.copy(this.dead[i]!.root.position)));
    this.foes.forEach((o, i) => {
      const f = this.dead[i]!;
      o.t += dt;
      // The nearer of them has it first.
      if (o.on === 'roof' && g.aboard < 2 - i) Object.assign(o, { on: 'gone', t: 0 }), o.at.copy(f.root.position);
      f.root.visible = Math.abs(g.s - p) < 90 && !(o.on === 'gone' && f.root.position.y < CLOUD - 6);
      if (!f.root.visible) return;
      if (o.on === 'ledge') {
        const near = Math.abs(g.s - p);
        const want = clamp(1 - (near - 3) / 9, 0, 1);
        const [x, z] = [-(LEDGE.x + 0.62 - 0.38 * want), -p + (i ? 0.62 : -0.45) + clamp(p - g.s, -0.5, 0.5) * 0.7 * want];
        f.root.position.set(x, wireY(p) + LEDGE.y, z);
        f.root.rotation.set(0, Math.atan2(-x, -g.s - z) * (near < 30 ? 1 : 0) + (near < 30 ? 0 : 1.2 + i), 0);
        zombiePose(f, i ? 'runner' : 'walker', 0, this.t + i * 1.7, { ...this.snatch(want > 0.3, i), stagger: 0, move: 0, alert: near < 24 ? 1 : 0 });
      } else if (o.on === 'roof') {
        const k = Math.min(1, o.t / 0.55);
        const turn = g.aboard === 2 - i;
        const at = this.cabin.localToWorld(V(turn ? 0.34 : -0.5, ROOF, turn ? 0.42 : 0.95));
        f.root.position.lerpVectors(o.at, at, ease(k)).y += Math.sin(Math.PI * k) * 0.35;
        f.root.quaternion.copy(this.cabin.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.PI + (turn ? 0.35 : -0.4)));
        zombiePose(f, i ? 'runner' : 'walker', this.t * 2, this.t + i * 1.7, { ...this.snatch(turn && this.hitT > 0.4, i), stagger: turn && this.hitT < 0.4 ? 0.3 * (1 - this.hitT / 0.4) : 0, move: 0.2, alert: 1 });
      } else {
        // Over the side.
        const s = o.t;
        f.root.position.set(o.at.x + (i ? -1 : 1) * 2.6 * s, o.at.y + 1.6 * s - 4.9 * s * s, o.at.z + 1.4 * s);
        f.root.rotation.set(-2.2 * s, Math.PI, (i ? 1 : -1) * 1.1 * s);
        zombiePose(f, i ? 'runner' : 'walker', this.t * 6, this.t, { lunge: 0.2, stagger: 0.2, windup: 1 });
      }
      f.unsnap(dt);
    });
  }

  /** A grab, and another grab: rearing back and then thrown forward, as zombiePose has it. */
  private snatch(at: boolean, i: number): { lunge: number; windup: number } {
    return { lunge: at ? 1 - ((this.t * 0.8 + i * 0.45) % 1) : 0, windup: 1 };
  }

  /** Those who wait at the station. */
  private platform(): void {
    const put = (f: Figure, x: number, z: number, ry: number, hold: 'hips' | 'clasp' | 'none'): void => {
      f.root.visible = true;
      f.root.position.set(x, 0, z);
      f.root.rotation.set(0, ry, 0);
      f.pose({ phase: 0, stride: 0, time: this.t + x, lean: 0.05 });
      if (hold !== 'none') f.stance(hold, 1);
    };
    put(this.tanvi, 2.7, EDGE + 1.6, Math.PI - 0.15, 'clasp');
    put(this.lara, 3.35, EDGE + 1.35, Math.PI + 0.1, 'none');
    this.dog.root.visible = true;
    this.dog.root.position.set(2.2, 0, EDGE + 2.3);
    this.dog.root.rotation.y = Math.PI;
    this.dog.act({ time: this.t, sit: 1, wag: 0.3, look: Math.sin(this.t * 0.4) * 0.3 });
    this.atLevers(0.5 + 0.5 * Math.sin(this.t * 0.6));
  }

  /** Asmita, both hands on the levers of the winch, her eyes on the wire. */
  private atLevers(pull: number): void {
    const f = this.girl;
    f.root.visible = true;
    f.root.position.set(LEVERS.x, 0, LEVERS.z - 0.12);
    f.root.rotation.set(0, Math.PI / 2 + 0.24, 0);
    f.pose({ phase: 0, stride: 0, time: this.t, lean: 0.12 + 0.1 * pull });
    f.head.rotation.y += 0.7;
    f.root.updateMatrixWorld(true);
    for (const [side, dz] of [['L', -0.42], ['R', 0.2]] as const) {
      f.handOn(side, { at: V(LEVERS.x + 0.35, 1.36, LEVERS.z + dz), fingers: V(1, 0.1, 0), palm: V(0.2, -1, 0), pole: V(-0.4, -1, side === 'L' ? -0.6 : 0.6) }, 1, [0.8, 0.9, 1]);
    }
  }

  private follow(g: Ride, dt: number): void {
    const last = g.phase === 'back' && g.s < LAST.from + 6 || g.phase === 'done';
    const want = EYES[last ? 'last' : g.phase === 'done' ? 'last' : g.phase === 'out' && g.s < 7 ? 'dock' : g.phase];
    const k = this.placed ? 1 - Math.exp(-dt * 1.9) : 1;
    this.eye.off.lerp(want.off, k);
    this.eye.to.lerp(want.to, k);
    this.eye.lens += (want.lens - this.eye.lens) * k;
    // Round the outside of whatever hangs there, never through it.
    const flat = Math.hypot(this.eye.off.x, this.eye.off.z);
    if (flat < 3.6) this.eye.off.x *= 3.6 / flat, this.eye.off.z *= 3.6 / flat;
    const from = V(0, wireY(g.s), -g.s);
    const wide = this.portrait ? 1.22 : 1;
    this.camera.position.copy(from).add(V(this.eye.off.x * (this.portrait ? 0.6 : 1), this.eye.off.y, this.eye.off.z * wide));
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const jar = this.shake * this.shake * 0.05 + this.windy * this.windy * 0.004;
    const to = from.add(this.eye.to);
    this.look.subVectors(to, this.camera.position).normalize();
    this.camera.lookAt(to);
    this.camera.rotateZ(-0.16 * g.swing + Math.sin(this.t * 13) * jar);
    this.camera.rotateX(Math.sin(this.t * 17 + 1) * jar);
    this.fov(this.portrait ? portraitFov(this.eye.lens) : this.eye.lens);
    this.at.copy(g.phase === 'out' || g.phase === 'step' ? this.trolley.position : this.cabin.position).y -= 2;
    this.clip(g.phase === 'out' || g.phase === 'step' ? this.trolley : this.cabin);
  }

  protected override frame(dt: number): void {
    this.shades[0]!.set(this.cabin.position.x, this.cabin.position.y - 3.4, this.cabin.position.z, this.cabin.visible ? 2.6 : 0);
    this.site.update(this.t, dt, { lit: LIT, dark: DARK, sun: SUN }, this.shades, this.ring, this.windy);
    this.gusts.now.value = this.t;
    this.gusts.k.value += (Math.max(0, (this.windy - 0.35) / 0.65) - this.gusts.k.value) * Math.min(1, dt * 5);
    this.gusts.mesh.position.copy(this.camera.position);
    this.camera.getWorldDirection(this.look);
    this.gusts.mesh.rotation.y = Math.atan2(this.look.x, this.look.z);
    super.frame(dt);
  }

  // ------------------------------------------------------------------ the cut scene

  private shots(): Reel {
    return new Reel([
      // From the platform: the yellow cabin comes in out of the white, and he is on its roof.
      custom('establish', T.dock + 0.9, (u, _l, out) => {
        const k = ease(u);
        out.pos.set(out.narrow ? 2.2 : 3.4, 1.55, 1.6 - 1.4 * k);
        out.look.set(-0.7 + 0.5 * k, 2.1 - 0.5 * k, -9);
        out.fov = 48;
      }, 'in they come'),
      // Along the edge: one after another over the gap.
      custom('track', T.part - T.dock - 0.9, (u, _l, out) => {
        const k = ease(u);
        out.pos.set(4.9 - 0.4 * k, 1.6 + 0.15 * k, -8.6 + 0.8 * k);
        out.look.set(1.5, 1.35, -3.4 + 0.3 * k);
        out.fov = 50;
      }, 'six of them'),
      // The wire lets go.
      custom('establish', T.down - T.part, (u, _l, out) => {
        out.pos.set(10.5 + 0.8 * u, 1.6, -19);
        out.look.set(0, 1.2 - 2.2 * u * u, -4.5);
        out.fov = 44;
      }, 'the wire'),
      // Straight down after it, its shadow coming up to meet it.
      custom('establish', T.still - T.down, (u, _l, out) => {
        const c = this.cabin.position;
        const into = V(-0.3, CLOUD, -34);
        out.pos.set(1.1, 2.7 - 0.2 * u, EDGE - 0.1);
        out.look.set(c.x, c.y - 3, c.z).lerp(into, this.cabin.visible ? ease(Math.min(1, u * 1.5)) : 1);
        out.fov = 50 - 14 * ease(u);
      }, 'down'),
      // Nine of them and a dog, looking at a hole in a cloud.
      custom('reaction', T.rail - T.still, (u, _l, out) => {
        const k = ease(u);
        out.pos.set(1.7 + 0.4 * k, 0.5 + 0.2 * k, -14 + 1.7 * k);
        out.look.set((out.narrow ? 2.5 : 3.1) - 0.3 * k, 1.05 - 0.05 * k, EDGE);
        out.fov = (out.narrow ? 36 : 40) - 5 * k;
      }, 'nobody speaks'),
      // Behind them, and up: the white from here to the sea, and the water going the wrong way.
      custom('establish', T.end - T.rail, (u, _l, out) => {
        const k = ease(u);
        out.pos.set(-0.5 - 1.1 * k, 1.7 + 1.7 * k, -0.6 + 1.6 * k);
        out.look.set(52 + 6 * k, -4 + 9 * k, -112);
        out.fov = 42 + 4 * k;
      }, 'the water falls up'),
    ]);
  }

  protected act(v: number, dt: number): void {
    this.windy += ((v < T.part ? 0.3 : v < T.rail - 0.8 ? 0.12 : 0.85) - this.windy) * Math.min(1, dt * 1.6);
    // In, quickly at first, then a knock as it comes to rest; and it sinks as the strands go.
    const u = Math.min(1, v / T.dock);
    const s = DOCK + 15 * (1 - u) * (1.25 - 0.25 * u);
    const sunk = T.strands.reduce((n, at) => n + (v > at ? 0.13 * ease(Math.min(1, (v - at) / 0.14)) + 0.03 * Math.exp(-(v - at) * 4) * Math.sin((v - at) * 26) : 0), 0);
    const swing = 0.1 * Math.exp(-v * 0.35) * Math.sin(v * 1.5 + 0.6);
    this.hang(this.cabin, s, swing);
    this.hang(this.trolley, s - REACH, swing * 1.6);
    this.cabin.position.y -= sunk;
    this.trolley.position.y -= sunk * 0.8;
    const fall = v - T.part - 0.25;
    this.nearWire.rotation.x = 0;
    if (fall > 0) {
      // (Down 36 metres of air, holding up a little on the end of the wire at first.)
      const drop = Math.min(4.2 * fall * fall, 6 + 11.2 * Math.max(0, fall - 0.9));
      this.cabin.position.y -= drop;
      // (Still on the wire, whose other end is out at the pylon, it is swung away from the rock.)
      this.cabin.position.z -= 1.6 * fall + 2.3 * fall * fall;
      this.cabin.rotation.set(-0.34 * fall, 0.1 * fall, 0.22 * fall);
      this.trolley.position.y -= drop * 1.1;
      this.trolley.position.z -= 0.6 * fall + 1.4 * fall * fall;
      this.trolley.rotation.set(0.9 * fall, 0, -0.7 * fall);
      this.nearWire.rotation.x = -1.35 * ease(Math.min(1, fall / 1.7));
    }
    this.cabin.visible = this.cabin.position.y > CLOUD - 7;
    this.trolley.visible = this.trolley.position.y > CLOUD - 7;
    if (fall > 0 && this.hole === 0 && this.cabin.position.y - 3.4 < CLOUD + 2) this.hole = 0.02, this.fell.copy(this.cabin.position);
    if (this.hole > 0) this.hole += dt;
    this.site.hole(this.fell.x, this.fell.z, this.hole);
    this.cabin.updateMatrixWorld(true);
    this.trolley.updateMatrixWorld(true);
    this.inside.visible = false;
    this.crank.rotation.x += dt * 2 * (1 - u);
    for (const f of this.dead) f.root.visible = false;
    this.landed(v, dt);
    this.shades[1]!.set(this.trolley.position.x, this.trolley.position.y - 2, this.trolley.position.z, this.trolley.visible ? 1.4 : 0);
    this.ring.at.copy(this.cabin.position).y -= 2;
    this.ring.k = this.cabin.visible ? 1 : Math.max(0, 1 - (v - T.into) * 2);
    this.sparks.update(this.t, V(0, wireY(s), -s), v < T.dock ? 1 - u * 0.5 : [...T.strands, T.part].some((at) => v > at && v < at + 0.25) ? 1 : 0);
    this.at.set(1.5, 1, v < T.dock ? -s * 0.5 - 2 : -5);
  }
  private readonly fell = V(0, 0, 0);

  /** Six children, and Raj after them, across the gap; then all of them at the edge. */
  private landed(v: number, dt: number): void {
    const floor = this.cabin.localToWorld(V(0.62, CABIN_FLOOR, 0.05));
    const late = v >= T.rail;
    const still = v >= T.still - 0.02;
    const look = (f: Figure, at: THREE.Vector3): void => {
      const p = f.root.position;
      const h = f.root.scale.y * 1.5;
      f.head.rotation.x += clamp(Math.atan2(p.y + h - at.y, Math.hypot(at.x - p.x, at.z - p.z)), -0.5, 0.6) * 0.8;
    };
    this.six.forEach((f, i) => {
      const r = f.root;
      r.visible = true;
      const t = v - T.jump - i * T.every;
      const [wx, wz, wr] = WAITING[i]!;
      if (still) {
        r.position.set(ALONG[i]!, 0, RAIL + (i % 2) * 0.1);
        r.rotation.set(0, Math.PI, 0);
        f.pose({ phase: 0, stride: 0, time: this.t + i * 1.3, lean: 0.14 });
        look(f, this.fell.clone().setY(CLOUD));
        f.setExpression(i === 5 && v > T.again - 0.4 ? 'warm' : late ? 'curious' : 'afraid');
        if (i === 5 && v > T.again - 0.5) {
          // He is the only one who looks up.
          const k = ease(Math.min(1, (v - T.again + 0.5) / 0.5));
          f.head.rotation.x -= 0.45 * k;
          f.head.rotation.y += 0.4 * k;
        }
      } else if (t < -0.35) {
        r.position.copy(floor).add(V(-0.25 - (i % 3) * 0.32, 0, (i % 2 ? 0.5 : -0.45) * (i ? 1 : 0)));
        r.rotation.set(0, Math.PI / 2, 0);
        f.pose({ phase: 0, stride: 0, time: this.t + i, lean: 0.1 });
        f.setExpression('afraid');
      } else if (t < 0.42) {
        // To the sill, and over.
        const k = (t + 0.35) / 0.77;
        const hop = Math.max(0, (k - 0.34) / 0.66);
        const from = floor.clone().add(V(0.35 * Math.min(1, k / 0.34), 0, 0));
        r.position.lerpVectors(from, V(SLOT + 0.62, 0, -4 + 0.05), hop).y += Math.sin(Math.PI * hop) * 0.42;
        r.rotation.set(0, Math.PI / 2, 0);
        f.pose({ phase: hop > 0 ? 1.4 : k * 9, stride: hop > 0 ? 1 : 0.5, run: hop > 0 ? 0.8 : 0, time: this.t, lean: 0.25 });
        if (hop > 0) for (const [side, s] of [['L', -1], ['R', 1]] as const) f.hand(side, { at: V(s * 0.42, 0.62, 0.2), fingers: V(s * 0.6, 1, 0.3), palm: V(0, -0.2, 1), pole: V(s, -0.5, -0.4) }, Math.sin(Math.PI * Math.min(1, hop * 1.1)), [0.1, 0.05, 0.05]);
      } else {
        // Out of the way of the next one.
        const go = Math.min(1, (t - 0.42) / 1.5);
        const [sx, sz] = [SLOT + 0.62, -3.95];
        r.position.set(lerp(sx, wx, go), 0, lerp(sz, wz, go));
        const way = Math.atan2(wx - sx, wz - sz);
        r.rotation.set(0, go < 1 ? way : lerp(way, wr + Math.PI * 0, Math.min(1, (t - 1.92) * 3)), 0);
        f.pose({ phase: go * 11, stride: go < 1 ? 1 : 0, run: go < 1 ? 0.5 : 0, time: this.t + i, lean: go < 1 ? 0.18 : 0.03 });
        f.setExpression('warm');
      }
      f.unsnap(dt);
    });

    // Raj: home on the roof, then down to the platform as it goes.
    const f = this.raj;
    const t = v - T.raj;
    this.tool.mesh.visible = false;
    f.root.visible = true;
    if (still) {
      f.root.position.set(2.15, 0, RAIL + 0.95);
      f.root.quaternion.setFromAxisAngle(UP, Math.PI);
      f.pose({ phase: 0, stride: 0, time: this.t, lean: 0.08 });
      f.stance('hips', 1);
      look(f, this.fell.clone().setY(CLOUD));
      f.setExpression(v > T.again + 0.6 ? 'warm' : 'tense');
      if (v > T.again + 0.5 && !late) f.head.rotation.y += 0.35 * ease(Math.min(1, (v - T.again - 0.5) / 0.6));
    } else if (t < 0) {
      this.over = 1;
      this.stand = 'roof';
      this.hanging = 0;
      this.hitT = 9;
      this.settle('roof', 0, dt);
      f.setExpression('tense');
    } else {
      const k = Math.min(1, t / 0.62);
      const from = this.cabin.localToWorld(V(0.7, ROOF, -0.5));
      const land = V(SLOT + 0.85, 0, -4.9);
      if (t < 0.03) this.from.at.copy(from);
      f.root.position.lerpVectors(this.from.at, land, k);
      f.root.position.y = lerp(this.from.at.y, 0, k * k) + 0.3 * Math.sin(Math.PI * k) * (1 - k);
      f.root.quaternion.setFromAxisAngle(UP, Math.PI / 2);
      const crouch = k < 1 ? 0 : Math.max(0, 1 - (t - 0.62) / 0.7);
      f.pose({ phase: 1.3, stride: k < 1 ? 0.7 : 0, run: k < 1 ? 0.6 : 0, time: this.t, lean: 0.2 + 0.5 * crouch });
      f.hips.position.y -= 0.26 * crouch;
      for (const [leg, shin] of [[f.legL, f.shinL], [f.legR, f.shinR]] as const) leg.rotation.x -= 0.85 * crouch, shin.rotation.x += 1.3 * crouch;
      f.setExpression('tense');
    }
    f.unsnap(dt);
    this.strap.visible = false;
    if (t < 0) this.clip(this.cabin);
    this.others(v, late, still, look);
  }

  private others(v: number, late: boolean, still: boolean, look: (f: Figure, at: THREE.Vector3) => void): void {
    const down = this.fell.clone().setY(CLOUD);
    const put = (f: Figure, x: number, z: number, ry: number, lean: number): void => {
      f.root.visible = true;
      f.root.position.set(x, 0, z);
      f.root.rotation.set(0, ry, 0);
      f.pose({ phase: 0, stride: 0, time: this.t + x, lean });
    };
    if (still) {
      put(this.girl, 3.85, RAIL + 0.85, Math.PI, 0.08);
      this.girl.stance(late ? 'fold' : 'clasp', 1);
      look(this.girl, down);
      this.girl.setExpression(v > T.again + 0.6 ? 'warm' : 'sad');
      put(this.tanvi, 2.95, RAIL + 0.8, Math.PI + 0.05, 0.06);
      this.tanvi.stance('clasp', 1);
      look(this.tanvi, down);
      put(this.lara, 5.1, RAIL + 0.05, Math.PI, 0.12);
      look(this.lara, down);
      for (const f of [this.tanvi, this.lara]) f.setExpression(late ? 'warm' : 'afraid');
      this.dog.root.position.set(5.65, 0, RAIL + 0.3);
      this.dog.root.rotation.y = Math.PI;
      this.dog.act({ time: this.t, sit: 1, wag: late ? 0.6 : 0, look: late ? 0 : Math.sin(this.t * 1.2) * 0.2 });
      return;
    }
    // The brake hard on as they come in, and held.
    this.atLevers(v < T.dock ? 1 : 0.4);
    this.girl.setExpression('tense');
    // Tanvi at the gap, a hand out to each of them; Lara further back, with the dog.
    put(this.tanvi, 1.98, -2.75, -2.75, 0.2);
    this.tanvi.hand('R', { at: V(0.2, 0.3, 0.5), fingers: V(0, 0.1, 1), palm: V(-0.6, 0.6, 0), pole: V(0.8, -1, 0) }, 1, [0.1, 0.1, 0.15]);
    this.tanvi.hand('L', { at: V(-0.24, 0.24, 0.42), fingers: V(0, 0.1, 1), palm: V(0.6, 0.6, 0), pole: V(-0.8, -1, 0) }, 1, [0.1, 0.1, 0.15]);
    this.tanvi.setExpression('warm');
    put(this.lara, 5.1, -3.2, -1.9, 0.06);
    this.lara.setExpression('warm');
    this.dog.root.visible = true;
    this.dog.root.position.set(4.9, 0, -4.3);
    this.dog.root.rotation.y = -1.6;
    this.dog.act({ time: this.t, wag: 1 });
  }

  override playFilm(): void {
    super.playFilm();
    this.hole = 0;
    this.facing = -1;
  }

  override dispose(): void {
    this.site.dispose();
    super.dispose();
  }
}

/** How many blows the brake takes, for whoever draws a bar of it. */
export const BRAKE_BLOWS = BLOWS;
