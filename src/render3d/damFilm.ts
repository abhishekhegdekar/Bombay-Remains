import * as THREE from 'three';
import { DAM_AT, type CineName } from '../audio/cineScore';
import { DAM } from '../systems/footPlaces';
import { skyFor } from './atmosphere';
import { Bow } from './bow';
import { signMesh } from './checkpoints';
import type { Caption } from './cinematic';
import { BRIDGE, DamSite, riverZ, stoneMaterial, type SiteAir } from './damSite';
import { damCrest } from './damTop';
import { GeoBuilder } from './geo';
import { Dog } from './dogRig';
import { Figure, wornLook } from './rig';
import { LOOKS } from './familyLooks';
import { custom, ease, Reel } from './shots';
import { NAMED } from './namedLooks';
import { waveHand } from './stances';
import { Egrets } from './sunrise';
import { Surf } from './surfaces';
import { taskProp } from './taskProps';
import { WideScene } from './wideScene';
import { leafLight, wind } from './wind';

const T = DAM_AT;

const CAPTIONS: readonly Caption[] = [
  { from: 0.3, to: 3.9, text: 'Four years of rust, and then the last gate moves.' },
  { from: 4.8, to: 8.4, text: '#They came for the siren.' },
  { from: 12.8, to: 16.0, text: '#The lake came for them.' },
  { from: 16.8, to: 20.4, text: 'Baban Kaka: “Siren first. Then gates. Always.”' },
  { from: 22, to: 27.4, text: 'By afternoon there is a rainbow standing on the river, and nothing at all on the bridge.' },
];

/** The light at noon, and in the afternoon after it. */
const NOON = { air: new THREE.Color('#b4cadc'), hemi: new THREE.Color('#eaf2ff'), ground: new THREE.Color('#6a5e48'), key: new THREE.Color('#fff4e0'), fill: 1.7, power: 2.4 };
const LATE = { air: new THREE.Color('#d9cdbd'), hemi: new THREE.Color('#ffeedd'), ground: new THREE.Color('#6e5c48'), key: new THREE.Color('#ffdca6'), fill: 1.55, power: 2.7 };
const DEEP = new THREE.Color('#2f7fd6');
/** Towards the sun: high over the lake, and lower behind the family later, so a rainbow stands in front of them. */
const SUN_NOON = new THREE.Vector3(-0.62, 0.66, 0.42).normalize();
const SUN_LATE = new THREE.Vector3(-0.86, 0.46, 0.2).normalize();
const UP = new THREE.Vector3(0, 1, 0);

/** Where Raj stands at the last handle, and where everyone stands at the rail afterwards. */
const CRANK = new THREE.Vector3(3.5, 0, -DAM.gates[2]);
const PLINTH = 0.34;
const RAIL = { x: 4.35, z: -45.5 } as const;

/**
 * What the three gates do (the country and the water are damSite.ts, the road along the top
 * damTop.ts): the last of them comes up, the lake goes down the gorge over everything that the siren
 * called there, and in the afternoon the family looks at a clean bridge.
 */
export class DamFilm extends WideScene {
  readonly current: CineName = 'dam';
  readonly captions = CAPTIONS;
  private readonly site: DamSite;
  private readonly siteAir: SiteAir;
  private readonly gates = [1, 1, 0];
  private readonly raj: Figure;
  private readonly tanvi: Figure;
  private readonly lara: Figure;
  private readonly baban: Figure;
  private readonly dog: Dog;
  private readonly handle: THREE.Mesh;
  private readonly bow = new Bow(190, [150, riverZ(150), 300]);
  private readonly egrets = new Egrets();
  private readonly flock = new THREE.Group();
  private settled = false;

  constructor(gl: THREE.WebGLRenderer, opts: { low: boolean; wear: number }) {
    super(gl, { sky: { ...skyFor('day', NOON.air), sunDir: SUN_NOON }, fog: [90, 1900], exposure: 1.1, shadow: 13 });
    const s = this.scene;
    this.living('ghat');
    this.site = new DamSite(!opts.low, stoneMaterial());
    s.add(this.site.group, this.bow.mesh);
    this.siteAir = { air: this.air, sky: new THREE.Color(), sun: this.key, hemi: this.hemi };
    const [b, glow] = [new GeoBuilder(), new GeoBuilder()];
    const sign = signMesh(damCrest(b, glow));
    b.surface = Surf.Concrete;
    b.rbox(0.74, PLINTH, 0.66, CRANK.x, PLINTH / 2, CRANK.z, '#8f8a7d', 0.03, 1);
    b.surface = Surf.Generic;
    if (sign) s.add(sign);
    this.mesh(b, true);
    s.add(new THREE.Mesh(glow.build(), this.glowMat));
    leafLight(this.leafGlow.value, 0, GeoBuilder.leafFine);

    // The handle of the last gate, turned from the road.
    const prop = taskProp('crank');
    const box = new THREE.Group();
    const still = new THREE.Mesh(prop.still, this.mat);
    this.handle = new THREE.Mesh(prop.moving!.geo, this.mat);
    this.handle.position.set(...prop.moving!.at);
    still.castShadow = this.handle.castShadow = true;
    box.add(still, this.handle);
    box.position.copy(CRANK).setY(PLINTH);
    box.rotation.y = -Math.PI / 2;
    s.add(box);

    const someone = (look: ConstructorParameters<typeof Figure>[0]): Figure => {
      const f = new Figure({ ...look, rightArm: true }, this.mat, this.glowMat);
      s.add(f.root);
      return f;
    };
    this.raj = someone(wornLook(LOOKS.raj, opts.wear));
    this.tanvi = someone(wornLook(LOOKS.tanvi, opts.wear));
    this.lara = someone(wornLook(LOOKS.lara, opts.wear));
    this.baban = someone(NAMED['Baban Kaka']!);
    this.dog = new Dog(this.mat);
    s.add(this.dog.root);
    this.flock.add(this.egrets.mesh);
    s.add(this.flock);
    this.site.gather(this.siteAir, this.gates);
    this.shadows();
    this.reel = this.shots();
    this.playFilm();
  }

