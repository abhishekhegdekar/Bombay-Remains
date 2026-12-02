import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeoBuilder } from './geo';
import { addSurfaces, Surf } from './surfaces';

/**
 * Jointed low-poly people and a dog. Each figure is a small tree of groups (hips, torso, head,
 * arms, legs) so walking, swinging, reaching and falling move the limbs, not the whole block.
 * Every part is one merged mesh with vertex colours; a figure is about 12 draw calls.
 */

export type HairStyle = 'short' | 'side' | 'bun' | 'ponytail' | 'messy' | 'bald' | 'cap' | 'helmet' | 'long' | 'police' | 'beret' | 'veil' | 'topi' | 'turban' | 'headcloth';
export type TopStyle = 'shirt' | 'checked' | 'overalls' | 'tshirt' | 'sari' | 'vest' | 'jacket' | 'uniform' | 'office' | 'kurta' | 'school' | 'habit';
export type Extra =
  | 'satchel' | 'backpack' | 'toolbelt' | 'moustache' | 'beard' | 'torch' | 'tie' | 'glasses' | 'dupatta' | 'bindi'
  | 'badge' | 'torn' | 'oneShoe' | 'cross' | 'stripe' | 'reflective' | 'armband' | 'stubble' | 'watch'
  // Signature details of the main characters.
  | 'lashes' | 'pencil' | 'fringe' | 'stethoscope' | 'labcoat' | 'pips' | 'holster'
  // Trades of the people met on the road.
  | 'crucifix' | 'net' | 'lathi'
  // Built sitting down (a sari drapes over the lap).
  | 'seated';

export interface Look {
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  top: string;
  /** Second colour: checks, trim, sari border, jacket panels. */
  top2?: string;
  topStyle: TopStyle;
  legs: string;
  shoes: string;
  /** 1 = an adult man (about 1.8 m). */
  height?: number;
  /** Shoulder and hip width, 1 = average. */
  build?: number;
  /** Head size relative to the body; children have bigger heads. */
  headScale?: number;
  extras?: Extra[];
  /** Glowing eye colour: set for the infected. */
  eyes?: string;
  /** False when a weapon arm is attached at the right shoulder instead. */
  rightArm?: boolean;
  /** Sleeves cover the forearm. */
  longSleeves?: boolean;
  /** Days on the road, 0 fresh to 1 worn out: dust, sweat, rips and a bandage. */
  wear?: number;
  /** Helmet shell colour for riders (hairStyle 'helmet'); adds a visor. */
  helmet?: string;
  /** Iris colour (dark brown by default). */
  iris?: string;
  /** Lip colour (a darker shade of the skin by default). */
  lips?: string;
  /** Colour of a beret, police cap, turban, headcloth or veil, where the style has a default. */
  cap?: string;
  /** Body shape: a woman's (narrower shoulders, waist, hips, softer jaw) or a man's. Guessed when unset. */
  sex?: 'f' | 'm';
}

const FEMININE_HAIR: ReadonlySet<HairStyle> = new Set(['bun', 'ponytail', 'long', 'veil']);
/** A look's body shape: as set, or read from the clothes, hair and details. */
export function sexOf(L: Look): 'f' | 'm' {
  if (L.sex) return L.sex;
  const ex = L.extras ?? [];
  if (L.topStyle === 'sari' || L.topStyle === 'habit' || ex.includes('bindi') || ex.includes('lashes') || ex.includes('dupatta')) return 'f';
  if (ex.includes('moustache') || ex.includes('beard') || ex.includes('stubble')) return 'm';
  return FEMININE_HAIR.has(L.hairStyle) ? 'f' : 'm';
}

/**
 * Faces that full-detail figures can pull. Each is a mix of five shapes: worried
 * brows (inner ends up), knitted brows (inner ends down), a smile, a frown and an open mouth.
 */
export type Expression = 'neutral' | 'warm' | 'sad' | 'tense' | 'afraid' | 'angry';
/** Shape weights per expression: [browUp, browKnit, smile, frown, open]. */
export const EXPRESSIONS: Record<Expression, readonly [number, number, number, number, number]> = {
  neutral: [0, 0, 0.1, 0, 0],
  warm: [0.25, 0, 0.9, 0, 0.05],
  sad: [0.9, 0, 0, 0.75, 0],
  tense: [0.15, 0.75, 0, 0.35, 0],
  afraid: [1, 0, 0, 0.4, 0.45],
  angry: [0, 1, 0, 0.6, 0.15],
};
/** Morph targets on the face mesh: the five shapes above, then the eyes looking right. */
const SHAPE_GAZE = 5;

interface FaceParams { bu: number; bk: number; sm: number; fr: number; op: number; gx: number }

/**
 * The rounded head: one smooth ellipsoid (centre height `cy`, radii rx, ry, rz) whose lower half
 * narrows toward the chin by `taper`, so the jaw grows out of the skull with no seam.
 */
export interface HeadShape { cy: number; rx: number; ry: number; rz: number; taper: number }

export function headShape(L: Look): HeadShape {
  const child = (L.height ?? 1) < 0.8;
  const fem = sexOf(L) === 'f' && !child;
  const masc = !fem && !child;
  // A woman's jaw narrows to a soft chin; a man's stays broader and squarer.
  return { cy: 0.17, rx: fem ? 0.122 : 0.128, ry: 0.176, rz: 0.146, taper: fem ? 0.5 : masc ? 0.34 : 0.4 };
}

/** Width and depth factors of the head at normalised height Y (-1 chin to 1 crown). */
function headScaleAt(H: HeadShape, Y: number): [number, number] {
  return Y >= 0 ? [1, 1] : [1 - H.taper * Y * Y, 1 - 0.18 * Y * Y];
}

/** The head as one smooth mesh, built from the same shape `faceZ` reads. */
function headGeometry(H: HeadShape): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 20, 16);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const Y = p.getY(i);
    const [kx, kz] = headScaleAt(H, Y);
    p.setXYZ(i, p.getX(i) * H.rx * kx, H.cy + Y * H.ry, p.getZ(i) * H.rz * kz);
  }
  g.computeVertexNormals();
  return g;
}

/** How far forward the face is at (x, y): where a feature drawn on the skin should sit. */
export function faceZ(H: HeadShape, x: number, y: number): number {
  const Y = (y - H.cy) / H.ry;
  const [kx, kz] = headScaleAt(H, Y);
  const X = x / (H.rx * kx);
  const k = 1 - Y * Y - X * X;
  return k <= 0 ? 0 : H.rz * kz * Math.sqrt(k);
}

/** Where the eyes sit, either side of the nose. */
const EYE_X = 0.058;
const EYE_Y = 0.205;

/**
 * The parts of a face that move: irises and pupils, brows, lips and mouth corners. Built with the
 * same shapes for every parameter set, so each set is one morph target of the same mesh. Every
 * part sits on the curve of the head.
 */
function faceGeometry(L: Look, f: FaceParams): GeoBuilder {
  const b = new GeoBuilder();
  b.surface = L.eyes ? Surf.Rock : Surf.None;
  const H = headShape(L);
  const skin = L.skin;
  const iris = L.iris ?? '#3a2416';
  for (const s of [-1, 1]) {
    const ex = s * EYE_X + f.gx * 0.009;
    const ez = faceZ(H, s * EYE_X, EYE_Y);
    // A large soft iris, a pupil and a catch-light: friendly rather than staring.
    b.ellipsoid(0.018, 0.019, 0.006, ex, EYE_Y, ez + 0.006, iris, 10);
    b.ellipsoid(0.0085, 0.009, 0.004, ex, EYE_Y, ez + 0.0095, '#120c08', 8);
    b.ellipsoid(0.0042, 0.0042, 0.003, ex + 0.006, EYE_Y + 0.007, ez + 0.0125, '#fffaf0', 6);
    // Brows: worry lifts the inner ends, a frown of concentration pulls them down and in.
    const rz = -s * 0.38 * f.bu + s * 0.34 * f.bk;
    const bx = s * (0.06 - 0.006 * f.bk);
    const by = 0.245 + 0.01 * f.bu - 0.008 * f.bk;
    b.ellipsoid(0.034, 0.0085, 0.008, bx, by, faceZ(H, bx, 0.245) + 0.002, shadeHex(L.hair, 0.9), 8, 0, -s * 0.25, rz);
  }
  // Women's lips a little rosier than the skin; men's just a darker shade of it.
  const lip = L.lips ?? (sexOf(L) === 'f' && !L.eyes ? mixHex(shadeHex(skin, 0.7), '#b0505a', 0.38) : shadeHex(skin, 0.66));
  const smileUp = 0.016 * f.sm - 0.012 * f.fr;
  const mz = faceZ(H, 0, 0.082);
  // The inside of the mouth and the teeth show as the lips part.
  b.ellipsoid(0.03, 0.003 + 0.02 * f.op, 0.004, 0, 0.081 - 0.014 * f.op, mz - 0.001, '#4a2420', 8);
  b.ellipsoid(0.023, 0.006, 0.003, 0, 0.086 - 0.003 * f.op, mz, '#ece6da', 8);
  b.ellipsoid(0.03 + 0.006 * f.sm, 0.007, 0.006, 0, 0.088 + 0.002 * f.op + 0.003 * f.sm, mz + 0.001, lip, 10);
  b.ellipsoid(0.026 + 0.005 * f.sm, 0.008, 0.007, 0, 0.076 - 0.026 * f.op + 0.004 * f.sm, mz, shadeHex(lip, 1.12), 10);
  for (const s of [-1, 1]) {
    const cx = s * (0.038 + 0.006 * f.sm);
    b.ellipsoid(0.009, 0.006, 0.006, cx, 0.081 + smileUp - 0.008 * f.op, faceZ(H, cx, 0.081) + 0.002, lip, 6, 0, 0, s * (0.85 * f.sm - 0.6 * f.fr));
    // Cheeks lift and warm with a smile.
    const kx = s * 0.074;
    const ky = 0.135 + 0.01 * f.sm;
    b.ellipsoid(0.02, 0.015, 0.008, kx, ky, faceZ(H, kx, 0.135) - 0.03 + 0.022 * f.sm, skin, 8);
  }
  return b;
}

/** One mesh for the moving face: the neutral face plus a morph target per shape. */
function faceMesh(L: Look, mat: THREE.Material): THREE.Mesh {
  const zero: FaceParams = { bu: 0, bk: 0, sm: 0, fr: 0, op: 0, gx: 0 };
  const geo = faceGeometry(L, zero).build();
  const base = geo.getAttribute('position') as THREE.BufferAttribute;
  const shapes: Array<Partial<FaceParams>> = [{ bu: 1 }, { bk: 1 }, { sm: 1 }, { fr: 1 }, { op: 1 }, { gx: 1 }];
  const targets = shapes.map((sh) => {
    const g = faceGeometry(L, { ...zero, ...sh }).build();
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    const d = new Float32Array(p.count * 3);
    for (let i = 0; i < d.length; i++) d[i] = (p.array[i] as number) - (base.array[i] as number);
    g.dispose();
    return new THREE.Float32BufferAttribute(d, 3);
  });
  geo.morphAttributes.position = targets;
  geo.morphTargetsRelative = true;
  // Keep the face from being culled while a shape pushes parts past the neutral bounds.
  geo.boundingSphere!.radius += 0.05;
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = false;
  return m;
}

/** Mixes a colour toward road dust. */
function dusty(hex: string, k: number): string {
  const c = new THREE.Color(hex);
  c.lerp(new THREE.Color('#8a7a62'), k);
  return `#${c.getHexString()}`;
}

/** The same look a few days later: `wear` 0..1. */
export function wornLook(look: Look, wear: number): Look {
  return wear <= 0 ? look : { ...look, wear };
}

export function shadeHex(hex: string, k: number): string {
  const c = new THREE.Color(hex);
  c.r = Math.min(1, c.r * k);
  c.g = Math.min(1, c.g * k);
  c.b = Math.min(1, c.b * k);
  return `#${c.getHexString()}`;
}

/** Blends two colours: `k` 0 is all `a`, 1 is all `b`. */
export function mixHex(a: string, b: string, k: number): string {
  return `#${new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString()}`;
}

/** Where the right shoulder sits in torso space, for weapon arms. */
export const SHOULDER_Y = 0.56;
export const SHOULDER_X = 0.33;
export const HIP_Y = 0.84;

export interface PoseInput {
  /** Walk cycle phase in radians. */
  phase: number;
  /** 0 standing, 1 full stride. */
  stride: number;
  /** Seconds, for breathing and idle sway. */
  time: number;
  /** Both arms reach forward (0..1), like the infected. */
  reach?: number;
  /** Forward lean of the torso in radians. */
  lean?: number;
  /** Head tilt sideways in radians. */
  tilt?: number;
  /** Head pitched back (a hit), radians. */
  nod?: number;
  /** A drag on the left leg (0..1): it swings less and the hip dips. */
  limp?: number;
  /** Shoulders slump when hurt (0..1). */
  slump?: number;
}

/**
 * Figures share one smooth-shaded copy of each material they are given, with cloth and skin
 * detail fixed to the body (object space), so rounded limbs look soft and the weave moves with them.
 */
const FIG_MATS = new WeakMap<THREE.Material, THREE.Material>();
export function figureMaterial(mat: THREE.Material): THREE.Material {
  let m = FIG_MATS.get(mat);
  if (!m) {
    m = mat.clone();
    if ('flatShading' in m) (m as THREE.MeshLambertMaterial).flatShading = false;
    addSurfaces(m, -1, 0.75, true);
    FIG_MATS.set(mat, m);
  }
  return m;
}

