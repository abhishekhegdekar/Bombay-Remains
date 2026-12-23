import * as THREE from 'three';
import { LAMP_AT, type CineName } from '../audio/cineScore';
import { Rng } from '../core/rng';
import { HARBOUR, LAMP, MOORINGS, SHIP, type Beam, type Boat } from '../systems/beam';
import { HaloLayer } from './atmosphere';
import { boatGeometry } from './boats';
import type { Caption } from './cinematic';
import { CrowdBuilder, crowdMesh, CrowdMode } from './crowd';
import { GeoBuilder } from './geo';
import { bath, FLOOR, lantern, lens, LENS_Y, PUMP, pumpHandle, pumpTank, PUSH, tower } from './lampRoom';
import { headlandAt, JETTY, LampSea } from './lampSea';
import { DECK, nerina, type Nerina } from './nerina';
import { passerbyLook } from './props';
import { Dog, Figure, LOOKS, wornLook, zombiePose } from './rig';
import { custom, ease, portraitFov, Reel } from './shots';
import { NAMED } from './stage';
import { WideScene } from './wideScene';
import { leafLight } from './wind';

const T = LAMP_AT;
const CAPTIONS: readonly Caption[] = [
  { from: 0.5, to: 5.8, text: 'Thirty-four people, three boats, and one lamp.' },
  { from: 9.3, to: 13.6, text: '#MV Nerina. The ship that brought it to Mumbai.' },
  { from: 14.4, to: 16.8, text: '#Nobody at the wheel. Everybody at the rail.' },
  { from: 19.4, to: 22.4, text: 'Keeper D’Souza: “Cover the lamp. Let her go by.”' },
  { from: 23.4, to: 27.2, text: 'She goes by in the dark, and it takes a long time.' },
  { from: 29, to: 32.7, text: 'When she is gone, he lights it again.' },
];

/** The sky an hour after the sun has gone into the sea: the last of the red low in the west, the first stars. */
const AIR = new THREE.Color('#6a5870');
const TOP = new THREE.Color('#0d1738');
const EMBER = new THREE.Color('#ff7a3c');
const WEST = new THREE.Vector3(0.12, -0.035, -1).normalize();
const PATH = new THREE.Vector3(0.12, 0.05, -1).normalize();
const PATH_COL = new THREE.Color('#ff9a66').multiplyScalar(0.5);
/** The lamp burning white, and starved. */
const WHITE_LIGHT = new THREE.Color('#ffedc6');
const YELLOW = new THREE.Color('#ff9a3c');

/** The play's camera: this far behind the lens and this far to the right of it, so he and the lens stand at the left. */
const BACK = 8.4;
const ASIDE = { wide: 3.7, tall: 1.7 } as const;
const CLEAR = 3.3;

/** How each boat is painted, how long she is, and how many there are aboard. */
const BOATS = [
  { paint: '#2e6fb7', trim: '#f4f2ee', len: 11, aboard: 9 },
  { paint: '#c8862c', trim: '#1f2a44', len: 10, aboard: 8 },
  { paint: '#2f8f6e', trim: '#f2c230', len: 12, aboard: 11 },
] as const;

interface Craft {
  g: THREE.Group;
  lamp: HaloLayer;
  wake: THREE.Mesh;
  /** Her own time in the swell. */
  ph: number;
  sink: number;
  /** Rolling from a knock, dying down. */
  shock: number;
}

/** How far the light and the camera have come from her name towards her rail. */
const alongHer = (u: number): number => ease(Math.min(1, Math.max(0, (u - 0.2) / 0.7)));

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

/**
 * The lamp at Jaitapur, turned by hand (systems/beam.ts has the rules): Raj at the lens with the whole
 * sea in front of him, three boats that go where his light goes, and the ship that has none. Then the
 * cut scene when all three are in.
 */
export class LampScene extends WideScene {
  readonly current: CineName = 'lamp';
  readonly captions = CAPTIONS;
  private readonly sea: LampSea;
  private readonly spot = new THREE.SpotLight('#ffe9c0', 0, 0, 0.1, 0.8, 0);
  /** The lens on the people round it. */
  private readonly near = new THREE.PointLight('#ffd9a0', 0, 9, 1.4);
  private readonly shaft: Shaft;
  private readonly lens = new THREE.Group();
  private readonly glass = new THREE.MeshBasicMaterial({ vertexColors: true });
  private readonly handle: THREE.Mesh;
  private readonly glare = new HaloLayer();
  /** The big light seen from far off, and the small ones of the village. */
  private readonly flare = new HaloLayer();
  private readonly glow = new HaloLayer();
  /** The low light that lies on the water, and its colour. */
  private readonly path = PATH.clone();
  private readonly pathCol = PATH_COL.clone();
  private readonly closed: THREE.Mesh;
  private readonly boats: Craft[] = [];
  private readonly ship: Nerina;
  private readonly raj: Figure;
  private readonly keeper: Figure;
  private readonly tanvi: Figure;
  private readonly lara: Figure;
  private readonly dog: Dog;
  private readonly ashore: THREE.Mesh;