  private shots(): Reel {
    const z = (x: number): number => riverZ(x);
    return new Reel([
      // From the rail over the drop: him, the handle, and the whole lake behind him.
      custom('track', T.bed, (u, _l, out) => {
        const k = ease(u);
        out.pos.set(5.0, 1.62 - 0.12 * k, CRANK.z + 2.35 - 0.7 * k);
        out.look.set(2.75, 1.16, CRANK.z + 0.2);
        out.fov = 47 - 4 * k;
      }, 'the last gate'),
      // Down among them in the river bed, all of them with their backs to us and their faces to the siren; the wall of water comes round the foot of the dam.
      custom('establish', T.gorge - T.bed, (u, _l, out) => {
        const k = ease(u);
        out.pos.set(136 + 4 * k, BRIDGE.y + 0.1 + 1.1 * k, z(136) + 1.5);
        out.look.set(48, -31 - 4 * k, z(60) - 2);
        out.fov = 34 + 8 * k;
      }, 'they came for the siren'),
      // Down the gorge ahead of it, looking back at it over the bridge it is coming for.
      custom('establish', T.bridge - T.gorge, (u, _l, out) => {
        const x = 106 + 43 * u;
        out.pos.set(x + 66, -20 + 2 * u, z(x + 50) + 9);
        out.look.set(x + 4, -40, z(x));
        out.fov = 50;
      }, 'down the gorge'),
      // The low bridge from the bank below it, as the bus goes.
      custom('track', T.door - T.bridge, (u, _l, out) => {
        const k = ease(u);
        out.pos.set(BRIDGE.x + 27 + 13 * k, BRIDGE.y + 9 + 4.5 * k, z(BRIDGE.x) + 13 + 5 * k);
        out.look.set(BRIDGE.x + 12 * k, BRIDGE.y + 0.8 + 2.6 * k, z(BRIDGE.x) - 8 + 3 * k);
        out.fov = 50;
      }, 'the low bridge'),
      // The old man at his door.
      custom('close', T.after - T.door, (u, _l, out) => {
        const k = ease(u);
        const p = this.baban.root.position;
        out.look.set(p.x + 0.12, 1.36, p.z);
        out.pos.set(p.x + 2.5 - 0.35 * k, 1.5, p.z + 1.9 - 0.2 * k);
        out.fov = 32;
      }, 'his gates'),
      // Behind the family at the rail, then up over their heads until the gorge, the bridge and the rainbow are all there.
      custom('establish', T.end - T.after, (u, _l, out) => {
        const k = ease(Math.max(0, (u - 0.12) / 0.88));
        out.pos.set(RAIL.x - 4.6 - 4.2 * k, 1.75 + 5.6 * k, RAIL.z + 1.6 - 0.8 * k);
        out.look.set(RAIL.x + 12 + 60 * k, 0.4 - 12 * k, RAIL.z - 1.2 - 2 * k);
        out.fov = 50 + 6 * k;
      }, 'the afternoon'),
    ]);
  }

  protected act(v: number, dt: number): void {
    const late = v >= T.after;
    this.light(late ? 1 : 0);
    // The gate sticks, gives, and then goes up fast.
    this.gates[2] = v < T.give ? 0.05 * ease(v / T.give) : 0.05 + 0.95 * ease((v - T.give) / (T.open - T.give));
    if (late && !this.settled) {
      this.settled = true;
      this.site.clear();
    }
    if (late) this.gates.fill(0.5);
    this.siteAir.sky.copy(this.air).lerp(DEEP, 0.45);
    this.site.update(this.t, dt, this.siteAir, { gates: this.gates, siren: v < T.after, ebb: late ? 1 : 0 });
    this.bow.strength.value = late ? ease((v - T.after - 1.2) / 3.5) : 0;
    this.flock.visible = late;
    this.flock.position.set(40, -14, -26);
    this.flock.rotation.y = -Math.PI / 2;
    this.flock.scale.setScalar(1.4);
    this.egrets.update(dt);
    if (late) this.atRail(v - T.after);
    else this.atWork(v);
    wind.setPlace('ghat');
  }

