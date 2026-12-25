import * as THREE from 'three';
import { Outdoors, type Outside } from './outdoors';
import type { DogCoat } from './dogBody';
import { Dog } from './dogRig';

const DOGS = 3;
const PUFFS = 28;

/** A soft round puff for smoke and steam. */
function puffTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,0.8)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.3)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Smoke from roadside food stalls, steam from New York manholes, or neither. */
export type SteamKind = 'stall' | 'manhole' | 'none';

/** Nobody's dogs: lean, no collar, each with ears, tail and coat of its own. */
const COATS: readonly DogCoat[] = [
  { coat: '#d8b98a', light: '#f0e2c6', saddle: '#c09a68', fold: [0.55, 0.6], drop: 0.8, lean: true, stray: true },
  { coat: '#e9e2d4', light: '#f4efe4', saddle: '#d3c8b4', patch: '#3a2d24', fold: [0, 0.8], drop: 0.35, lean: true, stray: true },
  { coat: '#4a3a30', light: '#a98a68', saddle: '#2a211c', drop: 0.7, lean: true, stray: true },
];

interface Stray {
  dog: Dog;
  speed: number;
  nap: boolean;
  phase: number;
}

/**
 * The life of a road: what the wind carries down it, the birds over it, stray dogs trotting along the
 * footpath or asleep on it, pigeons at the kerb that go up as you pass, and smoke or steam.
 */
export class Ambient {
  private time = 0;
  private strays: Stray[] | null = null;
  private straysOn = false;
  private pigeonsOn = false;
  /** Where the pigeons are pecking, along the road. */
  private roost = Infinity;
  private readonly car: Array<{ x: number; z: number }> = [{ x: 0, z: 0 }];

  private readonly puffs: Array<{ s: THREE.Sprite; life: number; max: number; vx: number; vy: number }> = [];
  private readonly vents: Array<{ x: number; z: number; t: number }> = [{ x: 0, z: 1e9, t: 0 }, { x: 0, z: 1e9, t: 0 }];
  private steam: SteamKind = 'none';
  private puffNext = 0;

  /** Everything this adds to the scene, so it can all be hidden at once (indoors, in the garage). */
  readonly root = new THREE.Group();
  readonly outdoors = new Outdoors();