export class Figure {
  readonly root = new THREE.Group();
  readonly hips = new THREE.Group();
  readonly torso = new THREE.Group();
  readonly head = new THREE.Group();
  readonly armL = new THREE.Group();
  readonly armR = new THREE.Group();
  readonly legL = new THREE.Group();
  readonly legR = new THREE.Group();
  /** Knees and elbows. */
  readonly shinL = new THREE.Group();
  readonly shinR = new THREE.Group();
  readonly foreL = new THREE.Group();
  readonly foreR = new THREE.Group();
  private readonly meshes: THREE.Mesh[] = [];
  /** Eyelids, shown for a blink. */
  private lids: THREE.Mesh | null = null;
  private readonly blinkAt = Math.random() * 4;
  /** Each person's own idle rhythm, so a crowd never sways in step. */
  private readonly idleRate = 0.75 + Math.random() * 0.5;
  /** Women's hips roll a little more as they walk; children bounce more. */
  private sway = 0;
  /** The moving face (full-detail people only): brows, mouth and eyes as morph targets. */
  face: THREE.Mesh | null = null;
  /** Shape weights the face is easing towards: browUp, browKnit, smile, frown, open. */
  private readonly faceWant = [0, 0, 0.1, 0, 0];
  /** 0..1 extra mouth opening from speech, set each frame by whoever animates the talking. */
  talk = 0;
  /** -1..1: where the eyes look, left to right. NaN lets them wander a little on their own. */
  gaze = Number.NaN;
  private exprName: Expression = 'neutral';

  /** How street crowds are built: rounded limbs and bodies (Medium and High) or plain boxes (Low). */
  static crowdDetail: 'mid' | 'box' = 'mid';

  /**
   * `low` builds plain boxes with the flat material: for figures baked into the street, riders and
   * passengers seen through windows, which are small on screen and many. `'crowd'` is for the people
   * the crowd shader walks about: rounded like everyone else (on Low, boxes), with the thigh and the
   * shin, the upper arm and the forearm as separate pieces, since the shader bends them at the knee
   * and the elbow and a sleeve in one piece would leave the shoe circling in the air.
   */
  constructor(readonly look: Look, baseMat: THREE.Material, glowMat?: THREE.Material, low: boolean | 'crowd' = false) {
    const crowd = low === 'crowd';
    const boxes = low === true || (crowd && Figure.crowdDetail === 'box');
    const flat = low !== false;
    const mat = flat ? baseMat : figureMaterial(baseMat);
    const wasLow = GeoBuilder.lowDetail;
    const wasSoft = GeoBuilder.soft;
    const wasCap = GeoBuilder.segCap;
    GeoBuilder.lowDetail = boxes;
    GeoBuilder.soft = !flat;
    GeoBuilder.segCap = crowd && !boxes ? 8 : 0;
    try {
      this.build(look, mat, glowMat, flat, crowd);
    } finally {
      GeoBuilder.lowDetail = wasLow;
      GeoBuilder.soft = wasSoft;
      GeoBuilder.segCap = wasCap;
    }
    if (!flat) this.skin(mat);
  }

  /** The whole body as one skinned mesh (null for low-detail figures, which get baked). */
  body: THREE.SkinnedMesh | null = null;
  /** Wears a sari or a habit to the ankle: walks with shorter steps. */
  private longSkirt = false;

