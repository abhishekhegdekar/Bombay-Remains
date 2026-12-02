import * as THREE from 'three';
import { warmScene } from './warm';
import { STORY_ROAD } from '../data/story';
import { buildBlock, CHUNK_M, lastBlockHalos } from './city';
import { HaloLayer, StreakLayer } from './atmosphere';
import { StreetLife } from './streetlife';
import { crowdClock, crowdMesh } from './crowd';
import { GeoBuilder } from './geo';
import { addSurfaces, Surf } from './surfaces';
import { campTent, car, playerVehicleGeo, twoWheeler, vehicleRig } from './props';
import { acUnit, bicycle, bins, dish, drainPipe, dressFacade, laundry, noticeBoard, pot, societyGate, tulsi, watchCabin, type Facing } from './society';
import type { WheelRig } from './wheels';
import { GlassMaterial } from './finish';
import { abandonedCar, barrelFire, barricade, brokenTruck, droppedThings, overturnedCar, saggingWires } from './outbreak';
import { Rng } from '../core/rng';
import { buildPrologueSets, PROLOGUE_CAPTIONS, PROLOGUE_LEN, SET_X, SHOT_AT, type PrologueSets } from './prologue';
import { Dog, Figure, LOOKS, SURVIVOR_LOOKS, seatFamily, zombieLook, zombiePose, type Look, type ZombieKind } from './rig';

/**
 * Short 3D scenes that open and close the Story, drawn with the game's own renderer:
 * - prologue: "Three Days Before", five shots of how the outbreak reached Mumbai (see prologue.ts).
 * - opening: the camera drops out of the night sky onto Raj's building as every phone lights up.
 * - announce: the courtyard wakes up: the watchman on his megaphone, neighbours on every balcony.
 * - escape: the SUV starts in the dark parking, headlights on, and smashes out through the barrier.
 * - arrival: the SUV reaches the dark camp, the crowd pressed against the fence.
 * - gates: the floodlights burst on, the gate opens, and everyone walks in.
 * - epilogue: after the ending, out of the dark into snow mountains, the SUV on the road on.
 * - menu: behind the main menu, a slow drift down an abandoned street in the rain, endlessly.
 * Each has a few captions; the caller shows them and offers Skip.
 */
export type CineKind = 'prologue' | 'opening' | 'announce' | 'escape' | 'arrival' | 'gates' | 'menu' | 'epilogue';

export interface Caption {
  from: number;
  to: number;
  text: string;
}

interface Walker {
  fig: Figure | null;
  dog: Dog | null;
  kind?: ZombieKind;
  x: number;
  z: number;
  vx: number;
  vz: number;
  phase: number;
  delay: number;
  /** Holding hands: -1 the left hand out, 1 the right, 2 both (Lara between her parents). */
  hold?: number;
  /** Stops walking once z has fallen to this (inside the camp, short of the tents). */
  stopZ?: number;
  /** Height of the floor they walk on (a railway platform), 0 for the ground. */
  y?: number;
}

const ROAD_W = 9;

