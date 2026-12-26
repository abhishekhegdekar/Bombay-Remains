import * as THREE from 'three';
import { ARRIVAL_AT as AR, GATES_AT as GA } from '../audio/cineScore';
import { HaloLayer } from './atmosphere';
import { LightBeam } from './beam';
import { signMesh } from './checkpoints';
import { ParticleCloud } from './cloud';
import { CrowdBuilder, crowdMesh, CrowdMode } from './crowd';
import { palm, shrub } from './flora';
import { GeoBuilder, setMesh } from './geo';
import { armyTruck, campTent } from './props';
import { Dog } from './dogRig';
import { Figure, type Look } from './rig';
import { LOOKS, SURVIVOR_LOOKS } from './familyLooks';
import { seatFamily, type Seats } from './seatedFamily';
import { zombieLook, zombiePose, type ZombieKind } from './zombieRig';
import type { SceneRide } from './sceneRide';
import { contactShadow } from './shadows';
import { custom, ease, easeOut, Reel } from './shots';
import { Surf } from './surfaces';
import { addWreck, randomWreck } from './wrecks';
import { Rng } from '../core/rng';

/**
 * The survivors' camp from the road, for the two scenes at its gate. The gate stands at z = 0, the
 * road runs out to +z (the SUV comes from there, nose to -z) and the camp lies behind it.
 */

/** Half the gateway, pillar to pillar, and the plane the leaves slide in. */
const GATE_HALF = 4;
const LEAF_Z = -0.62;
/** The lane the SUV keeps to on the road (left-hand traffic). */
const LANE_X = -1.9;
/** Where it stops short of them, and where it stops inside. */
const STOP_Z = 17;
const PARK_Z = -11;
/** The radio mast with the beacon. */
const MAST = new THREE.Vector3(12.5, 14.2, -13);
/** Kavita's watchtower. */
const TOWER = new THREE.Vector3(-7.4, 9.1, -2.6);

interface Dead {
  fig: Figure;
  kind: ZombieKind;
  blob: THREE.Mesh;
  x: number;
  z: number;
  yaw: number;
  phase: number;
  apart: number;
  /** When it notices the SUV or the light, seconds after the scene's moment for it. */
  late: number;
  alert: number;
  speed: number;
}

interface Person {
  fig: Figure | null;
  dog: Dog | null;
  x: number;
  z: number;
  yaw: number;
  phase: number;
  /** Walks up the lane at this speed until `stopZ`; 0 stands where it is. */
  speed: number;
  stopZ: number;
  hold?: -1 | 1 | 2;
  wave?: boolean;
}

/** A chain-link panel: real holes, so the camp shows through it. */
export function chainLink(w: number, h: number): THREE.Mesh | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  if (!x) return null;
  x.lineCap = 'square';
  for (const [col, lw] of [['rgba(60,66,74,1)', 7], ['rgba(176,186,196,1)', 4]] as const) {
    x.strokeStyle = col;
    x.lineWidth = lw;
    x.beginPath();
    for (const [a, b, d, e] of [[-8, 24, 40, 72], [24, -8, 72, 40], [40, -8, -8, 40], [72, 24, 24, 72]] as const) {
      x.moveTo(a, b);
      x.lineTo(d, e);
    }
    x.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * 3.2, uv.getY(i) * h * 3.2);
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  m.userData.noCast = true;
  m.renderOrder = 1;
  return m;
}

export class CampScene {
  readonly reel: Reel;
  /** The SUV's engine: heard whenever it is on; `speed` drives its note. */
  speed = 0;
  /** 0 with the camp dark, 1 once every lamp is on. */
  power = 0;

  private readonly suv = new THREE.Group();
  private readonly seats: Seats;
  private readonly head: THREE.SpotLight;
  private readonly beams: LightBeam[] = [];
  private readonly flare: THREE.Mesh | null;
  /** The headlamps looked straight into. */
  private readonly glare: THREE.Mesh | null;
  private readonly dome: THREE.PointLight;
  private readonly beacon = new THREE.Group();
  private readonly beaconBeam: LightBeam;
  private readonly beaconLight: THREE.SpotLight | null = null;
  private readonly floods: Array<{ light: THREE.SpotLight; beam: LightBeam; lens: THREE.Mesh; halo: THREE.Mesh | null; at: number }> = [];
  private readonly lane: THREE.PointLight[] = [];
  /** Everything that lights up with the power: bulbs over the lane, tent lamps, their halos. */
  private readonly wired: THREE.Object3D[] = [];
  private readonly torch: THREE.Mesh | null;
  private readonly leaves: THREE.Mesh[] = [];
  private readonly dead: Dead[] = [];
  /** The rest of them, baked: pressed to the wire, and (at the gates) turned away from the light. */
  private readonly horde: THREE.Mesh[] = [];
  private later: THREE.Mesh | null = null;
  private readonly people: Person[] = [];
  private readonly mist = new ParticleCloud(34, true);
  private readonly mistAt: Array<[number, number, number, number]> = [];
  private readonly tmp = new THREE.Vector3();
  private readonly rng = new Rng(4711);
  private z = 78;

