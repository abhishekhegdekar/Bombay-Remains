import { Outdoors, OUTSIDE, type Outside } from './outdoors';
import * as THREE from 'three';
import type { CineName } from '../audio/cineScore';
import { SkyDome, type SkyLook } from './atmosphere';
import { clearBend } from './bend';
import type { Caption } from './cinematic';
import { crowdClock } from './crowd';
import type { GeoBuilder } from './geo';
import { present, shadowRes, shadowSoft } from './post';
import { followShadow, seeStandIns } from './shadows';
import { DRIFT, LENS, portraitFov, type CamPose, type Reel } from './shots';
import { addSurfaces } from './surfaces';
import { warmScene } from './warm';
import { addSway, wind } from './wind';

/** Something that plays by itself on the whole screen, with captions and a score: a cut scene. */
export interface Film {
  draw(dt: number): boolean;
  readonly current: CineName;
  readonly time: number;
  readonly captions: readonly Caption[];
  readonly car: { id: string; speed: number; rev?: number } | null;
  readonly alert: number;
  dispose(): void;
}

export interface WideLook {
  sky: SkyLook;
  /** Where the air begins to take the distance, and where it has it all, metres. */
  fog: readonly [near: number, far: number];
  /** How much the sun lights the haze. */
  haze?: number;
  exposure?: number;
  /** Half the side of the box the shadows are drawn in, round `at`. */
  shadow?: number;
}

const UP = new THREE.Vector3(0, 1, 0);

/**
 * A place with a country round it, seen for kilometres: its sky, its one sun with shadows round
 * whoever it is about, and a cut scene shot on a reel. The relay tower, the dam's flood, the
 * lighthouse and the cable car are each one of these; those that are played (towerPlay.ts and its
 * like) draw their play in the same scene.
 */
export abstract class WideScene implements Film {
  /** Leaves on the wind and birds, for the scenes that ask for them (`living`). */
  private outdoors: Outdoors | null = null;
  private outside: Outside = 'ghat';
  /** The height the leaves come to lie at; null up in the air. */
  protected floor: number | null = 0;
  protected readonly scene = new THREE.Scene();
  protected readonly camera = new THREE.PerspectiveCamera(50, 1, 0.3, 5200);
  protected readonly mat: THREE.MeshLambertMaterial;
  protected readonly glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  protected readonly leafGlow = { value: new THREE.Color(0) };
  protected readonly dome: SkyDome;
  protected readonly hemi = new THREE.HemisphereLight('#ffffff', '#444444', 1);
  protected readonly key = new THREE.DirectionalLight('#ffffff', 1);
  /** Towards the key light. */
  protected readonly keyDir = new THREE.Vector3(0.4, 0.7, 0.5).normalize();
  protected readonly air = new THREE.Color();
  /** Who or what the scene is about: the shadows are drawn round there. */
  protected readonly at = new THREE.Vector3();
  protected t = 0;
  protected portrait = false;
  protected aspect = 1;
  private readonly exposure: number;
  private readonly box: number;
  private warmNext = true;
  private readonly shadowOff = new THREE.Vector3();

  /** The cut scene: seconds into it, or -1 while there is none. */
  protected film = -1;
  protected reel!: Reel;
  protected readonly pose: CamPose = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  abstract readonly current: CineName;
  abstract readonly captions: readonly Caption[];
  readonly car: Film['car'] = null;
  readonly alert: number = 0;

  constructor(protected readonly gl: THREE.WebGLRenderer, look: WideLook) {
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    addSway(this.mat, this.leafGlow, { value: 40 });
    addSurfaces(this.mat);
    this.exposure = look.exposure ?? 1.18;
    this.box = look.shadow ?? 11;
    const s = this.scene;
    s.background = this.air;
    s.fog = new THREE.Fog(this.air, look.fog[0], look.fog[1]);
    this.dome = new SkyDome(look.sky);
    this.dome.haze = look.haze ?? 0.8;
    s.add(this.dome.mesh, this.hemi, this.key, this.key.target);
  }