export class Cinematic {
  private scene = new THREE.Scene();
  private warmNext = false;
  private readonly camera = new THREE.PerspectiveCamera(45, 1, 0.3, 600);
  private readonly mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  private readonly glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  private kind: CineKind = 'opening';
  private t = 0;
  private len = 0;
  private walkers: Walker[] = [];
  private windows: THREE.Mesh[] = [];
  private sirens: THREE.PointLight[] = [];
  private floods: THREE.SpotLight[] = [];
  private floodGlow: THREE.Mesh[] = [];
  private gateL: THREE.Object3D | null = null;
  /** The passengers baked into the SUV: hidden once they climb out. */
  private seated: THREE.Object3D[] = [];
  private gateR: THREE.Object3D | null = null;
  private suv: THREE.Group | null = null;
  /** The SUV's wheels, turned by the distance the scene moves it. */
  private suvRig: WheelRig | null = null;
  private suvPrev: { x: number; z: number } | null = null;
  /** The SUV's speed, smoothed (m/s), and the scene time it last moved. */
  private carSpeed = 0;
  private carMoved = -10;
  private torch: THREE.Mesh | null = null;
  private pro: PrologueSets | null = null;
  /** The camp's beacon: a battery lamp turning on the radio mast, seen for the last 200 km. */
  private mastBeam: THREE.Group | null = null;
  private readonly beamMat = new THREE.MeshBasicMaterial({ color: '#dff4ff', vertexColors: true, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  private family: Figure[] = [];
  private neighbours: Array<{ fig: Figure; phase: number }> = [];
  private watchman: Figure | null = null;
  private heads: THREE.SpotLight[] = [];
  private lenses: THREE.Mesh[] = [];
  private boom: THREE.Object3D | null = null;
  private crowd: Walker[] = [];
  private everyone = false;
  /** Rain in the opening: streaks that fall around the camera, one draw call. */
  private rain: THREE.LineSegments | null = null;
  /** A police car that races down the street in the opening, lights going. */
  private patrol: { car: THREE.Group; red: THREE.PointLight; blue: THREE.PointLight } | null = null;
  /** Menu backdrop: fire lights that flicker, police lights that blink, the light the lightning lifts. */
  private flicker: Array<{ light: THREE.PointLight; base: number; seed: number }> = [];
  private blink: Array<{ light: THREE.PointLight; base: number; phase: number }> = [];
  /** The menu street's glows, wet-road reflections, neon signs and lit windows (null elsewhere). */
  private menuGlow: { halos: HaloLayer; streaks: StreakLayer; life: StreetLife } | null = null;
  private hemi: THREE.HemisphereLight | null = null;
  private boltAt = 0;
  private bolt = 0;
  private wetMat: THREE.MeshPhongMaterial | null = null;
  /** Epilogue: falling snow, the sun that lights it, and the road the SUV follows. */
  private snow: THREE.Points | null = null;
  private sun: THREE.DirectionalLight | null = null;
  private moon: THREE.DirectionalLight | null = null;
  private roadPath: THREE.CatmullRomCurve3 | null = null;
  private sky = new THREE.Color();
  private dawn = new THREE.Color('#d99a86');
  private readonly lightning = new THREE.Color('#9aa8c8');
  private night = new THREE.Color('#0d0f1a');
  active = false;
  captions: Caption[] = [];

  constructor(private readonly gl: THREE.WebGLRenderer) {
    addSurfaces(this.mat);
  }

  /**
   * Which government alert is on the phone screen in the opening: 0 none, 1 the first (stay
   * inside), 2 the second (leave the city).
   */
  get alert(): number {
    if (this.kind !== 'opening' || !this.active) return 0;
    return this.t >= 26.6 ? 2 : this.t >= 20.4 ? 1 : 0;
  }

  /**
   * The vehicle on screen, for its engine sound: which ride's voice and how fast it is going (m/s).
   * Null when there is none, or the SUV has stood still for a while (engine off, parked).
   */
  get car(): { id: string; speed: number } | null {
    if (!this.active) return null;
    if (this.kind === 'prologue') return this.t >= SHOT_AT[1]! && this.t < SHOT_AT[2]! ? { id: 'cab', speed: 11 } : null;
    // In the escape the engine is running from the first shot: they are getting away.
    if (!this.suv || (this.kind !== 'escape' && this.t - this.carMoved > 2.5)) return null;
    return { id: 'rig', speed: this.carSpeed };
  }

  /** Seconds since the scene started. */
  get time(): number {
    return this.t;
  }

  resize(w: number, h: number): void {
    this.camera.aspect = w / h;
    // Portrait phones get a wider lens so the shots still read.
    this.camera.fov = w < h ? 64 : 45;
    this.camera.updateProjectionMatrix();
  }

  /** Builds and starts a scene. `crew` is how many survivors ride along; `campName` labels the camp. */
  /** The cut scene playing (or last played). */
  get current(): CineKind {
    return this.kind;
  }

  start(kind: CineKind, opts: { paint?: string; crew: number; campName: string; everyone: boolean }): void {
    this.dispose();
    this.scene = new THREE.Scene();
    this.warmNext = true;
    this.kind = kind;
    this.t = 0;
    this.active = true;
    this.everyone = opts.everyone;
    this.walkers = [];
    this.windows = [];
    this.sirens = [];
    this.floods = [];
    this.floodGlow = [];
    this.crowd = [];
    this.gateL = this.gateR = null;
    this.seated = [];
    this.suv = null;
    this.suvRig = null;
    this.suvPrev = null;
    this.carSpeed = 0;
    this.carMoved = -10;
    this.torch = null;
    this.pro = null;
    this.mastBeam = null;
    this.family = [];
    this.neighbours = [];
    this.watchman = null;
    this.heads = [];
    this.lenses = [];
    this.boom = null;
    this.rain = null;
    this.patrol = null;
    // The menu and the epilogue change these; every other scene starts from the usual night and dawn.
    this.night.set('#0d0f1a');
    this.dawn.set('#d99a86');
    this.scene.background = this.sky.copy(this.night);
    this.scene.fog = new THREE.Fog(this.night, 40, 220);
    this.hemi = new THREE.HemisphereLight('#7f8fc0', '#2a2622', 0.9);
    this.scene.add(this.hemi);
    this.flicker = [];
    this.menuGlow = null;
    this.blink = [];
    const moon = new THREE.DirectionalLight('#a9bcff', 0.9);
    moon.position.set(-30, 60, 20);
    this.scene.add(moon);
    this.moon = moon;
    this.snow = null;
    this.sun = null;
    this.roadPath = null;
    if (kind === 'prologue') this.buildPrologue();
    else if (kind === 'menu') this.buildMenu();
    else if (kind === 'epilogue') this.buildEpilogue(opts.paint);
    else if (kind === 'opening') this.buildOpening();
    else if (kind === 'announce') this.buildAnnounce();
    else if (kind === 'escape') this.buildEscape(opts.paint);
    else this.buildCamp(kind, opts);
  }

  private add(b: GeoBuilder, glow = false): THREE.Mesh {
    const m = new THREE.Mesh(b.build(), glow ? this.glowMat : this.mat);
    this.scene.add(m);
    return m;
  }

  /** Where Dr Meera stands in the prologue, for her close-up. */
  private readonly meeraAt = new THREE.Vector3();

  private buildPrologue(): void {
    this.len = PROLOGUE_LEN;
    this.captions = PROLOGUE_CAPTIONS;
    this.pro = buildPrologueSets(this.scene, this.mat, this.glowMat);
    const human = (look: Look, x: number, z: number, vx: number, vz: number, delay: number, kind?: ZombieKind, y = 0): void => {
      const fig = new Figure(look, this.mat, this.glowMat);
      fig.root.position.set(x, y, z);
      fig.root.visible = delay <= 0;
      this.scene.add(fig.root);
      this.walkers.push({ fig, dog: null, kind, x, z, vx, vz, phase: Math.random() * 6, delay, y });
    };
    const docker: Look = {
      skin: '#8a5a3e', hair: '#1a1410', hairStyle: 'cap', top: '#e0702a', top2: '#f2c230', topStyle: 'jacket',
      legs: '#2a3450', shoes: '#1c1c1e', extras: ['reflective', 'stubble'], longSleeves: true,
    };
    // 1. The docker stumbling out of the container (he walks like the sick do); his mate comes to help.
    const X0 = SET_X[0]!;
    human({ ...docker, wear: 0.4 }, X0 - 6, -9.4, 0.02, -0.45, 0, 'walker');
    human({ ...docker, top: '#f2c230', hairStyle: 'short', extras: ['reflective', 'torch', 'moustache'] }, X0 - 2, -22, -0.25, 0.9, 1.2);
    // 3. Families at the casualty door; Dr Meera in her white coat in the doorway.
    const X2 = SET_X[2]!;
    const crowd = [LOOKS.auntie, LOOKS.student, LOOKS.guard, LOOKS.rider, LOOKS.auntie, LOOKS.student];
    crowd.forEach((look, i) => human(look, X2 - 1 + i * 1.6 + Math.sin(i) * 0.6, -15 - (i % 3) * 1.4, -0.05, -0.18, 18 - 0.01));
    const meera = new Figure({ ...(LOOKS.meera as Look), wear: 0.3 }, this.mat, this.glowMat);
    meera.setExpression('tense', true);
    meera.root.position.set(X2 - 2.2, 0.12, -21.5);
    this.meeraAt.set(X2 - 2.2, 0.12, -21.5);
    meera.root.rotation.y = 0.35;
    meera.pose({ phase: 0, stride: 0, time: 0 });
    this.scene.add(meera.root);
    // 4. Commuters running down the platform towards the camera, the infected behind them.
    const X3 = SET_X[3]!;
    // They run on the platform, whose top is 1 m above the tracks.
    const commuters = [LOOKS.student, LOOKS.rider, LOOKS.auntie, LOOKS.guard, LOOKS.student, LOOKS.rider, LOOKS.auntie, LOOKS.guard, LOOKS.student, LOOKS.rider, LOOKS.auntie];
    commuters.forEach((look, i) => human(look, X3 - 3.4 + (i % 5) * 1.5 + Math.sin(i * 2.1) * 0.3, -18 - i * 2.4, Math.sin(i) * 0.15, 3.4 + (i % 3) * 0.45, SHOT_AT[3]!, undefined, 1.0));
    for (let i = 0; i < 5; i++) human(zombieLook('runner', i), X3 - 2.8 + i * 1.4, -46 - i * 3, 0, 4.2, SHOT_AT[3]!, 'runner', 1.0);
  }

  private stepPrologue(t: number): void {
    const p = this.pro;
    if (!p) return;
    const c = this.camera;
    let shot = 0;
    SHOT_AT.forEach((at, i) => { if (t >= at) shot = i; });
    const local = t - SHOT_AT[shot]!;
    // Night for the docks, the taxi and the blackout; a grey morning and day between.
    const day = shot === 2 ? 0.7 : shot === 3 ? 1 : 0;
    this.sky.copy(this.night).lerp(new THREE.Color('#9aa4ae'), day);
    (this.scene.fog as THREE.Fog).color.copy(this.sky);
    if (this.hemi) this.hemi.intensity = (shot === 0 ? 1.5 : 0.9) + day * 1.2;
    if (this.moon) this.moon.intensity = 0.9 + day * 1.4;
    const X = SET_X[shot]!;
    if (shot === 0 && local < 4.6) {
      // Under the title: low on the quay, looking along the ship's lit flank and the cranes over it.
      const k = ease(local / 4.6);
      c.position.set(X - 15 + k * 0.6, 2.2 + k * 0.9, 30 - k * 10);
      c.lookAt(X - 23, 8 + k * 1.5, -48);
      p.door.rotation.y = -0.9 - Math.sin(t * 1.3) * 0.08;
    } else if (shot === 0) {
      // Cut round: from the far end of the quay, a push towards the open container.
      const k = Math.min(1, (local - 4.6) / 4.9);
      const e = k * k * (3 - 2 * k);
      c.position.set(X - 12 + e * 4, 6 - e * 3.4, -38 + e * 20);
      c.lookAt(X - 8 + e * 2, 3 - e * 1.6, 0 - e * 7);
      p.door.rotation.y = -0.9 - Math.sin(t * 1.3) * 0.08;
    } else if (shot === 1) {
      // The taxi comes down the empty street; the camera rides alongside, then lets it go.
      p.taxi.position.z = -110 + local * 11;
      const z = p.taxi.position.z;
      c.position.set(X - 2.6, 1.5, Math.min(z + 7, -20));
      c.lookAt(X + 2, 1, z);
    } else if (shot === 2 && local < 4.5) {
      const k = Math.min(1, local / 9);
      c.position.set(X + 3 - k * 3, 3.5 - k * 1.2, 10 - k * 14);
      c.lookAt(X, 2.6, -24);
    } else if (shot === 2) {
      // Dr Meera in the doorway, close, as she says it; a slow push in on her face.
      const k = ease((local - 4.5) / 4.5);
      const m = this.meeraAt;
      c.position.set(m.x + 1.1 - k * 0.3, 1.66, m.z + 2.6 - k * 0.7);
      c.lookAt(m.x + 0.05, 1.55, m.z);
    } else if (shot === 3) {
      c.position.set(X + 1.2, 2.6, 6 - local * 0.6);
      c.lookAt(X - 0.5, 1.6, -40);
    } else {
      const k = Math.min(1, local / 10);
      c.position.set(X, 21, 9 - k * 3);
      c.lookAt(X + k * 6, 16, -150);
      // Block by block, from one side of the city to the other, the windows go dark.
      p.blackout.forEach((m, i) => (m.visible = local < 4.6 + i * 0.32));
    }
    p.blinkers.forEach((l, i) => (l.intensity = Math.sin(t * 9 + i * Math.PI) > 0 ? 40 : 4));
  }

  private buildOpening(): void {
    this.len = 31;
    this.captions = [
      { from: 0.5, to: 6.5, text: 'Mumbai · 2:47 in the morning' },
      { from: 9.5, to: 15, text: 'The streets are not empty tonight.' },
      { from: 16, to: 19.3, text: 'On the fourth floor, Raj, Tanvi and Lara are asleep.' },
      { from: 19.8, to: 23.2, text: 'Then every phone in the building screams at once.' },
    ];
    // Night street: blocks of the Story city along the road.
    const style = { ...STORY_ROAD.style, litRate: 0.05 };
    for (let i = 0; i < 8; i++) {
      const g = buildBlock(style, 9100 + i, ROAD_W);
      const z = -i * CHUNK_M + 40;
      const m = new THREE.Mesh(g.main, this.mat);
      m.position.z = z;
      const gl = new THREE.Mesh(g.glow, this.glowMat);
      gl.position.z = z;
      // The zombies on the footpaths sway and shamble, as they do in the game.
      const cr = crowdMesh(g.crowd);
      cr.position.z = z;
      this.scene.add(m, gl, cr);
      // The opening doesn't draw pools, signs or water: free them now rather than leak them.
      g.pools.dispose();
      g.signs.dispose();
      g.water.dispose();
    }
    const road = new GeoBuilder();
    road.surface = Surf.Asphalt;
    road.box(ROAD_W, 0.02, 220, 0, 0, -60, '#26272c');
    road.surface = Surf.Generic;
    for (let z = 40; z > -160; z -= 6) road.box(0.15, 0.03, 3, 0, 0.01, z, '#cfcac0');
    road.surface = Surf.Concrete;
    road.box(600, 0.02, 600, 0, -0.2, -60, '#2a2c30');
    this.add(road);
    this.buildSkyline();
    this.buildRain();
    // A patrol car tearing down the street, lights going, while the camera is down at the road.
    const pg = new GeoBuilder();
    car(pg, 0, 0, '#e8e4da', 1, false, 4.2);
    pg.box(1.2, 0.18, 0.35, 0, 1.62, 0, '#2a2a3a');
    const patrol = new THREE.Group();
    patrol.add(new THREE.Mesh(pg.build(), this.mat));
    const red = new THREE.PointLight('#ff3a2a', 40, 22, 1.4);
    red.position.set(-0.4, 2, 0);
    const blue = new THREE.PointLight('#3a6aff', 40, 22, 1.4);
    blue.position.set(0.4, 2, 0);
    patrol.add(red, blue);
    patrol.position.set(2.2, 0, -160);
    patrol.rotation.y = Math.PI;
    this.scene.add(patrol);
    this.patrol = { car: patrol, red, blue };
    // Raj's building: a tall block on the right with a grid of dark windows.
    const bx = ROAD_W / 2 + 9;
    const bz = -40;
    const b = new GeoBuilder();
    b.box(12, 22, 14, bx, 11, bz, '#b8a78c');
    for (let f = 0; f < 7; f++) b.box(12.4, 0.3, 14.4, bx, 3 + f * 3, bz, '#8f8270');
    b.box(0.3, 2.6, 3, bx - 6.1, 1.3, bz + 3, '#3a2a1e');
    b.box(13, 0.6, 15, bx, 22.3, bz, '#8a7a64');
    for (const dz of [-4, 3]) b.cylinder(1.1, 2, bx + 2, 23.6, bz + dz, '#2a2c30', 10);
    this.add(b);
    // Window frames, a cross bar and a sill on every window, and curtains half drawn, so a lit
    // window reads as a room and not a white square.
    const fr = new GeoBuilder();
    for (let f = 0; f < 7; f++) {
      for (let k = 0; k < 4; k++) {
        const y = 1.8 + f * 3 + 0.2;
        const z = bz - 4.5 + k * 3;
        const x = bx - 6.1;
        fr.box(0.08, 0.1, 1.6, x, y + 0.75, z, '#5a4e40');
        fr.box(0.14, 0.12, 1.7, x - 0.04, y - 0.76, z, '#6e6252');
        for (const dz of [-0.75, 0.75]) fr.box(0.08, 1.6, 0.1, x, y, z + dz, '#5a4e40');
        fr.box(0.06, 0.06, 1.4, x - 0.01, y + 0.1, z, '#3a3228');
        fr.box(0.06, 1.4, 0.06, x - 0.01, y, z, '#3a3228');
        // Curtains: one side or both, in a few colours.
        const col = ['#7a3a2a', '#3a5a6a', '#6a5a2a', '#4a3a5a'][(f + k) % 4]!;
        const n = (f * 3 + k) % 3;
        if (n !== 2) fr.box(0.03, 1.3, 0.38, x + 0.03, y, z - 0.5, col);
        if (n !== 1) fr.box(0.03, 1.3, 0.38, x + 0.03, y, z + 0.5, col);
      }
    }
    // Lived-in: window box grills with plants and washing, AC units, a dish or two, drain pipes,
    // and the society's name board lit over the entrance. Raj's own window stays clear.
    const wins: Array<[number, number]> = [];
    for (let f = 0; f < 7; f++) for (let k = 0; k < 4; k++) if (!(f === 3 && k === 1)) wins.push([-4.5 + k * 3, 2 + f * 3]);
    dressFacade(fr, new Rng(2747), '-x', bx - 6, bz, wins, 1.6, 1.6);
    for (const dz of [-6, 0, 6]) drainPipe(fr, '-x', bx - 6, bz, dz, 0, 22, 3);
    fr.box(0.1, 0.62, 3.4, bx - 6.25, 3.25, bz + 3, '#1f3a6a');
    for (const dy of [-0.28, 0.28]) fr.box(0.12, 0.05, 3.5, bx - 6.27, 3.25 + dy, bz + 3, '#d8c8a0');
    for (let i = 0; i < 12; i++) fr.box(0.02, 0.2, 0.12, bx - 6.31, 3.3, bz + 1.6 + i * 0.25 + (i > 5 ? 0.15 : 0), '#f0e6c8');
    this.add(fr);
    const lamp = new GeoBuilder();
    lamp.box(0.05, 0.05, 3.2, bx - 6.33, 3.62, bz + 3, '#ffe9c0');
    lamp.blob(0.1, bx - 6.4, 2.75, bz + 3, '#ffe2a8');
    this.add(lamp, true);
    // Windows facing the street: they light up one by one, the phones going off.
    const winGeo = new THREE.PlaneGeometry(1.4, 1.4);
    for (let f = 0; f < 7; f++) {
      for (let k = 0; k < 4; k++) {
        const w = new THREE.Mesh(winGeo, new THREE.MeshBasicMaterial({ color: '#232838' }));
        w.position.set(bx - 6.05, 1.8 + f * 3 + 0.2, bz - 4.5 + k * 3);
        w.rotation.y = -Math.PI / 2;
        w.userData.on = 19.3 + ((f * 7 + k * 5) % 13) * 0.12 + Math.random() * 0.3;
        // Raj's window: fourth floor, second from the left, lights up last.
        if (f === 3 && k === 1) {
          w.userData.on = 20.6;
          w.userData.raj = true;
        }
        this.scene.add(w);
        this.windows.push(w);
      }
    }
    // Police cars at the end of the street, lights flashing.
    const pc = new GeoBuilder();
    car(pc, -2, -95, '#e8e4da', 1, false, 4.2);
    car(pc, 2.2, -100, '#e8e4da', -1, false, 4.2);
    this.add(pc);
    for (const [x, z, col] of [[-2, -95, '#ff3a2a'], [2.2, -100, '#3a6aff']] as Array<[number, number, string]>) {
      const p = new THREE.PointLight(col, 60, 30, 1.4);
      p.position.set(x, 2.2, z);
      this.scene.add(p);
      this.sirens.push(p);
    }
    // Street lights, a few.
    for (let z = 30; z > -150; z -= 30) {
      const p = new THREE.PointLight('#ffb36b', 14, 16, 1.6);
      p.position.set(-ROAD_W / 2 - 1, 6, z);
      this.scene.add(p);
    }
    // A figure shuffling down the middle of the road towards the building.
    const kind: ZombieKind = 'walker';
    const fig = new Figure(zombieLook(kind, 1), this.mat, this.glowMat);
    this.scene.add(fig.root);
    this.walkers.push({ fig, dog: null, kind, x: -1, z: -10, vx: 0.05, vz: -1.15, phase: 0, delay: 0 });
    const fig2 = new Figure(zombieLook('runner', 3), this.mat, this.glowMat);
    this.scene.add(fig2.root);
    this.walkers.push({ fig: fig2, dog: null, kind: 'runner', x: 3, z: -70, vx: 0.4, vz: 1.4, phase: 1, delay: 6 });
  }

  /**
   * The main menu's backdrop: a Mumbai street some nights after the siren. Cars left where they
   * stopped, doors open; a truck slewed across a lane; a police barricade still blinking with nobody
   * at it; fires in oil drums; wires down; rubble where a facade came away. Rain on wet asphalt that
   * catches every light, a low haze, lightning now and then, and the infected drifting up the road.
   * The camera breathes forward and back along the street for as long as the menu is open.
   */
  private buildMenu(): void {
    this.len = Infinity;
    this.captions = [];
    const haze = new THREE.Color('#151c22');
    this.night.copy(haze);
    this.scene.background = this.sky.copy(haze);
    this.scene.fog = new THREE.Fog(haze, 10, 115);
    this.hemi!.color.set('#6c84a6');
    this.hemi!.groundColor.set('#1c1712');
    this.hemi!.intensity = 0.55;
    this.boltAt = 6 + Math.random() * 5;
    const rng = new Rng(6203);
    const style = { ...STORY_ROAD.style, litRate: 0.015 };
    /** Every light in the street: x, y, z, halo size, colour, flicker. */
    const glowSpots: Array<[number, number, number, number, THREE.Color, number]> = [];
    for (let i = 0; i < 6; i++) {
      const g = buildBlock(style, 7300 + i * 7, ROAD_W);
      const z = -i * CHUNK_M + 44;
      const m = new THREE.Mesh(g.main, this.mat);
      m.position.z = z;
      const gl = new THREE.Mesh(g.glow, this.glowMat);
      gl.position.z = z;
      const cr = crowdMesh(g.crowd);
      cr.position.z = z;
      this.scene.add(m, gl, cr);
      g.pools.dispose();
      g.signs.dispose();
      g.water.dispose();
      // The street lamps still burning: a halo round each and its streak on the wet road.
      const h = lastBlockHalos();
      for (let k = 0; k < h.length; k += 5) {
        const c = new THREE.Color(h[k + 4]!);
        glowSpots.push([h[k]!, h[k + 1]!, h[k + 2]! + z, 1.6, c, 0]);
      }
    }
    this.buildMenuLife(rng, glowSpots);
    // Wet asphalt: a glossy layer that throws back the fires, the barricade and the lamps.
    this.wetMat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: new THREE.Color('#4a5462') });
    const wet = new GeoBuilder();
    wet.box(ROAD_W, 0.02, 200, 0, 0.005, -50, '#1d1f24');
    // Worn lane paint: gaps where it has gone.
    for (let z = 44; z > -150; z -= 6) if (rng.chance(0.75)) wet.box(0.14, 0.025, 2.6, 0, 0.012, z, '#a9a59c');
    // Puddles: darker, glassier patches.
    for (let i = 0; i < 26; i++) wet.box(rng.range(0.8, 2.6), 0.022, rng.range(0.8, 3.4), rng.range(-ROAD_W / 2 + 0.6, ROAD_W / 2 - 0.6), 0.014, rng.range(-120, 40), '#101216', 0, rng.range(0, 3), 0);
    const road = new THREE.Mesh(wet.build(), this.wetMat);
    road.userData.backdrop = true;
    this.scene.add(road);
    const ground = new GeoBuilder();
    ground.surface = Surf.Concrete;
    ground.box(600, 0.02, 600, 0, -0.2, -60, '#22252a');
    this.add(ground);
    this.buildSkyline();
    this.buildRain();
    // What was left in the street.
    const b = new GeoBuilder();
    const glow = new GeoBuilder();
    const pools: number[] = [];
    const cars: Array<[number, number, number]> = [
      [-2.6, -6, 1], [2.4, -12, -1], [-1.8, -21, 1], [2.6, -18, -1], [-2.4, -40, 1], [1.4, -62, -1], [-2.2, -78, 1], [2.8, -96, -1],
    ];
    for (const [x, z, side] of cars) abandonedCar(b, glow, rng, x, z, side, true);
    // One on its roof, nose in the kerb.
    overturnedCar(b, rng, 3.4, -46, glow);
    brokenTruck(b, -1.6, -28, 1);
    barricade(b, glow, 0.8, -52, true);
    barricade(b, glow, -1.6, -53, true);
    barrelFire(b, glow, -3.6, -8, pools);
    barrelFire(b, glow, 3.7, -34, pools);
    barrelFire(b, glow, -3.4, -70, pools);
    droppedThings(b, rng, -ROAD_W / 2 + 0.5, ROAD_W / 2 - 0.5);
    for (let i = 0; i < 18; i++) {
      const k = rng.int(0, 3);
      const x = rng.range(-ROAD_W / 2, ROAD_W / 2);
      const z = rng.range(-110, 40);
      if (k === 0) b.box(0.45, 0.3, 0.6, x, 0.15, z, '#5a3e26', 0, rng.range(0, 3), 0);
      else if (k === 1) b.box(0.3, 0.01, 0.22, x, 0.012, z, '#d8d2c4', 0, rng.range(0, 3), 0);
      else b.box(0.7, 0.03, 0.5, x, 0.02, z, '#3a4a6a', 0, rng.range(0, 3), 0);
    }
    saggingWires(b, ROAD_W / 2 + 1, -12);
    saggingWires(b, ROAD_W / 2 + 1, -58);
    // A lamp post down across the road, over a car roof.
    b.box(8, 0.16, 0.16, 0.4, 1.3, -40, '#55575c', 0, 0.35, 0.12);
    // Rubble where facades came away, spilling off the footpath.
    for (const [x, z] of [[-6.6, 12], [6.8, -22], [-6.9, -46], [6.5, -84]] as Array<[number, number]>) {
      for (let i = 0; i < 9; i++) b.blob(rng.range(0.4, 1.1), x + rng.range(-1.6, 1.6), rng.range(-0.1, 0.4), z + rng.range(-2.4, 2.4), rng.chance(0.5) ? '#6a6660' : '#7a756c', 0.6);
      for (let i = 0; i < 4; i++) b.box(rng.range(1, 2.4), 0.18, 0.3, x + rng.range(-1.4, 1.4), rng.range(0.3, 0.8), z + rng.range(-2, 2), '#3a3c40', rng.range(-0.6, 0.6), rng.range(0, 3), rng.range(-0.4, 0.4));
    }
    // An auto-rickshaw on its side.
    const auto = new THREE.Mesh(playerVehicleGeo('auto'), this.mat);
    auto.position.set(-3.1, 0.62, -30);
    auto.rotation.set(0, 0.8, Math.PI / 2);
    this.scene.add(auto);
    this.add(b);
    this.add(glow, true);
    // Lights: three fires, two blinking barricade lamps, one street lamp still on.
    for (let i = 0; i < pools.length; i += 4) {
      const p = new THREE.PointLight('#ff7a2a', 16, 15, 1.6);
      p.position.set(pools[i]!, 1.6, pools[i + 1]!);
      this.scene.add(p);
      this.flicker.push({ light: p, base: 16, seed: i * 1.7 });
    }
    for (const [x, col, phase] of [[0.8, '#ff3a2a', 0], [-1.6, '#3a6aff', Math.PI]] as Array<[number, string, number]>) {
      const p = new THREE.PointLight(col, 22, 18, 1.5);
      p.position.set(x, 1.6, -52.5);
      this.scene.add(p);
      this.blink.push({ light: p, base: 22, phase });
    }
    const lamp = new THREE.PointLight('#ffb36b', 12, 18, 1.6);
    lamp.position.set(ROAD_W / 2 + 0.6, 6, 14);
    this.scene.add(lamp);
    const mg = this.menuGlow!;
    for (let i = 0; i < pools.length; i += 4) {
      mg.halos.add(pools[i]!, 1.2, pools[i + 1]!, 1.8, '#ff8a3a', 1);
      mg.streaks.add(pools[i]!, pools[i + 1]! + 0.4, 0.5, 9, '#ff7a2a', 1);
    }
    for (const [x, col] of [[0.8, '#ff3a2a'], [-1.6, '#3a6aff']] as Array<[number, string]>) {
      mg.halos.add(x, 1.4, -52.5, 1.2, col);
      mg.streaks.add(x, -52.1, 0.35, 10, col);
    }
    mg.halos.add(lamp.position.x - 0.4, 5.8, lamp.position.z, 1.6, '#ffd9a0');
    mg.streaks.add(ROAD_W / 2 - 0.5, lamp.position.z + 1, 0.7, 12, '#ffb36b');
    for (const m of [mg.halos.build(1), mg.streaks.build(0.9)]) if (m) this.scene.add(m);
    // The infected, walking up the street out of the haze.
    for (let i = 0; i < 7; i++) {
      const kind: ZombieKind = i % 3 === 2 ? 'runner' : 'walker';
      const fig = new Figure(zombieLook(kind, 10 + i), this.mat, this.glowMat);
      this.scene.add(fig.root);
      const z = -100 + i * 14 + rng.range(-4, 4);
      this.walkers.push({ fig, dog: null, kind, x: rng.range(-3.4, 3.4), z, vx: rng.range(-0.06, 0.06), vz: rng.range(0.35, 0.6), phase: rng.range(0, 6), delay: 0 });
    }
  }

