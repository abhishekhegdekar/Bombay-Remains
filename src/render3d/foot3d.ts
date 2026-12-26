import * as THREE from 'three';
import { present, shadowRes, shadowSoft } from './post';
import { clearBend } from './bend';
import { warmScene } from './warm';
import { Ragdoll, RagdollPool } from './ragdoll';

/** One zombie's figure, and its ragdoll while it's down. */
/** Tanvi or Lara as drawn: where they are, their walk, and how far into each way of holding the arms. */
export interface Follower {
  fig: Figure;
  x: number;
  y: number;
  face: number;
  phase: number;
  stride: number;
  gap: number;
  turn: number;
  run: number;
  arms: { hold: number; clasp: number; hide: number; guard: number; point: number; pointA: number; shove: number; swing: number; low: number; work: number };
}

interface ZombieSlot {
  fig: Figure;
  type: string;
  variant: number;
  name?: string;
  puffed: boolean;
  rag: Ragdoll | null;
  /** Seconds since it was last hit, and from which side. */
  hitT: number;
  hitSide: number;
  /** Walk cycle, advanced by the ground it actually covers (so feet don't slide or tread air). */
  phase: number;
  /** 0 standing to 1 at its full walking speed, eased. */
  move: number;
  /** Where it was last frame, and the way it faces on screen (turns at a limited rate). */
  lx: number;
  ly: number;
  face: number;
  /** 0..1, eased: it has noticed Raj (snaps round on first sight, stays keen while it hunts). */
  alert: number;
  /** Turning rate (radians a second), eased. */
  turn: number;
}
import { CAMP_BACK_TENT_Y, CAMP_FIRES, DOWN_FOR, ZOMBIES, stairFlights, type FootLevel, type FootWorld, type LootKind } from '../systems/foot';
import { GeoBuilder } from './geo';
import { HaloLayer, SkyDome, skyFor } from './atmosphere';
import { FireLayer } from './fire';
import { DamSite, damState, stoneMaterial, type SiteAir } from './damSite';
import { dropCells, inCells } from './cells';
import { Clutter } from './clutter';
import { edgeGreen, farRound, tallGrass } from './footAround';
import { groundLife } from './groundLife';
import { Rng } from '../core/rng';
import { droppedItem, supplyCrate, trolley } from './footLitter';
import { Goods } from './goods';
import { Stairs } from './stairs';
import { Sling } from '../systems/sling';
import { BackWeapon } from './backWeapon';
import { addGrime } from './grime';
import { followShadow, seeStandIns } from './shadows';
import { CampPeople, type Marks } from './footCamp';
import { stainMesh } from './stains';
import { signMesh, type SignReq } from './checkpoints';
import { FrontDoor } from './frontDoor';
import { type Annex } from './footExits';
import { addSurfaces } from './surfaces';
import { dressWeapons, weaponModel } from './weapons';
import { addSway, leafLight, wind } from './wind';
import { WaterMaterial } from './water';
import { addHeroGlow, addHeroWindow, heroGlow, heroWindow, nightRim } from './seeThrough';
import { Falls } from './falls';
import { Butterflies } from './butterflies';
import { Outdoors, OUTSIDE, type Outside } from './outdoors';
import { BlobLayer, blobStrength } from './blobs';
import { addSteelGlint, glintUniforms } from './finish';
import { LightShafts } from './shafts';
import { crossesBox, LeaveWalk } from '../systems/leave';
import { FootTasks3D } from './footTasks3d';
import { Sunrise } from './sunrise';
import { TALL_PLACE_KINDS } from '../systems/footPlaces';
import { PLACES } from './footPlaces3d';
import { InHand } from './held';
import { boardPose, doorOpen, glowTexture, ParkedCar, SEATS } from './boarding';
import { Sheru, type SheruZombie, type Smell } from '../systems/sheru';
import { type Danger } from '../systems/wolfLight';
import { SenseMarks } from './senseMarks';
import { WolfAura } from './wolfAura';
import { DogJobs, type DogJob } from '../systems/dogJobs';
import type { DogOrder } from '../core/footControls';
import { Family } from '../systems/family';
import { ShoulderCam, TOP_TURN, turned, type FootView } from './views';
import { CrowdBuilder, crowdClock, crowdMesh, crowdRide } from './crowd';
import { Dog } from './dogRig';
import { Figure, wornLook, type Look } from './rig';
import { LOOKS, NIGHT_LOOKS } from './familyLooks';
import { flinch, zombieLook, zombiePose, type ZombieKind } from './zombieRig';
import { actPose, Hunt3D } from './hunt3d';
import { crouch, SNEAK_PACE, sneakArms } from './sneak';
import { namedFigure } from './namedDead';
import { buildFloor, buildShelf, buildCeiling, buildShafts, lowered, GATE_LAMP, RIVER_LAMP_Y, RIVER_LAMPS, ROADBLOCK_LAMPS } from './footBuild';
import { cutBy, Limbs, Spray } from './gore';
import { muzzle, hitFx, popText, hidePopups, updatePopups, POPUPS } from './footSparks';
import { drawFamily, resetSheru, drawWolf, drawSheru, leavers, resetRide } from './footPack';

/** The gate towers' floodlights, once the power is back. */
const FLOOD = 160;

const DAY_LIGHT: Record<'dawn' | 'day' | 'dusk', { sky: string; hemi: string; ground: string; hemiI: number; sun: string; sunI: number; fogNear: number; exposure: number }> = {
  dawn: { sky: '#d8c0ae', hemi: '#ffe2c8', ground: '#5a4a3a', hemiI: 1.5, sun: '#ffc890', sunI: 1.9, fogNear: 20, exposure: 1.05 },
  day: { sky: '#b4cadc', hemi: '#eaf2ff', ground: '#6a5e48', hemiI: 1.7, sun: '#fff4e0', sunI: 2.4, fogNear: 26, exposure: 1.1 },
  dusk: { sky: '#c99a80', hemi: '#f6d2c0', ground: '#4a3a34', hemiI: 1.3, sun: '#ffb48c', sunI: 1.8, fogNear: 20, exposure: 1.0 },
};
const LOOT_COLOUR: Record<LootKind, string> = {
  scrap: '#9aa2aa', fuel: '#c8281f', med: '#f4f2ee', inhaler: '#2e6fb7', keys: '#ffc21a', tools: '#e0602a', part: '#3fd07a', jack: '#ffc21a',
  phone: '#4fb0c6', torch: '#f2c230', clue: '#e8dcc0', pistol: '#ff9a3a', ammo: '#d9a441',
};

/** How far down each flight of the building's stairs goes, metres. */
const FLIGHT_DROP = 1.6;

/** Where the moon sits relative to the point it lights. */
const MOON_OFFSET = new THREE.Vector3(-8, 20, 6);
/** What a lake has of the sky straight above it. */
const DEEP_SKY = new THREE.Color('#2f7fd6');
/** What the river mirrors at night: the sky behind it is all but black. */
const NIGHT_WATER = new THREE.Color('#22304c');
const TALL_KINDS = new Set([0, 2, 3, 5, 7, 9, 10, 21, 23, 26, 31, 32, ...TALL_PLACE_KINDS]);

/** What a scene played in the place itself says about the people in it (see wolfFilm.ts). */
export interface FootFilm {
  /** How much of the light is in Sheru, and whether the great wolf stands about him. */
  readonly light: number;
  readonly big: boolean;
  /** 0..1: how far his nose is up. */
  readonly howl: number;
  /** How bright the rest of it is: 1 as it always is here. */
  readonly dim: number;
  dog(dt: number): void;
  raj(fig: Figure, at: THREE.Object3D): void;
  frame(camera: THREE.PerspectiveCamera, portrait: boolean): void;
}

/** What is in the air at a place on foot. */
function outsideOf(l: FootLevel): Outside {
  switch (l.layout) {
    case 'temple': return 'temple';
    case 'falls': return 'ghat';
    case 'shore': return l.shore === 'river' ? 'river' : 'coast';
    case 'camp':
    case 'gates': return 'camp';
    case 'house': return l.look === 'villa' ? 'coast' : 'village';
    case 'dam': return 'ghat';
    default: return 'highway';
  }
}

