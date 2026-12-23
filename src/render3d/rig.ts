import * as THREE from 'three';
import { SHADOW_ONLY, contactShadow } from './shadows';
import { DogBody, type DogCoat } from './dogBody';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeoBuilder } from './geo';
import { addSurfaces, Surf } from './surfaces';
import { HUMAN_BONES, HUMAN_MORPHS, humanBody, type FaceData } from './human';
import { driveFace, faceMaterial, faceOffset, noFace, RELAXED, type Curl } from './faceMorph';
import { bodySpecFor, dressBody, type Dressed } from './dress';
import { humanKit } from './kit';
import { finishedBody, keepBody, shareGeometry, type FinishedBody } from './bodyCache';
import { BAND, CLOTH_UV, EYE_UV, FLOW_UV, HAIR_UV, SKIN_UV, hairAtlas } from './hair';
import { SKIN_COLS } from './skinData';
import { SOFT_CLOSE_LIGHT } from './finish';
import { frameOf } from './driverArms';
import { placeHand, type HandPlace } from './limbs';
import { driverSeat, passengerSeat, sitting, takeSeat, type SeatPose } from './seating';
import { handsFor, PLAIN_TRUNK, type Hands, type Stance, type Trunk } from './stances';

/**
 * Jointed low-poly people and a dog. Each figure is a small tree of groups (hips, torso, head,
 * arms, legs) so walking, swinging, reaching and falling move the limbs, not the whole block.
 * Every part is one merged mesh with vertex colours; a figure is about 12 draw calls.
 */

export type HairStyle = 'short' | 'side' | 'bun' | 'ponytail' | 'messy' | 'bald' | 'cap' | 'helmet' | 'long' | 'police' | 'beret' | 'veil' | 'topi' | 'gandhi' | 'turban' | 'headcloth' | 'braid' | 'braids' | 'french' | 'bangs';
export type TopStyle = 'shirt' | 'checked' | 'overalls' | 'tshirt' | 'sari' | 'vest' | 'jacket' | 'uniform' | 'office' | 'kurta' | 'school' | 'habit';
export type Extra =
  | 'satchel' | 'backpack' | 'toolbelt' | 'moustache' | 'beard' | 'torch' | 'tie' | 'glasses' | 'dupatta' | 'bindi'
  | 'badge' | 'torn' | 'oneShoe' | 'cross' | 'stripe' | 'reflective' | 'armband' | 'stubble' | 'watch'
  // Signature details of the main characters.
  | 'scarf' | 'lashes' | 'pencil' | 'fringe' | 'stethoscope' | 'labcoat' | 'pips' | 'holster'
  // Trades of the people met on the road.
  | 'crucifix' | 'net' | 'lathi' | 'pearls'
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
  /** Colour of a scarf. */
  scarf?: string;
  /** Colour of a beret, police cap, turban, headcloth or veil, where the style has a default. */
  cap?: string;
  /** Hands closed for good round something held. */
  fist?: 'R' | 'both';
  /** Body shape: a woman's (narrower shoulders, waist, hips, softer jaw) or a man's. Guessed when unset. */
  sex?: 'f' | 'm';
}

const FEMININE_HAIR: ReadonlySet<HairStyle> = new Set(['bun', 'ponytail', 'long', 'veil', 'braid', 'braids', 'french', 'bangs']);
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
export type Expression = 'neutral' | 'warm' | 'sad' | 'tense' | 'afraid' | 'angry' | 'curious';
/** Shape weights per expression: [browUp, browKnit, smile, frown, open]. */
export const EXPRESSIONS: Record<Expression, readonly [number, number, number, number, number]> = {
  neutral: [0, 0, 0.1, 0, 0],
  warm: [0.25, 0, 0.9, 0, 0.05],
  sad: [0.9, 0, 0, 0.75, 0],
  tense: [0.15, 0.75, 0, 0.35, 0],
  afraid: [1, 0, 0, 0.4, 0.45],
  angry: [0, 1, 0, 0.6, 0.15],
  /** Asking: brows up, a hint of a smile, the mouth just parted. */
  curious: [0.55, 0, 0.15, 0, 0.05],
};
/** Morph targets on the face mesh: the five shapes above, then the eyes looking right. */
const SHAPE_GAZE = 5;

interface FaceParams { bu: number; bk: number; sm: number; fr: number; op: number; gx: number }

/**
 * The rounded head: one smooth ellipsoid (centre height `cy`, radii rx, ry, rz) whose lower half
 * narrows toward the chin by `taper`, so the jaw grows out of the skull with no seam.
 */
export interface HeadShape { cy: number; rx: number; ry: number; rz: number; taper: number; jaw: number }

export function headShape(L: Look): HeadShape {
  const child = (L.height ?? 1) < 0.8;
  const fem = sexOf(L) === 'f' && !child;
  const masc = !fem && !child;
  // A woman's jaw narrows to a soft chin; a man's stays broader and squarer.
  // Storybook proportions: a round, full skull and soft cheeks; the jaw tapers gently, never to a point.
  return { cy: 0.17, rx: fem ? 0.132 : masc ? 0.138 : 0.136, ry: 0.176, rz: 0.152, taper: fem ? 0.34 : masc ? 0.24 : 0.3, jaw: child ? 0.84 : 0.9 };
}

/** Width and depth factors of the head at normalised height Y (-1 chin to 1 crown). */
function headScaleAt(H: HeadShape, Y: number): [number, number] {
  return Y >= 0 ? [1, 1] : [1 - H.taper * Y * Y * (1.25 - 0.25 * Math.abs(Y)) + 0.05 * Math.sin(Math.PI * Math.min(1, -Y * 1.6)) * (1 + Y), 1 - 0.16 * Y * Y];
}

/** The head as one smooth mesh, built from the same shape `faceZ` reads. */
function headGeometry(H: HeadShape, seg = 28): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.78));
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const Y = p.getY(i);
    const [kx, kz] = headScaleAt(H, Y);
    p.setXYZ(i, p.getX(i) * H.rx * kx, H.cy + Y * H.ry * (Y < 0 ? H.jaw : 1), p.getZ(i) * H.rz * kz);
  }
  g.computeVertexNormals();
  // Soft face normals: the cheeks and jaw shade as if the face were one round ball, the way a
  // painted storybook face is lit, so the lower face never drops into a dark band that reads as a
  // beard from across the street.
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const o = new THREE.Vector3();
  for (let i = 0; i < n.count; i++) {
    const front = Math.max(0, p.getZ(i) / H.rz);
    o.set(p.getX(i) / H.rx, ((p.getY(i) - H.cy) / H.ry) * 0.45, p.getZ(i) / H.rz).normalize();
    v.set(n.getX(i), n.getY(i), n.getZ(i)).lerp(o, 0.7 * front).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

/** How far forward the face is at (x, y): where a feature drawn on the skin should sit. */
export function faceZ(H: HeadShape, x: number, y: number): number {
  const Y = (y - H.cy) / (H.ry * (y < H.cy ? H.jaw : 1));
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
    // (Smaller than before, so a little of the eye's white shows round it: alive, not doll-like.)
    b.ellipsoid(0.0172, 0.0182, 0.006, ex, EYE_Y + 0.001, ez + 0.006, iris, 10);
    b.ellipsoid(0.0078, 0.0084, 0.004, ex, EYE_Y + 0.001, ez + 0.0095, '#120c08', 8);
    b.ellipsoid(0.0042, 0.0042, 0.003, ex + 0.0055, EYE_Y + 0.0075, ez + 0.0125, '#fffaf0', 6);
    // Brows: worry lifts the inner ends, a frown of concentration pulls them down and in.
    const rz = -s * 0.38 * f.bu + s * 0.34 * f.bk;
    const bx = s * (0.06 - 0.006 * f.bk);
    const by = 0.245 + 0.01 * f.bu - 0.008 * f.bk;
    b.ellipsoid(0.034, 0.0085, 0.008, bx, by, faceZ(H, bx, 0.245) + 0.002, shadeHex(L.hair, 0.9), 8, 0, -s * 0.25, rz);
  }
  // Women's lips a little rosier than the skin; men's just a darker shade of it.
  const lip = L.lips ? mixHex(L.lips, skin, 0.35) : sexOf(L) === 'f' && !L.eyes ? mixHex(shadeHex(skin, 0.86), '#c0606a', 0.28) : shadeHex(skin, 0.84);
  const smileUp = 0.016 * f.sm - 0.012 * f.fr;
  const mz = faceZ(H, 0, 0.082);
  // The inside of the mouth and the teeth show as the lips part.
  b.ellipsoid(0.03, 0.003 + 0.02 * f.op, 0.004, 0, 0.081 - 0.014 * f.op, mz - 0.001, '#4a2420', 8);
  b.ellipsoid(0.023, 0.006, 0.003, 0, 0.086 - 0.003 * f.op, mz - 0.0045 + 0.0045 * f.op, '#ece6da', 8);
  // Lips lie close on the face: a thin upper lip, a fuller lower one, neither standing proud.
  b.ellipsoid(0.029 + 0.006 * f.sm, 0.0055, 0.0042, 0, 0.0875 + 0.002 * f.op + 0.003 * f.sm, mz - 0.0008, lip, 10);
  b.ellipsoid(0.025 + 0.005 * f.sm, 0.0068, 0.0048, 0, 0.0765 - 0.026 * f.op + 0.004 * f.sm, mz - 0.0012, shadeHex(lip, 1.1), 10);
  for (const s of [-1, 1]) {
    const cx = s * (0.031 + 0.008 * f.sm);
    b.ellipsoid(0.008, 0.0045, 0.005, cx, 0.082 + smileUp - 0.008 * f.op, faceZ(H, cx, 0.082) + 0.001, lip, 6, 0, 0, s * (0.85 * f.sm - 0.6 * f.fr));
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

/** Whether the eyelids are closed `u` seconds into a person's own blink clock. */
export function blinking(u: number): boolean {
  const slot = 3.4;
  const n = Math.floor(u / slot);
  const h = Math.sin(n * 91.345 + 3.7) * 43758.5453;
  const r = h - Math.floor(h);
  // One blink somewhere in each slot; one slot in five blinks twice.
  const at = u - (n * slot + r * 2.6);
  return (at >= 0 && at < 0.11) || (r > 0.8 && at >= 0.26 && at < 0.36);
}

export type { Stance } from './stances';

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
export const SHOULDER_Y = 0.525;
export const SHOULDER_X = 0.31;
const HIP_Y = 0.84;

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
  /** The limp is on the right leg instead. */
  limpRight?: boolean;
  /** Shoulders slump when hurt (0..1). */
  slump?: number;
  /**
   * Running (0..1) on top of a full stride: longer steps, knees folding high behind, the body
   * pitched forward, elbows bent tight and pumping, and a higher bounce.
   */
  run?: number;
  /** How fast the body is turning (radians a second, + to the left): the head and shoulders lead into it. */
  turn?: number;
  /**
   * Small things people do standing about (0 none, 1 full): look back over a shoulder, rub the
   * neck, roll the shoulders, wipe the brow. Off by default: dialogue scenes and baked statues
   * pose the arms themselves.
   */
  fidget?: number;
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
    skinShading(m);
    FIG_MATS.set(mat, m);
  }
  return m;
}

/**
 * A relaxed hand hanging at the side, palm to the thigh: a flat palm, four fingers in a row from
 * front to back, curled a little towards the palm, and the thumb in front. `s` is the side (-1
 * left), `k` the hand's length.
 */
/** Where the fingers bend at the knuckles, in forearm space. */
function knuckleAt(s: number, k: number): THREE.Vector3 {
  return new THREE.Vector3(-s * 0.004, -0.29 - 0.048 * k, 0.004);
}

function hand(b: GeoBuilder, s: number, thick: number, k: number, skin: string, claws: boolean, fingers: GeoBuilder = b): void {
  const y0 = -0.29;
  b.ellipsoid(0.023 * thick, 0.052 * k, 0.043 * thick, 0, y0 - 0.015, 0.004, skin, 10);
  // Knuckles fold the fingers in from the palm's lower edge.
  const knuckle = shadeHex(skin, 0.97);
  const lens = [0.062, 0.07, 0.066, 0.052];
  for (let i = 0; i < 4; i++) {
    const z = (0.024 - i * 0.0155) * thick + 0.004;
    const len = lens[i]! * k * 0.92;
    const r = (i === 3 ? 0.0095 : 0.0108) * thick;
    const top = y0 - 0.048 * k;
    const curl = -s * (0.18 + i * 0.04);
    // Rotated about its middle: shift it so the base stays at the knuckle.
    const cx = Math.sin(curl) * len * 0.5;
    fingers.limb(r, r * 0.82, len, -s * 0.004 - cx, top - Math.cos(curl) * len * 0.5, z, i % 2 ? skin : knuckle, 0.9, 6, 0, 0, curl);
    if (claws) fingers.ellipsoid(r * 0.9, 0.012, r * 0.6, -s * 0.004 - cx * 2.1, top - Math.cos(curl) * len - 0.006, z, '#b8b0a0', 5);
  }
  // The thumb: from the heel of the palm, forward and down.
  b.ellipsoid(0.016 * thick, 0.026, 0.02 * thick, -s * 0.012, y0 - 0.008, 0.032 * thick, knuckle, 8);
  b.limb(0.011 * thick, 0.009 * thick, 0.05 * k, -s * 0.018, y0 - 0.04, 0.052 * thick, skin, 1, 6, -0.45, 0, -s * 0.2);
}

/** Which way hair is combed: the crown whorl, swept back to a bun or tail, or parted on the left. */
type Comb = 'whorl' | 'back' | 'part';
const COMB: Partial<Record<HairStyle, Comb>> = { short: 'whorl', messy: 'whorl', side: 'part', bun: 'back', ponytail: 'back', long: 'back', braid: 'back', braids: 'back', french: 'back', bangs: 'back', beret: 'back', police: 'whorl', cap: 'whorl', topi: 'whorl', headcloth: 'back' };

/**
 * Locks of hair laid over the crown, each a long thin lens lying on the scalp along the way the
 * hair is combed, in a few shades of the hair colour lit brighter on top. They break up the smooth
 * cap of the crown into strands. Stops at the hairline in front, above the ears and at the nape;
 * a hat (`under`) leaves only the hair below its band.
 */
function hairLocks(b: GeoBuilder, comb: Comb, hair: string, R: THREE.Vector3, c: THREE.Vector3, messy: number, under: number, count = 44): void {
  const n = new THREE.Vector3();
  const p = new THREE.Vector3();
  const flow = new THREE.Vector3();
  const xa = new THREE.Vector3();
  const t = new THREE.Vector3();
  const d = new THREE.Vector3();
  const sn = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    // An even spread over the crown (a golden-angle spiral), denser at the top.
    const u = (i + 0.5) / count;
    const th = Math.acos(1 - u * 1.45);
    const ph = i * 2.39996 + 0.3;
    const cp = Math.cos(ph);
    const hairline = 1.08 - 0.3 * cp + 0.42 * Math.max(0, -cp);
    if (th > hairline || th < under) continue;
    n.set(Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * cp);
    p.set(c.x + R.x * n.x, c.y + R.y * n.y, c.z + R.z * n.z);
    n.set(n.x / R.x, n.y / R.y, n.z / R.z).normalize();
    // The way this lock runs.
    if (comb === 'back') flow.set(0, -0.2, -1);
    else if (comb === 'part') flow.set(p.x > -0.04 ? 1 : -1, -0.5, p.z > 0.04 ? 0.2 : -0.6);
    else flow.set(p.x - c.x, 0, p.z - (c.z - 0.06)).add(new THREE.Vector3(0, -0.4, 0));
    const h = Math.sin(i * 12.9898) * 43758.5453;
    const r = h - Math.floor(h);
    flow.x += (r - 0.5) * (0.4 + messy);
    flow.z += (Math.sin(i * 7.1) * 0.5) * (0.2 + messy);
    flow.addScaledVector(n, -flow.dot(n)).normalize();
    xa.crossVectors(n, flow).normalize();
    const g = new THREE.SphereGeometry(1, 8, 5);
    // Chunky sculpted clumps, the stylised way: fewer, broader and thicker than real strands.
    const lw = 0.036 + r * 0.016;
    const lh = (comb === 'back' ? 0.012 : 0.016) + messy * 0.004;
    const ll = (comb === 'back' ? 0.07 : 0.056) + r * 0.026 + messy * 0.018;
    // Bend the lock over the scalp, so it lies along the curve of the head from root to tip
    // instead of standing off it as a flat flake (which read as spikes in close-up).
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    for (let k = 0; k < pos.count; k++) {
      const lx = pos.getX(k) * lw;
      const ly = pos.getY(k) * lh;
      const lz = pos.getZ(k) * ll;
      t.copy(p).addScaledVector(xa, lx).addScaledVector(flow, lz).sub(c);
      d.set(t.x / R.x, t.y / R.y, t.z / R.z).normalize();
      sn.set(d.x / R.x, d.y / R.y, d.z / R.z).normalize();
      // The tip lifts a touch off the scalp, the way combed hair does.
      const lift = 0.003 + Math.max(0, lz / ll) * (0.002 + messy * 0.004);
      pos.setXYZ(k, c.x + R.x * d.x + sn.x * (ly + lift), c.y + R.y * d.y + sn.y * (ly + lift), c.z + R.z * d.z + sn.z * (ly + lift));
    }
    g.computeVertexNormals();
    // Shades close together: strands, not a patchwork.
    const shade = 0.86 + r * 0.16 + Math.max(0, n.y) * 0.2;
    b.add(g, shadeHex(hair, shade), 0, 0, 0);
  }
}

