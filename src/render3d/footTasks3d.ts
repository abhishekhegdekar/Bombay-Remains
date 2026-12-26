import * as THREE from 'three';
import type { FootWorld } from '../systems/foot';
import { Field, REACH, type PropKind, type Someone } from '../systems/footTasks';
import type { BlobLayer } from './blobs';
import { blobStrength } from './blobs';
import { Rng } from '../core/rng';
import { Ferry } from './ferry';
import { LiftView } from './footLifts';
import { GeoBuilder } from './geo';
import { Figure, type Look } from './rig';
import { huddleHand } from './stances';
import { namedLook } from './stage';
import { Surf } from './surfaces';
import { taskProp, type TaskProp } from './taskProps';

/**
 * A mission on foot as the player sees it: what there is to work at or carry, a ring on the ground
 * that fills as Raj works, the person he walks out, footprints to follow, and the lights going out.
 * The rules are in systems/footTasks.ts; this only draws them.
 */

const GOLD = new THREE.Color('#ffc24a');
const GREEN = new THREE.Color('#5fe08a');
const WHITE = new THREE.Color('#fff0d0');
const RED = new THREE.Color('#ff5a3a');

/** A ring on the ground: thin all round, bright as far as `uK`, a soft pool of light inside. Waves run outward for a bell. */
function ringMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uK: { value: 0 }, uR: { value: 1 }, uSize: { value: 1 }, uTime: { value: 0 }, uWave: { value: 0 }, uA: { value: 1 }, uCol: { value: GOLD.clone() } },
    vertexShader: 'varying vec2 vP; uniform float uSize; void main() { vP = (uv - 0.5) * 2.0 * uSize; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vP; uniform float uK, uR, uTime, uWave, uA; uniform vec3 uCol;