  protected mesh(b: GeoBuilder, cast: boolean): THREE.Mesh {
    const m = new THREE.Mesh(b.build(), this.mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    this.scene.add(m);
    return m;
  }

  /** What blows about and what flies here. */
  protected living(place: Outside, night = false, floor: number | null = 0): void {
    this.outside = place;
    this.floor = floor;
    if (!this.outdoors) this.scene.add((this.outdoors = new Outdoors()).root);
    this.outdoors.set(place, { night });
  }

  /** The key light draws shadows on High, in a box that goes with whoever it is about. Once everything is in the scene. */
  protected shadows(): void {
    if (!this.gl.shadowMap.enabled) return;
    const k = this.key;
    k.castShadow = true;
    seeStandIns(k);
    k.shadow.mapSize.setScalar(shadowRes(typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches));
    const c = k.shadow.camera;
    c.left = c.bottom = -this.box;
    c.right = c.top = this.box;
    c.near = 1;
    c.far = 160;
    k.shadow.bias = -0.0005;
    k.shadow.normalBias = 0.04;
    k.shadow.radius = shadowSoft(3);
    this.scene.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh && o.layers.isEnabled(0)) (o as THREE.Mesh).receiveShadow = true;
    });
  }

  resize(w: number, h: number): void {
    this.aspect = w / h;
    this.portrait = w < h;
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
  }

  protected fov(v: number): void {
    if (this.camera.fov === v) return;
    this.camera.fov = v;
    this.camera.updateProjectionMatrix();
  }

  /** Lights and draws this frame, from wherever the camera is. */
  protected frame(dt: number): void {
    wind.setPlace(this.outdoors ? OUTSIDE[this.outside].wind : 'highway');
    wind.update(dt);
    this.outdoors?.update(dt, this.camera, this.floor);
    crowdClock.value = this.t;
    if (this.key.castShadow) followShadow(this.key, this.at, this.shadowOff.copy(this.keyDir).multiplyScalar(80));
    else {
      this.key.target.position.copy(this.at);
      this.key.position.copy(this.at).addScaledVector(this.keyDir, 80);
    }
    this.key.target.updateMatrixWorld();
    this.dome.update(this.camera, this.t);
    if (this.warmNext) {
      this.warmNext = false;
      warmScene(this.gl, this.scene, this.camera);
    }
    clearBend();
    const was = this.gl.toneMappingExposure;
    this.gl.toneMappingExposure = this.exposure;
    present(this.gl, this.scene, this.camera);
    this.gl.toneMappingExposure = was;
  }

  // ------------------------------------------------------------------ the cut scene

  /** Everybody and everything where they are `v` seconds into the cut scene. */
  protected abstract act(v: number, dt: number): void;

  /** From here on the cut scene plays. */
  playFilm(): void {
    this.film = 0;
  }

  get time(): number {
    return Math.max(0, this.film);
  }

  /** One frame of the cut scene; false once it is over. */
  draw(dt: number): boolean {
    if (this.film < 0) return false;
    this.t += dt;
    this.film += dt;
    const v = this.film;
    const end = this.reel.len;
    this.act(v, dt);
    this.pose.narrow = this.portrait;
    const { shot } = this.reel.frame(Math.min(v, end - 0.001), this.pose);
    this.camera.position.copy(this.pose.pos);
    const lens = this.pose.fov ?? LENS[shot.kind];
    this.fov(this.portrait ? portraitFov(lens) : lens);
    this.camera.lookAt(this.pose.look);
    const drift = DRIFT[shot.kind];
    this.camera.rotateZ(Math.sin(this.t * 0.7) * 0.004 * drift);
    this.camera.rotateX(Math.sin(this.t * 0.9 + 2) * 0.003 * drift);
    this.frame(dt);
    return v < end;
  }

  dispose(): void {
    const mats = new Set<THREE.Material>();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if ((o as THREE.Light).isLight) (o as THREE.Light).dispose();
      if (!m.isMesh && !(o as THREE.Points).isPoints) return;
      m.geometry.dispose();
      if ((m as THREE.InstancedMesh).isInstancedMesh) (m as THREE.InstancedMesh).dispose();
      // (Bones live in a texture of their own.)
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) (o as THREE.SkinnedMesh).skeleton.dispose();
      for (const mm of Array.isArray(m.material) ? m.material : [m.material]) mats.add(mm);
    });
    for (const m of mats) m.dispose();
    this.scene.clear();
  }
}

/** Stretches a line's mesh (a metre long, up from its origin) between two places. */
export function span(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3): void {
  const d = b.clone().sub(a);
  m.position.copy(a);
  m.scale.set(1, d.length(), 1);
  m.quaternion.setFromUnitVectors(UP, d.normalize());
}