  /** Raj at the handle, all his weight on it; the old man at his door. */
  private atWork(v: number): void {
    const f = this.raj;
    this.tanvi.root.visible = this.lara.root.visible = this.dog.root.visible = false;
    // Round by jerks while it sticks, then it runs away with him.
    const turn = v < T.give ? v * 0.5 + 0.12 * Math.sin(v * 7) : T.give * 0.5 + (v - T.give) * 4.2;
    this.handle.rotation.z = -turn;
    f.root.position.set(CRANK.x - 0.78, 0, CRANK.z + 0.04);
    f.root.rotation.set(0, Math.PI / 2, 0);
    const push = 0.5 + 0.5 * Math.sin(turn);
    f.pose({ phase: 0.9, stride: 0.22, time: this.t, lean: 0.3 + 0.12 * push });
    f.setExpression(v < T.give + 0.4 ? 'tense' : 'curious');
    f.root.updateMatrixWorld(true);
    const grip = this.handle.localToWorld(new THREE.Vector3(0, 0.24, 0.12));
    const ahead = new THREE.Vector3(1, 0, 0);
    for (const [side, q] of [['R', 1], ['L', -1]] as const) f.handOn(side, {
      at: grip.clone().add(new THREE.Vector3(-0.02, 0.01 * q, 0.045 * q)),
      fingers: new THREE.Vector3(0.7, 0.2, -0.5 * q).normalize(),
      palm: ahead,
      pole: new THREE.Vector3(-0.2, -1, 0.9 * q),
    }, 1, [0.8, 0.95, 0.95]);
    this.at.copy(f.root.position);
    if (v < T.door) return;
    const o = this.baban;
    o.root.position.set(DAM.house.x - DAM.width / 2 + 1.15, 0, -DAM.house.y + DAM.house.hh + 0.75);
    o.root.rotation.y = 1.15;
    o.pose({ phase: 0, stride: 0, time: this.t, lean: 0.06 });
    o.setExpression('warm');
    // He puts his hand up to the last gate, and holds it there.
    const k = ease((v - T.door - 1.3) / 0.9);
    o.hand('R', waveHand(0.25 * Math.sin(this.t * 2.2)), k);
    o.talk = v > T.door + 0.4 && v < T.door + 3.6 ? 0.2 + 0.3 * Math.abs(Math.sin(this.t * 8)) : 0;
    this.at.copy(o.root.position);
  }

  private atRail(v: number): void {
    const { x, z } = RAIL;
    const stand = (f: Figure, dx: number, dz: number, ry: number, lean = 0): void => {
      f.root.visible = true;
      f.root.position.set(x - 0.45 + dx, 0, z + dz);
      f.root.rotation.set(0, Math.PI / 2 + ry, 0);
      f.pose({ phase: 0, stride: 0, time: this.t, lean });
      f.setExpression('warm');
    };
    stand(this.raj, 0, 0.55, 0.1);
    stand(this.tanvi, 0, -0.55, -0.12);
    stand(this.lara, 0.12, 0, 0, 0.05);
    stand(this.baban, -0.1, 1.95, 0.2);
    // Lara points at it; Tanvi has an arm round her.
    if (v > 1.4) this.lara.hand('R', { at: new THREE.Vector3(0.22, 0.5 + 0.02 * Math.sin(this.t * 3), 0.5), fingers: new THREE.Vector3(0.1, 0.25, 1), palm: new THREE.Vector3(-0.4, -1, 0), pole: new THREE.Vector3(0.6, -1, 0) }, ease((v - 1.4) / 0.5));
    this.dog.root.visible = true;
    this.dog.root.position.set(x - 0.6, 0, z - 1.7);
    this.dog.root.rotation.y = Math.PI / 2 - 0.2;
    this.dog.act({ time: this.t, sit: 1, wag: 1 });
    this.at.set(x - 0.4, 0, z);
  }

  private light(k: number): void {
    this.air.copy(NOON.air).lerp(LATE.air, k);
    this.hemi.color.copy(NOON.hemi).lerp(LATE.hemi, k);
    this.hemi.groundColor.copy(NOON.ground).lerp(LATE.ground, k);
    this.hemi.intensity = NOON.fill + (LATE.fill - NOON.fill) * k;
    this.key.color.copy(NOON.key).lerp(LATE.key, k);
    this.key.intensity = NOON.power + (LATE.power - NOON.power) * k;
    this.keyDir.copy(k > 0.5 ? SUN_LATE : SUN_NOON);
    this.dome.tint(this.air, DEEP, k > 0.5 ? 0.62 : 0.78, 0, 0.7 + 0.2 * k);
    this.dome.sunAt(this.keyDir, this.key.color, 0.25);
    (this.scene.fog as THREE.Fog).color.copy(this.air);
  }

  protected override frame(dt: number): void {
    this.bow.update(this.camera, UP.clone().copy(this.keyDir));
    super.frame(dt);
  }

  override dispose(): void {
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshLambertMaterial | undefined;
      m?.map?.dispose();
    });
    super.dispose();
  }
}