  /**
   * Folds every body part into one skinned mesh whose bones are the joint groups, so a person is
   * one draw call (and one shadow draw) instead of a dozen, and still bends at every joint. The
   * face (it has morph targets), the eyelids (shown for a blink) and glowing parts stay separate.
   */
  private skin(mat: THREE.Material): void {
    const parts = this.meshes.filter((m) => m.material === mat && m !== this.face && m !== this.lids && m.parent);
    if (parts.length < 2) return;
    this.root.updateMatrixWorld(true);
    const bones: THREE.Object3D[] = [];
    const boneOf = (o: THREE.Object3D): number => {
      const i = bones.indexOf(o);
      return i < 0 ? bones.push(o) - 1 : i;
    };
    // Each joint blends the skin of the two bones it joins over a short band, so a bent knee, elbow,
    // shoulder, hip or waist creases smoothly instead of opening a gap like a puppet's hinge.
    // `dir` is the way the child runs from the joint (limbs hang down, the torso rises), `r` half the
    // blend band, `R` how far round the joint the blend reaches.
    const joints = [
      { c: this.shinL, p: this.legL, dir: -1, r: 0.1, R: 0.13, through: true },
      { c: this.shinR, p: this.legR, dir: -1, r: 0.1, R: 0.13, through: true },
      { c: this.foreL, p: this.armL, dir: -1, r: 0.08, R: 0.1, through: true },
      { c: this.foreR, p: this.armR, dir: -1, r: 0.08, R: 0.1, through: true },
      { c: this.armL, p: this.torso, dir: -1, r: 0.07, R: 0.11 },
      { c: this.armR, p: this.torso, dir: -1, r: 0.07, R: 0.11 },
      { c: this.legL, p: this.hips, dir: -1, r: 0.07, R: 0.12 },
      { c: this.legR, p: this.hips, dir: -1, r: 0.07, R: 0.12 },
    ]
      // Only joints whose two sides both have skin: a missing arm adds no bones.
      .filter((j) => parts.some((m) => m.parent === j.c) && parts.some((m) => m.parent === j.p))
      .map((j) => ({ ...j, ci: boneOf(j.c), pi: boneOf(j.p), inv: j.c.matrixWorld.clone().invert() }));
    const v = new THREE.Vector3();
    const geos: THREE.BufferGeometry[] = [];
    for (const m of parts) {
      const bone = m.parent!;
      const bi = boneOf(bone);
      const g = m.geometry.clone();
      g.morphAttributes = {};
      g.applyMatrix4(m.matrixWorld);
      const pos = g.getAttribute('position');
      const n = pos.count;
      const idx = new Uint16Array(n * 4);
      const wt = new Float32Array(n * 4);
      const mine = joints.filter((j) => j.ci === bi || j.pi === bi);
      for (let i = 0; i < n; i++) {
        idx[i * 4] = bi;
        wt[i * 4] = 1;
        for (const j of mine) {
          v.fromBufferAttribute(pos, i).applyMatrix4(j.inv);
          if (v.x * v.x + v.z * v.z > j.R * j.R) continue;
          const along = v.y * j.dir;
          // A part built in one piece across a joint (`through`) belongs wholly to the child past the band.
          if (along > j.r && 'through' in j && bi === j.pi) {
            idx[i * 4] = j.ci;
            break;
          }
          if (along < -j.r || along > j.r) continue;
          // 0 on the parent's side of the band, 1 on the child's, a smooth step between.
          const t = (along + j.r) / (2 * j.r);
          const w = t * t * (3 - 2 * t);
          idx[i * 4] = j.ci;
          idx[i * 4 + 1] = j.pi;
          wt[i * 4] = w;
          wt[i * 4 + 1] = 1 - w;
          break;
        }
      }
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4));
      geos.push(g);
    }
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) return;
    const body = new THREE.SkinnedMesh(merged, mat);
    body.castShadow = true;
    // The joints move every frame; the bounds come from the rest pose, padded for a swing.
    merged.computeBoundingSphere();
    if (merged.boundingSphere) merged.boundingSphere.radius += 0.6;
    // Bones are the existing joint groups: anything that animates them moves the skin.
    const skeleton = new THREE.Skeleton(bones as THREE.Bone[]);
    // The skeleton holds a small bone texture on the GPU: free it with the body, whoever disposes it.
    merged.addEventListener('dispose', () => skeleton.dispose());
    this.root.add(body);
    body.bind(skeleton, new THREE.Matrix4());
    for (const m of parts) {
      m.parent!.remove(m);
      m.geometry.dispose();
    }
    const keep = this.meshes.filter((m) => !parts.includes(m));
    this.meshes.length = 0;
    this.meshes.push(...keep, body);
    this.body = body;
  }

  /** Sets the face this figure pulls; it eases into it over a few frames unless `now`. */
  setExpression(e: Expression, now = false): void {
    this.exprName = e;
    const w = EXPRESSIONS[e];
    for (let i = 0; i < 5; i++) this.faceWant[i] = w[i]!;
    const inf = this.face?.morphTargetInfluences;
    if (now && inf) for (let i = 0; i < 5; i++) inf[i] = w[i]!;
  }

  get expression(): Expression {
    return this.exprName;
  }

  /** Eases the face towards its expression; called from pose(). */
  private stepFace(time: number): void {
    const inf = this.face?.morphTargetInfluences;
    if (!inf) return;
    for (let i = 0; i < 5; i++) {
      const want = i === 4 ? Math.min(1, this.faceWant[i]! + this.talk) : this.faceWant[i]!;
      // Speech moves the mouth fast; the rest of the face settles more slowly.
      inf[i]! += (want - inf[i]!) * (i === 4 ? 0.6 : 0.12);
    }
    // Eyes hold still, then flick to a new spot every second or two.
    const g = Number.isNaN(this.gaze) ? Math.round(Math.sin(Math.floor((time + this.blinkAt) * 0.7) * 12.9898) * 2) / 3 : this.gaze;
    inf[SHAPE_GAZE]! += (g - inf[SHAPE_GAZE]!) * 0.5;
  }

  private build(look: Look, mat: THREE.Material, glowMat: THREE.Material | undefined, low: boolean, split = false): void {
    const L = look;
    const ex = new Set(L.extras ?? []);
    const bw = L.build ?? 1;
    // A child (small, big head) keeps a child's straight build either way.
    const child = (L.height ?? 1) < 0.8;
    const fem = sexOf(L) === 'f' && !child;
    const masc = !fem && !child;
    this.sway = fem ? 1 : child ? 0.6 : 0.4;
    if (fem && !L.eyes && !low) ex.add('lashes');
    const add = (parent: THREE.Object3D, b: GeoBuilder, m: THREE.Material = mat): void => {
      const mesh = new THREE.Mesh(b.build(), m);
      mesh.castShadow = true;
      parent.add(mesh);
      this.meshes.push(mesh);
    };
    // A sari and a nun's habit both hang to the ankles and hide the legs.
    const sari = L.topStyle === 'sari' || L.topStyle === 'habit';
    this.longSkirt = sari;
    const overalls = L.topStyle === 'overalls';
    const wear = L.eyes ? 0 : L.wear ?? 0;

    // Legs: pivot at the hip joint. Thigh and shin taper; the shoe has a toe and a sole.
    for (const s of [-1, 1]) {
      const leg = s < 0 ? this.legL : this.legR;
      const shin = s < 0 ? this.shinL : this.shinR;
      leg.position.set(s * 0.12 * bw, HIP_Y, 0);
      const b = new GeoBuilder();
      b.surface = Surf.Fabric;
      const trouser = overalls ? L.top : L.legs;
      const tr = (fem ? 0.1 : 0.098) * bw;
      // One tapered sleeve of cloth from hip to ankle: the skin blend bends it at the knee, so there is
      // no seam where a thigh meets a shin.
      // (A crowd figure's thigh stops at the knee, and its shin is a piece of its own below.)
      if (split) b.limb(tr, 0.072, 0.47, 0, -0.225, 0, trouser, 1.03, 10);
      else b.limb(tr, 0.058, 0.83, 0, -0.39, 0, trouser, 1.03, 14, 0, 0, 0, 9);
      // Side seam and a pocket at the hip.
      if (!sari) {
        b.box(0.008, 0.38, 0.03, s * (tr - 0.004), -0.22, 0, shadeHex(trouser, 0.8));
        b.box(0.05, 0.01, 0.06, s * 0.05 * bw, -0.05, tr * 0.8, shadeHex(trouser, 0.72));
      }
      if (wear > 0.2 && !sari) b.ellipsoid(0.055, 0.05, 0.02, 0, -0.38, 0.066, dusty(trouser, 0.35 + wear * 0.3), 8);
      add(leg, b);
      // Knee: the shin hangs from here.
      shin.position.set(0, -0.42, 0);
      const sb = new GeoBuilder();
      sb.surface = Surf.Fabric;
      if (split) sb.limb(0.07, 0.056, 0.46, 0, -0.18, 0, trouser, 1.03, 10);
      if (!sari) sb.ring(0.066, 0.068, 0.035, 0, -0.34, 0, shadeHex(trouser, 0.78), 12);
      if (ex.has('reflective')) sb.ring(0.078, 0.08, 0.045, 0, -0.13, 0, '#d8e04a', 12);
      if (wear > 0.2 && !sari) sb.ring(0.071, 0.073, 0.12, 0, -0.27, 0, dusty(trouser, 0.3 + wear * 0.35), 12);
      if (wear > 0.7 && s < 0 && !sari) sb.ellipsoid(0.04, 0.035, 0.015, 0.01, -0.02, 0.068, L.skin, 8);
      const bare = ex.has('oneShoe') && s < 0;
      const shoe = bare ? L.skin : wear > 0.4 ? dusty(L.shoes, wear * 0.45) : L.shoes;
      sb.surface = Surf.Generic;
      sb.ellipsoid(0.074, 0.055, 0.15, 0, -0.37, 0.05, shoe, 12);
      if (!bare) {
        sb.ellipsoid(0.08, 0.016, 0.158, 0, -0.415, 0.05, shadeHex(L.shoes, 0.6), 12);
        sb.ellipsoid(0.04, 0.008, 0.05, 0, -0.32, 0.1, shadeHex(shoe, 1.3), 8, 0.4);
      }
      add(shin, sb);
      leg.add(shin);
      this.hips.add(leg);
    }

    // Torso: pivot at the waist so it can lean.
    this.torso.position.set(0, HIP_Y, 0);
    {
      const b = new GeoBuilder();
      b.surface = Surf.Fabric;
      const w = 0.5 * bw;
      const top = L.top;
      const trim = L.top2 ?? shadeHex(top, 0.75);
      // The body is turned from a profile: a woman's waist narrower than her hips and bust, a
      // man's shoulders broader than his waist. Flattened front to back like a real chest.
      const hw = w / 2;
      const dep = fem ? 0.64 : 0.62;
      const shape: Array<[number, number]> = fem
        ? [[0, -0.05], [0.85, -0.04], [1.0, 0.04], [0.97, 0.14], [0.84, 0.27], [0.88, 0.38], [0.94, 0.48], [0.96, 0.56], [0.9, 0.62], [0.72, 0.67], [0.45, 0.7], [0.2, 0.715], [0, 0.72]]
        : [[0, -0.05], [0.8, -0.04], [0.94, 0.02], [0.95, 0.12], [0.93, 0.24], [0.97, 0.38], [1.04, 0.5], [masc ? 1.12 : 1.04, 0.56], [1.02, 0.62], [0.82, 0.675], [0.5, 0.705], [0.22, 0.72], [0, 0.725]];
      const prof = shape.map(([r, y]): [number, number] => [r * hw, y]);
      const rAt = (y: number): number => {
        for (let i = 1; i < prof.length; i++) {
          const [r1, y1] = prof[i]!;
          const [r0, y0] = prof[i - 1]!;
          if (y <= y1) return r0 + ((r1 - r0) * (y - y0)) / Math.max(1e-6, y1 - y0);
        }
        return 0;
      };
      /** How far forward the chest is at (x, y), for things worn on the front. */
      const front = (x: number, y: number): number => {
        const r = rAt(y);
        return dep * Math.sqrt(Math.max(0, r * r - x * x));
      };
      /** A band right round the body at height y. */
      const wrap = (y: number, h: number, col: string, out = 0.008): void => {
        // Follows the body's taper: as wide as the chest at its top edge and at its bottom edge.
        const top = rAt(y + h / 2) + out;
        const bot = rAt(y - h / 2) + out;
        b.ring(top, rAt(y + h / 2) * dep + out, h, 0, y, 0, col, 16, bot / top - 1);
      };
      // A shirt under overalls or a sari's blouse shows above the line; the rest is the outer layer.
      const split = overalls ? 0.47 : L.topStyle === 'sari' ? 0.43 : L.topStyle === 'vest' ? 0.52 : 0;
      if (split) {
        const cut: [number, number] = [rAt(split), split];
        const upperCol = L.topStyle === 'vest' ? L.skin : trim;
        b.lathe([...prof.filter(([, y]) => y < split), cut], 0, 0, 0, top, dep, 18);
        b.lathe([cut, ...prof.filter(([, y]) => y > split)], 0, 0, 0, upperCol, dep, 18);
      } else b.lathe(prof, 0, 0, 0, top, dep, 18);
      if (fem && L.topStyle !== 'habit' && L.topStyle !== 'sari') for (const cs of [-1, 1]) b.ellipsoid(0.062, 0.055, 0.04, cs * 0.07 * bw, 0.44, front(cs * 0.07 * bw, 0.44) - 0.022, shadeHex(top, 1.03), 10);
      // Belt line.
      if (!sari && !ex.has('labcoat')) wrap(0.03, 0.05, overalls ? shadeHex(top, 0.7) : '#2a2420');
      switch (L.topStyle) {
        case 'checked':
          for (let i = -1; i <= 1; i++) wrap(0.18 + (i + 1) * 0.18, 0.03, trim, 0.004);
          for (const x of [-0.12, 0.1]) for (const zs of [-1, 1]) b.box(0.03, 0.56, 0.008, x * bw, 0.32, zs * (front(x * bw, 0.32) + 0.002), trim);
          b.box(0.16, 0.06, 0.02, 0, 0.6, 0.155, shadeHex(top, 1.15));
          // Collar points and a button line.
          for (const cs of [-1, 1]) b.box(0.08, 0.05, 0.02, cs * 0.06, 0.6, 0.162, shadeHex(trim, 0.9), 0, 0, cs * 0.5);
          for (const y of [0.18, 0.32, 0.46]) b.box(0.022, 0.022, 0.012, 0, y, 0.158, '#e8e4d8');
          break;
        case 'shirt':
        case 'office':
          b.box(0.03, 0.6, 0.01, 0, 0.32, 0.152, shadeHex(top, 0.85));
          b.box(0.18, 0.07, 0.03, 0, 0.6, 0.15, shadeHex(top, 1.1));
          b.box(0.1, 0.1, 0.01, 0.13 * bw, 0.46, 0.152, shadeHex(top, 0.9));
          break;
        case 'overalls':
          // Bib, straps and a chest pocket.
          b.box(w * 0.7, 0.3, 0.01, 0, 0.3, 0.152, shadeHex(top, 1.08));
          for (const x of [-0.13, 0.13]) b.box(0.06, 0.34, 0.01, x * bw, 0.46, 0.153, shadeHex(top, 0.7));
          b.box(0.12, 0.08, 0.012, 0, 0.36, 0.154, shadeHex(top, 0.8));
          break;
        case 'habit':
          // A plain habit: high collar, a belt cord, the long skirt below (drawn with the sari's).
          b.box(0.2, 0.07, 0.03, 0, 0.6, 0.15, shadeHex(top, 0.86));
          wrap(0.04, 0.04, shadeHex(top, 0.7));
          break;
        case 'sari': {
          // The pallu: cloth laid over the body from the right hip up across the chest to the left
          // shoulder, then hanging down the back. Built from soft overlapping pads that follow the
          // body's surface, so it lies on her instead of standing off it like a board, with the
          // border running along its lower edge.
          const border = L.top2 ?? '#d8a530';
          // A ribbon laid on the chest's surface from the right hip to the left shoulder, with the
          // border as a narrow ribbon along its lower edge.
          const path = (q: number): [number, number] => [(0.17 - q * 0.33) * bw, 0.04 + q * 0.64];
          b.add(drapeRibbon(path, front, 0.17, 0, 0.026), top, 0, 0, 0);
          b.add(drapeRibbon(path, front, 0.035, -0.07, 0.03), border, 0, 0, 0);
          for (let k = 0; k <= 6; k++) {
            const y = 0.66 - k * 0.09;
            const x = -0.14 * bw + k * 0.008;
            b.ellipsoid(0.085 * bw, 0.07, 0.02, x, y, -front(x, y) - 0.008, top, 8);
          }
          b.ellipsoid(0.085 * bw, 0.018, 0.022, -0.09 * bw, 0.1, -front(-0.09 * bw, 0.1) - 0.01, border, 6);
          break;
        }
        case 'vest':
          break;
        case 'jacket':
          b.box(0.04, 0.6, 0.01, 0, 0.32, front(0, 0.32) + 0.004, trim);
          wrap(0.62, 0.06, trim);
          if (ex.has('stripe')) wrap(0.28, 0.07, '#e8ecf0');
          b.box(0.3, 0.36, 0.01, 0, 0.34, -front(0, 0.34) - 0.004, trim);
          break;
        case 'uniform':
          b.box(0.03, 0.6, 0.01, 0, 0.32, 0.152, shadeHex(top, 0.8));
          for (const x of [-0.12, 0.12]) b.box(0.11, 0.1, 0.012, x * bw, 0.44, 0.153, shadeHex(top, 0.85));
          for (const s of [-1, 1]) b.box(0.13, 0.03, 0.2, s * 0.2 * bw, 0.64, 0, trim);
          break;
        case 'kurta':
          // A long tunic over the trousers, with a neckline slit.
          b.ring(rAt(0) + 0.012, rAt(0) * dep + 0.012, 0.26, 0, -0.1, 0, top, 16, 0.12);
          b.box(0.04, 0.2, 0.01, 0, 0.52, 0.152, trim);
          break;
        case 'school':
          b.box(0.16, 0.06, 0.03, 0, 0.6, 0.15, '#f0f0f0');
          b.box(0.03, 0.6, 0.01, 0, 0.32, 0.152, shadeHex(top, 0.85));
          b.ring(rAt(0) + 0.012, rAt(0) * dep + 0.012, 0.22, 0, -0.07, 0, L.top2 ?? '#2a3a6a', 16, 0.1);
          break;
        default:
          b.box(0.16, 0.05, 0.02, 0, 0.61, 0.15, shadeHex(top, 0.8));
      }
      if (sari && !ex.has('seated')) {
        // The long skirt hangs from the waist and hides the legs. Seated, it drapes over the lap
        // instead: the legs below are already in the sari's colour.
        // Wrapped close at the hips, falling straight and flaring a little to the ankle; oval, not
        // a tube. Pleats gathered at the front, the border at the hem.
        const hip = rAt(0) + 0.012;
        const dep2 = 0.82;
        b.lathe([[0, 0.02], [hip, 0.02], [hip * 1.04, -0.2], [hip * 1.1, -0.5], [hip * 1.2, -0.72], [hip * 1.22, -0.77], [0, -0.77]], 0, 0, 0, top, dep2, 18);
        b.lathe([[hip * 1.215, -0.69], [hip * 1.235, -0.77], [0, -0.77]], 0, 0, 0, L.top2 ?? '#d8a530', dep2 + 0.01, 18);
        for (let k = -2; k <= 2; k++) {
          const x = 0.12 * bw + k * 0.028;
          b.box(0.018, 0.7, 0.012, x, -0.39, hip * dep2 * 1.1 + 0.004, shadeHex(top, k % 2 ? 0.86 : 1.06), 0.05, 0, 0);
        }
      }
      if (ex.has('tie')) {
        b.box(0.06, 0.32, 0.02, 0, 0.42, 0.16, L.top2 ?? '#8a2a2a');
        b.box(0.08, 0.06, 0.025, 0, 0.58, 0.16, L.top2 ?? '#8a2a2a');
      }
      if (ex.has('badge')) b.box(0.07, 0.08, 0.02, -0.13 * bw, 0.46, 0.16, '#d8b040');
      if (ex.has('labcoat')) {
        // A doctor's coat: scrubs show in the open V, lapels, and tails down to the knee.
        const coat = '#f6f5f0';
        b.box(0.14, 0.22, 0.012, 0, 0.5, 0.157, L.top2 ?? '#5a8aa8');
        for (const s of [-1, 1]) {
          b.box(0.07, 0.3, 0.016, s * 0.085, 0.5, 0.16, shadeHex(coat, 0.9), 0, 0, s * -0.32);
          b.box(0.09, 0.08, 0.01, s * 0.12 * bw, -0.05, rAt(0) * dep + 0.03, shadeHex(coat, 0.86));
        }
        // The coat's tails, down to the knee, flaring a little.
        b.ring(rAt(0) + 0.018, rAt(0) * dep + 0.018, 0.5, 0, -0.2, 0, coat, 16, 0.14);
        b.box(0.01, 0.5, 0.01, 0, -0.2, rAt(0) * dep + 0.03, shadeHex(coat, 0.75));
      }
      if (ex.has('stethoscope')) {
        // Tubing over the neck, hanging down both sides of the chest to the chest piece.
        const tube = '#25292f';
        for (const s of [-1, 1]) {
          b.box(0.022, 0.024, 0.2, s * 0.12, 0.667, 0, tube);
          b.box(0.022, 0.26, 0.022, s * 0.1, 0.5, 0.168, tube, 0, 0, s * 0.18);
        }
        b.box(0.022, 0.1, 0.022, 0.07, 0.33, 0.17, tube);
        b.add(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 10), '#c0c8d0', 0.07, 0.27, 0.175, Math.PI / 2);
      }
      if (ex.has('pips')) {
        // Rank on the shoulder straps: a major's crest, and a name tape.
        for (const s of [-1, 1]) b.box(0.06, 0.02, 0.06, s * 0.2 * bw, 0.665, 0.02, '#d8b040');
        b.box(0.14, 0.035, 0.012, 0.12 * bw, 0.52, 0.157, '#2a2e22');
      }
      if (ex.has('holster')) {
        b.box(0.08, 0.16, 0.08, 0.28 * bw, -0.04, 0.02, '#2a2620');
        b.box(0.05, 0.06, 0.06, 0.28 * bw, 0.06, 0.02, '#16181c');
      }
      if (ex.has('crucifix')) {
        // A small wooden cross on a cord.
        b.box(0.012, 0.2, 0.01, 0, 0.5, 0.156, '#3a2a1e', 0, 0, 0.0);
        b.box(0.03, 0.08, 0.015, 0, 0.38, 0.16, '#8a6a3a');
        b.box(0.06, 0.02, 0.015, 0, 0.395, 0.161, '#8a6a3a');
      }
      if (ex.has('net')) {
        // A folded fishing net over the left shoulder, floats along its edge.
        b.box(0.1, 0.42, 0.26, -0.21 * bw, 0.44, 0, '#7a7a5c', 0, 0, 0.25);
        for (const z of [-0.12, 0, 0.12]) b.box(0.07, 0.07, 0.07, -0.3 * bw, 0.22, z, '#e0602a');
      }
      if (ex.has('lathi')) {
        // The constable's bamboo cane, slung at the hip.
        b.add(new THREE.CylinderGeometry(0.018, 0.018, 1.0, 6), '#b08a4a', 0.24 * bw, 0.05, 0.08, 0.35, 0, 0.12);
      }
      if (ex.has('cross')) {
        b.box(0.12, 0.035, 0.015, -0.12 * bw, 0.48, 0.156, '#c8281f');
        b.box(0.035, 0.12, 0.015, -0.12 * bw, 0.48, 0.156, '#c8281f');
      }
      if (ex.has('reflective')) {
        for (const y of [0.22, 0.42]) wrap(y, 0.05, '#d8e04a');
      }
      if (ex.has('torn')) {
        // Ripped hem and a hanging flap.
        b.box(0.14, 0.12, 0.014, 0.12 * bw, 0.04, 0.16, shadeHex(top, 0.8), 0.25, 0, 0.2);
        b.box(0.08, 0.14, 0.012, -0.15 * bw, 0.1, 0.153, shadeHex(L.skin, 0.9), 0, 0, -0.1);
        b.ellipsoid(0.06, 0.045, 0.012, 0.18 * bw, 0.35, front(0.18 * bw, 0.35) - 0.004, shadeHex(top, 0.6), 8);
      }
      if (ex.has('satchel')) {
        // A thin leather strap lying on the chest and back, shoulder to the opposite hip.
        const strap = (q: number): [number, number] => [(-0.17 + q * 0.38) * bw, 0.6 - q * 0.46];
        b.add(drapeRibbon(strap, front, 0.045, 0, 0.012), '#4e3521', 0, 0, 0);
        b.add(drapeRibbon(strap, (x, y) => -front(x, y), 0.045, 0, -0.012), '#4e3521', 0, 0, 0);
        b.box(0.12, 0.28, 0.3, 0.3 * bw, 0.06, 0, '#6b4a2f');
        b.box(0.13, 0.08, 0.31, 0.3 * bw, 0.16, 0, '#5a3e26');
      }
      if (ex.has('backpack')) {
        b.box(0.36 * bw, 0.42, 0.18, 0, 0.32, -0.24, L.top2 ?? '#c8281f');
        b.box(0.3 * bw, 0.14, 0.04, 0, 0.22, -0.34, shadeHex(L.top2 ?? '#c8281f', 0.75));
        for (const x of [-0.14, 0.14]) b.box(0.05, 0.5, 0.02, x * bw, 0.36, 0.16, '#2a2a2e');
      }
      if (ex.has('toolbelt')) {
        wrap(0.04, 0.08, '#5a3e26', 0.02);
        b.box(0.12, 0.16, 0.08, 0.2 * bw, -0.04, 0.16, '#6b4a2f');
        b.box(0.03, 0.22, 0.03, 0.22 * bw, 0.0, 0.2, '#9aa2aa');
        b.box(0.1, 0.12, 0.08, -0.2 * bw, -0.02, 0.16, '#6b4a2f');
      }
      if (ex.has('dupatta')) wrap(0.6, 0.1, L.top2 ?? '#e8c84a', 0.025);
      if (wear > 0.2) {
        // Dust streaks, then sweat under the collar and a ripped pocket.
        b.box(0.16, 0.12, 0.012, 0.1 * bw, 0.14, 0.158, dusty(top, 0.5));
        b.box(0.22, 0.16, 0.012, -0.04, 0.26, -0.158, dusty(top, 0.45));
      }
      if (wear > 0.45) {
        b.box(w * 0.5, 0.07, 0.008, 0, 0.5, front(0, 0.5) + 0.002, shadeHex(top, 0.78));
        b.box(0.1, 0.14, 0.012, -0.12 * bw, 0.36, 0.158, dusty(top, 0.55));
      }
      if (wear > 0.7) b.box(0.08, 0.12, 0.03, 0.15 * bw, 0.4, 0.165, shadeHex(top, 0.6), 0, 0, 0.4);
      add(this.torso, b);
      if (ex.has('torch') && glowMat) {
        const g = new GeoBuilder();
        g.box(0.06, 0.06, 0.03, -0.13 * bw, 0.5, 0.17, '#fff4cc');
        add(this.torso, g, glowMat);
        const t = new GeoBuilder();
        t.cylinder(0.05, 0.12, -0.13 * bw, 0.5, 0.14, '#2a2a2e', 6);
        add(this.torso, t);
      }
    }

    if (L.eyes) {
      // Grime and dark stains soaked into the clothes, front and back, and on the trousers.
      const g = new GeoBuilder();
      const w = 0.5 * bw;
      // Soaked-in stains, soft-edged and lying on the curve of the chest and back.
      // Each is a few overlapping smears in a dirty shade of the cloth, so it reads as a soaked,
      // uneven stain rather than a painted spot.
      const top = L.top;
      const stain = mixHex(shadeHex(top, 0.55), '#3a2e22', 0.45);
      const stain2 = mixHex(shadeHex(top, 0.7), '#4a3c2c', 0.4);
      g.ellipsoid(0.08, 0.1, 0.02, -0.07 * bw, 0.38, 0.13, stain, 10, 0, 0, 0.5);
      g.ellipsoid(0.05, 0.07, 0.022, -0.03 * bw, 0.3, 0.135, stain2, 8, 0, 0, -0.3);
      g.ellipsoid(0.04, 0.05, 0.02, 0.12 * bw, 0.18, 0.125, stain, 8, 0, 0, 0.9);
      g.ellipsoid(0.11, 0.07, 0.02, 0.04, 0.3, -0.13, stain2, 10, 0, 0, 0.3);
      g.ellipsoid(0.06, 0.05, 0.022, -0.06, 0.24, -0.135, stain, 8, 0, 0, -0.6);
      g.ellipsoid(w * 0.3, 0.025, 0.02, 0.05, 0.03, 0.13, stain, 10);
      add(this.torso, g);
      for (const leg of [this.legL, this.legR]) {
        const lg = new GeoBuilder();
        lg.ring(0.068, 0.07, 0.14, 0, -0.68, 0, mixHex(shadeHex(L.legs, 0.6), '#3a2e22', 0.5), 12);
        add(leg, lg);
      }
      // A dark, oily puddle of shadow at the feet, so they read as infected from far away.
      const ooze = new GeoBuilder();
      ooze.cylinder(0.42 * bw, 0.012, 0, 0.006, 0, '#1e2a16', 9);
      ooze.cylinder(0.22, 0.014, 0.28 * bw, 0.008, 0.12, '#1e2a16', 7);
      ooze.cylinder(0.16, 0.014, -0.24 * bw, 0.008, -0.2, '#1e2a16', 7);
      const m = new THREE.Mesh(ooze.build(), mat);
      this.root.add(m);
      this.meshes.push(m);
    }

    // Arms: pivot at the shoulder, hanging down. A rounded shoulder, a tapered upper arm and forearm.
    for (const s of [-1, 1]) {
      if (s > 0 && L.rightArm === false) continue;
      const arm = s < 0 ? this.armL : this.armR;
      const fa = s < 0 ? this.foreL : this.foreR;
      arm.position.set(s * SHOULDER_X * bw * (fem ? 0.88 : 1), SHOULDER_Y, 0);
      fa.position.set(0, -0.36, 0.01);
      const fb = new GeoBuilder();
      const b = new GeoBuilder();
      fb.surface = b.surface = Surf.Fabric;
      const sleeve = L.topStyle === 'vest' || L.topStyle === 'tshirt' ? null : sari ? L.top2 ?? L.top : L.top;
      const upper = sleeve ?? (L.topStyle === 'tshirt' ? L.top : L.skin);
      const thick = fem ? 0.86 : masc ? 1.08 : 1;
      const ra = 0.068 * thick;
      const rf = 0.054 * thick;
      // The whole arm, shoulder to wrist, is one piece in the colour of whatever covers the forearm;
      // the skin blend bends it at the elbow, so there is no seam there. A short sleeve goes over it.
      const covered = L.longSleeves && sleeve;
      b.surface = covered ? Surf.Fabric : L.eyes ? Surf.Rock : Surf.None;
      if (split) {
        // Upper arm from the shoulder, forearm from the elbow: the shader bends them apart.
        b.limb(covered ? ra : ra - 0.006, ra * 0.88, 0.42, 0, -0.2, 0, covered ? sleeve : L.skin, 1, 10);
        fb.surface = b.surface;
        fb.limb(ra * 0.9, rf - 0.012, 0.34, 0, -0.14, 0, covered ? sleeve : L.skin, 1, 10);
        fb.surface = Surf.Fabric;
      } else b.limb(covered ? ra : ra - 0.006, rf - 0.012, 0.66, 0, -0.3, 0, covered ? sleeve : L.skin, 1, 10, 0, 0, 0, 8);
      b.surface = Surf.Fabric;
      if (L.topStyle === 'tshirt') b.limb(ra + 0.004, ra - 0.002, 0.22, 0, -0.09, 0, L.top, 1, 10);
      else if (!covered && upper !== L.skin) b.limb(ra, ra - 0.006, 0.35, 0, -0.13, 0, upper, 1, 10);
      if (L.longSleeves && sleeve) fb.ring(rf - 0.008, rf - 0.005, 0.04, 0, -0.24, 0, shadeHex(sleeve, 0.8), 10);
      // Rolled sleeves on a short-sleeved shirt.
      else if (sleeve && !sari) b.ring(ra - 0.001, ra + 0.001, 0.05, 0, -0.285, 0, shadeHex(sleeve, 0.85), 10);
      if (ex.has('watch') && s < 0) fb.ring(rf - 0.009, rf - 0.006, 0.03, 0, -0.22, 0, '#2a2a2e', 10);
      if (wear > 0.45) fb.ellipsoid(0.035, 0.03, 0.015, 0, -0.08, rf - 0.004, dusty(L.skin, 0.4), 6);
      if (wear > 0.7 && s < 0) {
        // A bandage wrapped round the forearm.
        fb.ring(rf - 0.002, rf + 0.002, 0.09, 0, -0.12, 0, '#e8e2d4', 10);
        fb.ellipsoid(0.014, 0.012, 0.005, 0.02, -0.1, rf + 0.004, '#b04a3a', 6);
      }
      if (ex.has('reflective') && sleeve) b.ring(ra + 0.003, ra + 0.005, 0.04, 0, -0.3, 0, '#d8e04a', 10);
      // Survivors you pick up wear a bright blue band, so they never look like the infected.
      if (ex.has('armband') && s < 0) {
        b.ring(ra + 0.006, ra + 0.008, 0.07, 0, -0.14, 0, '#2a8ae0', 10);
        b.ring(ra + 0.008, ra + 0.01, 0.015, 0, -0.14, 0, '#cfeaff', 10);
      }
      // Hand: a rounded palm and a thumb.
      fb.surface = L.eyes ? Surf.Rock : Surf.None;
      fb.ellipsoid(0.044 * thick, 0.064 * (fem ? 0.92 : 1), 0.05 * thick, 0, -0.32, 0.008, L.skin, 10);
      fb.ellipsoid(0.017, 0.034, 0.019, -s * 0.038, -0.3, 0.04, shadeHex(L.skin, 0.95), 8, 0, 0, s * 0.35);
      if (L.eyes) {
        // The infected: bruised, rotting patches on the bare skin, and long grey nails.
        fb.ellipsoid(0.03, 0.045, 0.008, 0, -0.1, rf - 0.012, shadeHex(L.skin, 0.66), 8);
        fb.ellipsoid(0.02, 0.05, 0.006, s * (rf - 0.01), -0.19, 0.0, mixHex(L.skin, '#5a4a5e', 0.5), 8);
        for (const f of [-0.025, 0, 0.025]) fb.box(0.016, 0.05, 0.016, f, -0.39, 0.05, '#b8b0a0');
      }
      add(arm, b);
      add(fa, fb);
      arm.add(fa);
      this.torso.add(arm);
    }

    // Head: pivot at the neck.
    this.head.position.set(0, 0.66, 0);
    // A touch larger than life, so faces read at the distance the camera keeps.
    this.head.scale.setScalar((L.headScale ?? 1) * 1.08);
    {
      const b = new GeoBuilder();
      // The infected's skin is cracked and blotched; everyone else's is smooth (a ground texture
      // stretched over a face reads as blotches and stubble).
      b.surface = L.eyes ? Surf.Rock : Surf.None;
      const skin = L.skin;
      const H = headShape(L);
      const fz = (x: number, y: number): number => faceZ(H, x, y);
      const srx = H.rx;
      const sry = H.ry * 0.86;
      const srz = H.rz;
      const sx = 0;
      const sy = 0.19;
      const sz = 0;
      const neck = fem ? 0.05 : masc ? 0.068 : 0.058;
      b.limb(neck, neck * 1.08, 0.16, 0, 0.0, -0.01, shadeHex(skin, 0.92), 1, 10);
      if (low) b.ellipsoid(H.rx, H.ry, H.rz, 0, H.cy, 0, skin);
      else b.add(headGeometry(H), skin, 0, 0, 0);
      for (const s of [-1, 1]) {
        // Ears sit flush against the side of the head.
        b.ellipsoid(0.02, 0.04, 0.03, s * (srx - 0.004), 0.185, -0.012, shadeHex(skin, 0.95), 8, 0, s * 0.3, 0);
        if (!low) b.ellipsoid(0.008, 0.024, 0.016, s * (srx + 0.01), 0.185, -0.006, shadeHex(skin, 0.78), 6);
      }
      // The nose: a soft bridge and a rounded tip.
      b.ellipsoid(0.013, 0.034, 0.014, 0, 0.152, fz(0, 0.152) - 0.004, shadeHex(skin, 0.98), 8);
      b.ellipsoid(0.02, 0.015, 0.016, 0, 0.124, fz(0, 0.124) + 0.002, shadeHex(skin, 0.97), 8);
      if (!L.eyes) {
        for (const s of [-1, 1]) {
          const eyeX = s * EYE_X;
          const ez = fz(eyeX, EYE_Y);
          // A warm off-white, not a stark white, set into the curve of the face.
          b.ellipsoid(0.03, 0.02, 0.008, eyeX, EYE_Y, ez - 0.001, '#ece2d6', 10);
          if (low) {
            b.ellipsoid(0.015, 0.016, 0.006, eyeX, EYE_Y, ez + 0.005, '#2a1a10', 6);
            b.ellipsoid(0.033, 0.008, 0.008, eyeX, 0.245, fz(eyeX, 0.245), shadeHex(L.hair, 0.9), 6);
          } else {
            // The upper lid line and a soft shadow under the brow.
            b.ellipsoid(0.03, 0.005, 0.008, eyeX, EYE_Y + 0.016, ez + 0.002, fem ? '#1a120e' : shadeHex(skin, 0.6), 8);
            b.ellipsoid(0.032, 0.012, 0.006, eyeX, 0.232, fz(eyeX, 0.232) - 0.002, shadeHex(skin, 0.9), 8);
            b.ellipsoid(0.006, 0.004, 0.004, s * 0.012, 0.112, fz(s * 0.012, 0.112) + 0.002, shadeHex(skin, 0.55), 6);
          }
          if (ex.has('lashes')) b.ellipsoid(0.031, 0.004, 0.006, eyeX + s * 0.004, EYE_Y + 0.019, ez + 0.004, '#140e0c', 8, 0, 0, s * -0.15);
        }
        if (low) {
          // Lips and cheeks; full-detail people carry these on their moving face instead.
          b.ellipsoid(0.034, 0.009, 0.006, 0, 0.084, fz(0, 0.084) + 0.002, shadeHex(skin, 0.66), 6);
          for (const s of [-1, 1]) b.ellipsoid(0.026, 0.018, 0.006, s * 0.074, 0.135, fz(s * 0.074, 0.135) - 0.002, shadeHex(skin, 1.06), 6);
        }
        if (wear > 0.45) b.ellipsoid(0.03, 0.02, 0.006, -0.075, 0.16, fz(-0.075, 0.16), dusty(skin, 0.45), 6);
        if (wear > 0.7) b.box(0.01, 0.045, 0.006, 0.085, 0.25, fz(0.085, 0.25) + 0.002, '#9a3a2e');
      } else {
        // Sunken sockets around the glow, a gaping mouth with teeth, dark veins and a rotting cheek.
        for (const s of [-1, 1]) b.ellipsoid(0.036, 0.03, 0.008, s * EYE_X, EYE_Y, fz(s * EYE_X, EYE_Y) - 0.002, shadeHex(skin, 0.4), 8);
        b.ellipsoid(0.05, 0.03, 0.01, 0, 0.078, fz(0, 0.078) - 0.002, '#1a1010', 8);
        for (const x of [-0.03, 0, 0.03]) b.box(0.02, 0.018, 0.008, x, 0.098, fz(x, 0.098) + 0.001, '#d8d0b0');
        b.ellipsoid(0.024, 0.038, 0.008, 0.09, 0.12, fz(0.09, 0.12) - 0.002, shadeHex(skin, 0.6), 6);
        b.box(0.01, 0.09, 0.006, -0.1, 0.2, fz(-0.1, 0.2) + 0.001, '#3a4a5a');
        b.box(0.06, 0.01, 0.006, -0.06, 0.285, fz(-0.06, 0.285) + 0.001, '#3a4a5a');
        b.ellipsoid(0.045, 0.035, 0.02, -0.06, 0.29, -0.12, shadeHex(skin, 0.55), 8);
      }
      if (ex.has('moustache')) b.ellipsoid(0.05, 0.011, 0.01, 0, 0.104, fz(0, 0.104) + 0.003, L.hair, 8);
      // Stubble grows in on the road.
      if (ex.has('stubble') || (wear > 0.45 && L.extras?.includes('moustache'))) {
        b.ellipsoid(H.rx * 0.8, 0.055, 0.09, 0, 0.06, fz(0, 0.06) - 0.086, mixHex(skin, '#2a2420', 0.28), 12);
      }
      if (ex.has('beard')) {
        b.ellipsoid(H.rx * 0.84, 0.06, 0.095, 0, 0.045, fz(0, 0.045) - 0.086, L.hair, 12);
        b.ellipsoid(0.05, 0.011, 0.01, 0, 0.104, fz(0, 0.104) + 0.003, L.hair, 8);
      }
      if (ex.has('bindi')) b.ellipsoid(0.008, 0.008, 0.004, 0, 0.262, fz(0, 0.262) + 0.001, '#c8281f', 6);
      if (ex.has('glasses')) {
        const gz = fz(EYE_X, EYE_Y) + 0.018;
        if (low) {
          for (const s of [-1, 1]) b.box(0.07, 0.05, 0.01, s * EYE_X, EYE_Y, gz, '#1c1c1e');
        } else {
          // Thin round rims, so the eyes show through.
          for (const s of [-1, 1]) {
            b.add(new THREE.TorusGeometry(0.03, 0.0045, 4, 14), '#1c1c1e', s * EYE_X, EYE_Y, gz);
            b.box(0.008, 0.008, 0.14, s * (srx + 0.004), 0.215, gz - 0.07, '#1c1c1e');
          }
        }
        b.box(0.04, 0.008, 0.008, 0, EYE_Y + 0.008, gz, '#1c1c1e');
      }
      const hair = L.hair;
      // A crown of hair over the skull: it rides low at the back and leaves the face clear.
      const crown = (lift = 0, theta = 1.75, tilt = 0.55): void => b.shell(srx + 0.014, sry + 0.012 + lift, srz + 0.014, theta, tilt, sx, sy + 0.006, sz - 0.004, hair, 16);
      if (ex.has('fringe')) {
        // A child's fringe, cut straight across the forehead.
        for (const x of [-0.07, -0.025, 0.025, 0.07]) b.ellipsoid(0.034, 0.026, 0.02, x, 0.29, fz(x, 0.29) - 0.004, x === -0.025 ? shadeHex(hair, 1.12) : hair, 8);
      }
      switch (L.hairStyle) {
        case 'side':
          // Parted on the left, swept over, with a bit of height at the front.
          crown();
          b.ellipsoid(0.085, 0.024, 0.06, 0.02, 0.322, 0.06, hair, 10, 0.25, 0, -0.15);
          for (const s of [-1, 1]) b.ellipsoid(0.012, 0.03, 0.016, s * (srx - 0.002), 0.2, 0.06, hair, 6);
          if (wear > 0.7) b.ellipsoid(0.04, 0.025, 0.03, 0.06, 0.34, 0.02, hair, 6, 0.5, 0, 0.4);
          break;
        case 'short':
          crown();
          b.ellipsoid(0.08, 0.022, 0.05, 0.01, 0.315, 0.09, hair, 10, 0.3);
          break;
        case 'messy':
          crown(0.01);
          for (const [x, z, r] of [[0.06, 0.06, 0.4], [-0.05, 0.05, -0.3], [0.0, -0.06, 0.1], [0.08, -0.02, 0.6]] as const) b.ellipsoid(0.045, 0.03, 0.04, x, 0.33, z, hair, 8, 0.3, 0, r);
          break;
        case 'bun':
          crown(0, 1.85, 0.5);
          b.ellipsoid(0.062, 0.058, 0.055, 0, 0.29, -0.165, hair, 12);
          if (ex.has('pencil')) {
            // A pencil pushed through the bun: Tanvi keeps one there for marking up wiring.
            b.add(new THREE.CylinderGeometry(0.009, 0.009, 0.22, 6), '#e8b830', 0.02, 0.3, -0.17, 0.2, 0, 1.2);
            b.add(new THREE.CylinderGeometry(0.003, 0.009, 0.025, 6), '#e8d0a0', -0.1, 0.35, -0.15, 0.2, 0, 1.2);
          }
          break;
        case 'ponytail':
          crown(0, 1.85, 0.5);
          b.ellipsoid(0.022, 0.022, 0.022, 0, 0.27, -0.165, '#e04a8a', 8);
          b.ellipsoid(0.045, 0.13, 0.05, 0, 0.16, -0.2, hair, 10, -0.3);
          break;
        case 'long':
          crown(0, 1.95, 0.45);
          b.ellipsoid(0.13, 0.2, 0.06, 0, 0.1, -0.1, hair, 12);
          for (const s of [-1, 1]) b.ellipsoid(0.03, 0.15, 0.06, s * 0.12, 0.13, -0.01, hair, 8);
          break;
        case 'cap':
          crown(-0.01, 1.6, 0.4);
          b.shell(srx + 0.02, sry * 0.75, srz + 0.02, 1.45, 0.12, sx, sy + 0.075, sz, L.top2 ?? '#c8281f', 14);
          b.ellipsoid(0.11, 0.008, 0.075, 0, 0.27, 0.15, L.top2 ?? '#c8281f', 12, -0.15);
          break;
        case 'helmet':
          if (L.helmet) {
            // A rider's full helmet: a round shell, a chin guard and a dark visor.
            b.ellipsoid(0.17, 0.19, 0.18, 0, 0.21, -0.01, L.helmet, 16);
            b.ellipsoid(0.12, 0.05, 0.03, 0, 0.21, 0.158, '#1c2430', 12);
            b.ring(0.172, 0.182, 0.015, 0, 0.12, -0.01, shadeHex(L.helmet, 0.7), 16);
          } else {
            b.shell(0.155, 0.12, 0.165, 1.5, 0, 0, 0.29, 0, '#f2c230', 14);
            b.ring(0.17, 0.18, 0.012, 0, 0.29, 0.005, '#e0b020', 16, 0.1);
          }
          break;
        case 'veil': {
          // A nun's veil: a white band across the brow, the cloth over the crown and down to the shoulders.
          const v = L.cap ?? '#2a3e6a';
          b.shell(srx + 0.025, sry + 0.02, srz + 0.022, 1.9, 0.35, sx, sy + 0.005, sz - 0.01, v, 16);
          b.ring(srx + 0.02, srz + 0.016, 0.03, 0, 0.29, 0, '#f2efe6', 16);
          for (const s of [-1, 1]) b.ellipsoid(0.03, 0.2, 0.1, s * 0.15, 0.12, -0.05, v, 10);
          b.ellipsoid(0.16, 0.24, 0.06, 0, 0.07, -0.13, v, 12);
          break;
        }
        case 'topi':
          // Short hair under a white knitted skullcap.
          crown(-0.01, 1.7, 0.5);
          b.shell(srx + 0.018, sry * 0.6, srz + 0.018, 1.35, 0.05, sx, sy + 0.1, sz - 0.005, L.cap ?? '#f2efe6', 14);
          break;
        case 'turban': {
          // A tied turban, rising to a peak over the brow.
          const t = L.cap ?? '#e07a1f';
          b.ellipsoid(0.158, 0.1, 0.165, 0, 0.34, -0.01, t, 16);
          b.ellipsoid(0.12, 0.075, 0.13, 0, 0.42, -0.02, shadeHex(t, 1.06), 14);
          b.ellipsoid(0.05, 0.08, 0.02, 0, 0.38, 0.15, shadeHex(t, 0.88), 8, -0.2);
          break;
        }
        case 'headcloth': {
          // A cotton cloth knotted round the head, the tail hanging at the back; grey hair below.
          const t = L.cap ?? '#c8281f';
          crown(-0.01, 1.75, 0.55);
          b.shell(srx + 0.022, sry * 0.6, srz + 0.022, 1.25, 0.05, sx, sy + 0.1, sz, t, 14);
          b.ring(srx + 0.024, srz + 0.024, 0.04, 0, 0.29, 0, shadeHex(t, 0.82), 16);
          b.ellipsoid(0.03, 0.07, 0.015, 0.05, 0.23, -0.16, t, 8, 0.2);
          break;
        }
        case 'beret':
          // Hair pulled back into a low bun under a maroon beret, pulled down to the right.
          crown(0, 1.85, 0.5);
          b.ellipsoid(0.055, 0.05, 0.05, 0, 0.17, -0.16, hair, 10);
          {
            const c = L.cap ?? '#7a1f2b';
            b.ring(srx + 0.016, srz + 0.016, 0.03, 0, 0.3, 0, shadeHex(c, 0.6), 16);
            b.ellipsoid(0.17, 0.045, 0.165, 0.025, 0.345, -0.01, c, 16, 0, 0, -0.2);
          }
          // The cap badge over the left eye.
          b.ellipsoid(0.022, 0.026, 0.006, -0.07, 0.325, 0.148, '#d8b040', 8);
          break;
        case 'police':
          crown(-0.01, 1.6, 0.45);
          b.ellipsoid(0.15, 0.055, 0.16, 0, 0.33, 0, '#2a3450', 14);
          b.ellipsoid(0.11, 0.008, 0.07, 0, 0.29, 0.16, '#1a1e2a', 10, -0.15);
          b.ellipsoid(0.022, 0.02, 0.006, 0, 0.33, 0.158, '#d8b040', 8);
          break;
        default:
          break;
      }
      add(this.head, b);
      if (!L.eyes) {
        const lb = new GeoBuilder();
        for (const s of [-1, 1]) lb.ellipsoid(0.031, 0.021, 0.011, s * EYE_X, EYE_Y, fz(s * EYE_X, EYE_Y) + 0.004, shadeHex(skin, 0.94), 10);
        add(this.head, lb);
        this.lids = this.meshes[this.meshes.length - 1]!;
        this.lids.visible = false;
        this.lids.castShadow = false;
        if (!low) {
          this.face = faceMesh(L, mat);
          this.head.add(this.face);
          this.meshes.push(this.face);
          this.setExpression('neutral', true);
        }
      }
      if (L.eyes && glowMat) {
        const g = new GeoBuilder();
        for (const s of [-1, 1]) {
          const ez = fz(s * EYE_X, EYE_Y);
          g.ellipsoid(0.022, 0.015, 0.006, s * EYE_X, EYE_Y, ez + 0.002, L.eyes, 8);
          g.ellipsoid(0.007, 0.007, 0.004, s * EYE_X, EYE_Y, ez + 0.006, '#ffffff', 6);
        }
        add(this.head, g, glowMat);
      }
      this.torso.add(this.head);
    }

    this.hips.add(this.torso);
    this.root.add(this.hips);
    this.root.scale.set(1, L.height ?? 1, 1);
    if (L.height && L.height < 0.9) this.root.scale.set(L.height * 1.05, L.height, L.height * 1.05);
  }

  /** Poses the limbs for this frame. */
  pose(p: PoseInput): void {
    const sw = Math.sin(p.phase) * p.stride;
    const limp = p.limp ?? 0;
    const reach = p.reach ?? 0;
    // Standing still (no stride): weight shifts from foot to foot every few seconds, the head drifts.
    const idle = Math.max(0, 1 - p.stride * 3) * (1 - reach);
    const it = p.time * this.idleRate + this.blinkAt;
    const shift = (Math.sin(it * 0.55) + Math.sin(it * 0.23 + 1.3) * 0.5) * idle;
    // A long skirt (sari, habit) means short steps: the legs stay inside the cloth.
    const step = this.longSkirt ? 0.36 : 0.7;
    this.legL.rotation.set(sw * step * (1 - limp * 0.6), 0, 0.02 * shift);
    this.legR.rotation.set(-sw * step, 0, 0.02 * shift);
    // Hips bob twice per cycle and roll with each step; a limp dips on one side.
    this.hips.position.y = Math.abs(Math.cos(p.phase)) * 0.05 * p.stride - Math.max(0, -Math.sin(p.phase)) * limp * 0.06 - Math.abs(shift) * 0.008;
    this.hips.position.x = shift * 0.025;
    this.hips.rotation.set(0, -sw * 0.1 * (0.6 + this.sway * 0.4), limp * Math.sin(p.phase) * 0.06 + sw * 0.05 * this.sway - shift * 0.05);
    const breathe = Math.sin(p.time * 2.2) * 0.012;
    this.torso.rotation.x = (p.lean ?? 0) + p.stride * 0.06 + (p.slump ?? 0) * 0.2;
    // Shoulders turn against the hips; standing, the torso leans back over the planted foot.
    this.torso.rotation.y = sw * 0.12 + 0.04 * Math.sin(it * 0.31) * idle;
    this.torso.rotation.z = -this.hips.rotation.z * 0.7;
    this.torso.scale.y = 1 + breathe;
    // Each arm swings against the leg on its own side (left arm forward as the left leg goes back).
    const armSwing = sw * 0.6 * (1 - reach);
    const reachX = -reach * 1.45;
    const hang = Math.sin(it * 0.9) * 0.025 * idle;
    this.armL.rotation.set(reachX - armSwing + Math.sin(p.time * 1.7) * 0.03 * reach + hang, 0, 0.06 + (p.slump ?? 0) * 0.1 + p.stride * 0.04);
    this.armR.rotation.set(reachX + armSwing + Math.sin(p.time * 1.9 + 1) * 0.03 * reach - hang, 0, -0.06 - (p.slump ?? 0) * 0.1 - p.stride * 0.04);
    // The head stays level over the step (it counters the torso) and, standing, looks about now and then.
    const look = idle * (Math.sin(it * 0.37) * 0.22 + Math.sin(it * 0.13 + 2) * 0.12);
    this.head.rotation.set(-(p.nod ?? 0) - (p.lean ?? 0) * 0.4 + Math.sin(it * 0.29) * 0.03 * idle, sw * -0.08 - this.torso.rotation.y * 0.6 + look, (p.tilt ?? 0) - this.torso.rotation.z * 0.8);
    // Knees fold as each leg swings through; standing, the unweighted knee relaxes.
    const c = Math.cos(p.phase);
    this.shinL.rotation.x = p.stride * (0.12 + 0.9 * Math.max(0, -c)) * (1 - limp * 0.7) + Math.max(0, -shift) * 0.12;
    this.shinR.rotation.x = p.stride * (0.12 + 0.9 * Math.max(0, c)) + Math.max(0, shift) * 0.12;
    const bend = (arm: THREE.Group): number => -(0.14 + p.stride * 0.22 + Math.max(0, -arm.rotation.x) * 0.45) * (1 - reach * 0.8);
    this.foreL.rotation.x = bend(this.armL);
    this.foreR.rotation.x = bend(this.armR);
    // Blink every few seconds.
    if (this.lids) this.lids.visible = (p.time + this.blinkAt) % 3.7 < 0.12;
    this.stepFace(p.time);
  }

  /**
   * Talking with the hands, layered on top of pose(). Speech comes in beats: every 0.6 to 1.1 s a
   * new phrase starts and picks which hand (or both) comes up and how far, so no two lines look
   * alike. The head nods on each beat. `k` scales it (0 none, 1 animated), `seed` varies the person.
   */
  gesture(time: number, k: number, seed = 0): void {
    if (k <= 0) return;
    const len = 0.85;
    const beat = Math.floor(time / len + seed);
    const u = (time / len + seed) % 1;
    const r = (n: number): number => {
      const v = Math.sin((beat + seed * 7.13) * 12.9898 + n * 78.233) * 43758.5453;
      return v - Math.floor(v);
    };
    // Rise into the phrase, hold, ease off towards the next.
    const env = Math.sin(Math.min(1, u * 1.6) * Math.PI * 0.5) * (1 - Math.max(0, u - 0.75) * 1.6);
    const which = r(1);
    const both = which > 0.72;
    const right = both || which > 0.3;
    const left = both || !right;
    const up = (0.35 + r(2) * 0.45) * env * k;
    const open = (r(3) - 0.3) * 0.5 * env * k;
    const beatNod = Math.max(0, Math.sin(u * Math.PI * 2)) * 0.07 * k;
    if (right) {
      this.armR.rotation.x -= up;
      this.armR.rotation.z -= 0.15 * up + open * 0.4;
      this.foreR.rotation.x -= 0.6 * up + Math.sin(time * 9 + seed) * 0.08 * up;
    }
    if (left) {
      this.armL.rotation.x -= up * (both ? 0.8 : 1);
      this.armL.rotation.z += 0.15 * up + open * 0.4;
      this.foreL.rotation.x -= 0.6 * up + Math.sin(time * 8 + seed + 1) * 0.08 * up;
    }
    this.head.rotation.x += beatNod - 0.03 * k;
    this.head.rotation.z += (r(4) - 0.5) * 0.12 * env * k;
    this.torso.rotation.y += (right && !left ? -1 : left && !right ? 1 : 0) * 0.06 * env * k;
  }

  /** A listener's small nods and head tilt while someone else talks. */
  listen(time: number, k: number, seed = 0): void {
    if (k <= 0) return;
    const t = time + seed * 3.1;
    const nodAt = (t * 0.45) % 1;
    this.head.rotation.x += (nodAt < 0.12 ? Math.sin((nodAt / 0.12) * Math.PI) * 0.1 : 0) * k;
    this.head.rotation.z += Math.sin(t * 0.4) * 0.06 * k;
  }

  /**
   * A body knocked off its feet, `t` seconds after the hit: the torso whips, knees buckle and the
   * arms fly out as it goes over, it bounces once on landing, then the limbs settle splayed. `seed`
   * varies the sprawl so no two bodies lie the same way. The caller tips the root over.
   */
  ragdoll(t: number, seed: number): void {
    const T = 0.42;
    const f = Math.min(1, t / T);
    const ease = 1 - Math.pow(1 - f, 3);
    const mid = Math.sin(f * Math.PI);
    const land = t > T ? Math.exp(-(t - T) * 7) * Math.sin((t - T) * 26) : 0;
    const r = (k: number): number => Math.sin(seed * 12.9898 + k * 78.233);
    this.hips.position.y = 0;
    this.hips.rotation.z = r(1) * 0.15 * ease;
    this.torso.rotation.set(0.45 * mid + 0.12 * land, r(2) * 0.3 * ease, r(13) * 0.12 * ease);
    this.torso.scale.y = 1;
    this.head.rotation.set(-0.5 * mid + 0.3 * ease * r(14) + 0.3 * land, r(3) * 0.6 * ease, r(4) * 0.4 * ease);
    this.armL.rotation.set(-2.1 * ease + 0.35 * land + r(5) * 0.45 * ease, 0, 0.25 + 0.75 * ease + r(6) * 0.3 * ease);
    this.armR.rotation.set(-1.9 * ease - 0.35 * land + r(7) * 0.45 * ease, 0, -0.25 - 0.75 * ease + r(8) * 0.3 * ease);
    this.foreL.rotation.x = -0.3 - 0.6 * Math.abs(r(9)) * ease;
    this.foreR.rotation.x = -0.3 - 0.6 * Math.abs(r(15)) * ease;
    this.legL.rotation.set(0.55 * mid + (0.2 + r(10) * 0.25) * ease, 0, 0.16 * ease);
    this.legR.rotation.set(0.7 * mid + (0.05 + r(11) * 0.25) * ease, 0, -0.2 * ease);
    this.shinL.rotation.x = 0.9 * mid + 0.35 * ease * Math.abs(r(12));
    this.shinR.rotation.x = 1.1 * mid + 0.5 * ease * Math.abs(r(16));
    if (this.lids) this.lids.visible = f >= 1;
  }

  /** Puts every joint back to its rest pose (after a ragdoll took them over). */
  resetJoints(): void {
    this.hips.position.set(0, 0, 0);
    for (const g of [this.hips, this.torso, this.head, this.armL, this.armR, this.legL, this.legR, this.shinL, this.shinR, this.foreL, this.foreR]) {
      g.quaternion.identity();
    }
    this.torso.scale.y = 1;
  }

  dispose(): void {
    for (const m of this.meshes) m.geometry.dispose();
  }
}

