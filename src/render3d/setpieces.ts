import * as THREE from 'three';
import { FireLayer } from './fire';
import type { SetPiece } from '../data/beats';
import { GeoBuilder } from './geo';
import { boatGeometry } from './boats';
import { hillTemple } from './temple';
import { Rng } from '../core/rng';
import { CrowdBuilder, CrowdMode, crowdMesh } from './crowd';
import { VERGE_H, type Verge } from './footway';
import { Figure } from './rig';
import { LOOKS, SURVIVOR_LOOKS } from './familyLooks';
import { zombieLook } from './zombieRig';

/**
 * One-off moments during a Story drive: a helicopter overhead, an army convoy, a tanker fire,
 * a check post, a temple, a fishing village, a flare over the camp, plus fog, storms and quakes.
 * Props sit at a fixed spot on the road ahead and are dropped once the SUV is past them.
 */
interface Live {
  kind: SetPiece;
  t: number;
  /** Road distance where it happens. */
  at: number;
  group: THREE.Group | null;
  glows: Glow[];
  blaze?: FireLayer;
  people: Figure[];
}

/** Light a set piece throws, held at a point of its group. */
interface Glow {
  colour: THREE.Color;
  base: number;
  power: number;
  reach: number;
  at: THREE.Vector3;
}

/**
 * The light on the road from the set piece that matters most just now. The scene lends one lamp it
 * always has: a light added on the road, or taken away, makes every material in the scene compile
 * again, which stopped the picture for a third of a second on a computer and far longer on a phone.
 */
export interface PieceLamp {
  power: number;
  reach: number;
  readonly colour: THREE.Color;
  readonly at: THREE.Vector3;
}

export interface SetPieceFx {
  /** Camera shake to add this frame. */
  shake: number;
  /** 0 = normal fog, 1 = thick fog. */
  fog: number;
  /** Lightning flash (0..1). */
  flash: number;
  /** Extra rain (0..1). */
  rain: number;
  readonly lamp: PieceLamp;
}

/** A column of the dead: how long it is, how fast it walks, and how far ahead it comes out of the dark (m). */
const COLUMN = 58;
const MARCH = 0.95;
const MARCH_AHEAD = 84;

const at = new THREE.Vector3();

export class SetPieces {
  private readonly live: Live[] = [];
  private readonly fx: SetPieceFx = { shake: 0, fog: 0, flash: 0, rain: 0, lamp: { power: 0, reach: 1, colour: new THREE.Color(), at: new THREE.Vector3() } };
  private fogK = 0;
  private rainK = 0;

  constructor(private readonly scene: THREE.Scene, private readonly mat: THREE.Material, private readonly glowMat: THREE.Material) {}

  /** What the coming drive's road has beside it. */
  private verge: Verge = 'footpath';

  /** The column, baked once for a drive that has one and used again for each time it is met. */
  private column: THREE.BufferGeometry | null = null;

  /** The coming drive's props, made ahead and waiting out of sight. */
  private readonly kept = new Map<SetPiece, Live>();

  /** Makes everything the coming drive needs, so that nothing is built, or sent to the graphics chip, on the road. */
  ready(kinds: readonly SetPiece[], roadW: number, verge: Verge): void {
    this.verge = verge;
    for (const l of this.kept.values()) this.drop(l);
    this.kept.clear();
    this.readyColumn(kinds, roadW);
    for (const k of new Set(kinds)) {
      const l = this.make(k, roadW);
      this.kept.set(k, l);
      // Hidden, but in the scene: the warm-up compiles its materials with all the others.
      if (l.group) {
        l.group.visible = false;
        this.scene.add(l.group);
      }
    }
  }

