import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { present, shadowRes, shadowSoft } from './post';
import { clearBend } from './bend';
import { warmScene } from './warm';
import type { SightHook } from './city';
import { signMesh } from './checkpoints';
import { ALERT_AT, ARRIVAL_AT, ESCAPE_AT, GATES_AT, PROLOGUE_AT } from '../audio/cineScore';
import { CampScene } from './campScene';
import { EscapeScene } from './escapeScene';
import { NightStreet } from './nightStreet';
import { HaloLayer, SkyDome, skyFor } from './atmosphere';
import { crowdClock } from './crowd';
import { GeoBuilder, setMesh } from './geo';
import { roomWindow } from './shopfront';
import { mountainRange, rollingField, snowMaterial, snowRoad, valueNoise } from './peaks';
import { addSurfaces, Surf } from './surfaces';
import { addSway, leafLight, wind } from './wind';
import { car, twoWheeler } from './props';
import { acUnit, bicycle, bins, dish, drainPipe, dressFacade, laundry, noticeBoard, pot, societyGate, tulsi, watchCabin, type Facing } from './society';
import type { WheelRig } from './wheels';
import { followShadow, seeStandIns } from './shadows';
import { Rng } from '../core/rng';
import { LampPool } from './lampPool';
import { buildPrologueSets, PROLOGUE_CAPTIONS, PROLOGUE_LEN, SET_X, SHOT_AT, type PrologueSets } from './prologue';
import { PrologueCast } from './prologueCast';
import { buildGatewaySet, type GatewaySet } from './gateway';
import { WaterMaterial } from './water';
import { Lookout } from './lookout';
import { SceneRide, type RideSky } from './sceneRide';
import { closeUp, crane, easeOut, custom, DRIFT, flight, LENS, overShoulder, portraitFov, Reel, type CamPose, type Shot, type ShotKind } from './shots';
import { Dog, Figure, LOOKS, zombieLook, zombiePose, type Look, type ZombieKind } from './rig';