const BLOB = new THREE.SphereGeometry(1, 8, 6);
const STAND_MAT = new THREE.MeshBasicMaterial();

/**
 * A rough copy of a skinned body for the shadow pass alone: one soft blob per bone, sized to the
 * skin that bone carries, bound to the same skeleton so it moves exactly as the body does. Lives
 * on SHADOW_ONLY, so the camera never draws it. About 1k triangles in place of 10–12k.
 */
function shadowStandIn(bounds: THREE.Box3[], skeleton: THREE.Skeleton): THREE.SkinnedMesh | null {
  const geos: THREE.BufferGeometry[] = [];
  const size = new THREE.Vector3();
  const mid = new THREE.Vector3();
  bounds.forEach((b, bi) => {
    if (!b || b.isEmpty()) return;
    b.getSize(size);
    b.getCenter(mid);
    // Just inside the skin: big enough that the shadow keeps the person's outline, small enough
    // that a body that receives shadows isn't darkened by its own stand-in.
    const g = BLOB.clone().scale(Math.max(0.01, size.x * 0.4), Math.max(0.01, size.y * 0.4), Math.max(0.01, size.z * 0.4));
    g.translate(mid.x, mid.y, mid.z);
    g.deleteAttribute('normal');
    g.deleteAttribute('uv');
    const n = g.getAttribute('position').count;
    const idx = new Uint16Array(n * 4);
    const wt = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      idx[i * 4] = bi;
      wt[i * 4] = 1;
    }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4));
    geos.push(g);
  });
  if (!geos.length) return null;
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  if (!merged) return null;
  merged.computeBoundingSphere();
  const m = new THREE.SkinnedMesh(merged, STAND_MAT);
  m.boundingSphere = merged.boundingSphere!.clone();
  m.boundingSphere.radius += 1.3;
  m.castShadow = true;
  m.layers.set(SHADOW_ONLY);
  m.bind(skeleton, new THREE.Matrix4());
  return m;
}

const f3 = (v: number): string => v.toFixed(6);
/** GLSL: a height within one band of the shared picture. */
const band = (b: keyof typeof BAND): string => `${f3(BAND[b][0])} + vHair.y * ${f3(BAND[b][1])}`;
/**
 * Light under the skin. Bare skin, lips and hair (the parts with no surface texture) take a warm
 * glow where they turn away from the eye, as light scattered just under real skin does, so faces
 * and hands look soft and alive instead of like painted plastic. Chained after the surface detail.
 */
function skinShading(mat: THREE.Material): void {
  const prev = mat.onBeforeCompile.bind(mat);
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    // Real hair (hair.ts): strands from the shared picture, cut along their own soft edge.
    shader.uniforms.uHair = hairAtlas;
    // A person's own skin and eyes (faceMaterial sets them): none on the shared material.
    shader.uniforms.uSkin ??= { value: new THREE.Vector4() };
    shader.uniforms.uIris ??= { value: new THREE.Color() };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vHair;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHair = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vHair;\nuniform sampler2D uHair;\nuniform vec4 uSkin;\nuniform vec3 uIris;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      bool isPlain = vHair.x > ${(FLOW_UV - 1).toFixed(1)};
      bool isEye = !isPlain && vHair.x > ${(EYE_UV - 2).toFixed(1)};
      bool isFace = !isPlain && !isEye && vHair.x > ${(SKIN_UV - 0.5).toFixed(1)};
      bool isCloth = !isPlain && !isEye && !isFace && vHair.x > ${(CLOTH_UV - 0.5).toFixed(1)};
      vec2 hUv = isFace ? vec2(vHair.x - ${SKIN_UV.toFixed(1)}, ${band('skin')})
        : isCloth ? vec2(vHair.x - ${CLOTH_UV.toFixed(1)}, ${band('cloth')})
        : vec2(vHair.x - ${HAIR_UV.toFixed(1)}, ${band('shade')});
      vec2 hDx = dFdx(hUv), hDy = dFdy(hUv);
      if (isEye) {
        // An eye: a soft white, shaded by the lid, round an iris with its fibres, dark rim and pupil.
        if (uSkin.w > 0.75) {
          vec2 e = vec2(vHair.x - ${EYE_UV.toFixed(1)}, vHair.y);
          float r = length(e);
          float px = max(fwidth(r), 0.02);
          vec3 white = vec3(0.6, 0.55, 0.52) * (1.0 - 0.2 * smoothstep(0.35, 0.8, r));
          float an = atan(e.y, e.x);
          float fibre = 0.8 + 0.2 * sin(an * 23.0 + sin(an * 7.0) * 2.0);
          // Light entering from above gathers in the lower half of the iris.
          vec3 iris = uIris * (1.25 + 1.5 * smoothstep(0.1, -0.35, e.y)) * fibre;
          iris *= 1.0 - 0.75 * smoothstep(0.35, 0.46, r);
          iris *= smoothstep(0.17 - px, 0.17 + px, r) * 0.96 + 0.04;
          vec3 eye = mix(iris, white, smoothstep(0.46 - px, 0.46 + px, r));
          eye *= 1.0 - 0.6 * smoothstep(0.12, 0.55, e.y);
          // The sky, caught as two small lights.
          eye += vec3(1.5) * (1.0 - smoothstep(0.09 - px, 0.09 + px, length(e - vec2(0.15, 0.19))));
          eye += vec3(0.35) * (1.0 - smoothstep(0.05 - px, 0.05 + px, length(e - vec2(-0.16, -0.17))));
          diffuseColor.rgb = eye;
        } else if (uSkin.w > 0.25) {
          // The infected: clouded over, bloodshot at the rim, with a pinprick of a pupil that finds you.
          vec2 e = vec2(vHair.x - ${EYE_UV.toFixed(1)}, vHair.y);
          float r = length(e);
          float an = atan(e.y, e.x);
          float vein = smoothstep(0.75, 1.0, sin(an * 9.0 + sin(r * 21.0) * 0.9)) * smoothstep(0.3, 0.6, r);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.12, 0.1), max(vein * 0.8, smoothstep(0.42, 0.85, r) * 0.75));
          diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(0.3, 0.38, r) * (1.0 - smoothstep(0.38, 0.46, r));
          diffuseColor.rgb *= smoothstep(0.06, 0.12, r) * 0.95 + 0.05;
        }
      } else if (isFace) {
        // Real skin: its pores, creases, lips, brows and beard, over the person's own tone.
        vec3 sk = textureGrad(uHair, hUv, hDx, hDy).rgb * 2.0;
        sk *= sk;
        if (uSkin.w > 0.75) diffuseColor.rgb = uSkin.rgb * sk;
        else if (uSkin.w > 0.25) {
          // The infected: the same faces gone wrong. Sunken, bruised sockets, dark veins creeping out
          // of them, skin mottled and split, and a mouth black with old filth.
          vec2 f = vec2(fract((vHair.x - ${SKIN_UV.toFixed(1)}) * ${SKIN_COLS.toFixed(1)}), fract(vHair.y * 2.0));
          float side = abs(f.x - 0.5);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(dot(sk, vec3(0.3, 0.55, 0.15))), 0.85);
          float sock = length(vec2((side - 0.147) / 0.1, (f.y - 0.385) / 0.075));
          float rot = sin(f.x * 31.0 + sin(f.y * 23.0) * 2.0) * sin(f.y * 37.0 + sin(f.x * 19.0) * 2.3);
          vec2 vp = f * 9.0 + vec2(sin(f.y * 27.0), sin(f.x * 31.0)) * 0.55;
          float vein = 1.0 - smoothstep(0.02, 0.1, abs(sin(vp.x * 1.7 + sin(vp.y * 1.3) * 1.6)) );
          vein *= smoothstep(2.7, 1.1, sock);
          float mouth = length(vec2(side / 0.13, (f.y - 0.69) / 0.085));
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.3, 0.22, 0.27), 1.0 - smoothstep(0.55, 1.35, sock));
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.45, 0.4, 0.55), vein * 0.75);
          diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(0.15, 0.8, rot);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.2, 0.13, 0.11), (1.0 - smoothstep(0.6, 1.3 + rot * 0.25, mouth)) * 0.9);
          diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(0.13, 0.22, side) * smoothstep(0.5, 0.6, f.y) * (1.0 - smoothstep(0.66, 0.8, f.y));
        }
      } else if (isCloth) {
        // Real clothes: the folds, seams and fading, over the garment's own dye.
        diffuseColor.rgb *= textureGrad(uHair, hUv, hDx, hDy).r * 2.0;
      } else if (!isPlain && vHair.x > ${(HAIR_UV - 0.5).toFixed(1)}) {
        if (textureGrad(uHair, hUv + vec2(0.0, ${f3(BAND.cover[0])}), hDx, hDy).r < 0.42) discard;
        float hLum = textureGrad(uHair, hUv, hDx, hDy).r;
        // Black hair still shows its strands: lift the lights more than the tint alone would.
        diffuseColor.rgb = diffuseColor.rgb * hLum * 2.0 + vec3(0.05, 0.042, 0.036) * hLum * hLum;
      }`,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>${SOFT_CLOSE_LIGHT}
      if (vSurf < -0.5) {
        float sNdV = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
        float sEdge = pow(1.0 - sNdV, 2.0);
        vec3 sLit = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
        float sLum = dot(sLit, vec3(0.3, 0.55, 0.15));
        reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.55, 0.2, 0.1) * (0.08 + sEdge * 0.16) * sLum;
      }
      {
        // Storybook light on every part of a person: the side turned from the light is filled
        // softly (a jaw or a sleeve in shade never goes muddy), and a thin rim of the ambient light
        // traces the silhouette, so people stand out from the street behind them.
        float fNdV = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
        float fRim = smoothstep(0.55, 1.0, 1.0 - fNdV);
        float fAmb = dot(reflectedLight.indirectDiffuse, vec3(0.3, 0.55, 0.15));
        float fDir = dot(reflectedLight.directDiffuse, vec3(0.3, 0.55, 0.15));
        reflectedLight.indirectDiffuse += diffuseColor.rgb * fAmb * 0.32;
        reflectedLight.indirectDiffuse += mix(diffuseColor.rgb, vec3(1.0), 0.4) * fRim * (fAmb * 0.7 + fDir * 0.25);
      }`,
    );
  };
  mat.customProgramCacheKey = () => `${prevKey()}|skin8`;
}