  /** Where the light is on the water, as drawn, and how bright. */
  private readonly light = { lamp: new THREE.Vector3(0, 0, -190), r: LAMP.spot as number, power: 1 };
  private readonly mist = { x: 0, z: 0, k: 0 };
  private readonly sky = new THREE.Color();
  private readonly tone = new THREE.Color();
  private yaw = 0;
  private step = 0;
  private lean = 0;
  private stroke = 0;
  private shake = 0;
  private placed = false;
  private reach = 190;

  constructor(gl: THREE.WebGLRenderer, opts: { low: boolean; wear: number }) {
    super(gl, { sky: { horizon: AIR, zenith: TOP, sun: EMBER, glow: 0.7, sunDir: WEST, night: 0.4, rays: 0, clouds: 0.36 }, fog: [240, 3400], haze: 0.7, exposure: 1.2, shadow: 9 });
    const s = this.scene;
    this.air.copy(AIR);
    (s.fog as THREE.Fog).color.copy(AIR);
    this.dome.cloudTone(new THREE.Color('#7d5a6c'));
    this.hemi.color.set('#8894cc');
    this.hemi.groundColor.set('#3c3644');
    this.hemi.intensity = 1.25;
    this.key.color.set('#ff9a70');
    this.key.intensity = 0.85;
    this.keyDir.set(0.3, 0.5, -0.82).normalize();
    // (Water is coloured as the screen shows it.)
    AIR.getRGB(this.sky, THREE.SRGBColorSpace);
    this.sky.multiplyScalar(0.62);
    leafLight(this.leafGlow.value, 0.4, GeoBuilder.leafFine);

    this.sea = new LampSea(!opts.low, this.mat);
    this.spot.position.set(0, LENS_Y, 0);
    s.add(this.sea.group, this.spot, this.spot.target, this.near);
    this.shaft = new Shaft();
    s.add(this.shaft.mesh);

    // The tower, the lens in it, and what closes it in when nobody is working there.
    const b = new GeoBuilder();
    tower(b);
    bath(b);
    this.mesh(b, false);
    const roof = new GeoBuilder();
    lantern(roof);
    this.closed = this.mesh(roof, false);
    this.closed.visible = false;
    const [brass, rings] = [new GeoBuilder(), new GeoBuilder()];
    lens(brass, rings);
    pumpTank(brass);
    this.lens.add(this.mesh(brass, true), new THREE.Mesh(rings.build(), this.glass));
    const hb = new GeoBuilder();
    pumpHandle(hb);
    this.handle = this.mesh(hb, false);
    this.handle.position.set(PUMP.x, PUMP.top, PUMP.z);
    this.lens.add(this.handle);
    this.lens.position.y = FLOOR;
    s.add(this.lens);
    this.glare.add(0, LENS_Y, 0, 3.4, '#ffe6b0');
    this.flare.add(0, LENS_Y, 0, 34, '#ffcf8a');
    this.village();
    s.add(this.glare.build(0.5)!, this.flare.build(0)!, this.glow.build(0.8)!);

    BOATS.forEach((look, i) => this.boats.push(this.craft(look, i, opts.low)));
    this.ship = nerina(this.mat, this.glowMat, opts.low, opts.low ? 4 : 6);
    this.ship.group.visible = false;
    s.add(this.ship.group);

    const someone = (look: ConstructorParameters<typeof Figure>[0]): Figure => {
      const f = new Figure({ ...look, rightArm: true }, this.mat, this.glowMat);
      s.add(f.root);
      return f;
    };
    this.raj = someone(wornLook(LOOKS.raj, opts.wear));
    this.keeper = someone(NAMED['Keeper D’Souza']!);
    this.tanvi = someone(wornLook(LOOKS.tanvi, opts.wear));
    this.lara = someone(wornLook(LOOKS.lara, opts.wear));
    this.dog = new Dog(this.mat);
    s.add(this.dog.root);
    this.ashore = this.people(opts.low);
    this.shadows();
    this.reel = this.shots();
  }

