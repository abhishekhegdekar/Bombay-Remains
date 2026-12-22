import * as THREE from 'three';
import { GeoBuilder } from './geo';
import { HaloLayer, SkyDome } from './atmosphere';
import { Rng } from '../core/rng';
import { shrub, verge } from './flora';
import { Dog, Figure, LOOKS, type Look } from './rig';
import { SceneRide } from './sceneRide';
import { addSurfaces, Surf } from './surfaces';

/**
 * The main menu: a lay-by on the first hill road out of the city, just after the sun has gone.
 * Raj's SUV is pulled up under a gulmohar in flower; Raj, Tanvi, Lara and Sheru stand at the
 * barrier and look back at what they left. Bombay lies far below by the sea, dark towers against
 * the glow, smoke going up in columns, the Sea Link broken in the middle.
 *
 * The picture leaves room for the menu: on a wide screen everything that matters stands right of
 * the panel, on a tall one above it (the camera's view is shifted, see `step`).
 */
export class Lookout {
  private readonly lantern: THREE.PointLight;
  private readonly halos = new HaloLayer();
  private readonly dome: SkyDome;
  private readonly clock = { value: 0 };
  private readonly raj: Figure;
  private readonly tanvi: Figure;
  private readonly lara: Figure;
  private readonly dog: Dog;
  /** The low sun that throws everyone's shadow towards the camera. */
  readonly key: THREE.DirectionalLight;
  private shape = 0;

  constructor(scene: THREE.Scene, props: THREE.Material, glowMat: THREE.Material, hemi: THREE.HemisphereLight, moon: THREE.DirectionalLight, paint?: string) {
    const rng = new Rng(9107);
    scene.background = HORIZON.clone();
    scene.fog = new THREE.Fog(HORIZON, 60, 1500);
    hemi.color.set('#8d8fd0');
    hemi.groundColor.set('#6a4a44');
    hemi.intensity = 1.15;
    moon.color.set('#ffa468');
    moon.intensity = 2.3;
    moon.position.copy(SUN).multiplyScalar(80).setY(16);
    this.key = moon;
    this.dome = new SkyDome({ horizon: HORIZON, zenith: '#26305e', sun: '#ffb070', glow: 1, sunDir: SUN, night: 0.35, rays: 0.8, clouds: 0.62 });
    this.dome.haze = 0.5;
    scene.add(this.dome.mesh);

    const ground = new THREE.MeshLambertMaterial({ vertexColors: true });
    addSurfaces(ground);
    const near = new GeoBuilder();
    const glow = new GeoBuilder();
    this.hillside(near, rng);
    this.gulmohar(near, rng, 6.4, -3.4);
    const land = new THREE.Mesh(near.build(), ground);
    land.castShadow = land.receiveShadow = true;
    scene.add(land);
    this.city(scene, rng);
    this.sea(scene);
    this.smoke(scene);

    // The SUV under the tree, nose to the view, seen from its rear quarter.
    const ride = new SceneRide('rig', paint, props, { top: '#4a4f8a', low: '#ffb98a', ground: '#3a2a2a' });
    ride.lamps(0.35, 0.25);
    ride.group.position.set(3.3, 0, -0.9);
    ride.group.rotation.y = 0.62;
    scene.add(ride.group);

    // A storm lantern on the ground by the family, the warm light on this side of them.
    const lx = 0.35;
    const lz = 0.5;
    const lamp = new GeoBuilder();
    lamp.lathe([[0.001, 0.3], [0.05, 0.3], [0.07, 0.27], [0.045, 0.24]], lx, 0, lz, '#7a2a20', 1, 16);
    lamp.lathe([[0.09, 0], [0.09, 0.05], [0.06, 0.075], [0.001, 0.075]], lx, 0, lz, '#7a2a20', 1, 16);
    for (const s of [-1, 1]) lamp.tube([[lx + s * 0.08, 0.05, lz], [lx + s * 0.095, 0.17, lz], [lx + s * 0.06, 0.28, lz]], 0.007, '#8a8f96', 0.04, 6);
    const lm = new THREE.Mesh(lamp.build(), props);
    lm.castShadow = false;
    scene.add(lm);
    glow.lathe([[0.03, 0.08], [0.05, 0.13], [0.045, 0.2], [0.03, 0.235]], lx, 0, lz, '#ffd98a', 1, 14);
    this.lantern = new THREE.PointLight('#ffb060', 9, 9, 1.5);
    this.lantern.position.set(lx, 0.55, lz + 0.25);
    scene.add(this.lantern);
    this.halos.add(lx, 0.17, lz, 0.6, '#ffb050', 1);
    scene.add(new THREE.Mesh(glow.build(), glowMat));

    const person = (look: Look, x: number, z: number, yaw: number): Figure => {
      const f = new Figure({ ...look, rightArm: true }, props, glowMat);
      f.root.position.set(x, 0, z);
      f.root.rotation.y = yaw;
      scene.add(f.root);
      return f;
    };
    // Backs three-quarters to us, faces to the city.
    this.raj = person(LOOKS.raj, 0.95, -1.15, Math.PI - 0.5);
    this.lara = person(LOOKS.lara, 0.1, -1.25, Math.PI + 0.1);
    this.tanvi = person(LOOKS.tanvi, -0.5, -1.2, Math.PI + 0.35);
    this.dog = new Dog(props);
    this.dog.root.position.set(-1.35, 0, -0.75);
    this.dog.root.rotation.y = Math.PI + 0.55;
    scene.add(this.dog.root);

    this.fireflies(scene, rng);
    const hm = this.halos.build(0.9);
    if (hm) scene.add(hm);
  }

