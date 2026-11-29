import * as THREE from 'three';

const LEAVES = 36;
const BIRDS = 7;
const DOGS = 3;
const PIGEONS = 6;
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

const LEAF_COLOURS = ['#4f8f3a', '#7aa63a', '#c79a2e', '#a8622a'];
/** Grey ash, a charred scrap and pale paper. */
const ASH_COLOURS = ['#7a7672', '#3a3836', '#d8d2c4', '#a8a29a'];

/** A stray dog: body, head, tail and four legs, in a sandy coat. */
function strayDog(coat: string): { g: THREE.Group; legs: THREE.Mesh[]; tail: THREE.Mesh; head: THREE.Mesh } {
  const mat = new THREE.MeshLambertMaterial({ color: coat, flatShading: true });
  const dark = new THREE.MeshLambertMaterial({ color: new THREE.Color(coat).multiplyScalar(0.6), flatShading: true });
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.28, 0.72), mat);
  body.position.y = 0.42;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.3), mat);
  head.position.set(0, 0.6, -0.44);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 0.14), dark);
  snout.position.set(0, -0.05, -0.2);
  head.add(snout);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.04), dark);
    ear.position.set(s * 0.08, 0.14, 0.02);
    ear.rotation.z = s * -0.3;
    head.add(ear);
  }
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.3), mat);
  tail.geometry.translate(0, 0, 0.15);
  tail.position.set(0, 0.52, 0.34);
  const legs: THREE.Mesh[] = [];
  for (const [x, z] of [[-0.1, -0.26], [0.1, -0.26], [-0.1, 0.26], [0.1, 0.26]] as const) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.3, 0.07), dark);
    leg.geometry.translate(0, -0.15, 0);
    leg.position.set(x, 0.3, z);
    legs.push(leg);
  }
  g.add(body, head, tail, ...legs);
  g.traverse((o) => ((o as THREE.Mesh).castShadow = true));
  return { g, legs, tail, head };
}

/**
 * Life in the air: leaves drifting down in the breeze and a small flock of birds
 * crossing the sky now and then. Cheap: a few dozen tiny meshes, reused.
 */
export class Ambient {
  private readonly leaves: THREE.Mesh[] = [];
  private readonly leafVel: THREE.Vector3[] = [];
  private readonly leafSpin: number[] = [];
  private readonly flock = new THREE.Group();
  private readonly birds: Array<{ body: THREE.Group; l: THREE.Mesh; r: THREE.Mesh; phase: number }> = [];
  private flockT = 0;
  private nextFlock = 3;
  private flockDir = 1;
  private leafCount = LEAVES;
  private time = 0;
  /** Street life on the footpath: stray dogs trotting or napping, pigeons that scatter as you pass. */
  private readonly dogs: Array<{ g: THREE.Group; legs: THREE.Mesh[]; tail: THREE.Mesh; head: THREE.Mesh; speed: number; nap: boolean; phase: number }> = [];
  private readonly pigeons: Array<{ g: THREE.Group; l: THREE.Mesh; r: THREE.Mesh; vy: number; vx: number; flying: boolean; phase: number }> = [];
  private strays = true;
  private pigeonsOn = true;

  private readonly puffs: Array<{ s: THREE.Sprite; life: number; max: number; vx: number; vy: number }> = [];
  private readonly vents: Array<{ x: number; z: number; t: number }> = [{ x: 0, z: 1e9, t: 0 }, { x: 0, z: 1e9, t: 0 }];
  private steam: SteamKind = 'none';
  private puffNext = 0;

