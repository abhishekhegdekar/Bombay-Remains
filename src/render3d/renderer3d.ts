import * as THREE from 'three';
import { present, shadowRes, shadowSoft, setRays, ultraOn } from './post';
import { bendPoint, clearBend, CURVES, roadCurve, roadHeading, setBend, SIDE } from './bend';
import { cutAlongRoad } from './tessellate';
import { captureLamps } from './panels';
import { Rider } from './riders';
import { addLampFlicker, lampUniforms, LAMP_FAIL, wetness } from './lamps';
import { leafLit, SWAY_PLANTS, wind, WIND_GLSL } from './wind';
import { addGrime } from './grime';
import { addCowMove, cowTime } from './cow';
import { addPassing, addSeeThrough } from './seeThrough';
import { WaterMaterial } from './water';
import { addSurfaces, loadSurfaces, setSurfacesPlain, Surf } from './surfaces';
import { sendAhead, warmScene } from './warm';
import { contactShadow, followShadow, seeStandIns } from './shadows';
import { PotholeDecals } from './potholes';
import { pickupFade } from './pickups';
import { BlobLayer } from './blobs';
import { dotBudget } from '../systems/apple';
import { Toss } from '../systems/toss';
import { GeoBuilder, noShape } from './geo';
import { castLess, roughFar } from './farShape';
import { weld } from './weld';
import { VehicleBody } from '../systems/vehicleBody';
import { ParticleCloud } from './cloud';
import { Spray } from './gore';
import { LightBeam } from './beam';
import { FireLayer } from './fire';
import { SkySmoke } from './skySmoke';
import { BALANCE as B } from '../data/balance';
import { laneCenter } from '../systems/collision';
import type { PowerKind, World } from '../systems/world';
import type { GraphicsQuality } from '../storage/save';
import { MAPS, type MapDef } from '../data/maps';
import { ObstacleKind } from '../data/obstacles';
import { buildBlock, CHUNK_M, poolTexture, roadShine, roadTexture, type BlockGeometry, type Puddle } from './city';
import { buildAuto } from './models';
import { fuelCanGeo, playerVehicleGeo, withoutRider } from './props';
import { VEHICLES, type AbilityKind, type VehicleId } from '../data/vehicles';
import { damageStage, RideDressing } from './rideFx';
import { RoadDead } from './roadDead';
import { captureGlass } from './cars';
import { GlassMaterial, addRoadDirt, addPaintGloss, addSoftCloseLight, paintUniforms } from './finish';
import { FreeRunFx } from './freeRunFx';
import { createSignAtlas, type SignAtlas } from './signs';
import { Beacon } from './beacon';
import { Butterflies, BUTTERFLIES } from './butterflies';
import { LightMotes, MOTES_HIGH, MOTES_MEDIUM } from './motes';
import { Ambient } from './ambient';
import { captureWheels, roadDistance, trafficMaterial, WheelRig, wheelTravel } from './wheels';
import { crowdClock, crowdMesh, crowdRide } from './crowd';
import { Figure } from './rig';
import { LOOKS } from './familyLooks';
import { seatFamily } from './seatedFamily';
import { SetPieces } from './setpieces';
import { groundBeside, vergeOf } from './footway';
import { SIGHT_BLOCKS, sightHook } from './sights';
import { ROAD_SIGN, type RoadSignId } from './signs';
import type { Sight } from '../data/beats';
import { buildShowroom, paintShowroomArt, TABLE_H, TANVI_AT } from './showroom';
import { FloorMirror } from './floorMirror';
import type { SetPiece } from '../data/beats';
import { ChaseCam, Glance, viewAheadFor, seatKind, type DriveView } from './views';
import { Cockpit } from './cockpit';
import { NO_INFO, type DashInfo } from './dashScreen';
import { SkyDome, skyFor } from './atmosphere';
import { cloudShade, setClouds } from './air';
import { placeCamera, lowView, dropCockpit, syncCockpit } from './roadCamera';
import { placeCoins, placePotholes, obstacleShapes, lightFires, placeChunks } from './roadThings';
import { resetDrop, resetFlake, updateRain, setRain } from './roadWeather';
import { BLOCK_VARIANTS, CHUNK_POOL, ROUGH_FROM, PARTICLES, RAIN_MAX, SNOW_MAX, POPUPS, VIEW_AHEAD, DUST, DEBRIS, EXHAUST, SMOKE, PARTICLE_COLOURS, into, type Chunk, type ObstacleMesh } from './roadKit';

/** 2.5D isometric view: a low-poly 3D street under an angled camera. */

/** The roof gun's flash. */
const MUZZLE = new THREE.Color('#ffcf70');
/** Where the sun sits relative to the point it aims at. */
const SUN_OFFSET = new THREE.Vector3(-14, 26, 12);
/**
 * The low views face the horizon, so there the sun moves round to the side by day, which keeps
 * colours bright, and stands ahead at dawn and dusk, when it lights the haze and throws long rays.
 */
const SUN_AHEAD = new THREE.Vector3(-20, 25, -3);
const SUN_AHEAD_LOW = new THREE.Vector3(-13, 7.5, -32);

/** Ability glow colours: the ring under the ride, and the horn's wave. */
/** Height of the garage's display plinth, metres. */
/** What the camera is for: the title screen, a run, or the ride on its turntable. */
export type ViewMode = 'menu' | 'game' | 'garage';

/** Height of the garage turntable the ride stands on, metres. */
const PLINTH_H = TABLE_H;

const ABILITY_COLOUR: Record<AbilityKind, string> = { jugaad: '#ffc21a', wheelie: '#7fe08a', shove: '#ff8a3a', horn: '#9fd4ff' };

export class Renderer3D {
  speedFx = 0;
  private readonly gl: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(38, 1, 0.5, 400);
  private readonly sunAim = new THREE.Vector3();
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  private readonly headlight: THREE.SpotLight;
  readonly ground: THREE.Mesh;
  readonly chunks: Chunk[] = [];
  blockGeos: BlockGeometry[] = [];
  roadMats: Array<THREE.MeshLambertMaterial | THREE.MeshPhongMaterial> = [];
  private roadGeo: THREE.PlaneGeometry;
  /** Stands in for a shape that is not there (yet). */
  readonly empty = noShape();
  private crowdStand: THREE.Mesh | null = null;
  readonly glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  private readonly poolMat: THREE.MeshBasicMaterial;
  readonly propMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  /**
   * Player cars and vans: lit like the props, but with a clear-coat sheen, so paint and glass catch
   * the sun, street lamps and headlights (a matte finish read as plastic).
   */
  readonly paintMat = new THREE.MeshPhongMaterial({ vertexColors: true, specular: '#3c3c40', shininess: 55 });
  /** The garage floor's mirror (High only), the turntable, and how far the player has turned it. */
  private mirror: FloorMirror | null = null;
  private garageArt: THREE.Texture | null = null;
  private garageFloor: THREE.Mesh | null = null;
  private turntable: THREE.Object3D | null = null;
  private garageTurn = 0;
  private garageSpin = 0;
  /** See-through windows on the player's car, reflecting the sky and the street lights. */
  private readonly glassMat = new GlassMaterial();
  /** Road dirt on the player's paint: builds up through a drive, washed off for the next. */
  private readonly dirt = addRoadDirt(this.paintMat);
  /** Moving traffic: the prop material, with wheels that turn as it drives (see wheels.ts). */
  readonly trafficMat = trafficMaterial(this.propMat);
  /** Things standing in the road (cars, lorries, cows): the props' look, and it fades as the camera passes. */
  readonly stoodMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  readonly cowMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private readonly waterMat = new WaterMaterial();
  obstacleGeos: THREE.BufferGeometry[][] = [];
  readonly coinMeshes: THREE.Mesh[] = [];
  readonly canMeshes: THREE.Mesh[] = [];
  /** Free Run power-ups: a small pool of each kind, and the shield bubble and nitro flames on the player. */
  readonly powerPool: Record<PowerKind, THREE.Group[]> = { magnet: [], shield: [], double: [], nitro: [], chest: [] };
  shieldBubble!: THREE.Mesh;
  nitroFlame!: THREE.Group;
  readonly coinMat = new THREE.MeshLambertMaterial({ color: '#ffc21a', emissive: '#7a5200', emissiveIntensity: 0.8 });
  private readonly coinRimMat = new THREE.MeshLambertMaterial({ color: '#e09a00', emissive: '#5a3a00' });
  /** Coins turn see-through in the low views (pickups.ts). */
  readonly coinFade = pickupFade();
  private readonly tracer: THREE.Line;
  private readonly flash: THREE.PointLight;
  private tracerT = 0;
  readonly rain: THREE.LineSegments;
  readonly rainPos: Float32Array;
  rainCount = 0;
  readonly snow: THREE.Points;
  readonly snowPos: Float32Array;
  readonly snowPhase = new Float32Array(SNOW_MAX);
  map: MapDef = MAPS.mumbai;
  private readonly atlas: SignAtlas;
  private readonly ambient: Ambient;
  private readonly signMat: THREE.MeshLambertMaterial;
  /** Shared clock for the wind shader. */
  private readonly windTime = { value: 0 };
  readonly windV = new THREE.Vector2();
  /** Pollen by day and fireflies by night over the verges (Medium and High). */
  private readonly motes: LightMotes;
  private motesWanted = 0;
  /** Butterflies over the verges on dry days (Medium and High). */
  private readonly butterflies = new Butterflies();
  private butterfliesWanted = 0;
  /** The camp's lighthouse beam on the final drives. */
  private readonly beacon: Beacon;
  private beaconGoal = 0;
  /** Inner glow of leaves (see blockMat); set per map and graphics preset. */
  private readonly leafGlow = { value: new THREE.Color(0, 0, 0) };
  /** Metres at which grass has sunk into the ground (the far view of a block has none). */
  private readonly bladeFar = { value: 40 };
  private leafGlowBase = new THREE.Color(0, 0, 0);
  private tailMat: THREE.MeshLambertMaterial | null = null;
  private headMat: THREE.MeshLambertMaterial | null = null;
  private night = false;