  /** The keeper's cottage, the huts of the cove, and the jetty with its lamps. */
  private village(): void {
    const b = new GeoBuilder();
    const glow = new GeoBuilder();
    const house = (x: number, z: number, w: number, d: number, ry: number, wall: string, roof: string, lit: boolean): void => {
      const y = headlandAt(x, z);
      b.box(w, 3, d, x, y + 1.3, z, wall, 0, ry, 0);
      const top = new THREE.CylinderGeometry(0.01, d * 0.78, 2, 4, 1).rotateY(Math.PI / 4).scale((w + 1) / (d * 1.1), 1, 1);
      b.add(top, roof, x, y + 3.8, z, 0, ry, 0);
      if (!lit) return;
      const out = V(-w * 0.2, 0, -d / 2 - 0.03).applyAxisAngle(UP, ry);
      glow.box(0.9, 0.9, 0.04, x + out.x, y + 1.7, z + out.z, '#ffb860', 0, ry, 0);
      this.glow.add(x + out.x, y + 1.7, z + out.z, 3, '#8a5c2c');
    };
    house(16, 11, 9, 6, 0.2, '#b9b2a2', '#6b3f34', true);
    house(66, 34, 6, 5, 0.5, '#a98a6a', '#6d4a38', false);
    house(80, 36, 7, 5, 0.1, '#b9a27a', '#7a4634', true);
    house(97, 38, 6, 5, -0.3, '#a9906e', '#6d4a38', false);
    house(112, 33, 6, 5, -0.6, '#b9a27a', '#7a4634', false);
    // The jetty: planks on posts, a lantern on every fourth.
    const { from, to, y, half } = JETTY;
    const len = Math.hypot(to.x - from.x, to.z - from.z);
    const dir = V((to.x - from.x) / len, 0, (to.z - from.z) / len);
    const turn = Math.atan2(dir.x, dir.z);
    for (let d = 0, i = 0; d <= len; d += 0.42, i++) b.box(half * 2, 0.07, 0.38, from.x + dir.x * d, y, from.z + dir.z * d, i % 3 ? '#6d5a48' : '#7d6852', 0, turn, 0);
    for (let d = 1, i = 0; d <= len; d += 4.4, i++) for (const s of [-1, 1]) {
      const [px, pz] = [from.x + dir.x * d + dir.z * half * s, from.z + dir.z * d - dir.x * half * s];
      b.cylinder(0.12, 4.6, px, y - 1.2, pz, '#4a3a2e', 7);
      if (i % 3 !== 1 || s > 0) continue;
      b.box(0.07, 1.4, 0.07, px, y + 1.6, pz, '#4a3a2e');
      glow.ellipsoid(0.09, 0.13, 0.09, px, y + 2.2, pz, '#ffdc9a', 8);
      this.glow.add(px, y + 2.2, pz, 2.6, '#b87434', 0.4);
    }
    this.mesh(b, false);
    this.scene.add(new THREE.Mesh(glow.build(), this.glowMat));
    const lamps = new HaloLayer();
    for (let d = 5.4; d <= len; d += 13.2) lamps.add(from.x + dir.x * d + dir.z * half * -1, y + 2.2, from.z + dir.z * d + dir.x * half, 3.4, '#ffb45c', 0.5);
    this.scene.add(lamps.build(0.8)!);
  }

  /** Those who wait on the jetty and at the head of it. */
  private people(low: boolean): THREE.Mesh {
    const rng = new Rng(4242);
    const crowd = new CrowdBuilder();
    const { from, to, y } = JETTY;
    const n = low ? 7 : 14;
    for (let i = 0; i < n; i++) {
      const k = 0.36 + (0.52 * i) / n + rng.range(-0.02, 0.02);
      const off = rng.range(-1, 0.3);
      const [x, z] = [from.x + (to.x - from.x) * k + off, from.z + (to.z - from.z) * k + off];
      crowd.add(new Figure(passerbyLook(new Rng(900 + i * 13), true), this.mat, undefined, 'crowd'), x, z, Math.atan2(-0.8, -0.6) + rng.range(-0.6, 0.6), { mode: i % 4 === 1 ? CrowdMode.Cheer : CrowdMode.Idle, seed: rng.next() }, y);
    }
    const m = crowdMesh(crowd.build());
    m.frustumCulled = false;
    m.castShadow = false;
    this.scene.add(m);
    return m;
  }