void main() {
  float r = length(vP);
  float w = 0.045 + fwidth(r) * 0.5;
  float ring = 1.0 - smoothstep(0.0, w, abs(r - uR));
  float a = atan(vP.x, -vP.y) / 6.2831853 + 0.5;
  float on = step(a, uK) * step(0.001, uK);
  float wide = (1.0 - smoothstep(0.0, 0.085, abs(r - uR))) * on;
  float pool = (1.0 - smoothstep(0.0, uR, r)) * 0.10 + smoothstep(uR * 0.55, uR, r) * step(r, uR) * 0.08;
  float k = ring * 0.38 + wide * 0.75 + pool * (0.8 + 0.2 * sin(uTime * 2.4));
  if (uWave > 0.5) {
    float q = fract(r / 5.0 - uTime * 0.45);
    k = smoothstep(0.93, 0.99, q) * (1.0 - smoothstep(0.99, 1.0, q)) * (1.0 - smoothstep(uR * 0.1, uR, r)) * 0.4;
  }
  gl_FragColor = vec4(uCol * k * uA, k * uA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}

const KINDS: Record<Someone['look'], Look> = {
  man: { skin: '#a87452', hair: '#1a1410', hairStyle: 'messy', top: '#6a7a5a', topStyle: 'shirt', legs: '#3a3a42', shoes: '#2a2420', build: 0.98, extras: ['stubble'], wear: 0.5 },
  woman: { skin: '#b98260', hair: '#1a1210', hairStyle: 'braid', top: '#9a3f5a', topStyle: 'kurta', legs: '#3a4a5a', shoes: '#5a4030', height: 0.94, build: 0.92, extras: ['lashes', 'bindi'], wear: 0.4 },
  elder: { skin: '#a87452', hair: '#dcd8d0', hairStyle: 'side', top: '#d8d0c0', topStyle: 'kurta', legs: '#c8c0b0', shoes: '#4a3322', height: 0.93, build: 0.95, extras: ['moustache', 'glasses'], wear: 0.3 },
  child: { skin: '#b98260', hair: '#1a1410', hairStyle: 'short', top: '#c8582f', topStyle: 'tshirt', legs: '#3a4a6a', shoes: '#1c1c1e', height: 0.62, build: 0.86, headScale: 1.28, extras: [], wear: 0.3 },
  soldier: { skin: '#9a6a4a', hair: '#1a1410', hairStyle: 'short', top: '#556040', top2: '#3e4630', topStyle: 'uniform', legs: '#4a5236', shoes: '#1c1c1e', build: 1.05, extras: ['badge', 'moustache'], longSleeves: true },
  nurse: { skin: '#b98260', hair: '#1a1210', hairStyle: 'bun', top: '#eef2f2', top2: '#4f86a6', topStyle: 'office', legs: '#4f86a6', shoes: '#e8e4da', height: 0.94, build: 0.92, extras: ['lashes', 'watch'], longSleeves: true, sex: 'f' },
};

interface Shown {
  root: THREE.Group;
  moving: THREE.Mesh | null;
  def: TaskProp;
  lamp: THREE.Mesh | null;
  flame: THREE.Mesh | null;
  /** The winch's cable to the wreck, tight until it is hauled clear. */
  cable: THREE.Mesh | null;
  turn: number;
}

export class FootTasks3D {
  /** 1 lit, falling to nearly nothing while the lights are out. */
  lights = 1;
  /** 0 night, rising to 1 over the length of a step in which the sun comes up, and up from then on. */
  sunrise = 0;
  /** Height of the floor where it is not flat (a flight of stairs), by the scene's z. */
  floor: (z: number) => number = () => 0;
  private readonly root = new THREE.Group();
  private readonly props: Shown[][] = [];
  private readonly into: Array<Shown | null> = [];
  private readonly loads: THREE.Mesh[] = [];
  private loadsFor = -1;
  private readonly rings: THREE.Mesh[] = [];
  private readonly wave: THREE.Mesh;
  private readonly boards: Array<{ root: THREE.Group; list: THREE.Mesh[]; off: number[]; shown: number }> = [];
  private readonly lifts: LiftView[] = [];
  /** Seen over his shoulder: walls have their full height. */
  shoulder = false;
  private readonly streak = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 1), new THREE.MeshBasicMaterial({ color: '#ffe9b0', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  private streakT = 0;
  private readonly mark: THREE.Mesh;
  private readonly red = new THREE.MeshBasicMaterial({ color: '#ff4a2a' });
  private readonly lit = new THREE.MeshBasicMaterial({ color: '#ffd98a' });
  private readonly green = new THREE.MeshBasicMaterial({ color: '#4ae07a' });
  private readonly held = new THREE.Mesh();
  private readonly heldBox = new THREE.Vector3();
  private heldKind: PropKind | null = null;
  private person: Figure | null = null;
  private personIs = '';
  private readonly gait = { phase: 0, stride: 0, face: 0, crouch: 0, turn: 0 };
  private prints: THREE.InstancedMesh | null = null;
  /** The boat going to and fro behind him, and the step it belongs to. */
  private ferry: Ferry | null = null;
  private ferryStep = -1;
  private printEnd: number[] = [];
  /** 0..1: arms round a load, and hands on the work. */
  private carryK = 0;
  private workK = 0;
  private braceK = 0;
  private hemi0 = 1;
  private moon0 = 1;
  private time = 0;

  constructor(private readonly scene: THREE.Scene, private readonly world: FootWorld, private readonly mat: THREE.Material, private readonly glow: THREE.Material, private readonly hemi: THREE.Light, private readonly moon: THREE.Light) {
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(geo, ringMaterial());
      m.renderOrder = 2;
      m.visible = false;
      this.rings.push(m);
      this.root.add(m);
    }
    this.wave = new THREE.Mesh(geo, ringMaterial());
    (this.wave.material as THREE.ShaderMaterial).uniforms.uWave!.value = 1;
    this.wave.renderOrder = 2;
    this.wave.visible = false;
    this.mark = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0).scale(1, 1.5, 1), new THREE.MeshBasicMaterial({ color: '#ffc24a' }));
    this.mark.visible = false;
    this.held.castShadow = true;
    this.held.visible = false;
    this.streak.visible = false;
    this.root.add(this.wave, this.mark, this.streak);
    this.scene.add(this.root);
  }

  /** The level has been built: put up what its mission needs. */
  build(): void {
    const w = this.world;
    for (const list of [...this.props, this.into.filter((p): p is Shown => !!p)]) for (const p of list) this.root.remove(p.root);
    this.props.length = this.into.length = 0;
    this.clearLoads();
    this.hemi0 = this.hemi.intensity;
    this.moon0 = this.moon.intensity;
    this.lights = w.tasks.dark ? 0.08 : 1;
    this.carryK = this.workK = this.braceK = 0;
    this.prints?.removeFromParent();
    this.prints?.dispose();
    this.prints = null;
    this.ferry?.dispose();
    this.ferry = null;
    this.ferryStep = w.tasks.steps.findIndex((s) => s.kind === 'hold' && s.ferry);
    if (this.ferryStep >= 0) {
      this.ferry = new Ferry(this.mat, 1.9, -w.level.depth + 1.3, 22.8);
      this.root.add(this.ferry.root);
    }
    const W = w.level.width;
    const put = (kind: PropKind, p: readonly [number, number], hung?: readonly [number, number]): Shown => {
      const def = taskProp(kind);
      const root = new THREE.Group();
      const still = new THREE.Mesh((hung && def.hung) || def.still, this.mat);
      still.castShadow = still.receiveShadow = true;
      root.add(still);
      let moving: THREE.Mesh | null = null;
      if (def.moving) {
        moving = new THREE.Mesh(def.moving.geo, this.mat);
        moving.position.set(...def.moving.at);
        moving.castShadow = true;
        root.add(moving);
      }
      let lamp: THREE.Mesh | null = null;
      if (def.lamp) {
        lamp = new THREE.Mesh(LAMP, this.red);
        if (hung && def.hung) lamp.position.set(0.1, 1.3, 0.13);
        else lamp.position.set(...def.lamp);
        root.add(lamp);
      }
      let flame: THREE.Mesh | null = null;
      if (def.flame) {
        flame = new THREE.Mesh(FLAME, this.lit);
        flame.position.set(...def.flame);
        flame.visible = false;
        root.add(flame);
      }
      const z = -p[1];
      root.position.set(p[0] - W / 2, this.floor(z), z);
      if (hung) {
        // On the wall, at the height it is worked at, its face to whoever stands before it.
        root.rotation.y = Math.atan2(p[0] - hung[0], hung[1] - p[1]);
        root.position.set(hung[0] - W / 2, this.floor(z), -hung[1]);
      } else if (def.stand) {
        const stand = new THREE.Mesh(def.stand, this.mat);
        stand.castShadow = stand.receiveShadow = true;
        root.add(stand);
      }
      const cable = kind === 'winch' ? this.haul(root, p) : null;
      this.root.add(root);
      return { root, moving, def, lamp, flame, cable, turn: 0 };
    };
    w.tasks.steps.forEach((s, i) => {
      const at = w.tasks.at[i] ?? [];
      const kind = s.kind === 'work' ? s.prop : s.kind === 'hold' ? s.prop : undefined;
      this.props.push(kind ? at.map((p, n) => put(kind, p, s.kind === 'work' ? s.wall?.[n] : undefined)) : []);
      const to = w.tasks.to[i];
      this.into.push(s.kind === 'carry' && s.into && to ? put(s.into, to) : null);
    });
    this.trail();
    this.planks(W);
    for (const l of this.lifts) l.dispose();
    this.lifts.length = 0;
    for (const l of w.tasks.lifts) {
      // In the wall at the front only a metre of it stands in the view from above.
      const v = new LiftView(l, w.tasks, this.mat, W, l.def.at[1] < 0.5 && l.def.kind === 'shutter' ? 1 : 9);
      this.lifts.push(v);
      this.root.add(v.root);
    }
  }

  /** Planks for each opening that can be nailed up, bottom to top; which of them show goes by how whole it is. */
  private planks(W: number): void {
    for (const p of this.boards) this.root.remove(p.root);
    this.boards.length = 0;
    this.world.tasks.boards.forEach((b, n) => {
      const root = new THREE.Group();
      const wide = Math.max(b.hw, b.hh) * 2 + 0.24;
      const list: THREE.Mesh[] = [];
      for (let i = 0; i < PLANKS; i++) {
        const m = new THREE.Mesh(PLANK, this.mat);
        const seed = n * 7 + i;
        // The inner side of the wall, each a little askew, nailed at both ends.
        m.userData.home = [((seed * 0.37) % 1) * 0.06 - 0.03, 0.26 + i * 0.36, 0.2 + (i % 2) * 0.03, (((seed * 0.61) % 1) - 0.5) * 0.17];
        m.scale.x = wide * (0.94 + ((seed * 0.29) % 1) * 0.1);
        m.castShadow = m.receiveShadow = true;
        root.add(m);
        list.push(m);
      }
      root.position.set(b.x - W / 2, 0, -b.y);
      // Turned so that +z is into the room.
      const { width, depth } = this.world.level;
      root.rotation.y = b.hw > b.hh ? (b.y < depth / 2 ? Math.PI : 0) : b.x < width / 2 ? Math.PI / 2 : -Math.PI / 2;
      this.root.add(root);
      this.boards.push({ root, list, off: list.map(() => 1), shown: 0 });
    });
  }

  /** They go up one by one, jump at every blow, and come down in splinters. */
  private boarding(dt: number): void {
    const t = this.world.tasks;
    this.boards.forEach((p, n) => {
      const b = t.boards[n];
      if (!b) return;
      const up = Math.ceil(b.k * PLANKS - 0.02);
      const jolt = b.struck < 0.3 ? Math.sin(b.struck * 60) * (1 - b.struck / 0.3) * 0.05 : 0;
      p.list.forEach((m, i) => {
        // (Mended from the middle out, lost from the ends in: the order they were put up in.)
        const on = ORDER[i]! < up;
        const [x, y, z, r] = m.userData.home as [number, number, number, number];
        // Falling: 0 in place, 1 flat on the floor.
        p.off[i] = approach(p.off[i]!, on ? 0 : 1, dt * (on ? 7 : 2.6));
        const f = p.off[i]!;
        const was = b.up || p.shown > 0;
        m.visible = f < 1 || (was && i % 2 === 0);
        const drop = f * f;
        m.position.set(x + drop * ((i % 3) - 1) * 0.25, THREE.MathUtils.lerp(y, 0.03 + i * 0.01, drop), z + jolt * (1 + (i % 2)) + drop * (0.35 + (i % 3) * 0.28));
        m.rotation.set(-drop * 1.55, drop * ((i % 3) - 1) * 0.7, r + jolt * 0.6);
      });
      if (b.k > 0) p.shown = 1;
    });
  }

  /** The rifle on the tower: a streak from it to whoever it hit. */
  shot(x: number, y: number): void {
    const c = this.world.tasks.step?.cover;
    if (!c) return;
    const W = this.world.level.width;
    const from = V(c.from[0] - W / 2, 5.4, -c.from[1]);
    const to = V(x - W / 2, 1.2, -y);
    this.streak.position.copy(from).lerp(to, 0.5);
    this.streak.lookAt(to);
    this.streak.scale.set(1, 1, from.distanceTo(to));
    this.streakT = 0.09;
  }

  /** Turns a winch to face the nearest wreck and hooks its cable on low, by the axle. */
  private haul(root: THREE.Group, p: readonly [number, number]): THREE.Mesh | null {
    let near: [number, number] | null = null;
    let best = 5;
    for (const s of this.world.shelves) {
      if (s.kind !== 4 && s.kind !== 10) continue;
      const x = THREE.MathUtils.clamp(p[0], s.x - s.hw * 0.7, s.x + s.hw * 0.7);
      const y = THREE.MathUtils.clamp(p[1], s.y - s.hh * 0.94, s.y + s.hh * 0.94);
      const d = Math.hypot(x - p[0], y - p[1]);
      if (d < best) {
        best = d;
        near = [x, y];
      }
    }
    if (!near) return null;
    // The drum lies across the winch, so the cable runs off along its own z.
    root.rotation.y = Math.atan2(near[0] - p[0], p[1] - near[1]);
    const line = new THREE.LineCurve3(V(0, 0.68, 0.1), V(0, 0.36, best));
    const cable = new THREE.Mesh(new THREE.TubeGeometry(line, 1, 0.02, 6), CABLE);
    cable.castShadow = true;
    root.add(cable);
    return cable;
  }

  /** Footprints between the places of a step that has a trail. */
  private trail(): void {
    const w = this.world;
    this.printEnd.length = 0;
    const i = w.tasks.steps.findIndex((s) => s.kind === 'reach' && s.prints);
    if (i < 0) return;
    const at = w.tasks.at[i]!;
    const f = new Field(w.level.width, w.level.depth);
    f.survey(w);
    const marks: Array<[number, number, number]> = [];
    const before = i > 0 ? (w.tasks.to[i - 1] ?? w.tasks.at[i - 1]!.at(-1)) : undefined;
    let [x, y] = before ?? [w.x, w.y];
    const d = { x: 0, y: 0 };
    let side = 1;
    for (const p of at) {
      f.from(p[0], p[1]);
      let hx = 0;
      let hy = 0;
      for (let n = 0; n < 160 && Math.hypot(p[0] - x, p[1] - y) > 0.8; n++) {
        if (!f.lead(x, y, d)) break;
        hx += (d.x - hx) * 0.5;
        hy += (d.y - hy) * 0.5;
        x += hx * 0.36;
        y += hy * 0.36;
        side = -side;
        marks.push([x - hy * 0.1 * side, y + hx * 0.1 * side, Math.atan2(hy, hx)]);
      }
      this.printEnd.push(marks.length);
    }
    if (!marks.length) return;
    if ((w.tasks.steps[i] as { prints?: unknown }).prints === 'petals') return this.petals(marks);
    const m = new THREE.InstancedMesh(PRINT, new THREE.MeshBasicMaterial({ color: '#d8c49a', transparent: true, opacity: 0.5, depthWrite: false }), marks.length);
    const o = new THREE.Object3D();
    marks.forEach(([px, py, a], n) => {
      o.position.set(px - w.level.width / 2, 0.025 + this.floor(-py), -py);
      o.rotation.y = a;
      o.updateMatrix();
      m.setMatrixAt(n, o.matrix);
    });
    m.renderOrder = 1;
    m.count = 0;
    m.frustumCulled = false;
    this.prints = m;
    this.root.add(m);
  }

  /** Marigold petals thrown along the way instead of footprints, a few roses among them. */
  private petals(marks: ReadonlyArray<readonly [number, number, number]>): void {
    const each = 5;
    const m = new THREE.InstancedMesh(PETAL, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), marks.length * each);
    const o = new THREE.Object3D();
    const col = new THREE.Color();
    const r = new Rng(marks.length);
    let n = 0;
    for (const [x, y] of marks) for (let q = 0; q < each; q++) {
      // Thickest down the middle.
      const [dx, dy] = [(r.next() + r.next() - 1) * 0.75, (r.next() + r.next() - 1) * 0.4];
      o.position.set(x + dx - this.world.level.width / 2, 0.018 + r.next() * 0.012 + this.floor(-y), -y - dy);
      o.rotation.set((r.next() - 0.5) * 0.7, r.next() * 6.28, (r.next() - 0.5) * 0.7);
      o.scale.setScalar(0.75 + r.next() * 0.6);
      o.updateMatrix();
      m.setMatrixAt(n, o.matrix);
      m.setColorAt(n++, col.set(['#e8901c', '#f0a92a', '#d9701a', '#f2bd3a', '#b8283a'][Math.min(4, Math.floor(r.next() * 4.4))]!));
    }
    for (let k = 0; k < this.printEnd.length; k++) this.printEnd[k]! *= each;
    m.count = 0;
    m.frustumCulled = false;
    m.receiveShadow = true;
    this.prints = m;
    this.root.add(m);
  }

  private clearLoads(): void {
    for (const m of this.loads) this.root.remove(m);
    this.loads.length = 0;
    this.loadsFor = -1;
  }

  /** One of the dead asleep on its feet: head hanging, arms loose, barely swaying. */
  sleep(f: Figure, seed: number): void {
    const s = Math.sin(this.time * 0.6 + seed * 1.9);
    f.torso.rotation.x += 0.3 + s * 0.03;
    f.torso.rotation.z += s * 0.03;
    f.head.rotation.x += 0.62;
    f.head.rotation.z += 0.18 * (seed % 2 ? 1 : -1);
    f.armL.rotation.set(-0.28, 0, 0.05);
    f.armR.rotation.set(-0.28, 0, -0.05);
    f.foreL.rotation.set(-0.1, 0, 0);
    f.foreR.rotation.set(-0.1, 0, 0);
  }

  /** Whether he is carrying something or working at something, both hands on it. */
  get handsFull(): boolean {
    return this.carryK > 0.05 || this.workK > 0.05 || this.braceK > 0.05;
  }

  /** Raj's arms round what he carries, or at what he works on, over the pose he already has. `weapon` is put away for it. */
  hands(f: Figure, weapon: THREE.Object3D, dt: number): void {
    const t = this.world.tasks;
    const s = t.step;
    const kind = t.held >= 0 && s?.kind === 'carry' ? s.prop : null;
    const mends = t.mending >= 0;
    // His shoulder to the door, both palms flat on it, giving a little at every blow.
    const brace = t.door.step >= 0 && s?.kind === 'hold' && t.busy && !this.world.moving;
    this.braceK = approach(this.braceK, brace ? 1 : 0, dt * 5);
    if (this.braceK > 0.01) {
      const k = ease(this.braceK);
      const j = t.door.hit * t.door.hit * 0.09;
      f.torso.rotation.x += (0.42 - j * 2) * k;
      f.torso.rotation.y += 0.3 * k;
      f.head.rotation.x -= 0.18 * k;
      f.hips.position.y -= 0.1 * k;
      f.legL.rotation.x += (-0.62 - f.legL.rotation.x) * k;
      f.shinL.rotation.x += (0.72 - f.shinL.rotation.x) * k;
      f.legR.rotation.x += (0.5 - f.legR.rotation.x) * k;
      f.shinR.rotation.x += (0.16 - f.shinR.rotation.x) * k;
      f.footR.rotation.x += (0.2 - f.footR.rotation.x) * k;
      for (const q of [-1, 1]) f.hand(q < 0 ? 'L' : 'R', { at: V(q * 0.2, 0.42, 0.44 - j), fingers: V(-q * 0.1, 1, 0.15), palm: V(0, 0.1, 1), pole: V(q * 0.8, -0.7, -0.3) }, k, [0, 0.05, 0.1]);
    }
    const work = (mends || (t.busy && s?.kind === 'work')) && !this.world.moving && this.world.swingK <= 0 && this.world.aimK <= 0;
    this.carryK = approach(this.carryK, kind ? 1 : 0, dt * 6);
    this.workK = approach(this.workK, work ? 1 : 0, dt * 6);
    weapon.visible = this.carryK < 0.4 && this.workK < 0.4 && this.braceK < 0.4;
    if (kind && kind !== this.heldKind) {
      this.heldKind = kind;
      this.held.geometry = taskProp(kind).still;
      this.held.material = this.mat;
      this.held.geometry.computeBoundingBox();
      this.held.geometry.boundingBox!.getSize(this.heldBox);
    }
    if (this.held.parent !== f.torso) f.torso.add(this.held);
    this.held.visible = !!kind;
    if (this.carryK > 0.01) {
      const b = this.heldBox;
      // Held against the belly, both hands under the middle of its sides, the body leaning back against the weight.
      const wide = Math.min(0.26, b.x / 2);
      const y = -0.02 + Math.min(0.14, b.y * 0.3);
      const z = 0.21 + b.z / 2;
      this.held.position.set(0, y - b.y * 0.42, z);
      for (const q of [-1, 1]) {
        f.hand(q < 0 ? 'L' : 'R', { at: V(q * (wide + 0.02), y - 0.03, z + 0.02), fingers: V(-q * 0.25, -0.25, 1), palm: V(-q, 0.35, 0), pole: V(q * 0.7, -0.8, -0.5) }, ease(this.carryK), [0.3, 0.35, 0.4]);
      }
      f.torso.rotation.x -= 0.1 * this.carryK;
    }
    if (this.workK > 0.01 && (mends || s?.kind === 'work')) {
      const def = taskProp(mends || s?.kind !== 'work' ? 'board' : s.prop);
      const k = ease(this.workK);
      if (!mends && this.onHandle(f, def, k)) return;
      const y = THREE.MathUtils.clamp(def.hands - 0.92, -0.2, 0.32);
      const a = this.time * 5;
      f.torso.rotation.x += 0.16 * k;
      for (const q of [-1, 1]) {
        const m = Math.sin(a + (q > 0 ? 0 : 1.6));
        f.hand(q < 0 ? 'L' : 'R', { at: V(q * 0.1 + m * 0.03, y + m * 0.05, 0.42 + Math.cos(a * 0.7 + q) * 0.03), fingers: V(-q * 0.2, 0.15, 1), palm: V(-q * 0.6, -0.7, 0.1), pole: V(q * 0.7, -1, -0.1) }, k, [0.45, 0.4, 0.55]);
      }
    }
  }

  /** Where something is turned by a handle: the right hand goes round with it, the left holds on to the machine. */
  private onHandle(f: Figure, def: TaskProp, k: number): boolean {
    const grip = def.moving?.grip;
    const t = this.world.tasks;
    const w = this.world;
    if (!grip) return false;
    const at = t.at[t.i] ?? [];
    const n = at.findIndex((p) => Math.hypot(p[0] - w.x, p[1] - w.y) < REACH.work);
    const p = this.props[t.i]?.[n];
    if (!p?.moving) return false;
    f.root.updateWorldMatrix(true, true);
    p.root.updateWorldMatrix(true, true);
    const to = p.moving.localToWorld(HANDLE.set(...grip));
    const near = f.armR.getWorldPosition(SHOULDER).distanceTo(to);
    const reach = k * THREE.MathUtils.clamp((1.05 - near) / 0.2, 0, 1);
    if (reach <= 0) return false;
    // His back goes down and up with the handle.
    const turn = Math.sin(p.turn);
    f.torso.rotation.x += (0.3 + turn * 0.1) * k;
    f.torso.rotation.y += Math.cos(p.turn) * 0.08 * k;
    f.root.updateWorldMatrix(true, true);
    const ahead = Math.atan2(p.root.position.x - f.root.position.x, p.root.position.z - f.root.position.z);
    const [sx, cz] = [Math.sin(ahead), Math.cos(ahead)];
    f.handOn('R', { at: V(to.x, to.y, to.z), fingers: V(-cz * 0.9, -0.25, sx * 0.9), palm: V(0, -1, 0.1), pole: V(cz * 0.8 * -1, -0.7, sx * 0.8) }, reach, [0.8, 0.85, 0.7]);
    const rest = p.root.localToWorld(REST.set(...(def.moving!.rest ?? grip)));
    f.handOn('L', { at: V(rest.x, rest.y, rest.z), fingers: V(sx, 0.1, cz), palm: V(0, -1, 0), pole: V(cz * 0.8, -0.7, -sx * 0.8) }, reach, [0.15, 0.15, 0.2]);
    return true;
  }

  /** Everything else, each frame. `eye`: the camera, `blobs`: the patches under people. */
  draw(dt: number, blobs: BlobLayer | null, shadows: boolean): void {
    this.time += dt;
    const w = this.world;
    const t = w.tasks;
    this.lights = approach(this.lights, t.dark ? 0.08 : 1, dt * (t.dark ? 3.5 : 1.6));
    // A last flicker on the way down.
    const flick = this.lights > 0.1 && this.lights < 0.95 && Math.sin(this.time * 41) > 0.2 ? 0.55 : 1;
    this.hemi.intensity = this.hemi0 * THREE.MathUtils.lerp(BOUNCE, 1, this.lights * flick);
    this.moon.intensity = this.moon0 * THREE.MathUtils.lerp(DIM, 1, this.lights * flick);
    this.sunrise = t.sunrise;
    this.root.visible = t.on;
    for (const r of this.rings) r.visible = false;
    this.mark.visible = this.wave.visible = false;
    if (this.prints) this.prints.count = 0;
    if (!t.on) {
      if (this.person) this.person.root.visible = false;
      return;
    }
    const W = w.level.width;
    const s = t.step;
    // What is done has a green lamp; what is being worked at turns.
    this.props.forEach((list, i) => list.forEach((p, n) => {
      const k = i < t.i ? 1 : i === t.i ? t.k[n] ?? 0 : 0;
      if (p.lamp) {
        p.lamp.material = k >= 1 ? this.green : this.red;
        p.lamp.visible = k >= 1 || i !== t.i || Math.sin(this.time * 5) > -0.2;
      }
      if (p.flame) {
        p.flame.visible = k >= 1;
        p.flame.scale.set(1, 1 + Math.sin(this.time * 11) * 0.12 + Math.sin(this.time * 23) * 0.07, 1);
      }
      const at = t.at[i]![n]!;
      const now = i === t.i && t.busy && Math.hypot(at[0] - w.x, at[1] - w.y) < REACH.work;
      const rings = t.lure.t > 0 && t.lure.x === at[0] && t.lure.y === at[1];
      if (p.cable) {
        // Taut and trembling under load; gone once the wreck is out of the way.
        p.cable.visible = k < 1;
        p.cable.position.y = now ? Math.sin(this.time * 47) * 0.006 : 0;
      }
      if (!p.moving) return;
      const m = p.def.moving!;
      if (m.opens !== undefined) {
        // Rattles while it is forced, then swings.
        p.turn = approach(p.turn, k >= 1 ? 1 : 0, dt * 1.8);
        p.moving.rotation[m.axis] = m.opens * ease(p.turn) + (now ? Math.sin(this.time * 31) * 0.012 : 0);
        return;
      }
      p.turn += now || rings ? dt * 4.4 : 0;
      p.moving.rotation[m.axis] = m.swing ? Math.sin(p.turn * 1.3) * (rings ? 0.6 : 0.4) : p.turn;
    }));
    if (this.boards.length) this.boarding(dt);
    for (const l of this.lifts) l.update(dt, this.time, this.shoulder);
    this.ferry?.update(t.i < this.ferryStep ? 0 : t.i === this.ferryStep ? t.k[0]! : 1, this.time, t.i > 0);
    this.streakT -= dt;
    this.streak.visible = this.streakT > 0;
    if (s) this.guide(s.kind, W);
    this.lure(W);
    this.carried(W);
    this.walker(dt, W, blobs, shadows);
  }

  private ring(n: number, x: number, y: number, r: number, k: number, col: THREE.Color, a = 1): void {
    const m = this.rings[n];
    if (!m) return;
    const u = (m.material as THREE.ShaderMaterial).uniforms;
    const size = r + 0.2;
    m.scale.set(size * 2, 1, size * 2);
    m.position.set(x - this.world.level.width / 2, 0.035 + this.floor(-y), -y);
    u.uSize!.value = size;
    u.uR!.value = r;
    u.uK!.value = k;
    u.uTime!.value = this.time;
    u.uA!.value = a;
    (u.uCol!.value as THREE.Color).copy(col);
    m.visible = true;
  }

  /** The rings, and a marker over the next place. */
  private guide(kind: string, W: number): void {
    const w = this.world;
    const t = w.tasks;
    const at = t.at[t.i]!;
    const to = t.to[t.i];
    let top = 2.1;
    if (kind === 'work') at.forEach((p, n) => t.k[n]! < 1 && this.ring(n, p[0], p[1], 1.0, t.k[n]!, GOLD));
    else if (kind === 'hold') {
      const r = (t.step as { r: number }).r;
      if (r < 7) this.ring(0, at[0]![0], at[0]![1], r, t.k[0]!, t.busy ? GOLD : WHITE);
      // Boards that are giving way: how much is left of them, red when it is not much.
      t.boards.forEach((b, n) => b.up && b.k < 0.97 && n < 5 && this.ring(n + 1, b.x, b.y, 1.15, b.k, n === t.mending ? GOLD : b.k < 0.35 ? RED : WHITE));
    }
    else if (kind === 'reach') {
      const p = at[Math.min(t.did, at.length - 1)]!;
      this.ring(0, p[0], p[1], (t.step as { r?: number }).r ?? 1.4, 0, WHITE);
      if (this.prints && (t.step as { prints?: boolean }).prints) this.prints.count = this.printEnd[Math.min(t.did, this.printEnd.length - 1)] ?? 0;
      top = 1.5;
    } else if (to && (kind === 'carry' ? t.held >= 0 : t.person?.state !== 'waiting')) this.ring(0, to[0], to[1], kind === 'carry' ? 1.1 : REACH.home - 0.4, kind === 'carry' ? t.did / at.length : 0, GREEN);
    const next = kind === 'find' || kind === 'clear' ? null : t.target();
    // (Holding a place, only for boards that want him.)
    if (!next || (kind === 'hold' && t.busy && next.x === at[0]![0] && next.y === at[0]![1])) return;
    this.mark.visible = true;
    if (kind === 'carry' && t.held < 0) top = 1.1;
    this.mark.position.set(next.x - W / 2, top + this.floor(-next.y) + Math.sin(this.time * 2.6) * 0.08, -next.y);
    this.mark.rotation.y = this.time * 1.4;
  }

  private lure(W: number): void {
    const l = this.world.tasks.lure;
    if (l.t <= 0 || l.range <= 0) return;
    const u = (this.wave.material as THREE.ShaderMaterial).uniforms;
    const r = 12;
    this.wave.visible = true;
    this.wave.scale.set(r * 2, 1, r * 2);
    this.wave.position.set(l.x - W / 2, 0.04 + this.floor(-l.y), -l.y);
    u.uSize!.value = r;
    u.uR!.value = r;
    u.uTime!.value = this.time;
    u.uA!.value = Math.min(1, l.t);
  }

  /** What lies about waiting to be carried, and what has been brought. */
  private carried(W: number): void {
    const t = this.world.tasks;
    const s = t.step;
    if (this.loadsFor !== t.i) {
      // (What was delivered stays where it was put down.)
      if (s?.kind === 'carry') {
        const def = taskProp(s.prop);
        const kept = this.loads.splice(0).map((m) => m);
        this.done.push(...kept);
        for (let n = 0; n < t.lies.length; n++) {
          const m = new THREE.Mesh(def.still, this.mat);
          m.castShadow = m.receiveShadow = true;
          m.rotation.y = n * 1.9 + 0.4;
          this.root.add(m);
          this.loads.push(m);
        }
      }
      this.loadsFor = t.i;
      if (t.i === 0) this.done.splice(0).forEach((m) => this.root.remove(m));
    }
    if (s?.kind !== 'carry') return;
    this.loads.forEach((m, n) => {
      const l = t.lies[n];
      m.visible = !!l && n !== t.held;
      if (!l) return;
      const sits = l.out ? null : s.sits?.[n];
      if (sits) {
        m.position.set(sits[0] - W / 2, sits[2], -sits[1]);
        m.rotation.y = Math.PI / 2;
        return;
      }
      m.rotation.y = n * 1.9 + 0.4;
      const a = n * 2.1;
      const off = l.home ? 0.5 : 0;
      m.position.set(l.x - W / 2 + Math.cos(a) * off, this.floor(-l.y), -l.y + Math.abs(Math.sin(a)) * off);
    });
  }
  private readonly done: THREE.Mesh[] = [];

  private walker(dt: number, W: number, blobs: BlobLayer | null, shadows: boolean): void {
    const p = this.world.tasks.person;
    if (!p) {
      if (this.person) this.person.root.visible = false;
      return;
    }
    const is = `${p.who.name}|${p.who.look}`;
    if (!this.person || this.personIs !== is) {
      if (this.person) {
        this.person.root.removeFromParent();
        this.person.dispose();
      }
      this.person = new Figure({ ...(namedLook(p.who.name) ?? KINDS[p.who.look]), rightArm: true }, this.mat, this.glow);
      this.personIs = is;
      this.root.add(this.person.root);
      Object.assign(this.gait, { phase: 0, stride: 0, crouch: 0, turn: 0, face: p.brain.heading });
    }
    const f = this.person;
    const g = this.gait;
    const b = p.brain;
    f.root.visible = true;
    let d = b.heading - g.face;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const turn = d * Math.min(1, dt * 7);
    g.face += turn;
    g.turn += ((dt > 0 ? turn / dt : 0) - g.turn) * Math.min(1, dt * 8);
    g.stride += (Math.min(1, b.speed / 3) - g.stride) * Math.min(1, dt * 8);
    g.phase += b.speed * dt * 2.5;
    g.crouch = approach(g.crouch, p.state === 'afraid' ? 1 : 0, dt * 4);
    f.root.position.set(b.x - W / 2, this.floor(-b.y), -b.y);
    f.root.rotation.y = Math.atan2(Math.cos(g.face), -Math.sin(g.face));
    f.pose({ phase: g.phase, stride: g.stride, time: this.time, lean: 0.05 + g.crouch * 0.5, turn: g.turn, fidget: p.state === 'waiting' ? 0.6 : 0, run: THREE.MathUtils.clamp((b.speed - 3) / 1.6, 0, 1) });
    if (g.crouch > 0.01) {
      const k = ease(g.crouch);
      f.hips.position.y -= 0.3 * k;
      for (const [leg, shin, foot] of [[f.legL, f.shinL, f.footL], [f.legR, f.shinR, f.footR]] as const) {
        leg.rotation.x += (-1.15 - leg.rotation.x) * k;
        shin.rotation.x += (1.75 - shin.rotation.x) * k;
        foot.rotation.x += (-0.6 - foot.rotation.x) * k;
      }
      for (const q of [-1, 1]) f.hand(q < 0 ? 'L' : 'R', huddleHand(q, f.trunk), k, [0.4, 0.6, 0.65]);
    }
    f.unsnap(dt);
    blobs?.add(f.root.position.x, 0.03 + f.root.position.y, f.root.position.z, 0.8, 0.7, blobStrength(shadows), f.root.rotation.y);
  }
}