  constructor(
    private readonly kind: 'arrival' | 'gates',
    private readonly scene: THREE.Scene,
    private readonly mat: THREE.Material,
    private readonly glowMat: THREE.Material,
    private readonly ride: SceneRide,
    private readonly hemi: THREE.HemisphereLight,
    private readonly moon: THREE.DirectionalLight,
    private readonly opts: { crew: number; campName: string; everyone: boolean },
  ) {
    const gates = kind === 'gates';
    this.buildRoad();
    this.buildFence();
    this.buildInside();

    // The SUV, headlamps on, everyone who rides with them in their seats.
    this.suv.add(ride.group);
    ride.lamps(1);
    this.seats = seatFamily(this.suv, mat, true);
    this.seats.feel(kind === 'gates' ? 'warm' : 'tense', kind === 'gates' ? 'warm' : 'afraid');
    this.seats.survivors.forEach((s, i) => (s.visible = i < Math.min(3, opts.crew)));
    this.head = new THREE.SpotLight('#ffedc4', HEAD, 70, 0.5, 0.75, 1.25);
    this.head.position.set(0, 1.05, -2.4);
    this.head.target.position.set(0, 0.5, -18);
    this.suv.add(this.head, this.head.target);
    const flare = new HaloLayer();
    for (const sx of [-0.62, 0.62]) {
      const beam = new LightBeam(15, 2.4, '#fff0cc');
      beam.mesh.position.set(sx, 0.98, -2.45);
      beam.mesh.rotation.set(0.03, Math.PI, 0);
      beam.mesh.visible = true;
      beam.strength = 0.11;
      this.suv.add(beam.mesh);
      this.beams.push(beam);
      flare.add(sx, 0.98, -2.5, 0.95, '#ffe9b8');
      flare.add(sx * 1.16, 0.95, 2.35, 0.4, '#ff3a24');
    }
    this.flare = flare.build(0.85);
    if (this.flare) this.suv.add(this.flare);
    const glare = new HaloLayer();
    for (const sx of [-0.62, 0.62]) glare.add(sx, 1.0, -2.6, 2.6, '#ffe2ae');
    this.glare = glare.build(0.9);
    if (this.glare) this.suv.add(this.glare);
    this.dome = new THREE.PointLight('#ffd9a0', 1.5, 2.6, 1.5);
    this.dome.position.set(0, 1.5, -0.9);
    this.suv.add(this.dome);
    const under = contactShadow(0.55);
    under.position.y = 0.03;
    under.scale.set(2.6, 1, 5.2);
    this.suv.add(under);
    scene.add(this.suv);

    // The beacon: a battery lamp turning on the mast, seen from the road for the last 200 km.
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), new THREE.MeshBasicMaterial({ color: '#f4fbff', fog: false }));
    lamp.position.copy(MAST);
    const lh = new HaloLayer();
    lh.add(MAST.x, MAST.y, MAST.z, 2.6, '#cfe8ff');
    const lhm = lh.build(0.8);
    scene.add(lamp);
    if (lhm) scene.add(lhm);
    this.beacon.position.copy(MAST);
    this.beaconBeam = new LightBeam(95, 9, '#cfe6ff');
    this.beaconBeam.mesh.visible = true;
    this.beaconBeam.strength = 0.16;
    this.beacon.add(this.beaconBeam.mesh);
    scene.add(this.beacon);
    if (!gates) {
      // Its light crosses them as it comes round: for a moment you see how many there are.
      const l = new THREE.SpotLight('#cfe2ff', 520, 110, 0.36, 0.8, 1.15);
      l.position.copy(MAST);
      scene.add(l, l.target);
      this.beaconLight = l;
    }

    // Somebody up in the left tower with a torch.
    const th = new HaloLayer();
    th.add(TOWER.x + 0.5, TOWER.y + 1.45, TOWER.z + 1.75, 1.5, '#fff0c0');
    this.torch = th.build(1);
    if (this.torch) scene.add(this.torch);
    const lookout = new Figure({ ...(LOOKS.kavita as Look), rightArm: true }, mat);
    lookout.root.position.set(TOWER.x + 0.35, TOWER.y + 0.13, TOWER.z + 1.0);
    lookout.pose({ phase: 0, stride: 0, time: 0 });
    lookout.armR.rotation.set(-1.35, 0, 0.1);
    lookout.foreR.rotation.set(-0.35, 0, 0);
    scene.add(lookout.root);

    this.buildDead();
    if (gates) this.buildPeople();
    for (let i = 0; i < this.mist.count; i++) this.mistAt.push([(this.rng.next() - 0.5) * 60, 0.35 + this.rng.next() * 0.7, -6 + this.rng.next() * 62, 4 + this.rng.next() * 5]);
    scene.add(this.mist.points);
    this.reel = gates ? this.gatesReel() : this.arrivalReel();
  }

  get rideAt(): THREE.Object3D {
    return this.suv;
  }

  // ---------------------------------------------------------------- the set

  /** The road in, and what the last days left beside it. */
  private buildRoad(): void {
    const b = new GeoBuilder();
    const glow = new GeoBuilder();
    const rng = new Rng(77);
    b.surface = Surf.Grass;
    b.box(420, 0.02, 420, 0, -0.08, 0, '#3c3a2a');
    b.surface = Surf.Sand;
    // The ground trodden bare in front of the wire, and the shoulders.
    b.box(84, 0.03, 17, 0, -0.045, 7.5, '#5a4a36');
    for (const s of [-1, 1]) b.box(3.4, 0.03, 120, s * 6.1, -0.03, 60, '#544737');
    b.surface = Surf.Asphalt;
    b.box(9, 0.04, 150, 0, -0.01, 73, '#35363b');
    b.surface = Surf.Generic;
    for (let z = 6; z < 140; z += 6) b.box(0.14, 0.012, 3, 0, 0.012, z + 1.5, z % 18 === 0 ? '#8c887c' : '#b4afa2');
    for (const s of [-1, 1]) b.box(0.12, 0.012, 134, s * 4.2, 0.012, 73, '#a8a396');
    // Mud dragged onto the road by the camp's trucks.
    b.surface = Surf.Sand;
    for (let i = 0; i < 9; i++) b.box(0.2 + rng.next() * 0.12, 0.014, 5 + rng.next() * 7, (i % 2 ? 1 : -1) * (0.9 + rng.next() * 0.4) + (i % 3 ? LANE_X : 1.9), 0.014, 5 + i * 5, '#3d382f', 0, (rng.next() - 0.5) * 0.05, 0);

    // Checkpoint: concrete blocks set in a chicane, a cable drum, steel hedgehogs, dropped cases.
    b.surface = Surf.Concrete;
    for (const [x, z, ry] of [[3.4, 24, 0.12], [3.5, 27.2, -0.06], [-6.2, 30, 0.3], [6.3, 12.2, 1.45], [-6.6, 12.6, 1.62], [7.4, 38, 0.1]] as const) {
      b.box(0.62, 0.32, 3, x, 0.16, z, '#8f8b80', 0, ry, 0);
      b.box(0.3, 0.6, 2.96, x, 0.6, z, '#9a968a', 0, ry, 0);
      for (let k = 0; k < 4; k++) b.box(0.312, 0.16, 0.36, x + Math.sin(ry) * (k - 1.5) * 0.74, 0.66, z + Math.cos(ry) * (k - 1.5) * 0.74, k % 2 ? '#d8d2c2' : '#b0281e', 0, ry, 0);
    }
    b.surface = Surf.Metal;
    for (const [x, z] of [[-6.4, 21], [6.9, 19], [8.8, 21.5], [-9, 17.5]] as const) for (const [rx, rz] of [[0.95, 0.4], [-0.95, 0.4], [0, 1.45]] as const) b.box(0.13, 1.9, 0.13, x, 0.62, z, '#4a3a30', rx, 0.3, rz);
    b.surface = Surf.Fabric;
    for (let i = 0; i < 12; i++) {
      const s = i % 2 ? 1 : -1;
      const h = 0.35 + rng.next() * 0.3;
      b.rbox(0.45 + rng.next() * 0.25, h, 0.26, s * (5 + rng.next() * 2.4), h / 2, 9 + rng.next() * 46, ['#4a2a26', '#2b3640', '#45442e', '#5a4f3a', '#2e2e33'][i % 5]!, 0.05, 0, rng.next() * 3);
    }
    b.surface = Surf.Generic;
    // The cars that got this far and no further, doors open.
    for (const [x, z, yaw, door] of [[6.9, 47, 0.35, -1], [-7.3, 57, -0.22, 1], [8.2, 66, -0.5, 0], [-9.4, 39, 0.9, 1], [10.8, 29, 1.2, -1], [-12.5, 24, -0.4, 0]] as const) {
      addWreck(b, glow, rng, x, z, { ...randomWreck(rng, true), yaw, door });
    }
    // Leaning electric poles, their wires down to the camp.
    for (let i = 0; i < 4; i++) {
      const z = 26 + i * 22;
      const lean = i === 1 ? 0.16 : (i % 2 ? 1 : -1) * 0.03;
      b.tube([[-11.5, -0.2, z], [-11.5 + lean * 8, 8, z]], 0.13, '#6d675c', 0, 8);
      b.box(1.9, 0.12, 0.12, -11.5 + lean * 7.6, 7.5, z, '#5a5448', 0, 0, -lean);
      if (i < 3) for (const dx of [-0.8, 0.8]) {
        const l2 = i === 0 ? 0.16 : i === 1 ? -0.03 : 0.03;
        const x0 = -11.5 + lean * 7.6 + dx;
        const x1 = -11.5 + l2 * 7.6 + dx;
        b.tube([[x0, 7.55, z], [(x0 + x1) / 2, 6.6, z + 11], [x1, 7.55, z + 22]], 0.012, '#15161a', 0, 3);
      }
    }
    for (const [x, z, lean] of [[14, 52, 0.12], [-17, 46, -0.1], [19, 33, 0.05], [-20, 26, 0.16], [22, 70, -0.1]] as const) palm(b, rng, x, z, lean);
    for (let i = 0; i < 9; i++) shrub(b, rng, (i % 2 ? 1 : -1) * (17 + rng.next() * 12), 22 + rng.next() * 60, 0.8 + rng.next() * 0.6);
    // Low hills behind the camp, black against the sky.
    b.surface = Surf.Rock;
    for (const [x, z, r, h] of [[-95, -150, 70, 26], [-20, -175, 80, 34], [70, -160, 75, 28], [140, -130, 60, 22]] as const) b.ellipsoid(r, h, r * 0.6, x, -4, z, '#1d2230', 10);
    b.surface = Surf.Generic;
    const m = setMesh(b, this.mat);
    m.userData.noCast = true;
    this.scene.add(m, new THREE.Mesh(glow.build(), this.glowMat));
  }

  /** Wire, sandbags, towers, masts and the gate itself. */
  private buildFence(): void {
    const b = new GeoBuilder();
    const rng = new Rng(31);
    const low = GeoBuilder.lowDetail;
    const span = 52;
    for (const s of [-1, 1]) {
      const x0 = GATE_HALF + 0.9;
      b.surface = Surf.Metal;
      for (let x = x0; x <= x0 + span; x += 3) {
        b.cylinder(0.055, 3.2, s * x, 1.6, 0, '#7c838a', 6);
        b.box(0.05, 0.62, 0.05, s * x, 3.42, 0.17, '#5a5e62', 0.55);
      }
      b.box(span, 0.07, 0.07, s * (x0 + span / 2), 3.12, 0, '#8a9198');
      b.box(span, 0.05, 0.05, s * (x0 + span / 2), 0.12, 0, '#6a7076');
      for (const [y, z] of [[3.32, 0.1], [3.48, 0.2], [3.64, 0.3]] as const) b.box(span, 0.014, 0.014, s * (x0 + span / 2), y, z, '#3f444a');
      const link = chainLink(span, 3.0);
      if (link) {
        link.position.set(s * (x0 + span / 2), 1.6, 0);
        this.scene.add(link);
      }
      // Razor coil along the foot of the wire and over the top near the gate.
      const coil = (y: number, z: number, r: number, from: number, to: number): void => {
        const step = low ? 6 : 9;
        const pitch = 0.42;
        const turns = Math.floor((to - from) / pitch);
        for (let k = 0; k < turns; k += 12) {
          const pts: Array<[number, number, number]> = [];
          for (let i = 0; i <= 12 * step && k * step + i <= turns * step; i++) {
            const a = ((k * step + i) / step) * Math.PI * 2;
            pts.push([s * (from + (a / (Math.PI * 2)) * pitch), y + Math.cos(a) * r, z + Math.sin(a) * r]);
          }
          if (pts.length > 2) b.tube(pts, 0.011, '#8e969e', 0, 3);
        }
      };
      coil(0.42, 0.75, 0.42, x0 + 5.4, low ? 18 : 30);
      if (!low) coil(3.55, 0.02, 0.27, x0, 24);
      // Sandbags banked either side of the gate, sagging into each other.
      b.surface = Surf.Fabric;
      for (let i = 0; i < 6; i++) for (let r = 0; r < 4 - (i > 3 ? 2 : i > 1 ? 1 : 0); r++) {
        b.ellipsoid(0.44, 0.17, 0.26, s * (5.3 + i * 0.78 + (r % 2) * 0.38), 0.15 + r * 0.26, 0.95 + (rng.next() - 0.5) * 0.08, ['#8a7a58', '#7f704f', '#857553'][(i + r) % 3]!, low ? 5 : 8);
      }
      // Pillars: concrete, stained, hazard bands, a dead lamp on each.
      b.surface = Surf.Concrete;
      b.box(0.85, 4.5, 0.85, s * (GATE_HALF + 0.42), 2.25, -0.25, '#9a968c');
      b.box(1.02, 0.18, 1.02, s * (GATE_HALF + 0.42), 4.58, -0.25, '#7a766c');
      b.surface = Surf.Generic;
      for (let k = 0; k < 5; k++) b.box(0.872, 0.2, 0.872, s * (GATE_HALF + 0.42), 0.2 + k * 0.4, -0.25, k % 2 ? '#d8a92a' : '#1c1c1e');
      // Watchtower: four legs braced crosswise, a ladder, sandbags round the platform, a tin roof.
      const tx = s * -TOWER.x;
      const tz = TOWER.z;
      b.surface = Surf.Wood;
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) b.box(0.2, 9, 0.2, tx + dx * 1.35, 4.5, tz + dz * 1.35, '#5f5644');
      for (const y of [2.2, 5.2]) for (const dz of [-1.35, 1.35]) for (const a of [0.86, -0.86]) b.box(3.7, 0.09, 0.07, tx, y + 0.6, tz + dz, '#564e3e', 0, 0, a);
      for (const y of [2.2, 5.2]) for (const dx of [-1.35, 1.35]) b.box(0.07, 0.09, 3.7, tx + dx, y + 0.6, tz, '#564e3e', 0.86, 0, 0);
      for (let k = 0; k < 20; k++) b.box(0.5, 0.04, 0.05, tx + s * 1.62, 0.4 + k * 0.44, tz, '#6a6048', 0, Math.PI / 2, 0);
      b.box(3.3, 0.16, 3.3, tx, TOWER.y - 0.03, tz, '#5f5644');
      b.surface = Surf.Fabric;
      for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) {
        const p = -1.2 + i * 0.78 + (r % 2) * 0.1;
        b.ellipsoid(0.42, 0.16, 0.22, tx + p, TOWER.y + 0.2 + r * 0.25, tz + 1.5, r % 2 ? '#7f704f' : '#8a7a58', 6);
        for (const dx of [-1.5, 1.5]) b.ellipsoid(0.22, 0.16, 0.42, tx + dx, TOWER.y + 0.2 + r * 0.25, tz + p, r % 2 ? '#8a7a58' : '#7f704f', 6);
      }
      b.surface = Surf.Metal;
      b.box(3.9, 0.06, 2.1, tx, TOWER.y + 2.75, tz + 0.95, '#5a5e60', 0.26);
      b.box(3.9, 0.06, 2.1, tx, TOWER.y + 2.75, tz - 0.95, '#52565a', -0.26);
      b.surface = Surf.Wood;
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) b.box(0.1, 2.5, 0.1, tx + dx * 1.5, TOWER.y + 1.25, tz + dz * 1.5, '#4f4738');
      // Floodlight mast: a lattice with four lamps on a cross bar, aimed out over the road.
      const fx = s * 17;
      const fz = -3.2;
      b.surface = Surf.Metal;
      for (const [dx, dz] of [[-0.3, -0.3], [0.3, -0.3], [0, 0.32]] as const) b.tube([[fx + dx * 1.6, 0, fz + dz * 1.6], [fx + dx * 0.7, 12, fz + dz * 0.7]], 0.05, '#6a7076', 0, 5);
      for (let k = 0; k < 11; k++) b.box(0.62 - k * 0.022, 0.04, 0.04, fx, 0.9 + k * 1.02, fz - 0.24, '#5f656b', 0, 0, k % 2 ? 0.7 : -0.7);
      b.box(3.4, 0.14, 0.14, fx, 12, fz + 0.1, '#4a4e54');
      for (let k = 0; k < 4; k++) b.rbox(0.68, 0.5, 0.34, fx - 1.28 + k * 0.85, 12.3, fz + 0.16, '#2c2e32', 0.05);
    }
    // The steel header and the camp's board.
    b.surface = Surf.Generic;
    b.box(GATE_HALF * 2 + 1.9, 0.42, 0.42, 0, 4.86, -0.25, '#4a4e52');
    b.box(5.9, 1.32, 0.1, 0, 5.82, -0.05, '#25382a');
    for (const s of [-1, 1]) b.box(0.1, 1.1, 0.1, s * 2.5, 5.2, -0.14, '#4a4e52');
    b.box(18.4, 0.05, 0.14, 0, 0.02, LEAF_Z, '#3a3c40');
    this.scene.add(setMesh(b, this.mat));
    const signs = signMesh([
      { title: this.opts.campName.toUpperCase(), sub: 'Survivor camp · Food, water, doctors · All welcome', bg: '#2e4a34', fg: '#efe9d8', w: 5.6, h: 1.12, x: 0, y: 5.82, z: 0.02 },
      { title: 'STOP · LIGHTS OFF', sub: 'Wait for the guard. Do not sound your horn.', bg: '#a8281e', fg: '#f6efe2', w: 2.3, h: 0.72, x: 6.7, y: 1.95, z: 23.2, ry: -0.18 },
    ]);
    if (signs) {
      signs.userData.noCast = true;
      this.scene.add(signs);
    }
    const post = new GeoBuilder();
    for (const dx of [-0.95, 0.95]) post.cylinder(0.035, 2.3, 6.7 + dx, 1.15, 23.16 + dx * 0.18, '#8a8f94', 6);
    this.scene.add(setMesh(post, this.mat));
    // The two leaves: ribbed steel on rollers, dented where they have been leaning on it.
    for (const s of [-1, 1]) {
      const g = new GeoBuilder();
      g.box(4.15, 3.3, 0.08, 0, 1.8, 0, '#3f5246');
      for (let x = -1.95; x <= 1.96; x += 0.3) g.box(0.1, 3.24, 0.15, x, 1.8, 0, '#374a3e');
      for (const y of [0.24, 1.8, 3.4]) g.box(4.2, 0.15, 0.2, 0, y, 0, '#2c3a31');
      g.box(4.6, 0.12, 0.2, 0, 1.8, 0, '#2c3a31', 0, 0, s * 0.65);
      for (let k = 0; k < 7; k++) g.box(0.03, 0.42 + (k % 3) * 0.16, 0.012, -1.5 + k * 0.46 + (k % 2) * 0.09, 1.35 + (k % 4) * 0.16, 0.105, '#4a1c16', 0, 0, ((k % 3) - 1) * 0.12);
      for (const x of [-1.6, 1.6]) g.ellipsoid(0.13, 0.13, 0.05, x, 0.13, 0, '#2a2a2e', 10);
      const leaf = new THREE.Mesh(g.build(), this.mat);
      leaf.position.set(s * 2.08, 0, LEAF_Z);
      this.scene.add(leaf);
      this.leaves.push(leaf);
    }
    if (this.kind !== 'gates') return;
    for (const [i, s] of [-1, 1].entries()) {
      const light = new THREE.SpotLight('#eef4ff', 0, 95, 0.78, 0.7, 1.1);
      light.position.set(s * 17, 12.3, -2.9);
      light.target.position.set(s * 2, 0, 13);
      const beam = new LightBeam(30, 11, '#e6f0ff');
      beam.aim(light.position, light.target.position);
      beam.strength = 0;
      const lens = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 0.4), new THREE.MeshBasicMaterial({ color: '#2a2a2e' }));
      lens.position.set(s * 17, 12.3, -2.85);
      const h = new HaloLayer();
      for (let k = 0; k < 4; k++) h.add(s * 17 - 1.28 + k * 0.85, 12.3, -2.75, 1.5, '#dce9ff');
      const halo = h.build(0.9);
      this.scene.add(light, light.target, beam.mesh, lens);
      if (halo) this.scene.add(halo);
      this.floods.push({ light, beam, lens, halo, at: GA.power + i * 0.24 });
    }
  }

  /** Behind the wire: a lane up the middle, tents either side, trucks, water, the radio mast. */
  private buildInside(): void {
    const b = new GeoBuilder();
    b.surface = Surf.Sand;
    b.box(110, 0.03, 60, 0, -0.04, -30, '#4d4232');
    b.box(8.4, 0.03, 58, 0, -0.012, -29, '#5d503d');
    b.surface = Surf.Generic;
    b.box(2.6, 2.4, 2.2, -8.8, 1.2, -6.6, '#7a7464');
    b.box(3, 0.12, 2.7, -8.8, 2.47, -6.6, '#4a4438', 0.05);
    b.box(1.2, 0.75, 0.05, -8.8, 1.55, -5.48, '#1d2024');
    b.cylinder(1.3, 2.5, 9.6, 1.6, -7.8, '#33578a', 16);
    b.box(2.9, 0.34, 2.9, 9.6, 0.17, -7.8, '#5a5448');
    for (let i = 0; i < 10; i++) b.rbox(0.36, 0.5, 0.2, 6.1 + (i % 5) * 0.4, 0.25, -5.6 - Math.floor(i / 5) * 0.3, i % 3 ? '#3a5a2a' : '#8a2a1e', 0.03);
    armyTruck(b, -7.2, -45, 6.4, 1);
    for (let row = 0; row < 3; row++) for (const side of [-1, 1]) for (let k = 0; k < 3; k++) {
      const x = side * (8.2 + k * 6.2);
      const z = -15.5 - row * 9.5;
      campTent(b, x, z, 3.4, 4.4, -side * 0.55 * (k === 0 ? 1 : 0), row === 1 && k === 0 ? 'medical' : (row + k) % 2 ? 'relief' : 'army', row * 3 + k + (side > 0 ? 9 : 0));
    }
    // The mast.
    b.surface = Surf.Metal;
    const H = MAST.y - 0.7;
    for (const [dx, dz] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]] as const) b.box(0.1, H, 0.1, MAST.x + dx, H / 2, MAST.z + dz, '#7a7e84');
    for (let y = 1.2; y < H; y += 1.25) for (const dz of [-0.55, 0.55]) b.box(1.45, 0.05, 0.05, MAST.x, y, MAST.z + dz, '#6a6e74', 0, 0, (Math.round(y / 1.25) % 2 ? 1 : -1) * 0.72);
    b.box(1.5, 0.14, 1.5, MAST.x, H, MAST.z, '#4a4e54');
    b.cylinder(0.34, 0.4, MAST.x, H + 0.25, MAST.z, '#2a2a2e', 12);
    // Poles down the lane with the bulbs' cable between them.
    const poles: Array<[number, number]> = [];
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) poles.push([s * 4.9, -8 - i * 7]);
    b.surface = Surf.Wood;
    for (const [x, z] of poles) b.cylinder(0.055, 3.5, x, 1.75, z, '#6a5c44', 6);
    b.surface = Surf.Generic;
    const bulbs = new GeoBuilder();
    const halo = new HaloLayer();
    const string = (ax: number, az: number, bx: number, bz: number): void => {
      const n = 7;
      const pts: Array<[number, number, number]> = [];
      for (let k = 0; k <= n; k++) {
        const u = k / n;
        const y = 3.45 - 0.55 * Math.sin(u * Math.PI);
        pts.push([ax + (bx - ax) * u, y, az + (bz - az) * u]);
        if (k && k < n) {
          bulbs.ellipsoid(0.05, 0.065, 0.05, ax + (bx - ax) * u, y - 0.08, az + (bz - az) * u, '#ffd58a', 6);
          if (k % 2) halo.add(ax + (bx - ax) * u, y - 0.08, az + (bz - az) * u, 0.42, '#ffb860');
        }
      }
      b.tube(pts, 0.012, '#1c1c1e', 0, 3);
    };
    for (let i = 0; i < 4; i++) {
      string(-4.9, -8 - i * 7, 4.9, -8 - (i + (i % 2)) * 7);
      for (const s of [-1, 1]) string(s * 4.9, -8 - i * 7, s * 4.9, -15 - i * 7);
    }
    // Lit doorways once the power is back.
    for (let row = 0; row < 3; row++) for (const side of [-1, 1]) {
      const x = side * 8.2;
      const z = -15.5 - row * 9.5;
      const ry = -side * 0.55;
      bulbs.box(0.86, 1.6, 0.02, x + Math.sin(ry) * 2.0, 0.85, z + Math.cos(ry) * 2.0, '#c98a44', 0, ry, 0);
      halo.add(x + Math.sin(ry) * 2.1, 1.2, z + Math.cos(ry) * 2.1, 1.5, '#d98a3c');
    }
    bulbs.box(1.14, 0.7, 0.02, -8.8, 1.55, -5.45, '#ffe0a0');
    this.scene.add(setMesh(b, this.mat));
    if (this.kind !== 'gates') {
      bulbs.build().dispose();
      return;
    }
    const bm = new THREE.Mesh(bulbs.build(), this.glowMat);
    const hm = halo.build(0.8);
    this.wired.push(bm);
    if (hm) this.wired.push(hm);
    for (const w of this.wired) {
      w.visible = false;
      this.scene.add(w);
    }
    for (const z of [-11, -25]) {
      const l = new THREE.PointLight('#ffc27a', 0, 22, 1.4);
      l.position.set(0, 3.6, z);
      this.scene.add(l);
      this.lane.push(l);
    }
  }

  /** Hundreds of them at the wire: a few alive for the camera, the rest baked and swaying. */
  private buildDead(): void {
    const few = GeoBuilder.lowDetail || !GeoBuilder.facade;
    const gates = this.kind === 'gates';
    const kindOf = (i: number): ZombieKind => (i % 9 === 4 ? 'brute' : i % 4 === 1 ? 'runner' : 'walker');
    const live: Array<[number, number, number]> = [
      [-0.5, 5.6, 0.1], [0.75, 6.3, 0.5], [-1.75, 6.9, 0.35], [2.1, 5.5, 0.8], [-3.3, 6.0, 0.65], [0.1, 8.1, 0], [-2.6, 8.6, 0.25], [3.5, 7.4, 0.95], [-4.9, 7.6, 1.1],
    ];
    (few ? live.slice(0, 6) : live).forEach(([x, z, late], i) => {
      const kind = i === 4 ? 'brute' : i % 3 === 1 ? 'runner' : 'walker';
      const fig = new Figure(zombieLook(kind, i * 3 + 1), this.mat, this.glowMat);
      const blob = contactShadow(0.5);
      blob.scale.set(0.8, 1, 0.8);
      this.scene.add(fig.root, blob);
      this.dead.push({ fig, kind, blob, x, z, yaw: Math.PI + (this.rng.next() - 0.5) * 0.5, phase: this.rng.next() * 6, apart: i * 3.7, late, alert: 0, speed: 1.6 + this.rng.next() * 1.4 });
    });
    const bake = (away: boolean): void => {
      const crowd = new CrowdBuilder();
      const rng = new Rng(52);
      const n = few ? 30 : 58;
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1;
        const row = i % 4;
        // Thick by the gate, thinning out along the wire.
        const x = side * (4.6 + Math.pow(rng.next(), 1.35) * 24);
        const z = 1.5 + row * 1.15 + rng.next() * 0.9 + (Math.abs(x) < 7.5 ? 0.6 : 0);
        const fig = new Figure(zombieLook(kindOf(i), rng.int(0, 11)), this.mat, undefined, 'crowd');
        const yaw = away ? side * (Math.PI / 2) * (0.35 + rng.next() * 0.5) : Math.PI + (rng.next() - 0.5) * 0.9;
        crowd.add(fig, x + (away ? side * 5 : 0), z + (away ? 6 + rng.next() * 9 : 0), yaw, { mode: away || i % 3 === 0 ? CrowdMode.ZombieShuffle : CrowdMode.ZombieIdle, seed: (i * 0.618 + 0.13) % 1 });
      }
      this.horde.push(this.addCrowd(crowd));
    };
    bake(false);
    if (gates) {
      bake(true);
      this.horde[1]!.visible = false;
      return;
    }
    // And out of the dark behind them, once the camera is high enough to see it.
    const crowd = new CrowdBuilder();
    const rng = new Rng(93);
    for (let i = 0; i < (few ? 8 : 14); i++) {
      const x = (i % 2 ? 1 : -1) * (3.4 + rng.next() * 9) + LANE_X;
      const z = STOP_Z - 3 + rng.next() * 17;
      const fig = new Figure(zombieLook(kindOf(i), rng.int(0, 11)), this.mat, undefined, 'crowd');
      crowd.add(fig, x, z, Math.atan2(LANE_X - x, STOP_Z - z), { mode: CrowdMode.ZombieShuffle, seed: (i * 0.618 + 0.4) % 1 });
    }
    this.later = this.addCrowd(crowd);
    this.later.visible = false;
  }

  private addCrowd(crowd: CrowdBuilder): THREE.Mesh {
    const m = crowdMesh(crowd.build());
    m.frustumCulled = false;
    this.scene.add(m);
    return m;
  }

  /** Those who climb out, and those who come out of the tents to look. */
  private buildPeople(): void {
    const { everyone, crew } = this.opts;
    const add = (look: Look, x: number, z: number, yaw: number, speed: number, stopZ: number, extra: Partial<Person> = {}): Person => {
      const fig = new Figure({ ...look, rightArm: true, wear: speed ? 1 : 0.5 }, this.mat);
      fig.setExpression(speed || extra.wave ? 'warm' : 'neutral');
      fig.root.visible = false;
      this.scene.add(fig.root);
      const p: Person = { fig, dog: null, x, z, yaw, phase: this.rng.next() * 6, speed, stopZ, ...extra };
      this.people.push(p);
      return p;
    };
    // The three of them side by side up the lane, Lara between, holding a hand each.
    add(LOOKS.raj, 0.72, PARK_Z - 2.9, Math.PI, 0.95, -24, { hold: 1 });
    add(LOOKS.lara, 0.06, PARK_Z - 2.95, Math.PI, 0.95, -24.05, { hold: 2 });
    add(LOOKS.tanvi, -0.6, PARK_Z - 2.9, Math.PI, 0.95, -24, { hold: -1 });
    const n = Math.min(3, everyone ? crew : 0);
    for (let i = 0; i < n; i++) add(LOOKS[SURVIVOR_LOOKS[[0, 1, 3][i]!]!], [2.3, -2.2, 2.0][i]!, PARK_Z - 0.9 + i * 0.9, Math.PI, 0.86, -21 + i * 1.3);
    const dog = new Dog(this.mat);
    dog.root.visible = false;
    this.scene.add(dog.root);
    this.people.push({ fig: null, dog, x: 1.5, z: PARK_Z - 3.6, yaw: Math.PI, phase: 0, speed: 1.25, stopZ: -25.4 });
    // The camp comes to look.
    const few = GeoBuilder.lowDetail || !GeoBuilder.facade;
    const watch: Array<[keyof typeof LOOKS, number, number, boolean]> = [
      ['auntie', -4.3, -17.2, false], ['student', 4.4, -18.6, true], ['guard', 4.9, -13.4, false], ['rider', -4.6, -22.6, true], ['meera', 4.2, -25.2, false], ['student', -5.4, -14.2, false],
    ];
    for (const [who, x, z, wave] of few ? watch.slice(0, 3) : watch) {
      const base = LOOKS[who] as Look;
      const look = who === 'student' && z > -15 ? { ...base, top: '#7a5a3a' } : base;
      add(look, x, z, Math.atan2(-x, PARK_Z - 3 - z), 0, z, { wave });
    }
  }

  // ---------------------------------------------------------------- the shots

  private on(x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    this.suv.updateMatrixWorld();
    return this.suv.localToWorld(out.set(x, y, z));
  }

  private arrivalReel(): Reel {
    return new Reel([
      custom('establish', AR.cab, (u, _l, out) => {
        out.pos.set(-5.6 + 0.25 * u, 0.95 + 0.35 * ease(u), 63.5 - 1.2 * u);
        out.look.set(0.6, 3.6 - 0.6 * ease(u), 0);
        out.fov = out.narrow ? 52 : 38;
      }, 'the last kilometre'),
      custom('close', AR.gate - AR.cab, (u, _l, out) => {
        this.on(0.12, 1.5, -3.5 + 0.35 * ease(u), out.pos);
        this.on(0.0, 1.24, -0.2, out.look);
        out.fov = 33;
      }, 'they see it'),
      custom('track', AR.turn - AR.gate, (u, _l, out) => {
        this.on(1.5 - 0.5 * ease(u), 2.75 - 0.35 * ease(u), 5.8, out.pos);
        out.look.set(0.1, 2.3 - 0.5 * ease(u), 0);
        out.fov = out.narrow ? 54 : 44;
      }, 'the headlamps climb the gate, and their backs'),
      custom('ots', AR.tower - AR.turn, (u, _l, out) => {
        out.pos.set(0.15 - 0.25 * ease(u), 1.5, 2.9 + 0.35 * ease(u));
        out.look.set(-0.75, 1.35, 12);
        out.fov = out.narrow ? 50 : 36;
      }, 'one by one they turn to the light'),
      custom('insert', AR.wide - AR.tower, (u, _l, out) => {
        out.pos.set(-3.2, 4.2, 38);
        out.look.set(TOWER.x + 0.25, TOWER.y + 1.2, TOWER.z + 1.2);
        out.fov = 7.6 - 0.8 * u;
      }, 'a torch in the tower: somebody is alive up there'),
      custom('establish', AR.end - AR.wide, (u, _l, out) => {
        const k = ease(u);
        out.pos.set(-6.5 - 3.5 * k, 6 + 9 * k, 25 + 5 * k);
        out.look.set(0.8 + 1.4 * k, 1.8 - 0.8 * k, 1 - 6 * k);
        out.fov = out.narrow ? 62 : 48;
      }, 'and they are everywhere'),
    ]);
  }

  private gatesReel(): Reel {
    return new Reel([
      custom('establish', GA.reel, (u, _l, out) => {
        out.pos.set(-5.4 + 0.3 * u, 2.3, 24.5 - 0.8 * u);
        out.look.set(0.9, 3.9, 0);
        out.fov = out.narrow ? 56 : 44;
      }, 'the lamps come on, one bank after the other'),
      custom('track', GA.faces - GA.reel, (u, _l, out) => {
        out.pos.set(-1.7 + 0.5 * u, 1.35, 1.5 + 0.5 * u);
        out.look.set(1.3 + 0.9 * u, 1.35, 9.5);
        out.fov = out.narrow ? 56 : 42;
      }, 'the light drives them off'),
      custom('close', GA.gate - GA.faces, (u, _l, out) => {
        this.on(0.14, 1.52, -3.55 + 0.4 * ease(u), out.pos);
        this.on(0.0, 1.24, -0.2, out.look);
        out.fov = 33;
      }, 'it falls on their faces'),
      custom('ots', GA.inside - GA.gate, (u, _l, out) => {
        this.on(1.75, 1.35 + 0.35 * ease(u), 3.4 - 0.5 * ease(u), out.pos);
        out.look.set(0, 1.9, -3);
        out.fov = out.narrow ? 56 : 42;
      }, 'the gate rolls back'),
      custom('track', GA.out - GA.inside, (u, _l, out) => {
        out.pos.set(3.1 - 0.5 * ease(u), 1.55, -19.2 + 0.6 * ease(u));
        out.look.set(-0.2, 1.75, -1);
        out.fov = out.narrow ? 52 : 38;
      }, 'in, and it shuts behind them'),
      custom('track', GA.wide - GA.out, (u, l, out) => {
        const z = PARK_Z - 2.9 - 0.95 * l;
        out.pos.set(-1.15 + 0.5 * u, 1.45, z - 4.4 - 0.3 * u);
        out.look.set(0.12, 1.12, z);
        out.fov = out.narrow ? 46 : 32;
      }, 'on their own feet, inside the wire'),
      custom('establish', GA.end - GA.wide, (u, _l, out) => {
        const k = easeOut(u);
        out.pos.set(2.6 + 2.2 * k, 3.2 + 9.5 * k, -29.5 - 6 * k);
        out.look.set(0, 1.5 - 0.6 * k, -14 + 8 * k);
        out.fov = out.narrow ? 62 : 48;
      }, 'the light, the wire, and what waits outside it'),
    ]);
  }

  // ---------------------------------------------------------------- frame by frame

  step(t: number, dt: number): void {
    const before = this.z;
    const lane = (z: number): number => LANE_X * ease((z - 1.5) / 12.5);
    if (this.kind === 'arrival') {
      // At a crawl past the wrecks, then rolling to a stop short of them.
      if (t < AR.cab) this.z = 77 - 5.4 * t;
      else if (t < AR.gate) this.z = 52 - 4.2 * (t - AR.cab);
      else this.z = 36 + (STOP_Z - 36) * easeOut((t - AR.gate) / (AR.stop - AR.gate));
    } else {
      this.z = STOP_Z + (PARK_Z - STOP_Z) * ease((t - GA.drive) / (GA.parked - GA.drive));
    }
    const suv = this.suv;
    suv.position.set(lane(this.z), 0, this.z);
    suv.rotation.y = Math.atan2(lane(this.z) - lane(this.z - 0.4), 0.4);
    // A cut moves the SUV, it doesn't drive there.
    const v = dt > 0 ? (before - this.z) / dt : 0;
    if (Math.abs(v) < 25) this.speed += (v - this.speed) * Math.min(1, dt * 6);
    // Small knocks from the broken road.
    suv.position.y = Math.min(1, Math.abs(this.speed) / 3) * (Math.sin(t * 7.3) * 0.012 + Math.sin(t * 17) * 0.006);
    suv.rotation.z = Math.min(1, Math.abs(this.speed) / 3) * Math.sin(t * 4.1) * 0.006;
    this.seats.ride(t, suv.rotation.y);
    this.ride.wheels.update(dt, Math.abs(v) < 25 ? v : this.speed, suv.rotation.y, { lift: 0, pitch: 0, roll: 0 });
    const braking = this.speed > 0.4 && v < this.speed - 0.05;
    this.ride.lamps(1, braking ? 1 : 0.35);
    this.turnBeacon(t);
    if (this.kind === 'arrival') this.stepArrival(t, dt);
    else this.stepGates(t, dt);
    this.mistAt.forEach((m, i) => {
      const x = ((((m[0] + t * 0.45 + 32) % 64) + 64) % 64) - 32;
      this.mist.set(i, x, m[1], m[2], this.power > 0.5 ? '#8d98ad' : '#47526e', m[3], 0.075 * Math.min(1, (32 - Math.abs(x)) / 8));
    });
  }

  /** Round and round; it dips as it faces the road, so its light crosses the crowd. */
  private turnBeacon(t: number): void {
    // Turned so its pass over them falls on the shots that need it.
    const a = this.kind === 'arrival' ? (t - AR.sweep) * 1.15 : t * 0.7 + 2;
    const facing = Math.max(0, Math.cos(a));
    const dip = 0.05 + 0.36 * facing * facing;
    const dir = this.tmp.set(Math.sin(a) * Math.cos(dip), -Math.sin(dip), Math.cos(a) * Math.cos(dip));
    if (this.beaconLight) this.beaconLight.target.position.copy(MAST).addScaledVector(dir, 40);
    this.beacon.rotation.set(dip, a, 0, 'YXZ');
    this.beaconBeam.strength = this.kind === 'arrival' ? 0.15 : 0.1 * (1 - 0.5 * this.power);
  }

  /** From the bonnet looking back, the beams would be a fog over the lens; from in front, a glare. */
  private glareAt(behind: boolean, front: boolean): void {
    for (const b of this.beams) b.mesh.visible = !behind;
    if (this.flare) this.flare.visible = !behind;
    if (this.glare) this.glare.visible = front;
  }

  private stepArrival(t: number, dt: number): void {
    this.hemi.color.set('#6c7cae');
    this.hemi.groundColor.set('#2b241c');
    this.hemi.intensity = t >= AR.wide ? 1.1 : 0.85;
    this.moon.intensity = 0.85;
    // The dashboard, and in their close-up the beacon passing over their faces.
    const close = t >= AR.cab && t < AR.gate;
    const pass = close ? Math.exp(-(((t - AR.cab - 1.6) / 0.42) ** 2)) : 0;
    this.glareAt(close, t >= AR.turn && t < AR.tower);
    this.head.intensity = t >= AR.turn && t < AR.tower ? HEAD * 2 : HEAD;
    // Nobody looks into the cab while the camera is on the tower: its lamp is the lookout's.
    const up = t >= AR.tower;
    if (up) this.suv.worldToLocal(this.dome.position.set(TOWER.x + 0.75, TOWER.y + 1.5, TOWER.z + 2.0));
    else this.dome.position.set(0, 1.5, -0.9);
    if (this.later) this.later.visible = t >= AR.wide;
    this.dome.intensity = up ? 0.9 : 1.7 + 2.6 * pass;
    this.dome.color.set(pass > 0.25 ? '#d6e6ff' : '#ffd9a0');
    if (this.torch) {
      // Three short, three long.
      const k = t - AR.tower - 0.15;
      const on = [0, 0.3, 0.6, 1.0, 1.55, 2.1].some((s, i) => k >= s && k < s + (i < 3 ? 0.14 : 0.4));
      this.torch.visible = on || (t >= AR.wide && Math.sin(t * 7) > 0.2);
    }
    for (const d of this.dead) {
      const since = t - AR.notice - d.late * 1.5;
      const face = Math.atan2(this.suv.position.x - d.x, this.suv.position.z - d.z);
      const gap = Math.atan2(Math.sin(face - d.yaw), Math.cos(face - d.yaw));
      if (since > 0) {
        // The head first; the body comes round after it.
        d.alert = Math.min(1, d.alert + dt * 1.8);
        if (since > 0.55) d.yaw += Math.max(-2.4 * dt, Math.min(2.4 * dt, gap));
      }
      const going = since > 2.1 ? Math.min(1, (since - 2.1) / 0.6) * 0.55 : 0;
      if (going && t < AR.end) {
        d.x += Math.sin(d.yaw) * going * dt;
        d.z += Math.cos(d.yaw) * going * dt;
        d.phase += dt * 4;
      }
      this.place(d, t, going, since > 0 && since < 2.2 ? gap : undefined);
    }
  }

  private place(d: Dead, t: number, move: number, look?: number): void {
    zombiePose(d.fig, d.kind, d.phase, t + d.apart, { lunge: 0, stagger: 0, windup: 1, move: Math.sqrt(move), alert: d.alert, look });
    d.fig.root.position.set(d.x, 0, d.z);
    d.fig.root.rotation.set(0, d.yaw, 0);
    d.blob.position.set(d.x, 0.03, d.z);
  }

  private stepGates(t: number, dt: number): void {
    // Two banks of floodlights, each striking up with a stutter.
    let on = 0;
    for (const f of this.floods) {
      const k = t - f.at;
      const lit = k < 0 ? 0 : k < 0.09 ? 0.7 : k < 0.2 ? 0.08 : 1 - 0.35 * Math.exp(-(k - 0.2) * 2.5);
      // Once they are inside, the camera looks from behind the lamps.
      // Under the roof little of it reaches them: their faces keep their colour through the windscreen.
      const cab = t >= GA.faces && t < GA.gate;
      f.light.intensity = (cab ? 55 : 165) * lit;
      f.beam.mesh.visible = lit > 0.05;
      // Looking out from under them, the shafts are a haze over the lens.
      f.beam.strength = (t >= GA.reel && t < GA.gate ? 0.02 : t < GA.out ? 0.055 : 0.08) * lit;
      (f.lens.material as THREE.MeshBasicMaterial).color.set(lit > 0.3 ? '#f4f8ff' : '#2a2a2e');
      if (f.halo) f.halo.visible = lit > 0.3;
      on += lit / 2;
    }
    this.power = on;
    const wired = t > GA.power + 0.5;
    for (const w of this.wired) w.visible = wired;
    this.lane.forEach((l) => (l.intensity = wired ? 26 : 0));
    this.hemi.color.set('#7586b8').lerp(COOL, on * 0.6);
    this.hemi.groundColor.set('#2b241c').lerp(EARTH, on);
    this.hemi.intensity = 0.8 + 0.12 * on;
    this.moon.intensity = 0.85;
    this.dome.intensity = t >= GA.faces && t < GA.gate ? 0.9 : 1.6;
    this.dome.color.set(t >= GA.faces && t < GA.gate ? '#fff2de' : '#ffd9a0');
    if (this.torch) this.torch.visible = t < GA.power;

    // They reel from the light, arms up, and go.
    if (this.horde[1]) {
      this.horde[0]!.visible = t < GA.reel;
      this.horde[1].visible = t >= GA.reel;
      this.horde[1].position.z = Math.min(9, Math.max(0, t - GA.reel) * 0.7);
    }
    for (const d of this.dead) {
      const since = t - GA.power - 0.25 - d.late * 0.7;
      let move = 0;
      let look: number | undefined;
      if (since > 0) {
        const away = Math.atan2(d.x < 0.4 ? -1 : 1, 0.75);
        const gap = Math.atan2(Math.sin(away - d.yaw), Math.cos(away - d.yaw));
        d.alert = Math.min(1, d.alert + dt * 3);
        if (since > 0.35) d.yaw += Math.max(-3.2 * dt, Math.min(3.2 * dt, gap));
        look = since < 0.7 ? gap : undefined;
        if (since > 0.9) {
          move = Math.min(1, (since - 0.9) / 0.6);
          const v = d.speed * move;
          d.x += Math.sin(d.yaw) * v * dt;
          d.z += Math.cos(d.yaw) * v * dt;
          d.phase += dt * (d.kind === 'runner' ? 8 : 6);
        }
      }
      const gone = t >= GA.gate;
      d.fig.root.visible = d.blob.visible = !gone;
      if (!gone) this.place(d, t, move, look);
    }

    // The gate: back on its rollers, and shut the moment they are clear.
    const open = ease((t - GA.open) / (GA.opened - GA.open));
    const shut = ease((t - GA.shut) / (GA.slam - GA.shut));
    const gap = (this.opts.everyone ? 4.25 : 2.75) * open * (1 - shut);
    // The motor's judder.
    const j = (open > 0 && open < 1) || (shut > 0 && shut < 1) ? Math.sin(t * 58) * 0.006 : 0;
    this.leaves[0]!.position.x = -2.08 - gap + j;
    this.leaves[1]!.position.x = 2.08 + gap + j;

    const out = t >= GA.out;
    for (const s of this.seats.all) if (out) s.visible = false;
    this.head.intensity = out ? 50 : HEAD;
    this.glareAt(t >= GA.faces && t < GA.gate, false);
    for (const p of this.people) {
      const walks = p.speed > 0;
      const root = (p.fig ?? p.dog)!.root;
      root.visible = walks ? out : wired;
      if (!root.visible) continue;
      const going = walks && p.z > p.stopZ;
      if (going) {
        p.z -= p.speed * dt;
        p.phase += dt * (p.dog ? 9 : 5.2);
      }
      root.position.set(p.x, 0, p.z);
      root.rotation.y = p.yaw;
      if (p.dog) p.dog.pose(p.phase, going ? 0.8 : 0, t, 0);
      if (!p.fig) continue;
      p.fig.pose({ phase: p.phase, stride: going ? 0.82 : 0, time: t + p.x, fidget: walks ? 0 : 0.6 });
      if (p.hold) {
        const swing = Math.sin(p.phase) * 0.1;
        const wide = p.hold === 2 ? 0.62 : 0.3;
        if (p.hold !== 1) p.fig.armL.rotation.set(-0.12 + swing, 0, -wide);
        if (p.hold !== -1) p.fig.armR.rotation.set(-0.12 - swing, 0, wide);
      }
      if (p.wave && t > GA.inside + 1) {
        p.fig.armR.rotation.set(-0.25, 0, 2.5);
        p.fig.foreR.rotation.set(-0.35, 0, 0.35 * Math.sin(t * 7 + p.x));
      }
    }
  }

  commit(camera: THREE.PerspectiveCamera, heightPx: number): void {
    this.mist.commit(camera, heightPx);
  }
}

/** The headlamps on main beam. */
const HEAD = 150;
const COOL = new THREE.Color('#aebfe0');
const EARTH = new THREE.Color('#5a4a36');