  private applyHeadMat(): void {
    if (this.headMat) this.headMat.emissiveIntensity = this.night ? 2.2 : 0.35;
  }
  /** The vehicle's springy body: lean, pitch, bumps and hit reactions on top of the lane rules. */
  readonly body = new VehicleBody();
  /** Obstacles knocked aside, with when and which way. */
  readonly knocked = new Map<object, { t0: number; dir: number; toss?: Toss; last?: number }>();
  /** Indicators, damage and armour plates on the ride. */
  private dressing: RideDressing | null = null;
  /** The zombies near the ride, with full bodies (null on roads without any). */
  dead: RoadDead | null = null;
  /** Headlight strength for this map, before damage. */
  private headBase = 0;
  private armourLevel = 0;
  /** A ring on the road that shows an ability going off. */
  private abilityRing!: THREE.Mesh;
  private ringT = 0;
  private ringKind: AbilityKind = 'horn';
  private bonnetSmoke = 0;
  /** Fares and drop-off gates. */
  private freeFx!: FreeRunFx;
  roadW = 9;
  readonly slots: ObstacleMesh[] = [];
  auto = new THREE.Group();
  private wheelRig: WheelRig | null = null;
  /** Tanvi's workshop, shown instead of the road in the garage (built the first time it opens). */
  private showroom: THREE.Group | null = null;
  /** True while the garage is open: the road, its traffic and its coins are hidden. */
  inGarage = false;
  /** Whether the garage's own light is on (swapped back to the map's when the garage closes). */
  private garageLit = false;
  vehicleId: VehicleId = 'auto';
  vehiclePaint: string | undefined;
  private readonly pX = new Float32Array(PARTICLES);
  private readonly pY = new Float32Array(PARTICLES);
  private readonly pH = new Float32Array(PARTICLES);
  private readonly pVx = new Float32Array(PARTICLES);
  private readonly pVy = new Float32Array(PARTICLES);
  private readonly pVh = new Float32Array(PARTICLES);
  private readonly pLife = new Float32Array(PARTICLES);
  private readonly pMax = new Float32Array(PARTICLES);
  private readonly pSize = new Float32Array(PARTICLES);
  private readonly pKind = new Uint8Array(PARTICLES);
  /** Dust, smoke, exhaust and sparks: one draw call for all of them. */
  private readonly cloud = new ParticleCloud(PARTICLES);
  /** The headlight's visible cone at night; stronger in rain and fog. */
  private readonly beam = new LightBeam();
  /** Smoke columns over a burning city (Story roads only). */
  skySmoke!: SkySmoke;
  /** Every fire along the stretch of road in view: braziers in the blocks, debris under the smoke. */
  readonly roadFires = new FireLayer();
  /** Where the sun sits relative to what it lights: lower at dawn and dusk. */
  private readonly sunOffset = SUN_OFFSET.clone();
  /** The sun's place for the chase and cockpit views (see SUN_AHEAD). */
  private readonly sunAhead = new THREE.Vector3().copy(SUN_AHEAD);
  private pNext = 0;
  private readonly popEls: HTMLDivElement[] = [];
  private readonly popX = new Float32Array(POPUPS);
  private readonly popY = new Float32Array(POPUPS);
  private readonly popLife = new Float32Array(POPUPS);
  private popNext = 0;
  private readonly tmp = new THREE.Vector3();
  private readonly tmp2 = new THREE.Vector3();
  private w = 1;
  private h = 1;
  private dpr = 1;
  quality: GraphicsQuality;
  /** The soft shadow under the player's ride where the shadow map is off. */
  private readonly contact = contactShadow(0.62);
  /** Contact patches under people, zombies and cows on the road, one draw for them all. */
  readonly roadBlobs = new BlobLayer(96);
  /** Pale broken lips on potholes and puddles, so they read from the chase and cockpit views. */
  /** Every pothole and puddle on the road: one parallax decal each, in one draw. */
  readonly holes = new PotholeDecals();
  /** 0 in the top view, easing to 1 in the chase and cockpit views. */
  lowK = 0;
  private readonly coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  camX = 0;
  camRoll = 0;
  /** Which driving view the player picked (see views.ts). Cut scenes, the menu and the garage ignore it. */
  driveView: DriveView = 'top';
  readonly chase = new ChaseCam();
  readonly glance = new Glance();
  /** The right stick while driving: a look round, let go it comes back. */
  lookX = 0;
  lookY = 0;
  /** The dashboard, wheel and bonnet for the cockpit view, built for the current ride when first needed. */
  cockpit: Cockpit | null = null;
  /** What the dials and the phone on the dash say; kept up to date by the game. */
  readonly dash: DashInfo = { ...NO_INFO };
  /** Interior trim for the cockpit: smooth-shaded, not faceted like the street props. */
  readonly cockpitMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  /** True while the ride's outside is drawn only into the shadow map (the cockpit view). */
  outsideHidden = false;
  /** The sky over the road, for the low views that look at the horizon (the top view never sees it). */
  readonly skyDome = new SkyDome(skyFor('day', '#9fb8d0'));
  readonly eyeTmp = new THREE.Vector3();
  readonly fwdTmp = new THREE.Vector3();
  time = 0;
  shake = 0;
  /** 1 normal; lower with the Less camera shake setting. */
  shakeScale = 1;
  private crashDir = 1;
  private puff = 0;
  private smoke = 0;