/** Sheru: an Indian street dog, tan with a white chest, ears up, tail curled. */
export class Dog {
  readonly root = new THREE.Group();
  readonly head = new THREE.Group();
  readonly tail = new THREE.Group();
  private readonly legs: THREE.Group[] = [];
  private readonly earL = new THREE.Group();
  private readonly earR = new THREE.Group();
  private readonly meshes: THREE.Mesh[] = [];

  constructor(baseMat: THREE.Material, coat = '#c08a4a') {
    const mat = figureMaterial(baseMat);
    const add = (parent: THREE.Object3D, b: GeoBuilder): void => {
      const m = new THREE.Mesh(b.build(), mat);
      m.castShadow = true;
      parent.add(m);
      this.meshes.push(m);
    };
    const light = '#ecdcc4';
    const dark = shadeHex(coat, 0.72);
    const wasSoft = GeoBuilder.soft;
    GeoBuilder.soft = true;
    {
      const b = new GeoBuilder();
      // A rounded body: chest deeper than the waist, a darker saddle, a pale belly.
      b.ellipsoid(0.135, 0.13, 0.32, 0, 0.5, -0.01, coat, 16);
      b.ellipsoid(0.13, 0.14, 0.13, 0, 0.52, 0.22, coat, 14);
      b.ellipsoid(0.1, 0.1, 0.1, 0, 0.45, 0.27, light, 12);
      b.ellipsoid(0.11, 0.05, 0.24, 0, 0.592, -0.03, dark, 14);
      b.ellipsoid(0.095, 0.07, 0.25, 0, 0.42, -0.04, light, 12);
      add(this.root, b);
    }
    for (const [x, z] of [[-0.085, 0.22], [0.085, 0.22], [-0.085, -0.24], [0.085, -0.24]] as Array<[number, number]>) {
      const g = new THREE.Group();
      g.position.set(x, 0.42, z);
      const b = new GeoBuilder();
      const hind = z < 0;
      // A shoulder or haunch of muscle in the coat colour grows out of the body, so the leg does not
      // look pushed into it like a peg. Hind legs are thicker at the thigh and step back at the hock.
      if (hind) {
        b.ellipsoid(0.056, 0.1, 0.09, 0, -0.01, 0.0, coat, 14);
        b.limb(0.05, 0.034, 0.24, 0, -0.14, -0.012, coat, 1.15, 12, 0.18);
        b.limb(0.034, 0.026, 0.2, 0, -0.3, -0.02, light, 1.05, 10, -0.12);
      } else {
        b.ellipsoid(0.046, 0.08, 0.06, 0, -0.01, 0.0, coat, 14);
        b.limb(0.042, 0.032, 0.24, 0, -0.13, 0.004, coat, 1.1, 12);
        b.limb(0.032, 0.026, 0.22, 0, -0.29, 0.01, light, 1.05, 10);
      }
      b.ellipsoid(0.038, 0.026, 0.052, 0, -0.395, 0.02, light, 10);
      add(g, b);
      this.root.add(g);
      this.legs.push(g);
    }
    this.head.position.set(0, 0.62, 0.36);
    {
      const b = new GeoBuilder();
      b.ellipsoid(0.1, 0.095, 0.105, 0, 0.065, 0.02, coat, 16);
      b.ellipsoid(0.058, 0.048, 0.085, 0, 0.005, 0.135, light, 12);
      b.ellipsoid(0.03, 0.022, 0.02, 0, 0.035, 0.215, '#1a1412', 10);
      b.ellipsoid(0.04, 0.008, 0.05, 0, -0.03, 0.15, '#3a2420', 8);
      for (const s of [-1, 1]) {
        // Big dark eyes with a catch-light, and a pale brow spot.
        b.ellipsoid(0.019, 0.021, 0.012, s * 0.048, 0.095, 0.098, '#1a1412', 10);
        b.ellipsoid(0.006, 0.006, 0.004, s * 0.048 + 0.006, 0.103, 0.109, '#fffaf0', 6);
        b.ellipsoid(0.016, 0.01, 0.008, s * 0.048, 0.128, 0.09, light, 8);
      }
      // Red collar.
      b.box(0.2, 0.045, 0.12, 0, -0.06, -0.06, '#c8281f');
      add(this.head, b);
    }
    for (const [ear, s] of [[this.earL, -1], [this.earR, 1]] as Array<[THREE.Group, number]>) {
      ear.position.set(s * 0.07, 0.15, -0.01);
      const b = new GeoBuilder();
      b.ellipsoid(0.034, 0.062, 0.014, 0, 0.045, 0, dark, 10, 0, 0, s * -0.25);
      add(ear, b);
      this.head.add(ear);
    }
    this.root.add(this.head);
    this.tail.position.set(0, 0.6, -0.3);
    {
      const b = new GeoBuilder();
      b.limb(0.03, 0.02, 0.22, 0, 0.07, -0.05, coat, 1, 8, -0.75);
      b.ellipsoid(0.024, 0.05, 0.024, 0, 0.17, -0.1, light, 8, -0.4);
      add(this.tail, b);
    }
    GeoBuilder.soft = wasSoft;
    this.root.add(this.tail);
  }