  private craft(look: (typeof BOATS)[number], i: number, low: boolean): Craft {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(boatGeometry(new Rng(70 + i * 9), { kind: 'trawler', paint: look.paint, trim: look.trim, len: look.len, afloat: false }), this.mat);
    g.add(hull);
    const rng = new Rng(500 + i * 31);
    const crowd = new CrowdBuilder();
    const deep = look.len * 0.12;
    const n = low ? Math.ceil(look.aboard / 2) : look.aboard;
    for (let k = 0; k < n; k++) {
      // Forward of the wheelhouse, on both sides of the nets and the mast.
      const t = 0.42 + (0.44 * k) / n;
      const y = deep * (1 + 0.45 * t ** 2.4) - deep * 0.18;
      const side = (k % 2 ? 1 : -1) * rng.range(0.55, 0.95) * (1 - 0.4 * Math.max(0, t - 0.6) * 2.5);
      const who = passerbyLook(new Rng(1200 + i * 100 + k * 7), true);
      crowd.add(new Figure(who, this.mat, undefined, 'crowd'), side, look.len / 2 - t * look.len, Math.PI + rng.range(-0.7, 0.7), { mode: k % 5 === 2 ? CrowdMode.Cheer : CrowdMode.Idle, seed: rng.next() }, y);
    }
    const people = crowdMesh(crowd.build());
    people.frustumCulled = false;
    people.castShadow = false;
    g.add(people);
    const lamp = new HaloLayer();
    // A hurricane lamp at the masthead and one in the wheelhouse.
    lamp.add(0, deep + 3.5, look.len / 2 - 0.62 * look.len, 2.1, '#e09040', 0.5);
    lamp.add(0, deep + 3.5, look.len / 2 - 0.62 * look.len, 0.7, '#fff0c8', 0.5);
    lamp.add(0, deep + 0.9, look.len / 2 - 0.22 * look.len - 0.9, 1.7, '#d8822c', 0.6);
    g.add(lamp.build(1)!);
    const wake = wakeMesh();
    wake.position.set(0, 0.2, look.len / 2);
    this.scene.add(g, wake);
    return { g, lamp, wake, ph: i * 2.1, sink: look.len * 0.035, shock: 0 };
  }

  /** Which way the camera looks, degrees from north, for the compass: straight out to sea is west. */
  get heading(): number {
    return (((270 + (this.yaw * 180) / Math.PI) % 360) + 360) % 360;
  }

  restart(): void {
    this.placed = false;
    this.film = -1;
    this.stroke = this.lean = this.shake = 0;
    for (const c of this.boats) c.shock = 0;
  }

  jolt(k: number): void {
    this.shake = Math.max(this.shake, k);
  }

  /** The light where it is, as bright as it is. */
  private shine(a: number, r: number, bright: number, spot: number): void {
    const [x, z] = [Math.sin(a) * r, -Math.cos(a) * r];
    this.light.lamp.set(x, 0, z);
    this.light.r = spot;
    this.light.power = 1.15 * bright;
    // (It trembles when it is starved.)
    const starve = 1 - bright;
    const flutter = 1 - 0.3 * starve * (0.5 + 0.5 * Math.sin(this.t * 21 + Math.sin(this.t * 8) * 3));
    this.tone.copy(WHITE_LIGHT).lerp(YELLOW, starve * 0.8);
    const d = Math.hypot(r, LENS_Y);
    this.spot.color.copy(this.tone);
    this.spot.intensity = 5.2 * bright * flutter;
    this.spot.angle = Math.min(0.5, Math.atan((spot * 1.55) / d));
    this.spot.target.position.set(x, 1, z);
    this.shaft.set(V(0, LENS_Y, 0), this.light.lamp, spot * 0.95, this.tone, 0.42 * bright * flutter);
    this.glass.color.copy(this.tone).multiplyScalar(0.1 + 0.62 * bright * flutter);
    this.near.color.copy(this.tone);
    this.near.intensity = 5.5 * bright * flutter;
    this.near.position.set(0, LENS_Y + 0.2, 0);
    this.glare.strength(0.34 * bright * flutter);
    this.lens.rotation.y = -a;
    this.light.power *= flutter;
  }

  /** Puts a boat on the water at a place, heading `yaw`, making `v` metres a second. */
  private float(c: Craft, x: number, z: number, yaw: number, v: number, dt: number): void {
    const t = this.t;
    c.shock = Math.max(0, c.shock - dt * 0.7);
    const kick = c.shock * Math.sin(t * 9) * 0.34;
    c.g.position.set(x, 0.17 * Math.sin(t * 1.15 + c.ph) - c.sink, z);
    c.g.rotation.set(0.035 * Math.sin(t * 0.9 + c.ph) - v * 0.004, -yaw, 0.05 * Math.sin(t * 0.75 + c.ph * 2) + kick, 'YXZ');
    c.lamp.update(t);
    c.wake.position.set(x - Math.sin(yaw) * 5, 0.2, z + Math.cos(yaw) * 5);
    c.wake.rotation.y = -yaw;
    const u = (c.wake.material as THREE.ShaderMaterial).uniforms;
    u.uK!.value = Math.min(1, Math.abs(v) / 6);
    u.uTime!.value = t;
  }