  private readyColumn(kinds: readonly SetPiece[], roadW: number): void {
    const wanted = kinds.some((k) => k === 'marchIn' || k === 'marchOn');
    this.column?.dispose();
    this.column = null;
    if (!wanted) return;
    const half = roadW / 2;
    const crowd = new CrowdBuilder();
    const rng = new Rng(4120);
    // They pass an arm's length from the window: rounded on every device, and fewer of them on a slow one.
    const detail = Figure.crowdDetail;
    const slow = detail === 'box';
    const n = slow ? 24 : 46;
    if (slow) Figure.crowdDetail = 'few';
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      const kind = i % 13 === 6 ? 'brute' : i % 5 === 1 ? 'runner' : 'walker';
      // Two abreast on each verge, close to the kerb and clear of the trees and what lies under them.
      const x = side * (half + 0.5 + (i % 4 < 2 ? 0 : 0.62) + rng.range(-0.1, 0.12));
      crowd.add(new Figure(zombieLook(kind, i * 7 + 3), this.mat, undefined, 'crowd'), x, -(i * COLUMN) / n + rng.range(-0.5, 0.5), rng.range(-0.08, 0.08), { mode: CrowdMode.March, seed: (i * 0.618 + 0.21) % 1, speed: MARCH }, VERGE_H[this.verge]);
    }
    Figure.crowdDetail = detail;
    this.column = crowd.build();
  }

  clear(): void {
    for (const l of this.live) this.drop(l);
    this.live.length = 0;
    this.fogK = 0;
    this.rainK = 0;
  }

  private drop(l: Live): void {
    if (l.group) {
      this.scene.remove(l.group);
      l.group.traverse((o) => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry !== this.column && (o as THREE.Mesh).geometry.dispose());
    }
    for (const p of l.people) p.dispose();
    l.blaze?.dispose();
  }

  /** Starts a set piece; `cam` is the SUV's road distance, `roadW` the road width. */
  start(kind: SetPiece, cam: number, roadW: number): void {
    // The same moment twice in one drive: what is out already stays, and another is made.
    const l = this.kept.get(kind) ?? this.make(kind, roadW);
    this.kept.delete(kind);
    l.at = cam;
    if (l.group) {
      l.group.position.z -= cam;
      l.group.visible = true;
      this.scene.add(l.group);
    }
    this.live.push(l);
  }

  /** Builds a set piece as if the SUV stood at 0 on the road. */
  private make(kind: SetPiece, roadW: number): Live {
    const half = roadW / 2;
    const l: Live = { kind, t: 0, at: 0, group: null, glows: [], people: [] };
    const g = new THREE.Group();
    const mesh = (b: GeoBuilder, glow = false): THREE.Mesh => {
      const m = new THREE.Mesh(b.build(), glow ? this.glowMat : this.mat);
      m.castShadow = !glow;
      g.add(m);
      return m;
    };
    const light = (col: string, power: number, reach: number, x: number, y: number, z: number): void => {
      l.glows.push({ colour: new THREE.Color(col), base: power, power, reach, at: new THREE.Vector3(x, y, z) });
    };
    switch (kind) {
      case 'helicopter': {
        const b = new GeoBuilder();
        b.box(1.6, 1.5, 4.2, 0, 0, 0, '#3f4a3a');
        b.box(1.4, 0.9, 1.2, 0, 0.1, -2.2, '#2a3440');
        b.box(0.4, 0.5, 4.2, 0, 0.35, 3.8, '#3f4a3a');
        b.box(0.08, 1.4, 0.8, 0.2, 0.9, 5.7, '#3f4a3a');
        for (const s of [-1, 1]) b.box(0.1, 0.1, 3.0, s * 0.9, -1.0, 0, '#1c1c1f');
        b.box(0.3, 0.3, 0.3, 0, 0.9, 0, '#1c1c1f');
        mesh(b);
        const rotor = new THREE.Mesh(new THREE.BoxGeometry(11, 0.06, 0.35), new THREE.MeshLambertMaterial({ color: '#1c1c1f' }));
        rotor.position.y = 1.1;
        rotor.name = 'rotor';
        g.add(rotor);
        const rotor2 = rotor.clone();
        rotor2.rotation.y = Math.PI / 2;
        rotor2.name = 'rotor';
        g.add(rotor2);
        // Searchlight: a soft cone, and the light where it meets the road.
        light('#f4f8ff', 70, 15, 0, -7.2, -5.4);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(3, 13, 12, 1, true), new THREE.MeshBasicMaterial({ color: '#f4f8ff', transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide }));
        cone.position.set(0, -7, -4);
        cone.rotation.x = -0.3;
        g.add(cone);
        g.position.set(-half - 8, 10, 25);
        break;
      }
      case 'convoy': {
        // Four army trucks on the far side, driving the other way.
        for (let i = 0; i < 4; i++) {
          const b = new GeoBuilder();
          const z = i * 11;
          b.box(2.3, 2.0, 1.9, 0, 1.4, z - 2.9, '#4f5a40');
          b.box(2.1, 0.6, 0.06, 0, 1.9, z - 3.86, '#2a3e52');
          b.box(2.4, 2.4, 5.0, 0, 1.7, z + 0.7, '#5f6a48');
          for (const zz of [z - 2.9, z, z + 2.3]) for (const s of [-1, 1]) b.cylinder(0.46, 0.3, s * 1.1, 0.46, zz, '#18181b', 10);
          mesh(b);
          const lb = new GeoBuilder();
          for (const s of [-0.75, 0.75]) lb.box(0.3, 0.2, 0.05, s, 1.0, z - 3.9, '#fff4c4');
          mesh(lb, true);
        }
        g.rotation.y = Math.PI;
        g.position.set(-half - 6.5, 0, -120);
        break;
      }
      case 'blaze': {
        // A fuel tanker on its side on the shoulder, burning.
        const b = new GeoBuilder();
        b.add(new THREE.CylinderGeometry(1.2, 1.2, 7, 12), '#2a2622', 0, 1.2, 0, Math.PI / 2, 0, 0.3);
        b.box(2.2, 2.0, 2.0, 0, 1.0, -4.6, '#3a2e26', 0, 0, 0.4);
        for (const zz of [-4.5, -1.5, 2.5]) b.cylinder(0.5, 0.3, -1.1, 1.8, zz, '#18181b', 10);
        mesh(b);
        // Flames licking along the tanker, and off the spill on the ground beside it.
        const blaze = (l.blaze = new FireLayer());
        for (let i = 0; i < 6; i++) blaze.add((i % 3) * 0.5 - 0.5, 1.7, -3 + i * 1.25, 2.2 + ((i * 2) % 3) * 0.7);
        for (let i = 0; i < 4; i++) blaze.add(-1.9 - (i % 2) * 0.6, 0.02, -2.6 + i * 1.7, 0.9 + (i % 3) * 0.35);
        g.add(blaze.build()!);
        light('#ff8a2a', 60, 26, 0, 4, 0);
        g.position.set(half + 3.5, 0, -55);
        break;
      }
      case 'checkpoint': {
        const b = new GeoBuilder();
        for (const s of [-1, 1]) {
          for (let row = 0; row < 3; row++) for (let i = 0; i < 5; i++) b.box(0.66, 0.3, 0.6, s * (half + 1.2), 0.15 + row * 0.3, -i * 0.7 + (row % 2) * 0.35, '#a8946a');
          // Barrier pole snapped in half.
          b.box(0.12, 1.1, 0.12, s * (half + 0.4), 0.55, 2, '#f2efe6');
        }
        b.box(half * 0.9, 0.1, 0.1, half * 0.5, 0.25, 2.2, '#c8281f', 0, 0.2, 0);
        // Tent and an army jeep with its door open.
        b.box(3, 1.2, 3, -half - 4, 0.6, -2, '#5f6a48');
        b.cylinder(2.2, 1.2, -half - 4, 1.8, -2, '#56603f', 4, 0.05);
        b.box(1.7, 1.0, 3.4, half + 4, 0.8, -3, '#4f5a40');
        b.box(0.06, 0.8, 0.9, half + 3.1, 0.9, -3.8, '#4f5a40', 0, 0.9, 0);
        mesh(b);
        const lb = new GeoBuilder();
        lb.box(0.3, 0.2, 0.3, half + 4, 1.4, -3.4, '#ff3a2a');
        lb.box(0.3, 0.2, 0.3, half + 4, 1.4, -2.6, '#3a6aff');
        mesh(lb, true);
        light('#ff3a2a', 18, 14, half + 4, 2, -3.4);
        light('#3a6aff', 18, 14, half + 4, 2, -2.6);
        g.position.set(0, 0, -58);
        break;
      }
      case 'temple': {
        const b = new GeoBuilder();
        // Its door and steps face the road.
        const lb = new GeoBuilder();
        hillTemple(b, lb, 0, 0, -Math.PI / 2, 1.05);
        mesh(b);
        mesh(lb, true);
        light('#ffd25a', 10, 10, -3.2, 1.9, 0);
        g.position.set(half + 5.5, 0, -55);
        break;
      }
      case 'village': {
        // Fishing boats just off the beach, with people waving.
        // Each boat rides the swell with its people on deck (a group per boat, rocked in update).
        const rng = new Rng(7);
        const looks = [LOOKS[SURVIVOR_LOOKS[0]!], LOOKS[SURVIVOR_LOOKS[1]!], { ...LOOKS.student, height: 0.7, headScale: 1.25 }];
        looks.forEach((look, i) => {
          const boat = new THREE.Group();
          boat.name = 'boat';
          boat.position.set(-2 - i * 2.4, -0.25, i * 7 - 7);
          const paint = ['#2e6fb7', '#d8432f', '#2f9e74'][i]!;
          const hull = new THREE.Mesh(boatGeometry(rng, { kind: 'trawler', paint, trim: '#f4f2ee', len: 6.5, afloat: false }), this.mat);
          hull.castShadow = true;
          boat.add(hull);
          const f = new Figure({ ...look, rightArm: true }, this.mat);
          f.root.position.set(0, 0.62, -1.2);
          f.root.rotation.y = Math.PI / 2;
          boat.add(f.root);
          l.people.push(f);
          g.add(boat);
        });
        g.position.set(-half - 3.5, 0, -55);
        break;
      }
      case 'flare': {
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff4a3a' }));
        ball.name = 'ball';
        g.add(ball);
        light('#ff4a3a', 120, 80, 0, 0, 0);
        g.position.set(3, 2, -16);
        break;
      }
      case 'marchIn':
      case 'marchOn': {
        if (!this.column) this.readyColumn([kind], roadW);
        const dead = crowdMesh(this.column!);
        // Their shadows would cost as much again, and there is no light on the verges to throw them.
        dead.castShadow = false;
        g.add(dead);
        // Built walking towards the SUV; turned round, they walk the way it is going.
        if (kind === 'marchOn') g.rotation.y = Math.PI;
        g.position.set(0, 0, -(MARCH_AHEAD + (kind === 'marchOn' ? COLUMN : 0)));
        break;
      }
      case 'quake': {
        // Dust clouds rolling up behind the SUV.
        const b = new GeoBuilder();
        for (let i = 0; i < 14; i++) b.blob(1.2 + (i % 3) * 0.6, (i % 5) * 2.4 - 5, 0.8 + (i % 3) * 0.7, (i % 4) * 1.5, '#9a9080', 0.8);
        mesh(b);
        g.position.set(0, 0, 10);
        break;
      }
      default:
        break;
    }
    if (g.children.length) l.group = g;
    return l;
  }

  /** The light thrown by the piece that lights the road most from where the SUV is. */
  private lampFrom(cam: number): void {
    const lamp = this.fx.lamp;
    lamp.power = 0;
    let best = 0;
    for (const l of this.live) {
      if (!l.group) continue;
      for (const q of l.glows) {
        if (q.power <= 0) continue;
        at.copy(q.at).applyEuler(l.group.rotation).add(l.group.position);
        const seen = q.power / (30 + Math.abs(at.z + cam + 12));
        if (seen <= best) continue;
        best = seen;
        lamp.power = q.power;
        lamp.reach = q.reach;
        lamp.colour.copy(q.colour);
        lamp.at.copy(at);
      }
    }
  }

  /** Moves the live set pieces; returns the screen and weather effects for this frame. */
  update(dt: number, cam: number, time: number): SetPieceFx {
    const fx = this.fx;
    fx.shake = 0;
    fx.flash = 0;
    let fogWant = 0;
    let rainWant = 0;
    for (let i = this.live.length - 1; i >= 0; i--) {
      const l = this.live[i]!;
      l.t += dt;
      const g = l.group;
      let done = false;
      switch (l.kind) {
        case 'helicopter':
          if (g) {
            // Comes in from behind, sweeps over the road ahead, then climbs away.
            g.position.set(Math.sin(l.t * 0.35) * 5 - 2, 10 + Math.max(0, l.t - 8) * 3, -(l.at - 25) - l.t * 21);
            g.rotation.set(0.12, Math.sin(l.t * 0.35) * 0.2, Math.sin(l.t * 0.5) * 0.1);
            for (const c of g.children) if (c.name === 'rotor') c.rotation.y += dt * 30;
            done = l.t > 12;
          }
          break;
        case 'convoy':
          if (g) {
            g.position.z += dt * 30;
            done = g.position.z > -(cam - 60);
          }
          break;
        case 'quake':
          fx.shake = Math.max(fx.shake, l.t < 2.2 ? 9 * (1 - l.t / 2.4) : 0);
          if (g) {
            g.position.y = Math.min(2, l.t * 0.6);
            g.scale.setScalar(1 + l.t * 0.4);
          }
          done = l.t > 6;
          break;
        case 'fog':
          fogWant = Math.max(fogWant, l.t < 14 ? 1 : 0);
          done = l.t > 16;
          break;
        case 'storm':
          rainWant = Math.max(rainWant, l.t < 16 ? 1 : 0);
          // Three lightning strikes.
          for (const at of [0.6, 4.5, 9.2]) if (l.t > at && l.t < at + 0.25) fx.flash = Math.max(fx.flash, 1 - (l.t - at) / 0.25);
          done = l.t > 18;
          break;
        case 'flare':
          if (g) {
            // Shoots up, then drifts down slowly.
            // Hangs in the sky ahead of the SUV, drifting down and washing the road red.
            g.position.y = l.t < 1.0 ? 2 + l.t * 3.5 : Math.max(2.5, 5.5 - (l.t - 1.0) * 0.2);
            g.position.z = -(cam + 16 + l.t * 0.8);
            for (const q of l.glows) q.power = q.base * (0.8 + Math.sin(time * 30) * 0.2);
            done = l.t > 16;
          }
          break;
        case 'marchIn':
          if (g) {
            g.position.z += dt * MARCH;
            done = COLUMN - g.position.z < cam - 12;
          }
          break;
        case 'marchOn':
          if (g) {
            g.position.z -= dt * MARCH;
            done = -g.position.z < cam - 12;
          }
          break;
        case 'horn':
          done = true;
          break;
        default:
          break;
      }
      // Flicker fire and flashing lights; wave the villagers' arms.
      if (l.kind === 'blaze' && g) {
        for (const q of l.glows) q.power = q.base * (0.75 + Math.sin(time * 13) * 0.15 + Math.sin(time * 29) * 0.1);
        l.blaze?.update(time);
      }
      if (l.kind === 'checkpoint') l.glows.forEach((q, k) => (q.power = Math.sin(time * 8 + k * Math.PI) > 0 ? q.base : 0));
      if (l.kind === 'village') {
        let k = 0;
        g?.children.forEach((c) => {
          if (c.name !== 'boat') return;
          c.position.y = -0.25 + Math.sin(time * 1.1 + k * 1.7) * 0.1;
          c.rotation.z = Math.sin(time * 1.4 + k * 2.3) * 0.05;
          c.rotation.x = Math.sin(time * 0.9 + k) * 0.02;
          k++;
        });
        l.people.forEach((p, k) => {
          p.pose({ phase: 0, stride: 0, time });
          p.armR.rotation.set(-2.8 + Math.sin(time * 7 + k) * 0.35, 0, -0.3);
        });
      }
      // Props stay where they are on the road; drop them once well behind.
      if (g && (l.kind === 'blaze' || l.kind === 'checkpoint' || l.kind === 'temple' || l.kind === 'village')) done = -g.position.z < cam - 40;
      if (done) {
        this.drop(l);
        this.live.splice(i, 1);
      }
    }
    this.fogK += (fogWant - this.fogK) * Math.min(1, dt * 0.8);
    this.rainK += (rainWant - this.rainK) * Math.min(1, dt * 1.2);
    fx.fog = this.fogK;
    fx.rain = this.rainK;
    this.lampFrom(cam);
    return fx;
  }
}