  /** Trot cycle; `bark` lifts the head and snaps the jaw. */
  pose(phase: number, stride: number, time: number, bark: number, wag = 1): void {
    const sw = Math.sin(phase) * stride * 0.7;
    this.legs[0]!.rotation.x = sw;
    this.legs[3]!.rotation.x = sw;
    this.legs[1]!.rotation.x = -sw;
    this.legs[2]!.rotation.x = -sw;
    this.root.children[0]!.position.y = Math.abs(Math.cos(phase)) * 0.03 * stride;
    this.tail.rotation.y = Math.sin(time * (8 + wag * 6)) * 0.5 * wag;
    const b = bark > 0 ? Math.abs(Math.sin(bark * 18)) : 0;
    this.head.rotation.x = -b * 0.35 + Math.sin(time * 1.3) * 0.04;
    this.head.rotation.y = Math.sin(time * 0.7) * 0.2 * (1 - stride);
    this.earL.rotation.x = this.earR.rotation.x = -b * 0.3;
  }

  dispose(): void {
    for (const m of this.meshes) m.geometry.dispose();
  }
}

/** The family and the survivors. Colours match the comic portraits. */
export const LOOKS = {
  raj: {
    skin: '#b57d58', hair: '#1e1712', hairStyle: 'side', top: '#2f5f9a', top2: '#24497a', topStyle: 'checked',
    legs: '#2c3a5a', shoes: '#3a2a1e', extras: ['moustache', 'satchel', 'torch', 'watch'], rightArm: false, longSleeves: false,
    iris: '#2e1c10',
  },
  tanvi: {
    skin: '#c48c66', hair: '#1a1210', hairStyle: 'bun', top: '#3d5a6e', top2: '#e0602a', topStyle: 'overalls',
    legs: '#3d5a6e', shoes: '#2a2420', height: 0.95, build: 0.92, extras: ['toolbelt', 'bindi', 'lashes', 'pencil'],
    iris: '#4a2e18', lips: '#8a4a40',
  },
  lara: {
    skin: '#c99272', hair: '#1e1712', hairStyle: 'ponytail', top: '#f2c230', top2: '#c8281f', topStyle: 'tshirt',
    legs: '#4a6a9a', shoes: '#e8e4da', height: 0.66, build: 0.9, headScale: 1.28, extras: ['backpack', 'fringe', 'lashes'],
    iris: '#3a2412', lips: '#a8605a',
  },
  /** Major Kavita, who runs the Nashik camp: olive uniform, maroon beret, rank on her shoulders. */
  kavita: {
    skin: '#a8724e', hair: '#1a1410', hairStyle: 'beret', top: '#556040', top2: '#3e4630', topStyle: 'uniform',
    legs: '#4a5236', shoes: '#1c1c1e', height: 0.96, build: 0.95, extras: ['badge', 'watch', 'pips', 'holster', 'lashes'],
    longSleeves: true, iris: '#2a1a10', lips: '#7a4436',
  },
  /** Dr Meera: white coat over blue scrubs, glasses, a stethoscope round her neck. */
  meera: {
    skin: '#b98260', hair: '#1a1210', hairStyle: 'bun', top: '#f4f2ee', top2: '#4f86a6', topStyle: 'office',
    legs: '#3f6f8c', shoes: '#e8e4da', height: 0.95, build: 0.9, extras: ['glasses', 'labcoat', 'stethoscope', 'lashes', 'watch'],
    longSleeves: true, iris: '#3a2414', lips: '#8a4a42',
  },
  rider: {
    skin: '#a87452', hair: '#1a1410', hairStyle: 'cap', top: '#e0602a', top2: '#2a2a2e', topStyle: 'jacket',
    legs: '#2a2e38', shoes: '#1c1c1e', extras: ['reflective', 'beard', 'armband'], longSleeves: true,
  },
  auntie: {
    skin: '#c08866', hair: '#3a3430', hairStyle: 'bun', top: '#2f8a6a', top2: '#d8a530', topStyle: 'sari',
    legs: '#2f8a6a', shoes: '#6b4a2f', height: 0.92, build: 1.05, extras: ['bindi', 'glasses', 'armband'],
  },
  student: {
    skin: '#b98260', hair: '#1a1410', hairStyle: 'messy', top: '#7a3f8a', topStyle: 'tshirt',
    legs: '#3a4a6a', shoes: '#e8e4da', height: 0.97, build: 0.9, extras: ['backpack', 'glasses', 'armband'],
  },
  guard: {
    skin: '#9a6a4a', hair: '#2a2420', hairStyle: 'police', top: '#4a5a7a', top2: '#2a3450', topStyle: 'uniform',
    legs: '#2a3450', shoes: '#1c1c1e', build: 1.08, extras: ['moustache', 'badge', 'armband'], longSleeves: true,
  },
} satisfies Record<string, Look>;