/**
 * With the lights out: what is left of the moonlight, and the torch's own light coming back off
 * the walls, so that it is dark enough to need the torch but Raj and what is near him still read.
 */
const DIM = 0.7;
const BOUNCE = 1.9;
/** Planks to an opening, one of them (a metre long, to be stretched), and the order they go up in. */
const PLANKS = 6;
const ORDER = [3, 1, 0, 2, 4, 5];
const PLANK = (() => {
  const b = new GeoBuilder();
  b.surface = Surf.Wood;
  b.box(1, 0.19, 0.035, 0, 0, 0, '#8a6540');
  b.surface = Surf.Metal;
  for (const s of [-1, 1]) for (const y of [-0.05, 0.05]) b.box(0.012, 0.018, 0.01, s * 0.46, y, 0.02, '#3a3e44');
  return b.build();
})();
const CABLE = new THREE.MeshBasicMaterial({ color: '#868c92' });
const LAMP = new THREE.SphereGeometry(0.035, 10, 8);
/** A petal: a small oval, cupped. */
const PETAL = (() => {
  const g = new THREE.CircleGeometry(0.034, 7).scale(1.35, 0.85, 1).rotateX(-Math.PI / 2);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setY(i, (p.getX(i) ** 2 + p.getZ(i) ** 2) * 9);
  g.computeVertexNormals();
  return g;
})();
/** A flame on a wick, its foot at the wick. */
const FLAME = new THREE.SphereGeometry(1, 10, 10).scale(0.011, 0.028, 0.011).translate(0, 0.022, 0);
const PRINT = (() => {
  const g = new THREE.CircleGeometry(0.055, 10).rotateX(-Math.PI / 2);
  g.scale(1.7, 1, 0.8);
  return g;
})();
const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const HANDLE = new THREE.Vector3();
const REST = new THREE.Vector3();
const SHOULDER = new THREE.Vector3();
const ease = (k: number): number => THREE.MathUtils.smoothstep(k, 0, 1);
const approach = (from: number, to: number, step: number): number => (from < to ? Math.min(to, from + step) : Math.max(to, from - step));
