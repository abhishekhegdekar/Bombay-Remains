import * as THREE from 'three';
import type { FootWorld, Zombie } from '../systems/foot';
import { DRUM, EYES } from '../systems/hunt';
import { glowTexture } from './boarding';
import { FireLayer } from './fire';
import { GeoBuilder } from './geo';
import type { Figure } from './rig';

/**
 * What the hunt on foot looks like (systems/hunt.ts): the marks over their heads, the stone in the
 * air and where it would land, petrol drums, what is told on the ground before a rush or round a
 * guard, and how the ones with a way of their own hold themselves.
 */

/** Signs on the ground: a ring (or part of one), and the track one of them is about to run down. One small shader for both. */
const GROUND_VERT = /* glsl */ `
varying vec2 vP;
void main() {
  vP = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const RING_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha, uR, uWide, uArc, uFill;
varying vec2 vP;
void main() {
  float r = length(vP);
  float ring = 1.0 - smoothstep(0.0, uWide, abs(r - uR));
  float fill = uFill * smoothstep(uR * 0.2, uR, r) * step(r, uR);
  float off = abs(atan(vP.x, -vP.y));
  float arc = uArc > 3.1 ? 1.0 : 1.0 - smoothstep(uArc - 0.25, uArc + 0.05, off);
  float a = max(ring, fill) * arc * uAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor, a);
}
`;
const TRACK_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha, uLong, uHalf, uTime;
varying vec2 vP;
void main() {
  float x = abs(vP.x) / uHalf;
  float z = -vP.y;
  if (x > 1.0 || z < 0.0 || z > uLong) discard;
  float edge = smoothstep(0.78, 0.9, x) * (1.0 - smoothstep(0.94, 1.0, x));
  // Arrowheads running along it, the way it is about to go.
  float v = fract((z - x * uHalf * 0.8 - uTime * 6.0) / 1.5);
  float head = smoothstep(0.5, 0.56, v) * (1.0 - smoothstep(0.86, 0.94, v)) * (1.0 - smoothstep(0.55, 0.8, x));
  float a = (edge * 0.8 + head * 0.75 + 0.14) * smoothstep(0.0, 0.7, z) * (1.0 - smoothstep(uLong * 0.6, uLong, z)) * uAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor, a);
}
`;

type Uniforms = Record<string, { value: unknown }>;

const ground = (frag: string, uniforms: Uniforms): THREE.ShaderMaterial => new THREE.ShaderMaterial({ vertexShader: GROUND_VERT, fragmentShader: frag, uniforms, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

class Ring {
  readonly mesh: THREE.Mesh;
  readonly u = { uColor: { value: new THREE.Color() }, uAlpha: { value: 0 }, uR: { value: 1 }, uWide: { value: 0.1 }, uArc: { value: 4 }, uFill: { value: 0 } };
  constructor(scene: THREE.Scene, plane: THREE.BufferGeometry, colour: string, wide: number, fill = 0, arc = 4) {
    this.u.uColor.value.set(colour);
    this.u.uWide.value = wide;
    this.u.uFill.value = fill;
    this.u.uArc.value = arc;
    this.mesh = new THREE.Mesh(plane, ground(RING_FRAG, this.u));
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  put(x: number, z: number, r: number, alpha: number, turn = 0): void {
    const m = this.mesh;
    m.visible = alpha > 0.01;
    if (!m.visible) return;
    m.position.set(x, 0.045, z);
    m.rotation.y = turn;
    // The plane is one metre to a side: big enough for the ring and its own softness.
    const s = r + this.u.uWide.value + 0.05;
    m.scale.set(1, 1, 1);
    m.geometry = sized(s);
    this.u.uR.value = r;
    this.u.uAlpha.value = alpha;
  }
}

/** Ground planes of a few sizes, shared: a ring needs only as much of the screen as it covers. */
const PLANES: Array<[number, THREE.PlaneGeometry]> = [];
function sized(half: number): THREE.PlaneGeometry {
  if (!PLANES.length) for (const h of [0.8, 1.6, 3, 5, 9, 15]) PLANES.push([h, new THREE.PlaneGeometry(h * 2, h * 2).rotateX(-Math.PI / 2)]);
  return (PLANES.find(([h]) => h >= half) ?? PLANES[PLANES.length - 1]!)[1];
}

/** A mark drawn on a small canvas: a question, or an alarm. */
function markTexture(text: string, colour: string): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.font = '900 54px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 11;
  g.strokeStyle = 'rgba(16, 12, 18, 0.85)';
  g.strokeText(text, 32, 35);
  g.fillStyle = colour;
  g.fillText(text, 32, 35);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const MARKS = 10;
/** How long the alarm stands over one that has just found him. */
const ALARM = 0.95;

/** A steel drum of petrol: red, two ribs, a cap, and a yellow diamond to say what it is. */
function petrolDrum(b: GeoBuilder): void {
  const red = '#b3261c';
  const wear = '#7c2018';
  b.add(new THREE.CylinderGeometry(0.285, 0.285, 0.86, 20), red, 0, 0.43, 0);
  for (const y of [0.03, 0.31, 0.57, 0.85]) b.add(new THREE.CylinderGeometry(0.3, 0.3, 0.035, 20), wear, 0, y, 0);
  b.add(new THREE.CylinderGeometry(0.262, 0.262, 0.012, 20), '#8d2219', 0, 0.862, 0);
  b.add(new THREE.CylinderGeometry(0.04, 0.045, 0.045, 10), '#c9c4b8', 0.13, 0.885, 0.05);
  b.add(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 8), '#8f8a80', -0.12, 0.88, -0.08);
  for (const a of [0.5, 0.5 + Math.PI]) {
    const x = Math.sin(a);
    const z = Math.cos(a);
    b.box(0.17, 0.17, 0.01, x * 0.283, 0.44, z * 0.283, '#e9b71e', 0, a, Math.PI / 4);
    b.box(0.035, 0.085, 0.012, x * 0.287, 0.445, z * 0.287, '#1d1a18', 0, a, 0);
    b.box(0.09, 0.02, 0.012, x * 0.287, 0.395, z * 0.287, '#1d1a18', 0, a, 0);
  }
}

/** A stone from the roadside. */
function stone(b: GeoBuilder): void {
  b.ellipsoid(0.07, 0.05, 0.06, 0, 0, 0, '#8d877c', 6);
}

/** How somebody holds himself while he does what sets him apart; on top of the walk. */
export function actPose(f: Figure, z: Zombie, time: number, seed: number): void {
  const t = time + seed;
  if (z.act === 'dazed') {
    // It has knocked itself silly: knees giving, head going round, arms hanging.
    f.torso.rotation.x += 0.42 + Math.sin(t * 2.3) * 0.08;
    f.torso.rotation.z += Math.sin(t * 2.9) * 0.16;
    f.head.rotation.x += 0.35 + Math.cos(t * 3.4) * 0.22;
    f.head.rotation.z += Math.sin(t * 3.4) * 0.3;
    f.hips.position.y -= 0.09;
    f.legL.rotation.x -= 0.3;
    f.legR.rotation.x -= 0.26;
    f.shinL.rotation.x += 0.55;
    f.shinR.rotation.x += 0.5;
    f.footL.rotation.x -= 0.25;
    f.footR.rotation.x -= 0.24;
    f.armL.rotation.set(0.05 + Math.sin(t * 2.3) * 0.14, 0, 0.14);
    f.armR.rotation.set(-0.05 - Math.sin(t * 2.3) * 0.14, 0, -0.14);
    f.foreL.rotation.set(-0.2, 0, 0);
    f.foreR.rotation.set(-0.2, 0, 0);
    return;
  }
  if (z.way === 'bull') {
    if (z.act === 'wind') {
      // Head down, shoulders behind it, one foot raking the ground.
      const rake = Math.sin(t * 13);
      f.torso.rotation.x += 0.5;
      f.head.rotation.x -= 0.35;
      f.hips.position.y -= 0.12;
      f.legL.rotation.x = -0.75;
      f.shinL.rotation.x = 0.95;
      f.legR.rotation.x = 0.35 + rake * 0.3;
      f.shinR.rotation.x = 0.65 + rake * 0.2;
      f.armL.rotation.set(0.75, 0, 0.3);
      f.armR.rotation.set(0.75, 0, -0.3);
      f.foreL.rotation.set(-1.1, 0, 0);
      f.foreR.rotation.set(-1.1, 0, 0);
    } else if (z.act === 'run') {
      f.torso.rotation.x += 0.55;
      f.head.rotation.x -= 0.4;
      f.hips.position.y -= 0.06;
      f.armL.rotation.set(-1.15 + Math.sin(t * 20) * 0.12, 0, -0.32);
      f.armR.rotation.set(-1.15 - Math.sin(t * 20) * 0.12, 0, 0.32);
      f.foreL.rotation.set(-1.35, 0, 0);
      f.foreR.rotation.set(-1.35, 0, 0);
    } else if (z.act === 'open') f.torso.rotation.x += 0.35;
    return;
  }
  if (z.way === 'guard') {
    if (z.act === 'open') {
      // Overreached: bent over what it struck at, both arms down.
      f.torso.rotation.x += 0.62 + Math.sin(t * 4) * 0.05;
      f.armL.rotation.set(-0.35, 0, 0.12);
      f.armR.rotation.set(-0.3, 0, -0.12);
      f.foreL.rotation.set(-0.25, 0, 0);
      f.foreR.rotation.set(-0.2, 0, 0);
      return;
    }
    if (z.lunge > 0 || z.stagger > 0) return;
    // Both forearms up before its face, and it looks over them.
    f.armL.rotation.set(-1.2, 0, 0.42);
    f.armR.rotation.set(-1.12, 0, -0.42);
    f.foreL.rotation.set(-1.5, 0, 0);
    f.foreR.rotation.set(-1.42, 0, 0);
    f.torso.rotation.x += 0.05;
    f.head.rotation.x += 0.16;
    return;
  }
  if (z.way === 'ears') {
    if (z.act === 'listen') {
      // Quite still, the head cocked, a hand behind the ear; now and then the other way.
      const side = Math.sin(t * 0.9) > 0 ? 1 : -1;
      f.torso.rotation.x -= 0.12;
      f.head.rotation.set(0.05, side * 0.5, side * 0.34);
      const arm = side > 0 ? f.armL : f.armR;
      const fore = side > 0 ? f.foreL : f.foreR;
      arm.rotation.set(-1.0, 0, side * 0.75);
      fore.rotation.set(-2.2, 0, 0);
    } else if (z.act === 'flail') {
      // Both arms, one after the other, at whatever is there.
      const k = Math.sin(t * 15);
      f.torso.rotation.y += k * 0.6;
      f.torso.rotation.x += 0.25;
      f.armL.rotation.set(-1.45 - k * 0.5, 0, 0.5 + k * 0.6);
      f.armR.rotation.set(-1.45 + k * 0.5, 0, -0.5 + k * 0.6);
      f.foreL.rotation.set(-0.25, 0, 0);
      f.foreR.rotation.set(-0.25, 0, 0);
    } else if (z.act === 'rush') {
      f.torso.rotation.x += 0.3;
      f.head.rotation.x -= 0.2;
    }
    return;
  }
  if (z.way === 'crier' && z.act === 'wind') {
    // Chest out, head back, arms flung behind it: it fills itself with air, and shakes.
    const k = Math.min(1, 1.15 - Math.max(0, z.actT ?? 0));
    f.torso.rotation.x = -0.28 * k;
    f.head.rotation.set(-0.75 * k, 0, Math.sin(t * 31) * 0.05 * k);
    f.armL.rotation.set(0.55 * k, 0, 0.75 * k);
    f.armR.rotation.set(0.55 * k, 0, -0.75 * k);
    f.foreL.rotation.set(-0.5, 0, 0);
    f.foreR.rotation.set(-0.5, 0, 0);
  }
}

/** Bends Raj's knees and back so that he goes low. `k`: how far down he is, 0..1. */
export function crouch(f: Figure, k: number, stride: number, phase: number): void {
  if (k < 0.01) return;
  // The feet stay under him: a thigh that comes forward by so much needs the shin back by twice that.
  const a = 0.86 * k;
  const step = Math.sin(phase) * 0.3 * stride * k;
  f.hips.position.y -= 0.3 * k;
  f.legL.rotation.x = f.legL.rotation.x * (1 - 0.65 * k) - a + step * 0.5;
  f.legR.rotation.x = f.legR.rotation.x * (1 - 0.65 * k) - a - step * 0.5;
  f.shinL.rotation.x = f.shinL.rotation.x * (1 - 0.6 * k) + a * 1.95;
  f.shinR.rotation.x = f.shinR.rotation.x * (1 - 0.6 * k) + a * 1.95;
  f.footL.rotation.x -= a * 0.95;
  f.footR.rotation.x -= a * 0.95;
  f.torso.rotation.x += 0.56 * k;
  f.head.rotation.x -= 0.46 * k;
}

export class Hunt3D {
  private readonly marks: THREE.Sprite[] = [];
  private readonly ask: THREE.SpriteMaterial;
  private readonly alarm: THREE.SpriteMaterial;
  /** Of each of them: whether it was after him last frame, and how long its alarm still stands. */
  private readonly was: boolean[] = [];
  private readonly since: number[] = [];
  private readonly stone: THREE.Mesh;
  private readonly aim: Ring;
  private readonly ripple: Ring;
  private readonly heard: Ring;
  private readonly guard: Ring;
  private readonly cry: Ring;
  private readonly track: THREE.Mesh;
  private readonly trackU = { uColor: { value: new THREE.Color('#ff5a2c') }, uAlpha: { value: 0 }, uLong: { value: 9 }, uHalf: { value: 0.95 }, uTime: { value: 0 } };
  private readonly stars: THREE.InstancedMesh;
  private readonly drumGeo: THREE.BufferGeometry;
  private readonly drums: THREE.Mesh[] = [];
  private readonly fire = new FireLayer();
  /** The burst itself, and the light it throws on the ground while it burns down. */
  private readonly flash: THREE.Sprite;
  private readonly flashMat: THREE.SpriteMaterial;
  private readonly pool: THREE.Mesh;
  private readonly poolMat: THREE.MeshBasicMaterial;
  private readonly scorch: THREE.Mesh[] = [];
  /** Bursts still burning down: where, and how long ago. */
  private readonly bursts: Array<{ x: number; z: number; t: number }> = [];
  private rippleT = 9;
  private cryT = 9;
  private heardR = 0;
  private readonly spot = { x: 0, y: 0 };
  private readonly m4 = new THREE.Matrix4();
  private lowK = 0;

  constructor(private readonly scene: THREE.Scene, private readonly world: FootWorld, private readonly mat: THREE.Material) {
    const plane = sized(1);
    this.ask = new THREE.SpriteMaterial({ map: markTexture('?', '#ffd24a'), transparent: true, depthTest: false, depthWrite: false, fog: false });
    this.alarm = new THREE.SpriteMaterial({ map: markTexture('!', '#ff5236'), transparent: true, depthTest: false, depthWrite: false, fog: false });
    for (let i = 0; i < MARKS; i++) {
      const s = new THREE.Sprite(this.ask);
      s.visible = false;
      s.renderOrder = 9;
      scene.add(s);
      this.marks.push(s);
    }
    const b = new GeoBuilder();
    stone(b);
    this.stone = new THREE.Mesh(b.build(), mat);
    this.stone.visible = false;
    this.aim = new Ring(scene, plane, '#ffe2a0', 0.07, 0.12);
    this.ripple = new Ring(scene, plane, '#ffe2a0', 0.16);
    this.heard = new Ring(scene, plane, '#8fc8ff', 0.1, 0.05);
    this.guard = new Ring(scene, plane, '#b8c8dc', 0.13, 0.22, 1.35);
    this.cry = new Ring(scene, plane, '#ff6a4a', 0.5);
    const long = new THREE.PlaneGeometry(2, 9).rotateX(-Math.PI / 2).translate(0, 0, -4.5);
    this.track = new THREE.Mesh(long, ground(TRACK_FRAG, this.trackU));
    this.track.renderOrder = 3;
    this.track.visible = false;
    this.stars = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.055), new THREE.MeshBasicMaterial({ color: '#ffe06a' }), 8);
    this.stars.visible = false;
    this.stars.frustumCulled = false;
    const d = new GeoBuilder();
    petrolDrum(d);
    this.drumGeo = d.build();
    const flames = this.fire.build(20)!;
    // (Light added to the picture; its own alpha is left alone, since the light rays read the sky from it.)
    const glow = { map: glowTexture(), transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
    this.flashMat = new THREE.SpriteMaterial({ ...glow, color: '#ffc070' });
    this.flash = new THREE.Sprite(this.flashMat);
    this.poolMat = new THREE.MeshBasicMaterial({ ...glow, color: '#ff8a3a' });
    this.pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.poolMat);
    this.pool.renderOrder = 2;
    this.flash.renderOrder = 8;
    this.flash.visible = this.pool.visible = false;
    const disc = new THREE.CircleGeometry(1.7, 24).rotateX(-Math.PI / 2);
    const soot = new THREE.MeshBasicMaterial({ color: '#0b0908', transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Mesh(disc, soot);
      s.visible = false;
      this.scorch.push(s);
    }
    scene.add(this.stone, this.track, this.stars, flames, this.flash, this.pool, ...this.scorch);
  }

  /** A new place: its drums, and nobody has seen anybody. */
  build(ox: number): void {
    for (const m of this.drums) this.scene.remove(m);
    this.drums.length = 0;
    for (const q of this.world.pack.drums) {
      const m = new THREE.Mesh(this.drumGeo, this.mat);
      m.position.set(ox + q.x, 0, -q.y);
      m.rotation.y = q.x * 7 + q.y;
      m.castShadow = m.receiveShadow = true;
      this.scene.add(m);
      this.drums.push(m);
    }
    this.was.length = this.since.length = this.bursts.length = 0;
    for (const s of this.scorch) s.visible = false;
    for (const s of this.marks) s.visible = false;
    this.rippleT = this.cryT = 9;
    this.heardR = this.lowK = 0;
  }

  /** How far down he is, 0..1. */
  get down(): number {
    return this.lowK;
  }

  /** Where a stone came down, or one of them cried. */
  ring(kind: 'stone' | 'cry', x: number, y: number, ox: number): void {
    if (kind === 'stone') {
      this.rippleT = 0;
      this.ripple.mesh.position.set(ox + x, 0, -y);
    } else {
      this.cryT = 0;
      this.cry.mesh.position.set(ox + x, 0, -y);
    }
  }

  burst(x: number, y: number, ox: number): void {
    const n = this.bursts.length;
    this.bursts.push({ x: ox + x, z: -y, t: 0 });
    const s = this.scorch[n % this.scorch.length]!;
    s.position.set(ox + x, 0.022, -y);
    s.rotation.y = x;
    s.visible = true;
  }

  draw(dt: number, time: number, ox: number): void {
    const fw = this.world;
    const p = fw.pack;
    this.lowK += ((p.low && fw.alive && !fw.leave ? 1 : 0) - this.lowK) * Math.min(1, dt * 9);

    // Over their heads.
    let n = 0;
    let stars = 0;
    let runner: Zombie | null = null;
    let shield: Zombie | null = null;
    fw.zombies.forEach((z, i) => {
      if (!z.active || z.down > 0) {
        this.was[i] = false;
        this.since[i] = 0;
        return;
      }
      const after = !z.asleep && p.after(z);
      if (after && !this.was[i] && !z.called) this.since[i] = ALARM;
      this.was[i] = after;
      const left = (this.since[i] = Math.max(0, (this.since[i] ?? 0) - dt));
      if (z.act === 'dazed') for (let k = 0; k < 4 && stars < 8; k++) {
        const a = time * 3.2 + (k * Math.PI) / 2;
        const up = (z.type === 'brute' ? 1.94 : 1.7) + Math.sin(time * 5 + k) * 0.04;
        this.m4.makeRotationY(a).setPosition(ox + z.x + Math.cos(a) * 0.34, up, -z.y + Math.sin(a) * 0.34);
        this.stars.setMatrixAt(stars++, this.m4);
      }
      if (z.way === 'bull' && z.act === 'wind') runner = z;
      if (z.way === 'guard' && z.act !== 'open' && Math.hypot(z.x - fw.x, z.y - fw.y) < 6) shield = z;
      const doubt = z.asleep || z.way === 'ears' ? 0 : after ? ((z.search ?? 0) > 0 ? 0.75 : 0) : Math.max(z.aware ?? 0, z.hunt > 0 ? 0.55 : 0);
      const near = Math.hypot(z.x - fw.x, z.y - fw.y);
      if ((left <= 0 && doubt < 0.12) || near > 16 || n >= MARKS) return;
      const s = this.marks[n++]!;
      s.material = left > 0 ? this.alarm : this.ask;
      const pop = left > 0 ? 1 + Math.max(0, left - ALARM + 0.18) * 3 : 0.45 + doubt * 0.55 + (doubt > EYES.doubt ? Math.sin(time * 9) * 0.04 : 0);
      s.scale.setScalar(0.5 * pop * Math.max(0.8, near / 9));
      s.position.set(ox + z.x, (z.type === 'brute' ? 2.45 : z.type === 'crawler' ? 1 : 2.15) + pop * 0.12, -z.y);
    });
    for (let i = n; i < MARKS; i++) this.marks[i]!.visible = false;
    for (let i = 0; i < n; i++) this.marks[i]!.visible = true;
    this.stars.visible = stars > 0;
    this.stars.count = stars;
    if (stars) this.stars.instanceMatrix.needsUpdate = true;

    // Told on the ground.
    const bull = runner as Zombie | null;
    this.track.visible = !!bull;
    if (bull) {
      this.track.position.set(ox + bull.x, 0.05, -bull.y);
      this.track.rotation.y = bull.facing - Math.PI / 2;
      this.trackU.uTime.value = time;
      this.trackU.uAlpha.value = Math.min(1, 1.2 - (bull.actT ?? 0)) * 0.66;
    }
    const wall = shield as Zombie | null;
    this.guard.put(ox + (wall?.x ?? 0), -(wall?.y ?? 0), 0.95, wall ? 0.55 : 0, (wall?.facing ?? 0) - Math.PI / 2);
    const far = p.heard;
    this.heardR += (far - this.heardR) * Math.min(1, dt * 7);
    this.heard.put(ox + fw.x, -fw.y, Math.max(0.05, this.heardR), far > 0 ? 0.5 : 0);
    this.rippleT += dt;
    this.ripple.put(this.ripple.mesh.position.x, this.ripple.mesh.position.z, 0.3 + this.rippleT * 6, this.rippleT < 0.9 ? 0.7 * (1 - this.rippleT / 0.9) : 0);
    this.cryT += dt;
    this.cry.put(this.cry.mesh.position.x, this.cry.mesh.position.z, 0.5 + this.cryT * 13, this.cryT < 0.95 ? 0.5 * (1 - this.cryT / 0.95) : 0);

    // The stone: where it would come down, and on its way there.
    const throws = p.low && p.stones > 0 && p.air.k < 0 && fw.alive && !fw.escaped && !fw.moving;
    if (throws) p.aim(this.spot);
    this.aim.put(ox + this.spot.x, -this.spot.y, 0.34 + Math.sin(time * 4) * 0.02, throws ? 0.75 : 0);
    const a = p.air;
    this.stone.visible = a.k >= 0;
    if (a.k >= 0) {
      this.stone.position.set(ox + a.x0 + (a.x1 - a.x0) * a.k, 1.15 * (1 - a.k) + 5.2 * a.k * (1 - a.k) + 0.05, -(a.y0 + (a.y1 - a.y0) * a.k));
      this.stone.rotation.set(time * 9, time * 7, 0);
    }

    // Petrol: whole, alight, gone.
    p.drums.forEach((q, i) => {
      const m = this.drums[i];
      if (m) m.visible = q.fuse >= 0;
    });
    this.fire.update(time);
    this.fire.refill((put) => {
      for (const q of p.drums) if (q.fuse !== Infinity && q.fuse >= 0) {
        const k = 1 - q.fuse / DRUM.fuse;
        put(ox + q.x, 0.8, -q.y, 0.5 + k * 1.1);
        if (k > 0.4) put(ox + q.x + 0.15, 0.4, -q.y + 0.2, k);
      }
      for (const q of this.bursts) {
        if (q.t > 2.6) continue;
        const k = q.t < 0.18 ? q.t / 0.18 : Math.max(0, 1 - (q.t - 0.18) / 2.4);
        put(q.x, 0, q.z, 5 * k);
        for (let j = 0; j < 6; j++) {
          const r = 0.7 + (j % 3) * 0.45;
          put(q.x + Math.cos(j * 2.4) * r, 0, q.z + Math.sin(j * 2.4) * r, (3.3 - r * 1.1) * k);
        }
      }
    });
    const hot = this.bursts[this.bursts.length - 1];
    for (const q of this.bursts) q.t += dt;
    this.flash.visible = !!hot && hot.t < 0.55;
    if (hot && this.flash.visible) {
      const k = hot.t / 0.55;
      this.flash.position.set(hot.x, 1.1, hot.z);
      this.flash.scale.setScalar(4 + Math.sqrt(k) * 7);
      this.flashMat.opacity = (1 - k) ** 1.6;
    }
    this.pool.visible = !!hot && hot.t < 2.6;
    if (hot && this.pool.visible) {
      this.pool.position.set(hot.x, 0.06, hot.z);
      this.pool.scale.setScalar(11);
      this.poolMat.opacity = 0.75 * (1 - hot.t / 2.6) * (0.85 + Math.sin(time * 23) * 0.1);
    }
  }
}