export type SurvivorLook = 'rider' | 'auntie' | 'student' | 'guard';
export const SURVIVOR_LOOKS: SurvivorLook[] = ['rider', 'auntie', 'student', 'guard'];

/**
 * A seated passenger seen through the SUV windows: head and shoulders, built in vehicle space.
 * `wave` raises the near arm (the caller rotates the returned arm group).
 */
export function seatedFigure(look: Look, mat: THREE.Material): { root: THREE.Group; arm: THREE.Group; head: THREE.Group; fig: Figure } {
  // A full (skinned) figure, so the trouser leg bends at the knee and the thigh lies on the seat
  // instead of sticking out straight through the dashboard. Bags would poke through the seat back.
  const f = new Figure(
    { ...look, rightArm: true, extras: [...(look.extras ?? []).filter((e) => e !== 'satchel' && e !== 'backpack' && e !== 'torch'), 'seated'] },
    mat,
  );
  f.legL.rotation.x = -1.45;
  f.legR.rotation.x = -1.45;
  f.shinL.rotation.x = 1.4;
  f.shinR.rotation.x = 1.4;
  f.legL.rotation.z = 0.05;
  f.legR.rotation.z = -0.05;
  f.foreL.rotation.x = -0.7;
  f.foreR.rotation.x = -0.7;
  f.armL.rotation.x = -0.35;
  f.armR.rotation.x = -0.35;
  // Sit: drop the hips to the seat.
  f.root.position.y = -0.4 * (look.height ?? 1);
  const root = new THREE.Group();
  root.add(f.root);
  return { root, arm: f.armR, head: f.head, fig: f };
}

