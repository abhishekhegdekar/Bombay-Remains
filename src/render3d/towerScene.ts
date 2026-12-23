import * as THREE from 'three';
import { TOWER_AT, type CineName } from '../audio/cineScore';
import { Rng } from '../core/rng';
import { around, deckHalf, DECKS, DISH, LADDERS, LINEMAN, TOP, towerHalf, type Climb } from '../systems/climb';
import { HaloLayer, SkyDome } from './atmosphere';
import { BackWeapon, type SlungId } from './backWeapon';
import { clearBend } from './bend';
import { chainLink } from './campScene';
import type { Caption } from './cinematic';
import { crowdClock, CrowdBuilder, crowdMesh, CrowdMode } from './crowd';
import { floodMast, gateLamp } from './footCamp';
import { GeoBuilder } from './geo';
import { handRadio } from './handRadio';
import { placeLimb, type HandPlace } from './limbs';
import { present, shadowRes, shadowSoft } from './post';
import { armyTruck, campTent, passerbyLook } from './props';
import { bigDish, boxLamp, dishPost, LADDER_OUT, offFace, relayBox, relayTower, RUNG } from './relayTower';
import { Dog, Figure, LOOKS, wornLook, zombieLook, zombiePose } from './rig';
import { followShadow, seeStandIns } from './shadows';
import { closeUp, crane, custom, DRIFT, ease, LENS, portraitFov, Reel, type CamPose } from './shots';
import { NAMED } from './stage';
import { RADIO } from './stances';
import { Egrets } from './sunrise';
import { addSurfaces, Surf } from './surfaces';
import { landAt, SUNRISE, Valley, YARD } from './valley';
import { warmScene } from './warm';
import { dressWeapons, weaponModel } from './weapons';
import { addSway, leafLight, wind } from './wind';

/** Something that plays by itself on the whole screen, with captions and a score: a cut scene. */
export interface Film {
  draw(dt: number): boolean;
  readonly current: CineName;
  readonly time: number;
  readonly captions: readonly Caption[];
  readonly car: { id: string; speed: number; rev?: number } | null;
  readonly alert: number;
  dispose(): void;
}

/** The light from before dawn at the foot of the tower to the sun over the hills at the top of it. */
const HOURS = [
  { k: 0, air: '#3c4c7c', top: '#0b1236', hemi: '#7c92d2', ground: '#4a4650', key: '#a2b6f0', power: 1.3, fill: 1.75, cloud: '#7a7a9c' },
  { k: 0.4, air: '#8c7ba2', top: '#27377a', hemi: '#98a2de', ground: '#5a5058', key: '#d8a8bc', power: 1.35, fill: 1.6, cloud: '#6d5f86' },
  { k: 0.78, air: '#eaa98a', top: '#46649f', hemi: '#a9b0de', ground: '#6a5a50', key: '#ffb98c', power: 2.3, fill: 1.4, cloud: '#ffc2ae' },
  { k: 1, air: '#ffd2a0', top: '#5c93d4', hemi: '#bccbee', ground: '#7a6a52', key: '#ffd29a', power: 3.2, fill: 1.35, cloud: '#ffffff' },
].map((h) => ({ ...h, air: new THREE.Color(h.air), top: new THREE.Color(h.top), hemi: new THREE.Color(h.hemi), ground: new THREE.Color(h.ground), key: new THREE.Color(h.key), cloud: new THREE.Color(h.cloud) }));

const MOON = new THREE.Vector3(0.55, 0.62, 0.56).normalize();
/** Where he stands to look out, once the dish is set: the corner towards the sunrise. */
const LOOKOUT = 6.42;
/** The wire he rides down: from the top deck, over the tents, to the post by the river meadow. */
const WIRE = { from: new THREE.Vector3(1.7, TOP + 2.15, -deckHalf(5) - 0.45), to: new THREE.Vector3(9, 6.4, -138) };
/** The far masts that answer: how far round from the sunrise (radians), and how far off. */
const FAR_MASTS: ReadonlyArray<readonly [number, number]> = [[-0.2, 470], [0.16, 800], [-0.42, 850], [0.42, 520], [0.03, 1240], [0.33, 1230], [-0.6, 1250]];

const CAPTIONS: readonly Caption[] = [
  { from: 0.4, to: 3.5, text: 'The needle jumps. For the first time in months, the whole tower hums.' },
  { from: 5.0, to: 11.6, text: '#The valley is not empty.' },
  { from: 13.0, to: 16.2, text: '“…this is the tea garden. Nineteen of us. Is somebody there?”' },
  { from: 16.5, to: 21.2, text: '“Dam house. We hear you!” “The school on the hill. Everybody made it.”' },
  { from: 21.7, to: 25.2, text: 'Raj: “We hear you. All of you. Stay on this channel.”' },
];

const UP = new THREE.Vector3(0, 1, 0);

/**
 * The relay tower in the camp, from the grass at its foot to the dish at the top (climb.ts has the
 * rules), and the cut scene once it speaks again. The higher he is, the further the night has gone:
 * the climb starts in the blue before dawn, and the sun comes over the hills when the dish finds it.
 */
export class TowerScene implements Film {
  private scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(50, 1, 0.3, 5200);
  private readonly mat: THREE.MeshLambertMaterial;
  private readonly glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  private readonly leafGlow = { value: new THREE.Color(0) };
  private readonly dome: SkyDome;
  private readonly valley: Valley;
  private readonly hemi = new THREE.HemisphereLight('#ffffff', '#444444', 1);
  private readonly key = new THREE.DirectionalLight('#ffffff', 1);
  private readonly keyDir = new THREE.Vector3();
  private readonly sunDir = new THREE.Vector3();
  private readonly air = new THREE.Color();
  private readonly top = new THREE.Color();
  private readonly glow = new THREE.Color();
  /** The lamp at the box he works on, and the beacon's light on him at the top. */
  private readonly lamp = new THREE.PointLight('#ffd9a0', 0, 9, 1.6);

  private readonly raj: Figure;
  private readonly back: BackWeapon;
  private readonly joseph: Figure;
  private readonly dog: Dog;
  private readonly lineman: Figure;
  private linemanAt = 0;
  private readonly rope: THREE.Mesh;
  private readonly strap: THREE.Mesh;
  private readonly handset: THREE.Mesh;
  private readonly trolley: THREE.Mesh;
  private readonly dish = new THREE.Group();
  private readonly dishHub: THREE.Vector3;
  private readonly wheel = new THREE.Group();
  /** The fence's wire, each length with a picture of its own to give back. */
  private readonly wires: THREE.Mesh[] = [];
  private readonly boxes: Array<{ dead: THREE.Mesh; live: THREE.Mesh; at: THREE.Vector3 }> = [];
  private readonly campHalos = new HaloLayer();
  /** The tower's own lamps, a third of it each, lit from the ground up as the boxes come back. */
  private readonly bands = [new HaloLayer(), new HaloLayer(), new HaloLayer()];
  private readonly lit = [0, 0, 0];
  private readonly egrets = new Egrets();
  private readonly flock = new THREE.Group();
  private readonly answers: { mesh: THREE.Points; now: { value: number } };
  private readonly streaks: { mesh: THREE.Mesh; now: { value: number }; k: { value: number } };

