import * as THREE from 'three';
import { STORY_ROAD } from '../data/story';
import { buildBlock, CHUNK_M } from './city';
import { GeoBuilder } from './geo';
import { car, playerVehicleGeo } from './props';
import { Dog, Figure, LOOKS, SURVIVOR_LOOKS, seatFamily, zombieLook, zombiePose, type Look, type ZombieKind } from './rig';

/**
 * Short 3D scenes that open and close the Story, drawn with the game's own renderer:
 * - opening: the camera drops out of the night sky onto Raj's building as every phone lights up.
 * - arrival: the SUV reaches the dark camp, the crowd pressed against the fence.
 * - gates: the floodlights burst on, the gate opens, and everyone walks in.
 * Each has a few captions; the caller shows them and offers Skip.
 */
export type CineKind = 'opening' | 'arrival' | 'gates';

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
}

const ROAD_W = 9;

export class Cinematic {
  private scene = new THREE.Scene();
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
  private gateR: THREE.Object3D | null = null;
  private suv: THREE.Group | null = null;
  private torch: THREE.Mesh | null = null;
  private crowd: Walker[] = [];
  private everyone = false;
  private sky = new THREE.Color();
  private dawn = new THREE.Color('#d99a86');
  private night = new THREE.Color('#0d0f1a');
  active = false;
  captions: Caption[] = [];

  constructor(private readonly gl: THREE.WebGLRenderer) {}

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
  start(kind: CineKind, opts: { paint?: string; crew: number; campName: string; everyone: boolean }): void {
    this.dispose();
    this.scene = new THREE.Scene();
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
    this.suv = null;
    this.torch = null;
    this.scene.background = this.sky.copy(this.night);
    this.scene.fog = new THREE.Fog(this.night, 40, 220);
    this.scene.add(new THREE.HemisphereLight('#7f8fc0', '#2a2622', 0.9));
    const moon = new THREE.DirectionalLight('#a9bcff', 0.9);
    moon.position.set(-30, 60, 20);
    this.scene.add(moon);
    if (kind === 'opening') this.buildOpening();
    else this.buildCamp(kind, opts);
  }

  private add(b: GeoBuilder, glow = false): THREE.Mesh {
    const m = new THREE.Mesh(b.build(), glow ? this.glowMat : this.mat);
    this.scene.add(m);
    return m;
  }