/**
 * Short 3D scenes that open and close the Story, drawn with the game's own renderer:
 * - prologue: "Three Days Before", five shots of how the outbreak reached Mumbai (see prologue.ts).
 * - opening: the camera drops out of the night sky onto Raj's building as every phone lights up.
 * - announce: the courtyard wakes up: the watchman on his megaphone, neighbours on every balcony.
 * - escape: the SUV starts in the parking, the infected turn round, and it breaks out onto the road (escapeScene.ts).
 * - arrival: the SUV reaches the dark camp, the crowd pressed against the fence.
 * - gates: the floodlights burst on, the gate opens, and everyone walks in.
 * - epilogue: after the ending, out of the dark into snow mountains, the SUV on the road on.
 * - menu: behind the main menu, the family at a lookout above the city, endlessly (lookout.ts).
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
  private dt = 0;
  private len = 0;
  private walkers: Walker[] = [];
  private windows: THREE.Mesh[] = [];
  private sirens: THREE.PointLight[] = [];
  private suv: THREE.Group | null = null;
  /** The SUV's wheels, turned by the distance the scene moves it. */
  private suvRig: WheelRig | null = null;
  private suvPrev: { x: number; z: number } | null = null;
  /** The SUV's speed, smoothed (m/s), and the scene time it last moved. */
  private carSpeed = 0;
  private carMoved = -10;
  private lookout: Lookout | null = null;
  private pro: PrologueSets | null = null;
  /** The prologue's Gateway of India shot, and the harbour's water. */
  private gw: GatewaySet | null = null;
  private gwWater: WaterMaterial | null = null;
  private family: Figure[] = [];
  private neighbours: Array<{ fig: Figure; phase: number }> = [];
  private watchman: Figure | null = null;
  private heads: THREE.SpotLight[] = [];
  private everyone = false;
  /** Rain in the opening: streaks that fall around the camera, one draw call. */
  private rain: THREE.LineSegments | null = null;
  /** A police car that races down the street in the opening, lights going. */
  private patrol: { car: THREE.Group; red: THREE.PointLight; blue: THREE.PointLight } | null = null;
  private hemi: THREE.HemisphereLight | null = null;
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
  private night = new THREE.Color('#0d0f1a');
  active = false;
  captions: Caption[] = [];

  /** The light in the leaves of this scene. */
  private readonly leafGlow = { value: new THREE.Color(0) };

  constructor(private readonly gl: THREE.WebGLRenderer) {
    addSway(this.mat, this.leafGlow, { value: 40 });
    addSurfaces(this.mat);
  }

  /**
   * Which government alert is on the phone screen in the opening: 0 none, 1 the first (stay
   * inside), 2 the second (leave the city).
   */
  get alert(): number {
    if (this.kind !== 'opening' || !this.active) return 0;
    return this.t >= ALERT_AT[1]! ? 2 : this.t >= ALERT_AT[0]! ? 1 : 0;
  }

  /**
   * The vehicle on screen, for its engine sound: which ride's voice and how fast it is going (m/s).
   * Null when there is none, or the SUV has stood still for a while (engine off, parked).
   */
  get car(): { id: string; speed: number; rev?: number } | null {
    if (!this.active) return null;
    if (this.kind === 'prologue') return this.t >= SHOT_AT[1]! && this.t < SHOT_AT[2]! ? { id: 'cab', speed: 11 } : null;
    if (this.escape) {
      const e = this.escape;
      return e.engine ? { id: 'rig', speed: e.speed * e.slow, rev: e.rev >= 0 ? e.rev : undefined } : null;
    }
    // Its engine runs all through the scenes at the camp, until they climb out.
    if (this.camp) return this.kind === 'gates' && this.t > GATES_AT.out ? null : { id: 'rig', speed: this.camp.speed };
    if (!this.suv || this.t - this.carMoved > 2.5) return null;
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
    this.suv = null;
    this.suvRig = null;
    this.suvPrev = null;
    this.carSpeed = 0;
    this.carMoved = -10;
    this.pro = null;
    this.cutAt = -10;
    this.camPrev.set(0, -999, 0);
    this.camSpeed = 0;
    this.family = [];
    this.neighbours = [];
    this.watchman = null;
    this.heads = [];
    this.rain = null;
    this.patrol = null;
    // The menu and the epilogue change these; every other scene starts from the usual night and dawn.
    this.night.set('#0d0f1a');
    this.dawn.set('#d99a86');
    this.scene.background = this.sky.copy(this.night);
    this.scene.fog = new THREE.Fog(this.night, 40, 220);
    // The menu brings a sky of its own.
    this.dome = kind === 'menu' ? null : new SkyDome(skyFor('night', this.night));
    this.domeToward.set('#04050b');
    this.domeDeep = 0.72;
    this.domeNight = 1;
    if (this.dome) this.scene.add(this.dome.mesh);
    this.hemi = new THREE.HemisphereLight('#7f8fc0', '#2a2622', 0.9);
    this.scene.add(this.hemi);
    this.lookout = null;
    const moon = new THREE.DirectionalLight('#a9bcff', 0.9);
    moon.position.set(-30, 60, 20);
    this.scene.add(moon);
    this.moon = moon;
    this.snow = null;
    this.sun = null;
    this.roadPath = null;
    if (kind === 'prologue') this.buildPrologue();
    else if (kind === 'menu') this.buildMenu(opts.paint);
    else if (kind === 'epilogue') this.buildEpilogue(opts.paint);
    else if (kind === 'opening') this.buildOpening();
    else if (kind === 'announce') this.buildAnnounce();
    else if (kind === 'escape') this.buildEscape(opts.paint, opts.campName);
    else if (kind === 'arrival' || kind === 'gates') this.buildCamp(kind, opts);
    this.setUpShadows();
    this.lamps = LampPool.over(this.scene, this.gl.shadowMap.enabled ? 6 : 4);
  }

  /** The scene's lamps, a few lit at a time. */
  private lamps: LampPool | null = null;

  /**
   * Shadows in the cut scenes when the game draws them (High graphics): one key light per scene casts,
   * the moon by night and the sun in the epilogue, with a tight box that follows what the camera
   * looks at so the map stays sharp. Merged sets cast and receive; people cast through their
   * low-poly shadow stand-ins (see shadows.ts) and receive on their real bodies; glows never cast.
   */
  private setUpShadows(): void {
    this.shadowKey = null;
    if (!this.gl.shadowMap.enabled) return;
    const key = this.kind === 'epilogue' ? this.sun : this.moon;
    if (!key) return;
    key.castShadow = true;
    seeStandIns(key);
    // Phones get the lighter map, as in the drives.
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    key.shadow.mapSize.setScalar(shadowRes(coarse));
    const sc = key.shadow.camera;
    const half = this.kind === 'epilogue' ? 48 : this.kind === 'menu' ? 14 : 30;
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
    this.shadowOffset.copy(this.kind === 'epilogue' ? EPI_SUN_DIR : this.kind === 'menu' ? key.position.clone().normalize() : new THREE.Vector3(-30, 60, 20).normalize()).multiplyScalar(160);
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh) return;
      if (m.material === this.mat) {
        // Big merged pieces (a whole skyline, the ground, the range) only receive: the shadow pass
        // would draw every triangle of them for the few that fall inside its box.
        if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
        const r = m.geometry.boundingSphere?.radius ?? 0;
        m.castShadow = r < 80 && !m.userData.noCast;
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
    const m = glow ? new THREE.Mesh(b.build(), this.glowMat) : setMesh(b, this.mat);
    this.scene.add(m);
    return m;
  }

  /** Where Dr Meera stands in the prologue, for her close-up. */
  private readonly meeraAt = new THREE.Vector3();
  /** Where a following camera wants to look. */
  private readonly aim = new THREE.Vector3();
  /** Motion flow (see flowCamera): last frame's camera, the time of the last cut, the blink. */
  private readonly camPrev = new THREE.Vector3();
  private camSpeed = 0;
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
  /** The escape from the parking. */
  private escape: EscapeScene | null = null;
  /** The story's own street, in the scenes that play on one. */
  private street: NightStreet | null = null;
  /** The lights in the bedroom behind the fourth-floor window. */
  private rajsRoom: { lamp: THREE.PointLight; phone: THREE.PointLight; shade: THREE.Mesh; screen: THREE.Mesh } | null = null;
  /** The camp's gate, arriving and going in. */
  private camp: CampScene | null = null;
  private openReel: Reel | null = null;
  private proReel: Reel | null = null;
  private annReel: Reel | null = null;
  private blinkMesh: THREE.Mesh | null = null;
  /** Those of the prologue who act (prologueCast.ts), and the soldier its last shot at the Gateway stands behind. */
  private cast: PrologueCast | null = null;
  private readonly jawanAt = new THREE.Vector3();
  private readonly sunk = new THREE.Color();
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
    this.meeraAt.set(X2 - 2.2, 0.12, -21.5);
    // The soldier of the last shot: left of the statue's garden, the Taj and the burning taxi before him.
    const X4 = SET_X[4]!;
    this.cast = new PrologueCast(this.scene, this.mat, this.glowMat, this.pro.taxiRide, this.meeraAt, this.jawanAt.set(X4 - 10, 0, -33.5));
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
      else if (shot === 4) this.dome.sunAt(GW_SUN, new THREE.Color('#ffa060'), 0.8);
      else if (shot === 5) this.dome.sunAt(new THREE.Vector3(0.32, 0.2, -0.93), new THREE.Color('#dfe6ff'), 0);
      else this.dome.sunAt(new THREE.Vector3(-0.35, 0.55, -0.75), new THREE.Color(day > 0 ? '#fff4dc' : '#c8d4ff'), 0);
    }
    // Lights kept off white: the hospital's pale walls burnt out to flat white before.
    if (this.hemi) this.hemi.intensity = (shot === 0 ? 1.5 : shot === 1 ? 1.45 : 0.9) + day * (shot === 2 ? 0.45 : 0.75);
    if (this.moon) this.moon.intensity = 0.9 + day * (shot === 3 ? 0.7 : 0.55);
    // Set dressing that moves with the shots; the camera comes from the reel below.
    if (shot === 0) p.door.rotation.y = -0.9 - Math.sin(t * 1.3) * 0.08;
    else if (shot === 1) {
      p.taxi.position.z = -110 + local * 11;
      p.streetFires.update(t);
      p.taxiRide.wheels.update(this.dt, 11, 0, { lift: 0, pitch: 0, roll: 0 });
    }
    else if (shot === 4) this.stepGateway(local, t);
    // Block by block, from one side of the city to the other, the windows go dark.
    else if (shot === 5) p.blackout.forEach((m, i) => (m.visible = local < 4.6 + i * 0.32));
    this.cast?.update(shot, t, this.dt);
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
      // In between two ambulances with their lights going, to the people at the door.
      crane('establish', 4.5, [X[2]! - 0.3, 1.75, 3.5], [X[2]! - 0.3, 1.6, -6.5], [X[2]! + 0.4, 3.4, -26], [X[2]! + 0.2, 2.5, -26], easeOut, 'the casualty ward by morning'),
      // Dr Meera in the doorway, close, as she says it; a slow push in on her face, and past her.
      closeUp('close', 4.5, () => [m.x + 0.05, 1.55, m.z], [0.39, 0.04, 0.92], 2.9, { push: 0.8, rise: 0.02, beat: 'Dr Meera: they are getting up' }),
      // Along the lit windows of the stopped local, and round to what is coming down the platform.
      crane('track', PROLOGUE_AT.chase - SHOT_AT[3]!, [X[3]! + 3.4, 2.45, 8], [X[3]! + 2.7, 2.5, 2], [X[3]! + 4.6, 2.5, -14], [X[3]! + 0.2, 2.1, -22], ease, 'day two, the trains'),
      // Low, in front of them, giving ground: they run past on either side, and one of the dead does not.
      crane('track', SHOT_AT[4]! - PROLOGUE_AT.chase, [X[3]! + 1.5, 2.3, 5.2], [X[3]! + 1.5, 2.45, 6.4], [X[3]! + 0.2, 2.15, -14], [X[3]! + 1.2, 2.4, -4], ease, 'they run, and it runs faster'),
      ...this.gatewayShots(),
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
   * The Gateway on the shot grammar. A drone comes in low over the harbour with the sun going down
   * behind the Taj, climbs between the turrets and drops onto the plaza with the hotel ahead; then
   * a cut down to one soldier of the line, over his shoulder: people run at the camera on either side
   * of him, the dead come off the road behind them, and he fires. The wide shots tell us where we are;
   * the last one puts us in it.
   */
  private gatewayShots(): Shot[] {
    const X = SET_X[4]!;
    const at = SHOT_AT[4]!;
    const head = this.jawanAt.clone().setY(1.66);
    const road = new THREE.Vector3(X - 15.5, 2.9, -52);
    return [
      // One flight: low over the harbour with the ferries pulling out, up between the turrets with the
      // Taj behind them, and down onto Apollo Bunder (high until clear of the parapet).
      flight('establish', [
        [0, [X + 44, 7, 196], [X - 20, 15, -60]],
        [2.2, [X + 31, 8.5, 134], [X - 16, 14.5, -55]],
        [4.4, [X + 16, 14, 68], [X - 13, 13.5, -50]],
        [6.6, [X + 6, 26.5, 6], [X - 24, 13, -58]],
        [7.9, [X + 3, 24.5, -12], [X - 30, 12.5, -61]],
        [PROLOGUE_AT.line - at, [X - 2, 8.5, -25], [X - 27, 10.5, -61]],
      ], 'over the harbour, past the Gateway, to the Taj'),
      overShoulder(SHOT_AT[5]! - PROLOGUE_AT.line, () => head, () => road, { side: 1, back: 1.35, out: 0.62, up: 0.16, push: 0.35, beat: 'the line: a soldier, the crowd running at him, the dead behind them' }),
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
    g.burning.update(t);
    g.fires.forEach((l, i) => (l.intensity = 60 * (0.8 + Math.sin(t * 11 + i) * 0.12 + Math.sin(t * 23 + i) * 0.08)));
    if (this.gwWater && this.moon && this.hemi) {
      // The harbour holds the blue overhead, and the sun lies along it from under the Taj's domes.
      this.gwWater.sync(t, this.sunk.copy(this.sky).lerp(GW_SEA_SKY, 0.72), this.moon, this.hemi);
      this.gwWater.path(GW_SUN, GW_SUN_PATH);
    }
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
    // The street the first drive is played on, wet from the rain, with Raj's building in it.
    this.street = new NightStreet(this.gl, this.mat, ROAD_W, { from: 40, blocks: 8, seed: 9100, hooks: new Map([[3, { bare: false, clear: 1, build: () => undefined }]]), litRate: 0.08 });
    this.scene.add(this.street.group);
    const ground = new GeoBuilder();
    ground.surface = Surf.Concrete;
    ground.box(600, 0.02, 600, 0, -0.2, -60, '#2a2c30');
    this.add(ground);
    this.buildSkyline();
    this.buildRain();
    // A patrol car tearing down the street, lights going, while the camera is down at the road.
    const patrol = new THREE.Group();
    const police = new SceneRide(() => {
      const pg = new GeoBuilder();
      car(pg, 0, 0, '#e8e4da', 1, false, 4.2);
      pg.rbox(1.2, 0.16, 0.32, 0, 1.6, 0, '#2a2a3a', 0.05, 2);
      return pg.build();
    }, undefined, this.mat, NIGHT_SKY);
    police.lamps(1);
    patrol.add(police.group);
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
    // Solid but for one room on the fourth floor, behind Raj's window.
    const wall = '#b8a78c';
    const [wy, wz] = [11, bz - 1.5];
    const [lo, hi] = [9.65, 12.5];
    b.box(12, lo, 14, bx, lo / 2, bz, wall);
    b.box(12, 22 - hi, 14, bx, (22 + hi) / 2, bz, wall);
    b.box(8.6, hi - lo, 14, bx + 1.7, (lo + hi) / 2, bz, wall);
    for (const [z0, z1] of [[bz - 7, wz - 2.3], [wz + 2.3, bz + 7]] as const) b.box(3.4, hi - lo, z1 - z0, bx - 4.3, (lo + hi) / 2, (z0 + z1) / 2, wall);
    b.box(0.2, wy - 0.7 - lo, 4.6, bx - 5.9, (lo + wy - 0.7) / 2, wz, wall);
    b.box(0.2, hi - wy - 0.7, 4.6, bx - 5.9, (hi + wy + 0.7) / 2, wz, wall);
    for (const dz of [-1.5, 1.5]) b.box(0.2, 1.4, 1.6, bx - 5.9, wy, wz + dz, wall);
    this.buildRajsRoom(bx, wz, lo, hi);
    // The house next door, a floor lower, washing out on every window.
    b.box(11, 18.4, 8.4, bx + 0.6, 9.2, bz - 11.6, '#8f9a92');
    for (let f = 0; f < 6; f++) {
      b.box(11.3, 0.24, 8.7, bx + 0.6, 3 + f * 3, bz - 11.6, '#6f7a72');
      for (const dz of [-2.4, 0.3, 2.9]) {
        b.box(0.1, 1.5, 1.3, bx - 4.92, 1.7 + f * 3, bz - 11.6 + dz, '#1a212e');
        b.box(0.16, 0.1, 1.5, bx - 4.95, 0.92 + f * 3, bz - 11.6 + dz, '#c8c0ac');
      }
    }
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
        // Raj's stands open to the night, so nothing crosses their faces.
        if (f === 3 && k === 1) {
          for (const s2 of [-1, 1]) {
            fr.box(0.62, 1.36, 0.05, x - 0.3, y, z + s2 * 0.76, '#5a4e40');
            fr.box(0.48, 1.16, 0.06, x - 0.3, y, z + s2 * 0.76, '#2c3a48');
          }
          continue;
        }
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
        if (f === 3 && k === 1) continue;
        const w = new THREE.Mesh(winGeo, new THREE.MeshBasicMaterial({ color: '#232838' }));
        w.position.set(bx - 6.05, 1.8 + f * 3 + 0.2, bz - 4.5 + k * 3);
        w.rotation.y = -Math.PI / 2;
        w.userData.on = 19.3 + ((f * 7 + k * 5) % 13) * 0.12 + Math.random() * 0.3;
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
    // Two of the street's lamps for real, where the camera comes down; the rest are painted light.
    for (const [x, z] of [[-ROAD_W / 2 - 1, -14], [ROAD_W / 2 - 1.2, -27]] as const) {
      const p = new THREE.PointLight('#ffb36b', 22, 20, 1.5);
      p.position.set(x, 6, z);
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
    // It is not alone: they come out of the side lanes and drift the same way.
    const more: Array<[ZombieKind, number, number, number, number, number]> = [
      ['walker', 6, 1.7, -14.5, 0.02, -0.95], ['walker', 9, -3.4, -19, 0.12, -0.9], ['brute', 2, 0.4, -24, -0.03, -0.8], ['walker', 12, 3.2, -28, -0.1, -0.9], ['walker', 14, -2.6, -31, 0.05, -0.85],
    ];
    for (const [k, v, x, z, vx, vz] of GeoBuilder.lowDetail ? more.slice(0, 2) : more) {
      const f3 = new Figure(zombieLook(k, v), this.mat, this.glowMat);
      this.scene.add(f3.root);
      this.walkers.push({ fig: f3, dog: null, kind: k, x, z, vx, vz, phase: v, delay: 0 });
    }
  }

  /**
   * The bedroom behind the fourth-floor window: a bed, a cupboard, a calendar on the wall, and the
   * three of them, up out of bed, reading what every phone in the city has just been sent.
   */
  private buildRajsRoom(bx: number, z: number, lo: number, hi: number): void {
    const b = new GeoBuilder();
    const front = bx - 5.8;
    const back = bx - 2.62;
    b.box(0.04, hi - lo, 4.6, back, (lo + hi) / 2, z, '#7f9a94');
    b.box(0.05, 0.12, 4.6, back - 0.02, lo + 0.1, z, '#5a4a3a');
    for (const s of [-1, 1]) b.box(back - front, hi - lo, 0.04, (front + back) / 2, (lo + hi) / 2, z + s * 2.28, '#8aa39c');
    b.box(back - front, 0.04, 4.6, (front + back) / 2, lo + 0.03, z, '#6a5244');
    b.box(back - front, 0.04, 4.6, (front + back) / 2, hi - 0.03, z, '#b9b4a6');
    // Cupboard with a suitcase on top, a calendar, a wall clock, a picture with a garland.
    b.rbox(0.6, 2.1, 1.1, back - 0.34, lo + 1.07, z + 1.6, '#6a4a30', 0.03);
    b.box(0.02, 1.9, 0.02, back - 0.65, lo + 1.07, z + 1.6, '#3a2818');
    b.rbox(0.42, 0.26, 0.8, back - 0.34, lo + 2.26, z + 1.6, '#7a2f2a', 0.05);
    b.box(0.02, 0.62, 0.44, back - 0.04, lo + 1.75, z + 0.55, '#efe8d6');
    b.box(0.025, 0.22, 0.44, back - 0.045, lo + 1.95, z + 0.55, '#c8562e');
    b.box(0.03, 0.4, 0.32, back - 0.04, lo + 1.95, z - 0.42, '#c89a3a');
    b.box(0.035, 0.3, 0.22, back - 0.045, lo + 1.95, z - 0.42, '#5a6a7a');
    for (let i = 0; i < 9; i++) b.ellipsoid(0.03, 0.03, 0.03, back - 0.07, lo + 2.16 - Math.sin((i / 8) * Math.PI) * 0.16, z - 0.6 + i * 0.045, '#f0a020', 6);
    // The bed they got out of, the lamp beside it.
    b.rbox(1.9, 0.42, 1.5, back - 1.1, lo + 0.26, z - 1.45, '#d8d0bc', 0.08);
    b.rbox(1.3, 0.16, 1.54, back - 1.4, lo + 0.5, z - 1.45, '#8a4a5a', 0.07);
    b.cylinder(0.03, 0.4, back - 0.3, lo + 0.85, z - 0.5, '#8a6a3a', 6);
    this.add(b);
    const g = new GeoBuilder();
    g.cylinder(0.14, 0.2, back - 0.3, lo + 1.12, z - 0.5, '#ffd9a0', 10);
    const shade = this.add(g, true);
    const lamp = new THREE.PointLight('#ffcf94', 0, 5.5, 1.5);
    lamp.position.set(back - 0.7, lo + 1.7, z - 0.35);
    const phone = new THREE.PointLight('#9fc4ff', 0, 2.4, 1.6);
    phone.position.set(front + 0.12, lo + 1.45, z + 0.12);
    this.scene.add(lamp, phone);
    // Raj at the window with the phone, Tanvi behind his shoulder, Lara between them.
    const put = (look: Look, x: number, dz: number, yaw: number, mood: 'tense' | 'afraid'): Figure => {
      const f = new Figure(look, this.mat, this.glowMat);
      f.root.position.set(x, lo + 0.05, z + dz);
      f.root.rotation.y = yaw;
      f.setExpression(mood);
      this.scene.add(f.root);
      this.family.push(f);
      return f;
    };
    const raj = put({ ...(LOOKS.raj as Look), rightArm: true }, front + 0.62, 0.08, -Math.PI / 2 + 0.2, 'tense');
    put(LOOKS.tanvi as Look, front + 1.05, -0.4, -Math.PI / 2 - 0.1, 'tense');
    put(LOOKS.lara as Look, front + 0.52, -0.46, -Math.PI / 2 - 0.35, 'afraid');
    const set = new GeoBuilder();
    set.rbox(0.078, 0.158, 0.012, 0, 0, 0, '#16181c', 0.006);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.068, 0.146), new THREE.MeshBasicMaterial({ color: '#ff6a4a' }));
    const cell = new THREE.Group();
    cell.add(new THREE.Mesh(set.build(), this.mat), screen);
    screen.position.z = 0.0075;
    cell.position.set(0, -0.34, 0.06);
    cell.rotation.set(-1.2, 0, 0);
    raj.foreR.add(cell);
    raj.setGrip('R', 0.7);
    this.rajsRoom = { lamp, phone, shade, screen };
  }

  /** Behind the main menu: the family at the lookout above the city (see lookout.ts). */
  private buildMenu(paint?: string): void {
    this.len = Infinity;
    this.captions = [];
    this.lookout = new Lookout(this.scene, this.mat, this.glowMat, this.hemi!, this.moon!, paint);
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
    // steeper banks.
    const field = rollingField({ x: 0, z: -300, width: 1000, depth: 760, nx: 110, nz: 88, seed: 41, lift: 26, flatNear: roadDist, rock: '#5e646e', snow: '#e6edf5' });
    const land = [field.geo, snowRoad(along, '#eef3f8')];
    for (let i = 0; i < n; i++) {
      const a = along[i]!;
      const c = along[i + 1]!;
      const yaw = Math.atan2(c.x - a.x, c.z - a.z);
      const mx = (a.x + c.x) / 2;
      const mz = (a.z + c.z) / 2;
      const off = (d: number): [number, number] => [mx + Math.cos(yaw) * d, mz - Math.sin(yaw) * d];
      // Snow poles on the verge, orange and black, so the road shows when the snow covers it.
      if (i % 6 === 0) {
        for (const d of [-4.9, 4.9]) {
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
      [-470, 2000, 300, 230, 190, '#5d6573', '#f3f7fb', '#33463f'],
      [-640, 2400, 320, 360, 150, '#69758a', '#e9f0f7', null],
      [-860, 2900, 360, 520, 120, '#7a8aa0', '#e2ebf5', null],
    ];
    rows.forEach(([z, w, d, h, nx, rock, snow, forest], r) => {
      land.push(mountainRange({ x: (r - 1) * 120, z, width: w, depth: d, height: h, seed: 300 + r * 17, nx, nz: Math.round(nx * 0.3), rock, snow, forest, snowLine: 0.36 + r * 0.04 }));
    });
    const ground = mergeGeometries(land);
    for (const g of land) g.dispose();
    const earth = new THREE.Mesh(ground, snowMaterial());
    earth.receiveShadow = true;
    this.scene.add(earth);
    this.add(b);
    // The SUV, still going, headlights on in the blue light.
    this.suv = new THREE.Group();
    const ride = this.ride(paint, { top: '#5f7098', low: '#c8b4b8', ground: '#8a93a6' });
    this.suv.add(ride.group);
    ride.lamps(1);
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

  /** Raj's SUV for this scene: glossy paint, lamps that light, wheels that roll. */
  private ride(paint: string | undefined, sky: RideSky): SceneRide {
    const r = new SceneRide('rig', paint, this.mat, sky);
    this.suvRig = r.wheels;
    return r;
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

  /** The camp's gate, from outside it: see campScene.ts. */
  private buildCamp(kind: 'arrival' | 'gates', opts: { paint?: string; crew: number; campName: string; everyone: boolean }): void {
    this.captions = kind === 'gates'
      ? [
          { from: 0.3, to: GATES_AT.reel - 0.1, text: 'The generator catches. The floodlights burst on.' },
          { from: GATES_AT.reel + 0.1, to: GATES_AT.faces - 0.1, text: 'After three nights in the dark, they cannot bear it.' },
          { from: GATES_AT.gate + 0.3, to: GATES_AT.inside - 0.2, text: opts.everyone ? 'The gate grinds open, wide enough for everyone.' : 'The gate opens just wide enough for the SUV.' },
          { from: GATES_AT.shut, to: GATES_AT.out - 0.1, text: 'It slams shut behind them.' },
          {
            from: GATES_AT.out + 0.4, to: GATES_AT.end - 0.6,
            text: opts.everyone ? 'The people Raj helped on the road climb out inside the wire, together.' : 'Three of them and a dog, on their own feet, inside the wire.',
          },
        ]
      : [
          { from: 0.4, to: ARRIVAL_AT.cab - 0.1, text: `Day 3 · ${opts.campName}` },
          { from: ARRIVAL_AT.gate + 0.4, to: ARRIVAL_AT.turn - 0.2, text: 'The gate is shut. The floodlights are dark.' },
          { from: ARRIVAL_AT.tower, to: ARRIVAL_AT.wide - 0.1, text: 'A torch, up in the tower. Somebody is alive in there.' },
          { from: ARRIVAL_AT.wide + 0.4, to: ARRIVAL_AT.end - 0.4, text: 'But they are everywhere.' },
        ];
    this.len = kind === 'gates' ? GATES_AT.end : ARRIVAL_AT.end;
    this.camp = new CampScene(kind, this.scene, this.mat, this.glowMat, new SceneRide('rig', opts.paint, this.mat, NIGHT_SKY), this.hemi!, this.moon!, opts);
  }

  /** Advances and draws one frame. Returns false when the scene has ended. */
  draw(dt: number): boolean {
    if (!this.active) return false;
    this.t += dt;
    this.dt = dt;
    wind.setPlace(this.kind === 'menu' ? 'highway' : 'city');
    wind.update(dt);
    leafLight(this.leafGlow.value, this.domeNight, GeoBuilder.leafFine);
    // These nights are lit for people: leaves as bright as over the road would be the first thing seen.
    this.leafGlow.value.multiplyScalar(1 - 0.75 * this.domeNight);
    crowdClock.value = this.t;
    const t = this.t;
    this.lens = 45;
    this.drift = 1;
    if (this.kind === 'prologue') this.stepPrologue(t);
    else if (this.kind === 'menu') this.lookout!.step(t, this.camera);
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
        if (w.kind) {
          zombiePose(w.fig, w.kind, w.phase, t, { lunge: 0, stagger: 0, windup: 1, move: Math.sqrt(pace) });
          w.fig.unsnap(dt);
        }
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
    this.lamps?.update(this.camera, dt);
    if (this.warmNext) {
      this.warmNext = false;
      warmScene(this.gl, this.scene, this.camera);
    }
    clearBend();
    // The same picture whether it follows the menu, a drive by night or a drive by day.
    const was = this.gl.toneMappingExposure;
    this.gl.toneMappingExposure = 1.18;
    present(this.gl, this.scene, this.camera);
    this.gl.toneMappingExposure = was;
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
    const step = this.camPrev.distanceTo(c.position);
    const speed = step / Math.max(dt, 1e-3);
    // (Against its speed a frame ago: on a slow phone a drone at full speed covers metres in a frame,
    // and taken for cuts, they kept the whole flight in over the harbour dark.)
    const jumped = step > 1.5 && speed > Math.max(30, this.camSpeed * 2.5);
    if (!jumped) this.camSpeed = speed;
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
      { from: 12.2, to: 15.8, text: 'From the fourth floor they can see the gate. Something is coming through it.' },
    ];
    const b = new GeoBuilder();
    const glow = new GeoBuilder();
    // Courtyard: paving, a garden bed, parked cars and scooters, the gate at the front.
    b.box(60, 0.05, 60, 0, -0.03, -6, '#4a4844');
    for (let x = -10; x <= 10; x += 2) for (let z = -18; z <= 6; z += 2) b.box(1.9, 0.02, 1.9, x, 0.0, z, (x + z) % 4 === 0 ? '#5a5650' : '#56524c');
    b.box(6, 0.4, 2, 0, 0.2, -8, '#5a3f2a');
    b.surface = Surf.Leaf;
    for (let i = 0; i < 5; i++) b.puff(0.6, -2.4 + i * 1.2, 0.8, -8, i % 2 ? '#3f7a3a' : '#356f30', 1.1, i);
    b.surface = Surf.Generic;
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
            if ((f * 5 + k * 3) % 4 !== 0) roomWindow(b, glow, [0, 1], x, y + 1.4, z, 2.2, 1.5, f * 7 + k * 3, (f + k) % 3 === 0);
          } else {
            const z = cz + off;
            const x = cx + (face * w) / 2;
            b.box(1.2, 0.2, 3.2, x + face * 0.6, y + 0.2, z, '#b8ab90');
            b.box(0.08, 0.06, 3.2, x + face * 1.18, y + 1.2, z, '#4a4e58');
            b.box(0.06, 0.25, 3.2, x + face * 1.18, y + 0.42, z, '#9a8e76');
            for (let q = -1.5; q <= 1.5; q += 0.25) b.box(0.03, 0.75, 0.03, x + face * 1.18, y + 0.82, z + q, '#4a4e58');
            if ((f * 3 + k * 5) % 4 !== 1) roomWindow(b, glow, [face, 0], x, y + 1.4, z, 2.2, 1.5, f * 5 + k * 3 + 1, (f + k) % 3 === 0);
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
    const halo = new HaloLayer();
    spots.forEach(([x, y, z, ry], i) => {
      const fig = new Figure(looks[i % looks.length]!, this.mat, this.glowMat);
      fig.root.position.set(x, y + 0.3, z);
      fig.root.rotation.y = ry;
      fig.root.scale.setScalar(0.95);
      this.scene.add(fig.root);
      this.neighbours.push({ fig, phase: i * 1.7 });
      // The glow of the screen on the face: painted light, not a lamp apiece.
      halo.add(x + Math.sin(ry) * 0.32, y + 1.86, z + Math.cos(ry) * 0.32, 0.5, '#9fc0ff');
    });
    const glows = halo.build(0.7);
    if (glows) this.scene.add(glows);
    const lit = new THREE.PointLight('#b9ccf0', 5, 6, 1.4);
    lit.position.set(-0.5, 12.4, -14.6);
    this.scene.add(lit);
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
    mega.surface = Surf.None;
    // In his right hand, the horn pointing out along the raised forearm.
    mega.add(new THREE.CylinderGeometry(0.035, 0.125, 0.3, 18), '#d8d2c4', 0, -0.47, 0.04);
    mega.add(new THREE.CylinderGeometry(0.108, 0.108, 0.01, 18), '#4a4c50', 0, -0.622, 0.04);
    mega.add(new THREE.TorusGeometry(0.125, 0.011, 8, 22).rotateX(Math.PI / 2), '#c0392b', 0, -0.62, 0.04);
    mega.add(new THREE.CylinderGeometry(0.045, 0.045, 0.1, 12), '#3a3c42', 0, -0.29, 0.04);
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
    // The street outside the gate is the story's own, turned to run past the wall.
    const near: SightHook = { bare: false, clear: 1, build: () => undefined };
    this.street = new NightStreet(this.gl, this.mat, 7, { from: 48, blocks: 4, seed: 9310, hooks: new Map([0, 1, 2, 3].map((i) => [i, near])), litRate: 0.12, crowd: false });
    this.street.group.rotation.y = Math.PI / 2;
    this.street.group.position.z = 14.2;
    this.scene.add(this.street.group);
    const name = signMesh([{ title: 'SHANTI NIWAS', sub: 'Co-operative Housing Society · Sion, Mumbai', bg: '#1f3a6a', fg: '#f0e6c8', w: 6.2, h: 0.7, x: 0, y: 3.95, z: 6.93, ry: Math.PI }]);
    if (name) this.scene.add(name);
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

  /** The government parking, minutes after they chose their road: see escapeScene.ts. */
  private buildEscape(paint: string | undefined, campName: string): void {
    this.len = ESCAPE_AT.end;
    this.captions = [
      { from: 0.4, to: 3.2, text: 'Government parking, 3:31 in the morning. They are not alone in it.' },
      { from: ESCAPE_AT.key + 0.2, to: 6.4, text: 'Tanvi turns the dead Colonel’s key. The army SUV coughs once…' },
      { from: ESCAPE_AT.turn + 0.1, to: ESCAPE_AT.window - 0.2, text: '…and roars. Every one of them turns round.' },
      { from: ESCAPE_AT.wheels, to: ESCAPE_AT.street - 0.2, text: 'Raj puts his foot down.' },
      { from: ESCAPE_AT.road + 0.4, to: ESCAPE_AT.end - 0.3, text: campName ? `Out of Sion, into the rain. Somewhere ahead is ${campName}.` : 'Out of Sion, into the rain. The road out of Mumbai is open.' },
    ];
    this.escape = new EscapeScene(this.gl, this.scene, this.mat, this.glowMat, new SceneRide('rig', paint, this.mat, NIGHT_SKY), this.hemi!, this.moon!);
    this.buildRain();
    if (this.rain) this.rain.visible = false;
  }

  private stepEscape(t: number): void {
    const e = this.escape!;
    e.step(t, this.dt);
    this.shoot(e.reel, t);
    // Rain only outside: none falls under the slab.
    if (this.rain) this.rain.visible = e.outside;
    this.stepRain(t);
    this.sky.copy(e.outside ? PRO_CITY_GLOW : this.night);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(this.sky);
    fog.near = e.outside ? 26 : 40;
    fog.far = e.outside ? 170 : 220;
    e.commit(this.camera, this.gl.domElement.height);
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
    const near = closeUp('close', 8, () => [bx - 5.2, 11.05, bz - 1.45], [-1, -0.02, 0.2], 5.4, { push: 1.9, rise: 0.03 });
    return new Reel([
      // Straight down the line of the street, so the drop never passes through a building.
      crane('establish', 9, [-1.4, 44, 66], [-1.2, 12, 14], [0, 16, -60], [1, 1, -24], undefined, 'Mumbai, 2:47 in the morning'),
      custom('track', 7, (u, _l, out) => {
        const k = ease(u);
        const p = w();
        out.pos.set(lerp(-1.2, -2.0, k), lerp(12, 1.7, k), lerp(14, p.z + 5.2, k));
        out.look.set(p.x + 1, 1.4, p.z - 6);
      }, 'down behind the walker'),
      // Up the face of the building from across the road (never further out than the far kerb).
      crane('establish', 7, [bx - 18, 4, bz + 8.5], [bx - 15.5, 11.4, bz + 0.5], [bx - 6, 6, bz - 1.5], [bx - 6, 11.2, bz - 1.5], undefined, 'Raj, Tanvi and Lara asleep'),
      // In close on the lit window, a long lens, pushing in as the alerts come.
      custom('close', 8, (u, l, out) => {
        near.frame(u, l, out);
        // The alert is held up beside them (landscape) or below them (portrait): leave it that room.
        const far = out.pos.distanceTo(out.look);
        if (out.narrow) out.look.y -= far * 0.15;
        else out.look.z += far * 0.15 * Math.min(1.5, this.camera.aspect / 1.6);
      }, 'every phone screams at once'),
    ]);
  }

  /**
   * The courtyard: low on the watchman shouting into the megaphone; a crane up across the
   * balconies, neighbours on their phones; then over the family's shoulders, down at the gate.
   */
  private announceReel(): Reel {
    return new Reel([
      // A little under his eye line, the horn towards us, the lit street behind the gate.
      crane('track', 4.8, [-2.3, 1.35, 0.3], [-1.7, 1.75, 0.9], [0.45, 1.62, 3.5], [0.5, 1.7, 3.6], undefined, 'Shinde on the megaphone'),
      crane('establish', 5.4, [-1.5, 2.2, 0.5], [3.2, 7.4, 2], [0, 4, -12], [-1.4, 9, -16], undefined, 'the society group, the balconies'),
      // Their faces at the railing; then what they are looking at.
      custom('reaction', 2.2, (u, _l, out) => {
        out.pos.set(2.3 - 0.3 * u, 11.1 + 0.1 * u, -11.9 - 0.3 * u);
        out.look.set(-0.45, 11.3, -16.3);
        out.fov = 27;
      }, 'three faces at the railing'),
      custom('ots', 3.6, (u, _l, out) => {
        out.pos.set(-0.6, 12.1 - 0.2 * u, -15.1 + 1.2 * ease(u));
        out.look.set(1.3, 0.5, 6.8);
        out.fov = 27 - 5 * ease(u);
      }, 'it comes in through the gate'),
    ]);
  }

  private stepAnnounce(t: number): void {
    this.annReel ??= this.announceReel();
    this.shoot(this.annReel, t);
    // The watchman shouts: arm up, a little bounce.
    const w = this.watchman;
    if (w) {
      // Until he hears it behind him.
      const turn = ease((t - 13.4) / 0.7);
      w.root.rotation.y = Math.PI - 0.6 + 2.6 * turn;
      w.pose({ phase: 0, stride: 0, time: t });
      // The megaphone up at his mouth, turned a little across his body.
      w.armR.rotation.set(-1.55 + Math.sin(t * 6) * 0.06 + 1.1 * turn, 0, 0.12);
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
      f.torso.rotation.x = 0.16;
      f.head.rotation.x = 0.3;
      if (i === 2) f.armR.rotation.set(-1.2, 0, 0); // Lara points.
    });
    this.street!.update(t);
    this.sky.copy(PRO_CITY_GLOW);
    (this.scene.fog as THREE.Fog).color.copy(this.sky);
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
      m.color.set(on ? (Math.sin(t * 9 + w.position.y) > -0.2 ? '#cfe8ff' : '#7fa0d8') : '#232838');
    }
    this.sirens.forEach((p, i) => (p.intensity = Math.sin(t * 9 + i * Math.PI) > 0 ? 60 : 4));
    this.street!.update(t);
    // The city's own glow on the low cloud, so the roofs and the wet road stand out against it.
    this.sky.copy(PRO_CITY_GLOW);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(this.sky);
    fog.near = 30;
    fog.far = 210;
    this.stepRajsRoom(t);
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

  /** Dark; then the phone lights a face; then the bedside lamp, and all three of them. */
  private stepRajsRoom(t: number): void {
    const r = this.rajsRoom!;
    const rings = t > ALERT_AT[0]!;
    r.phone.intensity = rings ? 1.5 + 0.4 * Math.sin(t * 9) : 0;
    r.screen.visible = rings;
    const lit = t > ALERT_AT[0]! + 1.3;
    r.lamp.intensity = lit ? 7 : 0;
    r.shade.visible = lit;
    this.family.forEach((f, i) => {
      f.root.visible = rings;
      f.pose({ phase: 0, stride: 0, time: t + i * 1.7 });
      // Raj reads it; when the second one comes he looks up and out, at the street.
      const up = ease((t - ALERT_AT[1]! - 0.9 - i * 0.25) / 0.5);
      if (i === 0) {
        f.armR.rotation.set(-0.75, 0.1, -0.12);
        f.foreR.rotation.set(-1.25, 0, 0);
        f.head.rotation.x = 0.36 * (1 - up);
      } else f.head.rotation.y = (i === 1 ? 0.5 : 0.35) * (1 - up);
    });
  }

  private stepCamp(t: number, dt: number): void {
    const e = this.camp!;
    e.step(t, dt);
    this.shoot(e.reel, t);
    // With everyone in, the first light comes up behind the hills.
    const dawn = this.kind === 'gates' && this.everyone ? 0.34 * Math.max(0, Math.min(1, (t - GATES_AT.out) / 8)) : 0;
    this.sky.copy(CAMP_NIGHT).lerp(this.dawn, dawn);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(this.sky);
    fog.near = 30;
    fog.far = 210;
    e.commit(this.camera, this.gl.domElement.height);
  }

  dispose(): void {
    this.escape?.dispose();
    this.escape = null;
    this.camp = null;
    this.street?.dispose();
    this.street = null;
    this.rajsRoom = null;
    // Free the shader programs too: the menu backdrop otherwise keeps its own set compiled while
    // the game compiles another. A material used again later simply compiles again.
    const mats = new Set<THREE.Material>();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh || (o as THREE.Points).isPoints) m.geometry.dispose();
      // A lamp's shadow map is a picture on the GPU too.
      if ((o as THREE.Light).isLight) (o as THREE.Light).dispose();
      if (m.isMesh || (o as THREE.Points).isPoints) for (const mm of Array.isArray(m.material) ? m.material : [m.material]) if (mm) mats.add(mm);
    });
    for (const mm of mats) {
      // Boards and wire painted for this scene go with it (one shared with another is sent again).
      const map = (mm as THREE.MeshLambertMaterial).map;
      if (map instanceof THREE.CanvasTexture) map.dispose();
      mm.dispose();
    }
    if (this.rain) {
      this.rain.geometry.dispose();
      (this.rain.material as THREE.Material).dispose();
      this.rain = null;
    }
    for (const w of this.windows) (w.material as THREE.Material).dispose();
    this.windows = [];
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

/** City night in the SUV's paint: a dark sky, a little street glow low down. */
const NIGHT_SKY: RideSky = { top: '#141a2c', low: '#4a4a5c', ground: '#0c0c10', lamps: 0.5, night: true };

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
const GW_SUN = new THREE.Vector3(-0.22, 0.05, -1).normalize();
const GW_SUN_PATH = new THREE.Color('#ffb070');
/** What the harbour mirrors: the violet blue still left overhead. */
const GW_SEA_SKY = new THREE.Color('#566a96');
const PRO_CITY_GLOW = new THREE.Color('#2c2430');
/** The sky over the camp: open country, no city glow, a little lighter than the ground. */
const CAMP_NIGHT = new THREE.Color('#141a2c');

function lerp(a: number, b: number, k: number): number {
  return a + (b - a) * k;
}

function ease(k: number): number {
  const x = Math.max(0, Math.min(1, k));
  return x * x * (3 - 2 * x);
}