  /** Draws the play. */
  play(g: Beam, dt: number): void {
    this.t += dt;
    const turned = g.a - this.yaw;
    this.yaw = g.a;
    this.shine(g.a, g.r, g.bright, g.spot);
    Object.assign(this.mist, g.mist);
    this.boats.forEach((c, i) => {
      const b: Boat = g.boats[i]!;
      if (g.events.bump && i === g.i) c.shock = 1;
      this.float(c, b.x, b.z, b.yaw, b.v, dt);
    });
    const s = this.ship.group;
    s.visible = g.ship.on;
    if (g.ship.on) this.drift(g.ship.x, g.ship.lit > 0 ? 1 : 0);
    this.tanvi.root.visible = this.lara.root.visible = this.dog.root.visible = this.closed.visible = false;
    this.atLens(g.a, this.placed ? turned / Math.max(dt, 1e-3) : 0, g.stroked, dt);
    this.stand(g);
    this.follow(g, dt);
    this.placed = true;
    this.flare.strength(0.6 * g.bright);
    this.frame(dt);
  }

  private drift(x: number, awake: number): void {
    const s = this.ship.group;
    s.position.set(x, 0.25 * Math.sin(this.t * 0.5), SHIP.z);
    s.rotation.set(0.018 * Math.sin(this.t * 0.42), 0, 0.006 * Math.sin(this.t * 0.31), 'YXZ');
    this.ship.crew.forEach(({ f, kind, at }, i) => {
      f.root.position.copy(at);
      f.root.rotation.set(0, 0.25 * Math.sin(i * 2.3), 0);
      zombiePose(f, kind, 0, this.t + i * 1.7, { lunge: 0, stagger: 0, windup: 0, alert: awake });
      f.unsnap(1 / 60);
    });
  }

  /** Raj at the ring round the foot of the lens: he goes round with it, his weight against it, and one hand to the pump. */
  private atLens(a: number, va: number, stroked: number, dt: number): void {
    const f = this.raj;
    const root = f.root;
    root.visible = true;
    this.lean += (THREE.MathUtils.clamp(va * 1.6, -1, 1) - this.lean) * Math.min(1, dt * 5);
    this.step += Math.abs(va) * 1.62 * dt * 4.4;
    const going = Math.min(1, Math.abs(va) * 4);
    const out = V(Math.sin(a), 0, -Math.cos(a));
    const side = V(Math.cos(a), 0, Math.sin(a));
    root.position.set(0, FLOOR, 0).addScaledVector(out, -1.62).addScaledVector(side, -0.06);
    root.rotation.set(0, Math.PI - a - 0.32 * this.lean, 0, 'YXZ');
    f.pose({ phase: this.step, stride: 0.34 * going, time: this.t, lean: 0.2 + 0.08 * Math.abs(this.lean) });
    f.setExpression('tense');
    root.updateMatrixWorld(true);
    this.lens.updateMatrixWorld(true);
    // Down for a stroke and up again after it.
    this.stroke += ((stroked < 0.17 ? 1 : 0) - this.stroke) * Math.min(1, dt * 22);
    const lift = 0.27 * (1 - this.stroke);
    const pumping = stroked < 1 ? 1 : 0;
    this.handle.position.y = PUMP.top + (pumping || this.stroke > 0.02 ? lift : 0);
    const ring = (x: number): THREE.Vector3 => this.lens.localToWorld(V(x, PUSH.y, Math.sqrt(PUSH.r ** 2 - x * x)));
    const ahead = out.clone();
    f.handOn('L', { at: ring(-0.3), fingers: ahead, palm: V(0, -1, 0), pole: side.clone().multiplyScalar(-0.7).add(V(0, -1, 0)) }, 1, [0.7, 0.9, 0.9]);
    if (pumping) f.handOn('R', { at: this.handle.getWorldPosition(V(0, 0, 0)).add(V(0, 0.03, 0)), fingers: ahead, palm: V(0, -1, 0), pole: side.clone().multiplyScalar(0.8).add(V(0, 0.2, 0)).addScaledVector(out, -0.6) }, 1, [0.8, 1, 1]);
    else f.handOn('R', { at: ring(0.24), fingers: ahead, palm: V(0, -1, 0), pole: side.clone().multiplyScalar(0.7).add(V(0, -1, 0)) }, 1, [0.7, 0.9, 0.9]);
    f.unsnap(dt);
    this.at.copy(root.position);
  }