  private t = 0;
  /** Smoothed: how far round the camera is, its reach, and the player's own turn of it. */
  private camU = 0;
  private look = 0;
  private lookHeld = 9;
  private yaw = 0;
  private portrait = false;
  private aspect = 1;
  private day = 0;
  private stirred = false;
  private warmNext = true;
  private readonly at = new THREE.Vector3();
  private readonly eye = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  /** 0 to 1: how far he has stepped up to the box he works on. */
  private atBox = 0;
  private readonly boxAt = new THREE.Vector3();
  private placed = false;
  private shake = 0;

  /** The cut scene: seconds into it, or -1 while he climbs. */
  private film = -1;
  private readonly reel: Reel;
  private readonly pose: CamPose = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  readonly current: CineName = 'tower';
  readonly captions = CAPTIONS;
  readonly car = null;
  readonly alert = 0;

  constructor(private readonly gl: THREE.WebGLRenderer, opts: { low: boolean; weapon: SlungId; wear: number }) {
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    addSway(this.mat, this.leafGlow, { value: 40 });
    addSurfaces(this.mat);
    const s = this.scene;
    s.background = this.air;
    s.fog = new THREE.Fog(this.air, 90, 2100);
    this.dome = new SkyDome({ horizon: '#36436c', zenith: '#0a1030', sun: '#ffb070', glow: 0, sunDir: MOON, night: 1, rays: 0, clouds: 0.5 });
    this.dome.haze = 0.8;
    s.add(this.dome.mesh, this.hemi, this.key, this.key.target, this.lamp);
    this.valley = new Valley(!opts.low);
    s.add(this.valley.group);

    // The tower.
    const steel = new GeoBuilder();
    relayTower(steel);
    this.dishHub = dishPost(steel);
    s.add(this.mesh(steel, true));
    const bowl = new GeoBuilder();
    bigDish(bowl);
    const bm = this.mesh(bowl, true);
    // (Its bowl is thin: seen from either side.)
    this.dish.add(bm);
    this.dish.position.copy(this.dishHub);
    s.add(this.dish);
    const wb = new GeoBuilder();
    wb.add(new THREE.TorusGeometry(0.21, 0.016, 7, 26), '#c9a23a', 0, 0, 0);
    for (let k = 0; k < 3; k++) wb.box(0.4, 0.02, 0.02, 0, 0, 0, '#8d9298', 0, 0, (k * Math.PI) / 3);
    this.wheel.add(this.mesh(wb, false));
    const wp = around(DISH.u, deckHalf(5) + 0.3);
    this.wheel.position.set(wp.x, TOP + 1.16, wp.z);
    this.wheel.rotation.y = wp.yaw;
    s.add(this.wheel);

    // The relay boxes and their lamps, red till they run.
    const boxB = new GeoBuilder();
    for (const [deck, u] of [[2, 1.55], [4, 3.56]] as const) {
      relayBox(boxB, u, DECKS[deck]!);
      const at = boxLamp(u, DECKS[deck]!);
      const bulb = (hex: string): THREE.Mesh => {
        const g = new GeoBuilder();
        g.ellipsoid(0.055, 0.055, 0.055, 0, 0, 0, hex, 10);
        const m = new THREE.Mesh(g.build(), this.glowMat);
        m.position.copy(at);
        s.add(m);
        return m;
      };
      this.boxes.push({ dead: bulb('#ff3b24'), live: bulb('#7dffa0'), at });
    }
    s.add(this.mesh(boxB, true));
    this.lights();
    this.yard(opts.low);

    // People: Raj, Joseph and Sheru on the grass, and the lineman who has been up there since the first night.
    this.raj = new Figure({ ...wornLook(LOOKS.raj, opts.wear), rightArm: true }, this.mat, this.glowMat);
    s.add(this.raj.root);
    const steelMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    dressWeapons(steelMat);
    const arm = (id: SlungId): THREE.Mesh => new THREE.Mesh(weaponModel(id), steelMat);
    this.back = new BackWeapon({ bat: arm('bat'), machete: arm('machete'), axe: arm('axe') }, this.mat);
    this.back.show(opts.weapon);
    this.raj.torso.add(this.back.group);
    this.joseph = new Figure(NAMED.Joseph!, this.mat, this.glowMat);
    this.joseph.root.position.set(4.9, 0, 8.3);
    this.joseph.root.rotation.y = -1.9;
    s.add(this.joseph.root);
    this.dog = new Dog(this.mat);
    this.dog.root.position.set(3.6, 0, 8.6);
    this.dog.root.rotation.y = -2.1;
    s.add(this.dog.root);
    this.lineman = new Figure({ ...zombieLook('walker', 5, { hair: '#2a2420', hairStyle: 'helmet', helmet: '#e0b030', top: '#d8742a', top2: '#e8e2c0', topStyle: 'jacket', legs: '#3a4a6a', shoes: '#3a2a1e', extras: ['reflective', 'torn'] }), rightArm: true }, this.mat, this.glowMat);
    s.add(this.lineman.root);
    const line = (hex: string, r: number): THREE.Mesh => {
      const g = new GeoBuilder();
      g.add(new THREE.CylinderGeometry(r, r, 1, 5, 1, true).translate(0, 0.5, 0), hex, 0, 0, 0);
      const m = new THREE.Mesh(g.build(), this.mat);
      m.frustumCulled = false;
      s.add(m);
      return m;
    };
    this.rope = line('#d8c89a', 0.012);
    this.strap = line('#e0772c', 0.014);

    // For the cut scene: the handset he answers on, and the bar he hangs from on the wire.
    this.handset = new THREE.Mesh(handRadio(), this.mat);
    this.handset.castShadow = true;
    this.raj.holdInFist(this.handset, 0.7);
    this.handset.visible = false;
    const tb = new GeoBuilder();
    tb.add(new THREE.CylinderGeometry(0.018, 0.018, 0.46, 8).rotateZ(Math.PI / 2), '#23262a', 0, -0.3, 0);
    tb.box(0.012, 0.3, 0.012, -0.11, -0.15, 0, '#9aa0a6', 0, 0, -0.36);
    tb.box(0.012, 0.3, 0.012, 0.11, -0.15, 0, '#9aa0a6', 0, 0, 0.36);
    tb.rbox(0.06, 0.09, 0.2, 0, -0.01, 0, '#c9a23a', 0.02, 1);
    for (const z of [-0.06, 0.06]) tb.add(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 12).rotateZ(Math.PI / 2), '#6d7278', 0, 0.045, z);
    this.trolley = this.mesh(tb, true);
    this.trolley.visible = false;

