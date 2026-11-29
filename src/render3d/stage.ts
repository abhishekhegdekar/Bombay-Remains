import * as THREE from 'three';
import { warmScene } from './warm';
import { GeoBuilder } from './geo';
import { car, playerVehicleGeo } from './props';
import { Dog, Figure, LOOKS, SURVIVOR_LOOKS, zombieLook, zombiePose, type Look } from './rig';
import type { SceneBg, Speaker, TimeOfDay } from '../data/campaign';
import type { Mood, Shot } from '../systems/staging';

/**
 * Story scenes played in the 3D world: the family stands by the SUV in a small set built from
 * the game's own pieces (a toll plaza, a dhaba, a ghat lookout, a pump, a workshop, the camp
 * fence), and every line of dialogue gets a camera: wide, two-shot, over-the-shoulder, close-up,
 * or held on the SUV for the radio. The camera pushes in slowly through a line and sways by hand
 * when it is tense. The speaker's mouth moves and they gesture; everyone else turns to look.
 */

export interface StageCast {
  /** Sheru has joined. */
  dog: boolean;
  /** The survivor in this scene, if one speaks. */
  survivor: string | null;
  /** Survivors already riding along (up to two stand by the SUV). */
  crew: number;
  paint?: string;
}

interface Actor {
  who: Speaker | 'crew';
  fig: Figure;
  mouth: THREE.Mesh;
  x: number;
  z: number;
  face: number;
  phase: number;
}

const LIGHT: Record<TimeOfDay, { sky: string; hemiSky: string; hemiGround: string; hemi: number; sun: string; sunI: number; fog: [number, number] }> = {
  night: { sky: '#141826', hemiSky: '#8090c0', hemiGround: '#2a2622', hemi: 0.9, sun: '#a9bcff', sunI: 0.7, fog: [18, 70] },
  dawn: { sky: '#d99a86', hemiSky: '#ffd8bc', hemiGround: '#4a3a30', hemi: 1.3, sun: '#ffb07a', sunI: 1.5, fog: [30, 110] },
  day: { sky: '#aebcc6', hemiSky: '#e6eef4', hemiGround: '#4f4a3e', hemi: 1.4, sun: '#fff1da', sunI: 1.6, fog: [40, 140] },
  dusk: { sky: '#6a4660', hemiSky: '#f0b0a0', hemiGround: '#3a2a30', hemi: 1.2, sun: '#ff8a5a', sunI: 1.2, fog: [25, 100] },
};

/** The SUV is parked behind the group, nose to -z; people stand in front of its tail. */
const SUV_X = -2.5;
const SUV_Z = -3.2;
/** Where each person stands. */
const MARK: Record<string, [number, number]> = {
  raj: [1.9, 0.9],
  tanvi: [0.5, 1.7],
  lara: [1.2, 2.7],
  survivor: [3.6, 2.0],
  crew0: [-0.6, 3.1],
  crew1: [2.9, 3.6],
  dog: [2.0, 3.0],
};

function lookFor(name: string): Look {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return LOOKS[SURVIVOR_LOOKS[h % SURVIVOR_LOOKS.length]!];
}

export class StoryStage {
  private scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(42, 1, 0.2, 400);
  private readonly mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  private readonly glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  private readonly mouthMat = new THREE.MeshBasicMaterial({ color: '#3a1e18' });
  private actors: Actor[] = [];
  private dog: Dog | null = null;
  private dogBark = 0;
  private lamps: THREE.PointLight[] = [];
  private shamblers: Array<{ fig: Figure; x: number; z: number; phase: number }> = [];
  private warmNext = false;
  private t = 0;
  private lineT = 0;
  private speaker: Speaker = 'narrator';
  private mood: Mood = 'calm';
  /** Camera position and target for this line: a start and an end for the push-in. */
  private readonly camFrom = new THREE.Vector3();
  private readonly camTo = new THREE.Vector3();
  private readonly lookAt = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private portrait = false;
  active = false;