/** Seats the family (and up to 3 survivors, hidden at first) in the SUV, which faces -z. */
/**
 * Merges everything under `obj` into one mesh (one draw call), in `obj`'s own space. For people
 * who never move a limb, like passengers. They sit under the roof, so they cast no shadow.
 */
function bakeSeated(s: ReturnType<typeof seatedFigure>, mat: THREE.Material): THREE.Group {
  const b = new GeoBuilder();
  bakeFigure(s.fig, b, 0, 0, 0);
  const out = new THREE.Group();
  const mesh = new THREE.Mesh(b.build(), mat);
  mesh.castShadow = false;
  out.add(mesh);
  return out;
}

function bakeStill(obj: THREE.Object3D, mat: THREE.Material): THREE.Group {
  const holder = new THREE.Group();
  holder.add(obj);
  holder.updateMatrixWorld(true);
  const b = new GeoBuilder();
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.visible) b.addBuilt(m.geometry, m.matrixWorld);
  });
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) m.geometry.dispose();
  });
  const out = new THREE.Group();
  const mesh = new THREE.Mesh(b.build(), mat);
  mesh.castShadow = false;
  out.add(mesh);
  return out;
}

export function seatFamily(g: THREE.Group, mat: THREE.Material): { tanvi: THREE.Group; survivors: THREE.Group[]; all: THREE.Group[] } {
  // Each passenger is baked into a single mesh: six people and a dog cost seven draw calls, not ninety.
  const seat = (raw: THREE.Group | ReturnType<typeof seatedFigure>, x: number, y: number, z: number): THREE.Group => {
    const root = 'fig' in raw ? bakeSeated(raw, mat) : bakeStill(raw, mat);
    root.position.set(x, y, z);
    root.rotation.y = Math.PI;
    g.add(root);
    return root;
  };
  // Right-hand drive: Raj on the right.
  const raj = seat(seatedFigure(LOOKS.raj, mat), 0.42, 0.31, -0.25);
  const tanvi = seat(seatedFigure(LOOKS.tanvi, mat), -0.42, 0.33, -0.25);
  const lara = seat(seatedFigure(LOOKS.lara, mat), 0.42, 0.5, 0.8);
  const survivors = [
    seat(seatedFigure(LOOKS[SURVIVOR_LOOKS[0]!], mat), -0.42, 0.31, 0.8),
    seat(seatedFigure(LOOKS[SURVIVOR_LOOKS[1]!], mat), -0.36, 0.34, 1.65),
    seat(seatedFigure(LOOKS[SURVIVOR_LOOKS[3]!], mat), 0.36, 0.31, 1.65),
  ];
  for (const s of survivors) s.visible = false;
  // Sheru between the back seats, head up at the window.
  const dog = new THREE.Group();
  const sheru = new Dog(mat);
  sheru.pose(0, 0, 0, 0);
  sheru.root.scale.setScalar(0.9);
  sheru.root.rotation.y = Math.PI / 2;
  dog.add(sheru.root);
  const sheruSeat = seat(dog, 0.02, 0.42, 0.85);
  return { tanvi, survivors, all: [raj, tanvi, lara, sheruSeat, ...survivors] };
}

export type ZombieKind = 'walker' | 'runner' | 'brute' | 'crawler';

/** Sick green-grey skin, darker and greener than any living person in the game. */
// Ashen, bloodless skin with a faint grey-green cast, not cartoon green.
const ZOMBIE_SKINS = ['#8c9484', '#7f8b79', '#979584', '#86907f', '#8e8a7b'];