/** The left fist's handle line, mirrored from the right's. */
const HOLD_L = new THREE.Vector3();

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
  /** Ankles (full-detail people): the shoe rolls from heel to toe as they walk. */
  readonly footL = new THREE.Group();
  readonly footR = new THREE.Group();
  /** Wrists, on real bodies (their fingers curl in the shader: see `curl`); the knuckles on the plainer ones. */
  readonly handL = new THREE.Group();
  readonly handR = new THREE.Group();
  /** How far each finger is closed (faceMorph.ts), and where it rests. */
  readonly curl: Curl = [...RELAXED];
  /** What a scarf's loose ends stream by: its ripples so far, and the person's speed (0 still, 1 walking, 2 running). */
  readonly flow: [number, number] = [0, 0];
  private flowAt = 0;
  private restCurl: Readonly<Curl> = RELAXED;
  /** Where a handle runs through the right fist, in the hand's frame. */
  readonly holdR = new THREE.Vector3(0, -0.325, 0.012);
  /** This person's own trunk, clothes and all: what their hands rest on. */
  trunk: Trunk = PLAIN_TRUNK;
  private readonly stanceHands: Partial<Record<Stance, Hands>> = {};
  private readonly meshes: THREE.Mesh[] = [];
  /** Each person's own walk: how far the arms swing and how much the body bobs. */
  private readonly gait = 0.85 + Math.random() * 0.3;
  /** Eyelids, shown for a blink. */
  private lids: THREE.Mesh | null = null;
  private readonly blinkAt = Math.random() * 4;
  /** Each person's own idle rhythm, so a crowd never sways in step. */
  private readonly idleRate = 0.75 + Math.random() * 0.5;
  /**
   * How each person carries themself, so no two walk alike: upright or a little stooped
   * (-1..1), how much they bounce on each step, elbows held in or out, and toes turned out.
   */
  private readonly posture = Math.random() * 2 - 1;
  private readonly bounce = 0.8 + Math.random() * 0.4;
  private readonly elbowsOut = Math.random();
  private readonly toeOut = 0.03 + Math.random() * 0.09;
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
  /** 0..1 brows lifting on a stressed word, set each frame by whoever animates the talking. */
  emph = 0;
  private exprName: Expression = 'neutral';

  /**
   * Full-detail people are real human bodies (human.ts: MakeHuman CC0 shapes, dressed in dress.ts,
   * kit from kit.ts). Off, they fall back to the stylised parts built in `build`.
   */
  static humans = true;
  /** The dressed body waiting to be skinned (figure frame), for human figures. */
  private humanGeo: THREE.BufferGeometry | null = null;
  /** This look's finished body from an earlier figure, or the one being made to keep for the next. */
  private finished: FinishedBody | null = null;
  private keepAs: { key: string; dressed: FinishedBody['dressed']; glow: FinishedBody['glow'] } | null = null;
  /** The mesh whose morphs move a human figure's face (its skinned body). */
  morphFace: THREE.Mesh | null = null;

  /** How street crowds are built: rounded limbs and bodies (Medium and High), the same with fewer sides (Low, close by), or plain boxes (Low). */
  static crowdDetail: 'mid' | 'few' | 'box' = 'mid';
  /**
   * Soft contact shadows under full-detail people. On every quality: a shadow map's shadow falls a
   * body length off (or hides under the body when the sun is behind the camera), and only the dark
   * patch right under the feet tells the eye someone stands on the ground.
   */
  static contactShadows = true;
  /** How dark that patch is: lighter where a shadow map draws the shadow as well. */
  static contactStrength = 0.7;
  /** The soft dark patch on the ground under this figure (null without one). */
  contact: THREE.Mesh | null = null;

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
    GeoBuilder.segCap = crowd && !boxes ? (Figure.crowdDetail === 'few' ? 5 : 8) : 0;
    try {
      if (Figure.humans && !flat) this.buildHuman(look, mat, glowMat);
      else this.build(look, mat, glowMat, flat, crowd);
    } finally {
      GeoBuilder.lowDetail = wasLow;
      GeoBuilder.soft = wasSoft;
      GeoBuilder.segCap = wasCap;
    }
    if (!flat) this.skin(mat);
    if (this.morphFace) {
      this.setExpression(this.exprName, true);
      // The infected hang their jaws open.
      if (look.eyes) this.faceWant[4] = 0.55;
    }
    // The living only: the infected come in crowds, and a draw call each on a slow phone is too dear.
    if (!flat && Figure.contactShadows && !look.eyes) {
      const c = contactShadow(Figure.contactStrength);
      c.scale.set(1.15, 1, 0.95);
      c.position.y = 0.04;
      this.root.add(c);
      this.contact = c;
    }
  }

  /** The whole body as one skinned mesh (null for low-detail figures, which get baked). */
  body: THREE.SkinnedMesh | null = null;
  /** The body's rough copy drawn only into shadow maps (see shadowStandIn). */
  shadowStand: THREE.SkinnedMesh | null = null;
  /** Wears a sari or a habit to the ankle: walks with shorter steps. */
  private longSkirt = false;

  /**
   * Hanging cloth (a sari, a kurta's or a coat's tails, a skirt) follows both legs: it stays with the
   * hips at the top, moves with the thigh on each side further down, and stretches across between
   * them, so a stride opens the skirt instead of poking through it.
   */
  private drape(pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, idx: Uint16Array, wt: Float32Array, hips: number, boneOf: (o: THREE.Object3D) => number): void {
    const at = (o: THREE.Object3D): THREE.Vector3 => o.getWorldPosition(new THREE.Vector3());
    const [leg, knee, foot] = [at(this.legR), at(this.shinR), at(this.footR)];
    const mid = (leg.x + at(this.legL).x) / 2;
    const reach = Math.max(0.03, Math.abs(leg.x - mid) * 0.8);
    const ids = [this.legL, this.legR, this.shinL, this.shinR].map(boneOf);
    const { smoothstep } = THREE.MathUtils;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const down = smoothstep(leg.y - y, -0.06, (leg.y - knee.y) * 0.42);
      const right = smoothstep(pos.getX(i) - mid, -reach, reach);
      const shin = smoothstep(knee.y - y, 0, knee.y - foot.y) * 0.75;
      // Four at most: the hips let go before the shins take hold.
      const w: Array<[number, number]> = [
        [hips, 1 - down],
        [ids[0]!, down * (1 - right) * (1 - shin)],
        [ids[1]!, down * right * (1 - shin)],
        [ids[2]!, down * (1 - right) * shin],
        [ids[3]!, down * right * shin],
      ];
      w.sort((a, b) => b[1] - a[1]);
      for (let k = 0; k < 4; k++) {
        idx[i * 4 + k] = w[k]![0];
        wt[i * 4 + k] = w[k]![1];
      }
    }
  }

  /**
   * Folds every body part into one skinned mesh whose bones are the joint groups, so a person is
   * one draw call (and one shadow draw) instead of a dozen, and still bends at every joint. The
   * face (it has morph targets), the eyelids (shown for a blink) and glowing parts stay separate.
   */
  private skin(mat: THREE.Material): void {
    const had = this.finished;
    if (had) {
      this.finished = null;
      const names = this.jointGroups();
      this.root.updateMatrixWorld(true);
      this.bind(shareGeometry(had.body), had.bones.map((n) => names[n]!), had.bounds, had.face, had.faceScale.clone(), mat, []);
      return;
    }
    const parts = this.meshes.filter((m) => m.material === mat && m !== this.face && m !== this.lids && m.parent);
    if (parts.length < 2 && !this.humanGeo) return;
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
    /** Each bone's own skin, in the rest pose: the shadow stand-in fits a blob to it. */
    const bounds: THREE.Box3[] = [];
    for (const m of parts) {
      const bone = m.parent!;
      const bi = boneOf(bone);
      const g = m.geometry.clone();
      g.morphAttributes = {};
      g.applyMatrix4(m.matrixWorld);
      g.computeBoundingBox();
      (bounds[bi] ??= new THREE.Box3()).union(g.boundingBox!);
      const pos = g.getAttribute('position');
      const n = pos.count;
      const idx = new Uint16Array(n * 4);
      const wt = new Float32Array(n * 4);
      const mine = joints.filter((j) => j.ci === bi || j.pi === bi);
      if (m.geometry.userData.drape) this.drape(pos, idx, wt, bi, boneOf);
      else for (let i = 0; i < n; i++) {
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
    let faceData: FaceData | null = null;
    let faceScale = new THREE.Vector3(1, 1, 1);
    if (this.humanGeo) {
      // The real body: its skin weights name the joint groups; point them at this skeleton.
      const g = this.humanGeo;
      this.humanGeo = null;
      faceScale = this.root.getWorldScale(new THREE.Vector3());
      faceData = g.userData.face as FaceData;
      g.applyMatrix4(this.root.matrixWorld);
      const groups = this.jointGroups();
      const si = g.getAttribute('skinIndex') as THREE.BufferAttribute;
      const pos = g.getAttribute('position') as THREE.BufferAttribute;
      // Without a right arm (a weapon arm is fitted), its unused vertices ride on the torso.
      const noRight = this.look.rightArm === false;
      const ids = HUMAN_BONES.map((name) => boneOf(noRight && /^(armR|foreR|handR)$/.test(name) ? this.torso : groups[name]!));
      for (let i = 0; i < si.count; i++) {
        for (let k = 0; k < 4; k++) si.setComponent(i, k, ids[si.getComponent(i, k)]!);
        const bi = si.getComponent(i, 0);
        (bounds[bi] ??= new THREE.Box3()).expandByPoint(v.fromBufferAttribute(pos, i));
      }
      // Kit parts merge with it: give them an index and still faces.
      for (const pg of geos) {
        const n = pg.getAttribute('position').count;
        pg.setIndex(Array.from({ length: n }, (_, i) => i));
        noFace(pg);
      }
      geos.unshift(g);
    }
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) return;
    this.bind(merged, bones, bounds, faceData, faceScale, mat, parts);
    if (this.keepAs && faceData) {
      const names = Object.entries(this.jointGroups());
      const { key, dressed, glow } = this.keepAs;
      const named = bones.map((b) => names.find(([, g]) => g === b)?.[0] ?? '');
      if (!named.includes('')) keepBody(key, { dressed, glow, body: shareGeometry(merged), bones: named, bounds, face: faceData, faceScale: faceScale.clone() });
    }
    this.keepAs = null;
  }

  /** The joint groups by the names the baked body knows them by. */
  private jointGroups(): Record<string, THREE.Object3D> {
    return {
      hips: this.hips, torso: this.torso, head: this.head, armL: this.armL, armR: this.armR, foreL: this.foreL, foreR: this.foreR,
      handL: this.handL, handR: this.handR, legL: this.legL, legR: this.legR, shinL: this.shinL, shinR: this.shinR, footL: this.footL, footR: this.footR,
    };
  }

  /** Hangs the one-piece body on its joints, in place of the `parts` it was merged from. */
  private bind(
    merged: THREE.BufferGeometry, bones: THREE.Object3D[], bounds: THREE.Box3[], faceData: FaceData | null, faceScale: THREE.Vector3, mat: THREE.Material, parts: THREE.Mesh[],
  ): void {
    const body = new THREE.SkinnedMesh(merged, faceData ? faceMaterial(mat, faceData, faceScale, this.look) : mat);
    if (faceData) {
      // Face shapes: the body's own material carries the weights (see faceMorph.ts).
      merged.userData.face = faceData;
      merged.userData.faceScale = faceScale;
      body.morphTargetInfluences = HUMAN_MORPHS.map(() => 0);
      body.userData.curl = this.curl;
      body.userData.flow = this.flow;
      body.onBeforeRender = () => driveFace(body);
      merged.addEventListener('dispose', () => (body.material as THREE.Material).dispose());
      this.morphFace = body;
    }
    // The camera sees the full skin; the shadow pass draws the stand-in below instead. (Scenes that
    // switch shadows on for everything leave a `noCast` mesh alone.)
    body.castShadow = false;
    body.userData.noCast = true;
    // The joints move every frame; the bounds come from the rest pose, padded for a swing.
    // (A body from the cache brings its own, already padded.)
    if (!merged.boundingSphere) {
      merged.computeBoundingSphere();
      merged.boundingSphere!.radius += 0.6;
    }
    // three.js would otherwise work out bounds of its own from the pose at first sight, moving every
    // corner by its bones: slow, and wrong as soon as the pose changes. Wide enough for someone lying down.
    body.boundingSphere = merged.boundingSphere!.clone();
    body.boundingSphere.radius += 0.7;
    // Bones are the existing joint groups: anything that animates them moves the skin.
    const skeleton = new THREE.Skeleton(bones as THREE.Bone[]);
    // The skeleton holds a small bone texture on the GPU: free it with the body, whoever disposes it.
    merged.addEventListener('dispose', () => skeleton.dispose());
    this.root.add(body);
    body.bind(skeleton, new THREE.Matrix4());
    const stand = shadowStandIn(bounds, skeleton);
    if (stand) {
      this.shadowStand = stand;
      this.root.add(stand);
      this.meshes.push(stand);
    } else body.castShadow = true;
    // The face sits inside the head's blob, so it needn't cast a shadow of its own.
    if (stand && this.face) {
      this.face.castShadow = false;
      this.face.userData.noCast = true;
    }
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
    const inf = (this.face ?? this.morphFace)?.morphTargetInfluences;
    if (now && inf) for (let i = 0; i < 5; i++) inf[i] = w[i]!;
  }

  get expression(): Expression {
    return this.exprName;
  }

  /** Eases the face towards its expression; called from pose(). */
  private stepFace(time: number): void {
    const inf = (this.face ?? this.morphFace)?.morphTargetInfluences;
    if (!inf) return;
    if (this.morphFace && this.look.eyes) {
      // The infected: the jaw works slowly, open and shut.
      inf[4] = 0.4 + 0.25 * Math.sin(time * 1.7 + this.blinkAt);
      inf[3] = 0.6;
      return;
    }
    for (let i = 0; i < 5; i++) {
      const want = i === 4 ? Math.min(1, this.faceWant[i]! + this.talk) : i === 0 ? Math.min(1, this.faceWant[0]! + this.emph * 0.4) : i === 2 && this.morphFace ? Math.max(this.faceWant[2]!, 0.22 - this.faceWant[3]! - this.faceWant[1]! * 0.5) : this.faceWant[i]!;
      // A face at rest is soft, not blank: the corners of the mouth just lift, unless there is worry in it.
      // Speech moves the mouth fast; the rest of the face settles more slowly.
      inf[i]! += (want - inf[i]!) * (i === 4 ? 0.6 : 0.12);
    }
    if (this.morphFace) return;
    // Eyes hold still, then flick to a new spot every second or two.
    const g = Number.isNaN(this.gaze) ? Math.round(Math.sin(Math.floor((time + this.blinkAt) * 0.7) * 12.9898) * 2) / 3 : this.gaze;
    inf[SHAPE_GAZE]! += (g - inf[SHAPE_GAZE]!) * 0.5;
  }

  /**
   * A real human body (human.ts) for a full-detail person: joints placed where that body's own
   * joints are, the clothes painted on (dress.ts) and the kit laid on its surface (kit.ts).
   */
  private buildHuman(L: Look, mat: THREE.Material, glowMat: THREE.Material | undefined): void {
    const sex = sexOf(L);
    const child = (L.height ?? 1) < 0.8;
    const fem = sex === 'f' && !child;
    this.sway = fem ? 1 : child ? 0.6 : 0.4;
    this.longSkirt = L.topStyle === 'sari' || L.topStyle === 'habit';
    // Low quality: the coarse body and plainer kit (hair, straps), for slow phones.
    const low = !GeoBuilder.leafFine;
    const hb = humanBody({ ...bodySpecFor(L, sex), low });
    const J = hb.joints;
    const sides = [
      ['L', this.legL, this.shinL, this.footL, this.armL, this.foreL, this.handL],
      ['R', this.legR, this.shinR, this.footR, this.armR, this.foreR, this.handR],
    ] as const;
    for (const [s, leg, shin, foot, arm, fore, fingers] of sides) {
      leg.position.copy(J['leg' + s]!);
      shin.position.copy(J['shin' + s]!).sub(J['leg' + s]!);
      foot.position.copy(J['foot' + s]!).sub(J['shin' + s]!);
      shin.add(foot);
      leg.add(shin);
      this.hips.add(leg);
      arm.position.copy(J['arm' + s]!).sub(J.torso!);
      fore.position.copy(J['fore' + s]!).sub(J['arm' + s]!);
      fingers.position.copy(J['wrist' + s]!).sub(J['fore' + s]!);
      this.torso.add(arm);
      // A weapon arm takes the right arm's place: that shoulder joint stays bare.
      if (s === 'R' && L.rightArm === false) continue;
      fore.add(fingers);
      arm.add(fore);
    }
    this.holdR.copy(J.holdR!).sub(J.wristR!);
    // The infected hold their hands like claws.
    if (L.eyes) this.restCurl = [0.35, 0.3, 0.42, 0.3, 0.38, 0.34];
    for (let i = 0; i < 6; i++) this.curl[i] = L.fist && (i < 3 || L.fist === 'both') ? 1 : this.restCurl[i]!;
    this.torso.position.copy(J.torso!);
    this.head.position.copy(J.head!).sub(J.torso!);
    this.torso.add(this.head);
    this.hips.add(this.torso);
    this.root.add(this.hips);
    // Everything the finished body depends on: who, how fine, and whether anything on them glows.
    const key = `${low ? 'low' : 'full'}|${glowMat ? 'glow' : ''}|${JSON.stringify(L)}`;
    const had = finishedBody(key);
    const dressed: Dressed | FinishedBody['dressed'] = had ? had.dressed : dressBody(hb, L, { dropRightArm: L.rightArm === false });
    if (!had) this.humanGeo = (dressed as Dressed).geometry;
    const bare = hb.depth(['torso', 'hips']);
    const [ty, tz] = [J.torso!.y, J.torso!.z];
    this.trunk = { front: (x, y) => dressed.whole.frontAt(x, y + ty) - tz, back: (x, y) => dressed.whole.backAt(x, y + ty) - tz, half: (y) => bare.halfWidth(y + ty) + 0.012 };
    const groups = { hips: this.hips, torso: this.torso, head: this.head, armL: this.armL, armR: this.armR, foreL: this.foreL, foreR: this.foreR };
    const rest: Record<string, THREE.Vector3> = { hips: new THREE.Vector3(), torso: J.torso!, head: J.head!, armL: J.armL!, armR: J.armR!, foreL: J.foreL!, foreR: J.foreR! };
    const glows: FinishedBody['glow'] = [];
    for (const k of had ? had.glow.map((g) => ({ ...g, geo: shareGeometry(g.geo), glow: true })) : humanKit(hb, L, dressed as Dressed, low)) {
      if (k.glow && !glowMat) {
        k.geo.dispose();
        continue;
      }
      const at = rest[k.joint]!;
      if (!had) k.geo.translate(-at.x, -at.y, -at.z);
      if (!had && k.glow) glows.push({ joint: k.joint, geo: shareGeometry(k.geo) });
      const m = new THREE.Mesh(k.geo, k.glow ? glowMat! : mat);
      m.castShadow = !k.glow;
      groups[k.joint].add(m);
      this.meshes.push(m);
    }
    if (had) this.finished = had;
    else {
      const { hemY, waistY, trunk, whole, puff } = dressed;
      this.keepAs = { key, dressed: { hemY, waistY, trunk, whole, puff }, glow: glows };
    }
    // Real proportions: a child is a child's body, so the whole figure scales evenly.
    this.root.scale.setScalar(L.height ?? 1);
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
    // Adults' heads sit on a neck that shows above the collar, at close to life size; a child keeps
    // a child's big head, low on the shoulders.
    const headY = child ? 0.67 : fem ? 0.68 : 0.7;
    const hs = (L.headScale ?? 1) * (child ? 1.16 : 1.05);
    /** The neck's radius where it leaves the shoulders. */
    const neckR = (fem ? 0.058 : masc ? 0.07 : 0.06) * hs;
    if (fem && !L.eyes && !low) ex.add('lashes');
    /** Adds a part to a joint. `at` is where that joint sits in the space the part was drawn in. */
    const add = (parent: THREE.Object3D, b: GeoBuilder, m: THREE.Material = mat, at?: THREE.Vector3): void => {
      const geo = b.build();
      // Nothing drawn on this joint (a shin hidden under a sari, its shoe on the ankle).
      if (!geo.getAttribute('position')) {
        geo.dispose();
        return;
      }
      if (at) geo.translate(-at.x, -at.y, -at.z);
      const mesh = new THREE.Mesh(geo, m);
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
        // Along the outside of the leg, following its taper.
        if (!split) b.box(0.008, 0.38, 0.03, s * (tr - (tr - 0.058) * 0.28 - 0.002), -0.22, 0, shadeHex(trouser, 0.8), 0, 0, -s * Math.atan((tr - 0.058) / 0.83));
        b.box(0.05, 0.01, 0.06, s * 0.05 * bw, -0.05, tr * 0.8, shadeHex(trouser, 0.72));
        if (!split) {
          // Cloth folds: whiskers fanning from the crotch across the front of the thigh, and the
          // creases bunched behind the knee. Low, dark wedges on the surface, not extra cloth.
          const fold = shadeHex(trouser, 0.8);
          for (let k = 0; k < 2; k++) b.box(0.06 - k * 0.012, 0.007, 0.012, -s * (0.012 + k * 0.006), -0.11 - k * 0.035, tr * 0.93 - k * 0.004, fold, 0.12, 0, s * (0.5 - k * 0.12));
          for (let k = 0; k < 2; k++) b.box(0.05, 0.007, 0.012, 0, -0.38 - k * 0.03, -0.061 + k * 0.001, fold, -0.1, 0, (k ? 1 : -1) * 0.18);
        }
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
      // Full-detail people wear the shoe on an ankle joint of its own; the rest keep it on the shin.
      const ankle = new THREE.Vector3(0, -0.375, 0.0);
      const shin0 = sb;
      const ft = low ? sb : new GeoBuilder();
      {
      const sb = ft;
      sb.surface = Surf.Generic;
      if (low) {
        sb.ellipsoid(0.074, 0.055, 0.15, 0, -0.37, 0.05, shoe, 12);
        if (!bare) sb.ellipsoid(0.08, 0.016, 0.158, 0, -0.415, 0.05, shadeHex(L.shoes, 0.6), 12);
      } else if (bare) {
        // A bare foot: heel, the arch and the toes.
        sb.ellipsoid(0.04, 0.035, 0.06, 0, -0.39, -0.005, shoe, 10);
        sb.ellipsoid(0.042, 0.025, 0.09, s * 0.004, -0.4, 0.07, shoe, 10);
        for (let t = 0; t < 4; t++) sb.ellipsoid(0.011, 0.01, 0.015, s * (0.02 - t * 0.013), -0.408, 0.15 - t * 0.006, shadeHex(shoe, 0.96), 6);
      } else {
        // A shoe the size of a foot: the heel and ankle, the instep, a rounded toe and a sole that
        // shows as a darker rim, with laces on top.
        const sole = shadeHex(L.shoes, 0.55);
        sb.ellipsoid(0.05, 0.052, 0.068, 0, -0.37, 0.0, shoe, 12);
        sb.ellipsoid(0.051, 0.04, 0.105, s * 0.004, -0.385, 0.07, shoe, 12);
        sb.ellipsoid(0.047, 0.03, 0.055, s * 0.006, -0.395, 0.14, shadeHex(shoe, 1.06), 10);
        sb.ellipsoid(0.054, 0.013, 0.15, s * 0.004, -0.418, 0.06, sole, 12);
        sb.box(0.045, 0.01, 0.07, 0, -0.352, 0.07, shadeHex(shoe, 1.35), -0.4);
      }
      }
      add(shin, shin0);
      if (!low) {
        const foot = s < 0 ? this.footL : this.footR;
        foot.position.copy(ankle);
        add(foot, ft, mat, ankle);
        shin.add(foot);
      }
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
        ? [[0, -0.05], [0.85, -0.04], [1.0, 0.04], [0.97, 0.14], [0.84, 0.27], [0.88, 0.38], [0.94, 0.48], [0.96, 0.535], [0.88, 0.575], [0.66, 0.605], [0.42, 0.625], [0.22, 0.637], [0, 0.64]]
        : [[0, -0.05], [0.8, -0.04], [0.94, 0.02], [0.95, 0.12], [0.91, 0.24], [0.97, 0.38], [1.04, 0.48], [masc ? 1.12 : 1.04, 0.535], [masc ? 1.06 : 1.0, 0.57], [0.84, 0.6], [0.58, 0.622], [0.32, 0.636], [0, 0.642]];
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
      /** Height of the top of the shoulder at x (where the slope from the neck reaches it). */
      const shoulderY = (x: number): number => {
        for (let i = prof.length - 1; i > 0; i--) if (prof[i]![0] >= Math.abs(x)) return prof[i]![1];
        return prof[0]![1];
      };
      /**
       * A shirt collar: a band standing round the base of the neck and its two points lying on the
       * chest either side of the opening.
       */
      /** A thin patch lying on the chest (or the back), turned to follow its curve. */
      const patch = (rx: number, ry: number, x: number, y: number, col: string, az = 0, back = false, lift = 0.0015): void => {
        const r = Math.max(0.05, rAt(y));
        const ay = Math.asin(Math.max(-0.9, Math.min(0.9, x / r))) * 0.8;
        const z = front(x, y) + lift;
        b.ellipsoid(rx, ry, 0.005, x, y, back ? -z : z, col, 7, 0, back ? -ay : ay, az);
      };
      const collar = (col: string, points = true): void => {
        const r = neckR + 0.014;
        b.ring(r, r * 0.95, 0.045, 0, 0.648, -0.012, col, 14, 0.45);
        if (!points || low) return;
        for (const cs of [-1, 1]) {
          // A flat triangle of cloth, its point down and out over the chest.
          const x = cs * 0.042;
          const y = 0.598;
          const tri = new THREE.CylinderGeometry(0.036, 0.036, 0.007, 3);
          tri.rotateX(Math.PI / 2);
          tri.rotateZ(cs * 0.35);
          tri.scale(0.8, 1.2, 1);
          tri.rotateX(-0.85);
          b.add(tri, col, x, y, front(x, y) + 0.006);
        }
      };
      // A shirt under overalls or a sari's blouse shows above the line; the rest is the outer layer.
      const split = overalls ? 0.47 : L.topStyle === 'sari' ? 0.43 : L.topStyle === 'vest' ? 0.52 : 0;
      if (split) {
        const cut: [number, number] = [rAt(split), split];
        const upperCol = L.topStyle === 'vest' ? L.skin : trim;
        b.lathe([...prof.filter(([, y]) => y < split), cut], 0, 0, 0, top, dep, 18);
        b.lathe([cut, ...prof.filter(([, y]) => y > split)], 0, 0, 0, upperCol, dep, 18);
      } else b.lathe(prof, 0, 0, 0, top, dep, 18);
      if (fem && L.topStyle !== 'habit' && L.topStyle !== 'sari') for (const cs of [-1, 1]) b.ellipsoid(0.072, 0.062, 0.04, cs * 0.075 * bw, 0.43, front(cs * 0.075 * bw, 0.43) - 0.028, top, 12);
      // Belt line.
      if (!sari && !ex.has('labcoat')) wrap(0.03, 0.05, overalls ? shadeHex(top, 0.7) : '#2a2420');
      switch (L.topStyle) {
        case 'checked':
          for (let i = -1; i <= 1; i++) wrap(0.18 + (i + 1) * 0.18, 0.03, trim, 0.004);
          for (const x of [-0.12, 0.1]) for (const zs of [-1, 1]) b.box(0.03, 0.56, 0.008, x * bw, 0.32, zs * (front(x * bw, 0.32) + 0.002), trim);
          // Collar and a button line.
          collar(shadeHex(trim, 0.9));
          for (const y of [0.18, 0.32, 0.46]) b.ellipsoid(0.011, 0.011, 0.005, 0, y, front(0, y) + 0.004, '#e8e4d8', 6);
          break;
        case 'shirt':
        case 'office':
          b.box(0.03, 0.52, 0.01, 0, 0.3, 0.152, shadeHex(top, 0.85));
          collar(shadeHex(top, 1.08));
          b.box(0.1, 0.1, 0.01, 0.13 * bw, 0.44, front(0.13 * bw, 0.44) + 0.002, shadeHex(top, 0.9));
          break;
        case 'overalls':
          // Bib, straps and a chest pocket.
          b.box(w * 0.7, 0.3, 0.01, 0, 0.3, 0.152, shadeHex(top, 1.08));
          for (const x of [-0.13, 0.13]) b.box(0.06, 0.34, 0.01, x * bw, 0.46, 0.153, shadeHex(top, 0.7));
          b.box(0.12, 0.08, 0.012, 0, 0.36, 0.154, shadeHex(top, 0.8));
          break;
        case 'habit':
          // A plain habit: high collar, a belt cord, the long skirt below (drawn with the sari's).
          collar(shadeHex(top, 0.86), false);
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
          const path = (q: number): [number, number] => [(0.17 - q * 0.33) * bw, 0.04 + q * 0.53];
          b.add(drapeRibbon(path, front, 0.17, 0, 0.026), top, 0, 0, 0);
          b.add(drapeRibbon(path, front, 0.035, -0.07, 0.03), border, 0, 0, 0);
          for (let k = 0; k <= 6; k++) {
            const y = 0.57 - k * 0.08;
            const x = -0.14 * bw + k * 0.008;
            b.ellipsoid(0.085 * bw, 0.07, 0.02, x, y, -front(x, y) - 0.008, top, 8);
          }
          b.ellipsoid(0.085 * bw, 0.018, 0.022, -0.09 * bw, 0.1, -front(-0.09 * bw, 0.1) - 0.01, border, 6);
          break;
        }
        case 'vest':
          break;
        case 'jacket':
          b.box(0.04, 0.56, 0.01, 0, 0.3, front(0, 0.3) + 0.004, trim);
          collar(trim, false);
          if (ex.has('stripe')) wrap(0.28, 0.07, '#e8ecf0');
          b.box(0.3, 0.36, 0.01, 0, 0.34, -front(0, 0.34) - 0.004, trim);
          break;
        case 'uniform':
          b.box(0.03, 0.52, 0.01, 0, 0.3, 0.152, shadeHex(top, 0.8));
          collar(shadeHex(top, 0.9));
          for (const x of [-0.12, 0.12]) b.box(0.11, 0.1, 0.012, x * bw, 0.44, front(x * bw, 0.44) + 0.002, shadeHex(top, 0.85));
          // Shoulder straps, lying along the slope of the shoulder.
          for (const s of [-1, 1]) b.box(0.13, 0.025, 0.09, s * 0.2 * bw, shoulderY(0.2 * bw) + 0.008, -0.01, trim, 0, 0, -s * 0.32);
          break;
        case 'kurta':
          // A long tunic over the trousers, with a neckline slit.
          b.ring(rAt(0) + 0.012, rAt(0) * dep + 0.012, 0.26, 0, -0.1, 0, top, 16, 0.12);
          b.box(0.04, 0.2, 0.01, 0, 0.52, 0.152, trim);
          break;
        case 'school':
          collar('#f0f0f0');
          b.box(0.03, 0.52, 0.01, 0, 0.3, 0.152, shadeHex(top, 0.85));
          if (sexOf(L) === 'f') b.ring(rAt(0) + 0.012, rAt(0) * dep + 0.012, 0.22, 0, -0.07, 0, L.top2 ?? '#2a3a6a', 16, 0.1);
          break;
        default:
          // A round neckline.
          b.ring(neckR + 0.012, (neckR + 0.012) * 0.95, 0.02, 0, 0.634, -0.012, shadeHex(top, 0.8), 14, 0.6);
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
        b.box(0.06, 0.32, 0.02, 0, 0.4, front(0, 0.4) + 0.008, L.top2 ?? '#8a2a2a');
        b.box(0.05, 0.05, 0.025, 0, 0.6, front(0, 0.6) + 0.01, L.top2 ?? '#8a2a2a', -0.6);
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
          b.box(0.022, 0.024, 0.16, s * (neckR + 0.022), 0.63, -0.01, tube);
          b.box(0.022, 0.24, 0.022, s * 0.09, 0.5, front(s * 0.09, 0.5) + 0.012, tube, -0.25, 0, s * 0.12);
        }
        b.box(0.022, 0.1, 0.022, 0.07, 0.33, 0.17, tube);
        b.add(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 10), '#c0c8d0', 0.07, 0.27, 0.175, Math.PI / 2);
      }
      if (ex.has('pips')) {
        // Rank on the shoulder straps: a major's crest, and a name tape.
        for (const s of [-1, 1]) b.box(0.06, 0.02, 0.06, s * 0.2 * bw, shoulderY(0.2 * bw) + 0.022, 0.0, '#d8b040', 0, 0, -s * 0.32);
        b.box(0.14, 0.035, 0.012, 0.12 * bw, 0.52, 0.157, '#2a2e22');
      }
      if (ex.has('holster')) {
        b.box(0.08, 0.16, 0.08, 0.28 * bw, -0.04, 0.02, '#2a2620');
        b.box(0.05, 0.06, 0.06, 0.28 * bw, 0.06, 0.02, '#16181c');
      }
      if (ex.has('pearls')) for (let i = 0; i < 3; i++) b.box(0.13 + i * 0.035, 0.016, 0.014, 0, 0.55 - i * 0.034, 0.156, '#f4efe2');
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
        // A rip showing the skin through a frayed, darker edge, and a worn-through patch.
        patch(0.042, 0.06, -0.14 * bw, 0.13, shadeHex(top, 0.6), -0.2);
        patch(0.032, 0.048, -0.14 * bw, 0.13, shadeHex(L.skin, 0.85), -0.2, false, 0.003);
        patch(0.05, 0.035, 0.16 * bw, 0.36, shadeHex(top, 0.72), 0.5);
        if (!L.eyes) b.box(0.14, 0.1, 0.012, 0.12 * bw, 0.02, front(0.12 * bw, 0.02) + 0.01, shadeHex(top, 0.8), 0.25, 0, 0.2);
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
      if (ex.has('dupatta')) wrap(0.55, 0.1, L.top2 ?? '#e8c84a', 0.025);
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
      if (L.eyes) {
        // Days of filth on the clothes. Grime soaks up from the hem; dried drool and dirt run down
        // the front from the mouth; smears where hands wiped; the hem hangs in rags.
        const filth = '#33291f';
        if (!sari) {
          wrap(0.075, 0.09, mixHex(top, filth, 0.5), 0.004);
          wrap(0.15, 0.07, mixHex(top, filth, 0.28), 0.003);
        }
        if (!low) {
          // Seeded by the look, so no two of the dead are stained alike.
          const seed = (bw * 997 + (L.height ?? 1) * 131) % 1;
          const rnd = (k: number): number => {
            const v = Math.sin((seed + k) * 12.9898) * 43758.5453;
            return v - Math.floor(v);
          };
          for (let k = 0; k < 3; k++) {
            const x = (rnd(k) - 0.5) * 0.08;
            patch(0.012 + rnd(k + 3) * 0.008, 0.06 + rnd(k + 6) * 0.07, x, 0.5 - k * 0.05 - rnd(k + 9) * 0.06, mixHex(top, filth, 0.7), (rnd(k + 12) - 0.5) * 0.3);
          }
          for (let k = 0; k < 4; k++) {
            const x = (rnd(k + 20) - 0.5) * 0.3 * bw;
            const y = 0.18 + rnd(k + 24) * 0.3;
            const back = k === 3;
            patch(0.03 + rnd(k + 28) * 0.025, 0.02 + rnd(k + 32) * 0.02, x, y, mixHex(top, filth, 0.45 + rnd(k + 36) * 0.25), (rnd(k + 40) - 0.5) * 2, back);
            patch(0.02, 0.015, x + 0.02, y - 0.015, mixHex(top, filth, 0.6), rnd(k + 44) * 2, back);
          }
          if (!sari && ex.has('torn')) {
            // Rags at the hem: jagged triangles of cloth hanging below it.
            for (let k = 0; k < 6; k++) {
              const x = (-0.17 + k * 0.068 + (rnd(k + 50) - 0.5) * 0.02) * bw;
              if (Math.abs(x) > rAt(-0.04) * 0.92) continue;
              const len = 0.04 + rnd(k + 56) * 0.05;
              const tri = new THREE.CylinderGeometry(len * 0.6, len * 0.6, 0.006, 3);
              tri.rotateX(Math.PI / 2);
              tri.scale(0.7, 1.3, 1);
              const r = rAt(-0.04);
              const ay = Math.asin(Math.max(-0.9, Math.min(0.9, x / r))) * 0.8;
              tri.rotateZ((rnd(k + 62) - 0.5) * 0.4);
              tri.rotateY(ay);
              b.add(tri, mixHex(top, filth, 0.35), x, -0.06 - len * 0.3, front(x, -0.04) + 0.004);
            }
          }
        }
      }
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
      // Grime soaked into the trousers from the knee down.
      for (const leg of [this.legL, this.legR]) {
        const lg = new GeoBuilder();
        lg.ring(0.068, 0.07, 0.14, 0, -0.68, 0, mixHex(shadeHex(L.legs, 0.6), '#3a2e22', 0.5), 12);
        add(leg, lg);
      }
      // (There was a dark puddle of 'ooze' at the feet here. Lit, it glowed at a grazing angle like a
      // halo round the legs, and on a zombie knocked flat it stood up off the road like a green stick.)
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
      const ra = 0.064 * thick;
      const rf = 0.052 * thick;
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
      } else b.limb(covered ? ra : ra - 0.006, rf - 0.014, 0.66, 0, -0.3, 0, covered ? sleeve : L.skin, 1, 10, 0, 0, 0, 8);
      b.surface = Surf.Fabric;

      if (L.topStyle === 'tshirt') b.limb(ra + 0.004, ra - 0.002, 0.22, 0, -0.09, 0, L.top, 1, 10);
      else if (!covered && upper !== L.skin) b.limb(ra, ra - 0.006, 0.35, 0, -0.13, 0, upper, 1, 10);
      if (L.longSleeves && sleeve) fb.ring(rf - 0.008, rf - 0.005, 0.04, 0, -0.24, 0, shadeHex(sleeve, 0.8), 10);
      // A long sleeve creases on the inside of the elbow.
      if (covered && !split) for (let k = 0; k < 2; k++) b.box(0.04, 0.006, 0.01, 0, -0.31 - k * 0.026, ra * 0.86, shadeHex(sleeve, 0.78), 0.15, 0, (k ? 1 : -1) * 0.25);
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
      fb.surface = L.eyes ? Surf.Rock : Surf.None;
      if (low) {
        // Hand: a rounded palm and a thumb.
        fb.ellipsoid(0.044 * thick, 0.064 * (fem ? 0.92 : 1), 0.05 * thick, 0, -0.32, 0.008, L.skin, 10);
        fb.ellipsoid(0.017, 0.034, 0.019, -s * 0.038, -0.3, 0.04, shadeHex(L.skin, 0.95), 8, 0, 0, s * 0.35);
      } else {
        const hk = fem ? 0.92 : child ? 0.8 : 1;
        const fg = new GeoBuilder();
        fg.surface = fb.surface;
        hand(fb, s, thick, hk, L.skin, !!L.eyes, fg);
        const fingers = s < 0 ? this.handL : this.handR;
        const at = knuckleAt(s, hk);
        fingers.position.copy(at);
        add(fingers, fg, mat, at);
        fa.add(fingers);
      }
      if (L.eyes) {
        // The infected: bruised, rotting patches on the bare skin, and long grey nails.
        fb.ellipsoid(0.024, 0.04, 0.006, 0, -0.12, rf - 0.016, shadeHex(L.skin, 0.8), 8);
        fb.ellipsoid(0.016, 0.045, 0.005, s * (rf - 0.016), -0.19, 0.0, mixHex(L.skin, '#5a4a5e', 0.35), 8);
        if (low) for (const f of [-0.025, 0, 0.025]) fb.box(0.016, 0.05, 0.016, f, -0.39, 0.05, '#b8b0a0');
      }
      // A rounded shoulder that fills the gap between the sleeve and the chest, so the arm grows
      // out of the body instead of hanging beside it like a pipe.
      if (!sari || sleeve) {
        const cap = L.topStyle === 'vest' ? L.skin : sleeve ?? L.top;
        const cs = b.surface;
        b.surface = cap === L.skin ? (L.eyes ? Surf.Rock : Surf.None) : Surf.Fabric;
        b.ellipsoid(ra * 1.18, ra * 1.12, ra * 1.16, -s * 0.024, -0.02, 0, cap, L.eyes ? 8 : 12);
        b.surface = cs;
      }
      add(arm, b);
      add(fa, fb);
      arm.add(fa);
      this.torso.add(arm);
    }

    // Head: pivot at the neck.
    this.head.position.set(0, headY, 0);
    this.head.scale.setScalar(hs);
    {
      // The neck stays with the shoulders while the head turns and nods on top of it: a little
      // wider at its base, set back under the skull, with the throat in front.
      const nb = new GeoBuilder();
      nb.surface = L.eyes ? Surf.Rock : Surf.None;
      const len = (child ? 0.19 : 0.22) * hs;
      nb.limb(neckR, neckR * 1.25, len, 0, headY - len / 2 + 0.06 * hs, -0.016 * hs, shadeHex(L.skin, 0.93), 0.92, 12);
      if (masc && !low) nb.ellipsoid(0.014, 0.02, 0.012, 0, headY - 0.04, neckR * 0.92 - 0.026, shadeHex(L.skin, 0.96), 8);
      add(this.torso, nb);
    }
    {
      const b = new GeoBuilder();
      // The infected's skin is cracked and blotched; everyone else's is smooth (a ground texture
      // stretched over a face reads as blotches and stubble).
      b.surface = L.eyes ? Surf.Rock : Surf.None;
      const skin = L.skin;
      const H = headShape(L);
      const fz = (x: number, y: number): number => faceZ(H, x, y);
      const srx = H.rx;
      if (low) b.ellipsoid(H.rx, H.ry, H.rz, 0, H.cy, 0, skin);
      else b.add(headGeometry(H, L.eyes ? 22 : 28), skin, 0, 0, 0);
      for (const s of [-1, 1]) {
        // Ears sit flush against the side of the head.
        b.ellipsoid(0.02, 0.04, 0.03, s * (srx - 0.004), 0.185, -0.012, shadeHex(skin, 0.95), 8, 0, s * 0.3, 0);
        if (!low) b.ellipsoid(0.008, 0.024, 0.016, s * (srx + 0.01), 0.185, -0.006, shadeHex(skin, 0.78), 6);
      }
      if (low) {
        // The nose: a soft bridge and a rounded tip.
        b.ellipsoid(0.013, 0.034, 0.014, 0, 0.152, fz(0, 0.152) - 0.004, shadeHex(skin, 0.98), 8);
        b.ellipsoid(0.02, 0.015, 0.016, 0, 0.124, fz(0, 0.124) + 0.002, shadeHex(skin, 0.97), 8);
      } else {
        // A brow ridge over the eyes, stronger on a man.
        const ridge = masc ? 1 : fem ? 0.55 : 0.4;
        for (const s of [-1, 1]) {
          const bx = s * 0.052;
          b.ellipsoid(0.042, 0.013 + 0.004 * ridge, 0.016, bx, 0.238, fz(bx, 0.238) - 0.012 + 0.004 * ridge, skin, 10, 0, 0, -s * 0.12);
          // The wings of the nose, tucked back into the cheeks either side of the tip, so the nose
          // reads as one shape and not a cluster of balls.
          b.ellipsoid(0.0068, 0.0065, 0.006, s * 0.0125, 0.124, fz(s * 0.0125, 0.124) - 0.0055, skin, 8);
        }
        // The nose: a slim bridge from between the eyes running down into a small, neat tip.
        const nw = masc ? 1 : 0.88;
        // The tip is wider than it is tall and shares the bridge's shade, so the two read as one nose.
        b.ellipsoid(0.0135 * nw, 0.025, 0.0095, 0, 0.146, fz(0, 0.146) - 0.0045, shadeHex(skin, 1.0), 10, 0.3);
        b.ellipsoid(0.0175 * nw, 0.0125, 0.0125, 0, 0.128, fz(0, 0.128) - 0.002, shadeHex(skin, 0.995), 10);
        // The groove from nose to lip.
        b.ellipsoid(0.006, 0.01, 0.004, 0, 0.1, fz(0, 0.1) + 0.0005, shadeHex(skin, 0.92), 6);
      }
      if (!L.eyes) {
        for (const s of [-1, 1]) {
          const eyeX = s * EYE_X;
          const ez = fz(eyeX, EYE_Y);
          // A warm off-white, not a stark white, set into the curve of the face.
          b.ellipsoid(0.033, 0.0225, 0.008, eyeX, EYE_Y, ez - 0.001, '#ece2d6', 10);
          if (low) {
            b.ellipsoid(0.015, 0.016, 0.006, eyeX, EYE_Y, ez + 0.005, '#2a1a10', 6);
            b.ellipsoid(0.033, 0.008, 0.008, eyeX, 0.245, fz(eyeX, 0.245), shadeHex(L.hair, 0.9), 6);
          } else {
            // The upper lid line and a soft shadow under the brow.
            b.ellipsoid(0.033, 0.0055, 0.008, eyeX, EYE_Y + 0.0175, ez + 0.002, fem ? '#1a120e' : shadeHex(skin, 0.6), 8);
            b.ellipsoid(0.032, 0.012, 0.006, eyeX, 0.232, fz(eyeX, 0.232) - 0.002, shadeHex(skin, 0.9), 8);
            // Nostrils: small soft shadows under the tip, not dark dots.
            b.ellipsoid(0.0045, 0.0025, 0.003, s * 0.0095, 0.1175, fz(s * 0.0095, 0.1175) + 0.0012, shadeHex(skin, 0.7), 6);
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
      const tache = (): void => {
        // A moustache in two halves, thick under the nose and thinning down toward the mouth corners.
        const mc = mixHex(L.hair, skin, 0.12);
        for (const s of [-1, 1]) b.ellipsoid(0.026, 0.0085, 0.0085, s * 0.021, 0.102, fz(s * 0.021, 0.102) + 0.002, mc, 10, 0, s * 0.2, -s * 0.22);
      };
      if (ex.has('moustache')) tache();
      // Stubble grows in on the road.
      if (ex.has('stubble') || (wear > 0.45 && L.extras?.includes('moustache'))) {
        b.ellipsoid(H.rx * 0.8, 0.055, 0.09, 0, 0.06, fz(0, 0.06) - 0.086, mixHex(skin, '#2a2420', 0.28), 12);
      }
      if (ex.has('beard')) {
        b.ellipsoid(H.rx * 0.84, 0.06, 0.095, 0, 0.045, fz(0, 0.045) - 0.086, L.hair, 12);
        tache();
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
      drawHair(b, L, ex, wear, low);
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

    // Storybook build: a fuller body and rounder limbs, so a person reads as one solid, friendly shape
    // at game distance instead of a stick figure. Each part swells about its own joint's axis (the
    // skin bakes mesh scale in), and the shoulders move out with the wider chest so sleeves never sink.
    const limbS = child ? 1.12 : fem ? 1.14 : 1.18;
    const limbs = [this.legL, this.legR, this.shinL, this.shinR, this.armL, this.armR, this.foreL, this.foreR, this.handL, this.handR];
    for (const j of limbs) for (const c of j.children) if ((c as THREE.Mesh).isMesh) c.scale.set(limbS, 1, limbS);
    for (const j of [this.footL, this.footR]) for (const c of j.children) if ((c as THREE.Mesh).isMesh) c.scale.set(1.12, 1.1, 1.06);
    const chest = child ? 1.06 : 1.09;
    for (const c of this.torso.children) if ((c as THREE.Mesh).isMesh) c.scale.set(chest, 1, chest * 1.04);
    for (const a of [this.armL, this.armR]) a.position.x *= 1 + (chest - 1) * 0.9;
    for (const l of [this.legL, this.legR]) l.position.x *= 1.06;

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
    const run = (p.run ?? 0) * p.stride;
    const step = (this.longSkirt ? 0.36 : 0.7) * (1 + run * (this.longSkirt ? 0.2 : 0.4));
    const limpL = p.limpRight ? 0 : limp;
    const limpR = p.limpRight ? limp : 0;
    // Loose cloth streams with speed: quicker ripples, and it takes a moment to rise and settle.
    const dt = Math.min(0.1, Math.max(0, p.time - this.flowAt));
    this.flowAt = p.time;
    this.flow[1] += (Math.min(2, p.stride + run) - this.flow[1]) * Math.min(1, dt * 3);
    this.flow[0] += dt * (2.2 + this.flow[1] * 3.6);
    this.legL.rotation.set(sw * step * (1 - limpL * 0.6), 0, 0.02 * shift);
    this.legR.rotation.set(-sw * step * (1 - limpR * 0.6), 0, 0.02 * shift);
    // Hips bob twice per cycle and roll with each step; a limp dips on one side.
    this.hips.position.y = Math.abs(Math.cos(p.phase)) * (0.05 + run * 0.035) * p.stride * this.bounce - run * 0.03 - Math.max(0, (p.limpRight ? 1 : -1) * Math.sin(p.phase)) * limp * 0.06 - Math.abs(shift) * 0.008;
    this.hips.position.x = shift * 0.025;
    this.hips.rotation.set(0, -sw * 0.1 * (0.6 + this.sway * 0.4), (p.limpRight ? -1 : 1) * limp * Math.sin(p.phase) * 0.06 + sw * 0.05 * this.sway - shift * 0.05);
    const breathe = Math.sin(p.time * 2.2) * 0.012;
    this.torso.rotation.x = (p.lean ?? 0) + p.stride * 0.06 + run * 0.2 + (p.slump ?? 0) * 0.2 - this.posture * 0.035;
    // Shoulders turn against the hips; standing, the torso leans back over the planted foot.
    this.torso.rotation.y = sw * 0.12 + 0.04 * Math.sin(it * 0.31) * idle;
    this.torso.rotation.z = -this.hips.rotation.z * 0.7;
    this.torso.scale.y = 1 + breathe;
    // Each arm swings against the leg on its own side (left arm forward as the left leg goes back).
    const armSwing = sw * 0.6 * this.gait * (1 - reach) * (1 + run * 0.5);
    const reachX = -reach * 1.45;
    const hang = Math.sin(it * 0.9) * 0.025 * idle;
    // Real arms hang clear of the hips, the hands beside the thighs; the plain figures' straight ones
    // start wide and lean in.
    const real = !!this.morphFace;
    const out = real ? -0.02 - (this.elbowsOut * 0.05 + p.stride * 0.03) * (1 - reach) : 0.06 + this.elbowsOut * 0.05 * (1 - reach) + (p.slump ?? 0) * 0.1 + p.stride * 0.04;
    this.armL.rotation.set(reachX - armSwing + Math.sin(p.time * 1.7) * 0.03 * reach + hang, 0, out);
    this.armR.rotation.set(reachX + armSwing + Math.sin(p.time * 1.9 + 1) * 0.03 * reach - hang, 0, -out);
    // The head stays level over the step (it counters the torso) and, standing, looks about now and then.
    const look = idle * (Math.sin(it * 0.37) * 0.22 + Math.sin(it * 0.13 + 2) * 0.12);
    this.head.rotation.set(-(p.nod ?? 0) - (p.lean ?? 0) * 0.4 + Math.sin(it * 0.29) * 0.03 * idle + this.posture * 0.03, sw * -0.08 - this.torso.rotation.y * 0.6 + look, (p.tilt ?? 0) - this.torso.rotation.z * 0.8);
    // Turning, the eyes and head go first and the shoulders follow, then the hips.
    const turn = THREE.MathUtils.clamp(p.turn ?? 0, -4, 4);
    if (turn) {
      this.head.rotation.y += THREE.MathUtils.clamp(turn * 0.14, -0.45, 0.45);
      this.torso.rotation.y += THREE.MathUtils.clamp(turn * 0.05, -0.18, 0.18);
    }
    // Knees fold as each leg swings through; standing, the unweighted knee relaxes.
    const c = Math.cos(p.phase);
    this.shinL.rotation.x = p.stride * (0.12 + (0.9 + run * 0.7) * Math.max(0, -c)) * (1 - limpL * 0.7) + Math.max(0, -shift) * 0.12;
    this.shinR.rotation.x = p.stride * (0.12 + (0.9 + run * 0.7) * Math.max(0, c)) * (1 - limpR * 0.7) + Math.max(0, shift) * 0.12;
    // Feet roll from heel to toe: the heel strikes with the toes up, the sole lies flat through the
    // step and the heel lifts as the foot pushes off. Standing, they stay flat on the ground.
    // (Only full-detail people have ankles; for the rest these joints carry nothing.)
    const sn = Math.sin(p.phase);
    const roll = (q: number, back: number): number =>
      back > 0 ? (q > 0 ? 0.5 * Math.max(0, (q - 0.3) / 0.7) ** 2 : -0.25 * Math.max(0, (-q - 0.6) / 0.4) ** 2) : q > 0 ? 0.5 * q : 0.25 * q;
    const rk = p.stride * (this.longSkirt ? 0.5 : 1);
    this.footL.rotation.x = roll(sn, c) * rk * (1 - limpL * 0.7) - (this.legL.rotation.x + this.shinL.rotation.x);
    this.footR.rotation.x = roll(-sn, -c) * rk * (1 - limpR * 0.7) - (this.legR.rotation.x + this.shinR.rotation.x);
    this.footL.rotation.y = -this.toeOut;
    this.footR.rotation.y = this.toeOut;
    const bend = (arm: THREE.Group): number => -(0.14 + p.stride * 0.22 + run * 0.95 + Math.max(0, -arm.rotation.x) * 0.45) * (1 - reach * 0.8);
    // Forearms and wrists start fresh each frame: a twist left over from folded arms would carry a
    // hand through the body once the arm hangs again.
    // (Hanging, the palms face the thighs.)
    const turned = real ? 0.36 * (1 - reach) : 0;
    this.foreL.rotation.set(bend(this.armL), turned, 0);
    this.foreR.rotation.set(bend(this.armR), -turned, 0);
    if (real) {
      this.handL.rotation.set(0.14 * (1 - reach), turned * 0.8, 0);
      this.handR.rotation.set(0.14 * (1 - reach), -turned * 0.8, 0);
    }
    if ((p.fidget ?? 0) > 0 && idle > 0.01) this.fidget(it, idle * p.fidget!);
    // Blink every two to six seconds, at no fixed beat, now and then twice in a row.
    this.setBlink(blinking(p.time + this.blinkAt * 3.1));
    this.stepFace(p.time);
  }

  /**
   * Now and then, standing about, a person does something small: looks back over a shoulder,
   * rubs the back of the neck, rolls the shoulders, wipes the brow. One every seven seconds or so
   * (at their own rhythm), eased in and out over a couple of seconds; some windows pass with nothing.
   */
  private fidget(it: number, k: number): void {
    const win = 7;
    const slot = Math.floor(it / win);
    const x = it / win - slot;
    if (x > 0.42) return;
    const env = Math.sin((x / 0.42) * Math.PI) ** 2 * k;
    const h = Math.sin((slot + this.blinkAt * 13.1) * 12.9898) * 43758.5453;
    const pick = h - Math.floor(h);
    const side = (slot + Math.floor(this.blinkAt * 10)) % 2 ? 1 : -1;
    const to = (g: THREE.Group, rx: number, ry: number, rz: number): void => {
      g.rotation.x += (rx - g.rotation.x) * env;
      g.rotation.y += (ry - g.rotation.y) * env;
      g.rotation.z += (rz - g.rotation.z) * env;
    };
    if (pick < 0.3) {
      // A look back over the shoulder: the head most of the way, the shoulders a little.
      this.head.rotation.y += side * 1.05 * env;
      this.torso.rotation.y += side * 0.32 * env;
    } else if (pick < 0.48) {
      // Rubbing the back of the neck, head bowed.
      to(this.armR, -2.55, 0, -0.55);
      to(this.foreR, -1.9, 0, 0);
      this.head.rotation.x += 0.2 * env;
    } else if (pick < 0.62) {
      // Rolling the shoulders back, chin up, a breath out.
      this.torso.rotation.x -= 0.1 * env;
      this.armL.rotation.z += 0.12 * env;
      this.armR.rotation.z -= 0.12 * env;
      this.head.rotation.x -= 0.16 * env;
    } else if (pick < 0.76) {
      // Wiping the brow with the back of the left hand: it's hot.
      to(this.armL, -1.95, 0, 0.42);
      to(this.foreL, -2.05, 0, 0);
      this.head.rotation.x -= 0.08 * env;
    }
  }

  /** Curls the fingers of one hand or both round something held: 0 relaxed, 1 a closed grip. */
  setGrip(side: 'L' | 'R' | 'both', k: number): void {
    if (!this.morphFace) {
      if (side !== 'R') this.handL.rotation.z = 1.35 * k;
      if (side !== 'L') this.handR.rotation.z = -1.35 * k;
      return;
    }
    // Real hands: from a relaxed curl to closed, finger by finger. A hand that never lets go of its
    // weapon (Look.fist) stays closed.
    const from = this.restCurl;
    const ease = (i: number): number => from[i]! + (1 - from[i]!) * k;
    if (side !== 'L' && !this.look.fist) for (const i of [0, 1, 2]) this.curl[i] = ease(i);
    if (side !== 'R' && this.look.fist !== 'both') for (const i of [3, 4, 5]) this.curl[i] = ease(i);
  }

  /** Sets one hand's fingers directly: thumb, index and the other three, 0 open to 1 closed. */
  setFingers(side: 'L' | 'R', thumb: number, index: number, rest: number): void {
    const o = side === 'R' ? 0 : 3;
    this.curl[o] = thumb;
    this.curl[o + 1] = index;
    this.curl[o + 2] = rest;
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
    if (this.morphFace) {
      // The elbow stays by the ribs and the forearm comes up, the hand open and a little out to the side.
      const lift = (arm: THREE.Group, fore: THREE.Group, hand: THREE.Group, s: number, u: number, w: number): void => {
        arm.rotation.x -= 0.42 * u;
        arm.rotation.z += s * (0.06 * u + Math.max(-0.02, open) * 0.5);
        fore.rotation.x -= 1.5 * u + Math.sin(w) * 0.08 * u;
        fore.rotation.y += s * (0.28 * u + open * 0.5);
        hand.rotation.x -= 0.2 * u;
        hand.rotation.y += s * 0.3 * u;
      };
      if (right) lift(this.armR, this.foreR, this.handR, 1, up, time * 9 + seed);
      if (left) lift(this.armL, this.foreL, this.handL, -1, up * (both ? 0.85 : 1), time * 8 + seed + 1);
    } else {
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
    }
    this.head.rotation.x += beatNod - 0.03 * k;
    this.head.rotation.z += (r(4) - 0.5) * 0.12 * env * k;
    this.torso.rotation.y += (right && !left ? -1 : left && !right ? 1 : 0) * 0.06 * env * k;
  }

  /**
   * How a person holds their arms while they listen, layered on top of pose(): hands clasped in
   * front (waiting, worried), arms folded (settled, sceptical) or hands on the hips (impatient,
   * in charge). `k` 0..1 eases between the plain hang and the stance.
   */
  stance(kind: Stance, k: number): void {
    if (k <= 0 || kind === 'none') return;
    const h = (this.stanceHands[kind] ??= handsFor(kind, this.trunk));
    this.hand('L', h.L, k, h.curlL);
    this.hand('R', h.R, k, h.curlR);
  }

  /**
   * Puts one hand somewhere in the torso's space, the elbow bending to suit, `k` 0..1 of the way
   * from how the arm is held now; `curl` closes the fingers with it (thumb, index, rest).
   */
  hand(side: 'L' | 'R', at: HandPlace, k = 1, curl?: readonly [number, number, number]): void {
    if (k <= 0) return;
    const r = side === 'R';
    const grip = r ? this.holdR : HOLD_L.copy(this.holdR).setX(-this.holdR.x);
    placeHand(r ? this.armR : this.armL, r ? this.foreR : this.foreL, r ? this.handR : this.handL, grip, at, k);
    if (!curl || !this.morphFace || this.look.fist === 'both' || (r && this.look.fist)) return;
    const o = r ? 0 : 3;
    for (let i = 0; i < 3; i++) this.curl[o + i] = this.restCurl[i]! + (curl[i]! - this.restCurl[i]!) * k;
  }

  /**
   * Hangs a held thing in the right fist: its own up along the handle line, its front to the person's
   * face, `twist` radians round.
   */
  holdInFist(o: THREE.Object3D, twist = 0): void {
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0));
    o.position.copy(this.holdR);
    o.quaternion.copy(frameOf(this.handR.position, this.holdR)).multiply(new THREE.Quaternion().setFromRotationMatrix(m)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), twist));
    this.handR.add(o);
  }

  /** A hand on something in the world: a back, another hand. `fingers`, `palm` and `pole` are world directions. */
  handOn(side: 'L' | 'R', at: HandPlace, k = 1, curl?: readonly [number, number, number]): void {
    if (k <= 0) return;
    this.torso.updateWorldMatrix(true, false);
    const inv = this.torso.matrixWorld.clone().invert();
    const turn = new THREE.Matrix3().setFromMatrix4(inv);
    this.hand(side, { at: at.at.clone().applyMatrix4(inv), fingers: at.fingers.clone().applyMatrix3(turn), palm: at.palm.clone().applyMatrix3(turn), pole: at.pole.clone().applyMatrix3(turn) }, k, curl);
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
    this.footL.rotation.x = 0.5 * ease;
    this.footR.rotation.x = 0.3 * ease;
    this.setBlink(f >= 1);
  }

  /** Holds the eyes shut, or open, over this frame's blink: call after `pose`. */
  setEyes(shut: boolean): void {
    this.setBlink(shut);
  }

  /** Eyes shut (a blink, or knocked out). */
  private setBlink(shut: boolean): void {
    if (this.lids) this.lids.visible = shut;
    const inf = this.morphFace?.morphTargetInfluences;
    // (The lids were shaped on a grown man: a child's big eyes take twice as much to cover.)
    if (inf && !this.look.eyes) inf[5] = shut ? ((this.look.height ?? 1) < 0.8 ? 2.2 : 1.25) : 0;
  }

  /** The joints as they were last seen (see unsnap). */
  private seenAs: THREE.Quaternion[] | null = null;
  private limbs: THREE.Object3D[] | null = null;

  /**
   * No joint turns faster than a body can: call last, once the frame's pose is set. A pose that
   * changes its mind from one frame to the next (a lunge that ends, an arm taken off a wall, a limb
   * that lands) is then a quick move and not a snap. Walks, runs and blows are slower than `most`
   * (radians a second) and pass untouched. `limp`: a ragdoll has the body, whose hips carry the
   * whole of its turning and falling: they go where it says.
   */
  unsnap(dt: number, most = 22, limp = false): void {
    const js = (this.limbs ??= Object.values(this.jointGroups()));
    const was = this.seenAs;
    if (!was || dt > 0.25) {
      this.seenAs = js.map((j, i) => (was?.[i] ?? new THREE.Quaternion()).copy(j.quaternion));
      return;
    }
    const reach = most * Math.max(0, dt);
    for (let i = 0; i < js.length; i++) {
      const w = was[i]!;
      const q = js[i]!.quaternion;
      if (limp && js[i] === this.hips) {
        w.copy(q);
        continue;
      }
      // (Most joints on most frames are well inside it.)
      if (Math.abs(w.dot(q)) >= Math.cos(Math.min(reach, 3) / 2)) w.copy(q);
      else q.copy(w.rotateTowards(q, reach));
    }
  }

  /** The next pose is a new start: somebody else's body, or somewhere else. */
  cutTo(): void {
    this.seenAs = null;
  }

  /** Puts every joint back to its rest pose (after a ragdoll took them over). */
  resetJoints(): void {
    this.hips.position.set(0, 0, 0);
    for (const g of [this.hips, this.torso, this.head, this.armL, this.armR, this.legL, this.legR, this.shinL, this.shinR, this.foreL, this.foreR, this.footL, this.footR]) {
      g.quaternion.identity();
    }
    this.torso.scale.y = 1;
  }

  dispose(): void {
    for (const m of this.meshes) m.geometry.dispose();
  }
}

