import * as THREE from 'three';
import { present, shadowRes, shadowSoft } from './post';
import { clearBend } from './bend';
import { warmScene } from './warm';
import { STORY_ROAD } from '../data/story';
import { buildBlock, CHUNK_M, lastBlockHalos } from './city';
import { HaloLayer, SkyDome, skyFor, StreakLayer } from './atmosphere';
import { StreetLife } from './streetlife';
import { crowdClock, crowdMesh } from './crowd';
import { GeoBuilder } from './geo';
import { mountainRange, rollingField, valueNoise } from './peaks';
import { addSurfaces, Surf } from './surfaces';
import { campTent, car, playerVehicleGeo, twoWheeler, vehicleRig } from './props';
import { acUnit, bicycle, bins, dish, drainPipe, dressFacade, laundry, noticeBoard, pot, societyGate, tulsi, watchCabin, type Facing } from './society';
import type { WheelRig } from './wheels';
import { GlassMaterial } from './finish';
import { LightBeam } from './beam';
import { followShadow, seeStandIns } from './shadows';
import { abandonedCar, barrelFire, barricade, brokenTruck, droppedThings, overturnedCar, saggingWires } from './outbreak';
import { Rng } from '../core/rng';
import { buildPrologueSets, PROLOGUE_CAPTIONS, PROLOGUE_LEN, SET_X, SHOT_AT, type PrologueSets } from './prologue';
import { buildGatewaySet, type GatewaySet } from './gateway';
import { WaterMaterial } from './water';
import { closeUp, crane, custom, DRIFT, LENS, overShoulder, portraitFov, Reel, track, type CamPose, type Shot, type ShotKind } from './shots';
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
  /** The prologue's Gateway of India shot, and the harbour's water. */
  private gw: GatewaySet | null = null;
  private gwWater: WaterMaterial | null = null;
  /** The camp's beacon: a battery lamp turning on the radio mast, seen for the last 200 km. */
  private mastBeam: THREE.Group | null = null;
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
  /** A real sky behind every scene (gradient, moon and stars by night, the sun at dawn), tinted from `sky`. */
  private dome: SkyDome | null = null;
  private readonly domeToward = new THREE.Color('#04050b');
  /** How far overhead deepens from the horizon colour, and how much of the night sky (stars, moon) shows. */
  private domeDeep = 0.72;
  private domeNight = 1;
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
    this.portrait = w < h;
    this.camera.fov = this.portrait ? portraitFov(this.lens) : this.lens;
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
    this.cutAt = -10;
    this.camPrev.set(0, -999, 0);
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
    // The menu backdrop keeps its own hazy rain sky (and stays alive behind every menu, so it
    // carries nothing it doesn't need).
    this.dome = kind === 'menu' ? null : new SkyDome(skyFor('night', this.night));
    this.domeToward.set('#04050b');
    this.domeDeep = 0.72;
    this.domeNight = 1;
    if (this.dome) this.scene.add(this.dome.mesh);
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
    this.setUpShadows();
  }

  /**
   * Shadows in the cut scenes when the game draws them (High graphics): one key light per scene casts,
   * the moon by night and the sun in the epilogue, with a tight box that follows what the camera
   * looks at so the map stays sharp. Merged sets cast and receive; people cast through their
   * low-poly shadow stand-ins (see shadows.ts) and receive on their real bodies; glows never cast.
   * The menu backdrop runs behind every menu, so it keeps none.
   */
  private setUpShadows(): void {
    this.shadowKey = null;
    if (!this.gl.shadowMap.enabled || this.kind === 'menu') return;
    const key = this.kind === 'epilogue' ? this.sun : this.moon;
    if (!key) return;
    key.castShadow = true;
    seeStandIns(key);
    // Phones get the lighter map, as in the drives.
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    key.shadow.mapSize.setScalar(shadowRes(coarse));
    const sc = key.shadow.camera;
    const half = this.kind === 'epilogue' ? 48 : 30;
    sc.left = -half;
    sc.right = half;
    sc.top = half;
    sc.bottom = -half;
    sc.near = 1;
    sc.far = 400;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.04;
    key.shadow.radius = shadowSoft(3);
    if (!key.target.parent) this.scene.add(key.target);
    this.shadowOffset.copy(this.kind === 'epilogue' ? EPI_SUN_DIR : new THREE.Vector3(-30, 60, 20).normalize()).multiplyScalar(160);
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh) return;
      if (m.material === this.mat) {
        // Big merged pieces (a whole skyline, the ground, the range) only receive: the shadow pass
        // would draw every triangle of them for the few that fall inside its box.
        if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
        const r = m.geometry.boundingSphere?.radius ?? 0;
        m.castShadow = r < 80;
        m.receiveShadow = true;
      } else if ((m.material as THREE.Material).type === 'MeshLambertMaterial') m.receiveShadow = true;
    });
    // People's real bodies receive (the stand-ins cast).
    this.scene.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh && o.layers.isEnabled(0)) (o as THREE.Mesh).receiveShadow = true;
    });
    this.shadowKey = key;
  }

  /** Keeps the key light's shadow box over the ground the camera is looking at. */
  private followKey(): void {
    const key = this.shadowKey;
    if (!key) return;
    const c = this.camera;
    c.getWorldDirection(this.fwd);
    // Where the view ray meets the ground, but never further than 30 m ahead.
    const down = -this.fwd.y;
    const reach = down > 0.05 ? Math.min(30, c.position.y / down) : 30;
    this.focus.copy(c.position).addScaledVector(this.fwd, reach * 0.7);
    this.focus.y = 0;
    followShadow(key, this.focus, this.shadowOffset);
  }

  private add(b: GeoBuilder, glow = false): THREE.Mesh {
    const m = new THREE.Mesh(b.build(), glow ? this.glowMat : this.mat);
    this.scene.add(m);
    return m;
  }

  /** Where Dr Meera stands in the prologue, for her close-up. */
  private readonly meeraAt = new THREE.Vector3();
  /** Where a following camera wants to look, and where it looks, smoothed so pans never snap. */
  private readonly aim = new THREE.Vector3();
  private readonly aimS = new THREE.Vector3();
  /** Motion flow (see flowCamera): last frame's camera, the time of the last cut, the blink. */
  private readonly camPrev = new THREE.Vector3();
  private cutAt = -10;
  /** The light that casts the scene's shadows (null when shadows are off), and where it shines from. */
  private shadowKey: THREE.DirectionalLight | null = null;
  private readonly shadowOffset = new THREE.Vector3();
  private readonly fwd = new THREE.Vector3();
  private readonly focus = new THREE.Vector3();
  private readonly camBase = new THREE.Quaternion();
  /**
   * The lens and handheld feel for this frame: a scene on a reel (see shots.ts) sets them per shot;
   * the rest keep the old 45° and full drift. Portrait phones open every lens up (portraitFov).
   */
  private lens = 45;
  private drift = 1;
  private portrait = false;
  private readonly pose: CamPose = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  /** The garage escape's reel. */
  private escReel: Reel | null = null;
  private openReel: Reel | null = null;
  private proReel: Reel | null = null;
  private annReel: Reel | null = null;
  private blinkMesh: THREE.Mesh | null = null;
  /** The prologue shot the sky was last set up for. */
  private proShot = -1;

  private buildPrologue(): void {
    this.len = PROLOGUE_LEN;
    this.captions = PROLOGUE_CAPTIONS;
    this.pro = buildPrologueSets(this.scene, this.mat, this.glowMat);
    this.gw = buildGatewaySet(this.scene, this.mat, this.glowMat, SET_X[4]!);
    this.proReel = null;
    this.gwWater = new WaterMaterial();
    this.scene.add(new THREE.Mesh(this.gw.water, this.gwWater));
    this.proShot = -1;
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
    let shot = 0;
    SHOT_AT.forEach((at, i) => { if (t >= at) shot = i; });
    const local = t - SHOT_AT[shot]!;
    // Night for the docks, the taxi and the blackout; a grey morning and day between.
    // Shot 2 is a grey monsoon morning, shot 3 a smoky evening on the platform.
    const day = shot === 2 ? 0.7 : shot === 3 || shot === 4 ? 0.85 : 0;
    if (shot === 4) this.sky.copy(PRO_SUNSET);
    else if (shot === 3) this.sky.copy(this.night).lerp(PRO_DUSK, day);
    else this.sky.copy(this.night).lerp(PRO_MORNING, day);
    if (shot === 5) {
      // The city's orange glow on the low cloud fades as the blocks go dark.
      const out = Math.min(1, Math.max(0, (local - 4.6) / 4.2));
      this.sky.copy(PRO_CITY_GLOW).lerp(this.night, out);
    }
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(this.sky);
    // The harbour shot looks a long way, across the water to the city.
    fog.near = shot === 4 ? 110 : shot === 5 ? 160 : 40;
    fog.far = shot === 4 ? 560 : shot === 5 ? 640 : 220;
    if (this.dome && shot !== this.proShot) {
      this.proShot = shot;
      this.domeNight = day > 0 ? 0 : 1;
      this.domeDeep = shot === 4 ? 0.58 : shot === 3 ? 0.62 : day > 0 ? 0.4 : 0.74;
      this.domeToward.set(shot === 4 ? '#3c4672' : shot === 3 ? '#39436e' : day > 0 ? '#7d93ad' : '#04050b');
      // The moon over the docks and the skyline; a low hazy sun down the platform at dusk.
      if (shot === 3) this.dome.sunAt(new THREE.Vector3(0.12, 0.1, -1), new THREE.Color('#ffae78'), 0.5);
      // The sun going down over the city, behind the Taj, seen from the harbour.
      else if (shot === 4) this.dome.sunAt(new THREE.Vector3(-0.22, 0.05, -1), new THREE.Color('#ffa060'), 0.8);
      else if (shot === 5) this.dome.sunAt(new THREE.Vector3(0.32, 0.2, -0.93), new THREE.Color('#dfe6ff'), 0);
      else this.dome.sunAt(new THREE.Vector3(-0.35, 0.55, -0.75), new THREE.Color(day > 0 ? '#fff4dc' : '#c8d4ff'), 0);
    }
    // Lights kept off white: the hospital's pale walls burnt out to flat white before.
    if (this.hemi) this.hemi.intensity = (shot === 0 ? 1.5 : 0.9) + day * (shot === 2 ? 0.45 : 0.75);
    if (this.moon) this.moon.intensity = 0.9 + day * (shot === 3 ? 0.7 : 0.55);
    // Set dressing that moves with the shots; the camera comes from the reel below.
    if (shot === 0) p.door.rotation.y = -0.9 - Math.sin(t * 1.3) * 0.08;
    else if (shot === 1) p.taxi.position.z = -110 + local * 11;
    else if (shot === 4) this.stepGateway(local, t);
    // Block by block, from one side of the city to the other, the windows go dark.
    else if (shot === 5) p.blackout.forEach((m, i) => (m.visible = local < 4.6 + i * 0.32));
    this.proReel ??= this.prologueReel();
    this.shoot(this.proReel, t);
    p.blinkers.forEach((l, i) => (l.intensity = Math.sin(t * 9 + i * Math.PI) > 0 ? 40 : 4));
  }

  /**
   * The prologue on the shot grammar, its six sets back to back (SHOT_AT): the docks under the title
   * and a push to the open container; riding alongside Raj's taxi; the hospital, then close on Dr
   * Meera as she says it; the station platform; the Gateway; the blackout seen from the hill.
   */
  private prologueReel(): Reel {
    const X = SET_X;
    const m = this.meeraAt;
    const taxi = new THREE.Vector3();
    const shots: Shot[] = [
      // Under the title: low on the quay, looking along the ship's lit flank and the cranes over it.
      crane('establish', 4.6, [X[0]! - 15, 2.2, 30], [X[0]! - 14.4, 3.1, 20], [X[0]! - 23, 8, -48], [X[0]! - 23, 9.5, -48], ease, 'the docks, after midnight'),
      // Cut round: from the far end of the quay, a push towards the open container.
      crane('establish', SHOT_AT[1]! - 4.6, [X[0]! - 12, 6, -38], [X[0]! - 8, 2.6, -18], [X[0]! - 8, 3, 0], [X[0]! - 6, 1.4, -7], ease, 'the container nobody expected'),
      // The taxi comes down the empty street; the camera rides alongside, then lets it go.
      custom('track', SHOT_AT[2]! - SHOT_AT[1]!, (_u, local, out) => {
        const z = -110 + local * 11;
        out.pos.set(X[1]! - 2.6, 1.5, Math.min(z + 7, -20));
        out.look.copy(taxi.set(X[1]! + 2, 1, z));
      }, 'Raj takes one last fare'),
      crane('establish', 4.5, [X[2]! + 3, 3.5, 10], [X[2]! + 1.5, 2.9, 3], [X[2]!, 2.6, -24], [X[2]!, 2.6, -24], (k) => k, 'the casualty ward by morning'),
      // Dr Meera in the doorway, close, as she says it; a slow push in on her face.
      closeUp('close', 4.5, () => [m.x + 0.05, 1.55, m.z], [0.39, 0.04, 0.92], 2.9, { push: 0.8, rise: 0.02, beat: 'Dr Meera: they are getting up' }),
      crane('track', SHOT_AT[4]! - SHOT_AT[3]!, [X[3]! + 1.2, 2.6, 6], [X[3]! + 1.2, 2.6, 6 - 9 * 0.6], [X[3]! - 0.5, 1.6, -40], [X[3]! - 0.5, 1.6, -40], (k) => k, 'day two, the trains'),
      ...(this.gw ? this.gatewayShots(this.gw) : []),
      // High on the hill at the north end of Marine Drive, looking down the curve of the bay.
      custom('establish', PROLOGUE_LEN - SHOT_AT[5]!, (_u, local, out) => {
        const k = Math.min(1, local / 10);
        out.pos.set(X[5]! - 30 + k * 6, 60 - k * 2, 60 - k * 8);
        out.look.set(X[5]! + k * 10, 4, -220);
      }, 'the lights go out across the city'),
    ];
    return new Reel(shots);
  }

  /**
   * The Gateway on the shot grammar. A drone establishes the harbour and the crowd from far out,
   * cranes up between the turrets and drops onto the plaza; then a cut down to one soldier of the
   * cordon, over his shoulder: people running at the camera between the soldiers, the infected
   * coming down the road behind them. The wide shots tell us where we are; the last one puts us
   * in it.
   */
  private gatewayShots(g: GatewaySet): Shot[] {
    const X = SET_X[4]!;
    // The soldier nearest the runners' lanes right of the statue garden, clear of the trucks.
    const soldier = g.cordon.reduce((a, b) => (Math.abs(b.x - (X + 9)) < Math.abs(a.x - (X + 9)) ? b : a));
    const head = new THREE.Vector3(soldier.x, 1.62, soldier.z);
    const road = new THREE.Vector3(soldier.x - 3, 1.3, soldier.z - 17);
    return [
      crane('establish', 5, [X + 70, 30, 290], [X + 14, 15, 70], [X + 6, 14, -12], [X, 9, -12], undefined, 'drone over the harbour, the ferries pulling out'),
      crane('establish', 3, [X + 14, 15, 70], [X + 4, 28, -4], [X, 9, -12], [X - 6, 6, -40], undefined, 'up between the turrets'),
      // Down behind it onto the plaza, staying high until clear of the parapet.
      custom('establish', 2.2, (u, _l, out) => {
        const k = ease(u);
        out.pos.set(X + 4, 28 - 20 * k * k * k, -4 - 18 * k);
        out.look.set(X - 6 - 32 * k, 6 + 9 * k, -40 - 30 * k);
      }, 'down onto Apollo Bunder'),
      overShoulder(1.8, () => head, () => road, { side: 1, back: 1.15, out: 0.55, up: 0.22, push: 0.3, beat: 'the cordon: a soldier, the crowd running at him' }),
    ];
  }

  /**
   * The drone shot: low and fast over the harbour towards the Gateway, past the ferries pulling
   * away, then up over its turrets and down onto Apollo Bunder: the army line, people running for
   * the water, the infected on the road, the helicopter's searchlight sweeping the crowd.
   */
  private stepGateway(local: number, t: number): void {
    const g = this.gw;
    if (!g) return;
    const X = SET_X[4]!;
    for (const f of g.ferries) {
      const s = f.userData.start as THREE.Vector3;
      f.position.z = s.z + local * 2.6;
      f.position.y = s.y + Math.sin(t * 1.4 + s.x) * 0.12;
      f.rotation.z = Math.sin(t * 1.1 + s.x) * 0.025;
    }
    const w = t * 0.32;
    const hx = X + 6 + Math.cos(w) * 22;
    const hz = -46 + Math.sin(w) * 12;
    g.heli.position.set(hx, 30 + Math.sin(t * 0.9) * 0.6, hz);
    g.heli.rotation.set(0.12, Math.atan2(-Math.sin(w), Math.cos(w)) + Math.PI / 2, Math.sin(t * 0.7) * 0.06);
    g.rotor.rotation.y = t * 38;
    (g.heli.userData.tail as THREE.Object3D).rotation.x = t * 60;
    g.heliBeam.aim(new THREE.Vector3(hx, 28.6, hz), new THREE.Vector3(X + Math.sin(t * 0.6) * 14, 0, -40 + Math.cos(t * 0.45) * 10));
    g.fires.forEach((l, i) => (l.intensity = 60 * (0.8 + Math.sin(t * 11 + i) * 0.12 + Math.sin(t * 23 + i) * 0.08)));
    if (this.gwWater && this.moon && this.hemi) this.gwWater.sync(t, this.sky, this.moon, this.hemi);
  }

  private buildOpening(): void {
    this.len = 31;
    this.openReel = null;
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
    // Police cars stopped at the end of the street, lights flashing. Both stand in the near lane:
    // the patrol car races up the far lane (x 2.2) and used to drive straight through the second.
    const pc = new GeoBuilder();
    const parked: Array<[number, number, string]> = [[-2.1, -95, '#ff3a2a'], [-2.4, -101.5, '#3a6aff']];
    car(pc, parked[0]![0], parked[0]![1], '#e8e4da', 1, false, 4.2);
    car(pc, parked[1]![0], parked[1]![1], '#e8e4da', -1, false, 4.2);
    this.add(pc);
    for (const [x, z, col] of parked) {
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
    // Blue hour before the sun: the range dark against a faint glow, the snow lit by the sky alone.
    this.night.copy(EPI_BLUE);
    this.dawn.copy(EPI_DAWN);
    this.scene.background = this.sky.copy(EPI_BLUE);
    this.scene.fog = new THREE.Fog(EPI_BLUE, 180, 1500);
    this.hemi!.color.set('#9fb4dc');
    this.hemi!.groundColor.set('#4a5468');
    this.hemi!.intensity = 0.55;
    this.moon!.color.set('#9fb0e0');
    this.moon!.intensity = 0.35;
    const sun = new THREE.DirectionalLight('#ffc89a', 0);
    sun.position.copy(EPI_SUN_DIR).multiplyScalar(400);
    this.scene.add(sun, sun.target);
    this.sun = sun;
    this.dome!.set({ horizon: EPI_BLUE, zenith: '#060914', sun: '#ff9a6a', glow: 0.55, sunDir: EPI_SUN_LOW, night: 1, rays: 0, clouds: 0.45 });
    const rng = new Rng(9901);
    const b = new GeoBuilder();
    // The road winding away towards the range.
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) pts.push(new THREE.Vector3(Math.sin(i * 0.7) * (10 + i * 2.5), 0, 20 - i * 30));
    this.roadPath = new THREE.CatmullRomCurve3(pts);
    const n = 160;
    const along: THREE.Vector3[] = [];
    for (let i = 0; i <= n; i++) along.push(this.roadPath.getPoint(i / n));
    const roadDist = (x: number, z: number): number => {
      let best = Infinity;
      for (let i = 0; i < along.length; i += 2) {
        const p = along[i]!;
        const d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
        if (d < best) best = d;
      }
      // Past the far end of the road, open country.
      return z < along[along.length - 1]!.z - 20 ? Math.max(Math.sqrt(best), 60) : Math.sqrt(best);
    };
    // Snow fields that roll away from the road into drifts and knolls, with rock showing on the
    // steeper banks and blue shade in the hollows.
    const snowA = new THREE.Color('#eef3f8');
    const snowB = new THREE.Color('#d9e3ee');
    const rockC = new THREE.Color('#5e646e');
    const tmp = new THREE.Color();
    const field = rollingField({
      x: 0, z: -300, width: 1000, depth: 760, nx: 72, nz: 58, seed: 41, lift: 26, flatNear: roadDist,
      colour: (x, z, y, slope) => {
        if (slope > 0.42 && valueNoise(x * 0.08, z * 0.08, 3) > 0.45) return tmp.copy(rockC);
        return tmp.copy(snowA).lerp(snowB, Math.min(1, Math.max(0, 0.5 - y * 0.05 + slope)));
      },
    });
    b.addBuilt(field.geo, new THREE.Matrix4());
    field.geo.dispose();
    for (let i = 0; i < n; i++) {
      const a = along[i]!;
      const c = along[i + 1]!;
      const len = a.distanceTo(c) + 0.3;
      const yaw = Math.atan2(c.x - a.x, c.z - a.z);
      const mx = (a.x + c.x) / 2;
      const mz = (a.z + c.z) / 2;
      const off = (d: number): [number, number] => [mx + Math.cos(yaw) * d, mz - Math.sin(yaw) * d];
      // Packed snow on the road, two darker ruts where tyres have run, and banks ploughed up each side.
      b.box(6, 0.04, len, mx, 0.01, mz, '#9aa2ac', 0, yaw, 0);
      for (const d of [-1.05, 1.05]) {
        const [x, z] = off(d);
        b.box(0.42, 0.045, len, x, 0.02, z, '#6c737e', 0, yaw, 0);
      }
      for (const d of [-3.4, 3.4]) {
        const [x, z] = off(d);
        b.box(1.1, 0.32 + Math.sin(i * 1.7) * 0.08, len, x, 0.1, z, '#f4f8fb', 0, yaw, 0);
      }
      // Snow poles on the verge, orange and black, so the road shows when the snow covers it.
      if (i % 6 === 0) {
        for (const d of [-4.3, 4.3]) {
          const [x, z] = off(d);
          b.box(0.07, 1.5, 0.07, x, 0.75, z, '#1c1c1e');
          b.box(0.075, 0.5, 0.075, x, 1.25, z, '#e8621f');
        }
      }
    }
    // Where the camera flies, so no pine stands in front of the lens on the way up.
    const camPath: THREE.Vector3[] = [];
    const look = new THREE.Vector3();
    for (let t = 0; t <= this.len; t += 0.5) {
      const v = new THREE.Vector3();
      this.epiCam(t, v, look);
      camPath.push(v);
    }
    // Pines in snow, thick near the road and in stands across the slopes, each tier capped white.
    for (let i = 0; i < 300; i++) {
      const x = rng.range(-300, 300);
      const z = rng.range(-460, 40);
      const near = roadDist(x, z);
      if (near < 7.5) continue;
      if (camPath.some((v) => Math.hypot(v.x - x, v.z - z) < 9 && v.y < 16)) continue;
      // Stands: pines gather where the noise says so, with a few loners between.
      if (valueNoise(x / 60, z / 60, 17) < 0.42 && !rng.chance(0.18)) continue;
      const y = field.heightAt(x, z);
      const h = rng.range(4, 11);
      const green = new THREE.Color('#1f3a2e').lerp(new THREE.Color('#2e4a36'), rng.next());
      b.cylinder(0.25, h * 0.3, x, y + h * 0.15, z, '#4a3626', 5);
      for (let k = 0; k < 3; k++) {
        const r = h * (0.34 - k * 0.09);
        const ty = y + h * (0.32 + k * 0.22);
        b.cylinder(r, h * 0.36, x, ty, z, green, 7, 0.05);
        // Snow lying on the tier: a pale skirt on its upper half.
        b.cylinder(r * 0.62, h * 0.12, x, ty + h * 0.07, z, '#eaf0f6', 7, r * 0.3);
      }
    }
    // Boulders breaking the snow by the road.
    for (let i = 0; i < 26; i++) {
      const k = rng.next();
      const p = this.roadPath.getPoint(k * 0.9);
      const side = rng.chance(0.5) ? 1 : -1;
      const x = p.x + side * rng.range(7, 16);
      b.rock(rng.range(0.6, 1.8), x, field.heightAt(x, p.z) + 0.2, p.z + rng.range(-6, 6), '#5a606a', 0.6, i);
    }
    // The range: three rows, the far ones higher, paler and bluer in the haze.
    const rows: Array<[number, number, number, number, number, string, string, string | null]> = [
      [-470, 2000, 300, 230, 96, '#68707e', '#f3f7fb', '#3f5552'],
      [-640, 2400, 320, 360, 74, '#727e90', '#e9f0f7', null],
      [-860, 2900, 360, 520, 60, '#7a8aa0', '#e2ebf5', null],
    ];
    rows.forEach(([z, w, d, h, nx, rock, snow, forest], r) => {
      const g = mountainRange({ x: (r - 1) * 120, z, width: w, depth: d, height: h, seed: 300 + r * 17, nx, nz: Math.round(nx * 0.3), rock, snow, forest, snowLine: 0.36 + r * 0.04 });
      b.addBuilt(g, new THREE.Matrix4());
      g.dispose();
    });
    this.add(b);
    // The SUV, still going, headlights on in the blue light.
    this.suv = new THREE.Group();
    const drive = vehicleRig('rig', paint, this.mat, this.glass());
    this.suv.add(...drive.meshes, drive.rig.group);
    this.suvRig = drive.rig;
    for (const sx of [-0.6, 0.6]) {
      const head = new THREE.SpotLight('#fff1c8', 70, 55, 0.45, 0.6, 1.2);
      head.position.set(sx, 1, -2.4);
      head.target.position.set(sx, 0, -20);
      this.suv.add(head, head.target);
      this.heads.push(head);
    }
    // Tail lights, so the SUV reads from behind before the sun is up.
    const tail = new THREE.PointLight('#ff3a2a', 1.1, 5, 1.8);
    tail.position.set(0, 0.9, 2.6);
    this.suv.add(tail);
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
    this.snow = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 0.16, transparent: true, opacity: 0.85, depthWrite: false, fog: true }));
    this.snow.frustumCulled = false;
    this.scene.add(this.snow);
  }

  /**
   * The epilogue's camera at time t: low behind the SUV with a slow drift, then craning up and back
   * to the whole range. Also used when the scene is built, to keep pines out of its way.
   */
  private epiCam(t: number, pos: THREE.Vector3, look: THREE.Vector3): void {
    const path = this.roadPath!;
    const k = Math.min(0.98, 0.03 + t * 0.0062);
    const p = path.getPoint(k);
    const crane = ease((t - 11) / 14);
    const back = path.getPoint(Math.max(0, k - 0.026));
    const drift = Math.sin(t * 0.37) * 0.25;
    pos.set(lerp(back.x + 2.6 + drift, p.x + 16, crane), lerp(2.1 + Math.sin(t * 0.29) * 0.1, 30, crane), lerp(back.z + 5, p.z + 80, crane));
    look.set(lerp(p.x, p.x * 0.5, crane), lerp(1.3, 70, crane), lerp(p.z - 12, -560, crane));
  }

  private stepEpilogue(t: number): void {
    // Blue hour until 9 s, then the sun comes up over the range by 18 s.
    const up = ease((t - 9) / 9);
    this.sky.copy(EPI_BLUE).lerp(EPI_DAWN, up);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(this.sky);
    this.dome!.tint(this.sky, EPI_ZENITH_NIGHT.clone().lerp(EPI_ZENITH_DAY, up), 0.75, 1 - up, 0.55 + up * 0.6);
    this.dome!.sunAt(EPI_SUN_LOW.clone().lerp(EPI_SUN_DIR, up), EPI_SUN_COL.clone().lerp(EPI_SUN_DAY, up), up * 0.8);
    this.hemi!.intensity = 0.55 + 0.6 * up;
    this.hemi!.color.copy(EPI_HEMI_NIGHT).lerp(EPI_HEMI_DAY, up);
    this.sun!.intensity = 1.9 * up;
    this.moon!.intensity = 0.35 * (1 - up);
    for (const h of this.heads) h.intensity = 70 * (1 - up * 0.6);
    // The SUV drives on up the road, rocking gently on the packed snow.
    const path = this.roadPath!;
    const k = Math.min(0.98, 0.03 + t * 0.0062);
    const p = path.getPoint(k);
    const ahead = path.getPoint(Math.min(1, k + 0.01));
    this.suv!.position.copy(p);
    this.suv!.rotation.y = Math.atan2(-(ahead.x - p.x), -(ahead.z - p.z));
    this.suv!.rotation.z = Math.sin(t * 2.3) * 0.008;
    this.suv!.rotation.x = Math.sin(t * 1.7 + 1) * 0.006;
    const c = this.camera;
    this.epiCam(t, c.position, this.aim);
    c.lookAt(this.aim);
    // One unbroken take: a tracking shot behind the SUV that cranes up into the widest shot of the
    // game, so the lens opens and the camera steadies as it rises, with no cut.
    const rise = ease((t - 11) / 14);
    this.use('track', lerp(LENS.track, LENS.establish, rise));
    this.drift = lerp(DRIFT.track, DRIFT.establish, rise);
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
        // Roofs as the city really has them from above: black water tanks, blue tarpaulins
        // weighed down against the monsoon, a stairwell hut.
        if (rng.chance(0.55)) b.cylinder(0.7, 1.3, x - w * 0.25, h + 1.1, z + d * 0.2, '#16171a', 8);
        if (rng.chance(0.35)) b.box(w * rng.range(0.3, 0.6), 0.08, d * rng.range(0.3, 0.6), x + rng.range(-1, 1), h + 0.55, z + rng.range(-1, 1), rng.chance(0.7) ? '#2a5aa8' : '#c87a2a', rng.range(-0.04, 0.04), rng.range(0, 1), 0);
        if (rng.chance(0.4)) b.box(2.2, 2.4, 2.6, x + w * 0.28, h + 1.45, z - d * 0.25, walls[rng.int(0, walls.length)]!);
        // A few windows still lit at three in the morning.
        const lit = rng.int(1, 7);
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
    // Street lamps down every lane of the grid: from above the city reads as lines of sodium light.
    const halos = new HaloLayer();
    for (let gx = -198; gx <= 198; gx += 16) {
      for (let gz = 72; gz >= -300; gz -= 16) {
        if (Math.abs(gx) < 36 && gz < 60 && gz > -200) continue;
        if (rng.chance(0.25)) continue;
        glow.box(0.4, 0.15, 0.4, gx, 5.5, gz, '#ffb466');
        halos.add(gx, 5.5, gz, 2.6, '#ff9a48');
      }
    }
    this.add(b);
    this.add(glow, true);
    const hm = halos.build(0.8);
    if (hm) this.scene.add(hm);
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
    // A soft volumetric beam: it fades along its length and towards its edges, so seen side-on it
    // is a gentle shaft of light instead of a flat white wedge.
    const beam = new LightBeam(80, 4.5, '#dff4ff');
    beam.mesh.visible = true;
    beam.mesh.rotation.set(0.1, Math.PI / 2, 0, 'YXZ');
    beam.strength = 0.42;
    pivot.add(beam.mesh);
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
    this.lens = 45;
    this.drift = 1;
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
    const fov = this.portrait ? portraitFov(this.lens) : this.lens;
    if (this.camera.fov !== fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    this.flowCamera(t, dt);
    this.followKey();
    if (this.dome) {
      if (this.kind !== 'epilogue') this.dome.tint(this.sky, this.domeToward, this.domeDeep, this.domeNight);
      this.dome.update(this.camera, t);
    }
    if (this.warmNext) {
      this.warmNext = false;
      warmScene(this.gl, this.scene, this.camera);
    }
    clearBend();
    present(this.gl, this.scene, this.camera);
    // Undo the handheld drift, so a shot that sets only the camera's position doesn't build it up.
    this.camera.quaternion.copy(this.camBase);
    if (t >= this.len) this.active = false;
    return this.active;
  }

  /**
   * Frames the camera from a reel at time t: position, aim, the shot kind's lens and drift, and a
   * blink on every cut between shots (even one that moves the camera only a little).
   */
  /** For a scene that still frames itself by hand: take a shot kind's lens and drift for this frame. */
  private use(kind: ShotKind, fov?: number): void {
    this.lens = fov ?? LENS[kind];
    this.drift = DRIFT[kind];
  }

  private shoot(reel: Reel, t: number): void {
    this.pose.narrow = this.portrait;
    const a = reel.frame(t, this.pose);
    this.camera.position.copy(this.pose.pos);
    this.camera.lookAt(this.pose.look);
    this.lens = this.pose.fov ?? LENS[a.shot.kind];
    this.drift = DRIFT[a.shot.kind];
    if (a.cut) this.cutAt = this.t;
  }

  /**
   * Motion flow for every scene but the menu: a slow handheld drift on the camera (a few tenths of a
   * degree, so it breathes rather than shakes), and a soft blink on each hard cut. A cut is found
   * by the camera jumping further in one frame than any move in these scenes travels, so new shots
   * need no list of cut times; the frame after it starts dark and clears in a quarter second.
   */
  private flowCamera(t: number, dt: number): void {
    const c = this.camera;
    const jumped = this.camPrev.distanceTo(c.position) > Math.max(1.5, 30 * dt);
    this.camPrev.copy(c.position);
    if (jumped && t > 0.1) this.cutAt = t;
    this.camBase.copy(c.quaternion);
    if (this.kind !== 'menu') {
      const a = t * 0.9;
      const d = this.drift;
      c.rotateX((Math.sin(a * 0.71) + Math.sin(a * 1.37 + 1.2) * 0.5) * 0.0028 * d);
      c.rotateY((Math.sin(a * 0.53 + 2.1) + Math.sin(a * 1.11) * 0.5) * 0.0034 * d);
    }
    const k = 1 - (t - this.cutAt) / 0.26;
    if (this.kind === 'menu') return;
    if (!this.blinkMesh) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
      m.position.z = -0.32;
      m.renderOrder = 1000;
      m.frustumCulled = false;
      this.blinkMesh = m;
      c.add(m);
      if (!c.parent) this.scene.add(c);
    }
    if (this.blinkMesh.parent !== c) c.add(this.blinkMesh);
    if (c.parent !== this.scene) this.scene.add(c);
    const on = k > 0;
    this.blinkMesh.visible = on;
    if (on) (this.blinkMesh.material as THREE.MeshBasicMaterial).opacity = 0.6 * k * k;
  }

  /**
   * The courtyard of Raj's building: a U of five floors with balconies, neighbours out on them with their
   * phones lit, the watchman on his megaphone by the gate, police lights going past in the street.
   */
  private buildAnnounce(): void {
    this.len = 16;
    this.annReel = null;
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
    this.escReel = null;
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
    this.buildEscapeStreet(glow);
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
    const lamp = new THREE.PointLight('#ffb36b', 9, 20, 1.6);
    lamp.position.set(4, 5, -34);
    this.scene.add(lamp);
  }

  /**
   * Outside the parking exit: the road, footpaths with kerbs, a row of old buildings across the
   * street with shop shutters, balconies and a few lit windows, the society's own block rising over
   * the exit, sodium lamps, a parked car and rain. Without it the SUV drove out into a black void.
   */
  private buildEscapeStreet(glow: GeoBuilder): void {
    const b = new GeoBuilder();
    const rng = new Rng(77);
    // Footpaths and kerbs on both sides; the road between, with a worn centre line.
    b.surface = Surf.Concrete;
    b.box(80, 0.16, 3, 0, 0.08, -27, '#7a7670');
    b.box(80, 0.16, 3, 0, 0.08, -46, '#7a7670');
    b.surface = Surf.Generic;
    for (const z of [-28.55, -44.45]) for (let x = -40; x < 40; x += 1) b.box(0.96, 0.2, 0.18, x + 0.5, 0.1, z, x % 2 ? '#e8e4d8' : '#2a2a2c');
    b.surface = Surf.Asphalt;
    b.box(80, 0.03, 15.2, 0, -0.005, -36.5, '#2b2c30');
    b.surface = Surf.Generic;
    for (let x = -38; x < 40; x += 4) b.box(2, 0.01, 0.14, x, 0.02, -36.5, '#cfc8b4');
    // The cut in the kerb where the parking ramp meets the road.
    b.box(5, 0.17, 3.2, 0, 0.06, -27, '#6a6660');
    // Puddles on the road, which catch the lamps.
    for (const [x, z, r] of [[-3, -33, 1.4], [6, -40, 2], [-14, -38, 1.6], [12, -31, 1.1]] as Array<[number, number, number]>) {
      const g = new THREE.CircleGeometry(r, 14).rotateX(-Math.PI / 2);
      b.add(g, '#3a414e', x, 0.025, z);
    }
    // The street face of the parking wall: a tiled dado, drain pipes, faded posters and a tube light
    // over the exit, so it isn't one blank slab.
    for (const sx of [-1, 1]) {
      b.box(9.5, 0.9, 0.06, sx * 6.75, 0.45, -24.18, '#7d7a72');
      b.box(0.16, 3.4, 0.16, sx * 10.6, 1.7, -24.25, '#4a4c50');
      b.box(0.16, 3.4, 0.16, sx * 3.0, 1.7, -24.25, '#4a4c50');
      for (let k = 0; k < 3; k++) b.box(0.8, 1.1, 0.02, sx * (5 + k * 1.3), 1.9 + (k % 2) * 0.2, -24.17, ['#c9b48a', '#a8b8c0', '#c89890'][k]!);
    }
    glow.box(1.4, 0.08, 0.1, 0, 3.5, -24.3, '#e8f0ff');
    // The society's block over the exit: plastered, with windows, balconies and pipes.
    b.surface = Surf.Plaster;
    b.box(23.4, 15, 1.2, 0, 3.4 + 7.5, -24.7, '#b7a88f');
    b.surface = Surf.Generic;
    for (let fl = 0; fl < 4; fl++) {
      const y = 4.6 + fl * 3.4;
      for (const x of [-8.5, -3, 3, 8.5]) {
        b.box(2.2, 0.12, 1.0, x, y - 0.6, -25.8, '#8e8678');
        for (let r = 0; r < 6; r++) b.box(0.04, 0.9, 0.04, x - 1.05 + r * 0.42, y - 0.12, -26.25, '#3a3a3c');
        b.box(2.2, 0.05, 0.05, x, y + 0.32, -26.25, '#3a3a3c');
        const lit = rng.chance(0.3);
        (lit ? glow : b).box(1.3, 1.4, 0.05, x, y + 0.6, -25.32, lit ? '#ffcf8a' : '#1c2230');
        b.box(1.5, 0.1, 0.12, x, y - 0.12, -25.36, '#d8cfbc');
      }
      b.box(0.14, 3.4, 0.14, -11.2, y, -25.4, '#5a5a58');
    }
    // Across the street: a row of old three- and four-storey buildings, each its own colour.
    const cols = ['#c49a6c', '#9ab0a0', '#d0b8a0', '#a88a8a', '#b8b09a', '#8fa0b0'];
    let x = -40;
    let i = 0;
    while (x < 40) {
      const w = rng.range(7, 11);
      const floors = 3 + rng.int(0, 2);
      const h = floors * 3.3 + 1;
      const cx = x + w / 2;
      const col = cols[i++ % cols.length]!;
      b.surface = Surf.Plaster;
      b.box(w - 0.1, h, 8, cx, h / 2, -52, col);
      b.surface = Surf.Generic;
      // Ground floor: shop shutters, a sign board, a step.
      b.box(w - 0.6, 2.6, 0.08, cx, 1.4, -47.95, '#5a5e62');
      for (let k = 0; k < 10; k++) b.box(w - 0.6, 0.03, 0.1, cx, 0.3 + k * 0.25, -47.9, '#6c7074');
      b.box(w - 0.8, 0.7, 0.12, cx, 3.05, -47.92, ['#c8281f', '#2c6fb0', '#e8c020', '#2e7d4f'][rng.int(0, 4)]!);
      b.box(w, 0.2, 0.6, cx, 0.1, -47.7, '#8a8478');
      // Upper floors: windows (a few lit), sills, a balcony or two, and a parapet.
      for (let f = 1; f < floors; f++) {
        const y = 1 + f * 3.3 + 0.6;
        for (let wx = cx - w / 2 + 1.4; wx < cx + w / 2 - 1; wx += 2.3) {
          const lit = rng.chance(0.18);
          (lit ? glow : b).box(1.1, 1.3, 0.05, wx, y, -47.97, lit ? '#ffd08a' : '#1a1f2a');
          b.box(1.3, 0.1, 0.18, wx, y - 0.72, -47.9, '#e2dccb');
          b.box(0.06, 1.3, 0.06, wx, y, -47.94, '#3a3632');
        }
        if (rng.chance(0.5)) {
          b.box(w * 0.4, 0.12, 0.9, cx, y - 0.95, -47.5, '#8e8678');
          for (let r = 0; r < 7; r++) b.box(0.04, 0.85, 0.04, cx - w * 0.2 + r * (w * 0.4 / 6), y - 0.5, -47.1, '#2e2e30');
        }
      }
      b.box(w, 0.6, 0.3, cx, h + 0.3, -48.05, col);
      // A water tank on some roofs.
      if (rng.chance(0.4)) b.cylinder(0.8, 1.4, cx + rng.range(-2, 2), h + 1, -51, '#1d1d20', 10);
      x += w;
    }
    // Sodium lamp posts on both footpaths, with their heads glowing.
    for (const [lx, lz, side] of [[-12, -28.2, -1], [12, -28.2, -1], [-24, -45, 1], [4, -45, 1], [26, -45, 1]] as Array<[number, number, number]>) {
      b.cylinder(0.08, 6, lx, 3, lz, '#3c3e42', 6);
      b.box(0.1, 0.1, 1.4, lx, 6, lz - side * 0.7, '#3c3e42');
      glow.box(0.5, 0.1, 0.28, lx, 5.92, lz - side * 1.3, '#ffbf73');
    }
    // A car parked on the far side, a handcart and a sack of rubbish against the wall.
    // Cars are built nose along z; these two are turned to park along the kerb.
    for (const [px, pz, colour] of [[-20, -42.6, '#8a8e96'], [18, -42.4, '#7a3a2a']] as Array<[number, number, string]>) {
      const cb = new GeoBuilder();
      car(cb, 0, 0, colour, 1, false, 4.1);
      const geo = cb.build();
      b.addBuilt(geo, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(px, 0, pz));
      geo.dispose();
    }
    b.box(1.6, 0.12, 0.9, 9, 0.8, -46.4, '#6a4a2a');
    for (const sx of [-0.6, 0.6]) b.cylinder(0.32, 0.06, 9 + sx, 0.32, -46.4, '#2a2a2c', 10);
    b.rock(0.5, -7, 0.45, -47, '#2a2c30', 0.8, 3);
    this.add(b);
    // The lamps' light: warm pools on the road.
    for (const [lx, lz, side] of [[-12, -28.2, -1], [4, -45, 1], [26, -45, 1]] as Array<[number, number, number]>) {
      const l = new THREE.PointLight('#ffb466', 22, 18, 1.6);
      l.position.set(lx, 5.6, lz - side * 1.3);
      this.scene.add(l);
    }
    this.buildRain();
    if (this.rain) this.rain.visible = false;
  }

  private stepEscape(t: number): void {
    const c = this.camera;
    const suv = this.suv!;
    // Engine catches at 1.6 s: the headlights snap on.
    const on = t > 1.6;
    for (const h of this.heads) h.intensity = on ? 260 : 0;
    for (const l of this.lenses) (l.material as THREE.MeshBasicMaterial).color.set(on ? '#fff6d8' : '#2a2a2e');
    // A shudder on the start, then it rolls out and speeds up toward the gate; out in the street it
    // swings left on a tight arc and away down the road instead of driving on into the buildings.
    const go = Math.max(0, t - 3.2);
    const s = go * go * 0.9;
    const straight = 42;
    const R = 5.5;
    if (s <= straight) {
      suv.position.set(0, 0, 10 - s);
      suv.rotation.y = 0;
    } else if (s <= straight + R * Math.PI / 2) {
      const th = (s - straight) / R;
      suv.position.set(-R + R * Math.cos(th), 0, 10 - straight - R * Math.sin(th));
      suv.rotation.y = th;
      // The body leans out of the turn.
      suv.rotation.z = -Math.sin(th * 2) * 0.05;
    } else {
      suv.position.set(-R - (s - straight - R * Math.PI / 2), 0, 10 - straight - R);
      suv.rotation.y = Math.PI / 2;
      suv.rotation.z *= 0.9;
    }
    suv.position.y = t > 1.4 && t < 2.6 ? Math.sin(t * 60) * 0.02 : 0;
    // Squat at the back as it pulls away, a dip of the nose as it takes the barrier.
    suv.rotation.x = go > 0 && go < 1.2 ? Math.sin((go / 1.2) * Math.PI) * 0.025 : Math.abs(suv.position.z + 24 - 2.6) < 1.2 ? -0.03 : 0;
    if (this.rain) {
      // Rain only outside: none falls in the covered parking.
      this.rain.visible = c.position.z < -24;
      this.stepRain(t);
    }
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
    this.escReel ??= this.escapeReel(suv);
    this.shoot(this.escReel, t);
  }

  /**
   * The garage escape on the shot grammar: close on the two of them through the windscreen as the
   * key turns; an insert low at the bumper as the engine catches; over Raj's shoulder from the back
   * seat as the headlights flood the parking and the infected turn into them; tracking ahead as it
   * gathers speed; then wide from the street as it takes the barrier and swings away.
   */
  private escapeReel(suv: THREE.Group): Reel {
    const local = (x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 => suv.localToWorld(out.set(x, y, z));
    const rajHead = new THREE.Vector3();
    const ahead = new THREE.Vector3();
    const at = new THREE.Vector3();
    return new Reel([
      // A longer lens from further out keeps both faces in frame and flattens the cab.
      closeUp('close', 1.9, () => [0.05, 1.18, 9.8], [0.05, 0.1, -1], 5.2, { push: 0.3, rise: 0.02, beat: 'Tanvi turns the key' }),
      custom('insert', 1.3, (u, _l, out) => {
        out.pos.set(1.6 - 0.1 * u, 0.7, 4.6 - 0.15 * u);
        out.look.set(0, 1.3, 10);
      }, 'the engine catches, headlights on'),
      overShoulder(2.2, () => local(0.42, 1.3, -0.25, rajHead), () => local(0.15, 1.0, -14, ahead), { side: -1, back: 0.55, out: 0.24, up: 0.2, push: 0.1, beat: 'over Raj: the beams on the infected' }),
      track(2.1, () => at.copy(suv.position), [2.6, 1.1, -7], [3.5, 1.6, -9], [0, 1, 0], 'pulling away, the camera backing off ahead'),
      // Out on the street beside the exit, looking back in at the boom as the SUV comes through,
      // then panning with it as it swings away down the road.
      custom('establish', 5, (u, local, out) => {
        const k = u * u * (3 - 2 * u);
        out.pos.set(4.6 - k * 0.8, 1.3 + k * 0.5, -31.5 - k * 1.5);
        this.aim.set(suv.position.x, 1.1, suv.position.z + (suv.position.z > -30 ? 3 : 0));
        if (local < 0.05) this.aimS.copy(this.aim);
        else this.aimS.lerp(this.aim, 0.12);
        out.look.copy(this.aimS);
      }, 'the barrier folds; away down the road'),
    ]);
  }

  /**
   * The opening on the shot grammar: a drone drop out of the night sky down the line of the street;
   * down behind the infected walking it; a crane up the face of Raj's building; then a cut in close
   * on his lit window, pushing in slowly while every phone in the building goes off.
   */
  private openingReel(): Reel {
    const bx = ROAD_W / 2 + 9;
    const bz = -40;
    const at = new THREE.Vector3();
    const w = (): THREE.Vector3 => {
      const f = this.walkers[0]!;
      return at.set(f.x, 0, f.z);
    };
    return new Reel([
      // Straight down the line of the street, so the drop never passes through a building.
      crane('establish', 9, [-1.5, 90, 80], [-1.2, 14, 14], [0, 0, -50], [1, 0, -20], undefined, 'Mumbai, 2:47 in the morning'),
      custom('track', 7, (u, _l, out) => {
        const k = ease(u);
        const p = w();
        out.pos.set(lerp(-1.2, -2.4, k), lerp(14, 2.2, k), lerp(14, p.z + 7, k));
        out.look.set(p.x + 1, 1.4, p.z - 6);
      }, 'down behind the walker'),
      // Up the face of the building from across the road (never further out than the far kerb).
      crane('establish', 7, [bx - 18, 4, bz + 8.5], [bx - 15.5, 11.4, bz + 0.5], [bx - 6, 6, bz - 1.5], [bx - 6, 11.2, bz - 1.5], undefined, 'Raj, Tanvi and Lara asleep'),
      // In close on the lit window, a long lens, pushing in as the alerts come.
      closeUp('close', 8, () => [bx - 6, 11.2, bz - 1.5], [-1, -0.04, 0.32], 6.2, { push: 1.6, rise: 0.05, beat: 'every phone screams at once' }),
    ]);
  }

  /**
   * The courtyard: low on the watchman shouting into the megaphone; a crane up across the
   * balconies, neighbours on their phones; then over the family's shoulders, down at the gate.
   */
  private announceReel(): Reel {
    return new Reel([
      crane('track', 5, [-2.5, 1.4, -0.5], [-1.5, 2.2, 0.5], [0.5, 1.6, 3.5], [0.5, 1.6, 3.5], undefined, 'Shinde on the megaphone'),
      crane('establish', 6, [-1.5, 2.2, 0.5], [6, 7, 4], [0, 4, -12], [-2, 9, -16], undefined, 'the society group, the balconies'),
      crane('ots', 5, [6, 7, 4], [-2.4, 12.7, -16.75], [-2, 9, -16], [1.5, 0.6, 7.5], undefined, 'Raj looks down at the gate'),
    ]);
  }

  private stepAnnounce(t: number): void {
    this.annReel ??= this.announceReel();
    this.shoot(this.annReel, t);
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
      // A pulse that rises and falls like a rotating beacon, not a hard on/off that floods the wall
      // in flat blue.
      const s = Math.max(0, Math.sin(t * 8 + i * Math.PI));
      p.intensity = 3 + 30 * s * s;
      p.position.x = ((t * 6 + i * 14) % 40) - 20;
    });
  }

  private stepOpening(t: number): void {
    this.openReel ??= this.openingReel();
    this.shoot(this.openReel, t);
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
      // Grammar: tracking in behind the SUV, a cut in close on their faces, then the crane is wide.
      // (The windscreen camera is close to the cab, so the close-up opens to 33° to keep both faces.)
      if (t > 3.6 && t < 6.6) this.use('close', 33);
      else this.use(t < 3.6 ? 'track' : 'establish');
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
    for (const f of this.floods) f.intensity = power ? Math.min(340, (t - 1.5) * 900) * (t < 5.6 ? 0.45 : 1) : 0;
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
    this.use(t > 2.2 && t < 5.6 ? 'close' : 'establish');
    if (t > 2.2 && t < 5.6) {
      // The floodlights wash over their faces through the windscreen; a slow push in.
      // Far enough off the bonnet that it doesn't fill the frame, a little above the windscreen line.
      const k = ease((t - 2.2) / 3.4);
      c.position.set(suv.position.x + 0.35 - k * 0.15, 1.68, suv.position.z - 4.6 + k * 0.5);
      c.lookAt(suv.position.x + 0.05, 1.3, suv.position.z - 0.3);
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
    this.dome = null;
    // The blink rides on the camera, which outlives the scene: take it off with the rest.
    if (this.blinkMesh) {
      this.blinkMesh.removeFromParent();
      this.blinkMesh.geometry.dispose();
      (this.blinkMesh.material as THREE.Material).dispose();
      this.blinkMesh = null;
    }
    this.camera.removeFromParent();
    this.active = false;
  }
}