export class Foot3D {
  readonly scene = new THREE.Scene();
  /** The ceiling indoors and its light fittings: drawn only when the camera is down in the room. */
  ceiling: THREE.Mesh | null = null;
  ceilGlow: THREE.Mesh | null = null;
  /** Dusty light shafts under the fittings and through the windows, indoors. */
  shafts: LightShafts | null = null;
  /** Off on Low graphics (set by main). */
  shaftsOn = true;
  /** Ceiling fans in the flat and the apartment lobby: their blades turn slowly (the power flickers). */
  readonly fans: THREE.Object3D[] = [];
  /** Contact patches under the zombies, one draw for them all (the living have their own). */
  private readonly zBlobs = new BlobLayer(48);
  /** Compile every shader of a freshly built level before its first frame. */
  private warmNext = true;
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.3, 200);
  private readonly moonAim = new THREE.Vector3();
  readonly mat = (() => {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    addHeroGlow(m);
    return m;
  })();
  readonly glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  /** Weapons: smooth shaded, bare steel reflecting the room and flashing as it turns. */
  private readonly weaponMat = (() => {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    addSteelGlint(m);
    dressWeapons(m);
    return m;
  })();
  /** The light in the leaves here (none on Low). */
  private readonly leafGlow = { value: new THREE.Color(0) };
  /** The level's floors, walls and props: the same look plus procedural grime (characters stay clean). */
  readonly levelMat = (() => {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    addSway(m, this.leafGlow, { value: 40 });
    addGrime(m, 0.85);
    addSurfaces(m);
    addHeroWindow(m);
    return m;
  })();
  private level: THREE.Group | null = null;
  /** The painted boards of the level, in one mesh. */
  readonly signs: SignReq[] = [];
  private signMesh: THREE.Mesh | null = null;
  /** The place beyond the way out, and how deep the bay is where the family came in (both indoors only). */
  annex: Annex | null = null;
  entry = 0;
  private glow: THREE.Mesh | null = null;
  private readonly raj = new THREE.Group();
  private rajFig!: Figure;
  /** Off Tanvi's belt. */
  wrench!: InHand;
  /** How worn the family's clothes are (by chapter). */
  private wear = 0;
  /** They are still in their night clothes. */
  private night = false;
  /** Where the swing points Raj's right arm (an unparented helper: only its rotation is used). */
  private readonly arm = new THREE.Group();
  /** The weapon in Raj's right hand: a child of his forearm, at the palm. */
  private readonly grip = new THREE.Group();
  private readonly armFrom: THREE.Quaternion[] = [];
  private wasAiming = false;
  private readonly swingQ = new THREE.Quaternion();
  /** Turns the helper's +z (where the weapon points) onto the arm's hanging -y. */
  private static readonly ARM_DOWN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  sheru!: Dog;
  /** Tanvi and Lara, following Raj down through the building. */
  readonly followers: Follower[] = [];
  /** Tanvi and Lara's minds (systems/family.ts), and the level they were last set up for. */
  readonly family = new Family();
  familyFor: FootLevel | null = null;
  /** Sheru's mind (systems/sheru.ts) and the legs that carry it. */
  readonly mind = new Sheru();
  /** What he does when he is asked. */
  readonly jobs = new DogJobs(this.mind);
  readonly dog = this.mind.legs;
  aura!: WolfAura;
  sense!: SenseMarks;
  /** What is coming for Raj, by Sheru's nose; and seconds since there was last anything. */
  readonly near: Danger[] = [];
  quietFor = 9;
  alarmT = 0;
  /** A scene played where they are (wolfFilm.ts): it moves them, poses them and holds the camera. */
  film: FootFilm | null = null;
  smells: Smell[] = [];
  /** Top view (the classic) or over Raj's shoulder (see views.ts). */
  footView: FootView = 'top';
  private readonly shoulder = new ShoulderCam();
  /** Seconds since the player last turned the third-person camera by hand. */
  private camHeld = 9;
  readonly dogWorld = { blocked: (x: number, y: number, r: number) => this.world.blocked(x, y, r), width: 1, depth: 1 };
  readonly dogNear: SheruZombie[] = [];
  readonly dogLast = { x: 0, y: 0 };
  private readonly ndc = new THREE.Vector3();
  readonly dogSeen = (x: number, y: number): boolean => this.onScreen(x - this.world.level.width / 2, -y);
  dogFace = 0;
  dogPhase = 0;
  dogStride = 0;
  /** Seconds until Sheru can grab another zombie's leg. */
  biteCd = 6;
  /** Seconds left of a bite hold (he stands his ground, tugging). */
  biting = 0;
  /** How far into each posture he is, eased so nothing snaps. */
  readonly mood = { run: 0, sit: 0, lie: 0, sniff: 0, alert: 0, growl: 0, mark: 0, wag: 0.6, look: 0 };
  private walkPhase = 0;
  private stride = 0;
  private slingNew = true;
  /** Raj's shown heading: it turns toward his facing instead of snapping, and he banks into turns. */
  private rajYaw = Number.NaN;
  private rajTurn = 0;
  /** 0..1: weapon up and knees bent, with a zombie close. */
  private readyK = 0;
  /** Called when Sheru barks or growls, for the sound. */
  onBark: ((kind: 'bark' | 'growl') => void) | null = null;
  private armMeshes!: Record<'bat' | 'machete' | 'axe', THREE.Mesh>;
  /** When the weapon is in his hand and when it hangs on his back, and the same three weapons hung there. */
  readonly sling = new Sling();
  private back!: BackWeapon;
  /** The pistol in Raj's hand while he aims, a muzzle flash and a tracer for each shot. */
  private pistol!: THREE.Mesh;
  /** The top view's pointer: chevrons on the ground at Raj's feet, towards where to go. */
  private readonly way = new THREE.Group();
  readonly flash: THREE.Mesh;
  readonly tracer: THREE.Mesh;
  flashT = 0;
  /** The sea, river or pool on the open-air levels: the moving water shader the drives use. */
  private readonly waterMat = new WaterMaterial();
  falls: Falls | null = null;
  butterflies: Butterflies | null = null;
  /** The leaves and birds of a place in the open; `outside` is null within walls. */
  private readonly outdoors = new Outdoors();
  private outside: Outside | null = null;
  private readonly walkers: Array<{ x: number; z: number }> = [];
  private water: THREE.Mesh | null = null;
  /** The camp's survivors going about their day: one animated crowd mesh (idle, shifting, looking about). */
  private people: THREE.Mesh | null = null;
  peopleB: CrowdBuilder | null = null;
  /** The lighthouse's two beams, turning over the sea (only on the headland). */
  private readonly beam: THREE.Group;
  lampAt: [number, number, number] | null = null;
  waterGeo: THREE.BufferGeometry | null = null;
  private readonly zombieMeshes: Array<ZombieSlot> = [];
  /** At most 6 bodies simulate at once; older ones freeze where they lie. */
  private readonly ragdolls = new RagdollPool(6);
  /** What blows throw up, and what blades take off. */
  readonly spray = new Spray();
  private readonly limbs: Limbs;
  /** Blood setting: off shows dust only. */
  blood = false;
  private readonly crateMeshes: Array<{ g: THREE.Group; bar: THREE.Mesh; lid: THREE.Mesh }> = [];
  private readonly exit: THREE.Mesh;
  readonly hazards: THREE.Group;
  private readonly hazardMat: THREE.MeshBasicMaterial;
  readonly headlights: THREE.Group;
  readonly headMat: THREE.MeshBasicMaterial;
  /** The SUV of this level, when the family leaves in it. */
  ride: ParkedCar | null = null;
  rideSeats: THREE.Group[] = [];
  /** Whoever waits in it breathes, blinks and looks about. */
  rideLife: ((t: number) => void) | null = null;
  rideHome = false;
  /** The others' own way out, once Raj has left: Tanvi, Lara, Sheru. */
  readonly leaving = new Map<'tanvi' | 'lara' | 'sheru', LeaveWalk>();
  leftAt: { x: number; y: number; alive: boolean } | null = null;
  /** 0..1: how far the top view has come down for the way out. */
  private leaveK = 0;
  private lastT = -1;
  private lastPx = Number.NaN;
  private lastPz = 0;
  /** Raj's speed over the ground as drawn (m/s): his legs keep to it. */
  private rajSpeed = 0;
  private readonly torch: THREE.SpotLight;
  private readonly tubes: THREE.PointLight[] = [];
  /** Soft glows round the outdoor lamps and fires. */
  readonly halos = new HaloLayer();
  /** Ruts, oil, damp and standing water: soft marks over the floor. */
  readonly marks: Marks = { stains: [], trails: [] };
  private marksMesh: THREE.Mesh | null = null;
  readonly campers = new CampPeople();
  /** The flames themselves: drums, tyres, the cooking fire. */
  readonly fires = new FireLayer();
  /** Outdoors: the sky, and the hills and towns beyond the fog. */
  private sky: SkyDome | null = null;
  private far: THREE.Mesh | null = null;
  /** The air's colour for this level: the fog, the horizon and the background. */
  private readonly air = new THREE.Color('#0f1116');
  private readonly sunrise: Sunrise;
  /** The country round the dam, with its lake and its gates (made with the level, gone with it). */
  private site: DamSite | null = null;
  private readonly siteMat = stoneMaterial();
  private readonly siteAir: SiteAir;
  private readonly siteState: { gates: number[]; siren: boolean } = { gates: [0, 0, 0], siren: false };
  readonly popEls: HTMLDivElement[] = [];
  readonly popLife = new Float32Array(POPUPS);
  /** Half the width of each on the screen, once measured. */
  readonly popWide = new Float32Array(POPUPS);
  readonly popPos: THREE.Vector3[] = [];
  popNext = 0;
  readonly tmp = new THREE.Vector3();
  w = 1;
  h = 1;
  time = 0;
  private shake = 0;
  /** 1 normal; lower with the Less camera shake setting. */
  shakeScale = 1;
  private hurtFlash = 0;
  private builtFor: FootWorld | null = null;
  private layoutKey = '';

  constructor(readonly gl: THREE.WebGLRenderer, readonly world: FootWorld, host: HTMLElement) {
    this.scene.background = new THREE.Color('#0f1116');
    this.scene.fog = new THREE.Fog('#0f1116', 22, 48);
    this.hemi = new THREE.HemisphereLight('#8fa0c8', '#2a2622', 0.9);
    this.scene.add(this.hemi);
    const moon = new THREE.DirectionalLight('#a9bcff', 0.9);
    moon.position.set(-8, 20, 6);
    moon.castShadow = true;
    seeStandIns(moon);
    moon.shadow.camera.left = -20;
    moon.shadow.camera.right = 20;
    moon.shadow.camera.top = 24;
    moon.shadow.camera.bottom = -24;
    // Finer, soft-edged shadows on desktops (the box is 40 x 48 m: 1024 texels left them blocky);
    // phones keep the lighter map.
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    moon.shadow.mapSize.setScalar(shadowRes(coarse));
    moon.shadow.radius = shadowSoft(2.5);
    // A tight near/far range keeps the shadow depth precise (the default reaches 500 m).
    moon.shadow.camera.near = 1;
    moon.shadow.camera.far = 60;
    // Without a bias, flat floors and shelves shadow themselves in speckled stripes (shadow acne)
    // that swim as the camera moves: the flicker seen in shops and the mall.
    moon.shadow.bias = -0.0006;
    moon.shadow.normalBias = 0.03;
    this.scene.add(moon, moon.target);
    this.moon = moon;

    {
      // A star of crossed petals for the flash, and a thin streak for the tracer; both unlit.
      const g = new GeoBuilder();
      for (const a of [0, Math.PI / 3, (2 * Math.PI) / 3]) g.ellipsoid(0.05, 0.05, 0.2, 0, 0, 0.12, '#ffe7a0', 6, 0, 0, a);
      g.ellipsoid(0.09, 0.09, 0.09, 0, 0, 0.02, '#fff6d8', 8);
      this.flash = new THREE.Mesh(g.build(), this.glowMat);
      const t = new GeoBuilder();
      t.box(0.014, 0.014, 1, 0, 0, 0.5, '#fff0c8');
      this.tracer = new THREE.Mesh(t.build(), this.glowMat);
      this.flash.visible = this.tracer.visible = false;
      // Two chevrons laid on the ground, one behind the other, far enough out to clear his own head.
      const w = new GeoBuilder();
      for (const [z, k] of [[2.1, 1], [2.36, 0.72]] as const) for (const q of [-1, 1]) w.box(0.085, 0.012, 0.34 * k, q * 0.105 * k, 0.03, z - 0.12 * k, '#ffc53a', 0, -q * 0.72, 0);
      this.way.add(new THREE.Mesh(w.build(), this.glowMat));
      this.way.visible = false;
      this.scene.add(this.flash, this.tracer, this.way);
    }
    {
      // Two long, faint cones of light back to back, added on top of the scene.
      const mat = new THREE.MeshBasicMaterial({ color: '#fff2c0', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
      this.beam = new THREE.Group();
      for (const s of [-1, 1]) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 34, 16, 1, true), mat);
        cone.rotation.z = (s * Math.PI) / 2;
        cone.position.x = s * 17;
        this.beam.add(cone);
      }
      this.beam.visible = false;
      this.scene.add(this.beam);
    }
    this.scene.add(this.raj);
    this.torch = new THREE.SpotLight('#fff1c8', 60, 16, 0.6, 0.55, 1.3);
    // On High the torch casts shadows: zombies throw long shapes away from its beam. Bodies cast
    // with their cheap stand-ins, as for the moon.
    seeStandIns(this.torch);
    this.torch.shadow.mapSize.setScalar(1024);
    this.torch.shadow.camera.near = 0.3;
    this.torch.shadow.camera.far = 16;
    this.torch.shadow.bias = -0.0006;
    this.torch.shadow.normalBias = 0.02;
    this.torch.shadow.radius = 3;
    this.scene.add(this.torch, this.torch.target);

    this.limbs = new Limbs(this.scene);
    this.scene.add(this.spray.mesh);

    // The way out: a soft pool of warm light on the ground, only once it is open.
    const glow = glowTexture();
    const exitGeo = new THREE.PlaneGeometry(4.6, 3.4);
    exitGeo.rotateX(-Math.PI / 2);
    this.exit = new THREE.Mesh(exitGeo, new THREE.MeshBasicMaterial({ color: '#ffd9a0', map: glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.exit.visible = false;
    this.scene.add(this.exit);
    // The SUV's hazard lights, blinking to call him over, and its headlights once he is in.
    const lampGeo = new THREE.PlaneGeometry(0.7, 0.7);
    this.hazards = new THREE.Group();
    this.hazardMat = new THREE.MeshBasicMaterial({ color: '#ffa030', map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const m = new THREE.Mesh(lampGeo, this.hazardMat);
      m.position.set(sx * 0.8, 0.86, sz * 2.42);
      m.rotation.y = sx * sz * 0.78;
      this.hazards.add(m);
    }
    this.headlights = new THREE.Group();
    this.headMat = new THREE.MeshBasicMaterial({ color: '#fff0cc', map: glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const poolGeo2 = new THREE.PlaneGeometry(3.6, 9).rotateX(-Math.PI / 2);
    const poolM = new THREE.Mesh(poolGeo2, this.headMat);
    poolM.position.set(0, 0.05, -6.2);
    this.headlights.add(poolM);
    this.genLamp = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), new THREE.MeshBasicMaterial({ color: '#ff3a2a' }));
    this.flood = new THREE.SpotLight('#f4f8ff', 0, 40, 0.9, 0.5, 1.2);
    this.scene.add(this.genLamp, this.flood, this.flood.target, this.campers.group);

    this.sunrise = new Sunrise(this.scene, this.hemi, this.moon);
    this.siteAir = { air: new THREE.Color(), sky: new THREE.Color(), sun: this.moon, hemi: this.hemi };
    this.tasks = new FootTasks3D(this.scene, world, this.mat, this.glowMat, this.hemi, this.moon);
    this.hunt = new Hunt3D(this.scene, world, this.mat);
    this.tasks.floor = (z) => -(this.stairs?.down(-z) ?? 0);

    const layer = document.createElement('div');
    layer.className = 'popups';
    host.appendChild(layer);
    for (let i = 0; i < POPUPS; i++) {
      const el = document.createElement('div');
      el.className = 'popup';
      el.hidden = true;
      layer.appendChild(el);
      this.popEls.push(el);
      this.popPos.push(new THREE.Vector3());
    }
  }

  /** What the level's mission looks like. */
  private readonly tasks: FootTasks3D;
  /** Marks over their heads, stones, petrol and signs on the ground. */
  readonly hunt: Hunt3D;
  private readonly moon: THREE.DirectionalLight;
  private readonly genLamp: THREE.Mesh;
  private readonly flood: THREE.SpotLight;
  private readonly hemi: THREE.HemisphereLight;

  /** What they have on: their night clothes at home, or what they travel in. */
  private get clothes(): Record<'raj' | 'tanvi' | 'lara', Look> {
    return this.night ? NIGHT_LOOKS : LOOKS;
  }

  /** Raj, his weapons, the family and Sheru: made for the first stop on foot, not while the game loads. */
  private castAll(): void {
    if (this.rajFig) return;
    this.rajFig = new Figure(armed(wornLook(this.clothes.raj, this.wear)), this.mat, this.glowMat);
    this.raj.add(this.rajFig.root);
    this.armMeshes = {
      bat: new THREE.Mesh(weaponModel('bat'), this.weaponMat),
      machete: new THREE.Mesh(weaponModel('machete'), this.weaponMat),
      axe: new THREE.Mesh(weaponModel('axe'), this.weaponMat),
    };
    this.pistol = new THREE.Mesh(weaponModel('pistol'), this.weaponMat);
    this.pistol.visible = false;
    // Up and back in the fist, so the palm fills the grip and the first finger meets the trigger.
    this.pistol.position.set(0, 0.045, -0.03);
    for (const m of [...Object.values(this.armMeshes), this.pistol]) {
      m.castShadow = true;
      this.grip.add(m);
    }
    this.rajFig.handR.add(this.grip);
    this.grip.position.copy(this.rajFig.holdR);
    this.rajFig.setGrip('R', 1);
    this.back = new BackWeapon(this.armMeshes, this.mat, this.rajFig.trunk);
    this.rajFig.torso.add(this.back.group, this.back.belt);
    this.sheru = new Dog(this.mat);
    this.scene.add(this.sheru.root);
    this.aura = new WolfAura(this.scene, this.sheru);
    this.sense = new SenseMarks(this.scene);
    for (const [look, gap] of [[this.clothes.tanvi, 1.5], [this.clothes.lara, 2.7]] as Array<[Look, number]>) {
      const fig = new Figure(wornLook(look, this.wear), this.mat, this.glowMat);
      fig.root.visible = false;
      this.scene.add(fig.root);
      this.followers.push({ fig, x: 0, y: 0, face: 0, phase: 0, stride: 0, gap, turn: 0, run: 0, arms: { hold: 0, clasp: 0, hide: 0, guard: 0, point: 0, pointA: 0, shove: 0, swing: 0, low: 0, work: 0 } });
      if (!this.wrench) this.wrench = this.wrenchFor(fig);
    }
  }

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Rebuilds the floor, shelves and pools of meshes for the current layout. */
  private build(): void {
    const fw = this.world;
    this.builtFor = fw;
    const { width: W, depth: D } = fw.level;
    const ox = -W / 2;
    const b = new GeoBuilder();
    const g = new GeoBuilder();
    this.peopleB = new CrowdBuilder();
    this.genAt = null;
    this.familyFor = null;
    if (this.rig) this.rig.visible = false;
    this.ride = null;
    fw.way = null;
    this.dogWorld.width = fw.level.width;
    this.dogWorld.depth = fw.level.depth;
    resetSheru(this);
    this.biting = 0;
    this.biteCd = 6;
    this.rajYaw = Number.NaN;
    this.rajTurn = 0;
    this.readyK = 0;
    const layout = fw.level.layout;
    const place = PLACES[layout];
    const indoor = place?.indoor || layout === 'mall' || layout === 'apartment' || layout === 'flat' || layout === 'stairwell';
    // Daylight for the places to explore; the night levels keep the moon and Raj's torch.
    const day = fw.level.time ? DAY_LIGHT[fw.level.time] : null;
    this.hemi.color.set(day ? day.hemi : '#8fa0c8');
    this.hemi.groundColor.set(day ? day.ground : '#38364a');
    this.hemi.intensity = day ? day.hemiI : indoor ? 1.05 : 1.35;
    this.moon.color.set(day ? day.sun : '#a9bcff');
    this.moon.intensity = day ? day.sunI : 1.35;
    // What steel on the weapons reflects: the lit ceiling indoors, the sky outside, and the key light.
    glintUniforms.uGlintTop.value.set(day ? day.hemi : '#8fa0c8').lerp(new THREE.Color(indoor ? '#e8e4dc' : '#ffffff'), indoor ? 0.55 : day ? 0.3 : 0.1);
    glintUniforms.uGlintLow.value.set(day ? day.ground : '#2a2622').multiplyScalar(0.5);
    glintUniforms.uGlintCol.value.set(indoor ? '#fff2dc' : day ? day.sun : '#c8d4ff');
    const fog = this.scene.fog as THREE.Fog;
    const wide = !!place?.wide;
    fog.near = day && !wide ? day.fogNear : (place?.fog[0] ?? 22);
    fog.far = day && !wide ? 70 : (place?.fog[1] ?? 48);
    this.sunrise.reset();
    this.waterGeo = null;
    this.falls?.dispose();
    this.falls = null;
    this.butterflies?.dispose();
    this.butterflies = null;
    this.lampAt = null;
    this.signs.length = 0;
    this.stairs = layout === 'stairwell' ? new Stairs(stairFlights(D), FLIGHT_DROP) : null;
    this.dropGoods();
    const goods = (this.goods = new Goods());
    if (this.fires.mesh) this.scene.remove(this.fires.mesh);
    this.fires.dispose();
    if (this.halos.mesh) this.scene.remove(this.halos.mesh);
    this.halos.dispose();
    this.campers.dispose();
    this.marks.stains.length = this.marks.trails.length = 0;
    this.air.set(day ? day.sky : place ? place.air : indoor ? '#0f1116' : layout === 'roadblock' ? '#131722' : '#151b29');
    this.buildAround(indoor);
    buildFloor(this, b, g, W, D);
    if (!indoor && !wide) {
      edgeGreen(b, fw.level, W * 3 + D);
      tallGrass(b, fw.level, (x, y) => !fw.blocked(x, y, 0.35));
      groundLife(b, this.marks, fw.level, new Rng(W * 5 + D * 3), (x, z, r) => !fw.blocked(x - ox, -z, r));
    }
    this.outside = indoor || !this.sky?.mesh.visible ? null : outsideOf(fw.level);
    this.outdoors.set(this.outside, {
      night: !day,
      yard: layout === 'temple' ? { x: -4.6, z: -D + 13.4, r: 1.7, n: 9 } : layout === 'shore' && fw.level.shore === 'river' ? { x: W / 2 - 7.5, z: -D + 8.5, r: 1.6 } : undefined,
    });
    if (this.outside) this.scene.add(this.outdoors.root);
    else this.outdoors.root.removeFromParent();
    leafLight(this.leafGlow.value, day ? 0 : 1, GeoBuilder.leafFine);
    // (buildFloor sets lampAt when the level has a lighthouse.)
    const lamp = this.lampAt as [number, number, number] | null;
    this.beam.visible = !!lamp;
    if (lamp) this.beam.position.set(lamp[0], lamp[1], lamp[2]);
    for (const sh of [...fw.shelves, ...fw.decor]) buildShelf(this, b, g, ox + sh.x, -sh.y, sh.hw, sh.hh, sh.kind, sh.x, sh.y);
    // Things people dropped as they ran: bags, cases, bottles and papers, not loose coloured blocks.
    for (let i = 0; i < (layout === 'flat' || layout === 'house' ? 0 : 12); i++) {
      const x = ox + ((i * 7.3) % (W - 2)) + 1;
      const y = 8 + ((i * 11.7) % (D - 10));
      if (fw.blocked(x - ox, y, 0.4)) continue;
      droppedItem(b, i, x, -y, i * 0.7);
    }
    // Shopping trolleys left mid-aisle, goods knocked off the shelves, a red emergency strip.
    if (layout === 'mall') {
      fw.things.forEach((t, i) => t.kind === 'trolley' && trolley(b, goods, i, ox + t.x, -t.y, t.turn));
      for (let i = 0; i < 18; i++) {
        const x = ox + ((i * 5.3) % (W - 2)) + 1;
        const y = 5 + ((i * 7.9) % (D - 8));
        if (fw.blocked(x - ox, y, 0.25)) continue;
        // A few together, as they came off the shelf: packets on their backs, a bottle rolled away.
        for (let k = 0; k < 3; k++) goods.pack(i * 5 + k * 3, x + Math.sin(i + k * 2.1) * 0.24, k * 0.004, -y + Math.cos(i * 2 + k * 2.1) * 0.22, i + k * 1.3, -Math.PI / 2, 1, 0.9);
        if (i % 3 === 0) goods.bottle(i, x + 0.35, 0.05, -y - 0.2, i, Math.PI / 2, 0.9);
      }
      for (const sx of [-1, 1]) g.box(0.05, 0.08, D * 0.8, sx * (W / 2 - 0.02), 3.4, -D / 2, '#ff3a2a');
    } else if (!indoor) {
      // Things people dropped as they ran.
      for (let i = 0; i < 10; i++) {
        const x = ox + ((i * 6.7) % (W - 2)) + 1;
        const y = 4 + ((i * 9.3) % (D - 6));
        if (fw.blocked(x - ox, y, 0.4)) continue;
        droppedItem(b, i + 5, x, -y, i);
      }
    }
    if (this.level) {
      this.scene.remove(this.level);
      dropCells(this.level);
    }
    this.glow?.geometry.dispose();
    this.level = inCells(lowered(this, b.build(true)), this.levelMat, 22);
    for (const m of this.level.children) m.castShadow = m.receiveShadow = true;
    this.scene.add(this.level);
    if (!this.glow) {
      this.glow = new THREE.Mesh(lowered(this, g.build()), this.glowMat);
      this.scene.add(this.glow);
    } else this.glow.geometry = lowered(this, g.build());
    if (this.marksMesh) {
      this.scene.remove(this.marksMesh);
      this.marksMesh.geometry.dispose();
      (this.marksMesh.material as THREE.Material).dispose();
    }
    // Still water shows the sky: at night a little of the moon and the lamps as well, or it reads as a hole.
    this.marksMesh = stainMesh(this.marks.stains, this.marks.trails, day ? this.air : this.air.clone().lerp(new THREE.Color('#9fb0d8'), 0.32));
    if (this.marksMesh) this.scene.add(this.marksMesh);
    this.goodsMesh = goods.build();
    if (this.goodsMesh) this.scene.add(this.goodsMesh);
    if (this.people) {
      this.scene.remove(this.people);
      this.people.geometry.dispose();
      this.people = null;
    }
    if (this.peopleB && !this.peopleB.empty) {
      this.people = crowdMesh(this.peopleB.build());
      this.scene.add(this.people);
    }
    this.peopleB = null;
    if (this.water) {
      this.scene.remove(this.water);
      this.water.geometry.dispose();
      this.water = null;
    }
    if (this.waterGeo) {
      this.water = new THREE.Mesh(this.waterGeo, this.waterMat);
      this.water.receiveShadow = false;
      this.scene.add(this.water);
    }
    // Point lights: tube lights indoors, canopy lamps at the pump, burning barrels at the gates.
    for (const l of this.tubes) this.scene.remove(l);
    this.tubes.length = 0;
    const lights: Array<[number, number, string, number]> =
      place ? place.lamps(fw.level)
      : layout === 'mall' ? [[-W / 4, 8, '#dfe6ff', 14], [W / 4, 15, '#dfe6ff', 14], [-W / 4, 22, '#dfe6ff', 14], [W / 4, 29, '#dfe6ff', 14], [1.6, -2.4, '#ffd9a0', 36]]
      : layout === 'apartment' ? [[0, 3, '#ffe2b0', 10], [-W / 2 + 3.5, 7.5, '#ffcf8a', 7], [-3, 18, '#dfe6ff', 10], [3, 24.5, '#dfe6ff', 9], [0, D + 3, '#ffe2b0', 12]]
      // The flat: the bedside lamp, the TV's cold glow, the kitchen tube, and the hall bulb by the door.
      : layout === 'flat' ? [[0, 2, '#ffcf8a', 7], [-W / 2 + 1.2, 9.5, '#8fb4ff', 9], [W / 2 - 1.5, 9, '#e8f0ff', 6], [0, D - 1.5, '#ffe2b0', 6]]
      // The stairwell: one dim tube per landing, the middle one dying.
      : layout === 'stairwell' ? [[0, 4, '#dfe6ff', 6], [0, 15, '#dfe6ff', 6], [0, 26, '#dfe6ff', 5], [0, D - 0.5, '#ffe2b0', 8]]
      // Street lamps on the shoulders (the second one dying), and the burning tyres far ahead.
      // (By the white lorry, its cold light over the tarmac instead of the far lamp, and the red one that turns on its roof.)
      : fw.level.look === 'siren' ? [...ROADBLOCK_LAMPS(W).slice(0, 2), [4, D - 3, '#ff9a40', 14], [W / 2 - 6.6, D - 12.6, '#cfe6ff', 20], [W / 2 - 7.4, D - 11, '#ff3a2a', 0]]
      : layout === 'roadblock' ? [...ROADBLOCK_LAMPS(W), [4, D - 3, '#ff9a40', 14]]
      : layout === 'pump' ? [[-6, 11, '#f4f8ff', 20], [6, 11, '#f4f8ff', 20], [-5, 20.2, '#ffd9a0', 9], [2.6, D - 1.2, '#ffd9a0', 9]]
      // The camp: a light over each drum fire, and the string bulbs over the mess.
      : layout === 'camp' ? [...CAMP_FIRES(W, D).map(([x, y]) => [x - W / 2, y, '#ff9a40', 18] as [number, number, string, number]), [...GATE_LAMP, '#ffd9a0', 16], [-6, CAMP_BACK_TENT_Y(D) - 3.2, '#ff9a40', 14]]
      // The temple's lamp before the shrine; daylight does the rest out there.
      : layout === 'temple' ? [[0, D - 8.6, '#ffb050', 3]]
      : layout === 'shore' && !fw.level.time ? RIVER_LAMPS(W, D)
      : layout === 'falls' || layout === 'shore' ? []
      : [[-W / 2 + 4, 14, '#ff9a40', 22], [W / 2 - 5, 24, '#ff9a40', 22], [...GATE_LAMP, '#ffd9a0', 18], [-3, 28, '#ff9a40', 18]];
    // Red and blue from the police cars below, through the flat's windows.
    if (layout === 'flat') lights.push([W / 2 + 0.3, 4, '#ff3a2a', 0], [W / 2 + 0.3, 11, '#3a6aff', 0]);
    for (const [x, y, col, i] of lights) {
      const l = new THREE.PointLight(col, i, indoor ? 11 : 13, 1.4);
      l.position.set(x, place ? place.lampY : layout === 'shore' ? RIVER_LAMP_Y : indoor ? 3.6 : layout === 'pump' && col === '#f4f8ff' ? 4.2 : layout === 'temple' ? 1.7 : 3.2, -y);
      l.userData.base = i;
      this.scene.add(l);
      this.tubes.push(l);
    }
    buildCeiling(this, indoor ? layout : null, W, D, lights);
    if (this.signMesh) {
      this.scene.remove(this.signMesh);
      this.signMesh.geometry.dispose();
      const m = this.signMesh.material as THREE.MeshLambertMaterial;
      m.map?.dispose();
      m.dispose();
    }
    this.signMesh = signMesh(this.signs);
    if (this.signMesh) {
      lowered(this, this.signMesh.geometry);
      this.scene.add(this.signMesh);
    }
    buildShafts(this, indoor ? layout : null, W, lights);
    // Outdoors, a soft glow round each lamp and fire so they read from across the yard.
    if (!indoor) {
      for (const [x, y, col, i] of lights) {
        if (i <= 0) continue;
        const fire = col === '#ff9a40';
        // (The pump's canopy lamps are flat panels; the shop's has its own shade over the sign. The
        // shrine's lamp is a small flame inside its porch.)
        if ((layout === 'pump' && y < D - 2) || layout === 'temple') continue;
        this.halos.add(x, fire ? 1.2 : (place?.lampY ?? (layout === 'shore' ? RIVER_LAMP_Y : 3.2)), -y, fire ? 1.6 : place || layout === 'shore' ? 0.6 : 1.1 + Math.min(1, i / 20) * 0.8, col, fire ? 1 : 0);
      }
      const m = this.halos.build(0.8);
      if (m) this.scene.add(m);
      const flames = this.fires.build();
      if (flames) this.scene.add(flames);
    }

    // Zombie figures, one per zombie slot.
    this.limbs.clear();
    for (const z of this.zombieMeshes) {
      this.scene.remove(z.fig.root);
      z.fig.dispose();
    }
    this.zombieMeshes.length = 0;
    for (const z of fw.zombies) this.zombieMeshes.push(this.makeZombie(z.type, z.variant, z.name));
    // The ones with a name come in the middle of a fight: their bodies are made now, not then.
    for (const s of fw.level.tasks ?? []) for (const r of s.rise ?? []) if (r.name) namedFigure(r.name, r.type, this.mat, this.glowMat)?.dispose();
    this.spray.clear();
    // Crates.
    // Each crate owns its meshes' geometry and its lid, bar and marker materials: free them with it.
    for (const c of this.crateMeshes) {
      this.scene.remove(c.g);
      c.g.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.geometry.dispose();
        if (m.material !== this.mat) (m.material as THREE.Material).dispose();
      });
    }
    this.crateMeshes.length = 0;
    for (const c of fw.crates) {
      const grp = new THREE.Group();
      const made = supplyCrate(c.kind, LOOT_COLOUR[c.kind], layout === 'flat');
      const crate = new THREE.Mesh(made.box, this.mat);
      crate.castShadow = true;
      const lid = new THREE.Mesh(made.lid, this.mat);
      lid.position.y = 0.58;
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.1), new THREE.MeshBasicMaterial({ color: '#ffc21a', depthTest: false, transparent: true }));
      bar.position.y = 1.2;
      bar.renderOrder = 5;
      // Glowing marker so supplies stand out in the dark.
      const mark = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 20), new THREE.MeshBasicMaterial({ color: LOOT_COLOUR[c.kind], transparent: true, opacity: 0.55, depthWrite: false }));
      mark.rotation.x = -Math.PI / 2;
      mark.position.y = 0.02;
      grp.add(crate, lid, bar, mark);
      this.scene.add(grp);
      this.crateMeshes.push({ g: grp, bar, lid });
    }
    this.tasks.build();
    this.hunt.build(-fw.level.width / 2);
  }

  /** The stairs of the level, when it goes down some. */
  stairs: Stairs | null = null;
  /** The packets on the shelves and the wire of the fences: each a mesh of its own. */
  goods = new Goods();
  private goodsMesh: THREE.Mesh | null = null;
  wires: THREE.Mesh | null = null;

  private dropGoods(): void {
    for (const m of [this.goodsMesh, this.wires]) {
      if (!m) continue;
      this.scene.remove(m);
      m.geometry.dispose();
      const mat = m.material as THREE.MeshLambertMaterial;
      if (m === this.wires) mat.map?.dispose();
      mat.dispose();
    }
    this.goodsMesh = this.wires = null;
  }

  /**
   * On the stairs, all that moves (people, lamps, crates, the torch beam, the camera) goes down to
   * its own step for the drawing, and back afterwards: the rules go on playing on the flat.
   */
  private onStairs(px: number, pz: number, draw: () => void): void {
    const st = this.stairs;
    if (!st) {
      draw();
      return;
    }
    const built = new Set<THREE.Object3D | null | undefined>([this.level, this.glow, this.ceiling, this.ceilGlow, this.signMesh, this.shafts?.mesh, this.goodsMesh, this.zBlobs.mesh]);
    const here = st.down(-pz);
    const moved: Array<[THREE.Object3D, number]> = [];
    for (const o of this.scene.children) {
      if (built.has(o)) continue;
      moved.push([o, o.position.y]);
      o.position.y -= o === this.moon || o === this.moon.target ? here : st.down(-o.position.z);
    }
    // Between the step Raj is on and the one the camera is over, so that it never drags on the stairs behind him.
    const c = this.camera;
    c.position.y -= here * 0.6 + st.down(-c.position.z) * 0.4;
    heroWindow.value.set(px, 1 - here, pz);
    draw();
    for (const [o, y] of moved) o.position.y = y;
  }

  /** The sky and the far distance round a level in the open. */
  private buildAround(indoor: boolean): void {
    this.site?.dispose();
    this.site = null;
    if (this.far) {
      this.scene.remove(this.far);
      this.far.geometry.dispose();
      (this.far.material as THREE.Material).dispose();
      this.far = null;
    }
    if (this.sky) this.sky.mesh.visible = !indoor;
    if (indoor) return;
    const look = skyFor(this.world.level.time ?? 'night', this.air);
    if (this.sky) this.sky.set(look);
    else {
      this.sky = new SkyDome(look);
      this.scene.add(this.sky.mesh);
    }
    if (PLACES[this.world.level.layout]?.wide) {
      this.site = new DamSite(GeoBuilder.leafFine, this.siteMat);
      this.scene.add(this.site.group);
      return;
    }
    this.far = farRound(this.world.level, this.air);
    this.scene.add(this.far);
  }

  private makeZombie(type: ZombieKind, variant: number, name?: string): ZombieSlot {
    const fig = (name && namedFigure(name, type, this.mat, this.glowMat)) || new Figure(zombieLook(type, variant), this.mat, this.glowMat);
    this.scene.add(fig.root);
    return { fig, type, variant, name, puffed: false, rag: null, hitT: 9, hitSide: 1, phase: variant * 1.7, move: 0, lx: NaN, ly: 0, face: NaN, alert: 0, turn: 0 };
  }

  zombieAt(i: number): ZombieSlot | undefined {
    return this.zombieMeshes[i];
  }

  /** A blade that kills may take something off. */
  private sever(zm: ZombieSlot, weapon: string, dx: number, dz: number, z: number): void {
    if (zm.name) return;
    const dress = zm.fig.look.topStyle === 'sari' || zm.fig.look.topStyle === 'kurta';
    const cut = cutBy(weapon, this.blood, [Math.random(), Math.random()], zm.type !== 'crawler' && !dress);
    if (!cut) return;
    const l = Math.hypot(dx, dz) || 1;
    const dir = new THREE.Vector3(dx / l, 0, dz / l);
    const floor = -(this.stairs?.down(-z) ?? 0);
    const at = this.limbs.sever(zm.fig, cut, dir, weapon === 'axe' ? 1.15 : 1, this.blood, floor, new THREE.Vector3());
    if (!at) return;
    this.spray.scraps(at.x, at.y, at.z, dir.x, dir.z, 3, zm.fig.look.top, floor, 0.035);
    if (this.blood) this.spray.blood(at.x, at.y, at.z, dir.x * 0.6, dir.z * 0.6, 34, 1.1, floor);
  }

  /**
   * A shot: the flash at the muzzle, a streak to where the round went, and a puff where it hit a
   * wall (a hit on a zombie gets the usual hit flecks).
   */
  muzzle(x: number, y: number, hitZombie: boolean): void {
    muzzle(this, x, y, hitZombie);
  }

  /** A hit lands: a few flecks fly (dust, or blood with the setting on). */
  hitFx(x: number, y: number, kill: boolean): void {
    hitFx(this, x, y, kill);
  }

  /** The flat's front door, which somebody breaks in by. */
  frontDoor: FrontDoor | null = null;

  /** The rifle on the camp's tower: its streak to whoever it hit. */
  towerShot(x: number, y: number): void {
    this.tasks.shot(x, y);
  }

  /** Everyone who leaves with Raj is in the car or has walked out after him. */
  get allOut(): boolean {
    for (const w of this.leaving.values()) if (w.stage !== 'done') return false;
    return this.leaving.size >= leavers(this).length;
  }

  rig: THREE.Group | null = null;
  /** Survivors riding along, shown in the parked SUV. */
  survivors = 0;

  paint: string | undefined;

  /** Where the generator's status light sits. */
  genAt: [number, number] | null = null;

  addShake(a: number): void {
    this.shake = Math.max(this.shake, a * this.shakeScale);
  }

  hurt(): void {
    this.hurtFlash = 1;
    this.addShake(10);
  }

  popText(text: string, x: number, y: number, colour: string): void {
    popText(this, text, x, y, colour);
  }

  hidePopups(): void {
    hidePopups(this);
  }

  /** Raj's arms flow from one hold into the next instead of snapping: carry, guard, blow, aim. */
  private easeArms(dt: number, aiming: boolean): void {
    const f = this.rajFig;
    const parts = [f.armL, f.foreL, f.handL, f.armR, f.foreR, f.handR, this.grip];
    const swap = aiming !== this.wasAiming || this.armFrom.length === 0;
    this.wasAiming = aiming;
    const k = 1 - Math.exp(-dt * 24);
    parts.forEach((p, i) => {
      const q = (this.armFrom[i] ??= p.quaternion.clone());
      // The gun and the blade sit differently in the hand: that change is not a movement.
      if (swap && p === this.grip) q.copy(p.quaternion);
      p.quaternion.copy(q.slerp(p.quaternion, k));
    });
  }

  draw(alpha: number, dt: number, weapon: 'bat' | 'machete' | 'axe'): void {
    this.castAll();
    const fw = this.world;
    const key = `${fw.level.layout}:${fw.level.width}x${fw.level.depth}:${fw.shelves.length}:${fw.shelves[0]?.y ?? 0}:${fw.crates[0]?.x ?? 0}:${fw.zombies.length}:${fw.tasks.serial}`;
    if (this.builtFor !== fw || key !== this.layoutKey) {
      this.layoutKey = key;
      // (On Low graphics the place is made of the same things with fewer sides to them.)
      const { thin, segCap } = GeoBuilder;
      if (!GeoBuilder.facade) [GeoBuilder.thin, GeoBuilder.segCap] = [2, 7];
      this.build();
      [GeoBuilder.thin, GeoBuilder.segCap] = [thin, segCap];
      this.warmNext = true;
      this.lastT = -1;
    }
    // The level has just started, or started again.
    if (fw.t < this.lastT || this.lastT < 0) {
      resetRide(this);
      this.leaveK = 0;
      this.lastPx = Number.NaN;
      this.slingNew = true;
      if (this.lastT >= 0) {
        resetSheru(this);
        this.familyFor = null;
        this.rajYaw = Number.NaN;
      }
    }
    this.lastT = fw.t;
    this.time += dt;
    // The camp's crowd stands about on its own clock; there is no ride for it to watch here.
    crowdClock.value = this.time;
    crowdRide.value.w = 0;
    this.halos.update(this.time);
    this.campers.update(this.time, dt, fw.x - fw.level.width / 2, -fw.y);
    this.shake = Math.max(0, this.shake - dt * 30);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2);
    const ox = -fw.level.width / 2;
    const px = ox + fw.prevX + (fw.x - fw.prevX) * alpha;
    const pz = -(fw.prevY + (fw.y - fw.prevY) * alpha);

    // Raj: face the way he walks, legs and arms in a walk cycle, swing the weapon.
    // His legs go by the ground he covers, not by the stick: against a wall, or stopping at the car,
    // they stop with him.
    const covered = Number.isNaN(this.lastPx) ? 0 : Math.hypot(px - this.lastPx, pz - this.lastPz);
    this.lastPx = px;
    this.lastPz = pz;
    if (dt > 0) this.rajSpeed += (Math.min(9, covered / dt) - this.rajSpeed) * Math.min(1, dt * 14);
    const pace = fw.alive ? THREE.MathUtils.clamp((this.rajSpeed - 0.12) / 3, 0, 1) : 0;
    this.stride += (pace - this.stride) * Math.min(1, dt * 12);
    this.walkPhase += Math.min(covered, 0.4) * 2.25 * (1 + (SNEAK_PACE - 1) * this.hunt.down);
    this.raj.position.set(px, 0, pz);
    // Turn quickly but not in one frame, and keep the turn rate for the bank.
    const wantYaw = Math.atan2(Math.cos(fw.facing), -Math.sin(fw.facing));
    if (!Number.isFinite(this.rajYaw)) this.rajYaw = wantYaw;
    const dYaw = Math.atan2(Math.sin(wantYaw - this.rajYaw), Math.cos(wantYaw - this.rajYaw));
    const turn = dYaw * Math.min(1, dt * 16);
    this.rajYaw += turn;
    this.rajTurn += ((dt > 0 ? turn / dt : 0) - this.rajTurn) * Math.min(1, dt * 8);
    this.raj.rotation.y = this.rajYaw;
    if (!fw.alive) this.raj.rotation.x = Math.max(this.raj.rotation.x - dt * 3, -1.4);
    else this.raj.rotation.x = 0;
    // Raj holds the pistol up for a moment after each shot; otherwise his melee weapon.
    const aiming = fw.aimK > 0 && fw.hasPistol;
    for (const id of ['bat', 'machete', 'axe'] as const) {
      this.armMeshes[id].visible = !aiming && weapon === id;
      this.back.meshes[id].visible = weapon === id;
    }
    this.pistol.visible = aiming;
    // The flash is drawn for at least one frame however long the frame is, then fades.
    if (this.flashT > 0) {
      const k = Math.max(0.2, this.flashT / 0.07);
      this.flash.scale.setScalar(0.6 + k * 0.7);
      this.tracer.scale.x = this.tracer.scale.y = k;
      this.flashT -= dt;
    } else if (this.flash.visible) this.flash.visible = this.tracer.visible = false;
    const hurtK = Math.max(0, 1 - fw.hp / (fw.maxHp * 0.4));
    // Guard up when a zombie is close: the nearest one within 4.5 m.
    let near = 99;
    for (const z of fw.zombies) {
      if (!z.active || z.hp <= 0) continue;
      near = Math.min(near, Math.hypot(z.x - fw.x, z.y - fw.y));
    }
    if (this.slingNew) {
      this.slingNew = false;
      this.sling.reset(near);
    }
    this.sling.step(dt, { swinging: fw.swingK > 0, near, busy: aiming || this.tasks.handsFull });
    const put = this.sling.onBack;
    const ready = fw.alive && !aiming && near < 4.5 ? 1 : 0;
    this.readyK += (ready - this.readyK) * Math.min(1, dt * (ready ? 7 : 3));
    const rk = this.readyK;
    // Walking he leans into the step a little; on guard, a touch more, over bent knees.
    this.rajFig.pose({ phase: this.walkPhase, stride: this.stride, time: this.time, slump: hurtK * (1 - rk * 0.6), lean: fw.dodgeT > 0 ? 0.35 : this.stride * 0.06 + rk * 0.1, turn: this.rajTurn });
    crouch(this.rajFig, this.hunt.down, this.stride, this.walkPhase);
    // Bank into turns: the body tips toward the inside, the head stays level.
    const bank = THREE.MathUtils.clamp(-this.rajTurn * 0.03, -0.16, 0.16) * (0.4 + this.stride * 0.6);
    this.rajFig.torso.rotation.z += bank;
    this.rajFig.head.rotation.z -= bank * 0.7;
    if (rk > 0.01 && fw.dodgeT <= 0) {
      this.rajFig.hips.position.y -= 0.05 * rk;
      this.rajFig.shinL.rotation.x += 0.22 * rk;
      this.rajFig.shinR.rotation.x += 0.22 * rk;
      this.rajFig.legL.rotation.x -= 0.12 * rk;
      this.rajFig.legR.rotation.x -= 0.1 * rk;
      this.rajFig.footL.rotation.x -= 0.1 * rk;
      this.rajFig.footR.rotation.x -= 0.12 * rk;
    }
    // Lean into a dodge hop, legs tucked.
    if (fw.dodgeT > 0 && fw.alive) {
      this.rajFig.legL.rotation.x = -0.6;
      this.rajFig.legR.rotation.x = 0.3;
      this.rajFig.shinL.rotation.x = 1.1;
      this.rajFig.shinR.rotation.x = 0.6;
    }
    const k = fw.swingK;
    const f = this.rajFig;
    f.handL.rotation.set(0, 0, 0);
    f.setGrip('L', 0);
    // The fingers close as far as the handle lets them.
    const thin = this.armMeshes.machete.visible ? 0.92 : this.armMeshes.axe.visible ? 0.88 : 0.84;
    f.setFingers('R', 0.82, thin, thin);
    // Raj's own right arm holds the weapon. Idle, it is carried over the shoulder, hand at the waist.
    // Swinging, the arm is raised over the shoulder and swept across with the wrist cocked, the body
    // twisting with it and the free arm pulling back.
    if (aiming) {
      // Both hands on the gun in front of the chest, level at the target, kicking up with each shot.
      // Arms nearly straight, the left hand wrapped over the right, the first finger on the trigger.
      const kick = Math.pow(fw.aimK, 6) * 0.35;
      f.armR.rotation.set(-1.2 - kick, 0, -0.3);
      f.foreR.rotation.set(-0.35, 0, 0);
      f.handR.rotation.set(0, 0, 0.3);
      this.grip.rotation.set(Math.PI / 2, 0, 0);
      f.setFingers('R', 0.7, 0.35, 0.95);
      f.armL.rotation.set(-1.08 - kick, 0, 0.54);
      f.foreL.rotation.set(-0.45, 0, 0.1);
      f.handL.rotation.set(-0.1, 0.3, -0.6);
      f.setFingers('L', 0.5, 0.8, 0.8);
      f.torso.rotation.y = 0;
    } else if (k > 0) {
      const u = 1 - k;
      this.arm.rotation.set(-0.5 + Math.sin(u * Math.PI) * 0.5, 1.4 - u * 2.8, 0);
      this.swingQ.copy(this.arm.quaternion).multiply(Foot3D.ARM_DOWN);
      f.armR.quaternion.copy(this.swingQ);
      f.foreR.rotation.set(-0.12 - Math.sin(u * Math.PI) * 0.1, 0, 0);
      // The wrist cocks with the blow; the handle lies across the palm, through the closed fingers.
      f.handR.rotation.set(0.5 + Math.sin(u * Math.PI) * 0.2, 0, 0);
      this.grip.rotation.set(0.5, 0, 0);
      // Wind up, then step into the blow: the body twists through, bends over it and the hips follow.
      const drive = Math.sin(u * Math.PI);
      f.torso.rotation.y = 0.5 - u * 1.0;
      f.torso.rotation.x += drive * 0.2 + (u < 0.25 ? -0.08 * (1 - u * 4) : 0);
      f.hips.rotation.y += (0.25 - u * 0.5) * 0.6;
      f.hips.position.y -= drive * 0.04;
      f.armL.rotation.set(-0.6 + drive * 0.3, 0, 0.5 + drive * 0.2);
      f.foreL.rotation.set(-0.9, 0, 0);
    } else {
      const sway = Math.sin(this.walkPhase) * 0.08 * this.stride + Math.sin(this.time * 2) * 0.02;
      // Carried: hand at the waist, the weapon over the shoulder. On guard: raised across the body
      // in front, the free hand up too, the blade bobbing with his breath.
      const bob = Math.sin(this.time * 3.1) * 0.03 * rk;
      if (!put) {
        f.armR.rotation.set(THREE.MathUtils.lerp(-0.1 + sway, -0.6 + bob, rk), 0.22 * rk, THREE.MathUtils.lerp(-0.1, -0.05, rk));
        f.foreR.rotation.set(THREE.MathUtils.lerp(-1.95 - sway * 0.5, -1.2, rk), 0.4 * rk, 0);
        f.handR.rotation.set(THREE.MathUtils.lerp(-0.12, 0.25, rk), 0, 0);
        this.grip.rotation.set(THREE.MathUtils.lerp(-0.1, 0.2, rk), 0, THREE.MathUtils.lerp(-0.18, -0.4, rk));
      } else f.setFingers('R', 0.35, 0.3, 0.4);
      // Up and back over the shoulder, to the handle.
      const up = this.sling.reach;
      if (up > 0) {
        f.hand('R', this.back.reach, up);
        f.torso.rotation.y -= 0.12 * up;
        f.head.rotation.y += 0.1 * up;
        // The weapon swings round with the hand, to lie down his back as it gets there.
        this.swingQ.copy(f.armR.quaternion).multiply(f.foreR.quaternion).multiply(f.handR.quaternion).invert().multiply(this.back.group.quaternion).multiply(this.back.meshes[weapon].quaternion);
        this.grip.quaternion.slerp(this.swingQ, up);
      }
      if (rk > 0.01) {
        f.armL.rotation.set(THREE.MathUtils.lerp(f.armL.rotation.x, -0.5 - bob, rk), 0, THREE.MathUtils.lerp(f.armL.rotation.z, 0.28, rk));
        f.foreL.rotation.set(THREE.MathUtils.lerp(f.foreL.rotation.x, -1.25, rk), 0, 0);
        f.torso.rotation.y += 0.22 * rk;
        f.setGrip('L', 0.45 * rk);
      }
    }
    // Low, the arms come in: both when the weapon is on his back, the free one when it is in his hand.
    if (!aiming && k <= 0) sneakArms(f, this.hunt.down * (1 - this.sling.reach), this.stride, this.walkPhase, put);
    this.frontDoor?.update(fw.tasks.door.open, fw.tasks.door.hit, dt);
    this.tasks.hands(f, this.grip, dt);
    // One of the two is drawn: the one in his hand, or the one on his back.
    this.back.group.visible = this.sling.on;
    const away = put || aiming || !this.grip.visible;
    for (const m of Object.values(this.back.meshes)) m.visible &&= away;
    if (put && !aiming) this.grip.visible = false;
    this.easeArms(dt, aiming);
    if (this.film) this.film.raj(f, this.raj);
    this.raj.visible = !!this.film || !(fw.invuln > 0.3 && Math.floor(this.time * 16) % 2 === 0);
    const lv = fw.leave;
    if (this.rideLife && this.rig?.visible && Math.hypot(this.rig.position.x - px, this.rig.position.z - pz) < 14) this.rideLife(this.time);
    if (lv && this.ride && fw.way?.out.board && (lv.k > 0 || lv.aboard)) {
      this.armMeshes.bat.visible = this.armMeshes.machete.visible = this.armMeshes.axe.visible = this.pistol.visible = this.back.group.visible = false;
      this.raj.visible = boardPose(f, this.raj, this.ride, SEATS.raj, lv.k, px, pz, this.rajYaw) && !lv.aboard;
      this.ride.setDoor(SEATS.raj, doorOpen(lv.k));
      this.rideSeats[0]!.visible = lv.k >= 1;
      // Engine on: the headlights come up, and the springs take his weight.
      this.headMat.opacity = THREE.MathUtils.smoothstep(lv.k, 0.9, 1) * 0.36;
      this.rig!.rotation.z = Math.sin(THREE.MathUtils.smoothstep(lv.k, 0.45, 0.95) * Math.PI) * -0.012;
    }
    drawSheru(this, dt);
    drawFamily(this, dt);

    // Torch follows Raj's facing.
    const fx = Math.cos(fw.facing);
    const fz = -Math.sin(fw.facing);
    this.torch.position.set(px + fx * 0.3, 1.5, pz + fz * 0.3);
    this.torch.target.position.set(px + fx * 8, 0, pz + fz * 8);
    const hasTorch = !fw.level.time && (fw.level.layout !== 'flat' || fw.crates.some((c) => c.kind === 'torch' && !c.active));
    this.torch.intensity = hasTorch ? 50 : 0;
    this.torch.color.set('#fff1c8');
    if (hasTorch && lv && this.ride && fw.way?.out.board) {
      // He puts the torch away at the car, and the lamp in its roof comes on with the door.
      const near = 1 - THREE.MathUtils.smoothstep(lv.left(), 0.3, 2.2);
      const lamp = THREE.MathUtils.smoothstep(lv.k, 0.05, 0.25) * (1 - THREE.MathUtils.smoothstep(lv.k, 0.85, 1));
      if (near > 0.98) {
        this.ride.seatAt(SEATS.raj, this.torch.target.position);
        const wx = fw.way.out.x + ox;
        const wz = -fw.way.out.y;
        this.torch.position.set(THREE.MathUtils.lerp(this.torch.target.position.x, wx, 1.5), 3.4, THREE.MathUtils.lerp(this.torch.target.position.z, wz, 1.5));
        this.torch.target.position.set(wx, 0.4, wz);
        this.torch.color.set('#ffcf90');
        this.torch.intensity = 26 * lamp;
      } else this.torch.intensity = 50 * (1 - near);
    }
    // Only switched with the torch itself (a change recompiles the lit materials once).
    const torchShadow = hasTorch && this.gl.shadowMap.enabled;
    if (this.torch.castShadow !== torchShadow) this.torch.castShadow = torchShadow;
    for (let i = 0; i < this.tubes.length; i++) {
      const l = this.tubes[i]!;
      const base = l.userData.base as number;
      const lay = this.world.level.layout;
      const fire = lay === 'house' || (lay === 'gates' && i !== 2) || (lay === 'camp' && i < 3);
      l.intensity = fire ? base * (0.85 + Math.sin(this.time * 7 + i) * 0.08 + Math.sin(this.time * 13 + i * 2) * 0.05)
        : i === 1 ? base * dyingTube(this.time) : base;
    }

    for (const l of this.tubes) l.intensity *= this.tasks.lights;

    // Police lights sweep through the flat's windows.
    if (fw.level.layout === 'flat' && this.tubes.length > 4) {
      const red = Math.sin(this.time * 7) > 0;
      this.tubes[4]!.intensity = red ? 10 : 0;
      this.tubes[5]!.intensity = red ? 0 : 10;
    }
    // The lamp on the white lorry turns for as long as its siren does.
    if (fw.level.look === 'siren' && this.tubes.length > 4) this.tubes[4]!.intensity = fw.tasks.lure.t > 0 ? 34 * Math.max(0, Math.sin(this.time * 4.2)) ** 3 : 0;
    // Zombies: each type walks its own way, rears back to lunge, snaps back when hit, falls and fades.
    if (!this.zBlobs.mesh.parent) this.scene.add(this.zBlobs.mesh);
    this.zBlobs.begin();
    const shadowMap = this.gl.shadowMap.enabled;
    fw.zombies.forEach((z, i) => {
      let zm = this.zombieMeshes[i];
      if (!zm) return;
      if (zm.type !== z.type || zm.variant !== z.variant || zm.name !== z.name) {
        // A wave reused this slot for a different type.
        this.limbs.mend(zm.fig);
        this.scene.remove(zm.fig.root);
        zm.fig.dispose();
        zm = this.zombieMeshes[i] = this.makeZombie(z.type, z.variant, z.name);
      }
      const m = zm.fig.root;
      m.visible = z.active;
      if (!z.active || z.down === 0) {
        // Back on its feet (a reused slot): hand the joints back to the walk cycle.
        if (zm.rag) {
          this.ragdolls.remove(zm.rag);
          zm.rag = null;
          zm.hitT = 9;
          this.limbs.mend(zm.fig);
          zm.fig.resetJoints();
        }
      }
      if (!z.active) {
        zm.puffed = false;
        zm.lx = NaN;
        return;
      }
      const sy = m.scale.y;
      const def = ZOMBIES[z.type];
      // The walk cycle used to run on the clock at full stride whatever the zombie did, so one
      // standing still (winding up, staggered, waiting its turn round Raj) bobbed and marched on
      // the spot, and one shoved back slid on still feet. The cycle now follows the distance it
      // covers, and the stride eases with its speed.
      const target = Math.atan2(Math.cos(z.facing), -Math.sin(z.facing));
      const fresh = Number.isNaN(zm.lx);
      if (fresh) {
        zm.lx = z.x;
        zm.ly = z.y;
        zm.face = target;
      }
      const moved = Math.hypot(z.x - zm.lx, z.y - zm.ly);
      zm.lx = z.x;
      zm.ly = z.y;
      const speed = dt > 0 ? moved / dt : 0;
      zm.move += (Math.min(1, speed / def.speed) - zm.move) * Math.min(1, dt * 8);
      zm.phase += Math.min(moved, def.speed * 0.1) * ((2.2 + def.speed * 2.2) / def.speed);
      // Turn towards where it's heading at a body's pace instead of snapping round in one frame.
      const turn = (z.type === 'runner' ? 9 : z.type === 'brute' ? 3.5 : 5) * dt;
      let dA = target - zm.face;
      dA = Math.atan2(Math.sin(dA), Math.cos(dA));
      const dFace = Math.max(-turn, Math.min(turn, dA));
      zm.face += dFace;
      zm.turn += ((dt > 0 ? dFace / dt : 0) - zm.turn) * Math.min(1, dt * 6);
      const face = zm.face;
      // Keen once it has noticed him: a snap on first sight, a stare while it hunts.
      const keen = (z.alert ?? 0) > 0 ? 1 : z.hunt > 0 ? 0.35 : 0;
      zm.alert += (keen - zm.alert) * Math.min(1, dt * (keen > zm.alert ? 14 : 2));
      const ph = zm.phase;
      if (z.down > 0) {
        // Physics ragdoll: flung away from Raj by the blow, it folds and lands where it lands,
        // lies still, then sinks away.
        if (!zm.rag) {
          // (From where it was last seen: the blow's own shove is in the throw.)
          if (Math.hypot(ox + z.x - m.position.x, -z.y - m.position.z) > 1.5) m.position.set(ox + z.x, 0, -z.y);
          m.rotation.set(0, face, 0);
          const rag = new Ragdoll(zm.fig, (x, zz) => [
            Math.max(ox + 0.15, Math.min(ox + fw.level.width - 0.15, x)),
            Math.max(-fw.level.depth + 0.15, Math.min(-0.15, zz)),
          ]);
          const heavy = z.type === 'brute' ? 0.6 : z.type === 'runner' ? 1.15 : 1;
          const dmg = weapon === 'axe' ? 1.25 : weapon === 'machete' ? 1.1 : 1;
          // A swing comes round from one side or the other, and so does what it hits.
          const [bx, bz] = [z.x - fw.x, -(z.y - fw.y)];
          const round = (z.variant % 2 ? 1 : -1) * 0.35;
          const swung = fw.swingK > 0 && Math.hypot(bx, bz) < 2.4;
          if (swung) this.sever(zm, weapon, bx, bz, -z.y);
          rag.start(swung ? bx - bz * round : bx, swung ? bz + bx * round : bz, 3.4 * heavy * dmg, i * 1.31 + z.variant);
          zm.rag = rag;
          this.ragdolls.add(rag);
        }
        zm.rag.update(dt, Math.hypot(z.x - fw.x, z.y - fw.y) > 12);
        const sink = Math.max(0, z.down - (DOWN_FOR - 1.1)) * 0.8;
        m.position.y = -sink;
        // Under the body as it lies: wide and long, fading as it sinks away.
        zm.rag.hipCentre(this.tmp);
        const lift = Math.max(0, this.tmp.y + sink - 0.25);
        this.zBlobs.add(this.tmp.x, 0.03 - (this.stairs?.down(-m.position.z) ?? 0), this.tmp.z, 0.95, 1.5, blobStrength(shadowMap, lift) * Math.max(0, 1 - sink * 2), face);
        if (z.down > 0.62 && !zm.puffed) {
          zm.puffed = true;
          zm.rag.hipCentre(this.tmp);
          // It has come down: dust goes up, and with the setting on a pool spreads under it.
          const floor = -(this.stairs?.down(-this.tmp.z) ?? 0);
          this.spray.dust(this.tmp.x, floor + 0.12, this.tmp.z, 0, 0, 5, 0.5, '#7a7266');
          if (this.blood) this.spray.pool(this.tmp.x, this.tmp.z, 0.5 + (z.variant % 4) * 0.08, floor);
        }
        return;
      }
      // Struck, it is thrown back most of a metre: seen going, not there and then here.
      const lag = Math.max(0, 1 - (14 * dt) / Math.max(1e-4, Math.hypot(ox + z.x - m.position.x, -z.y - m.position.z)));
      if (fresh || lag > 0.95) m.position.set(ox + z.x, 0, -z.y);
      else m.position.set(ox + z.x + (m.position.x - ox - z.x) * lag, 0, -z.y + (m.position.z + z.y) * lag);
      // Its head goes to Raj when it hunts him; wandering, it looks where it goes.
      let look = Number.NaN;
      if (zm.alert > 0.05) {
        // Screen yaw to Raj, the same way `face` is measured.
        const toRaj = Math.atan2(fw.x - z.x, -(fw.y - z.y));
        look = Math.atan2(Math.sin(toRaj - face), Math.cos(toRaj - face));
      }
      zombiePose(zm.fig, z.type, ph, this.time, { lunge: z.lunge, stagger: z.stagger, windup: def.windup, move: zm.move, alert: zm.alert, look, turn: zm.turn });
      zm.hitT += dt;
      if (zm.hitT < 0.6) flinch(zm.fig, zm.hitT, zm.hitSide, z.type === 'brute' ? 0.5 : 1);
      if (z.act || z.way === 'guard') actPose(zm.fig, z, this.time, z.variant * 1.7);
      if (z.asleep) this.tasks.sleep(zm.fig, z.variant);
      // Brutes stomp; the camera feels it when one is close.
      if (z.type === 'brute' && Math.abs(Math.sin(ph)) < 0.06 && Math.hypot(z.x - fw.x, z.y - fw.y) < 7) this.addShake(2.5);
      m.rotation.set(0, face, 0);
      m.scale.y = sy;
      const wide = m.scale.x * (z.type === 'brute' ? 1.25 : 1);
      this.zBlobs.add(m.position.x, 0.03 - (this.stairs?.down(-m.position.z) ?? 0), m.position.z, 0.95 * wide, 0.8 * wide, blobStrength(shadowMap), face);
    });
    this.tasks.shoulder = this.footView === 'third';
    this.tasks.draw(dt, this.zBlobs, shadowMap);
    this.hunt.draw(dt, this.time, ox);
    // Whatever each was told to do this frame, no limb gets there faster than a limb can.
    this.rajFig.unsnap(dt, 40);
    for (const f of this.followers) f.fig.unsnap(dt);
    this.zombieMeshes.forEach((zm, i) => (fw.zombies[i]?.active ? zm?.fig.unsnap(dt, 22, zm.rag !== null) : zm?.fig.cutTo()));
    this.zBlobs.end();
    this.spray.update(dt, 0.35 + 0.65 * Math.min(1, this.hemi.intensity / 1.4));
    this.limbs.update(dt);

    // Crates: lid lifts while searching, progress bar above.
    fw.crates.forEach((c, i) => {
      const m = this.crateMeshes[i];
      if (!m) return;
      m.g.position.set(ox + c.x, 0, -c.y);
      m.lid.position.y = c.active ? 0.58 + c.search * 0.18 : 0.75;
      m.lid.rotation.z = c.active ? c.search * 0.4 : 0.9;
      m.bar.visible = c.active && c.search > 0.02;
      m.bar.scale.x = Math.max(0.01, c.search);
      m.bar.quaternion.copy(this.camera.quaternion);
      (m.g.children[3] as THREE.Mesh).visible = c.active;
    });

    // The way out: a soft light on the ground once the supplies are found, and the SUV's hazards.
    const open = fw.exitOpen && !fw.escaped;
    const calls = this.ride !== null && fw.way?.out.board === true && !fw.way.door;
    if (calls) this.exit.position.set(fw.way!.out.x - fw.level.width / 2, 0.04, -fw.way!.out.y);
    else this.exit.position.set(0, 0.04, fw.level.exitBack ? -(fw.level.depth - 0.9) : -0.9);
    this.hazards.visible = calls && open;
    this.hazardMat.opacity = Math.pow(Math.max(0, Math.sin(this.time * 5.2)), 0.6);
    const gates = fw.level.layout === 'gates';
    this.genLamp.visible = gates && this.genAt !== null;
    if (this.genAt) this.genLamp.position.set(this.genAt[0], 1.08, this.genAt[1]);
    (this.genLamp.material as THREE.MeshBasicMaterial).color.set(fw.exitOpen ? '#3fd07a' : Math.sin(this.time * 6) > 0 ? '#ff3a2a' : '#5a1410');
    // Power back on: the floodlights on the gate towers light the yard. Until then the light is there
    // but dark: one that came up now would have every material compile again, at the very moment of it.
    this.flood.visible = gates;
    this.flood.intensity = gates && fw.exitOpen ? FLOOD : 0;
    this.flood.position.set(0, 7, -2);
    this.flood.target.position.set(px * 0.5, 0, pz);
    const em = this.exit.material as THREE.MeshBasicMaterial;
    em.opacity += ((open ? 0.42 + Math.sin(this.time * 1.8) * 0.06 : 0) - em.opacity) * Math.min(1, dt * 3);
    this.exit.visible = em.opacity > 0.01;

    // Camera: high and behind, looking forward into the store; or over Raj's shoulder.
    const c = this.camera;
    const portrait = c.aspect < 1;
    const lid = this.footView === 'third';
    if (this.ceiling) this.ceiling.visible = lid;
    if (this.ceilGlow) this.ceilGlow.visible = lid;
    for (const f of this.fans) {
      f.visible = lid;
      f.rotation.y += dt * 2.4;
    }
    if (this.shafts) {
      const sh = this.shafts;
      sh.mesh.visible = this.shaftsOn;
      sh.uniforms.uTime.value = this.time;
      // From above the beams are seen side-on through the open roof: keep them fainter there.
      sh.uniforms.uStrength.value = lid ? 1 : 0.6;
      for (let i = 0; i < this.tubes.length; i++) {
        const l = this.tubes[i]!;
        const base = l.userData.base as number;
        sh.level(i, base > 0 ? l.intensity / base : l.intensity / 10);
      }
    }
    if (this.film) this.film.frame(c, portrait);
    else if (this.footView === 'third') this.placeShoulder(dt, px, pz, portrait);
    else {
      // Leaving, the camera comes down a little to watch them go.
      this.leaveK += ((fw.leave ? 1 : 0) - this.leaveK) * Math.min(1, dt * 1.6);
      const dist = (portrait ? 19 : 15) * (1 - 0.32 * this.leaveK);
      c.fov = portrait ? 50 : 40;
      c.near = 0.3;
      c.far = this.site ? 2600 : 200;
      c.updateProjectionMatrix();
      // Turned by hand it goes round him; as he leaves it comes back to where it always stood.
      const away = 1 - this.leaveK;
      const round = this.topYaw * away;
      const steep = Math.hypot(0.82, 0.62);
      const tilt = Math.atan2(0.82, 0.62) + this.topTilt * away;
      const [sin, cos] = [Math.sin(round), Math.cos(round)];
      const ahead = portrait ? 3.2 : 2.2;
      const lookX = px * 0.85 - ahead * sin;
      const lookZ = pz - ahead * cos;
      const [ox, oz] = [2.2, dist * steep * Math.cos(tilt)];
      c.position.set(lookX + ox * cos + oz * sin, dist * steep * Math.sin(tilt), lookZ + oz * cos - ox * sin);
      if (this.shake > 0) {
        c.position.x += (Math.random() - 0.5) * this.shake * 0.02;
        c.position.y += (Math.random() - 0.5) * this.shake * 0.02;
      }
      c.lookAt(lookX, 0, lookZ);
    }
    drawWolf(this, dt, ox, px, pz);
    followShadow(this.moon, this.moonAim.set(px, 0, pz), MOON_OFFSET);
    const day = fw.level.time ? DAY_LIGHT[fw.level.time] : null;
    this.sunrise.update(dt, this.tasks.sunrise, this.air, this.sky, this.scene.fog as THREE.Fog);
    this.scene.background = (this.scene.background as THREE.Color).set(this.hurtFlash > 0 ? '#2a0f12' : this.air);
    (this.scene.fog as THREE.Fog).color.copy(this.air);
    if (this.sky?.mesh.visible) this.sky.update(c, this.time);
    if (this.site) {
      this.siteAir.air.copy(this.air);
      this.siteAir.sky.copy(this.air).lerp(DEEP_SKY, 0.45);
      this.site.update(this.time, dt, this.siteAir, damState(fw.tasks, this.siteState));
    }
    this.fires.update(this.time);
    if (this.water) {
      this.waterMat.sync(this.time, day ? (this.scene.background as THREE.Color) : NIGHT_WATER, this.moon, this.hemi);
      this.waterMat.path(day ? null : undefined);
    }
    heroWindow.value.set(px, 1, pz);
    if (day) nightRim.value.setScalar(0);
    else nightRim.value.set('#9db8ff').multiplyScalar(0.6);
    if (day) heroGlow.value.setScalar(0);
    else heroGlow.value.set('#ffcf98').multiplyScalar(PLACES[fw.level.layout]?.indoor || !this.sky?.mesh.visible ? 0.25 : 0.55);
    if (!this.outside) wind.set(0.4, 0.1, 0.3);
    else wind.setPlace(OUTSIDE[this.outside].wind);
    wind.update(dt);
    if (this.outside) {
      // The pigeons mind anybody who comes near, him most of all.
      this.walkers.length = 0;
      this.walkers.push({ x: px, z: pz });
      for (const z of fw.zombies) if (z.active) this.walkers.push({ x: z.x - fw.level.width / 2, z: -z.y });
      this.outdoors.update(dt, c, 0, this.walkers);
    }
    this.falls?.update(this.time);
    this.butterflies?.update(this.time, null);
    if (this.beam.visible) this.beam.rotation.y = this.time * 0.6;

    // A darker exposure than the street views; put the street's back afterwards.
    const exposure = this.gl.toneMappingExposure;
    // The day dims about him while he shines.
    this.gl.toneMappingExposure = (day ? day.exposure : 1.0) * (this.film ? this.film.dim : 1 - this.aura.k * this.aura.k * (day ? 0.24 : 0.1) * (this.jobs.wolf.lit ? 1 : 0));
    if (this.warmNext) {
      this.warmNext = false;
      warmScene(this.gl, this.scene, c);
    }
    clearBend();
    this.onStairs(px, pz, () => present(this.gl, this.scene, c));
    this.gl.toneMappingExposure = exposure;
    updatePopups(this, dt);
  }

  /** The top view turned round and tipped by hand, radians. */
  private topYaw = 0;
  private topTilt = 0;
  /** Seconds after the camera was last turned by hand before it swings round behind him again as he walks. */
  followAfter = 1.2;

  /** Turns the camera round Raj by hand, and tips it (drag, mouse, right stick, Q and E). */
  turnCamera(dYaw: number, dPitch = 0): void {
    if (this.footView === 'third') {
      this.shoulder.turn(dYaw, dPitch);
      this.camHeld = 0;
      return;
    }
    const rest = Math.atan2(0.82, 0.62);
    this.topYaw = Math.max(-TOP_TURN.most, Math.min(TOP_TURN.most, this.topYaw + dYaw));
    this.topTilt = Math.max(TOP_TURN.low - rest, Math.min(TOP_TURN.high - rest, this.topTilt + dPitch));
  }

  /** The way the shoulder camera looks, as a heading in the level: what he throws, shoots and strikes at. Null from above. */
  get aim(): number | null {
    return this.footView === 'third' ? Math.atan2(Math.cos(this.shoulder.yaw), -Math.sin(this.shoulder.yaw)) : null;
  }

  /** Nearer or further (the mouse wheel), over his shoulder. */
  zoomCamera(by: number): void {
    if (this.footView === 'third') this.shoulder.zoom(by);
  }

  /** Puts the camera back behind him, or the top view back where it starts. */
  centreCamera(): void {
    this.topYaw = this.topTilt = 0;
    if (this.footView === 'third') this.resetShoulder();
  }

  /**
   * Turns a stick or key push (right, up) into a walk in the level: as it is in the top view, or
   * relative to where the camera looks in third person.
   */
  moveFor(ix: number, iy: number, out: { x: number; y: number }): void {
    const w = this.moveTmp;
    turned(this.footView === 'third' ? this.shoulder.yaw : this.topYaw, ix, iy, w);
    // Scene z runs the other way from the level's y.
    out.x = w.x;
    out.y = -w.z;
  }

  private readonly moveTmp = { x: 0, z: 0 };

  /** How high the camera can go before it meets the ceiling. */
  private get roof(): number {
    const layout = this.world.level.layout;
    if (layout === 'mall') return 4.02;
    if (layout === 'flat' || layout === 'stairwell' || layout === 'apartment') return 3.6;
    return PLACES[layout]?.indoor ? 3 : layout === 'pump' ? 4.2 : Infinity;
  }

  /** The way the compass reads: where the camera looks over his shoulder, where he faces in the top view. Degrees from north. */
  get heading(): number {
    if (this.footView === 'third') return (-this.shoulder.yaw * 180) / Math.PI;
    return Number.isFinite(this.rajYaw) ? (Math.atan2(Math.sin(this.rajYaw), -Math.cos(this.rajYaw)) * 180) / Math.PI : 0;
  }

  /** In the top view, lays the pointer at Raj's feet towards a level offset. Not when he is all but there. */
  pointTo(to: { dx: number; dy: number } | null): void {
    const far = to ? Math.hypot(to.dx, to.dy) : 0;
    this.way.visible = this.footView !== 'third' && far > 3.4 && !this.world.leave?.k;
    if (!this.way.visible || !to) return;
    this.way.position.copy(this.raj.position);
    this.way.rotation.y = Math.atan2(to.dx, -to.dy);
    this.way.scale.setScalar(1 + Math.sin(this.time * 3) * 0.05);
  }

  /** Which way on the screen (degrees clockwise from up) a level offset (dx, dy) lies. */
  compassDeg(dx: number, dy: number): number {
    const y = this.footView === 'third' ? this.shoulder.yaw : this.topYaw;
    // Scene z runs the other way from the level's y. Forward (-sin, -cos), right (cos, -sin).
    const fwd = dx * -Math.sin(y) + -dy * -Math.cos(y);
    const rgt = dx * Math.cos(y) + -dy * -Math.sin(y);
    return (Math.atan2(rgt, fwd) * 180) / Math.PI;
  }

  /** Starts the shoulder camera behind Raj, the way he faces. */
  resetShoulder(): void {
    const f = this.world.facing;
    this.shoulder.yaw = Math.atan2(-Math.cos(f), Math.sin(f));
    this.shoulder.pitch = ShoulderCam.REST;
    this.shoulder.dist = this.shoulder.full;
    this.camHeld = 9;
  }

  /**
   * The over-the-shoulder camera. When Raj walks and the player isn't turning the camera, it
   * swings round behind him; it slides in rather than pass through a wall or a tall shelf.
   */
  private placeShoulder(dt: number, px: number, pz: number, portrait: boolean): void {
    const fw = this.world;
    const c = this.camera;
    this.camHeld += dt;
    if (fw.moving && fw.alive && this.camHeld > this.followAfter) {
      const want = Math.atan2(-Math.cos(fw.facing), Math.sin(fw.facing));
      let d = want - this.shoulder.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      // Only swing round when he isn't walking towards the camera (that would spin the view).
      if (Math.abs(d) < 2.4) this.shoulder.yaw += d * Math.min(1, dt * 1.6);
    }
    const W = fw.level.width;
    this.shoulder.update(dt, px, pz, (x, z) => this.camBlocked(x, z), this.roof);
    // Down with him when he goes low, though not all the way.
    const low = 0.34 * this.hunt.down;
    c.fov = portrait ? 72 : 60;
    c.near = 0.1;
    c.far = this.site ? 2600 : 200;
    c.updateProjectionMatrix();
    c.position.copy(this.shoulder.pos);
    c.position.y -= low;
    if (this.shake > 0) {
      c.position.x += (Math.random() - 0.5) * this.shake * 0.012;
      c.position.y += (Math.random() - 0.5) * this.shake * 0.012;
    }
    const look = this.shoulder.look;
    look.y -= low;
    if (!fw.leave) this.sideAt = undefined;
    else if (this.sideAt === undefined) {
      this.sideAt = this.sideView();
      // With the car in between, a cut rather than a ride through it.
      const car = fw.way?.car;
      if (this.sideAt && car && crossesBox([c.position.x + W / 2, -c.position.z], [this.sideAt.x + W / 2, -this.sideAt.z], car, 0.3)) this.sideK = 1;
    }
    this.sideK = this.sideAt ? Math.min(1, this.sideK + dt / 1.1) : 0;
    if (this.sideAt && this.sideK > 0) {
      const k = THREE.MathUtils.smootherstep(this.sideK, 0, 1);
      const car = fw.way!.car!;
      const at = this.sideLook.set((px * 2 + car.x - W / 2) / 3, 1.05, (pz * 2 - car.y) / 3);
      c.position.lerp(this.sideAt, k);
      look.lerp(at, k);
    }
    c.lookAt(look);
  }

  /** Where the camera stands while they get in (undefined until they leave, null without a car). */
  private sideAt: THREE.Vector3 | null | undefined = undefined;
  private sideK = 0;
  private readonly sideLook = new THREE.Vector3();

  /** Is a scene point inside a wall, a tall shelf or the SUV, where the camera must not go? */
  private camBlocked(x: number, z: number): boolean {
    const fw = this.world;
    const W = fw.level.width;
    const D = fw.level.depth;
    const lx = x + W / 2;
    const ly = -z;
    const a = this.annex;
    if (a) {
      // Indoors the walls are walls: it stays in the room, in the bay the family came in by, in the
      // doorway or in the place beyond it.
      const m = 0.22;
      const inside = lx > m && lx < W - m && ly < D - m && ly > (this.entry > 0 ? m - this.entry : m);
      const beyond = x > a.x0 + m && x < a.x1 - m && z > a.z0 + m && z < a.z1 - m;
      const door = x > a.door[0] + 0.12 && x < a.door[1] - 0.12 && (fw.level.exitBack ? ly > D - 1 && ly < D + 1 : ly > -1 && ly < 1);
      if (!inside && !beyond && !door) return true;
    } else if (lx < -3 || lx > W + 3 || ly < -3 || ly > D + 3) {
      // In the open it may stand a few metres out, as it does in the top view.
      return true;
    }
    // The camp's wall and gate, low as they are, would fill the foot of the picture from behind.
    const layout = fw.level.layout;
    if ((layout === 'camp' || layout === 'gates') && fw.y > 0.4 && ly < -0.3) return true;
    const car = this.ride?.box;
    if (car && Math.abs(lx - car.x) < car.hw + 0.25 && Math.abs(ly - car.y) < car.hd + 0.25) return true;
    for (const sh of fw.shelves) {
      if (!TALL_KINDS.has(sh.kind)) continue;
      if (Math.abs(lx - sh.x) < sh.hw + 0.2 && Math.abs(ly - sh.y) < sh.hh + 0.2) return true;
    }
    return false;
  }

  /**
   * Getting into the SUV, the camera leaves Raj's shoulder for a spot off the car's side with a
   * clear view of his door: squeezed between a wall and the car it would see neither.
   */
  private sideView(): THREE.Vector3 | null {
    const fw = this.world;
    const out = fw.way?.out;
    const car = fw.way?.car;
    if (!out || !car) return null;
    const x = out.x - fw.level.width / 2;
    const z = -out.y;
    // Away from the car's side at the door.
    const away = Math.atan2(z + car.y, x - (car.x - fw.level.width / 2));
    const side = Math.abs(Math.cos(away)) * car.hd > Math.abs(Math.sin(away)) * car.hw ? (Math.cos(away) > 0 ? 0 : Math.PI) : Math.sin(away) > 0 ? Math.PI / 2 : -Math.PI / 2;
    let best: THREE.Vector3 | null = null;
    let score = -Infinity;
    for (let i = -7; i <= 7; i++) {
      const a = side + i * 0.17;
      let d = 0.4;
      while (d < 4.6 && !this.camBlocked(x + Math.cos(a) * (d + 0.2), z + Math.sin(a) * (d + 0.2))) d += 0.2;
      // A three-quarter view beats square on, and the nearer to where the camera is, the less it swings.
      const px = x + Math.cos(a) * d;
      const pz = z + Math.sin(a) * d;
      const s = Math.min(d, 4.2) * 1.4 - Math.abs(Math.abs(i * 0.17) - 0.65) * 2 - Math.hypot(px - this.camera.position.x, pz - this.camera.position.z) * 0.12;
      if (d > 1.8 && s > score) {
        score = s;
        best = new THREE.Vector3(px, 1.75, pz);
      }
    }
    return best;
  }

  private wrenchFor(fig: Figure): InHand {
    const w = new InHand('spanner', fig, this.mat, this.glowMat);
    w.mesh.scale.setScalar(0.78);
    w.mesh.visible = false;
    return w;
  }

  /** Dresses Raj, Tanvi and Lara for how far the story has come: 0 at home, 1 at the gates; `night`: what they slept in. */
  setWear(wear: number, night = false): void {
    const w = Math.round(wear * 4) / 4;
    if (w === this.wear && night === this.night) return;
    this.wear = w;
    this.night = night;
    const old = this.rajFig;
    if (!old) return;
    old.handR.remove(this.grip);
    this.raj.remove(old.root);
    old.dispose();
    this.rajFig = new Figure(armed(wornLook(this.clothes.raj, w)), this.mat, this.glowMat);
    this.raj.add(this.rajFig.root);
    this.rajFig.handR.add(this.grip);
    this.grip.position.copy(this.rajFig.holdR);
    this.rajFig.setGrip('R', 1);
    this.back = new BackWeapon(this.armMeshes, this.mat, this.rajFig.trunk);
    this.rajFig.torso.add(this.back.group, this.back.belt);
    const looks = [this.clothes.tanvi, this.clothes.lara];
    this.followers.forEach((f, i) => {
      this.scene.remove(f.fig.root);
      f.fig.dispose();
      f.fig = new Figure(wornLook(looks[i]!, w), this.mat, this.glowMat);
      f.fig.root.visible = false;
      if (i === 0) this.wrench = this.wrenchFor(f.fig);
      this.scene.add(f.fig.root);
    });
  }

  /** Little Wolf: lets the light out of him, if there is enough of it. */
  wakeWolf(): boolean {
    const fw = this.world;
    if (!this.hasDog || fw.escaped || !this.jobs.shine(fw)) return false;
    this.aura.wake();
    this.addShake(9);
    return true;
  }

  /** Called when Sheru gives the alarm. */
  onAlarm: (() => void) | null = null;
  /** Called when Tanvi's wrench lands. */
  onWrench: (() => void) | null = null;
  /** Called when Little Wolf lands on one of them. */
  onStrike: ((x: number, y: number) => void) | null = null;

  /** People and dog stand where they have just been put: nobody walks, turns or eases there. */
  cutPeople(): void {
    for (const z of this.zombieMeshes) if (z) z.lx = Number.NaN;
    this.rajYaw = this.lastPx = Number.NaN;
    this.sheru.root.rotation.y = Math.atan2(Math.cos(this.dog.heading), -Math.sin(this.dog.heading));
    this.dogLast.x = this.dog.x;
    this.dogLast.y = this.dog.y;
  }

  /** Sheru, for a scene: his legs and his mood. */
  get sheruMind(): Sheru {
    return this.mind;
  }

  flareWolf(): void {
    this.aura.wake();
    this.addShake(14);
  }

  /** Whether the camera may stand at a point of the level. */
  camFree(x: number, y: number): boolean {
    return !this.camBlocked(x - this.world.level.width / 2, -y);
  }

  /** What is really standing round a point of the level, for a scene played there. People and beasts are not part of it. */
  clutter(x: number, y: number, reach: number): Clutter {
    const skip = new Set<THREE.Object3D>([this.raj, this.sheru.root, this.campers.group]);
    if (this.people) skip.add(this.people);
    return new Clutter(this.scene, x - this.world.level.width / 2, -y, reach, skip);
  }

  /** Asks something of Sheru: to go (he picks what is wanted), or to stay or come. What he makes of it, or null. */
  askSheru(order: DogOrder): DogJob | 'come' | 'rest' | null {
    const fw = this.world;
    if (!this.hasDog || !fw.alive || fw.escaped) return null;
    if (order === 'stay') return this.jobs.stayOrCome() ? 'stay' : 'come';
    const job = this.jobs.go(fw, this.dogWorld);
    return job ?? (this.jobs.rest > 0 ? 'rest' : null);
  }

  /** Something loud next to them: Sheru flinches. */
  startleSheru(): void {
    if (this.sheru.root.visible && !this.world.escaped && !this.jobs.busy) this.mind.startle();
  }

  /** Sheru is along: he joins the family on the road out of Mumbai, and stays with Lara at times. */
  get hasDog(): boolean {
    const l = this.world.level;
    return l.layout !== 'flat' && l.layout !== 'stairwell' && l.layout !== 'apartment' && !l.alone;
  }

  /** Whether a ground point (scene coordinates) is in the camera's view, with a margin. */
  private onScreen(x: number, z: number): boolean {
    const p = this.ndc.set(x, 0.3 - (this.stairs?.down(-z) ?? 0), z).project(this.camera);
    return p.z < 1 && Math.abs(p.x) < 1.15 && Math.abs(p.y) < 1.15;
  }

}

/**
 * A failing tube light: steady most of the time, then every few seconds a short stutter of
 * dips, as a real starter does. It used to strobe between full and 15% several times a second,
 * which read as the whole room flickering.
 */
export function dyingTube(t: number): number {
  const cycle = t % 5.3;
  if (cycle > 0.9) return 1;
  // About 0.9 s of stutter: dips to 40% in short steps.
  const step = Math.floor(t * 14);
  return ((step * 2654435761) >>> 0) % 3 === 0 ? 0.4 : 1;
}

/** Raj's look on foot: his right arm is built, because it holds his weapon. */
function armed(look: Look): Look {
  return { ...look, rightArm: true, fist: 'R' };
}