  /** The lay-by, its barrier and grass, the slope falling away, ridges on either hand. */
  private hillside(b: GeoBuilder, rng: Rng): void {
    b.surface = Surf.Asphalt;
    b.box(60, 0.04, 9, 0, -0.03, 7.6, '#4a4552');
    b.surface = Surf.Sand;
    const pad = new THREE.PlaneGeometry(60, 6.6, 60, 8);
    pad.rotateX(-Math.PI / 2);
    b.add(pad, '#8a6f5c', 0, 0, -0.1);
    b.surface = Surf.None;
    for (let x = -28; x < 28; x += 4) b.box(2, 0.008, 0.12, x, -0.004, 3.5, '#d8d0c0');

    // The edge of the hill: rounded turf going over into rock.
    b.surface = Surf.Grass;
    const edge = new THREE.PlaneGeometry(90, 26, 70, 14);
    const p = edge.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const u = (13 - p.getY(i)) / 26;
      const x = p.getX(i);
      const wob = Math.sin(x * 0.31) * 0.5 + Math.sin(x * 0.77 + 1) * 0.25;
      p.setXYZ(i, x, 0.02 + Math.min(0.2, u * 1.2) * (0.4 + wob * 0.3) - Math.pow(Math.max(0, u - 0.12), 1.35) * 34 + (u > 0.15 ? wob * u * 2.4 : 0), -3.2 - u * 22);
    }
    edge.computeVertexNormals();
    b.add(edge, '#5d7040', 0, 0, 0);
    b.surface = Surf.None;
    verge(b, rng, -9, 9, -3.4, -4.7, 210);
    verge(b, rng, -14, -4.2, -2.4, -3.6, 70);
    verge(b, rng, 4.8, 12, 1.2, -2.6, 60);
    for (const [x, z, s] of [[-6.6, -4.3, 1.1], [-9.4, -3.6, 1.4], [9.8, -3.2, 1.3], [7.8, -4.4, 0.9]] as const) shrub(b, rng, x, z, s);
    b.surface = Surf.Rock;
    for (const [x, z, r] of [[-4.9, -3.1, 0.45], [-5.6, -2.7, 0.3], [4.9, -4.3, 0.4], [10.6, 0.4, 0.7]] as const) b.rock(r, x, r * 0.3, z, '#8d7468', 0.7, x);
    b.surface = Surf.None;