  constructor(canvas: HTMLCanvasElement, readonly world: World, quality: GraphicsQuality, map: MapDef = MAPS.mumbai) {
    this.quality = quality;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: quality === 'medium', powerPreference: 'high-performance' });
    // Reading each shader's log makes the page wait for it to link, which stopped the game for up to
    // two seconds at every new place. Only the dev server asks.
    this.gl.debug.checkShaderErrors = import.meta.hot !== undefined;
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.05;
    // PCFSoftShadowMap is gone from three; PCF with a radius gives the same soft edge.
    this.gl.shadowMap.type = THREE.PCFShadowMap;
    world.viewAhead = VIEW_AHEAD;
    this.skyDome.mesh.visible = false;
    this.scene.add(this.skyDome.mesh);

    this.scene.fog = new THREE.Fog('#000000', 40, 110);
    this.hemi = new THREE.HemisphereLight('#ffe7c4', '#6d5a46', 1.6);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#ffd6a0', 2.6);
    seeStandIns(this.sun);
    this.sun.shadow.camera.left = -26;
    this.sun.shadow.camera.right = 26;
    this.sun.shadow.camera.top = 34;
    this.sun.shadow.camera.bottom = -34;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 90;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);

    const groundMat = new THREE.MeshLambertMaterial({ color: '#a99273' });
    addSurfaces(groundMat, Surf.Generic);
    // Rows of vertices every 12 m along the road, and columns where the land stops turning with it,
    // so the ground follows the winding road (see bend.ts).
    const groundGeo = new THREE.PlaneGeometry(600, 480, 4, 40);
    const gp = groundGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < gp.count; i++) if (Math.abs(gp.getX(i)) === 150) gp.setX(i, Math.sign(gp.getX(i)) * SIDE);
    this.ground = new THREE.Mesh(groundGeo, groundMat);
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.y = -0.03;
    // After everything solid: most of it lies under the road and behind the houses, and is then never coloured.
    this.ground.renderOrder = 1;
    this.scene.add(this.ground);

    // Street blocks: a few designs per map, reused as the road scrolls.
    const blockMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    // Breeze: leaves and bunting carry a 'sway' weight and move with a gentle, uneven wind.
    blockMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.windTime;
      shader.uniforms.uLeafGlow = this.leafGlow;
      shader.uniforms.uBladeFar = this.bladeFar;
      shader.uniforms.uWind = wind.uWind;
      shader.uniforms.uWindT = wind.uWindT;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float sway;\nuniform float uTime;\nuniform float uBladeFar;\nvarying float vSway;\n' + WIND_GLSL)
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vSway = sway >= 2.0 ? 0.0 : sway;
          if (sway >= 2.0) {
            // Overhead wires (sway 2): pinned at the poles (every block, 10 m in), they swing
            // most at mid-span, pushed downwind by the gust and rocking a little on their own.
            vec4 wp = modelMatrix * vec4(position, 1.0);
            float span = sin(fract((-wp.z - 10.0) / ${CHUNK_M.toFixed(1)}) * 3.14159);
            float g = uWind.z * brGust(wp.xyz);
            vec3 dw = brWindLocal();
            float rock = sin(uWindT * 1.4 + wp.x * 0.7 + floor((-wp.z - 10.0) / ${CHUNK_M.toFixed(1)}) * 1.9);
            transformed.x += span * g * (dw.x * 0.14 + rock * 0.05);
            transformed.y += span * g * sin(uWindT * 1.1 + wp.x) * 0.025;
          } ${SWAY_PLANTS} else if (sway < 0.0) {
            // Afloat: the swell lifts and drops the boat, and a shorter wave across it rolls it.
            vec4 wp = modelMatrix * vec4(position, 1.0);
            float heave = sin(uTime * 1.1 + wp.z * 0.18 + wp.x * 0.05) * 0.12;
            float roll = sin(uTime * 1.5 + wp.z * 0.09 + wp.x * 0.7) * 0.06;
            transformed.y += -sway * (heave + roll);
          }`,
        );
      shader.fragmentShader = leafLit(shader.fragmentShader);
    };
    addGrime(blockMat, 0.9);
    addSurfaces(blockMat);
    addSeeThrough(blockMat, true);
    addSeeThrough(this.glowMat);
    addSurfaces(this.propMat, -1, 0.7);
    addSoftCloseLight(this.propMat);
    addSurfaces(this.paintMat, -1, 0.35);
    addPaintGloss(this.paintMat);
    // Traffic shells are smooth lofts (cars.ts): shade them smooth, with a softer clear coat.
    this.trafficMat.flatShading = false;
    addPaintGloss(this.trafficMat, { value: 0.55 });
    // The ones that stand still go by the same way, so they need the look of the props with it.
    addSurfaces(this.stoodMat, -1, 0.7);
    addSoftCloseLight(this.stoodMat);
    addPassing(this.trafficMat);
    addPassing(this.stoodMat);
    addSoftCloseLight(this.cowMat);
    addCowMove(this.cowMat);
    addPassing(this.cowMat);
    this.atlas = createSignAtlas();
    this.ambient = new Ambient(this.scene, this.propMat);
    this.motes = new LightMotes(this.scene);
    this.scene.add(this.butterflies.mesh);
    this.beacon = new Beacon(this.scene);
    this.signMat = new THREE.MeshLambertMaterial({ map: this.atlas.texture, side: THREE.DoubleSide });
    addSeeThrough(this.signMat);
    this.poolMat = new THREE.MeshBasicMaterial({
      map: poolTexture(), vertexColors: true, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    // Lamp heads (glow), their haloes and pools (pools) stutter and die together where the power fails.
    addLampFlicker(this.glowMat);
    addLampFlicker(this.poolMat);
    this.roadGeo = new THREE.PlaneGeometry(9, CHUNK_M);
    const empty = this.empty;
    for (let i = 0; i < CHUNK_POOL; i++) {
      const block = new THREE.Mesh(empty, blockMat);
      block.castShadow = true;
      castLess(block);
      roughFar(block, CHUNK_M, () => this.bladeFar.value);
      block.receiveShadow = true;
      const glow = new THREE.Mesh(empty, this.glowMat);
      const pools = new THREE.Mesh(empty, this.poolMat);
      pools.renderOrder = 2;
      const signs = new THREE.Mesh(empty, this.signMat);
      signs.receiveShadow = true;
      const road = new THREE.Mesh(this.roadGeo, blockMat);
      road.receiveShadow = true;
      const water = new THREE.Mesh(empty, this.waterMat);
      water.renderOrder = 1;
      const crowd = crowdMesh(empty);
      this.scene.add(block, glow, pools, signs, road, water, crowd);
      this.chunks.push({ k: -999, block, glow, pools, signs, road, water, crowd, fires: [], verge: 'footpath' });
    }

    // Obstacles: one mesh per slot in the world's pool (potholes are drawn into the road, see potholes.ts).
    for (let i = 0; i < world.obstacles.length; i++) {
      const group = new THREE.Group();
      const prop = new THREE.Mesh(empty, this.propMat);
      prop.castShadow = true;
      prop.receiveShadow = true;
      group.add(prop);
      group.visible = false;
      this.scene.add(group);
      this.slots.push({ group, prop });
    }
    // Hidden, never drawn: they have the shaders of what comes down the road made ready with the rest (warm.ts).
    for (const mat of [this.trafficMat, this.stoodMat, this.cowMat]) {
      const first = new THREE.Mesh(empty, mat);
      first.receiveShadow = true;
      first.visible = false;
      this.scene.add(first);
    }

    // Coins: gold discs standing on edge.
    const coinGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.09, 18);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = this.coinMat;
    const rimGeo = new THREE.TorusGeometry(0.4, 0.05, 6, 18);
    const rimCoinMat = this.coinRimMat;
    this.coinFade.apply(coinMat);
    this.coinFade.apply(rimCoinMat);
    const canGeo = fuelCanGeo();
    for (let i = 0; i < world.coins.length; i++) {
      const m = new THREE.Mesh(coinGeo, coinMat);
      const rim = new THREE.Mesh(rimGeo, rimCoinMat);
      // After the pothole decals, so a see-through coin never hides the hole behind it.
      m.renderOrder = rim.renderOrder = 2;
      m.add(rim);
      m.castShadow = true;
      m.visible = false;
      this.scene.add(m);
      this.coinMeshes.push(m);
      const can = new THREE.Mesh(canGeo, this.propMat);
      can.castShadow = true;
      can.visible = false;
      this.scene.add(can);
      this.canMeshes.push(can);
    }

    // Power-ups: floating tokens over a glowing ring, three of each kind.
    for (const k of Object.keys(this.powerPool) as PowerKind[]) {
      for (let i = 0; i < 3; i++) {
        const g = powerToken(k);
        g.visible = false;
        this.scene.add(g);
        this.powerPool[k].push(g);
      }
    }
    this.shieldBubble = new THREE.Mesh(
      new THREE.SphereGeometry(1.9, 20, 14),
      new THREE.MeshBasicMaterial({ color: '#6ec8ff', transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.shieldBubble.scale.set(1, 0.75, 1.3);
    this.shieldBubble.visible = false;
    this.scene.add(this.shieldBubble);
    const ringGeo = new THREE.RingGeometry(0.86, 1, 40);
    ringGeo.rotateX(-Math.PI / 2);
    this.abilityRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.abilityRing.visible = false;
    this.scene.add(this.abilityRing);
    this.nitroFlame = new THREE.Group();
    const flameMat = new THREE.MeshBasicMaterial({ color: '#ff9a2a', transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
    for (const sx of [-0.35, 0.35]) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.1, 8), flameMat);
      f.rotation.x = -Math.PI / 2;
      f.position.set(sx, 0.45, 2.1);
      this.nitroFlame.add(f);
    }
    this.nitroFlame.visible = false;
    this.scene.add(this.nitroFlame);

    // Roof gun tracer and muzzle flash.
    this.tracer = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: '#ffe9a0', transparent: true }));
    this.tracer.frustumCulled = false;
    this.tracer.visible = false;
    this.scene.add(this.tracer);
    this.flash = new THREE.PointLight(MUZZLE, 0, 9, 1.6);
    this.scene.add(this.flash);

    // Rain: short streaks that fall around the camera's target.
    this.rainPos = new Float32Array(RAIN_MAX * 6);
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    this.rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: '#b8cbe6', transparent: true, opacity: 0.5 }));
    this.rain.frustumCulled = false;
    this.scene.add(this.rain);
    this.pieces = new SetPieces(this.scene, this.propMat, this.glowMat);

    // Snow: round soft points.
    this.snowPos = new Float32Array(SNOW_MAX * 3);
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPos, 3));
    const flake = document.createElement('canvas');
    flake.width = flake.height = 32;
    const fctx = flake.getContext('2d')!;
    const fg = fctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    fg.addColorStop(0, 'rgba(255,255,255,1)');
    fg.addColorStop(0.5, 'rgba(255,255,255,0.7)');
    fg.addColorStop(1, 'rgba(255,255,255,0)');
    fctx.fillStyle = fg;
    fctx.fillRect(0, 0, 32, 32);
    this.snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({
      size: 0.32, map: new THREE.CanvasTexture(flake), transparent: true, depthWrite: false, color: '#f4f6ff',
    }));
    this.snow.frustumCulled = false;
    this.snow.visible = false;
    this.scene.add(this.snow);

    this.headlight = new THREE.SpotLight('#fff1c8', 0, 34, 0.55, 0.65, 1.1);
    this.scene.add(this.headlight, this.headlight.target, this.beam.mesh);
    this.skySmoke = new SkySmoke(this.scene);
    this.scene.add(this.roadFires.build(24)!);

    this.scene.add(this.contact, this.roadBlobs.mesh, this.holes.mesh, this.holes.markers.mesh);
    this.freeFx = new FreeRunFx(this.scene, this.propMat, this.world.roadWidth);
    this.setMap(map);

    this.scene.add(this.cloud.points, this.spray.mesh);

    // Floating text popups are HTML, positioned over the 3D view each frame.
    const layer = document.createElement('div');
    layer.className = 'popups';
    canvas.parentElement?.appendChild(layer);
    for (let i = 0; i < POPUPS; i++) {
      const el = document.createElement('div');
      el.className = 'popup';
      el.hidden = true;
      layer.appendChild(el);
      this.popEls.push(el);
    }
    this.setQuality(quality);
  }

  /** The map's own sky, fog colour, sun and fill light (the garage swaps them for its lamps). */
  private applyMapLight(): void {
    const L = this.map.light;
    const sky = new THREE.Color(L.sky);
    this.scene.background = sky;
    (this.scene.fog as THREE.Fog).color.copy(sky);
    this.hemi.color.set(L.hemiSky);
    this.hemi.groundColor.set(L.hemiGround);
    this.hemi.intensity = L.hemi;
    this.sun.color.set(L.sun);
    this.sun.intensity = L.sunIntensity;
    this.gl.toneMappingExposure = L.exposure;
    this.glassMat.setSky(L.hemiSky, sky, !!L.night);
    // The paint mirrors the same sky, the road below it, and the lamps at night.
    if (L.night) paintUniforms.uPaintTop.value.copy(sky).multiplyScalar(0.6);
    else paintUniforms.uPaintTop.value.set(L.hemiSky);
    paintUniforms.uPaintLow.value.copy(sky).lerp(new THREE.Color('#ffffff'), L.night ? 0.05 : 0.25);
    paintUniforms.uPaintGround.value.set(L.hemiGround).multiplyScalar(0.35);
    paintUniforms.uPaintLamps.value = L.night ? 0.7 : 0;
    // A low sun at dawn and dusk: from further round and lower, so shadows run long.
    const k = L.sunLow ?? 0;
    this.sunOffset.set(SUN_OFFSET.x - 10 * k, SUN_OFFSET.y - 13 * k, SUN_OFFSET.z - 5 * k);
    // The sky the low views see: built round the fog colour, its sun where the shadows say it is.
    const wet = this.map.weather === 'rain' || this.map.weather === 'drizzle';
    const look = skyFor(k > 0.6 ? (L.night ? 'dusk' : 'dawn') : L.night ? 'night' : 'day', sky);
    this.skyDome.set(look);
    if (look.night) this.sunAhead.copy(this.sunOffset);
    else this.sunAhead.lerpVectors(SUN_AHEAD, SUN_AHEAD_LOW, k);
    // Painted lower in the sky than it casts from, so the low views see it over the road while
    // shadows stay short enough to leave the road lit.
    if (look.night) this.tmp.copy(look.sunDir);
    else this.tmp.set(-0.5 + 0.24 * k, 0.3 - 0.15 * k, -0.86);
    this.skyDome.sunAt(this.tmp.normalize(), new THREE.Color(look.night ? look.sun : L.sun), look.night ? 0 : (0.55 + 0.45 * k) * (wet ? 0.6 : 1));
    this.skyDome.haze = wet ? 0.6 : 0.85;
    this.skyDome.setClouds(this.map.weather === 'rain' || this.map.weather === 'drizzle' ? 0.9 : L.night ? 0.35 : 0.6);
  }

  /**
   * Workshop light: a warm key from the lamps in front, a soft fill, and the cool evening through the
   * open door behind the ride (the headlight's lamp does that job here, so no light is added and no
   * shader has to be rebuilt).
   */
  private applyGarageLight(): void {
    const dark = new THREE.Color('#1c1a20');
    this.scene.background = dark;
    (this.scene.fog as THREE.Fog).color.copy(dark);
    this.hemi.color.set('#ffe0bd');
    this.hemi.groundColor.set('#4a3f3a');
    this.hemi.intensity = 0.95;
    this.sun.color.set('#ffd3a0');
    this.sun.intensity = 1.9;
    this.sunOffset.set(9, 21, 15);
    this.headlight.color.set('#8fb0ff');
    this.headlight.angle = 0.75;
    this.headlight.distance = 20;
    this.gl.toneMappingExposure = 1.0;
    this.glassMat.setSky(new THREE.Color('#ffdcb0').multiplyScalar(0.7), new THREE.Color('#5f6f9c'), true);
    // Clear coat: the lamps' warm roof above, the evening low behind.
    paintUniforms.uPaintTop.value.set('#d8a874').multiplyScalar(0.55);
    paintUniforms.uPaintLow.value.set('#7f8dc0');
    paintUniforms.uPaintGround.value.set('#1a1716');
    paintUniforms.uPaintLamps.value = 0.8;
  }

  /**
   * The garage: Tanvi's workshop round the ride (see showroom.ts) in place of the road. Built the
   * first time the garage opens and kept for later visits; it sits wherever the ride is.
   */
  private showGarage(on: boolean, px: number, cam: number): void {
    if (on !== this.garageLit) {
      this.garageLit = on;
      if (on) {
        this.applyGarageLight();
        this.garageTurn = 0;
      } else {
        this.headlight.color.set('#fff1c8');
        this.camera.clearViewOffset();
        this.applyMapLight();
      }
    }
    if (!on) {
      if (this.showroom?.visible) {
        this.showroom.visible = false;
        // Out on the road the room's pictures only take up memory; coming back loads them again.
        this.mirror?.free();
        this.garageArt?.dispose();
      }
      return;
    }
    if (!this.showroom) {
      const geo = buildShowroom();
      const g = new THREE.Group();
      const room = new THREE.MeshLambertMaterial({ vertexColors: true });
      addSurfaces(room);
      const polished = new THREE.MeshLambertMaterial({ vertexColors: true });
      addSurfaces(polished);
      this.mirror = new FloorMirror();
      this.mirror.patch(polished);
      const main = new THREE.Mesh(geo.main, room);
      const floor = new THREE.Mesh(geo.floor, polished);
      const table = new THREE.Mesh(geo.table, room);
      for (const m of [main, floor, table]) m.receiveShadow = true;
      table.castShadow = true;
      const glow = new THREE.Mesh(geo.glow, this.glowMat);
      const tex = (this.garageArt = new THREE.CanvasTexture(paintShowroomArt()));
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      const art = new THREE.Mesh(geo.art, new THREE.MeshBasicMaterial({ map: tex, fog: false }));
      g.add(main, floor, table, glow, art);
      this.scene.add(g);
      this.showroom = g;
      this.garageFloor = floor;
      this.turntable = table;
      // Compile the room's shaders now, before its first frame, so opening the garage never hitches.
      this.warmNext = true;
    }
    this.showroom.visible = true;
    this.showroom.position.set(px, 0, -cam);
  }

  /** The player drags the turntable round (radians); it keeps a little of the push. */
  turnRide(by: number): void {
    this.garageTurn += by;
    this.garageSpin = by * 8;
  }

  /** True when the road being driven is a night one. */
  get nightDrive(): boolean {
    return !!this.map.light.night;
  }

  /** The shared WebGL renderer, for other views such as the on-foot sections. */
  get webgl(): THREE.WebGLRenderer {
    return this.gl;
  }

  /** Builds the player's vehicle: the detailed auto, or a merged low-poly model with brake lights. */
  private buildVehicle(id: VehicleId, paint?: string): THREE.Group {
    let g: THREE.Group;
    // The wheels are built apart from the body so they can roll, steer and ride the suspension.
    let glass: THREE.BufferGeometry | null = null;
    // The lamps too, so they can light up, brake and blink.
    const { result: { result: built, lamps }, wheels } = captureWheels(() => captureLamps(() => {
      if (id === 'auto' || id === 'eauto') return id === 'eauto' ? buildAuto({ body: paint ?? VEHICLES.eauto.paint!, roof: '#ecebe4', electric: true }) : buildAuto({ body: paint });
      const cap = captureGlass(() => withoutRider(() => playerVehicleGeo(id, paint)));
      glass = cap.glass;
      return cap.result;
    }));
    this.wheelRig?.dispose();
    this.wheelRig = new WheelRig(wheels, this.paintMat, wheelTravel(id));
    if (built instanceof THREE.Group) {
      g = built;
    } else {
      g = new THREE.Group();
      const body = new THREE.Mesh(built, this.paintMat);
      body.castShadow = true;
      g.add(body);
      if (glass) {
        const pane = new THREE.Mesh(glass, this.glassMat);
        pane.renderOrder = 3;
        g.add(pane);
      }
      if (id === 'rig') this.seatFamily(g);
    }
    const tail = new THREE.MeshLambertMaterial({ color: '#7a1410', emissive: '#ff2a1a', emissiveIntensity: 0.7, name: 'tail' });
    // Headlamps that glow: brighter at night.
    const head = new THREE.MeshLambertMaterial({ color: '#d8d0b0', emissive: '#fff1c8', emissiveIntensity: 0.4, name: 'head' });
    if (lamps.tail) g.add(new THREE.Mesh(lamps.tail, tail));
    if (lamps.head) g.add(new THREE.Mesh(lamps.head, head));
    this.rider?.dispose();
    this.rider = Rider.of(id, this.propMat);
    if (this.rider) g.add(this.rider.root);
    g.add(this.wheelRig.group);
    this.dressing?.dispose();
    this.dressing = new RideDressing(id, VEHICLES[id], lamps);
    this.dressing.setArmour(id === 'rig' ? this.armourLevel : 0);
    g.add(this.dressing.group);
    this.tailMat = null;
    this.headMat = null;
    g.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshLambertMaterial | undefined;
      if (m && m.name === 'tail') this.tailMat = m;
      if (m && m.name === 'head') this.headMat = m;
    });
    this.applyHeadMat();
    return g;
  }

  /** The person driving, on every ride but Raj's SUV (which seats the family). */
  private rider: Rider | null = null;
  private seats: { tanvi: THREE.Group; survivors: THREE.Group[]; load: THREE.Group; kids: THREE.Group[] } | null = null;
  private survivorCount = 0;
  private twoUp = false;
  private tanviFig: Figure | null = null;

  private seatFamily(g: THREE.Group): void {
    // The light bodies: on the road the family is only ever seen through the car's windows.
    const fine = GeoBuilder.leafFine;
    GeoBuilder.leafFine = false;
    this.seats = seatFamily(g, this.propMat);
    GeoBuilder.leafFine = fine;
    this.applySeats();
  }

  private applySeats(): void {
    if (!this.seats) return;
    this.seats.survivors.forEach((s, i) => (s.visible = i < this.survivorCount));
    this.seats.load.visible = this.survivorCount < 2;
    for (const o of this.seats.kids) o.visible = !this.twoUp;
  }

  /** In the workshop Tanvi stands by her bench wiping her hands, one eye on the ride. */
  private drawTanvi(show: boolean, px: number, cam: number): void {
    if (this.seats) this.seats.tanvi.visible = !show;
    if (!show) {
      if (this.tanviFig) this.tanviFig.root.visible = false;
      return;
    }
    if (!this.tanviFig) {
      this.tanviFig = new Figure({ ...LOOKS.tanvi, rightArm: true }, this.propMat);
      this.tanviFig.setExpression('warm');
      this.scene.add(this.tanviFig.root);
      const rag = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), new THREE.MeshLambertMaterial({ color: '#b9583c' }));
      rag.scale.set(1.2, 0.55, 1);
      rag.position.set(0, -0.1, 0.03);
      this.tanviFig.handR.add(rag);
    }
    const f = this.tanviFig;
    const t = this.time;
    f.root.visible = true;
    f.root.position.set(px + TANVI_AT.x, 0, -cam + TANVI_AT.z);
    f.root.rotation.y = TANVI_AT.yaw;
    f.pose({ phase: 0, stride: 0, time: t, lean: 0 });
    // Wiping one hand with the rag in the other, stopping now and then to look.
    const busy = Math.sin(t * 0.5) > -0.55 ? 1 : 0.15;
    const rub = Math.sin(t * 6.5) * 0.09 * busy;
    f.armR.rotation.set(-0.5, 0, -0.1);
    f.foreR.rotation.set(-1.15 + rub, 0, -0.62);
    f.armL.rotation.set(-0.5, 0, 0.1);
    f.foreL.rotation.set(-1.1, 0, 0.6);
    f.head.rotation.set(0.12 + 0.14 * busy + Math.sin(t * 0.7) * 0.03, 0.18 - 0.2 * busy, 0.04);
  }

  private readonly pieces: SetPieces;
  private readonly muzzle = new THREE.Vector3();
  private baseRain = 0;
  fogK = 0;
  flashK = 0;
  get lightning(): number {
    return this.flashK;
  }

  readyPieces(kinds: readonly SetPiece[]): void {
    this.pieces.ready(kinds, this.roadW, vergeOf(this.map.style.terrain));
    this.mount();
    this.dressing?.readyClingers();
    this.warmNext = true;
  }

  /** A Story set piece starts now, at the SUV's place on the road. */
  stage(kind: SetPiece): void {
    this.pieces.start(kind, this.world.dist, this.roadW);
  }

  blood = false;
  /** What flies off the dead when the SUV goes through them (gore.ts, the same as on foot). */
  readonly spray = new Spray();
  readonly splatted = new WeakSet<object>();

  /** Blood setting: pools and drops when the SUV hits a zombie. */
  setBlood(on: boolean): void {
    this.blood = on;
  }

  /** The bumper goes through one of the dead: dust and rags go up and ahead, blood with the setting on. */
  ram(x: number, y: number): void {
    const [wx, wz] = [x - this.roadW / 2, -y];
    const fast = Math.min(3.2, 1 + this.world.speed * 0.09);
    this.spray.dust(wx, 0.7, wz, 0, -fast, 7, 0.55);
    this.spray.scraps(wx, 1, wz, 0, -fast, 7, '#6a6558', 0, 0.045);
    if (this.blood) this.spray.blood(wx, 0.95, wz, 0, -1, 40, fast);
  }


  /** How many survivors ride along in the Story SUV. */
  /** `alone`: only Raj and Tanvi are in it. */
  setPassengers(survivors: number, alone = false): void {
    this.survivorCount = alone ? 0 : Math.max(0, Math.min(3, survivors));
    this.twoUp = alone;
    this.applySeats();
  }

  /** True while the cockpit view is on, when the dash is worth keeping up to date. */
  get inCockpit(): boolean {
    return this.outsideHidden;
  }

  /** Swaps the player's vehicle model (see mount). */
  setVehicle(id: VehicleId, paint?: string): void {
    if (id === this.vehicleId && paint === this.vehiclePaint) return;
    this.vehicleId = id;
    this.body.setVehicle(id);
    this.vehiclePaint = paint;
    this.rideDue = true;
  }

  /** True until the ride set last is built: that waits for the road to be drawn. */
  private rideDue = true;

  /** Builds the ride set by setVehicle. */
  private mount(): void {
    if (!this.rideDue) return;
    this.rideDue = false;
    this.warmNext = true;
    const [id, paint] = [this.vehicleId, this.vehiclePaint];
    this.scene.remove(this.auto);
    // Every build makes its own geometry (the autos too), so free it all.
    this.auto.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) mesh.geometry.dispose();
    });
    dropCockpit(this);
    this.outsideHidden = false;
    this.auto = this.buildVehicle(id, paint);
    this.scene.add(this.auto);
    // Raj's rig wears matt military paint; everything else a polished coat.
    paintUniforms.uPaintGloss.value = id === 'rig' ? 0.6 : 1;
  }

  /** Picks the driving view (top, chase or cockpit; see views.ts). */
  setDriveView(v: DriveView): void {
    if (v === this.driveView) return;
    this.driveView = v;
    this.chase.reset();
    this.warmNext = true;
  }

  /** Scrap armour plates on Raj's SUV, one set per armour upgrade (0..3). */
  setArmour(level: number): void {
    this.armourLevel = Math.max(0, Math.min(3, level));
    if (this.vehicleId === 'rig') this.dressing?.setArmour(this.armourLevel);
  }

  /** Shows a ride ability going off: a wave ahead for the horn, a glow under the ride otherwise. */
  ability(kind: AbilityKind): void {
    this.ringKind = kind;
    this.ringT = kind === 'horn' ? 0.7 : 0.01;
    (this.abilityRing.material as THREE.MeshBasicMaterial).color.set(ABILITY_COLOUR[kind]);
    if (kind === 'shove' || kind === 'wheelie') this.body.bump(kind === 'wheelie' ? 0.6 : 0.8);
  }

  /** Rebuilds the street, lighting and weather for a map. Takes a moment, so call it between runs. */
  /** Real places on this drive: the blocks they take, from block k0 on (see sights.ts). */
  sights: Array<{ k0: number; geos: BlockGeometry[]; kind: Sight; every: number }> = [];

  private dropSights(): void {
    for (const sg of this.sights) {
      for (const g of sg.geos) for (const x of [g.main, g.glow, g.pools, g.signs, g.water, g.crowd]) x.dispose();
    }
    this.sights = [];
    for (const c of this.chunks) c.k = -999;
  }

  /** Builds real places into the road, each starting `from` metres along it and, with `every`, coming round again. */
  setSights(list: Array<{ kind: Sight; from: number; every?: number; sign?: RoadSignId }>): void {
    this.pave();
    this.dropSights();
    const style = this.map.style;
    const cells = this.atlas.cells[style.signs];
    for (const s of list) {
      const n = SIGHT_BLOCKS[s.kind];
      const k0 = Math.ceil(s.from / CHUNK_M);
      const cell = s.sign ? this.atlas.cells.road[ROAD_SIGN[s.sign]] : undefined;
      const geos: BlockGeometry[] = [];
      for (let part = 0; part < n; part++) geos.push(this.windable(buildBlock(style, 5000 + k0 * 13 + part * 7, this.world.roadWidth, cells, sightHook(s.kind, part, n, cell))));
      this.sights.push({ k0, geos, kind: s.kind, every: Math.round((s.every ?? 0) / CHUNK_M) });
    }
  }

  /** Makes a built block ready to draw: corners for its long walls, kerbs and verges to follow the bends with, and no corner twice. */
  private windable(g: BlockGeometry): BlockGeometry {
    const t = this.map.style.terrain;
    const step = t === 'ghat' ? 6 : 12;
    for (const k of ['main', 'glow', 'pools', 'signs', 'water'] as const) g[k] = weld(CURVES[t] ? cutAlongRoad(g[k], step) : g[k]);
    return g;
  }

  /** How high the ground is at a spot of the world: 0 on the road, more on the kerb and the footpath. */
  readonly groundAt = (x: number, z: number): number => {
    if (Math.abs(x) < this.roadW / 2 - 0.12) return 0;
    const k = Math.floor(-z / CHUNK_M);
    const c = this.chunks[((k % CHUNK_POOL) + CHUNK_POOL) % CHUNK_POOL];
    return groundBeside(c?.k === k ? c.verge : vergeOf(this.map.style.terrain), this.roadW / 2, x);
  };

  sightBlock(k: number): BlockGeometry | undefined {
    for (const sg of this.sights) {
      const g = sg.geos[into(sg, k)];
      if (g) return g;
    }
    return undefined;
  }

  /** True when the road set last has not been built yet (see pave). */
  private unpaved = false;
  /** What the built road was made from: setting the same one again needs no building. */
  private paved = '';

  /** True when the next frame of the road has to build it, or the ride, first. */
  get roadDue(): boolean {
    return this.rideDue || (this.unpaved && this.paveKey() !== this.paved);
  }

  private paveKey(): string {
    return `${this.quality}|${this.roadW}|${this.world.laneCount}|${JSON.stringify(this.map)}`;
  }

  /** Everything on the roads so far, by kind, road width and quality: built once, on first meeting. */
  readonly madeShapes = new Map<string, THREE.BufferGeometry[]>();

  /** How finely everything built from here on is made, in every place and not only on the road. */
  private setDetail(): void {
    // Street people are rounded on Medium and High; Low keeps the cheaper boxed bodies.
    Figure.crowdDetail = this.quality === 'low' ? 'box' : 'mid';
    // Tree crowns: the rounder puffs on Medium and High; Low keeps 20-face ones (still smooth-lit).
    GeoBuilder.leafFine = this.quality !== 'low';
    GeoBuilder.facade = this.quality !== 'low';
  }

  /** Builds the road set by setMap: its blocks, obstacles and tar. */
  private pave(): void {
    if (!this.unpaved) return;
    this.unpaved = false;
    const key = this.paveKey();
    if (key === this.paved) return;
    this.paved = key;
    this.warmNext = true;
    const map = this.map;
    for (const g of this.blockGeos) {
      g.main.dispose();
      g.glow.dispose();
      g.pools.dispose();
      g.signs.dispose();
      g.water.dispose();
      g.crowd.dispose();
    }
    for (const m of this.roadMats) {
      m.map?.dispose();
      if (m instanceof THREE.MeshPhongMaterial) m.specularMap?.dispose();
      m.dispose();
    }
    // (Off the GPU; the shapes are kept, and drawn again they are sent again.)
    for (const list of this.obstacleGeos) for (const g of list ?? []) g.dispose();
    this.blockGeos = [];
    this.roadMats = [];
    const seedBase = map.id.length * 131;
    this.setDetail();
    for (let i = 0; i < BLOCK_VARIANTS; i++) this.blockGeos.push(this.windable(buildBlock(map.style, 1000 + i * 77 + seedBase, this.roadW, this.atlas.cells[map.style.signs])));
    this.obstacleGeos = [];
    for (const kind of Object.keys(map.mix.specials)) obstacleShapes(this, Number(kind) as ObstacleKind);
    // On the chip before they come into view.
    sendAhead([...this.blockGeos.flatMap((g) => [g.main, g.glow, g.pools, g.signs, g.water, g.crowd]), ...this.obstacleGeos.flat().filter(Boolean)]);
    // The dead near the ride: the same few bodies serve every road of this width.
    const bodies = !map.mix.specials[ObstacleKind.Zombie] ? 0 : this.quality === 'high' ? 9 : this.quality === 'medium' ? 6 : 2;
    if (this.dead?.count !== bodies || this.dead.roadW !== this.roadW) {
      this.dead?.dispose();
      this.dead = bodies ? new RoadDead(bodies, this.roadW) : null;
      if (this.dead) this.scene.add(this.dead.group);
    }
    const aniso = this.gl.capabilities.getMaxAnisotropy();
    const wet = map.weather === 'rain' ? '#a3a9b8' : map.weather === 'wet' ? '#b2b7c4' : map.weather === 'drizzle' ? '#c4c6cc' : map.weather === 'snow' ? '#d6d9e0' : '#ffffff';
    const rainy = map.weather === 'rain' || map.weather === 'drizzle' || map.weather === 'wet';
    // Tar bleaches pale in the sun and goes dark after it, and holes stand out against both.
    const tar = map.light.night ? (map.light.sunLow ? '#5d5860' : '#524e59') : map.light.sunLow === 1 ? '#6f686a' : '#827c78';
    for (let i = 0; i < 4; i++) {
      const puddles: Puddle[] | undefined = rainy ? [] : undefined;
      const canvas = roadTexture(this.world.laneCount, this.roadW, i === 3, 50 + i, map.style.busLane, puddles, tar, map.style.furniture);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, aniso);
      if (puddles) {
        // Wet tar catches the headlights and street lamps; puddles catch them most.
        const shine = new THREE.CanvasTexture(roadShine(canvas.width, canvas.height, puddles));
        this.roadMats.push(new THREE.MeshPhongMaterial({ map: tex, color: wet, specular: map.weather === 'rain' ? '#8a93a8' : map.weather === 'wet' ? '#7a8398' : '#5c6270', shininess: 70, specularMap: shine }));
      } else {
        this.roadMats.push(new THREE.MeshLambertMaterial({ map: tex, color: wet }));
      }
      addSurfaces(this.roadMats[this.roadMats.length - 1]!, Surf.Asphalt, 0.85);
    }
    this.roadGeo.dispose();
    const roadGeo = new THREE.PlaneGeometry(this.roadW, CHUNK_M, 1, CURVES[map.style.terrain] ? 6 : 1);
    roadGeo.rotateX(-Math.PI / 2);
    roadGeo.translate(0, 0, -CHUNK_M / 2);
    // Kept, so the next map's call frees this one.
    this.roadGeo = roadGeo;
    for (const c of this.chunks) {
      c.road.geometry = roadGeo;
      c.k = -999;
    }
  }

  setMap(map: MapDef): void {
    this.beacon.set(false, false);
    this.dropSights();
    this.warmNext = true;
    this.map = map;
    wind.setPlace(map.style.terrain, map.weather);
    this.roadW = this.world.roadWidth;
    this.freeFx?.buildGate(this.roadW);
    this.setDetail();
    // The street itself is only built when it is about to be drawn: most stops of the story set a
    // road that is never seen, or set two in a row.
    this.unpaved = true;
    for (const c of this.chunks) {
      c.k = -999;
      // At night the moon's shadows of people a few pixels tall aren't seen; save their shadow draws.
      c.crowd.castShadow = !map.light.night;
    }

    // Story Mode picks up scrap, not coins: dull steel instead of gold.
    const story = this.world.rules.fuel;
    this.coinMat.color.set(story ? '#9aa2aa' : '#ffc21a');
    this.coinMat.emissive.set(story ? '#20262c' : '#7a5200');
    this.coinRimMat.color.set(story ? '#6a7078' : '#e09a00');
    this.coinRimMat.emissive.set(story ? '#101214' : '#5a3a00');

    // Light and mood.
    const L = map.light;
    if (this.garageLit) this.applyGarageLight();
    else this.applyMapLight();
    // Leaves: a warm sunlit glow by day, a cool luminous teal by night.
    if (L.night) this.leafGlowBase.set('#58d8c0').multiplyScalar(0.17);
    else this.leafGlowBase.set(L.sun).lerp(new THREE.Color('#fff0b0'), 0.5).multiplyScalar(0.16);
    this.applyLeafGlow();
    // On a ghat the land beside the road drops to a valley 26 m down. The ground plane used to sit
    // at road level there too and covered the whole drop (the valley, its fields and hills were
    // built and never seen): it now lies on the valley floor, in the valley's green.
    const ghat = map.style.terrain === 'ghat';
    (this.ground.material as THREE.MeshLambertMaterial).color.set(ghat ? '#4f6a3a' : map.style.ground);
    this.ground.position.y = ghat ? -26.2 : -0.03;
    this.glowMat.color.set(L.night ? '#ffffff' : '#c9c4b8');
    this.poolMat.opacity = L.night ? 0.38 : 0;
    // Lamps only fail at night (by day they are off anyway); far more on the outbreak roads.
    lampUniforms.uLampFail.value = !L.night ? 0 : map.style.outbreak ? LAMP_FAIL.outbreak : LAMP_FAIL.normal;
    lampUniforms.uWet.value = wetness(map.weather);
    for (const c of this.chunks) c.pools.visible = L.night;
    this.headBase = L.night ? 140 : 0;
    this.headlight.intensity = this.headBase;
    this.beam.strength = map.weather === 'rain' ? 0.2 : map.fog < 0.75 ? 0.16 : 0.1;
    this.night = L.night;
    this.applyHeadMat();
    // Strays on Indian streets, none on the deserted Story roads; no leaves in the snow.
    const T = map.style.terrain;
    this.ambient.configure(map.weather === 'snow' ? null : map.style.outbreak && T === 'city' ? 'camp' : T === 'highway' ? 'farm' : T, {
      night: L.night, wet: map.weather === 'rain', strays: !map.style.outbreak && !['newyork', 'london'].includes(map.id), pigeons: !map.style.outbreak,
    });
    this.skySmoke?.setOn(!!map.style.outbreak, map.id.length * 7919 + 3);
    this.ambient.setSteam(map.id === 'newyork' ? 'manhole' : map.id === 'london' || map.style.terrain !== 'city' ? 'none' : 'stall');
    this.rainCount = map.weather === 'rain' ? RAIN_MAX : map.weather === 'drizzle' ? 260 : 0;
    this.baseRain = this.rainCount;
    this.rain.visible = this.rainCount > 0;
    this.rain.geometry.setDrawRange(0, this.rainCount * 2);
    for (let i = 0; i < this.rainCount; i++) resetDrop(this, i, Math.random() * 18);
    this.snow.visible = map.weather === 'snow';
    // Motes of light: none in snow (the flakes fill that role), fewer in the city than on open road.
    const damp = map.weather === 'rain' || map.weather === 'drizzle' || map.weather === 'wet';
    this.motes.setMood(L.night, damp);
    this.motesWanted = map.weather === 'snow' ? 0 : map.style.terrain === 'city' ? 0.55 : 1;
    // Flowers grow by the open road, not in a burning city, and nothing so light flies in the wet.
    this.butterfliesWanted = L.night || damp || map.weather === 'snow' ? 0 : map.style.terrain === 'city' ? 0.3 : 1;
    this.applyMotes();
    if (this.snow.visible) for (let i = 0; i < SNOW_MAX; i++) resetFlake(this, i, Math.random() * 16);
  }

  setQuality(q: GraphicsQuality): void {
    this.quality = q;
    this.bladeFar.value = ultraOn() ? 60 : ROUGH_FROM[q];
    setRays(q === 'high', q !== 'low');
    this.applyLeafGlow();
    this.applyMotes();
    // Surface textures: they load once, after the first frame, and fade in. Low reads them the cheap way.
    void loadSurfaces(this.gl);
    setSurfacesPlain(q === 'low', ultraOn());
    const shadows = q === 'high';
    // Without a shadow map, soft contact shadows keep the ride and people on the ground.
    Figure.contactStrength = shadows ? 0.52 : 0.7;
    this.gl.shadowMap.enabled = shadows;
    this.sun.castShadow = shadows;
    // Sharper shadows where there is power to spare; phones keep the lighter map.
    this.sun.shadow.mapSize.setScalar(shadowRes(this.coarse));
    this.sun.shadow.radius = shadowSoft(3);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (m && !Array.isArray(m)) m.needsUpdate = true;
    });
    this.warmNext = true;
    this.resize(this.w, this.h, this.dpr);
  }

  /** The camp's beacon sweeps over the road on the last drives; `goal` is the drive's length in metres. */
  setBeacon(on: boolean, goal: number): void {
    this.beaconGoal = goal;
    this.beacon.set(on, this.night);
  }

  /** 0..1, how squarely the beacon's beam points at the player (0 when it is off). */
  get beaconFacing(): number {
    return this.beacon.active ? this.beacon.facing : 0;
  }

  private applyMotes(): void {
    const per = this.quality === 'high' ? MOTES_HIGH : this.quality === 'medium' ? MOTES_MEDIUM : 0;
    this.motes.setCount(Math.round(per * this.motesWanted));
    this.butterflies.setCount(per === 0 ? 0 : BUTTERFLIES * this.butterfliesWanted * (per === MOTES_HIGH ? 1 : 0.6));
  }

  private applyLeafGlow(): void {
    this.leafGlow.value.copy(this.leafGlowBase).multiplyScalar(this.quality === 'low' ? 0 : 1);
  }

  /** Adaptive resolution: 1 is full, lower draws fewer pixels when frames run long. */
  private renderScale = 1;

  setRenderScale(scale: number): void {
    if (Math.abs(scale - this.renderScale) < 1e-3) return;
    this.renderScale = scale;
    this.applyPixelRatio();
  }

  private applyPixelRatio(): void {
    const dots = dotBudget(this.quality, ultraOn());
    const full = Math.min(this.dpr, this.quality === 'high' ? (this.coarse ? 1.75 : 2) : this.quality === 'medium' ? (this.coarse ? 1.25 : 1.5) : 1, Math.sqrt(dots / (this.w * this.h)));
    // Never below half a CSS pixel per pixel, so text-like detail (signs, HUD-adjacent art) stays readable.
    const ratio = Math.max(0.5, full * this.renderScale);
    if (Math.abs(this.gl.getPixelRatio() - ratio) > 1e-3) this.gl.setPixelRatio(ratio);
    this.gl.setSize(this.w, this.h, false);
  }

  /**
   * Compiles every shader the scene can use, hidden meshes included, so nothing compiles
   * mid-play (a first zombie or a set piece would otherwise cause a hitch).
   */
  warm(): void {
    this.warmNext = true;
  }

  warmNext = true;

  resize(wCss: number, hCss: number, devicePixelRatio: number): void {
    this.w = Math.max(1, wCss);
    this.h = Math.max(1, hCss);
    this.dpr = devicePixelRatio || 1;
    this.applyPixelRatio();
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
  }

  resetRun(): void {
    this.body.reset(laneCenter(this.world.lanePos) - this.roadW / 2);
    this.pLife.fill(0);
    this.spray.clear();
    this.popLife.fill(0);
    for (const el of this.popEls) el.hidden = true;
    this.shake = 0;
    this.pieces.clear();
    setRain(this, this.baseRain);
  }

  addShake(amount: number): void {
    this.shake = Math.max(this.shake, amount * this.shakeScale);
  }

  burst(x: number, y: number): void {
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 1.5 + Math.random() * 4;
      this.spawn(x, y, 0.3, Math.cos(a) * s, Math.sin(a) * s + this.world.speed * 0.5, 2 + Math.random() * 3, 0.5 + Math.random() * 0.4, 0.25 + Math.random() * 0.3, i % 3 === 0 ? DEBRIS : DUST);
    }
  }

  /** Roof gun: a tracer from the turret to the target and a flash. */
  shot(x: number, y: number): void {
    const from = this.tmp.set(this.auto.position.x + 0.35, 2.3, this.auto.position.z - 1.1);
    const pos = this.tracer.geometry.attributes.position as THREE.BufferAttribute;
    pos.setXYZ(0, from.x, from.y, from.z);
    pos.setXYZ(1, x - this.roadW / 2, 1.3, -y);
    pos.needsUpdate = true;
    this.tracerT = 0.09;
    this.muzzle.copy(from);
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2;
      this.spawn(x, y, 1.2, Math.cos(a) * 2, Math.sin(a) * 2 + this.world.speed * 0.3, 1 + Math.random() * 2, 0.35, 0.18, DUST);
    }
  }

  /** Body reactions: a bump under the wheels, a side hit (dir +1 from the left), or ramming zombies. */
  jolt(kind: 'bump' | 'hit' | 'ram', dir = 0, n = 1): void {
    if (kind === 'bump') this.body.bump(1);
    else if (kind === 'hit') this.body.hit(dir || (Math.random() < 0.5 ? -1 : 1));
    else this.body.ram(n, dir);
  }

  crash(dir: number): void {
    this.crashDir = dir >= 0 ? 1 : -1;
  }

  popText(text: string, x: number, y: number, colour: string, size: number): void {
    const i = this.popNext;
    this.popNext = (this.popNext + 1) % POPUPS;
    const el = this.popEls[i]!;
    el.textContent = text;
    el.style.color = colour;
    el.style.fontSize = `${size}px`;
    el.hidden = false;
    this.popX[i] = x;
    this.popY[i] = y;
    this.popLife[i] = 1;
  }

  spawn(x: number, y: number, h: number, vx: number, vy: number, vh: number, life: number, size: number, kind: number): void {
    const i = this.pNext;
    this.pNext = (this.pNext + 1) % PARTICLES;
    this.pX[i] = x;
    this.pY[i] = y;
    this.pH[i] = h;
    this.pVx[i] = vx;
    this.pVy[i] = vy;
    this.pVh[i] = vh;
    this.pLife[i] = life;
    this.pMax[i] = life;
    this.pSize[i] = size;
    this.pKind[i] = kind;
  }

  draw(alpha: number, frameDt: number, running: boolean, mode: ViewMode = 'game'): void {
    const { world } = this;
    this.time += frameDt;
    crowdClock.value = this.time;
    // Traffic drives at a fixed share of the player's speed, so the distance the player covers turns its wheels.
    if (mode !== 'garage') roadDistance.value += world.speed * frameDt;
    this.windTime.value = this.time;
    cowTime.value = this.time;
    // (A level on foot or a story scene may have set its own since.)
    wind.setPlace(this.map.style.terrain, this.map.weather);
    wind.update(frameDt);
    lampUniforms.uLampT.value = this.time;
    this.waterMat.sync(this.time, this.scene.background as THREE.Color, this.sun, this.hemi);
    this.shake = Math.max(0, this.shake - frameDt * 30);
    const cam = world.prevDist + (world.dist - world.prevDist) * alpha;
    this.applyBend(cam, mode);
    const lane = world.prevLanePos + (world.lanePos - world.prevLanePos) * alpha;
    const px = laneCenter(lane) - this.roadW / 2;
    const speedK = world.alive ? Math.max(0, Math.min(1, (world.speed - 11) / (B.maxSpeed - 11))) : 0;
    this.speedFx += (speedK - this.speedFx) * Math.min(1, frameDt * 3);

    // People on the footpaths look round at the ride and step back as it passes.
    crowdRide.value.set(px, -cam, world.noise ?? 0, mode === 'game' && world.alive ? Math.min(1, world.speed / 12) : 0);
    if (mode !== 'garage') this.pave();
    this.mount();
    if (world.rules.fares) this.freeFx.ready();
    if (this.blockGeos.length) placeChunks(this, cam);
    // The garage is a clean showroom on the road: the buildings step away so the orbiting camera never clips them.
    const street = mode !== 'garage';
    this.inGarage = !street;
    this.showGarage(!street, px, cam);
    if (this.chunks[0]!.block.visible !== street) {
      for (const c of this.chunks) {
        c.block.visible = c.glow.visible = c.signs.visible = c.water.visible = c.crowd.visible = c.road.visible = street;
        c.pools.visible = street && this.map.light.night;
      }
      this.ground.visible = street;
    }
    placePotholes(this, cam, frameDt);
    placeCoins(this, cam);
    this.freeFx.update(world, cam, this.time, this.roadW, mode === 'game');

    // The auto: steer yaw, body roll, engine bounce, spin-out after the crash.
    const steer = world.targetLane - lane;
    // Only a wreck spins and smokes; running dry or arriving just rolls to a stop.
    const wrecked = !world.alive && world.endReason === 'wreck';
    const crashK = !wrecked ? 0 : 1 - Math.pow(1 - Math.min(1, world.crashT / 1.1), 3);
    // The body springs around the rules' position: it leans and settles in lane changes, dips
    // under Brake, lifts under Boost and kicks over bumps (see systems/vehicleBody.ts).
    const body = this.body;
    const act = world.activeAbility;
    body.wheelie = act === 'wheelie';
    if (mode === 'game') body.update(frameDt, { x: px, throttle: world.throttle, speed: world.speed, alive: world.alive, rough: this.map.style.terrain === 'ghat' ? 1.6 : 1 });
    else body.reset(px);
    const live = mode === 'game' && world.alive;
    const bx = live ? body.x : px;
    const def = VEHICLES[this.vehicleId];
    // On a bend a car leans out and a two-wheeler leans in, more the faster it goes.
    const pull = live ? roadCurve() * world.speed * world.speed : 0;
    const lean = Math.max(-0.3, Math.min(0.3, pull * (seatKind(this.vehicleId) === 'bike' ? -0.075 : 0.011)));
    // Pivot on the wheels that stay down: the back wheel in a wheelie, the outside wheels as the
    // body rolls (bikes lean over their single track instead).
    // (Not from the driver's seat: the eye would shake with the engine, and the whole road ahead with it.)
    let lift = live ? Math.max(0, body.heave + (this.driveView === 'cockpit' ? 0 : body.rattle(this.time, world.speed, running))) : 0;
    if (live && body.pitch > 0.08) lift += Math.sin(body.pitch) * def.length * 0.42;
    if (live && body.p.roll > 0) lift += Math.sin(Math.abs(body.roll)) * def.width * 0.5;
    // In the garage the ride stands on a low display plinth.
    const plinthH = mode === 'garage' ? PLINTH_H : 0;
    this.auto.position.set(bx, lift + plinthH, -cam);
    // The contact shadow stays on the ground and spreads a little as the body lifts off it.
    const ct = this.contact;
    ct.visible = this.quality !== 'high';
    if (ct.visible) {
      const spread = 1 + Math.min(0.4, lift * 0.8);
      ct.position.set(bx, plinthH + 0.02, -cam);
      ct.rotation.y = this.auto.rotation.y;
      ct.scale.set(def.width * 1.5 * spread, 1, def.length * 1.25 * spread);
    }
    this.auto.rotation.set(
      live ? body.pitch : 0,
      mode === 'garage' ? this.turnTable(frameDt) : world.alive ? (live ? body.yaw - steer * 0.12 : -steer * 0.4) : crashK * 2.7 * this.crashDir,
      live ? body.roll + lean : 0,
    );
    // Wheels roll with the road speed, steer into lane changes and stay on the road under the body.
    this.rider?.update(frameDt, live ? THREE.MathUtils.clamp((roadHeading() - this.auto.rotation.y) * 4, -1, 1) : 0);
    this.wheelRig?.update(frameDt, mode === 'garage' ? 0 : world.speed, live ? this.auto.rotation.y - roadHeading() : 0, {
      lift: this.auto.position.y - plinthH,
      pitch: this.auto.rotation.x,
      roll: this.auto.rotation.z,
    });
    if (this.tailMat) this.tailMat.emissiveIntensity = world.throttle < 0 && world.alive ? 3 : 0.7;
    const dress = this.dressing;
    if (dress) {
      const stage = mode === 'game' ? damageStage(def, world.dents) : 0;
      dress.setDamage(stage);
      // Nearly done for: a rear tyre goes flat.
      this.wheelRig?.setFlat(stage === 3);
      // Mud builds up over a drive (about full after 3 km); the garage shows the ride washed.
      this.dirt.set(mode === 'game' ? world.dist / 3000 : 0);
      dress.indicate(live && Math.abs(steer) > 0.04 ? Math.sign(steer) : 0, this.time, this.night);
      if (dress.id === 'rig') {
        dress.setArmour(this.armourLevel);
        dress.setClingers(mode === 'game' ? world.clingers : 0, this.time);
      }
    }
    this.drawAbility(frameDt, cam, px, act);
    this.auto.visible = !(world.flicker > 0 && world.alive && Math.floor(this.time * 14) % 2 === 0);
    this.shieldBubble.position.copy(this.auto.position);
    this.nitroFlame.position.copy(this.auto.position);
    this.nitroFlame.rotation.copy(this.auto.rotation);
    this.drawTanvi(mode === 'garage', px, cam);
    this.spray.update(frameDt, 0.3 + 0.7 * Math.min(1, this.hemi.intensity / 1.6));
    const fx = this.pieces.update(frameDt, cam, this.time);
    if (fx.shake > 0) this.addShake(fx.shake);
    this.fogK = fx.fog;
    if (fx.rain > 0.01 || this.rainCount > this.baseRain) setRain(this, Math.max(this.baseRain, fx.rain * RAIN_MAX));
    this.flashK = fx.flash;

    // Exhaust while driving, smoke after the crash.
    if (running && world.alive && this.vehicleId !== 'eauto') {
      this.puff -= frameDt;
      if (this.puff <= 0) {
        this.puff = 0.06;
        this.spawn(laneCenter(lane) + 0.35, cam - def.length / 2 - 0.05, 0.35, (Math.random() - 0.5) * 0.4, world.speed * 0.8, 0.6, 0.5, 0.22, EXHAUST);
      }
    }
    // One dent left: the bonnet smokes.
    if (running && world.alive && dress && damageStage(def, world.dents) === 3) {
      this.bonnetSmoke -= frameDt;
      if (this.bonnetSmoke <= 0) {
        this.bonnetSmoke = 0.09;
        this.spawn(laneCenter(lane) + (Math.random() - 0.5) * 0.4, cam - dress.bonnetZ, 1.1, (Math.random() - 0.5) * 0.3, world.speed * 0.85, 0.9, 0.8, 0.28 + Math.random() * 0.15, SMOKE);
      }
    }
    if (wrecked && world.crashT < 2) {
      this.smoke -= frameDt;
      if (this.smoke <= 0) {
        this.smoke = 0.05;
        this.spawn(laneCenter(lane) + (Math.random() - 0.5) * 0.8, cam + (Math.random() - 0.5), 1, (Math.random() - 0.5), 0.5, 1.5 + Math.random(), 1.1, 0.45 + Math.random() * 0.3, SMOKE);
      }
    }
    this.updateParticles(frameDt);
    this.tracerT = Math.max(0, this.tracerT - frameDt);
    this.tracer.visible = this.tracerT > 0;
    (this.tracer.material as THREE.LineBasicMaterial).opacity = this.tracerT / 0.09;
    // One lamp serves the muzzle flash and whatever burns or blinks beside the road.
    if (this.tracerT > 0) {
      this.flash.color.copy(MUZZLE);
      this.flash.distance = 9;
      this.flash.position.copy(this.muzzle);
      this.flash.intensity = 40 * (this.tracerT / 0.09);
    } else {
      this.flash.color.copy(fx.lamp.colour);
      this.flash.distance = fx.lamp.reach;
      this.flash.position.copy(fx.lamp.at);
      this.flash.intensity = fx.lamp.power;
    }

    // A smashed headlight: dim, and it cuts out now and then.
    if (this.headBase > 0) {
      const broken = mode === 'game' && world.parts.includes('lights');
      this.headlight.intensity = mode === 'garage' ? 0 : broken ? this.headBase * (Math.sin(this.time * 17) * Math.sin(this.time * 5.3) > 0.6 ? 0.08 : 0.4) : this.headBase;
    }
    // Seen from behind the wheel the road runs far ahead: the lamps throw further and tighter, as
    // real headlights do (the top view only ever sees the first few metres).
    const far = lowView(this);
    const reach = far ? 34 : 14;
    if (this.headlight.intensity > 0) {
      const yaw = this.auto.rotation.y;
      this.headlight.distance = far ? 64 : 34;
      this.headlight.angle = far ? 0.42 : 0.55;
      if (far) this.headlight.intensity *= 1.5;
      // Ahead of the bumper and any guard bar, or the lamp whitens the ride's own nose.
      const nose = Math.max(1.4, VEHICLES[this.vehicleId].length / 2 + 0.35);
      this.headlight.position.set(px - Math.sin(yaw) * nose, 1.0, -cam - nose);
      this.headlight.target.position.set(px - Math.sin(yaw) * reach, 0, -cam - reach);
    }
    this.beam.mesh.visible = this.headlight.intensity > 0 && mode !== 'garage';
    if (mode === 'garage') {
      // The evening through the door, on the ride's back; and the bench lamp's pool.
      this.headlight.intensity = 60;
      this.headlight.angle = 0.75;
      this.headlight.distance = 20;
      this.headlight.position.set(px + 1.2, 3.6, -cam - 7.2);
      this.headlight.target.position.set(px, 0.5, -cam);
      this.flash.color.copy(MUZZLE);
      this.flash.distance = 9;
      this.flash.intensity = 9;
      this.flash.position.set(px - 4.9, 2.9, -cam - 3.9);
    }
    if (this.beam.mesh.visible) {
      const yaw = this.auto.rotation.y;
      this.tmp.copy(this.headlight.position).setY(0.95);
      this.tmp2.set(px - Math.sin(yaw) * 14, 0, -cam - 14);
      this.beam.aim(this.tmp, this.tmp2);
    }
    // Rows of obstacles appear further up the road in the low views, which see into the haze;
    // the change is eased so a switch mid-drive never drops a whole stretch of road in at once.
    const low = mode === 'game' && !this.photo && this.driveView !== 'top';
    const aheadWant = viewAheadFor(low ? this.driveView : 'top', this.quality === 'low');
    world.viewAhead += Math.max(-40 * frameDt, Math.min(30 * frameDt, aheadWant - world.viewAhead));
    syncCockpit(this, low && this.driveView === 'cockpit', steer + (live ? roadCurve() * 48 : 0), frameDt);
    placeCamera(this, cam, px, mode, frameDt);
    // Indoors in the garage: no rain or snow.
    this.rain.visible = !this.inGarage && this.rainCount > 0;
    this.snow.visible = !this.inGarage && this.map.weather === 'snow';
    updateRain(this, frameDt, px, -cam - 10);
    this.ambient.root.visible = !this.inGarage;
    if (!this.inGarage) this.ambient.update(frameDt, this.camera, 0, -cam - 10, this.roadW / 2, this.groundAt);
    if (this.beacon.active) {
      const show = mode === 'game';
      this.beacon.group.visible = show;
      if (show) this.beacon.update(frameDt, -cam, this.beaconGoal - cam, this.roadW / 2 + 14);
    }
    if (this.butterflies.count > 0) {
      this.butterflies.mesh.visible = mode !== 'garage';
      this.butterflies.update(this.time, { z: -cam - 14, half: this.roadW / 2 + 0.6 });
    }
    if (this.motes.visibleCount > 0) {
      this.motes.points.visible = mode !== 'garage';
      this.motes.update(this.time, -cam - 10, this.roadW / 2 + 0.6, this.gl.domElement.height, this.camera.fov, (this.scene.fog as THREE.Fog).far);
    }
    this.skySmoke.update(frameDt, -cam, this.roadW / 2, this.groundAt, this.camera, this.gl.domElement.height);
    lightFires(this);
    this.placeSun(px, cam);
    if (!this.inGarage) setClouds(cloudShade(this.map.weather, !!this.map.light.night), this.time);
    if (this.warmNext) {
      this.warmNext = false;
      // The zombies to come: none has walked up yet.
      warmScene(this.gl, this.scene, this.camera, [(this.crowdStand ??= crowdMesh(this.empty))]);
    }
    if (this.inGarage && this.mirror && this.garageFloor) {
      if (this.quality === 'high') this.mirror.render(this.gl, this.scene, this.camera, this.garageFloor);
      else this.mirror.off();
    }
    present(this.gl, this.scene, this.camera);
    // Other views (story sets, on foot, cut scenes) share the crowd material: no ride there.
    crowdRide.value.w = 0;
    this.updatePopups(cam, frameDt);
  }

  /** The ability ring: the horn's wave rolls up the road; other abilities glow under the ride. */
  private drawAbility(dt: number, cam: number, px: number, act: AbilityKind | null): void {
    const ring = this.abilityRing;
    const mat = ring.material as THREE.MeshBasicMaterial;
    const def = VEHICLES[this.vehicleId];
    if (this.ringKind === 'horn' && this.ringT > 0) {
      this.ringT = Math.max(0, this.ringT - dt);
      const k = 1 - this.ringT / 0.7;
      ring.visible = true;
      ring.position.set(px, 0.06, -cam - def.length / 2 - k * 14);
      ring.scale.setScalar(1.5 + k * 9);
      mat.opacity = (1 - k) * 0.7;
      return;
    }
    if (act && act !== 'horn') {
      ring.visible = true;
      ring.position.set(this.auto.position.x, 0.05, -cam);
      const r = Math.max(def.width, def.length) * 0.62;
      ring.scale.set(r * 0.75, 1, r);
      mat.opacity = 0.35 + Math.sin(this.time * 18) * 0.15;
      return;
    }
    ring.visible = false;
  }

  /** Photo mode: an orbit camera around the ride while the game is paused (null when off). */
  photo: { yaw: number; pitch: number; dist: number } | null = null;

  /** Renders one frame and returns it as a PNG data URL, with a CSS filter baked in. */
  snapshot(filter: string): string {
    present(this.gl, this.scene, this.camera);
    const src = this.gl.domElement;
    const out = document.createElement('canvas');
    out.width = src.width;
    out.height = src.height;
    const ctx = out.getContext('2d');
    if (!ctx) return src.toDataURL('image/png');
    ctx.filter = filter || 'none';
    ctx.drawImage(src, 0, 0);
    // A small corner mark.
    ctx.filter = 'none';
    const k = out.height / 540;
    ctx.font = `800 ${Math.round(16 * k)}px system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(255, 194, 26, 0.9)';
    ctx.textAlign = 'right';
    ctx.fillText('BOMBAY REMAINS', out.width - 14 * k, out.height - 14 * k);
    return out.toDataURL('image/png');
  }

  /** How strongly the road ahead winds now (eased, so bridges and mode changes never snap). */
  /**
   * Lays the drive along its winding road: tight on ghats, open on the highway and coast (see
   * bend.ts). City streets run straight, and the garage and the menu's street stand still.
   */
  private applyBend(cam: number, mode: ViewMode): void {
    const curve = CURVES[this.map.style.terrain];
    if (mode === 'game' && curve) setBend(curve, cam);
    else clearBend();
  }

  /** The turntable's angle this frame: a slow turn of its own, plus the player's push dying away. */
  private turnTable(dt: number): number {
    this.garageSpin *= Math.exp(-dt * 2.4);
    this.garageTurn += dt * (0.2 + this.garageSpin);
    // Starts nose to the camera, a little to one side.
    const yaw = Math.PI - 0.75 + this.garageTurn;
    if (this.turntable) this.turntable.rotation.y = yaw;
    return yaw;
  }

  readonly glanceTmp = new THREE.Vector3();

  /** The driving camera's angle now, eased toward camFor's. */
  readonly camProf = { yaw: 0.3, elev: 0.92, ahead: 0, dist: 1 };

  /** The sun follows the player so its shadow map covers the screen, snapped so shadows don't shimmer. */
  private placeSun(px: number, cam: number): void {
    if (this.inGarage) {
      followShadow(this.sun, this.sunAim.set(px, 0, -cam), this.sunOffset);
      return;
    }
    followShadow(this.sun, this.sunAim.set(px, 0, -cam - (lowView(this) ? 22 : 14)), lowView(this) ? this.sunAhead : this.sunOffset);
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < PARTICLES; i++) {
      let life = this.pLife[i]!;
      if (life <= 0) {
        this.cloud.hide(i);
        continue;
      }
      life -= dt;
      this.pLife[i] = life;
      this.pX[i] = this.pX[i]! + this.pVx[i]! * dt;
      this.pY[i] = this.pY[i]! + this.pVy[i]! * dt;
      const kind = this.pKind[i]!;
      const rising = kind === EXHAUST || kind === SMOKE;
      this.pVh[i] = rising ? this.pVh[i]! : this.pVh[i]! - 9 * dt;
      this.pH[i] = Math.max(0.05, this.pH[i]! + this.pVh[i]! * dt);
      this.pVx[i] = this.pVx[i]! * 0.96;
      this.pVy[i] = this.pVy[i]! * 0.96;
      const k = Math.max(0, life / this.pMax[i]!);
      const size = this.pSize[i]! * (rising ? 1 + (1 - k) * 2.5 : 1);
      const alpha = life <= 0 ? 0 : kind === EXHAUST ? k * k * 0.24 : kind === SMOKE ? k * 0.7 : k;
      // Sprites were squares `size` across; a soft disc reads the same at about 1.3 times.
      this.cloud.set(i, this.pX[i]! - this.roadW / 2, this.pH[i]!, -this.pY[i]!, PARTICLE_COLOURS[kind]!, size * 1.3, alpha);
    }
    this.cloud.commit(this.camera, this.gl.domElement.height);
  }

  private updatePopups(cam: number, dt: number): void {
    for (let i = 0; i < POPUPS; i++) {
      const el = this.popEls[i]!;
      let life = this.popLife[i]!;
      if (life <= 0) continue;
      life -= dt / 1.1;
      this.popLife[i] = life;
      if (life <= 0) {
        el.hidden = true;
        continue;
      }
      this.tmp.set(this.popX[i]! - this.roadW / 2, 2.4, -Math.max(this.popY[i]!, cam - 2));
      bendPoint(this.tmp).project(this.camera);
      const x = Math.max(70, Math.min(this.w - 70, (this.tmp.x * 0.5 + 0.5) * this.w));
      const y = (-this.tmp.y * 0.5 + 0.5) * this.h - (1 - life) * 50;
      el.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${life > 0.85 ? 1 + (life - 0.85) * 2 : 1})`;
      el.style.opacity = String(Math.min(1, life * 2.5));
    }
  }
}

/** A floating power-up token over a glowing ground ring. Child 0 is the ring, child 1 the icon. */
function powerToken(k: PowerKind): THREE.Group {
  const colour: Record<PowerKind, string> = { magnet: '#ff4a3a', shield: '#4ab4ff', double: '#5ad16a', nitro: '#ff9a2a', chest: '#ffc21a' };
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.85, 24),
    new THREE.MeshBasicMaterial({ color: colour[k], transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  g.add(ring);
  const icon = new THREE.Group();
  const mat = (c: string, e = 0.35): THREE.MeshStandardMaterial =>
    new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: e, roughness: 0.4, metalness: 0.2, flatShading: true });
  if (k === 'magnet') {
    const u = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.12, 8, 16, Math.PI), mat('#e0302a'));
    u.rotation.z = Math.PI;
    icon.add(u);
    for (const sx of [-0.32, 0.32]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.24), mat('#e0302a'));
      leg.position.set(sx, 0.1, 0);
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.14, 0.25), mat('#e8eef2', 0.25));
      tip.position.set(sx, 0.27, 0);
      icon.add(leg, tip);
    }
  } else if (k === 'shield') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 6), mat('#2a8ae0'));
    body.rotation.x = Math.PI / 2;
    const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.16, 6), mat('#cfeaff', 0.5));
    boss.rotation.x = Math.PI / 2;
    icon.add(body, boss);
  } else if (k === 'double') {
    for (const [dx, dy] of [[-0.14, -0.06], [0.14, 0.08]]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 16), mat('#ffc21a', 0.45));
      c.rotation.x = Math.PI / 2;
      c.position.set(dx!, dy!, dx! * 0.5);
      icon.add(c);
    }
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.05, 6, 20), mat('#3fbf55', 0.5));
    icon.add(band);
  } else if (k === 'nitro') {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.6, 10), mat('#e8761a'));
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.16, 8), mat('#cfd4da', 0.2));
    neck.position.y = 0.38;
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 8), mat('#ffd25a', 0.9));
    flame.position.y = 0.6;
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.1, 10), mat('#f2efe6', 0.2));
    icon.add(can, neck, flame, stripe);
  } else {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.4, 0.45), mat('#8a5a2a', 0.15));
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.7, 10, 1, false, 0, Math.PI), mat('#9a6a32', 0.15));
    lid.rotation.z = Math.PI / 2;
    lid.position.y = 0.2;
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.66, 0.48), mat('#ffc21a', 0.5));
    band.position.y = 0.1;
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.04), mat('#ffe27a', 0.7));
    lock.position.set(0, 0.12, 0.24);
    icon.add(box, lid, band, lock);
  }
  icon.traverse((o) => ((o as THREE.Mesh).castShadow = true));
  g.add(icon);
  return g;
}