  constructor(private readonly gl: THREE.WebGLRenderer) {}

  resize(w: number, h: number): void {
    this.camera.aspect = w / h;
    this.portrait = w < h;
    this.camera.fov = this.portrait ? 60 : 42;
    this.camera.updateProjectionMatrix();
  }

  /** Builds the set for a backdrop, lit for a time of day, with the family and anyone else in it. */
  build(bg: SceneBg, time: TimeOfDay, cast: StageCast): void {
    this.dispose();
    this.scene = new THREE.Scene();
    this.active = true;
    this.warmNext = true;
    this.t = 0;
    const L = LIGHT[time];
    const sky = new THREE.Color(L.sky);
    this.scene.background = sky;
    this.scene.fog = new THREE.Fog(sky, bg === 'ghat' ? 10 : L.fog[0], bg === 'ghat' ? 45 : L.fog[1]);
    this.scene.add(new THREE.HemisphereLight(L.hemiSky, L.hemiGround, L.hemi));
    const sun = new THREE.DirectionalLight(L.sun, L.sunI);
    sun.position.set(-20, 30, 14);
    this.scene.add(sun);
    const dark = time === 'night' || time === 'dusk';
    this.buildSet(bg, dark);
    // The SUV, parked with its headlights on after dark.
    const suv = new THREE.Group();
    suv.add(new THREE.Mesh(playerVehicleGeo('rig', cast.paint), this.mat));
    suv.rotation.y = 0.25;
    suv.position.set(SUV_X, 0, SUV_Z);
    this.scene.add(suv);
    if (dark) {
      const head = new THREE.SpotLight('#fff1c8', 120, 40, 0.5, 0.6, 1.2);
      head.position.set(0, 1, -2.4);
      head.target.position.set(0, 0, -16);
      suv.add(head, head.target);
      // A warm lamp over the group so faces read.
      this.lamp(2.4, 4.2, 4, '#ffcf8a', 26);
    }
    // The people.
    const add = (who: Speaker | 'crew', look: Look, mark: [number, number]): void => {
      const fig = new Figure({ ...look, rightArm: true }, this.mat);
      const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.02), this.mouthMat);
      mouth.position.set(0, 0.085, 0.142);
      mouth.scale.y = 0.2;
      fig.head.add(mouth);
      fig.root.position.set(mark[0], 0, mark[1]);
      this.scene.add(fig.root);
      this.actors.push({ who, fig, mouth, x: mark[0], z: mark[1], face: 0, phase: Math.random() * 6 });
    };
    add('raj', LOOKS.raj, MARK.raj!);
    add('tanvi', LOOKS.tanvi, MARK.tanvi!);
    add('lara', LOOKS.lara, MARK.lara!);
    if (cast.survivor) add('survivor', lookFor(cast.survivor), MARK.survivor!);
    for (let i = 0; i < Math.min(2, cast.crew); i++) add('crew', LOOKS[SURVIVOR_LOOKS[i % SURVIVOR_LOOKS.length]!], MARK[`crew${i}`]!);
    if (cast.dog) {
      const d = new Dog(this.mat);
      d.root.position.set(MARK.dog![0], 0, MARK.dog![1]);
      d.root.scale.setScalar(0.9);
      this.scene.add(d.root);
      this.dog = d;
    }
    // Everyone starts facing the middle of the group.
    const c = this.centre();
    for (const a of this.actors) a.face = Math.atan2(c.x - a.x, c.z - a.z);
    this.speak('narrator', 'calm', 'wide');
  }

  private lamp(x: number, y: number, z: number, col: string, power: number): void {
    const p = new THREE.PointLight(col, power, 18, 1.5);
    p.position.set(x, y, z);
    this.scene.add(p);
    this.lamps.push(p);
  }

  private add(b: GeoBuilder, glow = false): void {
    this.scene.add(new THREE.Mesh(b.build(), glow ? this.glowMat : this.mat));
  }

  /** The place: ground, a stretch of road behind the SUV, and the pieces that say where we are. */
  private buildSet(bg: SceneBg, dark: boolean): void {
    const b = new GeoBuilder();
    const glow = new GeoBuilder();
    const ground = bg === 'ghat' ? '#4a5a3a' : bg === 'camp' || bg === 'dawn' ? '#4a4434' : '#6b5d44';
    b.box(200, 0.02, 200, 0, -0.03, 0, ground);
    // The road runs left to right behind the group.
    b.box(200, 0.03, 8, 0, 0, -4, '#34353a');
    for (let x = -96; x < 96; x += 6) b.box(3, 0.035, 0.15, x, 0.01, -4, '#cfcac0');
    b.box(200, 0.12, 0.4, 0, 0.06, 0.1, '#8a8478');
    const tree = (x: number, z: number, s = 1): void => {
      b.cylinder(0.18 * s, 2.2 * s, x, 1.1 * s, z, '#4a3626', 6);
      b.blob(1.3 * s, x, 2.8 * s, z, bg === 'ghat' ? '#2f6b34' : '#3f7a3a', 1.1);
    };
    if (bg === 'toll') {
      // A toll plaza across the road: booths, the canopy, the barriers up.
      b.box(26, 0.5, 6, 0, 5.4, -4, '#c8c2b4');
      b.box(26, 0.6, 0.3, 0, 5.4, -1, '#c8281f');
      for (let x = -10; x <= 10; x += 5) {
        b.box(1.6, 2.4, 1.6, x, 1.2, -4, '#e8e4da');
        b.box(1.7, 0.8, 1.7, x, 2.0, -4, '#9ac0d8');
        b.box(0.2, 5.2, 0.2, x - 0.9, 2.6, -2.8, '#9a968a');
        b.box(0.12, 0.12, 3.4, x + 1.0, 2.6, -2.4, '#e8c020', 0.9);
      }
      if (dark) for (let x = -10; x <= 10; x += 5) glow.box(1.2, 0.08, 1.2, x, 5.1, -4, '#fff4d0');
      tree(-14, -12);
      tree(14, -11, 1.2);
    } else if (bg === 'road') {
      // A dhaba by the highway: a tin-roofed shack, plastic chairs, string lights, a broken truck.
      b.box(7, 2.6, 4, -6, 1.3, 6.5, '#c9a46a');
      b.box(8, 0.2, 5.4, -6, 2.8, 6.2, '#8a8f96', 0.08);
      b.box(1.4, 2, 0.1, -6, 1, 4.45, '#3a2a1e');
      for (const [x, z] of [[-3.5, 3.8], [-2.2, 4.4], [-4.6, 3.4]] as Array<[number, number]>) {
        b.box(0.9, 0.06, 0.9, x, 0.75, z, '#e8e4da');
        b.cylinder(0.06, 0.75, x, 0.37, z, '#e8e4da', 5);
        b.box(0.45, 0.45, 0.45, x + 0.7, 0.22, z, '#d03a2a');
      }
      for (let i = 0; i < 9; i++) glow.box(0.12, 0.12, 0.12, -9.6 + i * 0.9, 2.55 - Math.sin((i / 8) * Math.PI) * 0.3, 4.2, i % 2 ? '#ffd36a' : '#ff8a5a');
      car(b, 9, -6.5, '#2f6b8a', 1, false, 5.2);
      b.box(1.2, 0.5, 1.2, 9, 0.25, -3.8, '#1c1c1e');
      tree(-14, 9);
      tree(12, 8, 1.2);
      if (dark) this.lamp(-6, 2.4, 3.6, '#ffb36b', 22);
    } else if (bg === 'ghat') {
      // The lookout at the top of a ghat: a stone wall and railing, then the drop, the hills in fog.
      b.box(40, 0.6, 0.5, 0, 0.3, 5.6, '#8a8478');
      for (let x = -18; x <= 18; x += 2) b.box(0.12, 1, 0.12, x, 0.9, 5.6, '#e8e4da');
      b.box(40, 0.08, 0.08, 0, 1.3, 5.6, '#c8281f');
      for (let i = 0; i < 7; i++) b.blob(14 + (i % 3) * 4, -40 + i * 14, -6 - (i % 2) * 3, 40 + (i % 3) * 8, '#3f5a3a', 0.6);
      b.box(200, 0.02, 80, 0, -12, 60, '#3a4a30');
      b.box(3, 6, 30, -16, 3, -10, '#6f6656');
      tree(-11, -10, 1.3);
      tree(8, -11, 1.1);
      tree(14, -9);
    } else if (bg === 'pump') {
      b.box(16, 0.4, 7, -2, 4.6, -4, '#e8e4da');
      b.box(16, 0.6, 0.2, -2, 4.6, -0.5, '#2f8a4a');
      for (const x of [-7, 0.5, 4]) {
        b.box(0.5, 4.4, 0.5, x, 2.2, -4, '#cfcac0');
        b.box(0.7, 1.4, 0.5, x + 1.2, 0.7, -4, '#c8281f');
      }
      b.box(5, 3, 4, -12, 1.5, -6, '#d8d0c0');
      if (dark) for (const x of [-7, 0.5, 4]) glow.box(1.4, 0.06, 1.4, x, 4.38, -4, '#f4f8ff');
    } else if (bg === 'garage') {
      // A roadside workshop: open shutter, the tool wall, tyres stacked, a work lamp.
      b.box(10, 4, 0.3, 0, 2, -9, '#8a8f96');
      b.box(0.3, 4, 8, -5, 2, -5, '#8a8f96');
      b.box(0.3, 4, 8, 5, 2, -5, '#8a8f96');
      b.box(10.6, 0.3, 8.6, 0, 4.1, -5, '#6a6f76', 0.05);
      b.box(8.6, 0.6, 0.12, 0, 3.6, -1.1, '#4a4e58');
      for (let i = 0; i < 10; i++) b.box(0.08, 0.5 + (i % 3) * 0.2, 0.06, -3.6 + i * 0.8, 2.3, -8.8, '#c8c2b4');
      b.box(8, 1.4, 0.1, 0, 2.3, -8.86, '#5a4a3a');
      for (let i = 0; i < 4; i++) b.cylinder(0.42, 0.22, 4, 0.12 + i * 0.24, -7, '#1c1c1e', 10);
      b.box(2.4, 0.9, 1, -3, 0.45, -7.8, '#c8281f');
      this.lamp(0, 3.4, -4, '#ffe2b0', 30);
    } else if (bg === 'camp' || bg === 'dawn') {
      // The camp fence, a watchtower and the gate.
      for (let x = -40; x <= 40; x += 3) if (Math.abs(x) > 3) b.box(0.12, 3, 0.12, x, 1.5, -16, '#6f747a');
      for (const s of [-1, 1]) {
        b.box(36, 2.6, 0.04, s * 21, 1.5, -16, '#8f969c');
        b.box(0.3, 9, 0.3, s * 6, 4.5, -18, '#5a5448');
        b.box(3, 0.3, 3, s * 6.5, 9, -18, '#5a5448');
        b.box(3.2, 0.3, 3.2, s * 6.5, 11, -18, '#4a4438');
        b.box(4, 3, 0.2, s * 2, 1.5, -16, '#5a6a56');
      }
      for (let i = 0; i < 6; i++) b.box(4, 1.6, 4, -15 + i * 6, 0.8, -26, '#5f6a48');
      if (bg === 'camp') {
        for (let i = 0; i < 10; i++) {
          const fig = new Figure(zombieLook(i % 4 === 1 ? 'runner' : 'walker', i), this.mat, this.glowMat);
          const x = ((i * 37) % 30) - 15;
          const z = -15 + (i % 3) * 0.8;
          fig.root.position.set(x, 0, z);
          fig.root.rotation.y = Math.PI;
          this.scene.add(fig.root);
          this.shamblers.push({ fig, x, z, phase: i * 1.7 });
        }
      } else {
        glow.box(1.8, 0.6, 0.1, -6.5, 11.6, -17.4, '#f4f8ff');
        glow.box(1.8, 0.6, 0.1, 6.5, 11.6, -17.4, '#f4f8ff');
      }
    } else if (bg === 'radio' || bg === 'night') {
      // A dark lay-by: a dead sodium lamp, one that still flickers, a wreck, a signboard.
      for (const x of [-9, 7]) {
        b.box(0.18, 6, 0.18, x, 3, 0.6, '#5a5e66');
        b.box(1.4, 0.12, 0.3, x - 0.6, 6, 0.6, '#5a5e66');
      }
      glow.box(0.5, 0.1, 0.25, 6.4, 5.92, 0.6, '#ffb36b');
      this.lamp(6.4, 5.6, 0.8, '#ffb36b', 30);
      car(b, -12, -5.5, '#6a6f76', 1, false, 4.2);
      b.box(2.8, 1.6, 0.1, -5, 2.4, -9, '#2f7a4a');
      b.box(0.12, 2.4, 0.12, -6.2, 1.2, -9, '#8a8478');
      b.box(0.12, 2.4, 0.12, -3.8, 1.2, -9, '#8a8478');
      tree(12, -10, 1.2);
      tree(-16, 7);
    } else {
      tree(-10, -10);
      tree(10, -10);
    }
    this.add(b);
    this.add(glow, true);
  }

  private centre(): THREE.Vector3 {
    const c = this.v.set(0, 0, 0);
    let n = 0;
    for (const a of this.actors) {
      if (a.who === 'crew') continue;
      c.x += a.x;
      c.z += a.z;
      n++;
    }
    return n ? c.multiplyScalar(1 / n) : c.set(1.5, 0, 2);
  }

  private actor(who: Speaker): Actor | null {
    return this.actors.find((a) => a.who === who) ?? null;
  }

  /** A new line: who says it, how it feels, and the shot it gets. */
  speak(who: Speaker, mood: Mood, shot: Shot): void {
    this.speaker = who;
    this.mood = mood;
    this.lineT = 0;
    if (who === 'sheru') this.dogBark = 0.6;
    const head = (a: Actor): THREE.Vector3 => new THREE.Vector3(a.x, a.who === 'lara' ? 1.0 : 1.5, a.z);
    const c = this.centre().clone();
    const groupHead = new THREE.Vector3(c.x, 1.3, c.z);
    const sp = this.actor(who);
    // The listener: whoever else stands nearest the open side, so the camera behind them stays clear of the SUV.
    let other: Actor | null = null;
    for (const a of this.actors) if (a !== sp && a.who !== 'crew' && (!other || a.z > other.z)) other = a;
    const wideBack = this.portrait ? 1.35 : 1;
    // The dialogue box covers the lower third, so faces sit high in the frame: aim a little below them.
    const low = (v: THREE.Vector3, d: number): THREE.Vector3 => v.clone().setY(v.y - d);
    if (shot === 'radio' || (!sp && who !== 'sheru' && shot !== 'wide')) {
      // Held on the SUV: the dashboard radio is talking.
      this.lookAt.set(SUV_X + 0.2, 0.8, SUV_Z - 0.6);
      this.camFrom.set(SUV_X + 2.8, 1.8, SUV_Z - 3.8);
      this.camTo.set(SUV_X + 2.4, 1.7, SUV_Z - 3.2);
    } else if (shot === 'wide' || !sp || !other) {
      this.lookAt.copy(groupHead).add(new THREE.Vector3(-0.6, -0.9, -0.8));
      this.camFrom.set(c.x + 3.5 * wideBack, 3.0, c.z + 9.5 * wideBack);
      this.camTo.set(c.x + 3.0 * wideBack, 2.7, c.z + 8.4 * wideBack);
    } else {
      const ph = head(sp);
      const oh = head(other);
      const toOther = oh.clone().sub(ph).setY(0).normalize();
      const audience = new THREE.Vector3(c.x + 2.5, ph.y, c.z + 8).sub(ph).setY(0).normalize();
      const side = new THREE.Vector3(-toOther.z, 0, toOther.x);
      if (side.z < 0) side.multiplyScalar(-1);
      // No shoulder to look over from the open side when the listener stands behind the speaker.
      if (shot === 'ots' && oh.z + 0.3 < ph.z) shot = 'close';
      if (shot === 'close') {
        // From in front of the speaker, between the listener and the open side.
        const front = audience.clone().multiplyScalar(0.7).addScaledVector(toOther, 0.3).normalize();
        this.lookAt.copy(low(ph, 0.3));
        this.camFrom.copy(ph).addScaledVector(front, 2.8).setY(ph.y + 0.1);
        this.camTo.copy(ph).addScaledVector(front, 2.2).setY(ph.y + 0.05);
      } else if (shot === 'ots') {
        // Behind the listener's shoulder, the speaker beyond.
        const back = oh.clone().sub(ph).setY(0).normalize();
        this.lookAt.copy(low(ph, 0.35));
        this.camFrom.copy(oh).addScaledVector(back, 2.0).addScaledVector(side, 0.55).setY(oh.y + 0.45);
        this.camTo.copy(oh).addScaledVector(back, 1.6).addScaledVector(side, 0.5).setY(oh.y + 0.4);
      } else {
        const mid = ph.clone().lerp(oh, 0.5);
        this.lookAt.copy(low(mid, 0.45));
        this.camFrom.copy(mid).addScaledVector(side, 5.6 * wideBack).setY(mid.y + 0.5);
        this.camTo.copy(mid).addScaledVector(side, 4.8 * wideBack).setY(mid.y + 0.4);
      }
    }
    if (who === 'sheru' && this.dog) {
      const d = this.dog.root.position;
      this.lookAt.set(d.x, 0.5, d.z);
      this.camFrom.set(d.x + 1.6, 0.9, d.z + 2.6);
      this.camTo.set(d.x + 1.3, 0.8, d.z + 2.1);
    }
    // Like a film set: anyone standing between the camera and the subject steps out of shot.
    const camEnd = this.camTo;
    const seg = this.lookAt.clone().sub(camEnd);
    const len = seg.length();
    seg.normalize();
    for (const a of this.actors) {
      if (shot === 'wide') {
        a.fig.root.visible = true;
        continue;
      }
      const p = new THREE.Vector3(a.x, 1.0, a.z).sub(camEnd);
      const along = p.dot(seg);
      const off = p.clone().addScaledVector(seg, -along).setY(0).length();
      a.fig.root.visible = !(a !== sp && a !== other && along > 0 && along < len - 0.4 && off < 0.55) && !(shot !== 'two' && along < 0.3 && off < 1);
    }
    if (shot === 'close' || shot === 'radio') for (const a of this.actors) if (a !== sp && a.fig.root.visible) {
      const p = new THREE.Vector3(a.x, 1.0, a.z).sub(camEnd);
      const along = p.dot(seg);
      const off = p.clone().addScaledVector(seg, -along).setY(0).length();
      if (along > 0 && along < len - 0.3 && off < 0.6) a.fig.root.visible = false;
    }
    // Everyone turns to the speaker.
    const target = sp ? new THREE.Vector3(sp.x, 0, sp.z) : who === 'sheru' && this.dog ? this.dog.root.position.clone() : who === 'kavita' || who === 'alert' ? new THREE.Vector3(SUV_X, 0, SUV_Z) : null;
    for (const a of this.actors) {
      if (target && a !== sp) a.face = Math.atan2(target.x - a.x, target.z - a.z);
      else if (a === sp) {
        // The speaker talks to the listener, turned a little toward the camera.
        const lx = other ? other.x - a.x : c.x - a.x;
        const lz = other ? other.z - a.z : c.z - a.z;
        const ll = Math.hypot(lx, lz) || 1;
        const cx = camEnd.x - a.x;
        const cz = camEnd.z - a.z;
        const cl = Math.hypot(cx, cz) || 1;
        a.face = Math.atan2((lx / ll) * 0.55 + (cx / cl) * 0.45, (lz / ll) * 0.55 + (cz / cl) * 0.45);
      }
    }
  }

  /** One frame. */
  draw(dt: number): void {
    if (!this.active) return;
    this.t += dt;
    this.lineT += dt;
    const t = this.t;
    // Push in over about six seconds, then hold.
    const k = 1 - Math.exp(-this.lineT / 3);
    this.camera.position.copy(this.camFrom).lerp(this.camTo, k);
    const tense = this.mood === 'tense';
    if (tense) {
      this.camera.position.x += Math.sin(t * 2.3) * 0.05 + Math.sin(t * 5.1) * 0.015;
      this.camera.position.y += Math.sin(t * 3.1 + 1) * 0.04;
    } else {
      this.camera.position.y += Math.sin(t * 0.7) * 0.02;
    }
    this.camera.lookAt(this.lookAt);
    // People: idle breathing, turn toward who is talking, the speaker gestures and their mouth moves.
    const talking = this.lineT < 0.4 + 2.6;
    for (const a of this.actors) {
      const f = a.fig;
      const cur = f.root.rotation.y;
      let d = a.face - cur;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      f.root.rotation.y = cur + d * Math.min(1, dt * 5);
      f.pose({ phase: a.phase, stride: 0, time: t + a.phase, slump: this.mood === 'sad' ? 0.6 : 0 });
      const speaking = a.who === this.speaker;
      if (speaking && talking) {
        a.mouth.scale.y = 0.3 + Math.abs(Math.sin(t * 15 + Math.sin(t * 6))) * 0.9;
        f.head.rotation.x += Math.sin(t * 7) * 0.04;
        // A hand comes up as they talk; higher when it is tense, open when warm.
        const g = Math.min(1, this.lineT * 3) * (tense ? 1 : 0.6);
        f.armR.rotation.x = -0.5 * g - Math.sin(t * 4) * 0.12 * g;
        f.armR.rotation.z = -0.25 * g;
        f.foreR.rotation.x = -0.9 * g;
        if (this.mood === 'warm') f.armL.rotation.x = -0.35 * g;
      } else {
        a.mouth.scale.y = 0.2;
      }
    }
    if (this.dog) {
      this.dogBark = Math.max(0, this.dogBark - dt);
      this.dog.pose(0, 0, t, this.dogBark > 0 ? 1 : 0, this.mood === 'warm' ? 1.6 : 0.6);
      const p = this.dog.root.position;
      const raj = this.actor('raj')!;
      this.dog.root.rotation.y = Math.atan2(raj.x - p.x, raj.z - p.z);
    }
    for (const s of this.shamblers) {
      s.phase += dt * 3;
      zombiePose(s.fig, 'walker', s.phase, t, { lunge: 0, stagger: 0, windup: 1 });
    }
    // The working street lamp flickers.
    for (const [i, l] of this.lamps.entries()) {
      if (i === this.lamps.length - 1 && this.lamps.length > 0 && l.color.getHexString() === 'ffb36b') {
        const fl = Math.sin(t * 23) * Math.sin(t * 7.3) > 0.85 ? 0.25 : 1;
        l.intensity = 30 * fl;
      }
    }
    if (this.warmNext) {
      this.warmNext = false;
      warmScene(this.gl, this.scene, this.camera);
    }
    this.gl.render(this.scene, this.camera);
  }

  dispose(): void {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
    this.actors = [];
    this.dog = null;
    this.lamps = [];
    this.shamblers = [];
    this.active = false;
  }
}