  /** The old man on the other side of the lens, watching the water. */
  private stand(g: Beam): void {
    const f = this.keeper;
    const a = g.a - 1.15;
    f.root.visible = true;
    f.root.position.set(Math.sin(a) * 1.95, FLOOR, -Math.cos(a) * 1.95);
    f.root.rotation.y = Math.PI - g.a - 0.12;
    f.pose({ phase: 0, stride: 0, time: this.t, lean: 0.05 });
    f.stance('hips', 1);
    f.setExpression(g.ship.on || g.tank < LAMP.low ? 'tense' : 'neutral');
  }

  private follow(g: Beam, dt: number): void {
    const k = this.placed ? 1 - Math.exp(-dt * 4) : 1;
    this.reach += (g.r - this.reach) * k;
    const r = this.reach;
    const out = V(Math.sin(g.a), 0, -Math.cos(g.a));
    let y = LENS_Y + 6;
    for (let i = 0; i < 3; i++) y = FLOOR + CLEAR + (BACK + 0.9) * (y / (r + BACK));
    const tilt = Math.atan2(y, r + BACK);
    const cam = this.camera;
    const aside = this.portrait ? ASIDE.tall : ASIDE.wide;
    cam.position.set(Math.cos(g.a) * aside, y, Math.sin(g.a) * aside).addScaledVector(out, -BACK);
    this.shake = Math.max(0, this.shake - dt * 1.8);
    const jar = this.shake * this.shake * 0.02;
    // The light a little above the middle, so that what lies this side of it shows.
    const low = tilt + 0.055;
    const aim = V(0, 0, 0).subVectors(this.light.lamp, cam.position).setY(0).normalize();
    cam.lookAt(cam.position.x + aim.x * Math.cos(low), cam.position.y - Math.sin(low), cam.position.z + aim.z * Math.cos(low));
    cam.rotateZ(Math.sin(this.t * 11) * jar);
    cam.rotateX(Math.sin(this.t * 13 + 1) * jar);
    const lens = 47 - 16 * THREE.MathUtils.smoothstep(r, 80, 330);
    this.fov(this.portrait ? portraitFov(lens) : lens);
  }

  protected override frame(dt: number): void {
    this.sea.update(this.t, this.air, this.sky, this.key, this.hemi, this.path, this.pathCol, this.light, LENS_Y, this.mist);
    this.glare.update(this.t);
    this.flare.update(this.t);
    this.glow.update(this.t);
    super.frame(dt);
  }

  // ------------------------------------------------------------------ the cut scene

  private shots(): Reel {
    const m = MOORINGS[2]!;
    return new Reel([
      // From the end of the jetty, low: the last boat comes in out of the dark with the light behind her.
      custom('track', T.found, (u, _l, out) => {
        const k = ease(u);
        out.pos.set(m.x + 11 - 1.5 * k, 3.3 + 0.7 * k, m.z + 13 - 2.4 * k);
        out.look.set(m.x - 1.5 + 0.8 * k, 2.6, m.z - 3 + 2 * k);
        out.fov = 44;
      }, 'the last boat'),
      // Behind the lens as it swings back out to sea, and stops on something that is not water.
      custom('establish', T.name - T.found, (u, _l, out) => {
        const k = ease(u);
        out.pos.set(2.1 - 0.3 * k, FLOOR + 3.5, 7 - 1.2 * k);
        out.look.set(6 + 10 * k, 6, -246);
        out.fov = 44 - 22 * ease(Math.max(0, u * 1.5 - 0.5));
      }, 'a hull'),
      // Close along her side to the name, then up to the rail.
      custom('track', T.rail - T.name, (u, _l, out) => {
        const k = alongHer(u);
        const x = this.ship.group.position.x;
        out.pos.set(x - 44 + 35 * k, 6 + 6 * k, SHIP.z + 33 - 10 * k);
        out.look.set(x - 40 + 38 * k, 7.4 + 3 * k, SHIP.z + 9);
        out.fov = 38 - 10 * k;
      }, 'the rail'),
      // From her deck, over their shoulders: the one light there is.
      custom('ots', T.cover + 0.7 - T.rail, (u, _l, out) => {
        const k = ease(u);
        const x = this.ship.group.position.x + 23.4;
        out.pos.set(x + 1.1 - 0.7 * k, DECK + 2.1, SHIP.z + 6.9 + 0.3 * k);
        out.look.set(x + 1 + (0 - x) * 0.9, 18.5, 0);
        out.fov = 38;
      }, 'what they see'),
      // The dark: her shape against the last of the red.
      custom('establish', T.again - T.cover - 0.7, (u, _l, out) => {
        out.pos.set(30 - 6 * u, 17, -62);
        out.look.set((out.narrow ? 12 : -14) - 10 * u, 11, -246);
        out.fov = 46;
      }, 'she goes by'),
      // From the beach of the cove: the families, and the lamp over them.
      custom('establish', T.end - T.again, (u, _l, out) => {
        const k = ease(u);
        out.pos.set(118 + 3 * k, 5 + 3.4 * k, -40 - 5 * k);
        out.look.set((out.narrow ? 26 : 52) - 5 * k, 19 + 3 * k, 2);
        out.fov = 50;
      }, 'lit again'),
    ]);
  }