/** Everything Sheru can be doing at once, each 0..1 unless said otherwise. */
export interface DogPose {
  /** Legs: radians, 2π per stride. */
  phase: number;
  /** 0 standing, 1 a full walk or trot. */
  stride: number;
  /** 0 walking, 1 flat out. */
  run: number;
  time: number;
  /** Counts down while he barks (seconds). */
  bark: number;
  /** How hard the tail goes: 0 still, 1 happy, 1.6 overjoyed. */
  wag: number;
  sit: number;
  /** Lying down, head up, forelegs out; and how far his chin has gone down on his paws. */
  lie: number;
  chin: number;
  /** Nose to the ground. */
  sniff: number;
  /** Something is wrong: stiff, head up, ears forward, tail raised and still. */
  alert: number;
  /** Teeth showing: head low, shoulders down, ears back. */
  growl: number;
  /** Hind leg up against a post. */
  mark: number;
  /** Shaking himself off, nose to tail. */
  shake: number;
  /** Turns the head: radians, + to his left; and up or down (+ down). */
  look: number;
  nod: number;
}

const DOG_REST_POSE: DogPose = { phase: 0, stride: 0, run: 0, time: 0, bark: 0, wag: 1, sit: 0, lie: 0, chin: 0, sniff: 0, alert: 0, growl: 0, mark: 0, shake: 0, look: 0, nod: 0 };
const DOG_COAT: DogCoat = { coat: '#a87440', light: '#dccbb0', saddle: '#5c3f27' };
const DOG_X = new THREE.Vector3(1, 0, 0);
const DOG_Y = new THREE.Vector3(0, 1, 0);
const DOG_Z = new THREE.Vector3(0, 0, 1);