    // The crash barrier: twin-ribbed rail on posts, bent open where something went through.
    const rail = (x0: number, x1: number): void => {
      for (const [y, r] of [[0.74, 0.045], [0.64, 0.028], [0.54, 0.045]] as const) b.tube([[x0, y, -2.72], [(x0 + x1) / 2, y, -2.72], [x1, y, -2.72]], r, '#a9a7ad', 0.05, 8);
      for (let x = x0 + 0.3; x <= x1; x += 2.1) {
        b.rbox(0.1, 0.86, 0.12, x, 0.4, -2.84, '#7f7d85', 0.015, 1);
        b.box(0.12, 0.08, 0.004, x, 0.64, -2.668, x % 2 > 1 ? '#f0b030' : '#e8e2d4');
      }
    };
    rail(-15, -2.6);
    rail(-1.9, 12);
    b.tube([[-2.6, 0.64, -2.72], [-2.35, 0.6, -2.95], [-2.2, 0.42, -3.3]], 0.05, '#a9a7ad', 0.12, 8);

    // The milestone, as they stand on every road out: white, yellow-topped.
    b.lathe([[0.001, 0.62], [0.1, 0.61], [0.17, 0.55], [0.2, 0.45]], -3.35, 0, -1.7, '#e8b02c', 0.6, 20);
    b.lathe([[0.2, 0.45], [0.205, 0]], -3.35, 0, -1.7, '#ece6da', 0.6, 20);