  constructor(world: THREE.Scene, private readonly mat: THREE.Material) {
    world.add(this.root);
    this.root.add(this.outdoors.root);
    const puffTex = puffTexture();
    for (let i = 0; i < PUFFS; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0 }));
      s.visible = false;
      this.root.add(s);
      this.puffs.push({ s, life: 0, max: 1, vx: 0, vy: 0 });
    }
  }

  /** What is in the air here. Stray dogs on Indian streets; pigeons at the kerb by day. */
  configure(place: Outside | null, look: { night: boolean; wet: boolean; strays: boolean; pigeons: boolean }): void {
    this.pigeonsOn = look.pigeons && !look.night && !look.wet && place === 'city';
    this.roost = Infinity;
    this.outdoors.set(place, { night: look.night, wet: look.wet, yard: this.pigeonsOn ? { x: 0, z: 1e4, r: 1, n: 7 } : undefined });
    this.straysOn = look.strays;
    if (look.strays && !this.strays) {
      this.strays = COATS.slice(0, DOGS).map((coat, i) => {
        const dog = new Dog(this.mat, coat);
        this.root.add(dog.root);
        return { dog, speed: 0, nap: false, phase: i * 2 };
      });
    }
    for (const d of this.strays ?? []) d.dog.root.visible = false;
  }

  /** Which kind of smoke or steam rises along this map's streets. */
  setSteam(kind: SteamKind): void {
    this.steam = kind;
    for (const v of this.vents) v.z = 1e9;
    for (const p of this.puffs) p.s.visible = false;
    const col = kind === 'manhole' ? '#eef2f6' : '#e6ddd0';
    for (const p of this.puffs) (p.s.material as THREE.SpriteMaterial).color.set(col);
  }

  private updateSteam(dt: number, cx: number, cz: number, roadHalf: number): void {
    if (this.steam === 'none') return;
    const manhole = this.steam === 'manhole';
    for (const v of this.vents) {
      if (v.z > cz + 14) {
        // A new stall or manhole somewhere up the road.
        const side = Math.random() < 0.5 ? -1 : 1;
        v.x = manhole ? cx + (Math.random() - 0.5) * roadHalf * 1.4 : cx + side * (roadHalf + 1.7);
        v.z = cz - 4 - Math.random() * 18;
        v.t = 0;
      }
    }
    this.puffNext -= dt;
    if (this.puffNext <= 0) {
      this.puffNext = manhole ? 0.09 : 0.14;
      const v = this.vents[Math.floor(Math.random() * this.vents.length)]!;
      const p = this.puffs.find((q) => !q.s.visible);
      if (p && v.z < 1e8) {
        p.s.visible = true;
        p.life = 0;
        p.max = manhole ? 1.6 : 2.2;
        p.vx = (Math.random() - 0.5) * 0.4 + 0.25;
        p.vy = manhole ? 1.6 + Math.random() * 0.6 : 0.8 + Math.random() * 0.4;
        p.s.position.set(v.x + (Math.random() - 0.5) * 0.3, manhole ? 0.15 : 1.1, v.z + (Math.random() - 0.5) * 0.3);
      }
    }
    for (const p of this.puffs) {
      if (!p.s.visible) continue;
      p.life += dt;
      const t = p.life / p.max;
      if (t >= 1) {
        p.s.visible = false;
        continue;
      }
      p.s.position.x += p.vx * dt;
      p.s.position.y += p.vy * dt * (1 - t * 0.5);
      p.s.scale.setScalar((manhole ? 0.7 : 0.6) + t * (manhole ? 2.2 : 1.8));
      (p.s.material as THREE.SpriteMaterial).opacity = Math.sin(t * Math.PI) * (manhole ? 0.26 : 0.42);
    }
  }

  private updateStreet(dt: number, cz: number, roadHalf: number, ground: (x: number, z: number) => number): void {
    if (this.straysOn) for (const d of this.strays ?? []) {
      const r = d.dog.root;
      if (!r.visible || r.position.z > cz + 16) {
        // A new dog somewhere up the footpath, asleep or trotting along it.
        const side = Math.random() < 0.5 ? -1 : 1;
        d.nap = Math.random() < 0.4;
        d.speed = d.nap ? 0 : (Math.random() < 0.5 ? -1 : 1) * (1 + Math.random() * 0.6);
        r.position.set(side * (roadHalf + 1.1 + Math.random() * 0.8), 0, cz - 30 - Math.random() * 40);
        r.rotation.y = d.nap ? side * 1.4 : d.speed < 0 ? Math.PI : 0;
        r.visible = true;
      }
      if (d.nap) d.dog.act({ time: this.time + d.phase, lie: 1, chin: 1, wag: 0.25 });
      else {
        d.phase += dt * Math.abs(d.speed) * 6.5;
        r.position.z += d.speed * dt;
        d.dog.act({ time: this.time, phase: d.phase, stride: 0.8, wag: 0.7 });
      }
      r.position.y = ground(r.position.x, r.position.z);
    }
    if (this.pigeonsOn && this.roost > cz + 14) {
      // A little group pecking at the kerb ahead.
      this.roost = cz - 34 - Math.random() * 30;
      const x = (Math.random() < 0.5 ? -1 : 1) * (roadHalf + 1.6);
      this.outdoors.birds.settle(x, this.roost, ground(x, this.roost));
    }
  }

  /** cx, cz: where the camera looks (world units). roadHalf: half the road width. `ground`: how high it is beside the road. */
  update(dt: number, camera: THREE.Camera, cx: number, cz: number, roadHalf: number, ground: (x: number, z: number) => number): void {
    this.time += dt;
    this.updateStreet(dt, cz, roadHalf, ground);
    this.updateSteam(dt, cx, cz, roadHalf);
    this.car[0]!.x = Math.sign(this.outdoors.birds.homeX) * (roadHalf + 1.6);
    this.car[0]!.z = cz - 9;
    this.outdoors.update(dt, camera, 0, this.car);
  }
}