/** The worn red collar with its brass tag, round the base of the neck (shared by every Sheru). */
let collarGeo: THREE.BufferGeometry | null = null;
function dogCollar(): THREE.BufferGeometry {
  if (!collarGeo) {
    const b = new GeoBuilder();
    const wasSoft = GeoBuilder.soft;
    GeoBuilder.soft = true;
    // An oval square to the neck, fitted to the baked mesh there.
    const ring: Array<[number, number, number]> = [];
    for (let i = 0; i <= 20; i++) {
      const t = (i / 20) * Math.PI * 2;
      const v = Math.sin(t) * 0.142 - 0.007;
      ring.push([Math.cos(t) * 0.087, 0.63 - 0.57 * v, 0.4 + 0.82 * v]);
    }
    b.tube(ring, 0.013, '#a3261d', 0, 6);
    b.ellipsoid(0.016, 0.02, 0.008, 0, 0.527, 0.52, '#c9a040', 8);
    GeoBuilder.soft = wasSoft;
    collarGeo = b.build();
  }
  return collarGeo;
}

/**
 * Sheru: an Indian pariah dog (an "indie"), lean, ears up, tail curled over the back. His body and
 * gaits come from dogBody.ts; this class mixes them and lays what he feels on top: the look of the
 * head, the set of the ears and tail, sitting, lying down, growling, a leg up against a post.
 */