const EPI_BLUE = new THREE.Color('#33405e');
const EPI_DAWN = new THREE.Color('#e7b49a');
const EPI_ZENITH_NIGHT = new THREE.Color('#070a18');
const EPI_ZENITH_DAY = new THREE.Color('#5f84bf');
const EPI_SUN_LOW = new THREE.Vector3(-0.38, -0.03, -0.92).normalize();
const EPI_SUN_DIR = new THREE.Vector3(-0.38, 0.12, -0.92).normalize();
const EPI_SUN_COL = new THREE.Color('#ff8a5a');
const EPI_SUN_DAY = new THREE.Color('#ffd2a0');
const EPI_HEMI_NIGHT = new THREE.Color('#8fa6d8');
const EPI_HEMI_DAY = new THREE.Color('#dbe6f4');
const PRO_MORNING = new THREE.Color('#a3abb3');
const PRO_DUSK = new THREE.Color('#b98f7e');
/** The Gateway shot: a hazy sunset over the city, seen from the harbour. */
const PRO_SUNSET = new THREE.Color('#c99278');
const PRO_CITY_GLOW = new THREE.Color('#2c2430');

function lerp(a: number, b: number, k: number): number {
  return a + (b - a) * k;
}

function ease(k: number): number {
  const x = Math.max(0, Math.min(1, k));
  return x * x * (3 - 2 * x);
}