    // Ridges to the left and right, nearer ones greener, so the city sits in a gap.
    b.surface = Surf.Generic;
    for (const [side, x, z, w, h, col] of [[-1, -150, -190, 210, 74, '#4c5570'], [1, 190, -210, 250, 96, '#4a4f6c'], [-1, -330, -420, 380, 120, '#7a6c8a'], [1, 400, -470, 420, 150, '#7c6b88']] as const) {
      const g = new THREE.PlaneGeometry(w, h, 56, 10);
      const q = g.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < q.count; i++) {
        const u = q.getX(i) / w + 0.5;
        const v = q.getY(i) / h + 0.5;
        const fall = side < 0 ? 1 - u : u;
        const crest = Math.pow(Math.max(0, fall), 0.8) * (0.72 + 0.1 * Math.sin(u * 17 + x) + 0.06 * Math.sin(u * 41) + 0.03 * Math.sin(u * 97));
        q.setXYZ(i, q.getX(i), -62 + v * h * crest + v * 14 * Math.sin(u * 6), (1 - v) * h * 0.9);
      }
      g.computeVertexNormals();
      b.add(g, col, x, 0, z);
    }
    b.surface = Surf.None;
  }

  /** A gulmohar: a leaning grey trunk that forks, an umbrella crown, half leaf and half flame. */
  private gulmohar(b: GeoBuilder, rng: Rng, x: number, z: number): void {
    const bark = '#6d5a52';
    b.tube([[x, -0.3, z], [x - 0.1, 1.2, z], [x - 0.45, 2.5, z + 0.1], [x - 0.9, 3.5, z + 0.2]], 0.24, bark, 0.4, 12);
    b.lathe([[0.26, 0.5], [0.34, 0.2], [0.55, -0.1]], x, 0, z, bark, 1, 12);
    const tips: Array<[number, number, number]> = [];
    const fork = [x - 0.85, 3.4, z + 0.2] as const;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + rng.range(-0.2, 0.2);
      const r = rng.range(1.7, 3.1);
      const tip: [number, number, number] = [fork[0] - 0.7 + Math.cos(a) * r, 4.6 + rng.range(0, 0.7), fork[2] + Math.sin(a) * r * 0.8];
      b.tube([[...fork], [(fork[0] * 1.2 + tip[0]) / 2.2, 4.3, (fork[2] + tip[2]) / 2], tip], 0.09, bark, 0.3, 8);
      tips.push(tip);
    }
    b.surface = Surf.Leaf;
    b.sway = 0.7;
    const leaf = ['#3f6a34', '#4d7a3a', '#355c30'];
    const bloom = ['#ff5230', '#ff7038', '#f04022', '#ff8f42'];
    for (const [i, [tx, ty, tz]] of [...tips, [fork[0] - 0.7, 5.3, fork[2]] as [number, number, number]].entries()) {
      for (let k = 0; k < 4; k++) {
        const px = tx + rng.range(-0.9, 0.9);
        const pz = tz + rng.range(-0.8, 0.8);
        b.puff(rng.range(0.7, 1.05), px, ty + rng.range(-0.1, 0.25), pz, leaf[(i + k) % 3]!, 0.34, i * 5 + k);
        b.puff(rng.range(0.4, 0.75), px + rng.range(-0.4, 0.4), ty + rng.range(0.15, 0.5), pz + rng.range(-0.3, 0.6), bloom[(i * 3 + k) % 4]!, 0.36, i * 7 + k);
      }
    }
    // Sprays of flower hanging at the rim, where we see up into it.
    for (let i = 0; i < 46; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(2.1, 3.7);
      const px = fork[0] - 0.7 + Math.cos(a) * r;
      const pz = fork[2] + Math.sin(a) * r * 0.8;
      b.puff(rng.range(0.22, 0.42), px, 4.75 + rng.range(-0.25, 0.3), pz, bloom[i % 4]!, 0.6, i);
    }
    b.sway = 0;
    b.surface = Surf.None;
    // Fallen petals under it.
    for (let i = 0; i < 90; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = Math.sqrt(rng.next()) * 3.6;
      b.box(0.05, 0.004, 0.035, x - 1.2 + Math.cos(a) * r, 0.012, Math.min(3, z + 1.2 + Math.sin(a) * r), bloom[i % 4]!, 0, rng.range(0, 3), 0);
    }
  }

  /**
   * The city: three rows of towers in flat haze colours, painted like a backdrop because that is
   * what distance does to them, with a few windows still lit and fires at their feet.
   */
  private city(scene: THREE.Scene, rng: Rng): void {
    const b = new GeoBuilder();
    const lit = new GeoBuilder();
    for (const [z, col, count, lo, hi, lights] of [[-900, '#b77f86', 60, 26, 92, 0], [-760, '#8d6680', 54, 20, 84, 0.5], [-620, '#5d4c70', 46, 12, 58, 1]] as const) {
      for (let i = 0; i < count; i++) {
        const u = (i / (count - 1)) * 2 - 1;
        // Tallest right of the middle, low towards the hills.
        const lump = Math.exp(-Math.pow((u - 0.16) * 2.2, 2)) * 0.75 + 0.25;
        const x = u * 430 + rng.range(-7, 7);
        const w = rng.range(7, 17);
        const h = rng.range(lo, hi) * lump * (rng.chance(0.12) ? 1.35 : 1);
        const base = -62;
        if (rng.chance(0.14) && h > 24) {
          // Broken off: a leaning stump and bare floors.
          b.box(w, h * 0.7, 8, x, base + h * 0.35, z, col);
          b.box(w * 0.55, h * 0.16, 8, x - w * 0.2, base + h * 0.76, z, col, 0, 0, 0.18);
        } else {
          b.box(w, h, 8, x, base + h / 2, z, col);
          if (rng.chance(0.5)) b.box(w * 0.4, 4, 8, x + rng.range(-2, 2), base + h + 2, z, col);
          if (rng.chance(0.18)) b.box(0.7, 14, 1, x, base + h + 7, z, col);
        }
        const windows = Math.round(h * 0.09 * lights);
        for (let k = 0; k < windows; k++) if (rng.chance(0.55)) lit.box(1.1, 1.3, 0.2, x + rng.range(-w * 0.4, w * 0.4), base + rng.range(3, h * 0.92), z + 4.2, rng.chance(0.8) ? '#ffcf8a' : '#ffe9c8');
      }
    }
    // The shore flats in front, low roofs.
    for (let i = 0; i < 90; i++) b.box(rng.range(6, 22), rng.range(3, 10), 6, rng.range(-420, 420), -60, rng.range(-600, -520), '#4a4062');
    // The Sea Link: two pylons, their stays, and a deck that stops half way.
    const bx = -150;
    const bz = -560;
    for (const px of [bx - 34, bx + 34]) {
      for (const s of [-1, 1]) b.box(1.6, 56, 1.6, px + s * 3.4, -36, bz, '#51446a', 0, 0, s * 0.11);
      for (let k = 1; k < 9; k++) {
        for (const s of [-1, 1]) {
          const L = k * 3.6;
          const y0 = -10 - k * 0.7;
          const len = Math.hypot(L, y0 + 48);
          b.box(0.22, len, 0.22, px + (s * L) / 2, (y0 - 48) / 2, bz, '#6b5878', 0, 0, s * Math.atan2(L, y0 + 48));
        }
      }
    }
    b.box(92, 1.5, 3, bx - 46, -48.5, bz, '#51446a');
    b.box(52, 1.5, 3, bx + 52, -48.5, bz, '#51446a');
    b.box(13, 1.5, 3, bx + 7, -52.5, bz, '#51446a', 0, 0, -0.72);
    const flat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    for (const g of [b, lit]) {
      const m = new THREE.Mesh(g.build(), flat);
      m.userData.backdrop = true;
      scene.add(m);
    }
    for (const [x, z, s] of FIRES) {
      this.halos.add(x, -54, z + 8, s, '#ff6a2a', 1);
      this.halos.add(x + s * 0.5, -56, z + 9, s * 0.6, '#ffb04a', 1);
    }
  }

  /** The sea beyond: the sky's colours, broken by a path of light towards the sun. */
  private sea(scene: THREE.Scene): void {
    const g = new THREE.PlaneGeometry(3600, 1400);
    g.rotateX(-Math.PI / 2);
    g.translate(0, -62, -1160);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uTime: this.clock, uFar: { value: HORIZON.clone().lerp(new THREE.Color('#ffd9b0'), 0.25) }, uNear: { value: new THREE.Color('#59508a') }, uSunX: { value: SUN.x / -SUN.z } },
      vertexShader: 'varying vec3 vW;\nvoid main() { vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