export class Dog {
  readonly root = new THREE.Group();
  readonly head: THREE.Bone;
  private readonly body: DogBody;
  private readonly at: DogPose = { ...DOG_REST_POSE };
  /** World (root-local) rotation and position of each bone, refreshed by `fk`. */
  private readonly wq = new Map<THREE.Object3D, THREE.Quaternion>();
  private readonly wp = new Map<THREE.Object3D, THREE.Vector3>();
  private readonly q1 = new THREE.Quaternion();
  private readonly q2 = new THREE.Quaternion();

  /** `skinned` false: he is about to be baked still (in the SUV), so no patch under him. */
  /** His skin as it is now, in the space of `within`. */
  skinIn(within: THREE.Object3D): THREE.Vector3[] {
    return skinIn(this.body.mesh, within);
  }

  constructor(baseMat: THREE.Material, coat: DogCoat = DOG_COAT, skinned = true) {
    this.body = new DogBody(figureMaterial(baseMat), coat, dogCollar());
    this.root.add(this.body.root);
    this.head = this.body.bone('Head');
    for (const b of this.body.bones) {
      this.wq.set(b, new THREE.Quaternion());
      this.wp.set(b, new THREE.Vector3());
    }
    // The patch under him, long like his body, so he stands on the ground rather than over it.
    if (skinned && Figure.contactShadows) {
      const c = contactShadow(Figure.contactStrength * 0.9);
      c.scale.set(0.42, 1, 0.95);
      c.position.set(0, 0.035, 0.05);
      this.root.add(c);
    }
    this.act({});
  }

  /** The short form, for scenes: a gait, a bark, a wag and a sit. */
  pose(phase: number, stride: number, time: number, bark: number, wag = 1, sit = 0): void {
    this.act({ phase, stride, time, bark, wag, sit });
  }

  private fk(): void {
    for (const b of this.body.bones) {
      const q = this.wq.get(b)!;
      const p = this.wp.get(b)!;
      const par = b.parent && this.wq.get(b.parent);
      if (!par) {
        q.copy(b.quaternion);
        p.copy(b.position);
      } else {
        q.copy(par).multiply(b.quaternion);
        p.copy(b.position).applyQuaternion(par).add(this.wp.get(b.parent!)!);
      }
    }
  }

  /** Turns a bone by `angle` about an axis of the dog (not of the bone). */
  private turn(b: THREE.Bone, axis: THREE.Vector3, angle: number): void {
    if (Math.abs(angle) < 1e-4) return;
    const par = b.parent && this.wq.get(b.parent);
    this.q1.setFromAxisAngle(axis, angle);
    if (par) {
      this.q2.copy(par).invert();
      this.q1.premultiply(this.q2).multiply(par);
    }
    b.quaternion.premultiply(this.q1);
  }

  /** Swings the bone so that the line from it to `child` points at `angle` (0 ahead, π/2 up). */
  private aim(b: THREE.Bone, child: THREE.Bone, angle: number, k: number): void {
    this.fk();
    const p = this.wp.get(b)!;
    const c = this.wp.get(child)!;
    let d = angle - Math.atan2(c.y - p.y, c.z - p.z);
    d = Math.atan2(Math.sin(d), Math.cos(d));
    // About +x a turn takes +y towards +z, the other way round from this angle.
    this.turn(b, DOG_X, -d * k);
  }

  act(p: Partial<DogPose>): void {
    const a = Object.assign(this.at, DOG_REST_POSE, p);
    const B = this.body;
    const bone = (n: Parameters<DogBody['bone']>[0]): THREE.Bone => B.bone(n);
    const stride = THREE.MathUtils.clamp(a.stride, 0, 1);
    const run = THREE.MathUtils.clamp(a.run, 0, 1) * stride;
    const still = 1 - stride;
    const down = THREE.MathUtils.clamp(Math.max(a.sit, a.lie), 0, 1) * still;
    const lie = down > 0 ? (THREE.MathUtils.clamp(a.lie, 0, 1) * still) / Math.max(down, 1e-3) : 0;
    const sniff = THREE.MathUtils.clamp(a.sniff, 0, 1) * (1 - down);
    const u = a.phase / (Math.PI * 2);
    B.play([
      { clip: 'Idle', u: a.time / 3.33, w: still * (1 - sniff) + 0.001 },
      { clip: 'Eating', u: a.time / 2.5, w: still * sniff },
      { clip: 'Walk', u, w: stride * (1 - run) },
      { clip: 'Gallop', u, w: run },
    ]);
    this.fk();
    const back = bone('Back');
    if (down > 0.005) this.settle(down, lie, a.chin);
    // Nose down on the move: the neck drops while the legs keep walking.
    const drop = sniff * stride;
    const low = a.growl * (1 - down);
    if (drop > 0 || low > 0) {
      for (const n of ['Neck1', 'Neck2', 'Neck3'] as const) this.turn(bone(n), DOG_X, drop * 0.42 + low * 0.2);
      this.fk();
      this.turn(bone('Head'), DOG_X, drop * 0.15 - low * 0.42);
      back.position.y -= low * 0.03;
    }
    // Head: up when alert, thrown up with each bark, and wherever he is looking.
    const bk = a.bark > 0 ? Math.abs(Math.sin(a.bark * 13)) : 0;
    const yaw = THREE.MathUtils.clamp(a.look, -1.35, 1.35);
    this.fk();
    this.turn(bone('Neck1'), DOG_Y, yaw * 0.22);
    this.turn(bone('Neck1'), DOG_X, -a.alert * 0.16 + bk * 0.1);
    this.fk();
    this.turn(bone('Neck3'), DOG_Y, yaw * 0.28);
    this.fk();
    this.turn(this.head, DOG_Y, yaw * 0.5);
    this.turn(this.head, DOG_X, a.nod - bk * 0.42 + a.alert * 0.1);
    this.turn(this.head, DOG_Z, Math.sin(a.time * 0.37) * 0.05 * still);
    if (bk > 0) back.position.z += bk * 0.018;
    // Ears: pricked forward when alert, laid back in a growl or flat out, one flicking now and then.
    const back1 = Math.max(a.growl, run * 0.8) * 0.75 - a.alert * 0.2 + (a.wag > 1.2 ? 0.3 : 0);
    const flick = Math.pow(Math.max(0, Math.sin(a.time * 0.9)), 40) * 0.5;
    this.fk();
    for (const [n, f] of [['Ear1L', flick], ['Ear1R', 0]] as const) this.turn(bone(n), DOG_X, -back1 - f);
    // Tail: wags from the root, stiff and high on guard, low when he slinks.
    const wag = Math.sin(a.time * (7 + a.wag * 6)) * 0.42 * a.wag * (1 - a.alert * 0.85) * (1 - a.growl);
    this.turn(bone('Tail1'), DOG_Y, wag);
    this.turn(bone('Tail1'), DOG_X, a.alert * 0.25 - a.growl * 0.7);
    this.fk();
    this.turn(bone('Tail2'), DOG_Y, wag * 0.7);
    if (a.wag > 1.1) this.turn(back, DOG_Y, -wag * 0.12);
    // A hind leg cocked against a post, weight on the other three.
    if (a.mark > 0) {
      const m = a.mark * still;
      this.turn(back, DOG_Z, m * 0.14);
      this.fk();
      this.turn(bone('BackLegL'), DOG_Z, m * 1.15);
      this.fk();
      this.turn(bone('BackLowerLegL'), DOG_X, m * 0.7);
    }
    // Shaking himself off, from the head back.
    if (a.shake > 0) {
      const s = a.shake * Math.sin(a.time * 34);
      this.fk();
      this.turn(back, DOG_Z, s * 0.16);
      this.turn(bone('Neck1'), DOG_Z, s * 0.4);
      this.turn(bone('Ear1L'), DOG_Z, s * 0.6);
      this.turn(bone('Ear1R'), DOG_Z, s * 0.6);
    }
  }

  /** Folds him down: haunches under him, forelegs straight (a sit) or out in front (lying down). */
  private settle(k: number, lie: number, chin: number): void {
    const B = this.body;
    const back = B.bone('Back');
    const mix = (s: number, l: number): number => s + (l - s) * lie;
    back.position.y -= mix(0.3, 0.36) * k;
    back.position.z -= mix(0.03, 0) * k;
    // (Lying, his chest is up on his elbows and his haunches are on the floor.)
    this.turn(back, DOG_X, -mix(0.66, 0.17) * k);
    this.fk();
    // The head comes back to level.
    for (const n of ['Torso3', 'Neck1'] as const) {
      this.turn(B.bone(n), DOG_X, mix(0.18, 0.05) * k);
      this.fk();
    }
    this.turn(B.bone('Neck3'), DOG_X, mix(0.2, 0) * k);
    for (const s of ['L', 'R'] as const) {
      const up = B.bone(`FrontUpperLeg${s}`);
      const lo = B.bone(`FrontLowerLeg${s}`);
      const paw = B.bone(`FF${s}`);
      this.aim(up, lo, mix(-1.72, -0.95), k);
      this.aim(lo, paw, mix(-1.5, -0.06), k);
      const th = B.bone(`BackLeg${s}`);
      const kn = B.bone(`BackUpperLeg${s}`);
      const ho = B.bone(`BackLowerLeg${s}`);
      const hp = B.bone(`FFB${s}`);
      this.aim(th, kn, mix(1.15, 0.3), k);
      this.aim(kn, ho, mix(-2.0, -2.75), k);
      this.aim(ho, hp, -0.16, k);
      // Haunches spread a little, as the weight comes down on them.
      this.fk();
      this.turn(th, DOG_Y, (s === 'L' ? 1 : -1) * 0.16 * k);
    }
    if (chin > 0) {
      for (const [n, by] of [['Torso3', 0.12], ['Neck1', 0.5], ['Neck2', 0.4], ['Neck3', 0.3], ['Head', -1.0]] as const) {
        this.fk();
        this.turn(B.bone(n), DOG_X, by * chin * lie * k);
      }
    }
    // The tail lies out behind instead of curling into the floor.
    this.fk();
    this.turn(B.bone('Tail1'), DOG_X, mix(0.5, 0.1) * k);
    this.fk();
    // Lying, he lets it go flat on the floor.
    if (lie > 0) {
      for (const [n, by] of [['Tail1', -1.35], ['Tail2', -0.3], ['Tail3', -0.25]] as const) {
        this.turn(B.bone(n), DOG_X, by * lie * k);
        this.fk();
      }
    }
  }