  /**
   * The epilogue. Black first, while the words come: this was just the beginning. Then light comes
   * up on a range of snow mountains, cold and enormous, and far below on a winding road the SUV
   * keeps going, headlights on, snow falling. End of Part 1.
   */
  private buildEpilogue(paint?: string): void {
    this.len = 31;
    this.captions = [
      { from: 1.0, to: 5.6, text: 'This was just the beginning.' },
      { from: 6.0, to: 10.8, text: 'Survival is still a long way to go.' },
      { from: 12.5, to: 17.8, text: 'We don’t know where our next path takes us.' },
      { from: 18.4, to: 24.6, text: 'But wherever it is, we will not stop surviving this apocalypse.' },
      { from: 25.6, to: 31, text: '#End of Part 1' },
    ];
    this.night.set('#000000');
    this.dawn.set('#b9c9d8');
    this.scene.background = this.sky.set('#000000');
    this.scene.fog = new THREE.Fog('#000000', 140, 1150);
    this.hemi!.color.set('#cfe0f0');
    this.hemi!.groundColor.set('#6a7280');
    this.hemi!.intensity = 0;
    this.moon!.intensity = 0;
    const sun = new THREE.DirectionalLight('#ffd8b0', 0);
    sun.position.set(80, 60, -200);
    this.scene.add(sun);
    this.sun = sun;
    const rng = new Rng(9901);
    const b = new GeoBuilder();
    // Snowfield, and the road winding away towards the range.
    b.surface = Surf.Sand;
    b.box(1400, 0.05, 1400, 0, -0.05, -300, '#e8eef4');
    b.surface = Surf.Generic;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) pts.push(new THREE.Vector3(Math.sin(i * 0.7) * (10 + i * 2.5), 0, 20 - i * 30));
    this.roadPath = new THREE.CatmullRomCurve3(pts);
    const n = 160;
    for (let i = 0; i < n; i++) {
      const a = this.roadPath.getPoint(i / n);
      const c = this.roadPath.getPoint((i + 1) / n);
      const len = a.distanceTo(c) + 0.3;
      const yaw = Math.atan2(c.x - a.x, c.z - a.z);
      b.box(6, 0.04, len, (a.x + c.x) / 2, 0.01, (a.z + c.z) / 2, '#5a5652', 0, yaw, 0);
      b.box(0.5, 0.06, len, (a.x + c.x) / 2 + Math.cos(yaw) * 3.1, 0.02, (a.z + c.z) / 2 - Math.sin(yaw) * 3.1, '#f2f6fa', 0, yaw, 0);
      b.box(0.5, 0.06, len, (a.x + c.x) / 2 - Math.cos(yaw) * 3.1, 0.02, (a.z + c.z) / 2 + Math.sin(yaw) * 3.1, '#f2f6fa', 0, yaw, 0);
      if (i % 4 === 0) b.box(0.14, 0.05, len * 0.5, (a.x + c.x) / 2, 0.03, (a.z + c.z) / 2, '#c8b878', 0, yaw, 0);
    }
    // Pines in snow, thick near the road.
    for (let i = 0; i < 260; i++) {
      const x = rng.range(-220, 220);
      const z = rng.range(-380, 40);
      const near = this.roadPath.getPoint(Math.min(1, Math.max(0, (20 - z) / 420)));
      if (Math.abs(x - near.x) < 8) continue;
      const h = rng.range(4, 11);
      b.cylinder(0.25, h * 0.3, x, h * 0.15, z, '#4a3626', 5);
      for (let k = 0; k < 3; k++) {
        const r = h * (0.34 - k * 0.09);
        b.cylinder(r, h * 0.36, x, h * (0.32 + k * 0.22), z, k === 2 ? '#e8eef4' : '#1f3a2e', 7, 0.05);
      }
    }
    // The range: three rows of peaks, the far ones paler, each a main summit with a shoulder or two
    // beside it, and snow from the summit down past half way.
    for (let row = 0; row < 3; row++) {
      const z = -460 - row * 150;
      const rock = new THREE.Color('#4e5664').lerp(new THREE.Color('#9fb0c2'), row * 0.32);
      const snowCol = new THREE.Color('#f4f8fc').lerp(new THREE.Color('#d6e2ee'), row * 0.3);
      for (let i = 0; i < 11; i++) {
        const x = -700 + i * 135 + rng.range(-45, 45) + row * 55;
        const h = rng.range(190, 340) + row * 70;
        const peak = (px: number, ph: number, pr: number, pz: number): void => {
          b.cylinder(pr, ph, px, ph / 2 - 8, pz, rock, 6, 1.5);
          b.cylinder(pr * 0.55 + 2.5, ph * 0.52, px, ph * 0.74 - 8, pz, snowCol, 6, 2);
        };
        peak(x, h, h * rng.range(0.45, 0.6), z);
        peak(x + rng.range(40, 70), h * 0.62, h * 0.4, z + 30);
        if (rng.chance(0.5)) peak(x - rng.range(40, 70), h * 0.5, h * 0.36, z + 40);
      }
    }
    this.add(b);
    // The SUV, still going.
    this.suv = new THREE.Group();
    const drive = vehicleRig('rig', paint, this.mat, this.glass());
    this.suv.add(...drive.meshes, drive.rig.group);
    this.suvRig = drive.rig;
    for (const sx of [-0.6, 0.6]) {
      const head = new THREE.SpotLight('#fff1c8', 60, 50, 0.45, 0.6, 1.2);
      head.position.set(sx, 1, -2.4);
      head.target.position.set(sx, 0, -20);
      this.suv.add(head, head.target);
    }
    this.scene.add(this.suv);
    // Snow: one draw call of points drifting down around the camera.
    const sn = 1400;
    const pos = new Float32Array(sn * 3);
    for (let i = 0; i < sn; i++) {
      pos[i * 3] = rng.range(-60, 60);
      pos[i * 3 + 1] = rng.range(0, 40);
      pos[i * 3 + 2] = rng.range(-60, 60);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.userData.base = pos.slice();
    this.snow = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 0.18, transparent: true, opacity: 0.9, depthWrite: false, fog: true }));
    this.snow.frustumCulled = false;
    this.scene.add(this.snow);
  }

  private stepEpilogue(t: number): void {
    // Out of black: the light comes up from 10 s to 16 s.
    const up = ease((t - 10) / 6);
    this.sky.copy(this.night).lerp(this.dawn, up);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(this.sky);
    this.hemi!.intensity = 1.1 * up;
    this.sun!.intensity = 1.6 * up;
    this.moon!.intensity = 0.3 * up;
    // The SUV drives on up the road.
    const path = this.roadPath!;
    const k = Math.min(0.98, 0.03 + t * 0.0062);
    const p = path.getPoint(k);
    const ahead = path.getPoint(Math.min(1, k + 0.01));
    this.suv!.position.copy(p);
    this.suv!.rotation.y = Math.atan2(-(ahead.x - p.x), -(ahead.z - p.z));
    // Camera: low behind the SUV, then craning up and back to the whole range.
    const c = this.camera;
    const crane = ease((t - 11) / 13);
    const back = path.getPoint(Math.max(0, k - 0.03));
    c.position.set(lerp(back.x + 3, p.x + 14, crane), lerp(2.2, 26, crane), lerp(back.z + 6, p.z + 70, crane));
    c.lookAt(lerp(p.x, p.x * 0.5, crane), lerp(1.2, 60, crane), lerp(p.z - 10, -500, crane));
    // Snow drifting down and across.
    const s = this.snow!;
    const a = s.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = a.array as Float32Array;
    const base = s.geometry.userData.base as Float32Array;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i] = c.position.x + ((((base[i]! + Math.sin(t * 0.5 + i) * 1.5 + t * 1.2 - c.position.x) % 120) + 120) % 120) - 60;
      arr[i + 1] = c.position.y + ((((base[i + 1]! - t * 2.2 - c.position.y) % 40) + 40) % 40) - 20;
      arr[i + 2] = c.position.z + ((((base[i + 2]! - c.position.z) % 120) + 120) % 120) - 60;
    }
    a.needsUpdate = true;
  }

  /**
   * Life left in the menu street: neon shop signs on the ground floors (two of them dying), a few
   * lit windows upstairs with someone standing in them, and every light's halo and its streak on
   * the wet road. One draw each for the signs, the haloes and the streaks.
   */
  private buildMenuLife(rng: Rng, spots: Array<[number, number, number, number, THREE.Color, number]>): void {
    const halos = new HaloLayer();
    const streaks = new StreakLayer();
    // Reflections only show on the asphalt, not on the raised footpaths.
    const onRoad = (x: number): number => THREE.MathUtils.clamp(x, -ROAD_W / 2 + 0.5, ROAD_W / 2 - 0.5);
    const life = new StreetLife();
    this.menuGlow = { halos, streaks, life };
    const face = ROAD_W / 2 + 0.35 + 2.6 + 0.55;
    const signs: Array<[number, -1 | 1, string, 'cross' | 'board' | 'blade', boolean]> = [
      [6, 1, '#3dff8a', 'cross', false],
      [-4, -1, '#ff3d7a', 'board', true],
      [-14, 1, '#ffb43d', 'blade', false],
      [-26, -1, '#3dc8ff', 'blade', false],
      [-37, 1, '#ff5a3d', 'board', false],
      [-58, -1, '#c86aff', 'board', true],
      [-74, 1, '#3dff8a', 'cross', false],
    ];
    signs.forEach(([z, side, col, shape, dying], i) => life.sign(side * face, shape === 'blade' ? 4.4 : 3.6, z, side, col, shape, i * 0.37, dying));
    for (let i = 0; i < 14; i++) {
      const side: -1 | 1 = i % 2 ? 1 : -1;
      const z = 10 - i * 7.5 + rng.range(-1.5, 1.5);
      const floor = rng.int(2, 5);
      life.window(side * (face - 0.02), floor * 3 + 1.6, z, side, rng.chance(0.75), rng.chance(0.45), rng.range(0, 1));
    }
    const lifeMesh = life.build();
    if (lifeMesh) this.scene.add(lifeMesh);
    for (const [x, y, z, size, col] of life.lights) {
      halos.add(x, y, z, size, col);
      // Only the signs low enough to reach the road throw a streak.
      if (y < 5) streaks.add(onRoad(x), z + 0.5, 0.45, 8, new THREE.Color(col).multiplyScalar(0.7));
    }
    for (const [x, y, z, size, col, fl] of spots) {
      halos.add(x, y, z, size, col, fl);
      streaks.add(onRoad(x), z + 0.8, 0.6, 11, col, fl);
    }
  }

  private stepMenu(t: number): void {
    // Drift along the street and back, slowly, never quite still.
    const z = 16 + Math.sin(t * 0.045) * 11;
    const x = -1.2 + Math.sin(t * 0.06 + 1) * 1.1;
    this.camera.position.set(x, 1.7 + Math.sin(t * 0.21) * 0.05, z);
    const portrait = this.camera.aspect < 1;
    this.camera.lookAt(portrait ? 0.4 : 2.4, 2.1, z - 30);
    for (const f of this.flicker) {
      const n = Math.sin(t * 13 + f.seed) * 0.5 + Math.sin(t * 29 + f.seed * 2) * 0.3 + Math.sin(t * 5.3 + f.seed) * 0.2;
      f.light.intensity = f.base * (0.8 + n * 0.22);
    }
    for (const b of this.blink) b.light.intensity = b.base * (Math.sin(t * 5 + b.phase) > 0 ? 1 : 0.05);
    if (this.menuGlow) {
      this.menuGlow.halos.update(t);
      this.menuGlow.streaks.update(t);
      this.menuGlow.life.update(t);
    }
    // Lightning: a double flicker every so often, the street going white for a moment.
    if (t >= this.boltAt) {
      this.bolt = 1;
      this.boltAt = t + 9 + Math.random() * 10;
    }
    const since = this.bolt > 0 ? 1 - this.bolt : 1;
    this.bolt = Math.max(0, this.bolt - 0.025);
    const flash = this.bolt > 0 ? (since < 0.08 ? 1 : since < 0.16 ? 0.15 : since < 0.24 ? 0.7 : Math.max(0, 0.5 - since)) : 0;
    this.hemi!.intensity = 0.55 + flash * 2.4;
    this.sky.copy(this.night).lerp(this.lightning, flash * 0.6);
    (this.scene.fog as THREE.Fog).color.copy(this.sky);
    // Walkers that reach the camera go back into the haze.
    for (const w of this.walkers) if (w.z > z + 6) w.z -= 120;
    this.stepRain(t);
  }

  /** Window glass for the SUV in this scene, reflecting its sky (a fresh one per scene; dispose frees it). */
  private glass(): GlassMaterial {
    const g = new GlassMaterial();
    const sky = this.scene.background instanceof THREE.Color ? this.scene.background : new THREE.Color('#1a2230');
    g.setSky(sky.clone().lerp(new THREE.Color('#ffffff'), 0.15), sky, sky.getHSL({ h: 0, s: 0, l: 0 }).l < 0.25);
    return g;
  }

  /** A moment of lightning on the menu (0 when none), so the page can flash with it. */
  get flashLevel(): number {
    return this.bolt;
  }

  /**
   * The rest of the city: blocks of flats in every direction out to the fog, so the drop from the
   * sky sees a city and not the edge of the world. One mesh for the buildings and one for the
   * few lit windows of people still awake.
   */
  private buildSkyline(): void {
    const rng = new Rng(4471);
    const b = new GeoBuilder();
    const glow = new GeoBuilder();
    const walls = ['#4a4f5c', '#58525a', '#4f5a5a', '#5c5448', '#464a58', '#5a4c4c'];
    b.surface = Surf.Concrete;
    for (let gx = -190; gx <= 190; gx += 16) {
      for (let gz = 80; gz >= -300; gz -= 16) {
        // Keep the street and its own blocks clear.
        if (Math.abs(gx) < 36 && gz < 60 && gz > -200) continue;
        if (rng.chance(0.18)) continue;
        const w = rng.range(7, 12);
        const d = rng.range(7, 12);
        const h = rng.chance(0.12) ? rng.range(30, 55) : rng.range(8, 24);
        const x = gx + rng.range(-2, 2);
        const z = gz + rng.range(-2, 2);
        b.box(w, h, d, x, h / 2, z, walls[rng.int(0, walls.length)]!);
        b.box(w + 0.4, 0.5, d + 0.4, x, h + 0.25, z, '#2e3036');
        if (rng.chance(0.3)) b.box(1.6, 1.4, 1.6, x + w * 0.2, h + 1.2, z - d * 0.2, '#3a3c42');
        // A few windows still lit at three in the morning.
        const lit = rng.int(0, 4);
        for (let k = 0; k < lit; k++) {
          const fy = 2 + rng.int(0, Math.max(1, Math.floor(h / 3) - 1)) * 3;
          const face = rng.int(0, 4);
          const off = rng.range(-w / 2 + 1, w / 2 - 1);
          const col = rng.chance(0.5) ? '#ffd08a' : '#ffe8c0';
          if (face === 0) glow.box(1.1, 1.1, 0.1, x + off, fy, z + d / 2 + 0.06, col);
          else if (face === 1) glow.box(1.1, 1.1, 0.1, x + off, fy, z - d / 2 - 0.06, col);
          else if (face === 2) glow.box(0.1, 1.1, 1.1, x + w / 2 + 0.06, fy, z + off, col);
          else glow.box(0.1, 1.1, 1.1, x - w / 2 - 0.06, fy, z + off, col);
        }
      }
    }
    this.add(b);
    this.add(glow, true);
  }

  private buildRain(): void {
    const n = 900;
    const pos = new Float32Array(n * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    // Each streak is placed in a 40 m box that follows the camera (see stepRain).
    const seed = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      seed[i * 3] = Math.random();
      seed[i * 3 + 1] = Math.random();
      seed[i * 3 + 2] = Math.random();
    }
    g.userData.seed = seed;
    const m = new THREE.LineBasicMaterial({ color: '#9fb0d0', transparent: true, opacity: 0.35, depthWrite: false, fog: true });
    this.rain = new THREE.LineSegments(g, m);
    this.rain.frustumCulled = false;
    this.scene.add(this.rain);
  }

  private stepRain(t: number): void {
    const r = this.rain;
    if (!r) return;
    const attr = r.geometry.getAttribute('position') as THREE.BufferAttribute;
    const a = attr.array as Float32Array;
    const seed = r.geometry.userData.seed as Float32Array;
    const c = this.camera.position;
    const box = 40;
    const fall = 22;
    for (let i = 0; i < seed.length / 3; i++) {
      const sx = seed[i * 3]!;
      const sy = seed[i * 3 + 1]!;
      const sz = seed[i * 3 + 2]!;
      // Wrap each drop into the box around the camera, so rain is always near wherever it flies.
      const x = c.x + (((sx * box - c.x + t * 1.5) % box) + box) % box - box / 2;
      const z = c.z + (((sz * box - c.z) % box) + box) % box - box / 2;
      const y = c.y + ((((sy * box - t * fall - c.y) % box) + box) % box) - box / 2;
      a[i * 6] = x;
      a[i * 6 + 1] = y;
      a[i * 6 + 2] = z;
      a[i * 6 + 3] = x - 0.06;
      a[i * 6 + 4] = y + 0.7;
      a[i * 6 + 5] = z;
    }
    attr.needsUpdate = true;
  }

  private buildCamp(kind: CineKind, opts: { paint?: string; crew: number; campName: string; everyone: boolean }): void {
    const gates = kind === 'gates';
    this.len = gates ? 24 : 17;
    this.captions = gates
      ? [
          { from: 1.0, to: 5, text: 'The generator catches. The floodlights burst on.' },
          { from: 7, to: 12, text: opts.everyone ? 'The gate grinds open, wide enough for everyone.' : 'The gate opens just wide enough for the SUV.' },
          {
            from: 13.5, to: 23,
            text: opts.everyone ? 'The people Raj helped on the road climb out inside the wire, together.' : 'It slams shut behind them. The road outside goes dark.',
          },
        ]
      : [
          { from: 0.5, to: 5.5, text: `Day 3 · ${opts.campName}` },
          { from: 7, to: 12, text: 'The gate is shut. The floodlights are dark.' },
          { from: 12.5, to: 16.5, text: 'And they are everywhere.' },
        ];
    const gz = -70;
    const g = new GeoBuilder();
    g.box(400, 0.02, 400, 0, -0.05, -60, '#3a3428');
    g.box(ROAD_W, 0.03, 140, 0, 0, 0, '#2e2f33');
    for (let z = 60; z > gz; z -= 6) g.box(0.15, 0.03, 3, 0, 0.02, z, '#cfcac0');
    // Fence across the road, a gateway in the middle: two concrete pillars under a steel header, the
    // gate's leaves running on a rail behind the fence line so they slide clear of it.
    for (let x = -60; x <= 60; x += 3) {
      if (Math.abs(x) < 5) continue;
      g.box(0.12, 3, 0.12, x, 1.5, gz, '#6f747a');
      // Barbed wire on outriggers along the top.
      g.box(0.05, 0.5, 0.05, x, 3.35, gz + 0.15, '#5a5e62', 0.5);
    }
    for (const s of [-1, 1]) {
      // Chain-link panels, a top rail, three strands of wire above.
      g.box(55.3, 2.6, 0.04, s * 32.3, 1.5, gz, '#8f969c');
      g.box(55.3, 0.12, 0.12, s * 32.3, 2.85, gz, '#9aa0a6');
      for (const y of [3.2, 3.4, 3.6]) g.box(55.3, 0.02, 0.02, s * 32.3, y, gz + 0.22, '#4a4e52');
      // Sandbags banked against the fence either side of the gate.
      for (let i = 0; i < 6; i++) for (let r = 0; r < 3 - (i > 3 ? 1 : 0); r++) {
        g.ellipsoid(0.42, 0.16, 0.24, s * (5.4 + i * 0.8 + (r % 2) * 0.4), 0.16 + r * 0.3, gz - 1.1, r % 2 ? '#8a7a58' : '#7f704f', 6);
      }
      // Gate pillars: concrete, capped, with a hazard band and a lamp.
      g.box(0.8, 4.4, 0.8, s * 4.4, 2.2, gz - 0.25, '#9a968c');
      g.box(0.95, 0.18, 0.95, s * 4.4, 4.48, gz - 0.25, '#7a766c');
      for (let k = 0; k < 4; k++) g.box(0.82, 0.18, 0.82, s * 4.4, 0.3 + k * 0.36, gz - 0.25, k % 2 ? '#e0b020' : '#1c1c1e');
      g.box(0.3, 0.2, 0.25, s * 4.4, 4.0, gz + 0.25, '#2a2a2e');
      // Watchtower on four legs, braced, with a roof and a parapet.
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) g.box(0.22, 9, 0.22, s * 7 + dx * 1.3, 4.5, gz - 2.5 + dz * 1.3, '#5a5448');
      for (const y of [3, 6]) {
        g.box(2.9, 0.1, 0.1, s * 7, y, gz - 1.2, '#5a5448', 0, 0, 0.7);
        g.box(2.9, 0.1, 0.1, s * 7, y, gz - 3.8, '#5a5448', 0, 0, -0.7);
      }
      g.box(3.2, 0.25, 3.2, s * 7, 9, gz - 2.5, '#5a5448');
      g.box(3.2, 1.1, 0.12, s * 7, 9.65, gz - 0.95, '#6a6458');
      g.box(0.12, 1.1, 3.2, s * 7 + s * 1.55, 9.65, gz - 2.5, '#6a6458');
      g.box(3.6, 0.2, 3.6, s * 7, 11, gz - 2.5, '#4a4438', 0.08);
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) g.box(0.12, 1.2, 0.12, s * 7 + dx * 1.5, 10.4, gz - 2.5 + dz * 1.5, '#4a4438');
      // Floodlight masts.
      g.box(0.3, 12, 0.3, s * 18, 6, gz - 4, '#5a5448');
      g.box(2, 0.8, 0.6, s * 18, 12.2, gz - 3.8, '#2a2a2e');
    }
    // The steel header across the pillars, with the camp's board on it.
    g.box(9.6, 0.5, 0.5, 0, 4.75, gz - 0.25, '#4a4e52');
    g.box(4.2, 0.9, 0.08, 0, 5.4, gz + 0.02, '#2e4a32');
    g.box(3.9, 0.08, 0.09, 0, 5.62, gz + 0.03, '#e8e4d8');
    g.box(3.9, 0.08, 0.09, 0, 5.18, gz + 0.03, '#e8e4d8');
    // The leaves run on a rail set in the road behind the fence line.
    g.box(18, 0.04, 0.12, 0, 0.02, gz - 0.62, '#3a3c40');
    // Inside: a lane up the middle, ridge tents in rows either side, a guard hut by the gate,
    // jerrycans and crates, a water tank. Nothing stands in the lane the SUV drives up.
    g.box(9, 0.03, 50, 0, 0.005, gz - 25, '#4a463c');
    g.box(2.6, 2.4, 2.2, -8.5, 1.2, gz - 4.5, '#7a7464');
    g.box(3, 0.15, 2.6, -8.5, 2.45, gz - 4.5, '#4a4438', 0.05);
    g.box(1.2, 0.7, 0.05, -8.5, 1.5, gz - 3.38, '#e8d890');
    g.cylinder(1.3, 2.6, 10, 1.6, gz - 8, '#3a5a8a', 14);
    g.box(2.8, 0.3, 2.8, 10, 0.15, gz - 8, '#5a5448');
    for (let i = 0; i < 8; i++) g.box(0.35, 0.5, 0.2, 6 + (i % 4) * 0.4, 0.25, gz - 5 - Math.floor(i / 4) * 0.3, i % 3 ? '#3a5a2a' : '#8a2a1e');
    for (let row = 0; row < 3; row++)
      for (const side of [-1, 1])
        for (let k = 0; k < 3; k++) {
          const x = side * (8 + k * 6);
          const z = gz - 14 - row * 10;
          // The camp's canvas tents, doors to the lane's end by the gate.
          campTent(g, x, z, 3.2, 4.2, 0, row === 1 && k === 0 ? 'medical' : (row + k) % 2 ? 'relief' : 'army', row * 3 + k + (side > 0 ? 9 : 0));
        }
    this.add(g);
    // Gate leaves: two steel panels behind the fence line that slide apart along the rail.
    for (const s of [-1, 1]) {
      const gb = new GeoBuilder();
      gb.box(4.2, 3.2, 0.12, 0, 1.75, 0, '#5a6a56');
      for (let x = -1.9; x <= 1.9; x += 0.38) gb.box(0.07, 3.2, 0.2, x, 1.75, 0, '#3e4a3c');
      for (const y of [0.35, 1.75, 3.2]) gb.box(4.2, 0.14, 0.22, 0, y, 0, '#46523f');
      gb.box(4.2, 0.12, 0.24, 0, 1.75, 0, '#46523f', 0, 0, s * 0.62);
      // Rollers on the rail.
      for (const x of [-1.6, 1.6]) gb.ellipsoid(0.13, 0.13, 0.05, x, 0.12, 0, '#2a2a2e', 10);
      const leaf = new THREE.Mesh(gb.build(), this.mat);
      leaf.position.set(s * 2.1, 0, gz - 0.62);
      leaf.castShadow = true;
      this.scene.add(leaf);
      if (s < 0) this.gateL = leaf;
      else this.gateR = leaf;
    }
    // Floodlights: dark until the power comes back.
    for (const s of [-1, 1]) {
      const sp = new THREE.SpotLight('#f4f8ff', 0, 90, 0.7, 0.5, 1.1);
      sp.position.set(s * 18, 12.5, gz - 3.5);
      sp.target.position.set(s * 4, 0, gz + 14);
      this.scene.add(sp, sp.target);
      this.floods.push(sp);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.6, 0.1), new THREE.MeshBasicMaterial({ color: '#2a2a2e' }));
      lens.position.set(s * 18, 12.2, gz - 3.45);
      this.scene.add(lens);
      this.floodGlow.push(lens);
    }
    // A lamp over the lane inside, on the same circuit, so the people climbing out are seen.
    {
      const sp = new THREE.SpotLight('#ffe2b0', 0, 40, 0.9, 0.6, 1.2);
      sp.position.set(-5, 9, gz - 10);
      sp.target.position.set(1.5, 0, gz - 16);
      this.scene.add(sp, sp.target);
      this.floods.push(sp);
    }
    // The radio mast behind the gate, with the beacon lamp that has turned since they left
    // the coast road: it runs off batteries, so it still turns while the floodlights are dark.
    const mast = new GeoBuilder();
    const mx = 12;
    const mz = gz - 14;
    const H = 13.5;
    for (const [dx, dz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]] as const) mast.box(0.16, H, 0.16, mx + dx * 0.6, H / 2, mz + dz * 0.6, '#6a6458');
    for (let y = 2; y < H; y += 2.2) {
      mast.box(1.3, 0.08, 0.08, mx, y, mz - 0.55, '#6a6458', 0, 0, (y % 4.4 < 2.2 ? 1 : -1) * 0.9);
      mast.box(1.3, 0.08, 0.08, mx, y, mz + 0.55, '#6a6458', 0, 0, (y % 4.4 < 2.2 ? -1 : 1) * 0.9);
    }
    mast.box(1.6, 0.2, 1.6, mx, H, mz, '#4a4438');
    mast.cylinder(0.45, 0.8, mx, H + 0.5, mz, '#2a2a2e', 10);
    this.add(mast);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), new THREE.MeshBasicMaterial({ color: '#f4fbff', fog: false }));
    lamp.position.set(mx, H + 0.6, mz);
    this.scene.add(lamp);
    const pivot = new THREE.Group();
    pivot.position.copy(lamp.position);
    const cone = new THREE.ConeGeometry(4.5, 80, 18, 1, true);
    // Apex at the lamp, opening outwards along +x and dipping slightly.
    cone.translate(0, -40, 0);
    cone.rotateZ(Math.PI / 2 - 0.1);
    // Fade along the beam (black adds nothing), so it thins out into the night instead of ending.
    const cp = cone.getAttribute('position');
    const cc = new Float32Array(cp.count * 3);
    for (let i = 0; i < cp.count; i++) {
      const k = Math.max(0, 1 - Math.hypot(cp.getX(i), cp.getY(i), cp.getZ(i)) / 80) ** 1.6;
      cc[i * 3] = cc[i * 3 + 1] = cc[i * 3 + 2] = k;
    }
    cone.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    pivot.add(new THREE.Mesh(cone, this.beamMat));
    this.scene.add(pivot);
    this.mastBeam = pivot;
    // Kavita's torch blinking from the left tower.
    this.torch = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff4c4' }));
    this.torch.position.set(-7, 10.2, gz - 0.4);
    this.scene.add(this.torch);
    // The crowd pressed against the fence.
    for (let i = 0; i < 22; i++) {
      const kind: ZombieKind = i % 7 === 3 ? 'brute' : i % 4 === 1 ? 'runner' : 'walker';
      const fig = new Figure(zombieLook(kind, i), this.mat, this.glowMat);
      const x = ((i * 37) % 40) - 20 + (i % 3) * 0.4;
      const z = gz + 1 + (i % 4) * 0.9;
      fig.root.position.set(x, 0, z);
      fig.root.rotation.y = Math.PI + ((i % 5) - 2) * 0.15;
      this.scene.add(fig.root);
      this.crowd.push({ fig, dog: null, kind, x, z, vx: 0, vz: 0, phase: i * 1.3, delay: 0 });
    }
    // The SUV with the family inside, and its headlights.
    const suv = new THREE.Group();
    const drive = vehicleRig('rig', opts.paint, this.mat, this.glass());
    suv.add(...drive.meshes, drive.rig.group);
    this.suvRig = drive.rig;
    const seats = seatFamily(suv, this.mat);
    seats.survivors.forEach((s, i) => (s.visible = i < opts.crew));
    const head = new THREE.SpotLight('#fff1c8', 220, 60, 0.45, 0.5, 1.2);
    head.position.set(0, 1, -2.4);
    head.target.position.set(0, 0, -20);
    suv.add(head, head.target);
    const dome = new THREE.PointLight('#ffe2b0', 2.2, 2.6, 1.6);
    dome.position.set(0, 1.55, -0.1);
    suv.add(dome);
    suv.position.set(1.8, 0, gates ? gz + 10 : 40);
    this.scene.add(suv);
    this.suv = suv;
    if (gates) {
      // Everyone rides in. Once the SUV has stopped inside the wire they climb out of their own
      // doors and walk on up the lane: nobody walks through the car, the gate or a tent.
      this.seated = seats.all;
      const crew = opts.everyone ? Math.max(0, Math.min(3, opts.crew)) : 0;
      seats.survivors.forEach((s, i) => (s.visible = i < Math.min(3, opts.crew)));
      const sx = 1.8;
      const stopZ = gz - 11;
      // Door positions, beside the car (it faces -z): right side Raj and Lara, left side Tanvi.
      const out: Array<{ look: Look; x: number; z: number; delay: number; hold?: number }> = [
        { look: LOOKS.raj, x: sx + 1.35, z: stopZ - 0.3, delay: 14.6 },
        { look: LOOKS.tanvi, x: sx - 1.35, z: stopZ - 0.3, delay: 14.8 },
        { look: LOOKS.lara, x: sx + 1.3, z: stopZ + 0.9, delay: 15.2 },
      ];
      const spots = [
        [sx - 1.35, stopZ + 0.9],
        [sx - 1.45, stopZ + 1.8],
        [sx + 1.45, stopZ + 1.8],
      ] as const;
      for (let i = 0; i < crew; i++) {
        out.push({ look: LOOKS[SURVIVOR_LOOKS[[0, 1, 3][i]!]!], x: spots[i]![0], z: spots[i]![1], delay: 15.5 + i * 0.5 });
      }
      out.forEach(({ look, x, z, delay }, i) => {
        const fam = i < 3;
        const fig = new Figure({ ...look, rightArm: true, wear: fam ? 1 : 0.6 }, this.mat);
        fig.setExpression(fam ? 'warm' : 'neutral');
        fig.root.position.set(x, 0, z);
        fig.root.visible = false;
        this.scene.add(fig.root);
        this.walkers.push({ fig, dog: null, x, z, vx: 0, vz: -1.25, phase: i, delay, stopZ: gz - 18 - (i % 3) * 0.8 });
      });
      const dog = new Dog(this.mat);
      dog.root.visible = false;
      this.scene.add(dog.root);
      this.walkers.push({ fig: null, dog, x: sx + 1.4, z: stopZ + 1.6, vx: 0, vz: -1.5, phase: 0, delay: 15.3, stopZ: gz - 18.6 });
    }
  }

  /** Advances and draws one frame. Returns false when the scene has ended. */
  draw(dt: number): boolean {
    if (!this.active) return false;
    this.t += dt;
    crowdClock.value = this.t;
    const t = this.t;
    if (this.kind === 'prologue') this.stepPrologue(t);
    else if (this.kind === 'menu') this.stepMenu(t);
    else if (this.kind === 'epilogue') this.stepEpilogue(t);
    else if (this.kind === 'opening') this.stepOpening(t);
    else if (this.kind === 'announce') this.stepAnnounce(t);
    else if (this.kind === 'escape') this.stepEscape(t);
    else this.stepCamp(t, dt);
    // The SUV's wheels roll with the ground it covers (nose to -z, so forward is the way it faces).
    if (this.suv && this.suvRig && dt > 0) {
      const p = this.suv.position;
      const prev = this.suvPrev ?? { x: p.x, z: p.z };
      const fwd = -(Math.sin(this.suv.rotation.y) * (p.x - prev.x) + Math.cos(this.suv.rotation.y) * (p.z - prev.z));
      this.suvPrev = { x: p.x, z: p.z };
      const v = Math.max(-40, Math.min(40, fwd / dt));
      this.suvRig.update(dt, v, this.suv.rotation.y, { lift: this.suv.position.y, pitch: 0, roll: 0 });
      this.carSpeed += (v - this.carSpeed) * Math.min(1, dt * 4);
      if (Math.abs(v) > 0.3) this.carMoved = t;
    }
    // Walkers: shuffle (the infected) or walk (the family).
    for (const w of this.walkers) {
      if (t < w.delay) continue;
      if (w.fig) w.fig.root.visible = true;
      if (w.dog) w.dog.root.visible = true;
      const halted = w.stopZ !== undefined && w.z <= w.stopZ;
      // The step follows the ground covered: a slow shuffler takes shorter, slower steps instead of
      // a full stride that slides its feet back like a treadmill.
      const pace = halted ? 0 : Math.min(1, Math.hypot(w.vx, w.vz) / (w.kind === 'runner' ? 2.4 : w.kind ? 1 : 1.25));
      if (!halted) {
        w.x += w.vx * dt;
        w.z += w.vz * dt;
        w.phase += dt * (w.kind === 'runner' ? 9 : 5.5) * Math.sqrt(pace);
      }
      if (w.fig) {
        w.fig.root.position.set(w.x, w.y ?? 0, w.z);
        w.fig.root.rotation.y = Math.atan2(w.vx, w.vz);
        // A stopped zombie stands and sways; it doesn't keep stepping on the spot.
        if (w.kind) zombiePose(w.fig, w.kind, w.phase, t, { lunge: 0, stagger: 0, windup: 1, move: Math.sqrt(pace) });
        else w.fig.pose({ phase: w.phase, stride: Math.sqrt(pace), time: t });
        if (w.hold) {
          // Arms held out to the side, swinging only a little, hand in hand.
          const out = w.hold === 2 ? 0.55 : 0.32;
          const swing = Math.sin(w.phase) * 0.12;
          if (w.hold === -1 || w.hold === 2) w.fig.armL.rotation.set(-0.15 + swing, 0, -out);
          if (w.hold === 1 || w.hold === 2) w.fig.armR.rotation.set(-0.15 - swing, 0, out);
        }
      }
      if (w.dog) {
        w.dog.root.position.set(w.x, 0, w.z);
        w.dog.root.rotation.y = Math.atan2(w.vx, w.vz);
        w.dog.pose(w.phase * 1.6, halted ? 0 : 1, t, 0);
      }
    }
    for (const w of this.crowd) {
      if (!w.fig) continue;
      // These stand in one place: sway and reach, feet planted. A walking stride here pedals the
      // legs round while the body goes nowhere.
      w.phase += dt * 3;
      zombiePose(w.fig, w.kind ?? 'walker', w.phase, t, { lunge: 0, stagger: 0, windup: 1, move: 0 });
      w.fig.root.position.set(w.x, 0, w.z);
    }
    if (this.warmNext) {
      this.warmNext = false;
      warmScene(this.gl, this.scene, this.camera);
    }
    this.gl.render(this.scene, this.camera);
    if (t >= this.len) this.active = false;
    return this.active;
  }

  /**
   * The courtyard of Raj's building: a U of five floors with balconies, neighbours out on them with their
   * phones lit, the watchman on his megaphone by the gate, police lights going past in the street.
   */
  private buildAnnounce(): void {
    this.len = 16;
    this.captions = [
      { from: 0.4, to: 4.8, text: 'Watchman Shinde, on the megaphone: “Everybody stay inside! Lock your doors!”' },
      { from: 5.0, to: 8.6, text: 'Society group, 2:58 am. B-204: “Desai aunty bit my husband. No ambulance is coming.”' },
      { from: 8.8, to: 12.0, text: 'Secretary: “Police say leave the city. The lift is not working. Use the stairs.”' },
      { from: 12.2, to: 15.8, text: 'On the fourth floor, Raj looks down at the gate. Something is coming through it.' },
    ];
    const b = new GeoBuilder();
    const glow = new GeoBuilder();
    // Courtyard: paving, a garden bed, parked cars and scooters, the gate at the front.
    b.box(60, 0.05, 60, 0, -0.03, -6, '#4a4844');
    for (let x = -10; x <= 10; x += 2) for (let z = -18; z <= 6; z += 2) b.box(1.9, 0.02, 1.9, x, 0.0, z, (x + z) % 4 === 0 ? '#5a5650' : '#56524c');
    b.box(6, 0.4, 2, 0, 0.2, -8, '#5a3f2a');
    for (let i = 0; i < 5; i++) b.blob(0.6, -2.4 + i * 1.2, 0.8, -8, '#3f7a3a', 1.1);
    car(b, -7, -2, '#c0392b', 1, false, 4.2);
    car(b, 7, -4, '#e8e4da', 1, false, 4.2);
    const rng = new Rng(77);
    for (const x of [-4.6, -3.7, -2.8, 4, 4.9]) twoWheeler(b, rng, x, 2, Math.PI + 0.3, 0.1);
    // Compound wall with its coping, and the society gate: name board, lamps, one leaf swung
    // back against the wall (the infected come in through it later).
    for (const s2 of [-1, 1]) {
      b.box(9, 2, 0.3, s2 * 7.5, 1, 7, '#c9c0a8');
      b.box(9.1, 0.1, 0.42, s2 * 7.5, 2.05, 7, '#a89c80');
      for (let q = 0; q < 3; q++) b.box(0.4, 2.1, 0.42, s2 * (4.5 + q * 3), 1.05, 7, '#b8b0a2');
    }
    societyGate(b, glow, 0, 7, 3, -Math.PI / 2 + 0.15);
    this.dressSociety(b, glow);
    // The building: back block and two wings, five floors, balconies with railings.
    const wall = '#d9cbb0';
    const blocks: Array<[number, number, number, number, number]> = [
      // cx, cz, width (x), depth (z), facing: 0 = toward +z, 1 = toward +x, -1 = toward -x
      [0, -20, 22, 6, 0],
      [-12, -10, 6, 16, 1],
      [12, -10, 6, 16, -1],
    ];
    for (const [cx, cz, w, d, face] of blocks) {
      b.box(w, 16, d, cx, 8, cz, wall);
      b.box(w + 0.4, 0.4, d + 0.4, cx, 16.2, cz, '#a89c80');
      for (let f = 0; f < 5; f++) {
        const y = 0.6 + f * 3.1;
        b.box(w + 0.1, 0.18, d + 0.1, cx, y + 2.9, cz, '#c2b498');
        const n = Math.floor((face === 0 ? w : d) / 4.2);
        for (let k = 0; k < n; k++) {
          const off = -((face === 0 ? w : d) / 2) + 2.1 + k * 4.2;
          // Balcony slab and railing out in front of each flat, and the lit window behind it.
          if (face === 0) {
            const x = cx + off;
            const z = cz + d / 2;
            b.box(3.2, 0.2, 1.2, x, y + 0.2, z + 0.6, '#b8ab90');
            // Railing: a top rail and balusters, so the people behind it show through.
            b.box(3.2, 0.06, 0.08, x, y + 1.2, z + 1.18, '#4a4e58');
            b.box(3.2, 0.25, 0.06, x, y + 0.42, z + 1.18, '#9a8e76');
            for (let q = -1.5; q <= 1.5; q += 0.25) b.box(0.03, 0.75, 0.03, x + q, y + 0.82, z + 1.18, '#4a4e58');
            if ((f * 5 + k * 3) % 4 !== 0) glow.box(2.2, 1.5, 0.05, x, y + 1.4, z + 0.03, (f + k) % 3 ? '#ffe2a8' : '#cfe8ff');
          } else {
            const z = cz + off;
            const x = cx + (face * w) / 2;
            b.box(1.2, 0.2, 3.2, x + face * 0.6, y + 0.2, z, '#b8ab90');
            b.box(0.08, 0.06, 3.2, x + face * 1.18, y + 1.2, z, '#4a4e58');
            b.box(0.06, 0.25, 3.2, x + face * 1.18, y + 0.42, z, '#9a8e76');
            for (let q = -1.5; q <= 1.5; q += 0.25) b.box(0.03, 0.75, 0.03, x + face * 1.18, y + 0.82, z + q, '#4a4e58');
            if ((f * 3 + k * 5) % 4 !== 1) glow.box(0.05, 1.5, 2.2, x + face * 0.03, y + 1.4, z, (f + k) % 3 ? '#ffe2a8' : '#cfe8ff');
          }
        }
      }
    }
    // Water tanks on the roof.
    for (const x of [-6, 6]) b.cylinder(1.1, 2, x, 17.4, -20, '#2a2c30', 10);
    this.dressBalconies(b, blocks);
    this.add(b);
    this.add(glow, true);
    // Neighbours out on the balconies, some leaning on the railing, phones glowing.
    const looks: Look[] = [LOOKS.auntie, LOOKS.student, LOOKS.guard, LOOKS.rider].map((l) => ({ ...(l as Look), rightArm: true }));
    // Each stands on a real balcony: the back block's balconies are centred at x = -8.9, -4.7, -0.5,
    // 3.7 and 7.9 (z -16.4); the wings' at z = -15.9, -11.7 and -7.5 (x -8.4 and 8.4). Floor f's
    // slab top is at 0.9 + f * 3.1.
    const fl = (f: number): number => 0.6 + f * 3.1;
    const spots: Array<[number, number, number, number]> = [
      [-4.7, fl(1), -16.5, 0], [3.7, fl(2), -16.5, 0], [7.9, fl(0), -16.5, 0], [-8.9, fl(3), -16.5, 0],
      [-8.5, fl(2), -11.7, Math.PI / 2], [-8.5, fl(1), -7.5, Math.PI / 2], [8.5, fl(3), -7.5, -Math.PI / 2], [8.5, fl(0), -11.7, -Math.PI / 2],
    ];
    spots.forEach(([x, y, z, ry], i) => {
      const fig = new Figure(looks[i % looks.length]!, this.mat, this.glowMat);
      fig.root.position.set(x, y + 0.3, z);
      fig.root.rotation.y = ry;
      fig.root.scale.setScalar(0.95);
      this.scene.add(fig.root);
      this.neighbours.push({ fig, phase: i * 1.7 });
      const phone = new THREE.PointLight('#9fc0ff', 3, 3, 1.5);
      phone.position.set(x, y + 1.7, z + 0.4);
      this.scene.add(phone);
    });
    // The family on their fourth-floor balcony.
    const fam: Look[] = [{ ...(LOOKS.raj as Look), rightArm: true }, LOOKS.tanvi as Look, LOOKS.lara as Look];
    fam.forEach((l, i) => {
      const fig = new Figure(l, this.mat, this.glowMat);
      fig.setExpression(i === 2 ? 'afraid' : 'tense');
      // On their own balcony (the one at x = -0.5), at the railing.
      fig.root.position.set(-0.5 + (i - 1) * 0.85, 0.6 + 3 * 3.1 + 0.3, -16.3 + (i === 2 ? 0.25 : 0));
      this.scene.add(fig.root);
      this.family.push(fig);
    });
    // The watchman by the gate with his megaphone, his torch on the ground.
    const w = new Figure({ ...(LOOKS.guard as Look), rightArm: true }, this.mat, this.glowMat);
    // Turned up towards the far wing, so the camera sees his face past the megaphone.
    w.root.position.set(0.5, 0, 3.5);
    w.root.rotation.y = Math.PI - 0.6;
    this.scene.add(w.root);
    this.watchman = w;
    const mega = new GeoBuilder();
    // In his right hand, the horn pointing out along the raised forearm.
    mega.add(new THREE.CylinderGeometry(0.06, 0.2, 0.42, 14), '#d8d2c4', 0, -0.53, 0.04);
    mega.add(new THREE.CylinderGeometry(0.17, 0.17, 0.01, 14), '#9a9c98', 0, -0.745, 0.04);
    mega.add(new THREE.TorusGeometry(0.2, 0.018, 6, 16).rotateX(Math.PI / 2), '#c0392b', 0, -0.74, 0.04);
    mega.add(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 10), '#3a3c42', 0, -0.28, 0.04);
    mega.box(0.04, 0.05, 0.16, 0, -0.3, 0.12, '#2a2a2a');
    const megaMesh = new THREE.Mesh(mega.build(), this.mat);
    w.foreR.add(megaMesh);
    w.setGrip('R', 1);
    // Someone stumbling in at the gate.
    const z = new Figure(zombieLook('walker', 5), this.mat, this.glowMat);
    this.scene.add(z.root);
    this.walkers.push({ fig: z, dog: null, kind: 'walker', x: 2.2, z: 11, vx: -0.05, vz: -0.55, phase: 0, delay: 9 });
    z.root.visible = false;
    // Police lights going past in the street beyond the wall, and the courtyard lamps.
    for (const [x, col] of [[-6, '#ff3a2a'], [6, '#3a6aff']] as Array<[number, string]>) {
      const p = new THREE.PointLight(col, 80, 30, 1.4);
      p.position.set(x, 3, 12);
      this.scene.add(p);
      this.sirens.push(p);
    }
    for (const [x, z2] of [[-8, -6], [8, -14], [0, 2]] as Array<[number, number]>) {
      const p = new THREE.PointLight('#ffb36b', 16, 14, 1.6);
      p.position.set(x, 4, z2);
      this.scene.add(p);
    }
  }

  /**
   * The courtyard's everyday things: the watchman's cabin by the gate, the notice board, bins,
   * pots along the wall, the tulsi planter, more cars and cycles, and the lit stair entrance with
   * its letter boxes. All in the set's own builders (no extra draw calls).
   */
  private dressSociety(b: GeoBuilder, glow: GeoBuilder): void {
    const rng = new Rng(4041);
    watchCabin(b, glow, -5.2, 5.9, -1);
    noticeBoard(b, rng, 6.4, 6.7, Math.PI);
    bins(b, 4.0, 6.3);
    for (const x of [-10.5, -9.6, -8.7, 8.6, 9.5, 10.4]) pot(b, rng, x, 0, 6.4, rng.chance(0.4));
    tulsi(b, -4.6, -8);
    car(b, -7, -12, '#2e6fb7', 1, false, 4.0);
    car(b, 7, -12.5, '#8a8f96', -1, false, 4.2);
    for (const [x, col] of [[-6.2, '#c0392b'], [-5.5, '#2e3a4a'], [-4.8, '#2f8a6a']] as Array<[number, string]>) bicycle(b, x, -14.6, Math.PI / 2 + 0.15, col);
    // The stair entrance in the back block: a dark doorway, a bulb over it, letter boxes beside.
    b.box(1.0, 2.2, 0.1, 1.6, 1.1, -16.97, '#1a1c22');
    b.box(1.2, 0.12, 0.5, 1.6, 2.35, -16.75, '#8a8274');
    glow.blob(0.1, 1.6, 2.2, -16.6, '#ffe2a8');
    for (let r = 0; r < 3; r++) for (let c2 = 0; c2 < 4; c2++) b.box(0.18, 0.14, 0.06, 2.45 + c2 * 0.2, 1.1 + r * 0.17, -16.95, r % 2 ? '#3a5a6a' : '#4a4e58');
    // A lamp post in the courtyard, and the electric meter box on the wing.
    b.cylinder(0.06, 4, -9.2, 2, -4, '#3a3c42', 6);
    b.box(0.7, 0.08, 0.12, -8.9, 4, -4, '#3a3c42');
    glow.box(0.3, 0.08, 0.16, -8.65, 3.94, -4, '#ffe2a8');
    b.box(0.9, 1.2, 0.3, -8.85, 1.4, -1.0, '#6a6e72');
    // Parking bays painted on the paving, and rainwater pooled where the paving dips.
    for (const [x, z2] of [[-7, -2], [7, -4], [-7, -12], [7, -12.5]] as Array<[number, number]>) {
      for (const s2 of [-1.25, 1.25]) b.box(0.08, 0.012, 4.8, x + s2, 0.03, z2, '#cfcac0');
    }
    for (const [x, z2, r] of [[2.6, -1.5, 1.1], [-2.2, 3.2, 0.8], [4.8, -9, 0.9]] as Array<[number, number, number]>) b.ellipsoid(r, 0.006, r * 0.6, x, 0.03, z2, '#3e4450', 12, 0, r, 0);
    // The street outside the gate: the road, the far footpath, a lamp, and the buildings opposite
    // with a few windows lit.
    b.box(60, 0.02, 7, 0, 0.0, 11.5, '#2a2b30');
    for (let x = -26; x <= 26; x += 4) b.box(1.8, 0.02, 0.12, x, 0.015, 11.5, '#cfcac0');
    b.box(60, 0.18, 2, 0, 0.09, 16, '#6a6660');
    for (let x = -29; x <= 29; x += 1) b.box(1, 0.2, 0.12, x + 0.5, 0.1, 15, x % 2 ? '#d8c840' : '#2a2a2a');
    const across = new Rng(808);
    for (let x = -26; x < 26; ) {
      const w = across.range(5, 9);
      const h = across.range(7, 15);
      b.box(w - 0.3, h, 5, x + w / 2, h / 2, 20, ['#8a7a64', '#6a7a8a', '#9a8a7a', '#7a6a6a'][Math.floor(across.next() * 4)]!);
      for (let fy = 2; fy < h - 1; fy += 3) for (let wx2 = x + 1; wx2 < x + w - 1; wx2 += 2) if (across.chance(0.3)) glow.box(0.9, 1.1, 0.05, wx2 + 0.4, fy, 17.48, across.chance(0.6) ? '#ffe2a8' : '#cfe8ff');
      x += w;
    }
    b.cylinder(0.07, 6, -7, 3, 16.2, '#3a3c42', 6);
    b.box(0.12, 0.1, 1.4, -7, 6, 15.6, '#3a3c42');
    glow.box(0.3, 0.08, 0.5, -7, 5.95, 15.1, '#ffd9a0');
  }

  /**
   * Life on the balconies: AC units and drain pipes in the gaps, washing on lines at the back of
   * some balconies, pots at the railings, a dish here and there. Same pattern every time.
   */
  private dressBalconies(b: GeoBuilder, blocks: Array<[number, number, number, number, number]>): void {
    const rng = new Rng(7311);
    for (const [cx, cz, w, d, face] of blocks) {
      const f: Facing = face === 0 ? '+z' : face === 1 ? '+x' : '-x';
      const wx = face === 0 ? cx : cx + (face * w) / 2;
      const wz = face === 0 ? cz + d / 2 : cz;
      const span = face === 0 ? w : d;
      const n = Math.floor(span / 4.2);
      // Along the wall: '+z' runs with x, '+x' against z, '-x' with z.
      const along = (off: number): number => (face === 0 ? cx + off - wx : face === 1 ? -(cz + off - wz) : cz + off - wz);
      for (let k = 0; k <= n; k++) {
        const off = -span / 2 + 2.1 + k * 4.2 - 2.1;
        if (k % 2 === 0) drainPipe(b, f, wx, wz, along(off), 0, 16);
      }
      for (let fl = 0; fl < 5; fl++) {
        const y = 0.6 + fl * 3.1;
        for (let k = 0; k < n; k++) {
          const off = -span / 2 + 2.1 + k * 4.2;
          const a = along(off);
          if (k < n - 1 && rng.chance(0.55)) acUnit(b, f, wx, wz, a + (face === 1 ? -2.1 : 2.1), y + 2.1);
          if (rng.chance(0.12)) dish(b, f, wx, wz, a + (face === 1 ? 1.7 : -1.7), y + 2.5);
          // Washing at the back of the balcony, clear of anyone standing at the railing.
          if (rng.chance(0.45)) {
            if (face === 0) laundry(b, rng, cx + off - 1.4, wz + 0.25, y + 2.5, 2.8, true);
            else laundry(b, rng, wx + face * 0.25, cz + off - 1.4, y + 2.5, 2.8, false);
          }
          if (!GeoBuilder.lowDetail && rng.chance(0.6)) {
            for (const s2 of [-1.35, 1.35]) {
              if (rng.chance(0.5)) continue;
              const px = face === 0 ? cx + off + s2 : wx + face * 0.95;
              const pz = face === 0 ? wz + 0.95 : cz + off + s2;
              pot(b, rng, px, y + 0.3, pz);
            }
          }
        }
      }
    }
  }

  /** The stilt parking at night: the SUV starts, its headlights find the infected, and it breaks out through the barrier. */
  private buildEscape(paint: string | undefined): void {
    this.len = 12.5;
    this.captions = [
      { from: 0.3, to: 2.6, text: 'Tanvi turns the dead Colonel’s key. The army SUV coughs once…' },
      { from: 2.8, to: 6.0, text: '…then roars. The headlights flood the parking.' },
      { from: 7.0, to: 12.3, text: 'Raj puts his foot down. The barrier folds under the armoured bumper.' },
    ];
    const b = new GeoBuilder();
    // Concrete floor, bay lines, pillars, parked cars, the low ceiling and the gate at the end.
    b.box(40, 0.05, 90, 0, -0.03, -20, '#5e5c58');
    for (let z = 10; z > -30; z -= 5) for (const x of [-6, 6]) b.box(0.1, 0.01, 4, x, 0.01, z, '#e8e4d8');
    for (const z of [6, -4, -14]) for (const x of [-4.5, 4.5]) {
      b.box(0.8, 3.2, 0.8, x, 1.6, z, '#8a8e96');
      b.box(0.82, 0.5, 0.82, x, 0.25, z, '#f2c230');
    }
    for (const [x, z, col] of [[-7.5, 8, '#c0392b'], [-7.5, -2, '#e8e4d8'], [7.5, -9, '#2c6fb0'], [7.5, 3, '#3d3f44']] as Array<[number, number, string]>) car(b, x, z, col, 1, false, 4.2);
    const rng = new Rng(31);
    for (let i = 0; i < 4; i++) twoWheeler(b, rng, -3.4, -8 + i * 0.8, Math.PI / 2, 0.1);
    // The low ceiling with its beams, ending at the exit; side and back walls.
    b.box(24, 0.3, 44, 0, 3.55, -2, '#4a4a48');
    for (let z = 18; z > -24; z -= 5) b.box(24, 0.35, 0.4, 0, 3.25, z, '#5a5a58');
    for (const sx of [-1, 1]) b.box(0.3, 3.4, 44, sx * 11.5, 1.7, -2, '#8a8e96');
    b.box(24, 3.4, 0.3, 0, 1.7, 20, '#8a8e96');
    // The exit: walls either side of a 4 m opening, a header over it with a lit EXIT sign, the
    // guard's cabin and the boom's post.
    for (const sx of [-1, 1]) b.box(9.5, 3.4, 0.3, sx * 6.75, 1.7, -24, '#9a948a');
    b.box(4, 0.45, 0.3, 0, 3.17, -24, '#9a948a');
    for (let k = 0; k < 6; k++) b.box(0.66, 0.2, 0.32, -1.65 + k * 0.66, 2.85, -24, k % 2 ? '#1c1c1e' : '#e8c020');
    b.box(1.6, 2.3, 1.6, -3.6, 1.15, -22.6, '#c8c0a8');
    b.box(1.62, 0.7, 1.62, -3.6, 1.6, -22.6, '#5a7a8a');
    b.box(0.4, 1.1, 0.4, -2.2, 0.55, -24, '#e8c020');
    // The street beyond the gate, lit by a lamp.
    b.box(40, 0.04, 20, 0, -0.02, -36, '#2e2f33');
    this.add(b);
    const glow = new GeoBuilder();
    for (const z of [8, -2, -12]) glow.box(1.4, 0.06, 0.12, 0, 3.06, z, '#e8f0ff');
    glow.box(0.9, 0.3, 0.05, 0, 3.17, -23.82, '#3ad06a');
    this.add(glow, true);
    // The boom: pivots at its post.
    const boom = new THREE.Group();
    const bb = new GeoBuilder();
    for (let i = 0; i < 6; i++) bb.box(0.66, 0.1, 0.1, 0.33 + i * 0.66, 0, 0, i % 2 ? '#c8281f' : '#f4f0e6');
    boom.add(new THREE.Mesh(bb.build(), this.mat));
    boom.position.set(-2.2, 1.0, -24);
    this.scene.add(boom);
    this.boom = boom;
    // The SUV, family inside (Sheru is not with them yet).
    const suv = new THREE.Group();
    const drive = vehicleRig('rig', paint, this.mat, this.glass());
    suv.add(...drive.meshes, drive.rig.group);
    this.suvRig = drive.rig;
    seatFamily(suv, this.mat);
    suv.children[suv.children.length - 1]!.visible = false;
    for (const sx of [-0.62, 0.62]) {
      const head = new THREE.SpotLight('#fff1c8', 0, 40, 0.42, 0.45, 1.2);
      head.position.set(sx, 0.9, -2.3);
      head.target.position.set(sx * 2, 0, -18);
      suv.add(head, head.target);
      this.heads.push(head);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.04), new THREE.MeshBasicMaterial({ color: '#2a2a2e' }));
      lens.position.set(sx, 0.85, -2.32);
      suv.add(lens);
      this.lenses.push(lens);
    }
    // The dome light in the cab, so the faces show through the windscreen.
    const dome = new THREE.PointLight('#ffe2b0', 2.2, 2.6, 1.6);
    dome.position.set(0, 1.55, -0.1);
    suv.add(dome);
    suv.position.set(0, 0, 10);
    this.scene.add(suv);
    this.suv = suv;
    // The infected, caught in the light between the SUV and the gate.
    for (const [x, z, k, v] of [[-1.6, -6, 'walker', 2], [1.4, -10, 'runner', 4], [-0.4, -16, 'walker', 6]] as Array<[number, number, ZombieKind, number]>) {
      const fig = new Figure(zombieLook(k, v), this.mat, this.glowMat);
      this.scene.add(fig.root);
      this.walkers.push({ fig, dog: null, kind: k, x, z, vx: -x * 0.05, vz: 0.6, phase: v, delay: 0 });
    }
    // Dim tubes, flickering.
    for (const z of [8, -2, -12]) {
      const p = new THREE.PointLight('#dfe6ff', 6, 12, 1.6);
      p.position.set(0, 3, z);
      this.scene.add(p);
      this.sirens.push(p);
    }
    // A work lamp by the bay, so the SUV reads before its headlights come on.
    const fill = new THREE.PointLight('#ffd9a0', 14, 10, 1.4);
    fill.position.set(2.6, 2.6, 6.2);
    this.scene.add(fill);
    const lamp = new THREE.PointLight('#ffb36b', 20, 20, 1.6);
    lamp.position.set(4, 5, -34);
    this.scene.add(lamp);
  }

  private stepEscape(t: number): void {
    const c = this.camera;
    const suv = this.suv!;
    // Engine catches at 1.6 s: the headlights snap on.
    const on = t > 1.6;
    for (const h of this.heads) h.intensity = on ? 260 : 0;
    for (const l of this.lenses) (l.material as THREE.MeshBasicMaterial).color.set(on ? '#fff6d8' : '#2a2a2e');
    // A shudder on the start, then it rolls out and speeds up toward the gate.
    const go = Math.max(0, t - 3.2);
    suv.position.z = 10 - go * go * 0.9;
    suv.position.y = t > 1.4 && t < 2.6 ? Math.sin(t * 60) * 0.02 : 0;
    // The infected the SUV reaches are thrown aside.
    for (const w of this.walkers) {
      if (!w.fig) continue;
      if (suv.position.z - 2.4 < w.z && w.vz > 0) {
        w.vx = w.x < 0 ? -6 : 6;
        w.vz = -3;
        w.fig.root.rotation.z = w.x < 0 ? 1.2 : -1.2;
      }
    }
    // The barrier: when the bumper hits it, the arm snaps round on its post and droops, bent.
    if (this.boom && suv.position.z - 2.6 < -24) {
      this.boom.rotation.y = Math.max(-1.75, this.boom.rotation.y - 0.35);
      this.boom.rotation.z = Math.max(-0.35, this.boom.rotation.z - 0.06);
    }
    this.sirens.forEach((p, i) => (p.intensity = i === 1 && Math.sin(t * 23) > 0.4 ? 1 : 6));
    if (t < 1.9) {
      // Through the windscreen, close on the two of them in the front as the key turns.
      c.position.set(0.15 + Math.sin(t * 0.8) * 0.04, 1.42, 10 - 3.3 + t * 0.12);
      c.lookAt(0.05, 1.18, 10 - 0.2);
    } else if (t < 3.2) {
      // Low, at the front bumper, looking up at the windscreen.
      c.position.set(1.6, 0.7, 4.6);
      c.lookAt(0, 1.3, 10);
    } else if (t < 7.5) {
      // Ahead of it, backing away as it comes.
      const k = ease((t - 3.2) / 4.3);
      c.position.set(lerp(1.6, 3.5, k), lerp(0.9, 1.6, k), suv.position.z - lerp(6, 9, k));
      c.lookAt(suv.position.x, 1, suv.position.z);
    } else {
      // Out on the street beside the exit, looking back in at the boom as the SUV comes through.
      c.position.set(4.6, 1.3, -31.5);
      c.lookAt(-0.6, 1.1, Math.min(-18, Math.max(-40, suv.position.z + 3)));
    }
  }

  private stepAnnounce(t: number): void {
    const c = this.camera;
    // 0-5 s: low on the watchman shouting. 5-11 s: crane up across the balconies. 11-16 s: onto the family.
    if (t < 5) {
      const k = ease(t / 5);
      c.position.set(lerp(-2.5, -1.5, k), lerp(1.4, 2.2, k), lerp(-0.5, 0.5, k));
      c.lookAt(0.5, 1.6, 3.5);
    } else if (t < 11) {
      const k = ease((t - 5) / 6);
      c.position.set(lerp(-1.5, 6, k), lerp(2.2, 7, k), lerp(0.5, 4, k));
      c.lookAt(lerp(0, -2, k), lerp(4, 9, k), lerp(-12, -16, k));
    } else {
      const k = ease((t - 11) / 5);
      // Over the family's shoulders, down at the gate.
      c.position.set(lerp(6, -2.4, k), lerp(7, 12.7, k), lerp(4, -16.75, k));
      c.lookAt(lerp(-2, 1.5, k), lerp(9, 0.6, k), lerp(-16, 7.5, k));
    }
    // The watchman shouts: arm up, a little bounce.
    const w = this.watchman;
    if (w) {
      w.pose({ phase: 0, stride: 0, time: t });
      // The megaphone up at his mouth, turned a little across his body.
      w.armR.rotation.set(-1.55 + Math.sin(t * 6) * 0.06, 0, 0.12);
      w.foreR.rotation.x = -0.15;
      w.torso.rotation.x = Math.sin(t * 6) * 0.04;
    }
    for (const n of this.neighbours) {
      n.fig.pose({ phase: 0, stride: 0, time: t + n.phase });
      // Phone up to the face, the other hand on the railing.
      n.fig.armR.rotation.set(-2.2, 0, -0.3);
      n.fig.head.rotation.x = 0.25 + Math.sin(t * 0.7 + n.phase) * 0.1;
    }
    this.family.forEach((f, i) => {
      f.pose({ phase: 0, stride: 0, time: t + i });
      // They lean over the railing to look down at the gate.
      f.torso.rotation.x = t > 12 ? -0.25 : 0;
      if (i === 2) f.armR.rotation.set(-1.2, 0, 0); // Lara points.
    });
    this.sirens.forEach((p, i) => {
      p.intensity = Math.sin(t * 8 + i * Math.PI) > 0 ? 80 : 4;
      p.position.x = ((t * 6 + i * 14) % 40) - 20;
    });
  }

  private stepOpening(t: number): void {
    const c = this.camera;
    const bx = ROAD_W / 2 + 9;
    const bz = -40;
    // 0-9 s: drop out of the sky over the city. 9-16 s: down at the street behind the walker.
    // 16-24 s: rise up the face of the building to Raj's window.
    if (t < 9) {
      const k = ease(t / 9);
      // Straight down the line of the street, so the drop never passes through a building.
      c.position.set(lerp(-1.5, -1.2, k), lerp(90, 14, k), lerp(80, 14, k));
      c.lookAt(lerp(0, 1, k), 0, lerp(-50, -20, k));
    } else if (t < 16) {
      const k = ease((t - 9) / 7);
      const w = this.walkers[0]!;
      c.position.set(lerp(-1.2, -2.4, k), lerp(14, 2.2, k), lerp(14, w.z + 7, k));
      c.lookAt(w.x + 1, 1.4, w.z - 6);
    } else {
      // Up the face of the building from across the road (never further out than the far kerb),
      // then a slow push towards Raj's lit window while the alerts come in.
      const k = ease((t - 16) / 7);
      const hold = Math.max(0, t - 23) / 8;
      c.position.set(bx - 6 - lerp(12, 9.5, k) + hold * 1.6, lerp(4, 11.4, k), bz - 1.5 + lerp(10, 2, k) - hold * 0.4);
      c.lookAt(bx - 6, lerp(6, 11.2, k), bz - 1.5);
    }
    for (const w of this.windows) {
      const on = t > (w.userData.on as number);
      const m = w.material as THREE.MeshBasicMaterial;
      // Phone glow: a cold blue flicker as the alert goes off.
      // Raj's room: the bedside lamp comes on behind him, warm, steady.
      if (w.userData.raj) m.color.set(on ? '#ffd9a0' : '#232838');
      else m.color.set(on ? (Math.sin(t * 9 + w.position.y) > -0.2 ? '#cfe8ff' : '#7fa0d8') : '#232838');
    }
    this.sirens.forEach((p, i) => (p.intensity = Math.sin(t * 9 + i * Math.PI) > 0 ? 60 : 4));
    this.stepRain(t);
    if (this.patrol) {
      // Races up the far lane from 8.5 s and is gone past the camera by about 13 s.
      const k = Math.max(0, t - 8.5);
      this.patrol.car.position.z = -160 + k * 26;
      this.patrol.car.visible = t > 8.5 && this.patrol.car.position.z < 60;
      const on = Math.sin(t * 14) > 0;
      this.patrol.red.intensity = on ? 40 : 0;
      this.patrol.blue.intensity = on ? 0 : 40;
    }
  }

  private stepCamp(t: number, dt: number): void {
    const c = this.camera;
    const gz = -70;
    const suv = this.suv!;
    if (this.mastBeam) this.mastBeam.rotation.y = t * 0.75;
    if (this.kind === 'arrival') {
      // The SUV rolls up the road and stops short of the crowd; the camera cranes up over it.
      const k = Math.min(1, t / 9);
      suv.position.z = lerp(40, gz + 16, ease(k));
      // Follow the SUV in, then crane up and back: one continuous move with no cut.
      const fx = suv.position.x + 3;
      const fz = suv.position.z + 9;
      const q = ease(Math.max(0, Math.min(1, (t - 7.5) / 8.5)));
      if (t > 3.6 && t < 6.6) {
        // Their faces through the windscreen as the camp comes into sight ahead of them.
        c.position.set(suv.position.x + 0.2, 1.45, suv.position.z - 3.4);
        c.lookAt(suv.position.x + 0.05, 1.2, suv.position.z - 0.2);
      } else {
        c.position.set(lerp(fx, -10, q), lerp(3, 22, q), lerp(fz, gz + 40, q));
        c.lookAt(lerp(suv.position.x, -4, q), lerp(1.2, 4, q), lerp(suv.position.z - 12, gz, q));
      }
      if (this.torch) this.torch.visible = Math.floor(t * 3) % 3 !== 0;
      return;
    }
    // Gates: power on at 1.5 s, the crowd scatters, the gate slides open, everyone walks in.
    const power = t > 1.5;
    for (const f of this.floods) f.intensity = power ? Math.min(900, (t - 1.5) * 1800) : 0;
    for (const g of this.floodGlow) (g.material as THREE.MeshBasicMaterial).color.set(power ? '#f4f8ff' : '#2a2a2e');
    if (this.torch) this.torch.visible = !power;
    if (power) {
      // The light drives them off into the dark.
      for (const w of this.crowd) {
        const away = w.x >= 0 ? 1 : -1;
        w.x += away * dt * (2.2 + (w.phase % 1));
        w.z += dt * 0.8;
        if (w.fig) {
          w.fig.root.rotation.y = away * Math.PI / 2;
          if (Math.abs(w.x) > 36) w.fig.root.visible = false;
        }
      }
    }
    // The gate rolls open (6.5 to 9.5 s). With everyone aboard it stays open until they are all out
    // and walking; with the family alone it slams shut as soon as the SUV is through.
    const open = t > 6.5 ? Math.min(1, (t - 6.5) / 3) : 0;
    const shutAt = this.everyone ? 19.5 : 12.4;
    const shut = t > shutAt ? Math.min(1, (t - shutAt) / (this.everyone ? 2.5 : 1.2)) : 0;
    const gap = ease(open) * (1 - ease(shut)) * 4.3;
    if (this.gateL) this.gateL.position.x = -2.1 - gap;
    if (this.gateR) this.gateR.position.x = 2.1 + gap;
    // The SUV pulls through (9.5 to 13.5 s) and stops in the lane, clear of the gate and the tents.
    const drive = ease(Math.max(0, Math.min(1, (t - 9.5) / 4)));
    suv.position.z = lerp(gz + 10, gz - 11, drive);
    if (t > 14.5) for (const p of this.seated) p.visible = false;
    if (t > 2.2 && t < 5.6) {
      // The floodlights wash over their faces through the windscreen; a slow push in.
      const k = ease((t - 2.2) / 3.4);
      c.position.set(suv.position.x + 0.25 - k * 0.1, 1.44, suv.position.z - 3.5 + k * 0.4);
      c.lookAt(suv.position.x + 0.05, 1.2, suv.position.z - 0.2);
    } else if (t < 7) {
      c.position.set(-6, 3, gz + 22);
      c.lookAt(0, 3, gz);
    } else {
      const q = ease(Math.min(1, (t - 7) / 14));
      c.position.set(lerp(-6, -2.5, q), lerp(3, 15, q), lerp(gz + 22, gz + 7, q));
      c.lookAt(lerp(0, 1.5, q), lerp(3, 0.5, q), lerp(gz, gz - 16, q));
    }
    // Everyone in: the sky turns to dawn.
    if (this.everyone && t > 14) {
      const k = Math.min(1, (t - 14) / 7);
      this.sky.copy(this.night).lerp(this.dawn, k);
      (this.scene.fog as THREE.Fog).color.copy(this.sky);
    }
  }

  dispose(): void {
    // Free the shader programs too: the menu backdrop otherwise keeps its own set compiled while
    // the game compiles another. A material used again later simply compiles again.
    const mats = new Set<THREE.Material>();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
      if (m.isMesh || (o as THREE.Points).isPoints) for (const mm of Array.isArray(m.material) ? m.material : [m.material]) if (mm) mats.add(mm);
    });
    for (const mm of mats) mm.dispose();
    if (this.rain) {
      this.rain.geometry.dispose();
      (this.rain.material as THREE.Material).dispose();
      this.rain = null;
    }
    for (const w of this.windows) (w.material as THREE.Material).dispose();
    this.windows = [];
    this.wetMat?.dispose();
    this.wetMat = null;
    if (this.snow) {
      this.snow.geometry.dispose();
      (this.snow.material as THREE.Material).dispose();
      this.snow = null;
    }
    this.active = false;
  }
}

function lerp(a: number, b: number, k: number): number {
  return a + (b - a) * k;
}

function ease(k: number): number {
  const x = Math.max(0, Math.min(1, k));
  return x * x * (3 - 2 * x);
}