uniform float uTime; uniform vec3 uFar; uniform vec3 uNear; uniform float uSunX;
varying vec3 vW;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float d = smoothstep(480.0, 1500.0, -vW.z);
  float w = n(vec2(vW.x * 0.05, vW.z * 0.02 + uTime * 0.15)) * 0.6 + n(vec2(vW.x * 0.16 - uTime * 0.2, vW.z * 0.05)) * 0.4;
  vec3 c = mix(uNear, uFar, clamp(d + (w - 0.5) * 0.35, 0.0, 1.0));
  float path = exp(-pow((vW.x + vW.z * uSunX) / (90.0 - vW.z * 0.12), 2.0));
  c += vec3(1.0, 0.62, 0.34) * path * smoothstep(0.42, 0.78, w) * 0.9;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    }));
    m.userData.backdrop = m.userData.ownsMaterial = true;
    scene.add(m);
  }

  /** Columns of smoke over the city, leaning with the sea wind, lit from under by the fires. */
  private smoke(scene: THREE.Scene): void {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: this.clock },
      vertexShader: 'varying vec2 vUv;\nvarying float vS;\nvoid main() { vUv = uv; vS = position.x + position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
uniform float uTime;
varying vec2 vUv; varying float vS;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { return n(p) * 0.5 + n(p * 2.1 + 3.0) * 0.28 + n(p * 4.3 + 7.0) * 0.15 + n(p * 8.7) * 0.07; }
void main() {
  float y = vUv.y;
  float mid = 0.3 + pow(y, 1.5) * 0.38;
  float wide = 0.035 + y * 0.2;
  vec2 q = vec2((vUv.x - mid) * 7.0, y * 4.5 - uTime * 0.05) + floor(vS) * 0.13;
  float f = fbm(q + fbm(q * 0.7) * 1.2);
  float d = abs(vUv.x - mid + (f - 0.5) * 0.12) / wide;
  float a = smoothstep(1.0, 0.15, d) * smoothstep(0.0, 0.04, y) * smoothstep(1.0, 0.45, y) * (0.45 + f * 0.75);
  vec3 c = mix(vec3(0.13, 0.09, 0.17), vec3(0.42, 0.25, 0.3), f * 0.7 + y * 0.4);
  c += vec3(0.9, 0.3, 0.08) * smoothstep(0.12, 0.0, y) * f;
  gl_FragColor = vec4(c, clamp(a, 0.0, 0.86));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    });
    const quads = FIRES.slice(0, 4).map(([x, z, s]) => {
      const g = new THREE.PlaneGeometry(s * 7, s * 11);
      g.translate(x + s * 1.4, -60 + s * 5.5, z + 7);
      return g;
    });
    for (const g of quads) {
      const m = new THREE.Mesh(g, mat);
      m.userData.backdrop = true;
      m.renderOrder = 1;
      scene.add(m);
    }
  }

  /** Fireflies over the grass, wandering and winking. */
  private fireflies(scene: THREE.Scene, rng: Rng): void {
    const n = 70;
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos.set([rng.range(-6, 9), rng.range(0.2, 2.4), rng.range(-5, 1.6)], i * 3);
      seed[i] = rng.next();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 30);
    const m = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: this.clock },
      vertexShader: /* glsl */ `
attribute float seed; uniform float uTime; varying float vA;
void main() {
  float t = uTime * (0.3 + seed * 0.3) + seed * 40.0;
  vec3 p = position + vec3(sin(t) * 0.7, sin(t * 1.7) * 0.25, cos(t * 0.8) * 0.5);
  vA = pow(max(0.0, sin(uTime * (0.7 + seed) + seed * 30.0)), 3.0);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(110.0 / -mv.z, 3.0, 26.0);
}`,
      fragmentShader: `varying float vA;
void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = exp(-r * r * 5.0) + exp(-r * r * 40.0); gl_FragColor = vec4(vec3(0.95, 1.0, 0.45) * a * vA, 1.0); if (r > 1.0) discard; }`,
    }));
    scene.add(m);
  }

  step(t: number, camera: THREE.PerspectiveCamera): void {
    this.clock.value = t;
    this.halos.update(t);
    this.dome.update(camera, t);
    this.lantern.intensity = 9 + Math.sin(t * 9) * 0.5 + Math.sin(t * 23) * 0.35;

    // Raj, a hand on the barrier side, weight on one leg; now and then he looks round at them.
    const look = smooth(Math.sin(t * 0.23) * 3 - 1.7);
    this.raj.pose({ phase: 0, stride: 0, time: t, lean: 0.02 });
    this.raj.head.rotation.set(0.04, 0.75 * look, 0);
    this.raj.armL.rotation.set(-0.12, 0, 0.1);
    this.raj.foreL.rotation.set(-0.25, 0, 0);
    // Tanvi, an arm round Lara.
    this.tanvi.pose({ phase: 0, stride: 0, time: t + 2, lean: 0.03 });
    const inner = this.tanvi.armR.position.x > 0 ? this.tanvi.armL : this.tanvi.armR;
    const innerFore = inner === this.tanvi.armL ? this.tanvi.foreL : this.tanvi.foreR;
    const s = Math.sign(inner.position.x);
    inner.rotation.set(-0.35, 0, s * 0.55);
    innerFore.rotation.set(-0.75, 0, -s * 0.25);
    this.tanvi.head.rotation.set(0.05 + 0.18 * smooth(Math.sin(t * 0.31 + 2) * 3 - 1.4), -0.1, 0.05);
    // Lara points now and then, or looks up at her father.
    const up = smooth(Math.sin(t * 0.27 + 4) * 3 - 1.5);
    this.lara.pose({ phase: 0, stride: 0, time: t + 5, lean: 0 });
    this.lara.head.rotation.set(-0.28 * up, 0.7 * up, 0);
    // Sheru sits; something makes him glance back at us.
    this.dog.act({ time: t, sit: 1, wag: 0.4 + 0.7 * up, look: 1.1 * smooth(Math.sin(t * 0.19 + 1) * 3 - 1.8) });

    // The camera breathes a little; the picture is shifted clear of the menu's panel.
    const tall = camera.aspect < 1;
    camera.position.set(-0.3 + Math.sin(t * 0.07) * 0.35, 1.62 + Math.sin(t * 0.11) * 0.06, tall ? 8.6 : 6.4);
    camera.fov = tall ? 47 : 40;
    camera.near = 0.3;
    camera.far = 2600;
    camera.lookAt(0.95, 1.5, -1);
    if (this.shape !== camera.aspect) {
      this.shape = camera.aspect;
      const w = 1000 * camera.aspect;
      camera.setViewOffset(w, 1000, tall ? 0 : -w * 0.15, tall ? 190 : 0, w, 1000);
    }
    camera.updateProjectionMatrix();
  }
}

const smooth = (x: number): number => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
};

const HORIZON = new THREE.Color('#f0a07c');
/** Just on the horizon, over the city. */
const SUN = new THREE.Vector3(0.12, 0.035, -1).normalize();
/** Where the city burns: x, z, size. */
const FIRES: ReadonlyArray<readonly [number, number, number]> = [[-215, -615, 15], [40, -640, 19], [165, -755, 16], [-60, -770, 13], [270, -610, 9]];