  constructor(scene: THREE.Scene) {
    const puffTex = puffTexture();
    for (let i = 0; i < PUFFS; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0 }));
      s.visible = false;
      scene.add(s);
      this.puffs.push({ s, life: 0, max: 1, vx: 0, vy: 0 });
    }
    const leafGeo = new THREE.PlaneGeometry(0.22, 0.14);
    const leafMats = LEAF_COLOURS.map((c) => new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide }));
    this.leafMats = leafMats;
    for (let i = 0; i < LEAVES; i++) {
      const m = new THREE.Mesh(leafGeo, leafMats[i % leafMats.length]);
      m.visible = false;
      scene.add(m);
      this.leaves.push(m);
      this.leafVel.push(new THREE.Vector3());
      this.leafSpin.push(0);
    }

    // Birds: a small body and two wings that flap.
    const bodyGeo = new THREE.BoxGeometry(0.16, 0.12, 0.42);
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, -0.14, 0.62, 0, 0.06, 0, 0, 0.16]), 3));
    wingGeo.computeVertexNormals();
    const birdMat = new THREE.MeshLambertMaterial({ color: '#2a2a2e', side: THREE.DoubleSide });
    for (let i = 0; i < BIRDS; i++) {
      const body = new THREE.Group();
      body.add(new THREE.Mesh(bodyGeo, birdMat));
      const l = new THREE.Mesh(wingGeo, birdMat);
      const r = new THREE.Mesh(wingGeo, birdMat);
      r.scale.x = -1;
      body.add(l, r);
      this.flock.add(body);
      this.birds.push({ body, l, r, phase: Math.random() * 6 });
    }
    this.flock.visible = false;
    scene.add(this.flock);

    const coats = ['#c8a070', '#8a6a4a', '#e0d2b8'];
    for (let i = 0; i < DOGS; i++) {
      const d = strayDog(coats[i % coats.length]!);
      d.g.visible = false;
      scene.add(d.g);
      this.dogs.push({ ...d, speed: 0, nap: false, phase: Math.random() * 6 });
    }
    const pigeonMat = new THREE.MeshLambertMaterial({ color: '#7a8088', flatShading: true });
    const neckMat = new THREE.MeshLambertMaterial({ color: '#4a6a6a', flatShading: true });
    const pBody = new THREE.BoxGeometry(0.12, 0.11, 0.22);
    const pHead = new THREE.BoxGeometry(0.08, 0.08, 0.08);
    const pWing = new THREE.BoxGeometry(0.2, 0.02, 0.12);
    pWing.translate(0.1, 0, 0);
    for (let i = 0; i < PIGEONS; i++) {
      const g = new THREE.Group();
      const b = new THREE.Mesh(pBody, pigeonMat);
      b.position.y = 0.1;
      const h = new THREE.Mesh(pHead, neckMat);
      h.position.set(0, 0.18, -0.1);
      const l = new THREE.Mesh(pWing, pigeonMat);
      const r = new THREE.Mesh(pWing, pigeonMat);
      l.position.set(0.05, 0.13, 0);
      r.position.set(-0.05, 0.13, 0);
      r.scale.x = -1;
      g.add(b, h, l, r);
      g.visible = false;
      scene.add(g);
      this.pigeons.push({ g, l, r, vy: 0, vx: 0, flying: false, phase: Math.random() * 6 });
    }
  }

  /** Stray dogs on Indian streets; pigeons everywhere except in heavy rain. */
  setStreetLife(strays: boolean, pigeons: boolean): void {
    this.strays = strays;
    this.pigeonsOn = pigeons;
    for (const d of this.dogs) d.g.visible = false;
    for (const p of this.pigeons) p.g.visible = false;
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

  private updateStreet(dt: number, cz: number, roadHalf: number): void {
    const foot = roadHalf + 1.1;
    for (const d of this.dogs) {
      if (!this.strays) break;
      if (!d.g.visible || d.g.position.z > cz + 16) {
        // A new dog somewhere up the footpath, napping or trotting along it.
        const side = Math.random() < 0.5 ? -1 : 1;
        d.nap = Math.random() < 0.4;
        d.speed = d.nap ? 0 : (Math.random() < 0.5 ? -1 : 1) * (0.8 + Math.random() * 0.6);
        d.g.position.set(side * (foot + Math.random() * 0.8), 0, cz - 30 - Math.random() * 40);
        d.g.rotation.y = d.nap ? side * 1.4 : d.speed < 0 ? 0 : Math.PI;
        d.g.visible = true;
      }
      d.phase += dt * (d.nap ? 1 : 9);
      if (d.nap) {
        // Curled on the footpath, the tail thumping now and then.
        d.g.scale.set(1, 0.6, 0.85);
        d.g.position.y = -0.12;
        d.head.rotation.x = 0.5;
        for (const l of d.legs) l.rotation.x = 1.4;
        d.tail.rotation.y = Math.sin(d.phase * 3) * 0.3 * Math.max(0, Math.sin(d.phase * 0.4));
      } else {
        d.g.scale.set(1, 1, 1);
        d.g.position.y = Math.abs(Math.sin(d.phase)) * 0.03;
        d.g.position.z += d.speed * dt;
        d.head.rotation.x = Math.sin(d.phase * 0.5) * 0.08;
        d.legs.forEach((l, i) => (l.rotation.x = Math.sin(d.phase + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI : 0)) * 0.5));
        d.tail.rotation.y = Math.sin(d.phase * 1.6) * 0.5;
        d.tail.rotation.x = -0.5;
      }
    }
    if (!this.pigeonsOn) return;
    let flock = this.pigeons[0]!;
    if (!flock.g.visible || flock.g.position.z > cz + 16 || flock.g.position.y > 9) {
      // A little group pecking at the kerb ahead.
      const side = Math.random() < 0.5 ? -1 : 1;
      const z = cz - 28 - Math.random() * 30;
      const x = side * (roadHalf + 0.6);
      this.pigeons.forEach((p, i) => {
        p.g.position.set(x + side * Math.random() * 1.4, 0, z + (i - PIGEONS / 2) * 0.35 + Math.random() * 0.2);
        p.g.rotation.y = Math.random() * 6;
        p.flying = false;
        p.vx = side * (1.5 + Math.random());
        p.vy = 2.5 + Math.random() * 1.5;
        p.g.visible = true;
      });
      flock = this.pigeons[0]!;
    }
    for (const p of this.pigeons) {
      p.phase += dt;
      // Scatter when the traffic gets close.
      if (!p.flying && p.g.position.z > cz - 9) p.flying = true;
      if (p.flying) {
        p.g.position.x += p.vx * dt;
        p.g.position.y += p.vy * dt;
        p.g.position.z -= 1.2 * dt;
        const a = Math.sin(p.phase * 26) * 0.9;
        p.l.rotation.z = a;
        p.r.rotation.z = -a;
      } else {
        // Peck, peck, a little hop.
        p.g.children[1]!.position.y = 0.18 - Math.max(0, Math.sin(p.phase * 5)) * 0.08;
        p.l.rotation.z = p.r.rotation.z = 0;
        if (Math.sin(p.phase * 1.3) > 0.97) p.g.rotation.y += dt * 4;
      }
    }
  }

  private leafMats: THREE.MeshLambertMaterial[] = [];

  /**
   * Story roads: ash and scraps of paper drift on the wind instead of leaves, and there are
   * more of them. Call after configure().
   */
  setAsh(on: boolean): void {
    this.leafMats.forEach((m, i) => m.color.set(on ? ASH_COLOURS[i % ASH_COLOURS.length]! : LEAF_COLOURS[i % LEAF_COLOURS.length]!));
    if (on) this.leafCount = Math.min(LEAVES, this.leafCount + 10);
  }

  /** Night maps have fewer leaves and the birds have gone to roost. */
  configure(night: boolean, rain: boolean): void {
    this.leafCount = rain ? 12 : night ? 16 : LEAVES;
    this.nextFlock = night ? Infinity : 2 + Math.random() * 4;
    this.flock.visible = false;
    for (let i = 0; i < LEAVES; i++) this.leaves[i]!.visible = false;
  }

  /** cx, cz: where the camera looks (world units). roadHalf: half the road width. */
  update(dt: number, cx: number, cz: number, roadHalf: number): void {
    this.time += dt;
    this.updateStreet(dt, cz, roadHalf);
    this.updateSteam(dt, cx, cz, roadHalf);
    const wind = 0.9 + 0.5 * Math.sin(this.time * 0.35);
    for (let i = 0; i < this.leafCount; i++) {
      const m = this.leaves[i]!;
      const v = this.leafVel[i]!;
      if (!m.visible || m.position.y < 0.05 || Math.abs(m.position.z - cz) > 34) {
        // Let go from a tree on either side of the road, somewhere ahead of the camera.
        const side = Math.random() < 0.5 ? -1 : 1;
        m.position.set(cx + side * (roadHalf + 2 + Math.random() * 3), 3.5 + Math.random() * 3.5, cz - 6 - Math.random() * 28);
        v.set(-side * (0.3 + Math.random() * 0.8), -(0.5 + Math.random() * 0.5), (Math.random() - 0.5) * 0.6);
        this.leafSpin[i] = (Math.random() - 0.5) * 6;
        m.visible = true;
      }
      const flutter = Math.sin(this.time * 3 + i) * 0.6;
      m.position.x += (v.x * wind + flutter * 0.3) * dt;
      m.position.y += (v.y + Math.cos(this.time * 4 + i) * 0.25) * dt;
      m.position.z += v.z * dt;
      m.rotation.x += this.leafSpin[i]! * dt;
      m.rotation.y += this.leafSpin[i]! * 0.7 * dt;
    }

    // A flock crosses high above the road every so often.
    if (!this.flock.visible) {
      this.nextFlock -= dt;
      if (this.nextFlock <= 0) {
        this.flock.visible = true;
        this.flockT = 0;
        this.flockDir = Math.random() < 0.5 ? -1 : 1;
        this.flock.position.set(cx - this.flockDir * 30, 13 + Math.random() * 4, cz - 4 - Math.random() * 18);
        this.flock.rotation.y = this.flockDir > 0 ? -Math.PI / 2 + 0.3 : Math.PI / 2 - 0.3;
        this.birds.forEach((b, i) => b.body.position.set((i % 3) * 0.9 - 0.9 + Math.random() * 0.4, Math.random() * 0.8, -Math.floor(i / 2) * 1.1 + (i % 2) * 0.5));
      }
      return;
    }
    this.flockT += dt;
    this.flock.position.x += this.flockDir * 7.5 * dt;
    this.flock.position.z -= 1.5 * dt;
    for (const b of this.birds) {
      const a = Math.sin(this.time * 11 + b.phase) * 0.7;
      b.l.rotation.z = a;
      b.r.rotation.z = -a;
      b.body.position.y += Math.sin(this.time * 2 + b.phase) * 0.15 * dt;
    }
    if (this.flockT > 9) {
      this.flock.visible = false;
      this.nextFlock = 8 + Math.random() * 10;
    }
  }
}