  protected act(v: number, dt: number): void {
    const [away, up] = [v >= T.found && v < T.again, v >= T.found && v < T.name];
    // What the light does.
    const third = this.boats[2]!;
    const come = ease(Math.min(1, v / 5));
    const m = MOORINGS[2]!;
    const [bx, bz] = [HARBOUR.x + 4 + (m.x - HARBOUR.x - 4) * come, HARBOUR.z - 6 + (m.z - HARBOUR.z + 6) * come];
    const shipX = 34 - (v - T.found) * 1.4 - Math.max(0, v - T.dark) * 6.5;
    if (v < T.found) this.shine(Math.atan2(bx - 6, -bz + 6), Math.hypot(bx - 6, bz - 6), 1, 13);
    else if (v < T.cover) {
      // Across the water and up her side: along to her bow, then back to the rail.
      const k = ease((v - T.found) / (T.hull - T.found));
      const at = v < T.name ? shipX - 26 : shipX - 38 + 38 * alongHer((v - T.name) / (T.rail - T.name));
      const a = Math.atan2(74 + (at - 74) * k, 60 + (246 - 9 - 60) * k);
      this.shine(a, v < T.name ? 95 + (250 - 95) * k : 250, 1, 17);
    } else this.shine(Math.atan2(shipX, 246), 246, v < T.cover + 0.5 ? 1 - ease((v - T.cover) / 0.5) : v < T.lit ? 0 : ease((v - T.lit) / 1.2), 16);
    if (v >= T.lit) this.shine(0.3 + 0.55 * (v - T.lit) / 4, 210, ease((v - T.lit) / 1.2), 15);
    this.flare.strength(this.light.power * (up ? 0.3 : 0.95));
    // From her deck the lamp is the one thing on the water.
    const aboard = v >= T.rail && v < T.cover + 0.7;
    if (aboard) {
      this.path.set(-shipX, LENS_Y, -SHIP.z).normalize();
      this.pathCol.copy(WHITE_LIGHT).multiplyScalar(0.75 * this.light.power);
    } else {
      this.path.copy(PATH);
      this.pathCol.copy(PATH_COL);
    }
    this.closed.visible = !up;

    this.boats.forEach((c, i) => {
      const o = MOORINGS[i]!;
      if (i < 2 || v > 5) this.float(c, o.x, o.z, o.yaw, 0, dt);
      else this.float(third, bx, bz, Math.atan2(m.x - HARBOUR.x, HARBOUR.z - m.z) * (1 - come) + o.yaw * come, 6 * (1 - come), dt);
    });
    this.ship.group.visible = away;
    if (away) {
      this.drift(shipX, v > T.turn ? 1 : 0);
      this.goOver(v);
    }
    this.atLens(Math.atan2(this.light.lamp.x, -this.light.lamp.z), v < T.hull && v > T.found ? -0.4 : 0, 9, dt);
    this.raj.root.visible = this.keeper.root.visible = v < T.again;
    const f = this.keeper;
    f.root.position.set(1.7, FLOOR, 1.3);
    f.root.rotation.y = Math.PI + 0.1;
    f.pose({ phase: 0, stride: 0, time: this.t, lean: 0.06 });
    this.family(v);
    if (v < T.found || v >= T.again) this.at.set(m.x, 1, m.z);
    else this.at.set(0, FLOOR, 0);
  }

  /** Two of them climb the rail for the light, and go. */
  private goOver(v: number): void {
    [1, 3].forEach((n, i) => {
      const c = this.ship.crew[n];
      if (!c) return;
      const s = v - T.over - i * 0.75;
      if (s <= 0) return;
      const root = c.f.root;
      const up = ease(Math.min(1, s / 0.9));
      const fall = Math.max(0, s - 0.9);
      root.position.z += 0.5 * up + 1.5 * fall;
      root.position.y += 1.0 * up - 4.9 * fall * fall;
      root.rotation.x = 0.5 * up + 1.4 * fall;
      root.visible = root.position.y > -2;
    });
  }