/** Clothes worn for days: faded, dirty, browner. */
function grimy(hex: string): string {
  const c = new THREE.Color(hex);
  c.lerp(new THREE.Color('#4a4434'), 0.38);
  c.multiplyScalar(0.86);
  return `#${c.getHexString()}`;
}
/** Who they were: office worker, sari, vest, delivery rider, nurse, school kid, police, builder. */
const ZOMBIE_OUTFITS: Array<Omit<Look, 'skin'>> = [
  { hair: '#2a2420', hairStyle: 'messy', top: '#c8d0d8', top2: '#5a2a2a', topStyle: 'office', legs: '#2c3140', shoes: '#1c1c1e', extras: ['tie', 'torn'] },
  { hair: '#2a2420', hairStyle: 'long', top: '#8a3a5a', top2: '#c8a040', topStyle: 'sari', legs: '#8a3a5a', shoes: '#4a3a2a', extras: [] },
  { hair: '#1e1a16', hairStyle: 'bald', top: '#d8d4c8', topStyle: 'vest', legs: '#4a4038', shoes: '#3a2a1e', extras: ['oneShoe', 'torn'] },
  { hair: '#1a1410', hairStyle: 'messy', top: '#e0602a', top2: '#2a2a2e', topStyle: 'jacket', legs: '#2a2e38', shoes: '#1c1c1e', extras: ['reflective', 'torn'] },
  { hair: '#2a2420', hairStyle: 'bun', top: '#8ac8c0', topStyle: 'shirt', legs: '#8ac8c0', shoes: '#e8e4da', extras: ['cross', 'torn'] },
  { hair: '#1e1712', hairStyle: 'messy', top: '#e8ecf0', top2: '#2a3a6a', topStyle: 'school', legs: '#2a3a6a', shoes: '#1c1c1e', extras: ['backpack', 'oneShoe'] },
  { hair: '#2a2420', hairStyle: 'police', top: '#b8a070', top2: '#5a4a30', topStyle: 'uniform', legs: '#b8a070', shoes: '#1c1c1e', extras: ['badge', 'torn'] },
  { hair: '#2a2420', hairStyle: 'helmet', top: '#4a5a7a', topStyle: 'tshirt', legs: '#3a3a3e', shoes: '#5a3e26', extras: ['reflective', 'torn'] },
  // 8 on: more of the city that was. A woman in a kurta, a fisherman, an office woman, an auto
  // driver in khaki, an old man in white, a girl in a salwar suit, a woman in a nightie, a cook.
  { hair: '#1a1410', hairStyle: 'long', top: '#2e7d6b', top2: '#d8a530', topStyle: 'kurta', legs: '#e8e0d0', shoes: '#4a3a2a', extras: ['dupatta', 'torn'], sex: 'f' },
  { hair: '#8a8478', hairStyle: 'headcloth', cap: '#b03a2e', top: '#e8e4dc', topStyle: 'vest', legs: '#3a6a9a', shoes: '#5a4030', extras: ['oneShoe', 'stubble'], sex: 'm' },
  { hair: '#1a1410', hairStyle: 'ponytail', top: '#f0eee8', top2: '#2a3450', topStyle: 'office', legs: '#2a3450', shoes: '#1c1c1e', extras: ['torn', 'watch'], sex: 'f' },
  { hair: '#1a1410', hairStyle: 'short', top: '#b49a62', topStyle: 'shirt', legs: '#b49a62', shoes: '#3a2a1e', extras: ['moustache', 'torn'], sex: 'm' },
  { hair: '#d0ccc4', hairStyle: 'bald', top: '#f2efe6', topStyle: 'kurta', legs: '#f2efe6', shoes: '#4a3a2a', extras: ['glasses', 'oneShoe'], sex: 'm' },
  { hair: '#1e1712', hairStyle: 'ponytail', top: '#d84a7a', top2: '#f2c230', topStyle: 'kurta', legs: '#d84a7a', shoes: '#e8e4da', extras: ['dupatta'], sex: 'f' },
  { hair: '#2a2420', hairStyle: 'bun', top: '#7a8ac0', topStyle: 'sari', legs: '#7a8ac0', shoes: '#6b4a2f', extras: ['torn'], sex: 'f' },
  { hair: '#1a1410', hairStyle: 'cap', top2: '#f2efe6', top: '#f2efe6', topStyle: 'jacket', legs: '#2c3140', shoes: '#1c1c1e', extras: ['torn', 'stubble'], sex: 'm' },
];

/** The infected: body by type, clothes by variant. Brutes wear the heavy outfits. */
export function zombieLook(kind: ZombieKind, variant: number): Look {
  const pool = kind === 'brute' ? [2, 6, 7, 3, 9, 11, 15] : kind === 'runner' ? [0, 3, 5, 4, 1, 8, 10, 13] : kind === 'crawler' ? [0, 2, 4, 6, 12, 14] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
  const o = ZOMBIE_OUTFITS[pool[variant % pool.length]!]!;
  const skin = ZOMBIE_SKINS[variant % ZOMBIE_SKINS.length]!;
  const extras = [...(o.extras ?? [])];
  if (kind === 'walker' && !extras.includes('oneShoe') && variant % 2) extras.push('oneShoe');
  return {
    ...o,
    top: grimy(o.top),
    top2: o.top2 ? grimy(o.top2) : undefined,
    legs: grimy(o.legs),
    shoes: grimy(o.shoes),
    skin,
    extras,
    // Walkers glow acid green, runners yellow, brutes red.
    // Milky eyes with a dull tint of the type's colour: still readable, less like a toy.
    eyes: mixHex(kind === 'runner' ? '#ffd23a' : kind === 'brute' ? '#ff4a2a' : kind === 'crawler' ? '#8affd8' : '#c8ff5a', '#e6e8d8', 0.45),
    // No two of a kind quite the same size.
    build: (kind === 'brute' ? 1.45 : kind === 'runner' ? 0.82 : 1) * (0.92 + ((variant * 37) % 17) / 100),
    height: (kind === 'brute' ? 1.14 : kind === 'runner' ? 0.96 : 1) * ((o.sex ?? sexOf({ ...o, skin } as Look)) === 'f' ? 0.94 : 1) * (0.97 + ((variant * 53) % 7) / 100),
    longSleeves: o.topStyle === 'uniform' || o.topStyle === 'jacket',
  };
}

/** Per-type movement: how they walk, reach and lean. */
export function zombiePose(f: Figure, kind: ZombieKind, phase: number, time: number, s: { lunge: number; stagger: number; windup: number; move?: number }): void {
  const reach = kind === 'runner' ? 0.45 : kind === 'brute' ? 0.55 : 0.85;
  const lean = kind === 'runner' ? 0.5 : kind === 'brute' ? 0.22 : 0.34;
  const limp = kind === 'walker' ? 0.75 : 0;
  let nod = 0;
  let r = reach;
  let l = lean;
  if (s.lunge > 0) {
    // Rear back, then throw forward as the windup runs out.
    const k = 1 - s.lunge / s.windup;
    l = k < 0.55 ? lean - 0.35 * (k / 0.55) : lean + 0.5;
    r = k < 0.55 ? 0.3 : 1;
  }
  if (s.stagger > 0) nod = 0.7 * Math.min(1, s.stagger / 0.2);
  const move = s.move ?? 1;
  f.pose({ phase, stride: (kind === 'brute' ? 0.7 : 1) * move, time, reach: r, lean: l, limp: limp * move, nod, tilt: kind === 'walker' ? 0.35 : 0.15 });
  // Hunched: the head hangs forward and lolls.
  f.head.rotation.x += 0.28 + Math.sin(time * 1.7 + phase * 0.3) * 0.08;
  f.head.rotation.z += Math.sin(time * 1.1 + phase) * 0.12;
  if (s.stagger > 0) f.torso.rotation.x -= 0.4 * Math.min(1, s.stagger / 0.2);
  if (kind === 'brute') {
    // Arms swing wide and heavy instead of reaching.
    f.armL.rotation.z = 0.35 + Math.sin(phase) * 0.15;
    f.armR.rotation.z = -0.35 + Math.sin(phase) * 0.15;
  }
  if (kind === 'runner') {
    // Low and jerky: snap the head.
    f.head.rotation.z += Math.sin(time * 17) * 0.08;
  }
  if (kind === 'crawler') {
    // Face down on the floor, hauling itself along hand over hand, legs dragging behind.
    const pull = Math.sin(phase);
    f.hips.rotation.set(1.42, 0, Math.sin(phase * 0.5) * 0.06);
    f.hips.position.set(0, 0.2, -0.85);
    f.torso.rotation.set(-0.08 + (s.lunge > 0 ? -0.35 : 0), pull * 0.1, 0);
    f.head.rotation.set(-0.9, Math.sin(time * 1.3) * 0.25, 0);
    f.armL.rotation.set(-2.7 + pull * 0.55, 0, 0.25);
    f.armR.rotation.set(-2.7 - pull * 0.55, 0, -0.25);
    f.foreL.rotation.x = -0.4 - Math.max(0, pull) * 0.6;
    f.foreR.rotation.x = -0.4 - Math.max(0, -pull) * 0.6;
    f.legL.rotation.set(0.08, 0, 0.12);
    f.legR.rotation.set(0.04, 0, -0.1);
    f.shinL.rotation.x = 0.25 + Math.max(0, pull) * 0.2;
    f.shinR.rotation.x = 0.4;
  }
}

/** Bakes a posed figure into a static builder (for road obstacles), at (x, z) turned by ry. */
/** A copy of a morphing face with its current shape weights applied and the targets dropped. */
export function frozenFace(m: THREE.Mesh): THREE.BufferGeometry {
  const g = m.geometry.clone();
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const targets = g.morphAttributes.position ?? [];
  const inf = m.morphTargetInfluences ?? [];
  targets.forEach((t, k) => {
    const w = inf[k] ?? 0;
    if (!w) return;
    for (let i = 0; i < pos.array.length; i++) (pos.array as Float32Array)[i]! += (t.array[i] as number) * w;
  });
  g.morphAttributes = {};
  g.morphTargetsRelative = false;
  return g;
}

/** A plain copy of a skinned body (one bone per vertex) as it is posed right now. */
function posedBody(body: THREE.SkinnedMesh): THREE.BufferGeometry {
  const src = body.geometry;
  const g = src.clone();
  g.deleteAttribute('skinIndex');
  g.deleteAttribute('skinWeight');
  body.skeleton.update();
  const mats = body.skeleton.bones.map((bone, i) =>
    new THREE.Matrix4().multiplyMatrices(body.bindMatrixInverse, bone.matrixWorld).multiply(body.skeleton.boneInverses[i]!).multiply(body.bindMatrix),
  );
  const nmats = mats.map((m) => new THREE.Matrix3().getNormalMatrix(m));
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const nor = g.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const idx = src.getAttribute('skinIndex');
  const wt = src.getAttribute('skinWeight');
  const v = new THREE.Vector3();
  const a = new THREE.Vector3();
  const o = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    // Blend the two bones a joint shares, as the GPU does, so a bent knee bakes as a smooth bend.
    const b0 = idx.getX(i);
    const b1 = idx.getY(i);
    const w0 = wt.getX(i);
    const w1 = wt.getY(i);
    o.fromBufferAttribute(pos, i);
    v.copy(o).applyMatrix4(mats[b0]!).multiplyScalar(w0);
    if (w1 > 0) v.add(a.copy(o).applyMatrix4(mats[b1]!).multiplyScalar(w1));
    pos.setXYZ(i, v.x, v.y, v.z);
    if (nor) {
      o.fromBufferAttribute(nor, i);
      v.copy(o).applyMatrix3(nmats[b0]!).multiplyScalar(w0);
      if (w1 > 0) v.add(a.copy(o).applyMatrix3(nmats[b1]!).multiplyScalar(w1));
      v.normalize();
      nor.setXYZ(i, v.x, v.y, v.z);
    }
  }
  return g;
}

export function bakeFigure(f: Figure, b: GeoBuilder, x: number, z: number, ry: number): void {
  const holder = new THREE.Group();
  holder.position.set(x, 0, z);
  holder.rotation.y = ry;
  holder.add(f.root);
  holder.updateMatrixWorld(true);
  f.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible) return;
    if (m === f.body) {
      // The skin is stored in its rest pose: bake each part where its joint has it now.
      const g = posedBody(f.body);
      b.addBuilt(g, m.matrixWorld);
      g.dispose();
    } else if (m === f.face) {
      // Freeze the face as it is now: a plain copy with the shapes applied.
      const g = frozenFace(m);
      b.addBuilt(g, m.matrixWorld);
      g.dispose();
    } else {
      b.addBuilt(m.geometry, m.matrixWorld);
    }
  });
  f.dispose();
}


/**
 * A strip of cloth lying on a body: `path(q)` gives its centre line (x, y) for q in 0..1, `surf`
 * how far forward the body is at (x, y). The strip is `w` wide, its centre shifted `off` across
 * the line, and floats `lift` off the surface. Both faces are built, so it shows from either side.
 */
function drapeRibbon(path: (q: number) => [number, number], surf: (x: number, y: number) => number, w: number, off: number, lift: number): THREE.BufferGeometry {
  const N = 18;
  const pos: number[] = [];
  const pt = (q: number, side: number): THREE.Vector3 => {
    const [x0, y0] = path(q);
    const [x1, y1] = path(Math.min(1, q + 0.01));
    const [x2, y2] = path(Math.max(0, q - 0.01));
    // Across the strip: perpendicular to its direction in the x-y plane.
    let dx = x1 - x2;
    let dy = y1 - y2;
    const l = Math.hypot(dx, dy) || 1;
    dx /= l;
    dy /= l;
    const k = off + side * w * 0.5;
    const x = x0 - dy * k;
    const y = y0 + dx * k;
    return new THREE.Vector3(x, y, surf(x, y) + lift);
  };
  for (let i = 0; i < N; i++) {
    const a0 = pt(i / N, -1);
    const a1 = pt(i / N, 1);
    const b0 = pt((i + 1) / N, -1);
    const b1 = pt((i + 1) / N, 1);
    for (const v of [a0, b0, a1, a1, b0, b1, a0, a1, b0, a1, b1, b0]) pos.push(v.x, v.y, v.z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