    this.flock.add(this.egrets.mesh);
    s.add(this.flock);
    this.answers = farLights();
    s.add(this.answers.mesh);
    this.streaks = gustLines();
    s.add(this.streaks.mesh);
    this.shadows();
    this.reel = this.shots();
  }

  private mesh(b: GeoBuilder, cast: boolean): THREE.Mesh {
    const m = new THREE.Mesh(b.build(), this.mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    this.scene.add(m);
    return m;
  }

  /** Lamps up the legs of the tower and along its decks, dark till their box runs. */
  private lights(): void {
    const upTo = [DECKS[2] + 2, DECKS[4] + 2, 999];
    const put = (x: number, y: number, z: number, size: number, hex: string): void => this.bands[upTo.findIndex((h) => y < h)]!.add(x, y, z, size, hex, 0.12);
    for (let y = 3; y < TOP + 1; y += 4.3) {
      const w = towerHalf(y) + 0.1;
      for (const [sx, sz] of [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const) put(sx * w, y, sz * w, 0.85, '#ffd08a');
    }
    for (let i = 1; i < DECKS.length; i++) for (let k = 0; k < 4; k++) {
      const p = around(k, deckHalf(i) + 0.5);
      put(p.x, DECKS[i]! + 1.1, p.z, 0.7, '#ffe2b0');
    }
    put(0, TOP + 15.3, 0, 7, '#ff8a4a');
    put(0, TOP + 15.3, 0, 2.6, '#fff0d8');
    for (const b of this.bands) {
      const m = b.build(0);
      if (m) this.scene.add(m);
    }
  }

  /** The camp round the foot of it: tents, trucks, fires, the fence, and people already up. */
  private yard(low: boolean): void {
    const rng = new Rng(88);
    const b = new GeoBuilder();
    const glow = new GeoBuilder();
    b.surface = Surf.Fabric;
    const tents: Array<[number, number, number, 'army' | 'relief' | 'medical' | 'mess']> = [
      [-22, -20, 0.1, 'army'], [-22, -30, 0, 'army'], [-22, -40, -0.05, 'relief'], [-21, -51, 0.08, 'relief'], [-12, -61, 1.5, 'army'], [0, -62, 1.6, 'relief'],
      [23, -20, 3.1, 'medical'], [24, -32, 3.2, 'relief'], [23, -43, 3.1, 'army'], [22, -55, 3.05, 'army'], [4, -38, 1.57, 'mess'], [-4, -24, 0.4, 'relief'],
    ];
    const was = GeoBuilder.lowDetail;
    // From up there a tent is a tent: the plain ones do, but for those by the foot of the ladder.
    tents.forEach(([x, z, ry, style], i) => {
      GeoBuilder.lowDetail = was || low || z < -28;
      campTent(b, x, z, style === 'mess' ? 9 : 6.4, style === 'mess' ? 7 : 6, ry, style, i);
      if (i % 2 === 0) this.campHalos.add(x + Math.sin(ry) * 3.2, 1.7, z + Math.cos(ry) * 3.2, 2.2, '#ffb662', 0.3);
    });
    GeoBuilder.lowDetail = was;
    armyTruck(b, 33, -8, 7, 3);
    armyTruck(b, 36.5, -9, 7, 5);
    for (const [x, z, ry] of [[-32, -70, 0.8], [40, -70, -0.8], [40, 12, -2.4], [-32, 12, 2.4]] as const) {
      floodMast(b, x, z, ry, 8);
      this.campHalos.add(x, 8.3, z, 5, '#dfe8ff');
    }
    gateLamp(b, glow, YARD.x1 - 1, -22);
    // Fires with people round them.
    for (const [x, z] of [[8, -20], [-8, -46], [13, -51]] as const) {
      b.surface = Surf.Rock;
      for (let k = 0; k < 9; k++) b.rock(0.2, x + Math.cos(k * 0.7) * 0.8, 0.1, z + Math.sin(k * 0.7) * 0.8, '#5c5650', 0.7, k);
      b.surface = Surf.Wood;
      for (let k = 0; k < 4; k++) b.cylinder(0.07, 1.1, x, 0.25, z, '#4a3424', 6);
      glow.ellipsoid(0.32, 0.5, 0.32, x, 0.42, z, '#ff9a3c', 8);
      this.campHalos.add(x, 0.8, z, 6.5, '#ff8a3a', 1);
      this.campHalos.add(x, 0.6, z, 2.2, '#ffd28a', 1);
    }
    // Joseph's table a little way from the ladder: the set, a lantern, a coil of cable.
    const [tx, tz] = [6.7, 8.9];
    b.surface = Surf.Wood;
    b.box(1.5, 0.06, 0.7, tx, 0.76, tz, '#8a6a48', 0, 0.3, 0);
    for (const [dx, dz] of [[-0.6, -0.25], [0.6, -0.25], [-0.6, 0.25], [0.6, 0.25]] as const) b.box(0.06, 0.76, 0.06, tx + dx, 0.38, tz + dz, '#6a4f36');
    b.surface = Surf.None;
    b.rbox(0.56, 0.3, 0.3, tx + 0.1, 0.94, tz, '#66755f', 0.03, 1, 0, 0.3, 0);
    b.box(0.012, 0.8, 0.012, tx + 0.3, 1.45, tz - 0.1, '#2c3034');
    glow.box(0.2, 0.08, 0.01, tx + 0.09, 0.99, tz + 0.155, '#ffb84a', 0, 0.3, 0);
    glow.ellipsoid(0.05, 0.08, 0.05, tx - 0.5, 0.92, tz + 0.08, '#ffd98a', 8);
    this.campHalos.add(tx - 0.5, 0.95, tz + 0.08, 1, '#ffb662', 0.4);
    this.campHalos.add(tx + 0.09, 0.99, tz + 0.18, 0.4, '#ffb84a');
    b.add(new THREE.TorusGeometry(0.26, 0.04, 6, 18).rotateX(Math.PI / 2), '#4a4e54', tx + 1.2, 0.06, tz - 0.4);
    b.surface = Surf.Generic;
    // The post by the river meadow, where the wire comes down.
    for (const [dx, dz] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]] as const) {
      const y = landAt(WIRE.to.x, WIRE.to.z);
      b.box(0.16, 4.4, 0.16, WIRE.to.x + dx, y + 2.2, WIRE.to.z + dz, '#7a5c40');
    }
    const py = landAt(WIRE.to.x, WIRE.to.z);
    b.box(3, 0.14, 3, WIRE.to.x, py + 3.6, WIRE.to.z, '#8a6a48');
    b.add(new THREE.ConeGeometry(2.5, 1.2, 4).rotateY(Math.PI / 4), '#6d5a48', WIRE.to.x, py + 7.4, WIRE.to.z);
    b.box(0.14, 4, 0.14, WIRE.to.x, py + 5.2, WIRE.to.z, '#7a5c40');
    // The wire itself, and the post it is made fast to at the rail up there.
    b.box(0.09, 2.3, 0.09, WIRE.from.x, TOP + 1.1, WIRE.from.z, '#8d9298');
    b.tube([[WIRE.from.x, WIRE.from.y - 0.05, WIRE.from.z], [WIRE.from.x, TOP, WIRE.from.z + 1.1]], 0.03, '#8d9298', 0, 5);
    b.tube([[WIRE.from.x, WIRE.from.y, WIRE.from.z], [WIRE.to.x, WIRE.to.y, WIRE.to.z]], 0.022, '#2a2c30', 0, 4);
    this.mesh(b, true);
    this.scene.add(new THREE.Mesh(glow.build(), this.glowMat));

    // The fence.
    const { x0, x1, z0, z1 } = YARD;
    const posts = new GeoBuilder();
    for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x1, z0, x1, -28], [x1, -16, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]] as const) {
      const len = Math.hypot(bx - ax, bz - az);
      const wire = chainLink(len, 2.6);
      if (wire) {
        wire.position.set((ax + bx) / 2, 1.3, (az + bz) / 2);
        wire.rotation.y = Math.atan2(-(bz - az), bx - ax);
        this.scene.add(wire);
        this.wires.push(wire);
      }
      for (let d = 0; d <= len; d += 4) posts.box(0.09, 2.9, 0.09, ax + ((bx - ax) * d) / len, 1.45, az + ((bz - az) * d) / len, '#6d7278');
    }
    this.mesh(posts, false);

    // People up before the sun, a few of them round the near fire.
    const crowd = new CrowdBuilder();
    const spots: Array<[number, number, number]> = [[6.4, -19, 1.9], [9.6, -18.6, -2.3], [8.6, -22, 0.2], [3, -9, 0.4], [16, -14, -1.2], [-9, -44, 2.2], [-6.4, -47, -1], [12, -49.4, 2.6], [15, -52, -1], [0, -31, 2]];
    for (const [i, [x, z, ry]] of spots.slice(0, low ? 6 : 10).entries()) crowd.add(new Figure(passerbyLook(new Rng(300 + i * 17), true), this.mat, undefined, 'crowd'), x, z, ry, { mode: CrowdMode.Idle, seed: rng.next() });
    if (!crowd.empty) {
      const m = crowdMesh(crowd.build());
      m.castShadow = true;
      this.scene.add(m);
    }
    const h = this.campHalos.build(0.95);
    if (h) this.scene.add(h);
  }

  /** The key light draws shadows on High, in a box that goes up with him. */
  private shadows(): void {
    if (!this.gl.shadowMap.enabled) return;
    const k = this.key;
    k.castShadow = true;
    seeStandIns(k);
    k.shadow.mapSize.setScalar(shadowRes(typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches));
    const c = k.shadow.camera;
    c.left = c.bottom = -11;
    c.right = c.top = 11;
    c.near = 1;
    c.far = 160;
    k.shadow.bias = -0.0005;
    k.shadow.normalBias = 0.04;
    k.shadow.radius = shadowSoft(3);
    this.scene.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh && o.layers.isEnabled(0)) (o as THREE.Mesh).receiveShadow = true;
    });
  }

  resize(w: number, h: number): void {
    this.aspect = w / h;
    this.portrait = w < h;
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
  }

  /** Which way the camera looks, degrees from north, for the compass: the sun comes up a little north of east. */
  get heading(): number {
    const sun = Math.atan2(SUNRISE.x, -SUNRISE.z);
    return ((((Math.atan2(-Math.sin(this.yaw), Math.cos(this.yaw)) - sun) * 180) / Math.PI + 82) % 360 + 360) % 360;
  }

  /** Back on the grass, before dawn. */
  restart(): void {
    this.placed = this.stirred = false;
    this.look = this.linemanAt = this.atBox = this.shake = 0;
    this.lit.fill(0);
    this.film = -1;
  }

  /** The player turns the camera (radians). It comes back when he moves on. */
  turn(by: number): void {
    this.look = Math.max(-1.25, Math.min(1.25, this.look + by));
    this.lookHeld = 0;
  }

  jolt(k: number): void {
    this.shake = Math.max(this.shake, k);
  }

  /** The dish has them: the cut scene plays from here. */
  begin(): void {
    this.film = 0;
  }

  get time(): number {
    return Math.max(0, this.film);
  }

  /** Draws the climb. */
  climb(c: Climb, dt: number): void {
    this.t += dt;
    const want = this.dayAt(c);
    // (A slip does not turn the clock back.)
    this.day = this.placed ? this.day + (Math.max(this.day, want) - this.day) * Math.min(1, dt * 0.8) : want;
    this.relight(c, dt);
    this.stand(c, dt);
    this.others(c, dt);
    this.follow(c, dt);
    this.frame(dt, c.wind);
  }

  private dayAt(c: Climb): number {
    return Math.min(0.86, 0.02 + 0.84 * (c.y / TOP) ** 1.15);
  }

  /** The sky, the lamps and what they fall on, for how far the morning has come. */
  private relight(c: Climb | null, dt: number): void {
    const k = this.day;
    let i = 0;
    while (i < HOURS.length - 2 && k > HOURS[i + 1]!.k) i++;
    const [a, b] = [HOURS[i]!, HOURS[i + 1]!];
    const m = ease((k - a.k) / (b.k - a.k));
    this.air.copy(a.air).lerp(b.air, m);
    this.top.copy(a.top).lerp(b.top, m);
    this.hemi.color.copy(a.hemi).lerp(b.hemi, m);
    this.hemi.groundColor.copy(a.ground).lerp(b.ground, m);
    this.hemi.intensity = a.fill + (b.fill - a.fill) * m;
    this.key.color.copy(a.key).lerp(b.key, m);
    this.key.intensity = a.power + (b.power - a.power) * m;
    (this.scene.fog as THREE.Fog).color.copy(this.air);
    const night = 1 - THREE.MathUtils.smoothstep(k, 0.02, 0.34);
    const sun = THREE.MathUtils.smoothstep(k, 0.34, 0.8);
    this.dome.cloudTone(this.glow.copy(a.cloud).lerp(b.cloud, m));
    this.dome.tint(this.air, this.top, 1, night, night > 0 ? 0.35 * night : sun);
    // The moon goes out before the sun is there: they are the same light in the sky's shader.
    this.sunDir.copy(SUNRISE).setY(-0.05 + 0.055 * sun + 0.085 * THREE.MathUtils.smoothstep(k, 0.86, 1));
    this.dome.sunAt(night > 0 ? MOON : this.sunDir, night > 0 ? this.glow.set('#dfe6ff') : this.glow.set('#ffb070').lerp(DAWN_SUN, THREE.MathUtils.smoothstep(k, 0.8, 1)), night > 0 ? 0 : sun * 0.95);
    // Lit from the moon's side at first, then from the east, a little higher than the sun really is.
    this.keyDir.copy(MOON).lerp(LOW_SUN, THREE.MathUtils.smoothstep(k, 0.2, 0.55)).normalize();
    leafLight(this.leafGlow.value, night, GeoBuilder.leafFine);
    this.glow.copy(this.key.color).multiplyScalar(0.3 + 0.9 * sun);
    this.valley.update(this.t, sun, this.air, this.top, this.key, this.hemi, night > 0 ? MOON : this.sunDir, this.glow);
    this.campHalos.strength(0.95 - 0.55 * sun);
    this.campHalos.update(this.t);
    this.bands.forEach((h, n) => {
      const on = n < 2 ? (c ? (c.relays[n]!.k >= 1 ? 1 : 0) : 1) : this.film > TOWER_AT.beacon ? 1 : 0;
      this.lit[n] = this.lit[n]! + (on - this.lit[n]!) * Math.min(1, dt * 2.4);
      h.strength(this.lit[n]! * (1 - 0.5 * sun));
      h.update(this.t);
    });
  }

  /** Raj on the rungs, on the planks, at a box or at the dish. */
  private stand(c: Climb, dt: number): void {
    const f = this.raj;
    const root = f.root;
    const t = this.t;
    const still = !this.placed;
    let want = 0;
    if (c.mode === 'ladder' || c.mode === 'slip' || c.mode === 'grab') {
      const p = offFace(c.u, c.y, LADDER_OUT + 0.36);
      const yaw = around(c.u, 1).yaw;
      const beat = (c.y / (RUNG * 4)) * Math.PI * 2;
      const side = c.mode === 'ladder' ? Math.sin(beat) * 0.035 : 0;
      root.position.set(p.x + Math.cos(yaw) * side, c.y, p.z - Math.sin(yaw) * side);
      want = yaw + Math.PI;
      f.pose({ phase: 0, stride: 0, time: t, lean: 0.06, slump: c.breath < 0.25 ? 0.4 : 0 });
      f.hips.position.set(0, 0, 0);
      f.torso.rotation.z += Math.sin(beat) * 0.05;
      f.head.rotation.x += c.mode === 'grab' ? 0.75 : c.dir < 0 ? 0.55 : -0.42;
      f.head.rotation.y += c.mode === 'grab' ? -0.35 : 0;
      f.setExpression(c.mode === 'ladder' ? (c.gust === 'blow' ? 'tense' : 'neutral') : 'afraid');
      if (c.mode === 'grab') root.rotation.z = Math.sin(t * 23) * 0.02;
      this.rungs(c, yaw);
    } else {
      const mid = deckHalf(c.deck);
      const p = around(c.u, c.deck === 0 ? towerHalf(0) + 1.1 : mid + (c.mode === 'dish' || c.mode === 'done' ? -0.02 : 0));
      root.position.set(p.x, c.y, p.z);
      this.atBox += ((c.working ? 1 : 0) - this.atBox) * (still ? 1 : Math.min(1, dt * 7));
      if (c.job && this.atBox > 0.01) {
        // Square to the box, which is nearer the middle than the planks he walks on.
        const q = around(c.job.u, towerHalf(c.y + 1.2) + 0.12);
        this.boxAt.set(q.x + Math.sin(q.yaw) * 0.66, c.y, q.z + Math.cos(q.yaw) * 0.66);
        root.position.lerp(this.boxAt, this.atBox);
      }
      const run = Math.min(1, Math.abs(c.dir));
      if (c.mode === 'leap') {
        root.position.y += Math.sin(Math.PI * c.k) * 0.55;
        f.pose({ phase: 1.35 + c.k * 0.5, stride: 1, run: 0.9, time: t, lean: 0.12 });
        want = p.yaw + (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
      } else {
        f.pose({ phase: c.gone * 3.1, stride: run, time: t, lean: c.working ? 0.16 : 0, turn: 0 });
        want = run > 0.1 ? p.yaw + (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : c.mode === 'dish' || c.mode === 'done' ? p.yaw : c.working || c.deck === 0 ? p.yaw + Math.PI : root.rotation.y;
      }
      f.setExpression(c.mode === 'leap' ? 'tense' : c.mode === 'dish' ? 'curious' : 'neutral');
      if (c.working) this.handsAt(boxLamp(c.job!.u, c.y).add(new THREE.Vector3(0, -0.55, 0)), p.yaw, 0.13, t * 5);
      else if (c.mode === 'dish' || c.mode === 'done') {
        const a = (c.dish - DISH.start) * 9;
        this.wheel.children[0]!.rotation.z = -a;
        this.handsAt(this.wheel.position, p.yaw + Math.PI, 0.2, c.dir ? a : 0, true);
      } else if (c.deck > 0 && run < 0.1 && c.wind > 0.5) {
        // Holding on to the rail while it blows.
        f.head.rotation.x += 0.2;
      }
    }
    if (c.mode !== 'grab') root.rotation.z = 0;
    const turn = Math.atan2(Math.sin(want - root.rotation.y), Math.cos(want - root.rotation.y));
    root.rotation.y += still ? turn : turn * Math.min(1, dt * (c.mode === 'ladder' ? 14 : 9));
    root.position.x += Math.sin(t * 9) * 0.012 * Math.max(0, c.wind - 0.45);
    if (f.contact) f.contact.visible = c.mode === 'deck' || c.mode === 'dish';
    this.at.copy(root.position);
    this.harness(c);
  }

  /** Hands and feet on the rungs, each letting go and reaching the next in its turn. */
  private rungs(c: Climb, yaw: number): void {
    const f = this.raj;
    const inward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const face = (y: number, side: number, out: number): THREE.Vector3 => offFace(c.u, y, LADDER_OUT + out).addScaledVector(right, side);
    const step = RUNG * 2;
    const loose = c.mode === 'slip' ? 1 : 0;
    f.root.updateMatrixWorld(true);
    // Raj looks inwards, so his right hand is on the side the camera calls left.
    for (const [side, s, off] of [['R', -1, 0], ['L', 1, RUNG]] as const) {
      const h = c.y + 1.72 + off;
      const n = Math.floor(h / step);
      const go = ease((h / step - n) / 0.42);
      const y = n * step - off - step * (1 - go) - loose * 0.1;
      const free = Math.sin(Math.PI * go) * (go < 1 ? 1 : 0);
      const place: HandPlace = {
        at: face(y, s * 0.13, 0.015 + free * 0.08 + loose * 0.1),
        fingers: new THREE.Vector3(0, 1, 0).addScaledVector(inward, 0.5).normalize(),
        palm: inward.clone().addScaledVector(UP, -0.35).normalize(),
        pole: new THREE.Vector3(0, -1, 0).addScaledVector(right, s * 0.75).addScaledVector(inward, -0.35),
      };
      f.handOn(side, place, 1, [0.75 - free * 0.5, 0.95 - free * 0.7, 1 - free * 0.7]);
    }
    f.hips.updateWorldMatrix(true, false);
    const inv = f.hips.matrixWorld.clone().invert();
    const toHips = new THREE.Matrix3().setFromMatrix4(inv);
    for (const [leg, shin, foot, s, off] of [[f.legR, f.shinR, f.footR, -1, RUNG], [f.legL, f.shinL, f.footL, 1, 0]] as const) {
      const h = c.y + 0.5 + off;
      const n = Math.floor(h / step);
      const go = ease((h / step - n) / 0.42);
      let y = n * step - off - step * (1 - go) + 0.1;
      const free = Math.sin(Math.PI * go) * (go < 1 ? 1 : 0);
      let out = 0.13 + free * 0.09;
      let across = s * 0.12;
      if (c.mode === 'grab' && s === 1) {
        // The leg it has hold of, dragged down and out.
        y = c.y - 0.12 + Math.sin(this.t * 17) * 0.05;
        out = 0.34;
        across = 0.3;
      }
      if (loose) {
        out = 0.32;
        y -= 0.12;
      }
      const at = face(y, across, out).applyMatrix4(inv);
      placeLimb(leg, shin, foot, at, new THREE.Vector3().copy(inward).addScaledVector(right, s * 0.35).applyMatrix3(toHips), null);
    }
  }

  /** Both hands on something round, `turn` round it: a dial, a wheel. */
  private handsAt(at: THREE.Vector3, yaw: number, r: number, turn: number, grip = false): void {
    const f = this.raj;
    const [cx, cz] = [Math.cos(yaw), -Math.sin(yaw)];
    const inward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    f.root.updateMatrixWorld(true);
    for (const [side, s] of [['R', 1], ['L', -1]] as const) {
      const a = Math.sin(turn + (grip ? 0 : s * 1.3)) * (grip ? 0.55 : 0.8);
      const x = Math.cos(a) * r * s;
      const y = Math.sin(a) * r * (grip ? s : 1);
      f.handOn(side, {
        at: at.clone().add(new THREE.Vector3(cx * x * -1, y, cz * x * -1)).addScaledVector(inward, grip ? -0.02 : -0.1),
        fingers: inward.clone().addScaledVector(UP, 0.35).normalize(),
        palm: new THREE.Vector3(cx * s, -0.5, cz * s).normalize(),
        pole: new THREE.Vector3(-cx * s * 0.8, -1, -cz * s * 0.8),
      }, 1, grip ? [0.7, 0.9, 0.95] : [0.4, 0.35, 0.55]);
    }
  }

  /** The strap from his belt to the cable beside the ladder. */
  private harness(c: Climb): void {
    const on = c.mode === 'ladder' || c.mode === 'slip' || c.mode === 'grab';
    this.strap.visible = on;
    if (!on) return;
    const p = around(c.u, towerHalf(c.y + 1.5) + LADDER_OUT);
    const clip = new THREE.Vector3(p.x + Math.cos(p.yaw) * 0.42, c.y + 1.5, p.z - Math.sin(p.yaw) * 0.42);
    span(this.strap, this.raj.root.position.clone().setY(c.y + 1.0), clip);
  }

  private others(c: Climb, dt: number): void {
    const t = this.t;
    if (c.y < 34 || this.film >= 0) {
      this.joseph.pose({ phase: 0, stride: 0, time: t + 4 });
      this.joseph.head.rotation.x -= 0.5 * Math.min(1, c.y / 9);
      this.joseph.armR.rotation.x = -0.5;
      this.joseph.foreR.rotation.x = -1.7;
      this.dog.act({ time: t, sit: 1, wag: 0.5, look: Math.sin(t * 0.4) * 0.5 });
    }
    // The lineman, in his harness beside the ladder: hanging, then not.
    const z = this.lineman;
    const near = Math.abs(c.y - LINEMAN.y) < 22 || this.linemanAt > 0;
    z.root.visible = near && this.linemanAt < 5;
    this.rope.visible = z.root.visible && !c.shaken;
    if (z.root.visible) {
      const u = LADDERS[LINEMAN.ladder];
      const yaw = around(u, 1).yaw;
      const p = offFace(u, LINEMAN.y, LADDER_OUT + 0.62);
      const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const swing = Math.sin(t * 0.9) * 0.05;
      const awake = c.mode === 'grab' ? 1 : c.deck === LINEMAN.ladder && c.y > LINEMAN.y - 3 && !c.shaken ? 0.35 : 0;
      if (c.shaken) this.linemanAt += dt;
      const d = this.linemanAt;
      z.root.position.copy(p).addScaledVector(right, 0.62 + swing + d * 0.7).setY(LINEMAN.y - 1.15 - 4.9 * d * d - d * 0.6);
      z.root.rotation.set(0, yaw + Math.PI + (d ? d * 2.2 : -0.9 * awake) + swing, 0.16 + swing + (d ? d * 1.7 : 0));
      if (d) z.ragdoll(d, 3);
      else {
        zombiePose(z, 'walker', 0.6, t, { lunge: awake > 0.9 ? 0.7 : 0, stagger: 0, windup: 1, move: 0 });
        z.head.rotation.x += awake ? -0.5 : 0.55;
        if (!awake) {
          z.armL.rotation.set(0.1, 0, 0.1);
          z.armR.rotation.set(-0.05, 0, -0.1);
          z.foreL.rotation.set(-0.1, 0, 0);
          z.foreR.rotation.set(-0.1, 0, 0);
        }
        z.legL.rotation.x = -0.12 + swing;
        z.legR.rotation.x = 0.1 - swing;
        if (c.mode === 'grab') {
          z.root.updateMatrixWorld(true);
          this.raj.root.updateMatrixWorld(true);
          const leg = this.raj.footL.getWorldPosition(new THREE.Vector3()).addScaledVector(UP, 0.08);
          for (const side of ['L', 'R'] as const) z.handOn(side, { at: leg.clone().addScaledVector(UP, side === 'L' ? 0.14 : 0), fingers: right.clone().negate(), palm: new THREE.Vector3(-Math.sin(yaw), 0.2, -Math.cos(yaw)), pole: UP.clone().negate() }, 1);
        }
      }
      if (this.rope.visible) span(this.rope, z.root.position.clone().addScaledVector(UP, 1.05), offFace(u, LINEMAN.y + 4.6, LADDER_OUT + 0.1).addScaledVector(right, 0.42));
    }
    // Egrets off the river: across the tower as he comes to the third deck, and again in the sun.
    if (!this.stirred && c.deck >= 2) {
      this.stirred = true;
      this.flock.position.set(-26, 19, 58);
      this.flock.scale.setScalar(1.7);
    }
    this.flock.visible = this.stirred;
    if (this.stirred) this.egrets.update(dt);
    // The boxes' lamps, and the light he works by.
    c.relays.forEach((r, i) => {
      const b = this.boxes[i]!;
      b.live.visible = r.k >= 1;
      b.dead.visible = r.k < 1 && Math.sin(t * 4) > -0.4;
    });
    const at = c.job && c.y > DECKS[c.deck]! - 1 ? this.boxes[c.relays.indexOf(c.job)] : null;
    const want = this.film >= 0 ? 0 : at ? 5 + (c.working ? 3 * Math.abs(Math.sin(t * 13)) : 0) : c.y < 9 ? 9 : 0;
    if (at) this.lamp.position.copy(at.at).multiplyScalar(1).add(new THREE.Vector3(at.at.x, 0, at.at.z).normalize().multiplyScalar(0.35));
    // (By the foot of it, the lantern on Joseph's table.)
    else if (c.y < 12) this.lamp.position.set(5.2, 2.3, 9.6);
    this.lamp.intensity += (want - this.lamp.intensity) * Math.min(1, dt * 6);
    this.dish.rotation.y = Math.atan2(SUNRISE.x, SUNRISE.z) + (c.dish - DISH.best) * 1.25;
    this.dish.children[0]!.rotation.x = -0.04;
  }

  /** The camera outside the tower, going round it with him, the country behind him. */
  private follow(c: Climb, dt: number): void {
    const ease1 = (rate: number): number => (this.placed ? 1 - Math.exp(-dt * rate) : 1);
    this.camU += (c.u - this.camU) * ease1(2.4);
    this.lookHeld += dt;
    if (this.lookHeld > 1.6 && c.dir !== 0) this.look *= Math.exp(-dt * 1.4);
    const up = THREE.MathUtils.smoothstep(c.y, 2, 17);
    const deck = c.mode === 'deck' || c.mode === 'dish' || c.mode === 'done' ? 1 : 0;
    // A little to one side of him, so the tower is not in the middle of the view it is there for.
    this.yaw = (this.camU * Math.PI) / 2 - 0.34 - 0.1 * deck + this.look;
    const dist = (this.portrait ? 9.4 : 6.6) + deck * 0.7 * up + (c.mode === 'dish' ? 0.8 : 0) + (1 - up) * 0.6;
    this.aim.copy(this.at).add(new THREE.Vector3(0, 1.2 + (1 - up) * 1.9 + up * 0.35, 0));
    this.eye.set(Math.sin(this.yaw) * dist, -0.35 * (1 - up) + up * (1.75 + 0.35 * deck), Math.cos(this.yaw) * dist).add(this.at).add(new THREE.Vector3(0, 1.2, 0));
    const [ex, ez] = [this.eye.x, this.eye.z];
    this.eye.y = Math.max(this.eye.y, landAt(ex, ez) + 0.7);
    const k = ease1(5);
    const cam = this.camera;
    cam.position.lerp(this.eye, k);
    this.pose.look.lerp(this.aim, ease1(7));
    if (!this.placed) this.pose.look.copy(this.aim);
    this.placed = true;
    this.fov(this.portrait ? 58 : 52);
    cam.lookAt(this.pose.look);
    // The whole tower moves in the wind, a very little, and more when it blows.
    const w = Math.max(0, c.wind - 0.25);
    this.shake = Math.max(0, this.shake - dt * 2.2);
    const s = 0.0016 * up + w * 0.006 + this.shake * 0.02;
    cam.rotateZ(Math.sin(this.t * 0.9) * s + Math.sin(this.t * 21) * this.shake * 0.012);
    cam.rotateX(Math.sin(this.t * 1.3 + 1) * s * 0.7 + Math.sin(this.t * 17) * this.shake * 0.01);
  }

  private fov(v: number): void {
    if (this.camera.fov === v) return;
    this.camera.fov = v;
    this.camera.updateProjectionMatrix();
  }

  private frame(dt: number, blow: number): void {
    this.streaks.now.value = this.t;
    this.streaks.k.value += (Math.max(0, (blow - 0.4) / 0.5) - this.streaks.k.value) * Math.min(1, dt * 5);
    this.streaks.mesh.position.copy(this.camera.position);
    this.streaks.mesh.rotation.y = this.yaw + Math.PI;
    wind.setPlace('highway');
    wind.update(dt);
    crowdClock.value = this.t;
    if (this.key.castShadow) followShadow(this.key, this.at, this.shadowOff.copy(this.keyDir).multiplyScalar(80));
    else {
      this.key.target.position.copy(this.at);
      this.key.position.copy(this.at).addScaledVector(this.keyDir, 80);
    }
    this.key.target.updateMatrixWorld();
    this.dome.update(this.camera, this.t);
    if (this.warmNext) {
      this.warmNext = false;
      warmScene(this.gl, this.scene, this.camera);
    }
    clearBend();
    const was = this.gl.toneMappingExposure;
    this.gl.toneMappingExposure = 1.18;
    present(this.gl, this.scene, this.camera);
    this.gl.toneMappingExposure = was;
  }
  private readonly shadowOff = new THREE.Vector3();

  // ------------------------------------------------------------------ the cut scene

  private shots(): Reel {
    const T = TOWER_AT;
    const s = SUNRISE;
    // Along and across the line to the sunrise.
    const from = (ahead: number, right: number, y: number): [number, number, number] => [s.x * ahead - s.z * right, TOP + y, s.z * ahead + s.x * right];
    const stand = (): THREE.Vector3 => this.raj.root.position.clone().add(new THREE.Vector3(0, 1.5, 0));
    return new Reel([
      // His face over the wheel as the lamps come on.
      custom('close', T.rise, (u, _t, out) => {
        const p = around(DISH.u, deckHalf(5));
        const n = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
        const across = new THREE.Vector3(n.z, 0, -n.x);
        out.look.copy(stand()).addScaledVector(UP, 0.16 + u * 0.35).addScaledVector(across, -0.35);
        out.pos.copy(stand()).addScaledVector(n, 3.1 - u * 0.25).addScaledVector(across, 1.5).addScaledVector(UP, 0.1 - u * 0.2);
        out.fov = 44;
      }, 'the needle'),
      // Out from the rail, round the tower and up, until the whole country is there with the sun coming over it.
      custom('establish', T.answers - T.rise, (u, _t, out) => {
        const k = ease(u);
        const a = Math.atan2(-s.x, -s.z) + 1.9 - k * 2.05;
        const r = 7.5 + 24 * k;
        out.pos.set(Math.sin(a) * r, TOP + 1.8 + 11 * k, Math.cos(a) * r);
        out.look.set(s.x * 26 * k, TOP + 1.6 - 3.5 * k, s.z * 26 * k);
        out.fov = 50 + 6 * k;
      }, 'the valley'),
      // Over his shoulder to the hills, where the lights answer.
      crane('ots', T.face - T.answers, from(0.25, 0.85, 2.0), from(0.85, 0.62, 1.85), from(30, 1.2, -1.2), from(30, 0.4, 0.2), ease, 'the answers'),
      closeUp('close', T.ride - T.face, stand, new THREE.Vector3(s.x + 0.45, 0.05, s.z - 0.4).normalize(), 2.1, { push: 0.25, rise: 0.05, beat: 'he answers' }),
      // Down the wire: behind him at first, then swinging out beside him over the tents.
      custom('track', T.end - T.ride, (u, _t, out) => {
        const p = this.raj.root.position;
        const k = ease(Math.min(1, u * 1.15));
        const a = 0.35 + k * 1.15;
        out.pos.set(p.x + Math.sin(a) * (5.4 + k), p.y + 2.9 - k * 1.5, p.z + Math.cos(a) * (5.4 + k));
        out.look.set(p.x - Math.sin(a) * 1.2, p.y + 0.9 - 0.5 * k, p.z - 6 + 5 * k);
        out.fov = 60;
      }, 'the ride down'),
    ]);
  }

  /** One frame of the cut scene; false once it is over. */
  draw(dt: number): boolean {
    if (this.film < 0) return false;
    this.t += dt;
    this.film += dt;
    const v = this.film;
    const T = TOWER_AT;
    this.day = Math.max(this.day, 0.86 + 0.14 * ease((v - T.sun + 2) / 7));
    this.relight(null, dt);
    this.lamp.intensity *= Math.exp(-dt * 4);
    this.answers.now.value = v;
    this.dog.act({ time: this.t, sit: 0, wag: 1 });
    this.stirred = true;
    this.flock.visible = v > T.rise;
    this.flock.position.set(-52, TOP - 22, -20);
    this.flock.scale.setScalar(2.1);
    this.egrets.update(dt);
    this.strap.visible = this.rope.visible = this.lineman.root.visible = false;
    for (const b of this.boxes) {
      b.live.visible = true;
      b.dead.visible = false;
    }
    const f = this.raj;
    const root = f.root;
    root.rotation.set(0, 0, 0);
    if (v < T.rise) {
      const p = around(DISH.u, deckHalf(5) - 0.02);
      root.position.set(p.x, TOP, p.z);
      root.rotation.y = p.yaw;
      f.pose({ phase: 0, stride: 0, time: this.t });
      f.setExpression(v > 1.4 ? 'curious' : 'neutral');
      f.head.rotation.x -= 0.35 * ease((v - T.beacon) / 0.8);
      this.handsAt(this.wheel.position, p.yaw + Math.PI, 0.2, 0, true);
    } else if (v < T.ride) {
      const p = around(LOOKOUT, deckHalf(5) + 0.12);
      root.position.set(p.x, TOP, p.z);
      root.rotation.y = Math.atan2(SUNRISE.x, SUNRISE.z);
      f.pose({ phase: 0, stride: 0, time: this.t, lean: 0.03 });
      f.setExpression(v < 15 ? 'curious' : 'warm');
      if (v > T.face - 0.3) {
        // The handset up to his mouth.
        f.hand('R', RADIO, 1, [0.75, 0.7, 0.78]);
        f.head.rotation.z -= 0.08;
        f.head.rotation.x += 0.05;
        f.talk = 0.25 + 0.3 * Math.abs(Math.sin(this.t * 9)) * (0.6 + 0.4 * Math.sin(this.t * 3.1));
      }
    } else {
      const k = (v - T.ride) / (T.end - T.ride);
      // Off slowly, then faster, and never quite there before the picture goes.
      const d = 0.03 + 0.74 * Math.pow(k, 1.55);
      root.position.lerpVectors(WIRE.from, WIRE.to, d).add(new THREE.Vector3(0, -2.2, 0));
      root.rotation.set(-0.16 + 0.05 * Math.sin(this.t * 2.1), Math.atan2(WIRE.to.x - WIRE.from.x, WIRE.to.z - WIRE.from.z), 0.05 * Math.sin(this.t * 1.7));
      f.pose({ phase: 1.2, stride: 0.45, time: this.t, lean: -0.05 });
      f.setExpression('warm');
      root.updateMatrixWorld(true);
      const hang = new THREE.Vector3().lerpVectors(WIRE.from, WIRE.to, d);
      this.trolley.position.copy(hang);
      this.trolley.rotation.y = root.rotation.y;
      hang.y -= 0.31;
      const fwd = new THREE.Vector3().subVectors(WIRE.to, WIRE.from).normalize();
      const side = new THREE.Vector3().crossVectors(fwd, UP).normalize();
      for (const [h, q] of [['R', -1], ['L', 1]] as const) f.handOn(h, { at: hang.clone().addScaledVector(side, q * 0.14), fingers: UP.clone().addScaledVector(fwd, 0.4).normalize(), palm: fwd, pole: side.clone().multiplyScalar(q) }, 1, [0.8, 1, 1]);
    }
    this.at.copy(root.position);
    this.handset.visible = v > T.face - 0.3 && v < T.ride;
    this.trolley.visible = v >= T.ride;
    if (f.contact) f.contact.visible = v < T.ride;
    const shot = this.reel.frame(Math.min(v, T.end - 0.001), this.pose);
    this.camera.position.copy(this.pose.pos);
    const lens = this.pose.fov ?? LENS[shot.shot.kind];
    this.fov(this.portrait ? portraitFov(lens) : lens);
    this.camera.lookAt(this.pose.look);
    const drift = DRIFT[shot.shot.kind];
    this.camera.rotateZ(Math.sin(this.t * 0.7) * 0.004 * drift);
    this.camera.rotateX(Math.sin(this.t * 0.9 + 2) * 0.003 * drift);
    this.yaw = Math.atan2(this.camera.position.x - this.pose.look.x, this.camera.position.z - this.pose.look.z);
    this.frame(dt, v > T.ride ? 0.75 : 0.3);
    return v < T.end;
  }

  dispose(): void {
    const mats = new Set<THREE.Material>();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if ((o as THREE.Light).isLight) (o as THREE.Light).dispose();
      if (!m.isMesh && !(o as THREE.Points).isPoints) return;
      m.geometry.dispose();
      if ((m as THREE.InstancedMesh).isInstancedMesh) (m as THREE.InstancedMesh).dispose();
      // (Bones live in a texture of their own.)
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) (o as THREE.SkinnedMesh).skeleton.dispose();
      for (const mm of Array.isArray(m.material) ? m.material : [m.material]) mats.add(mm);
    });
    for (const w of this.wires) (w.material as THREE.MeshLambertMaterial).map?.dispose();
    for (const m of mats) m.dispose();
    this.scene.clear();
  }
}