  private buildOpening(): void {
    this.len = 24;
    this.captions = [
      { from: 0.5, to: 6.5, text: 'Mumbai · 2:47 in the morning' },
      { from: 9.5, to: 15, text: 'The streets are not empty tonight.' },
      { from: 16, to: 19.3, text: 'On the fourth floor, Raj, Tanvi and Lara are asleep.' },
      { from: 19.8, to: 23.5, text: 'Then every phone in the building screams at once.' },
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
      this.scene.add(m, gl);
    }
    const road = new GeoBuilder();
    road.box(ROAD_W, 0.02, 220, 0, 0, -60, '#26272c');
    for (let z = 40; z > -160; z -= 6) road.box(0.15, 0.03, 3, 0, 0.01, z, '#cfcac0');
    road.box(400, 0.02, 400, 0, -0.2, -60, '#1c1e20');
    this.add(road);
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
    // Windows facing the street: they light up one by one, the phones going off.
    const winGeo = new THREE.PlaneGeometry(1.4, 1.4);
    for (let f = 0; f < 7; f++) {
      for (let k = 0; k < 4; k++) {
        const w = new THREE.Mesh(winGeo, new THREE.MeshBasicMaterial({ color: '#232838' }));
        w.position.set(bx - 6.05, 1.8 + f * 3 + 0.2, bz - 4.5 + k * 3);
        w.rotation.y = -Math.PI / 2;
        w.userData.on = 19.3 + ((f * 7 + k * 5) % 13) * 0.12 + Math.random() * 0.3;
        // Raj's window: fourth floor, second from the left, lights up last.
        if (f === 3 && k === 1) w.userData.on = 20.6;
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

  private buildCamp(kind: CineKind, opts: { paint?: string; crew: number; campName: string; everyone: boolean }): void {
    const gates = kind === 'gates';
    this.len = gates ? 22 : 17;
    this.captions = gates
      ? [
          { from: 1.0, to: 5, text: 'The generator catches. The floodlights burst on.' },
          { from: 7, to: 12, text: 'The gate grinds open.' },
          {
            from: 13.5, to: 21,
            text: opts.everyone ? 'Everyone who rode in the SUV walks in together.' : 'The gate opens just wide enough, and slams shut behind them.',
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
    // Fence across the road with the gate in the middle, towers either side.
    for (let x = -60; x <= 60; x += 3) {
      if (Math.abs(x) < 4) continue;
      g.box(0.12, 3, 0.12, x, 1.5, gz, '#6f747a');
    }
    for (const s of [-1, 1]) {
      g.box(56, 2.6, 0.04, s * 32, 1.5, gz, '#8f969c');
      g.box(56, 0.4, 0.4, s * 32, 3.2, gz, '#9aa0a6', 0, 0, 0);
      // Watchtower.
      g.box(0.3, 9, 0.3, s * 6, 4.5, gz - 2, '#5a5448');
      g.box(0.3, 9, 0.3, s * 8, 4.5, gz - 2, '#5a5448');
      g.box(3, 0.3, 3, s * 7, 9, gz - 2, '#5a5448');
      g.box(3, 1.2, 0.2, s * 7, 9.7, gz - 0.6, '#6a6458');
      g.box(3.2, 0.3, 3.2, s * 7, 11, gz - 2, '#4a4438');
      // Floodlight masts.
      g.box(0.3, 12, 0.3, s * 18, 6, gz - 4, '#5a5448');
      g.box(2, 0.8, 0.6, s * 18, 12.2, gz - 3.8, '#2a2a2e');
    }
    // Tents and huts inside.
    for (let i = 0; i < 10; i++) {
      const x = (i % 5) * 9 - 18;
      const z = gz - 12 - Math.floor(i / 5) * 10;
      g.box(4, 1.6, 4, x, 0.8, z, '#5f6a48');
      g.cylinder(2.9, 1.4, x, 2.3, z, '#56603f', 4, 0.05);
    }
    this.add(g);
    // Gate leaves: two panels that slide apart.
    for (const s of [-1, 1]) {
      const gb = new GeoBuilder();
      gb.box(4, 3, 0.2, 0, 1.5, 0, '#5a6a56');
      for (let x = -1.8; x <= 1.8; x += 0.45) gb.box(0.08, 3, 0.26, x, 1.5, 0, '#3e4a3c');
      const leaf = new THREE.Mesh(gb.build(), this.mat);
      leaf.position.set(s * 2, 0, gz);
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
    suv.add(new THREE.Mesh(playerVehicleGeo('rig', opts.paint), this.mat));
    const seats = seatFamily(suv, this.mat);
    seats.survivors.forEach((s, i) => (s.visible = i < opts.crew));
    const head = new THREE.SpotLight('#fff1c8', 220, 60, 0.45, 0.5, 1.2);
    head.position.set(0, 1, -2.4);
    head.target.position.set(0, 0, -20);
    suv.add(head, head.target);
    suv.position.set(1.8, 0, gates ? gz + 10 : 40);
    this.scene.add(suv);
    this.suv = suv;
    if (gates) {
      // The people who walk in: Raj, Tanvi, Lara, Sheru, and the survivors.
      const looks: Look[] = [LOOKS.raj, LOOKS.tanvi, LOOKS.lara];
      const n = opts.everyone ? Math.max(0, opts.crew) : 0;
      for (let i = 0; i < n; i++) looks.push(LOOKS[SURVIVOR_LOOKS[i % SURVIVOR_LOOKS.length]!]);
      looks.forEach((look, i) => {
        const fig = new Figure({ ...look, rightArm: true }, this.mat);
        fig.root.position.set(-1.5 + (i % 3) * 1.2, 0, gz + 9 + Math.floor(i / 3) * 1.5);
        fig.root.visible = false;
        this.scene.add(fig.root);
        this.walkers.push({ fig, dog: null, x: fig.root.position.x, z: fig.root.position.z, vx: 0, vz: -1.4, phase: i, delay: 12.5 + i * 0.35 });
      });
      const dog = new Dog(this.mat);
      dog.root.visible = false;
      this.scene.add(dog.root);
      this.walkers.push({ fig: null, dog, x: 0.6, z: gz + 8.5, vx: 0, vz: -1.6, phase: 0, delay: 12.6 });
    }
  }

  /** Advances and draws one frame. Returns false when the scene has ended. */
  draw(dt: number): boolean {
    if (!this.active) return false;
    this.t += dt;
    const t = this.t;
    if (this.kind === 'opening') this.stepOpening(t);
    else this.stepCamp(t, dt);
    // Walkers: shuffle (the infected) or walk (the family).
    for (const w of this.walkers) {
      if (t < w.delay) continue;
      if (w.fig) w.fig.root.visible = true;
      if (w.dog) w.dog.root.visible = true;
      w.x += w.vx * dt;
      w.z += w.vz * dt;
      w.phase += dt * (w.kind === 'runner' ? 9 : 5.5);
      if (w.fig) {
        w.fig.root.position.set(w.x, 0, w.z);
        w.fig.root.rotation.y = Math.atan2(w.vx, w.vz);
        if (w.kind) zombiePose(w.fig, w.kind, w.phase, t, { lunge: 0, stagger: 0, windup: 1 });
        else w.fig.pose({ phase: w.phase, stride: 1, time: t });
      }
      if (w.dog) {
        w.dog.root.position.set(w.x, 0, w.z);
        w.dog.root.rotation.y = Math.atan2(w.vx, w.vz);
        w.dog.pose(w.phase * 1.6, 1, t, 0);
      }
    }
    for (const w of this.crowd) {
      if (!w.fig) continue;
      w.phase += dt * 3;
      zombiePose(w.fig, w.kind ?? 'walker', w.phase, t, { lunge: 0, stagger: 0, windup: 1 });
      w.fig.root.position.set(w.x, 0, w.z);
    }
    this.gl.render(this.scene, this.camera);
    if (t >= this.len) this.active = false;
    return this.active;
  }

  private stepOpening(t: number): void {
    const c = this.camera;
    const bx = ROAD_W / 2 + 9;
    const bz = -40;
    // 0-9 s: drop out of the sky over the city. 9-16 s: down at the street behind the walker.
    // 16-24 s: rise up the face of the building to Raj's window.
    if (t < 9) {
      const k = ease(t / 9);
      c.position.set(lerp(-30, -6, k), lerp(90, 14, k), lerp(70, 14, k));
      c.lookAt(lerp(0, 2, k), 0, lerp(-50, -20, k));
    } else if (t < 16) {
      const k = ease((t - 9) / 7);
      const w = this.walkers[0]!;
      c.position.set(lerp(-6, -3, k), lerp(14, 2.2, k), lerp(14, w.z + 7, k));
      c.lookAt(w.x + 1, 1.4, w.z - 6);
    } else {
      const k = ease((t - 16) / 7);
      c.position.set(bx - 6 - lerp(14, 6, k), lerp(4, 11.4, k), bz - 1.5 + lerp(10, 2, k));
      c.lookAt(bx - 6, lerp(6, 11.2, k), bz - 1.5);
    }
    for (const w of this.windows) {
      const on = t > (w.userData.on as number);
      const m = w.material as THREE.MeshBasicMaterial;
      // Phone glow: a cold blue flicker as the alert goes off.
      m.color.set(on ? (Math.sin(t * 9 + w.position.y) > -0.2 ? '#cfe8ff' : '#7fa0d8') : '#232838');
    }
    this.sirens.forEach((p, i) => (p.intensity = Math.sin(t * 9 + i * Math.PI) > 0 ? 60 : 4));
  }

  private stepCamp(t: number, dt: number): void {
    const c = this.camera;
    const gz = -70;
    const suv = this.suv!;
    if (this.kind === 'arrival') {
      // The SUV rolls up the road and stops short of the crowd; the camera cranes up over it.
      const k = Math.min(1, t / 9);
      suv.position.z = lerp(40, gz + 16, ease(k));
      if (t < 8) {
        c.position.set(suv.position.x + 3, 3, suv.position.z + 9);
        c.lookAt(suv.position.x, 1.2, suv.position.z - 12);
      } else {
        const q = ease(Math.min(1, (t - 8) / 8));
        c.position.set(lerp(4.8, -10, q), lerp(3, 22, q), lerp(gz + 25, gz + 40, q));
        c.lookAt(lerp(1, -4, q), lerp(1.2, 4, q), gz);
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
    const open = t > 6.5 ? Math.min(1, (t - 6.5) / 3) : 0;
    const shut = t > 18.5 ? Math.min(1, (t - 18.5) / 2) : 0;
    const gap = (open - shut) * 3.6;
    if (this.gateL) this.gateL.position.x = -2 - gap;
    if (this.gateR) this.gateR.position.x = 2 + gap;
    // The SUV drives through, then the family and the survivors walk in after it.
    if (t > 9.5) suv.position.z = Math.max(gz - 14, gz + 10 - (t - 9.5) * 6);
    if (t < 7) {
      c.position.set(-6, 3, gz + 22);
      c.lookAt(0, 3, gz);
    } else {
      const q = ease(Math.min(1, (t - 7) / 14));
      c.position.set(lerp(-6, 8, q), lerp(3, 24, q), lerp(gz + 22, gz + 26, q));
      c.lookAt(0, lerp(3, 0, q), lerp(gz, gz - 10, q));
    }
    // Everyone in: the sky turns to dawn.
    if (this.everyone && t > 14) {
      const k = Math.min(1, (t - 14) / 7);
      this.sky.copy(this.night).lerp(this.dawn, k);
      (this.scene.fog as THREE.Fog).color.copy(this.sky);
    }
  }

  dispose(): void {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
    for (const w of this.windows) (w.material as THREE.Material).dispose();
    this.windows = [];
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