  private family(v: number): void {
    const here = v < T.found || v >= T.again;
    this.tanvi.root.visible = this.lara.root.visible = this.dog.root.visible = here;
    this.ashore.visible = here;
    if (!here) return;
    const { from, to, y } = JETTY;
    const along = (k: number, off: number): THREE.Vector3 => V(from.x + (to.x - from.x) * k + off * 0.78, y + 0.04, from.z + (to.z - from.z) * k + off * 0.62);
    const put = (f: Figure, k: number, off: number, ry: number): void => {
      f.root.position.copy(along(k, off));
      f.root.rotation.y = ry;
      f.pose({ phase: 0, stride: 0, time: this.t, lean: 0.04 });
      f.setExpression('warm');
    };
    put(this.tanvi, 0.9, 0.5, -2.3);
    put(this.lara, 0.93, 0.1, -2.2);
    this.dog.root.position.copy(along(0.96, 0.7));
    this.dog.root.rotation.y = -2.2;
    this.dog.act({ time: this.t, wag: 1 });
  }

  override dispose(): void {
    this.scene.traverse((o) => ((o as THREE.Mesh).material as THREE.MeshLambertMaterial | undefined)?.map?.dispose());
    super.dispose();
  }
}

/** The shaft of light from the lens to the water. It is laid on what is behind it, and leaves the picture's alpha alone. */
class Shaft {
  readonly mesh: THREE.Mesh;
  private readonly u = { uFrom: { value: V(0, 0, 0) }, uTo: { value: V(0, 0, -100) }, uWide: { value: 14 }, uTone: { value: new THREE.Color() }, uK: { value: 0 } };

  constructor() {
    // A soft strip that always lies flat to the eye: from beside it a shaft, from behind it a haze.
    const g = new THREE.PlaneGeometry(2, 1, 10, 36).translate(0, 0.5, 0);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: this.u,
      vertexShader: /* glsl */ `
uniform vec3 uFrom; uniform vec3 uTo; uniform float uWide; varying vec2 vAt;
void main() {
  // (Closer together near the lens, where it widens fastest on the screen.)
  float along = position.y * position.y;
  vAt = vec2(position.x, along);
  vec3 p = mix(uFrom, uTo, along);
  vec3 side = normalize(cross(uTo - uFrom, cameraPosition - p));
  p += side * position.x * mix(0.62, uWide * 1.25, along);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
      fragmentShader: /* glsl */ `
uniform vec3 uTone; uniform float uK; varying vec2 vAt;
void main() {
  float across = exp(-vAt.x * vAt.x * 3.2) * (1.0 - vAt.x * vAt.x);
  float a = uK * (0.62 * pow(1.0 - vAt.y, 5.0) + 0.3 - 0.16 * vAt.y) * smoothstep(0.0, 0.01, vAt.y) * (1.0 - smoothstep(0.86, 1.0, vAt.y));
  gl_FragColor = vec4(uTone * a * across, 1.0);
}`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.userData.backdrop = true;
  }

  set(from: THREE.Vector3, to: THREE.Vector3, wide: number, tone: THREE.Color, k: number): void {
    this.u.uFrom.value.copy(from);
    this.u.uTo.value.copy(to);
    this.u.uWide.value = wide;
    this.u.uTone.value.copy(tone);
    this.u.uK.value = k;
    this.mesh.visible = k > 0.002;
  }
}

/** What a boat leaves behind her on the water. */
function wakeMesh(): THREE.Mesh {
  const g = new THREE.PlaneGeometry(9, 26, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, 11);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uK: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
uniform float uTime; uniform float uK; varying vec2 vUv;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float back = 1.0 - vUv.y;
  float x = abs(vUv.x - 0.5) * 2.0;
  float w = 0.16 + 0.8 * back;
  float lace = n(vec2(vUv.x * 14.0, back * 20.0 - uTime * 2.2)) * 0.6 + n(vec2(vUv.x * 30.0, back * 44.0 - uTime * 3.0)) * 0.4;
  float arm = smoothstep(0.17, 0.0, abs(x - w)) + 0.55 * smoothstep(w, w * 0.3, x) * (1.0 - back);
  float a = arm * smoothstep(0.25, 0.7, lace + 0.25 * (1.0 - back)) * (1.0 - back) * smoothstep(0.0, 0.05, back) * uK;
  gl_FragColor = vec4(vec3(0.6, 0.68, 0.78), a * 0.7);
}`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 2;
  m.userData.backdrop = true;
  return m;
}