const DAWN_SUN = new THREE.Color('#ffe2b0');
const LOW_SUN = SUNRISE.clone().setY(0.34).normalize();

/** Stretches a line's mesh (a metre long, up from its origin) between two places. */
function span(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3): void {
  const d = b.clone().sub(a);
  m.position.copy(a);
  m.scale.set(1, d.length(), 1);
  m.quaternion.setFromUnitVectors(UP, d.normalize());
}

/** Lights on the far hills that come on one after another, each with a ring that opens round it. */
function farLights(): { mesh: THREE.Points; now: { value: number } } {
  const now = { value: -1 };
  const pos: number[] = [];
  const at: number[] = [];
  FAR_MASTS.forEach(([turn, r], i) => {
    const a = Math.atan2(SUNRISE.x, SUNRISE.z) + turn;
    // The highest ground near there.
    let best: [number, number, number] = [0, -99, 0];
    for (let q = -2; q <= 2; q++) for (let w = -3; w <= 3; w++) {
      const [x, z] = [Math.sin(a + q * 0.02) * (r + w * 24), Math.cos(a + q * 0.02) * (r + w * 24)];
      const y = landAt(x, z);
      if (y > best[1]) best = [x, y, z];
    }
    pos.push(best[0], best[1] + 14, best[2]);
    at.push(TOWER_AT.replies[i]!);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('at', new THREE.Float32BufferAttribute(at, 1));
  const mesh = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    // Light laid on light. The picture's alpha is left alone: it says what is sky, and the sun's shafts go by it.
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    uniforms: { uNow: now },
    vertexShader: /* glsl */ `
attribute float at; uniform float uNow; varying float vAge; varying float vPx;
void main() {
  vAge = uNow - at;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  // The same size on every screen: a share of its height.
  vPx = clamp(140.0 - mv.z * -0.03, 86.0, 140.0);
  gl_PointSize = vAge < 0.0 ? 0.0 : vPx;
}`,
    fragmentShader: /* glsl */ `
varying float vAge; varying float vPx;
void main() {
  if (vAge < 0.0) discard;
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float pop = min(1.0, vAge * 3.0);
  float flash = 1.0 + 1.6 * exp(-vAge * 2.2);
  float beat = 0.82 + 0.18 * sin(vAge * 5.0);
  float core = exp(-r * r * 260.0) * 1.6 + exp(-r * r * 26.0) * 0.5;
  float ring = fract(vAge * 0.42);
  float wave = vAge < 5.0 ? smoothstep(0.05, 0.0, abs(r - ring * 0.95)) * (1.0 - ring) * 0.55 : 0.0;
  vec3 c = mix(vec3(1.0, 0.72, 0.36), vec3(1.0, 0.95, 0.82), exp(-r * r * 60.0));
  gl_FragColor = vec4(c * (core * flash * beat + wave) * pop, 1.0);
}`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  return { mesh, now };
}

/** Thin lines of blown dust across the view while a gust passes. */
function gustLines(): { mesh: THREE.Mesh; now: { value: number }; k: { value: number } } {
  const [now, k] = [{ value: 0 }, { value: 0 }];
  const pos: number[] = [];
  const seed: number[] = [];
  const rng = new Rng(19);
  for (let i = 0; i < 46; i++) {
    const s = [rng.range(-1, 1), rng.range(-1, 1), rng.next(), rng.range(0.5, 1)];
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) {
      pos.push(a, b, 0);
      seed.push(...s);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 4));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: now, uK: k },
    vertexShader: /* glsl */ `
attribute vec4 seed; uniform float uTime; varying float vU; varying float vA;
void main() {
  float run = fract(uTime * (0.7 + seed.z * 0.6) + seed.z * 13.0);
  vec3 p = vec3((run * 2.4 - 1.2) * 11.0, seed.y * 4.6 + sin(run * 7.0 + seed.z * 20.0) * 0.35, 4.0 + seed.w * 7.0);
  p.x += position.x * (0.55 + seed.w * 0.7);
  p.y += position.y * 0.012;
  vU = position.x;
  vA = sin(run * 3.14159);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`,
    fragmentShader: `uniform float uK; varying float vU; varying float vA;
void main() { gl_FragColor = vec4(vec3(1.0, 0.96, 0.9), (1.0 - vU * vU) * vA * 0.5 * uK); if (gl_FragColor.a < 0.004) discard; }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  return { mesh, now, k };
}