  dispose(): void {
    this.body.dispose();
  }
}

/** The family and the survivors. Colours match the comic portraits. */
export const LOOKS = {
  raj: {
    skin: '#b57d58', hair: '#1e1712', hairStyle: 'side', top: '#2f5688', top2: '#24497a', topStyle: 'checked',
    legs: '#3d4458', shoes: '#4a3322', extras: ['moustache', 'satchel', 'torch', 'watch', 'scarf'], rightArm: false, longSleeves: false,
    iris: '#3a2414', scarf: '#b9472a',
  },
  tanvi: {
    skin: '#c48c66', hair: '#1a1210', hairStyle: 'braid', top: '#44607a', top2: '#d9683c', topStyle: 'overalls',
    legs: '#44607a', shoes: '#2a2420', height: 0.95, build: 0.92, extras: ['toolbelt', 'bindi', 'lashes', 'pencil', 'scarf'],
    iris: '#5a3820', lips: '#8a4a40', scarf: '#d8a23a',
  },
  lara: {
    skin: '#c99272', hair: '#1e1712', hairStyle: 'braids', top: '#efbd45', top2: '#c8281f', topStyle: 'tshirt',
    legs: '#54759c', shoes: '#c4503a', height: 0.66, build: 0.9, headScale: 1.28, extras: ['backpack', 'fringe', 'lashes', 'scarf'],
    iris: '#4a2e18', lips: '#a8605a', scarf: '#c8412f',
  },
  /** Major Kavita, who runs the Nashik camp: olive uniform, maroon beret, rank on her shoulders. */
  kavita: {
    skin: '#a8724e', hair: '#1a1410', hairStyle: 'beret', top: '#556040', top2: '#3e4630', topStyle: 'uniform',
    legs: '#4a5236', shoes: '#1c1c1e', height: 0.96, build: 0.95, extras: ['badge', 'watch', 'pips', 'holster', 'lashes'],
    longSleeves: true, iris: '#2a1a10', lips: '#7a4436',
  },
  /** Dr Meera: white coat over blue scrubs, glasses, a stethoscope round her neck. */
  meera: {
    skin: '#b98260', hair: '#1a1210', hairStyle: 'french', top: '#f4f2ee', top2: '#4f86a6', topStyle: 'office',
    legs: '#3f6f8c', shoes: '#e8e4da', height: 0.95, build: 0.9, extras: ['glasses', 'labcoat', 'stethoscope', 'lashes', 'watch'],
    longSleeves: true, iris: '#3a2414', lips: '#8a4a42',
  },
  rider: {
    skin: '#a87452', hair: '#1a1410', hairStyle: 'cap', top: '#d2642f', top2: '#2a2a2e', topStyle: 'jacket',
    legs: '#2a2e38', shoes: '#1c1c1e', extras: ['reflective', 'beard', 'armband'], longSleeves: true,
  },
  auntie: {
    skin: '#c08866', hair: '#3a3430', hairStyle: 'bun', top: '#2f8a6a', top2: '#d8a530', topStyle: 'sari',
    legs: '#2f8a6a', shoes: '#6b4a2f', height: 0.92, build: 1.05, extras: ['bindi', 'glasses', 'armband'],
  },
  student: {
    skin: '#b98260', hair: '#1a1410', hairStyle: 'messy', top: '#74507f', topStyle: 'tshirt',
    legs: '#3a4a6a', shoes: '#e8e4da', height: 0.97, build: 0.9, extras: ['backpack', 'glasses', 'armband'],
  },
  guard: {
    skin: '#9a6a4a', hair: '#2a2420', hairStyle: 'police', top: '#4a5a7a', top2: '#2a3450', topStyle: 'uniform',
    legs: '#2a3450', shoes: '#1c1c1e', build: 1.08, extras: ['moustache', 'badge', 'armband'], longSleeves: true,
  },
} satisfies Record<string, Look>;

/**
 * What the family slept in: the first scene at home and the first level. They dress for the road
 * before they leave the flat, so nobody lies in bed in a scarf with a torch on their belt. Barefoot.
 */
export const NIGHT_LOOKS: Record<'raj' | 'tanvi' | 'lara', Look> = {
  raj: { ...LOOKS.raj, top: '#e6e0d2', top2: undefined, topStyle: 'vest', legs: '#5b6c8c', shoes: '#a8714e', extras: ['moustache'], scarf: undefined },
  tanvi: { ...LOOKS.tanvi, top: '#7d5a86', top2: '#e0c08a', topStyle: 'kurta', legs: '#d9ccb8', shoes: '#b57e5b', extras: ['lashes'], scarf: undefined },
  lara: { ...LOOKS.lara, top: '#8fc3d4', top2: '#f2efe6', topStyle: 'tshirt', legs: '#c98aa0', shoes: '#bb8464', extras: ['fringe', 'lashes'], scarf: undefined },
};

export type SurvivorLook = 'rider' | 'auntie' | 'student' | 'guard';
export const SURVIVOR_LOOKS: SurvivorLook[] = ['rider', 'auntie', 'student', 'guard'];

/** Raj's SUV, as cars.ts builds it. */
const SUV = 4.6;

/** Someone settled in a seat of the SUV, baked where they sit into one mesh. They sit under the roof, so they cast no shadow. */
function inSeat(look: Look, mat: THREE.Material, p: SeatPose, turn: number): THREE.Group {
  const key = `${JSON.stringify(look)}|${JSON.stringify(p)}|${turn}`;
  return still(seated.get(key) ?? keepSeated(key, () => sat(look, mat, p, turn)), mat);
}

/** Everyone who rides in the SUV, as they sit there: the same seven in every scene with the SUV, so baked once. */
const seated = new Map<string, THREE.BufferGeometry>();

function keepSeated(key: string, bake: () => THREE.BufferGeometry): THREE.BufferGeometry {
  const g = bake();
  seated.set(key, g);
  return g;
}

function sat(look: Look, mat: THREE.Material, p: SeatPose, turn: number): THREE.BufferGeometry {
  // A full body, so the thigh lies on the seat and the knee bends over its edge. Bags would poke through the seat back.
  const f = new Figure({ ...look, rightArm: true, fist: undefined, extras: [...(look.extras ?? []).filter((e) => e !== 'satchel' && e !== 'backpack' && e !== 'torch'), 'seated'] }, mat);
  const [thumb, index, rest] = p.lap ? [0.25, 0.3, 0.35] as const : [0.7, 0.92, 0.95] as const;
  f.setFingers('L', thumb, index, rest);
  f.setFingers('R', thumb, index, rest);
  takeSeat(f, p);
  sitting(f, p, 0, turn);
  const b = new GeoBuilder();
  bakeFigure(f, b, 0, 0, 0);
  return b.build();
}

/** One mesh (one draw call) in a group of its own, over arrays that are kept for the next time. */
function still(kept: THREE.BufferGeometry, mat: THREE.Material): THREE.Group {
  const out = new THREE.Group();
  const mesh = new THREE.Mesh(shareGeometry(kept), mat);
  mesh.castShadow = false;
  out.add(mesh);
  return out;
}

/** A skinned mesh's geometry as it is posed now, with the skeleton baked out. */
function posedGeometry(m: THREE.SkinnedMesh): THREE.BufferGeometry {
  const g = m.geometry.clone();
  const p = g.getAttribute('position').clone() as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...m.getVertexPosition(i, v).toArray());
  g.setAttribute('position', p);
  g.deleteAttribute('skinIndex');
  g.deleteAttribute('skinWeight');
  g.computeVertexNormals();
  const flat = g.toNonIndexed();
  g.dispose();
  return flat;
}

/** Sheru up on the bench between the back seats, sitting, nose to the road. */
function dogInSeat(mat: THREE.Material, y: number, z: number): THREE.Group {
  const key = `sheru|${y}|${z}`;
  return still(seated.get(key) ?? keepSeated(key, () => dogSat(mat, y, z)), mat);
}

function dogSat(mat: THREE.Material, y: number, z: number): THREE.BufferGeometry {
  const sheru = new Dog(mat, undefined, false);
  sheru.pose(0, 0, 0, 0, 0, 1);
  sheru.root.scale.setScalar(0.85);
  sheru.root.rotation.y = Math.PI;
  sheru.root.position.set(0, y, z);
  sheru.root.updateMatrixWorld(true);
  const b = new GeoBuilder();
  sheru.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible) return;
    if ((m as THREE.SkinnedMesh).isSkinnedMesh) b.addBuilt(posedGeometry(m as THREE.SkinnedMesh), m.matrixWorld);
    else {
      b.addBuilt(m.geometry, m.matrixWorld);
      m.geometry.dispose();
    }
  });
  return b.build();
}

/** What the family took with them, stacked behind the back seats: rucksacks, bedding, water, a carton, a tin trunk. */
function luggage(b: GeoBuilder, y: number, z: number): void {
  b.rbox(0.62, 0.26, 0.4, -0.34, y + 0.13, z, '#3d5566', 0.02, 2);
  for (const e of [-1, 1]) b.box(0.03, 0.27, 0.41, -0.34 + e * 0.2, y + 0.131, z, '#8d9096');
  b.add(new THREE.CylinderGeometry(0.12, 0.12, 0.6, 14).rotateZ(Math.PI / 2), '#8a3f3a', -0.34, y + 0.38, z);
  for (const e of [-1, 1]) b.add(new THREE.CylinderGeometry(0.124, 0.124, 0.03, 14).rotateZ(Math.PI / 2), '#d8c9a4', -0.34 + e * 0.18, y + 0.38, z);
  b.rbox(0.38, 0.32, 0.36, 0.2, y + 0.16, z, '#a57f52', 0.012, 1);
  b.box(0.06, 0.322, 0.362, 0.2, y + 0.161, z, '#c9ab7c');
  // A rucksack leaning on the carton, and two water cans.
  b.rbox(0.32, 0.36, 0.22, 0.2, y + 0.49, z + 0.02, '#5b6b3a', 0.08, 2, 0.12);
  b.rbox(0.24, 0.16, 0.08, 0.2, y + 0.42, z + 0.15, '#4c5a30', 0.03, 1, 0.12);
  for (const e of [0, 1]) {
    b.rbox(0.17, 0.3, 0.2, 0.52, y + 0.15, z - 0.12 + e * 0.23, '#8fb3c4', 0.04, 2);
    b.cylinder(0.03, 0.04, 0.52, y + 0.32, z - 0.12 + e * 0.23, '#2f5f8a', 8);
  }
}

/**
 * Seats the family (and up to 3 survivors, hidden at first) in the SUV, which faces -z: Raj at the
 * wheel on the right, Tanvi beside him, Lara behind with Sheru, and their things in the back. Each is
 * one mesh: six people and a dog cost seven draw calls, not ninety. `load` shows while the back is free.
 */
export function seatFamily(g: THREE.Group, mat: THREE.Material): { tanvi: THREE.Group; survivors: THREE.Group[]; all: THREE.Group[]; load: THREE.Group; /** Lara and Sheru. */ kids: THREE.Group[] } {
  const add = (o: THREE.Group): THREE.Group => {
    g.add(o);
    return o;
  };
  const wheel = driverSeat('suv', SUV);
  const beside = (row: 0 | 1 | 2, x: number, look: Look, turn: number): THREE.Group => add(inSeat(look, mat, passengerSeat('suv', SUV, row, x, look.height ?? 1), turn));
  const raj = add(inSeat(LOOKS.raj, mat, wheel, 0));
  const tanvi = beside(0, -wheel.x, LOOKS.tanvi, -0.12);
  const lara = beside(1, 0.5, LOOKS.lara, -0.45);
  const survivors = [
    beside(1, -0.5, LOOKS[SURVIVOR_LOOKS[0]!], 0.35),
    beside(2, -0.38, LOOKS[SURVIVOR_LOOKS[1]!], 0.2),
    beside(2, 0.38, LOOKS[SURVIVOR_LOOKS[3]!], -0.2),
  ];
  for (const s of survivors) s.visible = false;
  const bench = passengerSeat('suv', SUV, 1, 0);
  const things = new GeoBuilder();
  luggage(things, bench.hipY - 0.085, passengerSeat('suv', SUV, 2, 0).hipZ - 0.1);
  const load = add(still(things.build(), mat));
  const sheru = add(dogInSeat(mat, bench.hipY - 0.085, bench.hipZ - 0.02));
  return { tanvi, survivors, all: [raj, tanvi, lara, sheru, ...survivors], load, kids: [lara, sheru] };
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
  // White does not stay white: past a mid grey the dirt takes most of what is left, so a shirt in
  // the headlamps is a filthy shirt and not a white patch.
  const lum = c.r * 0.3 + c.g * 0.55 + c.b * 0.15;
  if (lum > 0.24) c.multiplyScalar((0.24 + (lum - 0.24) * 0.35) / lum).lerp(new THREE.Color('#6b5c44'), 0.18);
  return `#${c.getHexString()}`;
}
/** Who they were: office worker, sari, vest, delivery rider, nurse, school kid, police, builder. */
const ZOMBIE_OUTFITS: Array<Omit<Look, 'skin'>> = [
  { hair: '#2a2420', hairStyle: 'messy', top: '#c8d0d8', top2: '#5a2a2a', topStyle: 'office', legs: '#2c3140', shoes: '#1c1c1e', extras: ['tie', 'torn'] },
  { hair: '#2a2420', hairStyle: 'long', top: '#8a3a5a', top2: '#c8a040', topStyle: 'sari', legs: '#8a3a5a', shoes: '#4a3a2a', extras: [] },
  { hair: '#1e1a16', hairStyle: 'bald', top: '#eef2f6', topStyle: 'vest', legs: '#4a4038', shoes: '#3a2a1e', extras: ['oneShoe', 'torn'] },
  { hair: '#1a1410', hairStyle: 'messy', top: '#e0602a', top2: '#2a2a2e', topStyle: 'jacket', legs: '#2a2e38', shoes: '#1c1c1e', extras: ['reflective', 'torn'] },
  { hair: '#2a2420', hairStyle: 'bun', top: '#8ac8c0', topStyle: 'shirt', legs: '#8ac8c0', shoes: '#e8e4da', extras: ['cross', 'torn'] },
  { hair: '#1e1712', hairStyle: 'messy', top: '#e8ecf0', top2: '#2a3a6a', topStyle: 'school', legs: '#2a3a6a', shoes: '#1c1c1e', extras: ['backpack', 'oneShoe'] },
  { hair: '#2a2420', hairStyle: 'police', top: '#b8a070', top2: '#5a4a30', topStyle: 'uniform', legs: '#b8a070', shoes: '#1c1c1e', extras: ['badge', 'torn'] },
  { hair: '#2a2420', hairStyle: 'helmet', top: '#4a5a7a', topStyle: 'tshirt', legs: '#3a3a3e', shoes: '#5a3e26', extras: ['reflective', 'torn'] },
  // 8 on: more of the city that was. A woman in a kurta, a fisherman, an office woman, an auto
  // driver in khaki, an old man in white, a girl in a salwar suit, a woman in a nightie, a cook.
  { hair: '#1a1410', hairStyle: 'long', top: '#2e7d6b', top2: '#d8a530', topStyle: 'kurta', legs: '#e8e0d0', shoes: '#4a3a2a', extras: ['dupatta', 'torn'], sex: 'f' },
  { hair: '#8a8478', hairStyle: 'headcloth', cap: '#b03a2e', top: '#eef2f6', topStyle: 'vest', legs: '#3a6a9a', shoes: '#5a4030', extras: ['oneShoe', 'stubble'], sex: 'm' },
  { hair: '#1a1410', hairStyle: 'ponytail', top: '#f0eee8', top2: '#2a3450', topStyle: 'office', legs: '#2a3450', shoes: '#1c1c1e', extras: ['torn', 'watch'], sex: 'f' },
  { hair: '#1a1410', hairStyle: 'short', top: '#b49a62', topStyle: 'shirt', legs: '#b49a62', shoes: '#3a2a1e', extras: ['moustache', 'torn'], sex: 'm' },
  { hair: '#d0ccc4', hairStyle: 'bald', top: '#f2efe6', topStyle: 'kurta', legs: '#f2efe6', shoes: '#4a3a2a', extras: ['glasses', 'oneShoe'], sex: 'm' },
  { hair: '#1e1712', hairStyle: 'ponytail', top: '#d84a7a', top2: '#f2c230', topStyle: 'kurta', legs: '#d84a7a', shoes: '#e8e4da', extras: ['dupatta'], sex: 'f' },
  { hair: '#2a2420', hairStyle: 'bun', top: '#7a8ac0', topStyle: 'sari', legs: '#7a8ac0', shoes: '#6b4a2f', extras: ['torn'], sex: 'f' },
  { hair: '#1a1410', hairStyle: 'cap', top2: '#f2efe6', top: '#f2efe6', topStyle: 'jacket', legs: '#2c3140', shoes: '#1c1c1e', extras: ['torn', 'stubble'], sex: 'm' },
];

/** The infected: body by type, clothes by variant (or as `worn`). Brutes wear the heavy outfits. */
export function zombieLook(kind: ZombieKind, variant: number, worn?: Partial<Look>, clean = false): Look {
  // Sixteen of each kind: more than are ever in sight together, few enough to be met again and
  // reused (see bodyCache.ts).
  variant = ((variant % 16) + 16) % 16;
  const pool = kind === 'brute' ? [2, 6, 7, 3, 9, 11, 15] : kind === 'runner' ? [0, 3, 5, 4, 1, 8, 10, 13] : kind === 'crawler' ? [0, 2, 4, 6, 12, 14] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
  const o: Omit<Look, 'skin'> = worn ? { ...(worn as Omit<Look, 'skin'>) } : ZOMBIE_OUTFITS[pool[variant % pool.length]!]!;
  const old = clean ? (hex: string): string => hex : grimy;
  const skin = ZOMBIE_SKINS[variant % ZOMBIE_SKINS.length]!;
  const extras = [...(o.extras ?? [])];
  if (kind === 'walker' && !extras.includes('oneShoe') && variant % 2 && !worn) extras.push('oneShoe');
  return {
    ...o,
    top: old(o.top),
    top2: o.top2 ? old(o.top2) : undefined,
    legs: old(o.legs),
    shoes: old(o.shoes),
    cap: o.cap ? old(o.cap) : undefined,
    skin,
    extras,
    // Walkers glow acid green, runners yellow, brutes red.
    // Milky eyes with a dull tint of the type's colour: still readable, less like a toy.
    eyes: mixHex(kind === 'runner' ? '#ffd23a' : kind === 'brute' ? '#ff4a2a' : kind === 'crawler' ? '#8affd8' : '#c8ff5a', '#e6e8d8', 0.45),
    // No two of a kind quite the same size.
    build: (kind === 'brute' ? 1.45 : kind === 'runner' ? 0.82 : 1) * (0.92 + ((variant * 37) % 17) / 100),
    height: (kind === 'brute' ? 1.14 : kind === 'runner' ? 0.96 : 1) * ((o.sex ?? sexOf({ ...o, skin } as Look)) === 'f' ? 0.94 : 1) * (0.97 + ((variant * 53) % 7) / 100),
    longSleeves: o.longSleeves ?? (o.topStyle === 'uniform' || o.topStyle === 'jacket'),
  };
}

/** Per-type movement: how they walk, reach and lean. */
export interface ZombieState {
  lunge: number;
  stagger: number;
  windup: number;
  /** 0 standing .. 1 at full speed. */
  move?: number;
  /** 0..1 just noticed someone: the head snaps round, the body straightens and the arms come up. */
  alert?: number;
  /** Where its prey is, radians from straight ahead (+ to the left); NaN or absent for none. */
  look?: number;
  /** How fast it is turning (radians a second, + to the left). */
  turn?: number;
}

/**
 * Each of the dead moves in its own broken way, fixed by its build and height so it stays the
 * same one frame to the next: which leg drags, how hard; one arm hanging dead or both up; the
 * head cocked to one side; a hitch in the step (one foot falls fast, the other slow); and how often
 * a spasm jerks through it.
 */
function zombieTraits(f: Figure): { seed: number; side: number; hitch: number; cock: number; deadArm: number; spasm: number; hunch: number } {
  const seed = ((f.look.build ?? 1) * 7.31 + (f.look.height ?? 1) * 3.7) % 1;
  const h = (k: number): number => {
    const v = Math.sin((seed + k) * 12.9898) * 43758.5453;
    return v - Math.floor(v);
  };
  return {
    seed,
    side: h(1) < 0.5 ? -1 : 1,
    hitch: 0.15 + h(2) * 0.4,
    cock: (h(3) - 0.5) * 0.7,
    deadArm: h(4),
    spasm: 0.6 + h(5) * 1.4,
    hunch: h(6),
  };
}

export function zombiePose(f: Figure, kind: ZombieKind, phase: number, time: number, s: ZombieState): void {
  const tr = zombieTraits(f);
  // A hitch in the step: the cycle runs fast through one stride and drags through the next.
  if (kind !== 'crawler') phase += Math.sin(phase) * tr.hitch * (s.move ?? 1);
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
  const alert = s.alert ?? 0;
  l += tr.hunch * 0.12 - alert * 0.25;
  r = Math.max(r, alert * 0.9);
  f.pose({ phase, stride: (kind === 'brute' ? 0.7 : 1) * move, time, reach: r, lean: l, limp: limp * move, limpRight: tr.side > 0, nod, tilt: (kind === 'walker' ? 0.35 : 0.15) * Math.sign(tr.cock || 1) + tr.cock * 0.3, turn: s.turn });
  // Hunched: the head hangs forward and lolls (less once it has seen you: then it stares).
  f.head.rotation.x += (0.28 + Math.sin(time * 1.7 + phase * 0.3) * 0.08) * (1 - alert * 0.8);
  f.head.rotation.z += Math.sin(time * 1.1 + phase) * 0.12 * (1 - alert * 0.6);
  // Spasms: now and then a jerk runs through the neck and shoulders.
  const jerk = Math.pow(Math.max(0, Math.sin(time * tr.spasm + tr.seed * 40)), 24);
  f.head.rotation.z += jerk * 0.35 * tr.side;
  f.head.rotation.y += jerk * 0.25 * -tr.side;
  f.torso.rotation.z += jerk * 0.08 * tr.side;
  // The head finds its prey: snapping round on first sight, then tracking it.
  if (s.look !== undefined && !Number.isNaN(s.look)) {
    const want = THREE.MathUtils.clamp(s.look, -1.2, 1.2);
    f.head.rotation.y += want * (0.55 + 0.35 * alert);
    f.torso.rotation.y += want * 0.2;
  }
  if (s.stagger > 0) f.torso.rotation.x -= 0.4 * Math.min(1, s.stagger / 0.2);
  // The dead never walk smoothly. Every few steps the body lurches forward and catches itself; one
  // shoulder hangs lower than the other, and a walker lets one arm drop instead of reaching.
  const seed = ((f.look.build ?? 1) * 7.31 + (f.look.height ?? 1) * 3.7) % 1;
  if (kind !== 'crawler') {
    const lurch = Math.pow(Math.max(0, Math.sin(time * 1.3 + seed * 6.28)), 10) * (0.4 + 0.6 * move);
    f.torso.rotation.x += 0.2 * lurch;
    f.head.rotation.x += 0.22 * lurch;
    f.torso.rotation.z += (seed - 0.5) * 0.2;
    if (kind === 'walker' && s.lunge <= 0 && alert < 0.5) (seed > 0.5 ? f.armL : f.armR).rotation.x += 0.55 + (tr.deadArm > 0.6 ? 0.6 : 0);
  }
  if (s.lunge > 0 && kind !== 'crawler' && seed > 0.45) {
    // Some attack overhead instead of grabbing: both arms come up as it rears back, then claw down
    // across the target with a twist of the shoulders.
    const k = 1 - s.lunge / s.windup;
    const up = k < 0.55 ? k / 0.55 : Math.max(0, 1 - (k - 0.55) / 0.3);
    const strike = k < 0.55 ? 0 : Math.min(1, (k - 0.55) / 0.3);
    const arm = -1.1 - 1.7 * up + 0.8 * strike;
    f.armL.rotation.x = arm;
    f.armR.rotation.x = arm - 0.3 * (1 - strike);
    f.armL.rotation.z = 0.25 * up;
    f.armR.rotation.z = -0.25 * up;
    f.foreL.rotation.x = -0.7 * up - 0.2;
    f.foreR.rotation.x = -0.7 * up - 0.2;
    f.torso.rotation.y += 0.35 * (up - strike) * (seed > 0.7 ? 1 : -1);
    f.torso.rotation.x -= 0.2 * up - 0.25 * strike;
  }
  if (kind === 'brute') {
    // Arms swing wide and heavy instead of reaching.
    // Arms swing wide and heavy; reaching (it has seen you), they come in straight, not crossed.
    const wide = 0.35 * (1 - alert);
    f.armL.rotation.z = wide + Math.sin(phase) * 0.15 * (1 - alert);
    f.armR.rotation.z = -wide + Math.sin(phase) * 0.15 * (1 - alert);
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


/**
 * Hair and headwear, drawn round the stylised head (headShape) in the head joint's space. Real
 * human bodies (human.ts) draw it the same way and fit the result to their own skull.
 */
export function drawHair(b: GeoBuilder, L: Look, ex: Set<Extra>, wear: number, low: boolean): void {
  const H = headShape(L);
  const fz = (x: number, y: number): number => faceZ(H, x, y);
  const srx = H.rx;
  const sry = H.ry * 0.86;
  const srz = H.rz;
  const sx = 0;
  const sy = 0.19;
  const sz = 0;
  const hair = L.hair;
  // A crown of hair over the skull: it rides low at the back and leaves the face clear.
  const crown = (lift = 0, theta = 1.75, tilt = 0.55): void => b.shell(srx + 0.02, sry + 0.022 + lift, srz + 0.02, theta, tilt, sx, sy + 0.006, sz - 0.004, hair, 16);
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
      for (const [x, z, r] of [[0.06, 0.06, 0.4], [-0.05, 0.05, -0.3], [0.0, -0.06, 0.1], [0.08, -0.02, 0.6]] as const) b.ellipsoid(0.044, 0.022, 0.04, x, 0.325, z, shadeHex(hair, 0.96), 10, 0.25, 0, r * 0.6);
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
    case 'braid':
    case 'braids':
    case 'french':
    case 'bangs':
    case 'long':
      crown(0, 1.95, 0.45);
      b.ellipsoid(0.13, 0.2, 0.06, 0, 0.1, -0.1, hair, 12);
      for (const s of [-1, 1]) b.ellipsoid(0.03, 0.15, 0.06, s * 0.12, 0.13, -0.01, hair, 8);
      break;
    case 'cap':
      crown(-0.01, 1.6, 0.4);
      b.shell(srx + 0.02, sry * 0.75, srz + 0.02, 1.45, 0.12, sx, sy + 0.075, sz, L.cap ?? L.top2 ?? '#c8281f', 14);
      b.ellipsoid(0.11, 0.008, 0.075, 0, 0.27, 0.15, L.cap ?? L.top2 ?? '#c8281f', 12, -0.15);
      break;
    case 'helmet':
      if (L.helmet) {
        // A rider's full helmet: a round shell, a chin guard and a dark visor.
        const n = GeoBuilder.segCap > 0 ? 0.4 : 1;
        const part = (k: number, from: number, wide: number, top: number, tall: number, c: string, seg: number): void => {
          const g = new THREE.SphereGeometry(1, Math.max(4, Math.round(seg * n)), Math.max(2, Math.round((tall / Math.PI) * 22 * n)), from, wide, top, tall);
          g.scale(0.17 * k, 0.205 * k, 0.19 * k);
          b.add(g, c, 0, 0.19, 0.006);
        };
        // The front is at a quarter turn round the ball. A shell open at the neck and over the eyes.
        const F = Math.PI / 2;
        const gap = 1.12;
        part(1, 0, Math.PI * 2, 0, 1.2, L.helmet, 28);
        part(1, F + gap, Math.PI * 2 - gap * 2, 1.2, 1.3, L.helmet, 20);
        part(1.012, F - gap, gap * 2, 1.76, 0.74, L.helmet, 14);
        // The visor over the opening, a rubber edge above and below it, and round the neck.
        part(1.012, F - gap, gap * 2, 1.2, 0.56, '#161c26', 14);
        for (const t of [1.17, 1.75]) part(1.02, F - gap, gap * 2, t, 0.035, '#0f1013', 14);
        part(1.018, 0, Math.PI * 2, 2.47, 0.05, shadeHex(L.helmet, 0.45), 22);
      } else {
        crown(-0.01, 1.6, 0.45);
        b.shell(srx + 0.045, sry + 0.03, srz + 0.05, 1.5, 0, sx, sy + 0.05, sz, '#f2c230', 16);
        b.ring(srx + 0.052, srz + 0.07, 0.012, 0, sy + 0.062, 0.012, '#e0b020', 18, 0.06);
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
    case 'gandhi': {
      // Short hair under a folded white cotton cap, narrow along the top and peaked before and behind.
      crown(-0.01, 1.7, 0.5);
      const g = new THREE.CylinderGeometry(1, 1, 1, 22, 3);
      const at = g.attributes.position!;
      for (let i = 0; i < at.count; i++) {
        const up = at.getY(i) + 0.5;
        const z = at.getZ(i);
        at.setXYZ(i, at.getX(i) * (srx + 0.02) * (1 - 0.72 * up), up * (0.085 + 0.022 * Math.abs(z)), z * (srz + 0.022) * (1 - 0.04 * up));
      }
      g.computeVertexNormals();
      b.add(g, L.cap ?? '#f2efe6', sx, sy + 0.1, sz - 0.004, -0.1);
      break;
    }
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
  const comb = COMB[L.hairStyle];
  if (comb && !low) {
    // Hats cover the crown: only the hair below the band shows.
    const under = { cap: 0.95, police: 1.0, topi: 0.8, beret: 0.85, headcloth: 1.05 }[L.hairStyle as string] ?? 0;
    hairLocks(b, comb, hair, new THREE.Vector3(srx + 0.018, sry + 0.02, srz + 0.018), new THREE.Vector3(sx, sy + 0.006, sz - 0.004), L.hairStyle === 'messy' ? 0.8 : wear * 0.4, under, L.eyes ? 16 : 28);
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
  if (g.getAttribute('aFaceI')) {
    const d = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      faceOffset(m.geometry, i, inf, d, m.userData.curl as Curl | undefined);
      if (d.x || d.y || d.z) pos.setXYZ(i, pos.getX(i) + d.x, pos.getY(i) + d.y, pos.getZ(i) + d.z);
    }
    stripFace(g);
  }
  g.morphAttributes = {};
  g.morphTargetsRelative = false;
  return g;
}

/** Drops a body's face attributes and data from a copy that bakes its face in. */
function stripFace(g: THREE.BufferGeometry): void {
  g.deleteAttribute('aFaceI');
  g.deleteAttribute('aFaceW');
  // A clone shares its source's userData: give the copy its own before dropping the face.
  const { face: _f, faceScale: _s, ...rest } = g.userData;
  g.userData = rest;
}

/** Every point of a posed skin as it is now, in the space of `within`; `skip`: bones whose points are left out. */
export function skinIn(body: THREE.SkinnedMesh, within: THREE.Object3D, skip?: ReadonlySet<THREE.Bone>): THREE.Vector3[] {
  within.updateWorldMatrix(true, true);
  const to = within.matrixWorld.clone().invert().multiply(body.matrixWorld);
  const g = posedBody(body);
  const p = g.getAttribute('position');
  const bone = body.geometry.getAttribute('skinIndex');
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < p.count; i++) if (!skip?.has(body.skeleton.bones[bone.getX(i)]!)) out.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(to));
  g.dispose();
  return out;
}

/** A plain copy of a skinned body as it is posed right now: face shapes applied, then skinned. */
export function posedBody(body: THREE.SkinnedMesh): THREE.BufferGeometry {
  const src = body.geometry;
  const g = src.clone();
  g.deleteAttribute('skinIndex');
  g.deleteAttribute('skinWeight');
  stripFace(g);
  const morphs = src.morphAttributes.position ?? [];
  const inf = body.morphTargetInfluences ?? [];
  g.morphAttributes = {};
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
    o.fromBufferAttribute(pos, i);
    morphs.forEach((m, k) => {
      const w = inf[k] ?? 0;
      if (w) o.set(o.x + m.getX(i) * w, o.y + m.getY(i) * w, o.z + m.getZ(i) * w);
    });
    if (src.userData.face) o.add(faceOffset(src, i, inf, a, body.userData.curl as Curl | undefined));
    // Blend every bone on the vertex, as the GPU does, so a bent knee bakes as a smooth bend.
    v.set(0, 0, 0);
    for (let k = 0; k < 4; k++) {
      const w = wt.getComponent(i, k);
      if (w > 0) v.add(a.copy(o).applyMatrix4(mats[idx.getComponent(i, k)]!).multiplyScalar(w));
    }
    pos.setXYZ(i, v.x, v.y, v.z);
    if (nor) {
      o.fromBufferAttribute(nor, i);
      v.set(0, 0, 0);
      for (let k = 0; k < 4; k++) {
        const w = wt.getComponent(i, k);
        if (w > 0) v.add(a.copy(o).applyMatrix3(nmats[idx.getComponent(i, k)]!).multiplyScalar(w));
      }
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
    // The shadow stand-in is never drawn; a baked figure casts with its own geometry.
    if (!m.isMesh || !m.visible || m === f.shadowStand || m === f.contact) return;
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
export function drapeRibbon(path: (q: number) => [number, number], surf: (x: number, y: number) => number, w: number, off: number, lift: number): THREE.BufferGeometry {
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
