import type { GeoBuilder } from './geo';
import * as THREE from 'three';
import { Cloth, covers, hang, outfitFor, type Garment } from './clothes';
import { FACE_SHAPES, Feature, HUMAN_BONES, type BodySpec, type DepthMap, type HumanBody } from './human';
import { Surf } from './surfaces';
import { EYE_UV, FLOW_UV, hairFor, SKIN_UV, SLEEK } from './hair';
import { SKIN_BOX, SKIN_COLS, SKIN_FACES } from './skinData';
import { sexOf, type Look } from './rig';

/**
 * Dresses a real human body (human.ts) for a look. Shirts, T-shirts, trousers, dungarees and shoes
 * are real garments (clothes.ts), dyed, cut to length and added to the mesh in place of the skin
 * they cover. Close-fitting clothes (a sari's blouse, a habit) are painted onto the skin's vertices
 * and puffed a few millimetres off it, so a shirt's hem, a rolled sleeve or a shoe's collar shows
 * as a small step, and hanging cloth (sari, kurta tails, coat tails, a school skirt) is lofted
 * round the body's real outline. The result is one indexed geometry with skin weights and face
 * morphs, in the figure's own frame.
 */

const col = (hex: string): THREE.Color => new THREE.Color(hex);
const shade = (c: THREE.Color, k: number): THREE.Color => c.clone().multiplyScalar(k);
const mix = (a: THREE.Color, b: THREE.Color, k: number): THREE.Color => a.clone().lerp(b, k);

/** Value noise in 3D: soft blotches for dust, grime and bruises. */
function noise3(x: number, y: number, z: number): number {
  const h = (i: number, j: number, k: number): number => {
    const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fy = y - yi;
  const fz = z - zi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const w = fz * fz * (3 - 2 * fz);
  const l = (a: number, b: number, t: number): number => a + (b - a) * t;
  return l(
    l(l(h(xi, yi, zi), h(xi + 1, yi, zi), u), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v),
    w,
  );
}

/** Which body a look gets: child or adult, man or woman, young or old (grey hair), and its build. */
export function bodySpecFor(L: Look, sex: 'f' | 'm'): BodySpec {
  const child = (L.height ?? 1) < 0.8;
  const hair = col(L.hair);
  const hsl = { h: 0, s: 0, l: 0 };
  hair.getHSL(hsl);
  const old = !child && hsl.l > 0.34 && hsl.s < (hsl.l > 0.7 ? 0.3 : 0.2);
  const kind = child ? (sex === 'f' ? 'girl' : 'boy') : old ? (sex === 'f' ? 'oldwoman' : 'oldman') : sex === 'f' ? 'woman' : 'man';
  const bw = L.build ?? 1;
  return {
    kind,
    // A brute is past any ordinary person's size.
    heavy: Math.max(0, (bw - 1.02) * (bw > 1.25 ? 4 : 2.4)),
    lean: Math.max(0, (0.97 - bw) * 6),
    // Uniformed men and brutes carry muscle.
    muscle: sex === 'm' && (L.topStyle === 'uniform' || bw > 1.25) ? (bw > 1.25 ? 1.2 : 0.6) : L.muscle ?? 0,
    // Grown women only: schoolgirls, a nun in her habit and anyone still short of a woman's height are left as they are.
    shape: kind === 'woman' && L.topStyle !== 'school' && L.topStyle !== 'habit' && (L.height ?? 1) > 0.88 ? 1 : 0,
    face: child ? 0 : faceShape(L),
  };
}

export interface Dressed {
  geometry: THREE.BufferGeometry;
  /** Heights the kit is placed by, in the figure frame. */
  hemY: number;
  waistY: number;
  /** The clothed trunk's surface, and that of the trunk and legs, for kit and hanging cloth. */
  trunk: DepthMap;
  whole: DepthMap;
  /** Where a belt goes: over the edge of the trousers. */
  beltY: number;
  /** How far painted cloth stands off `trunk` (none for real clothes, which are in it). */
  puff: number;
}

/** The lesser of two, with its corner rounded off to `r`. */
const roundMin = (a: number, b: number, r: number): number => (a < r && b < r ? r - Math.hypot(r - a, r - b) : Math.min(a, b));

/** How far a garment reaches out round the hips, by height and direction. */
class Girth {
  private static readonly TURN = 40;
  private readonly rows = new Map<number, Float32Array>();
  /** The height of its upper edge, on average round the body. */
  readonly rim: number;

  constructor(pos: ArrayLike<number>, private readonly z: number, y0: number, y1: number) {
    const N = Girth.TURN;
    const top = new Float32Array(N).fill(-Infinity);
    for (let i = 0; i < pos.length; i += 3) {
      const y = pos[i + 1]!;
      if (y < y0 || y > y1) continue;
      const k = this.turn(pos[i]!, pos[i + 2]!);
      const r = Math.hypot(pos[i]!, pos[i + 2]! - z);
      top[Math.round(k) % N] = Math.max(top[Math.round(k) % N]!, y);
      // A corner speaks for the cloth round it: the mesh is a few centimetres coarse.
      for (let dy = -2; dy <= 2; dy++) {
        const q = Math.round(y * 100) + dy;
        let row = this.rows.get(q);
        if (!row) this.rows.set(q, (row = new Float32Array(N)));
        for (let dk = -1; dk <= 1; dk++) {
          const at = (Math.round(k) + dk + N) % N;
          row[at] = Math.max(row[at]!, r);
        }
      }
    }
    // Cloth over it falls away gently above, not in a step.
    const from = Math.min(...this.rows.keys());
    for (let q = from + 1; q < from + 60; q++) {
      const under = this.rows.get(q - 1);
      if (!under) continue;
      let row = this.rows.get(q);
      if (!row) this.rows.set(q, (row = new Float32Array(N)));
      for (let k = 0; k < N; k++) row[k] = Math.max(row[k]!, under[k]! - 0.0045);
    }
    const set = Array.from(top).filter((v) => Number.isFinite(v));
    this.rim = set.length ? set.reduce((a, b) => a + b, 0) / set.length : Number.NaN;
  }

  private turn(x: number, z: number): number {
    return ((Math.atan2(x, z - this.z) / (Math.PI * 2) + 1) % 1) * Girth.TURN;
  }

  /** Moves a point straight out, if need be, until it is clear of the garment by `gap`. */
  clear(p: number[], i: number, gap: number): void {
    const [x, y, z] = [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]! - this.z];
    const row = this.rows.get(Math.round(y * 100));
    if (!row) return;
    const k = this.turn(x, z + this.z);
    const a = Math.floor(k);
    const N = Girth.TURN;
    const need = row[a % N]! * (1 - k + a) + row[(a + 1) % N]! * (k - a) + gap;
    const r = Math.hypot(x, z);
    if (r >= need || r < 0.02) return;
    p[i * 3] = (x / r) * need;
    p[i * 3 + 2] = (z / r) * need + this.z;
  }
}

/** Where on the body a vertex is, for the painting rules. */
interface At {
  p: THREE.Vector3;
  n: THREE.Vector3;
  bone: string;
  /** Along the arm: 0 shoulder, 1 elbow, 2 wrist, more on the hand. -1 off the arm. */
  t: number;
  side: -1 | 1;
}

/** Where on one of the dead the stains and wounds fall. */
const soilOf = (L: Look): number => ((L.build ?? 1) * 53.7 + (L.height ?? 1) * 91.3) % 17;
const STAIN = col('#2a1f1a');
/** Big stains with an edge to them, most of them down the front: how much of one is on the cloth here. */
const stainAt = (soil: number, p: THREE.Vector3): number => THREE.MathUtils.smoothstep(noise3(p.x * 5.5 + soil, p.y * 4.2 + soil * 2, p.z * 5.5) + (p.z > 0 ? 0.06 : 0), 0.53, 0.6) * 0.66;

/** What hangs on the dead (a skirt, a helmet) is as filthy as their clothes: darkest at the hem. */
export function soilCloth(g: THREE.BufferGeometry, L: Look): void {
  const [p, c] = [g.getAttribute('position'), g.getAttribute('color')];
  if (!p || !c) return;
  const [soil, filth, at, k] = [soilOf(L), col('#33291f'), new THREE.Vector3(), new THREE.Color()];
  for (let i = 0; i < p.count; i++) {
    at.fromBufferAttribute(p, i);
    k.fromBufferAttribute(c, i);
    k.lerp(filth, Math.min(0.6, Math.max(0, 1 - at.y / 0.5) * 0.5 + Math.max(0, noise3(at.x * 14, at.y * 14, at.z * 14) - 0.45) * 0.9)).lerp(STAIN, stainAt(soil, at));
    c.setXYZ(i, k.r, k.g, k.b);
  }
}

/** A number a person keeps whatever they wear, from their skin and hair. */
function selfOf(L: Look): number {
  let h = 2166136261;
  for (const c of `${L.skin}|${L.hair}|${L.iris ?? ''}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 13;
  return Math.imul(h, 1540483477) >>> 8;
}

/** The shape of a person's face: their own (Look.face), or one that goes with their skin and hair. */
const faceShape = (L: Look): number => (L.eyes ? 0 : L.face ?? selfOf(L) % FACE_SHAPES.length);

/** Which face on the sheet (tools/bake-skin.mjs) a person wears. */
function faceCell(L: Look, kind: string): number {
  const ex = new Set(L.extras ?? []);
  const old = kind === 'oldman' || kind === 'oldwoman';
  const own = L.face ?? selfOf(L) >>> 5;
  const name: (typeof SKIN_FACES)[number] =
    kind === 'woman' ? (['woman', 'woman2', 'woman3', 'woman4'] as const)[own % 4]!
    : kind === 'girl' ? 'woman'
    : kind === 'oldwoman' ? 'oldwoman'
    : old ? (ex.has('beard') || ex.has('moustache') ? 'oldbeard' : 'oldman')
    : kind === 'boy' ? 'man'
    : ex.has('beard') ? 'beard'
    : ex.has('moustache') ? 'moustache'
    : ex.has('stubble') ? 'stubble'
    : own % 2 ? 'man2' : 'man';
  return SKIN_FACES.indexOf(name);
}

const topBone = [0, 0, 0, 0];
const topShare = [0, 0, 0, 0];

/** Adds the four bones that hold a corner most (its weights start at `at`), their shares made to add up to one. */
function topFour(w: ArrayLike<number>, at: number, bones: number[], shares: number[]): void {
  // (Most of a corner's weights are nothing, and are passed over.)
  topShare.fill(0);
  topBone.fill(0);
  for (let k = 0; k < HUMAN_BONES.length; k++) {
    const v = w[at + k]!;
    if (v <= topShare[3]!) continue;
    let j = 3;
    for (; j > 0 && v > topShare[j - 1]!; j--) {
      topShare[j] = topShare[j - 1]!;
      topBone[j] = topBone[j - 1]!;
    }
    topShare[j] = v;
    topBone[j] = k;
  }
  const sum = topShare[0]! + topShare[1]! + topShare[2]! + topShare[3]! || 1;
  for (let k = 0; k < 4; k++) {
    bones.push(topBone[k]!);
    shares.push(topShare[k]! / sum);
  }
}

export function dressBody(body: HumanBody, L: Look, opts: { dropRightArm?: boolean } = {}): Dressed {
  const J = body.joints;
  const fit = outfitFor(L, sexOf(L) === 'f');
  const ex = new Set(L.extras ?? []);
  /** A safety vest is worn over a T-shirt: one garment, its neck and sleeves in the shirt's colour. */
  const hiVis = L.topStyle === 'vest' && ex.has('reflective');
  const style = hiVis ? 'tshirt' : L.topStyle;
  const zombie = !!L.eyes;
  const soil = zombie ? soilOf(L) : 0;
  const stained = (p: THREE.Vector3): number => stainAt(soil, p);
  const wear = zombie ? 0 : L.wear ?? 0;
  const skin = col(L.skin);
  const hair = col(L.hair);
  /** The picture of a bearded face is a dark one, or an old man's grey one: what goes on under the jaw matches it. */
  const beard = body.spec.kind === 'oldman' ? mix(skin, hair, 0.12) : hair.getHSL({ h: 0, s: 0, l: 0 }).l > 0.4 ? col('#3a322c') : hair;
  const top = col(L.top);
  const trim = L.top2 ? col(L.top2) : shade(top, 0.75);
  const legs = style === 'overalls' ? top : col(L.legs);
  const shoes = col(L.shoes);
  const lips = L.lips ? col(L.lips) : mix(shade(skin, 0.72), col('#a0483e'), 0.25);
  const iris = col(L.iris ?? '#2e1c10');
  const filth = col('#33291f');

  const hipY = J.legL!.y;
  const waistY = hipY + 0.085;
  const kneeY = J.shinL!.y;
  const ankleY = J.footL!.y;
  const S = J.armL!;
  const sockY = kneeY - 0.075;
  const neckY = J.neck!.y;
  const tucked = style === 'office' || style === 'uniform' || style === 'school' || style === 'overalls';
  const sari = style === 'sari' || style === 'habit';
  const hemY = tucked ? waistY - 0.01 : sari ? ankleY : style === 'kurta' || ex.has('labcoat') ? kneeY + 0.08 : hipY - 0.07;
  const sleeveTo =
    style === 'vest' ? -1 : style === 'tshirt' ? 0.5 : style === 'sari' ? 0.42 : L.longSleeves || style === 'habit' || ex.has('labcoat') ? 1.93 : 0.82;
  const sleeveCol = hiVis || style === 'sari' || style === 'overalls' ? trim : ex.has('labcoat') ? col('#f6f5f0') : top;
  const vNeck = style === 'shirt' || style === 'checked' || style === 'office' || style === 'kurta' || style === 'uniform';
  // Lips, for the moustache and beard lines.
  let lipTop = -Infinity;
  let lipBot = Infinity;
  for (let i = 0; i < body.n; i++) {
    if (body.feature[i] !== Feature.Lips) continue;
    lipTop = Math.max(lipTop, body.pos[i * 3 + 1]!);
    lipBot = Math.min(lipBot, body.pos[i * 3 + 1]!);
  }
  const eyeY = J.eyeL!.y;
  // The mouth: an oval round the lips the bake marked, cut cleanly (the mesh is coarse there).
  let mx = 0;
  let my = 0;
  let mz = -Infinity;
  let nl = 0;
  for (let i = 0; i < body.n; i++) {
    if (body.feature[i] !== Feature.Lips) continue;
    my += body.pos[i * 3 + 1]!;
    mz = Math.max(mz, body.pos[i * 3 + 2]!);
    nl++;
  }
  my /= Math.max(1, nl);
  void mx;
  const child = body.spec.kind === 'boy' || body.spec.kind === 'girl';
  const zN = J.neck!.z;
  const collarR = style === 'habit' ? 0.052 : sexOf(L) === 'f' ? 0.08 : 0.074;
  // Thinned out for Low (and the infected), long hair no longer lies clear of the scalp everywhere:
  // the scalp under it gives way, or skin shows through on the crown. Cropped hair keeps its hairline.
  const worn = hairFor(L, body.spec.kind);
  const thin = (body.spec.low || zombie) && worn !== null && !/^(side|short|curly)$/.test(worn);
  /** Combed back off the face: the hair lies close, so the scalp under it is only painted, and there is no ledge at the hairline. */
  const sleek = worn !== null && SLEEK.has(worn);
  const skull = { back: Infinity, front: -Infinity, crown: -Infinity };
  if (thin || sleek) {
    const head = HUMAN_BONES.indexOf('head');
    for (let i = 0; i < body.n; i++) {
      const y = body.pos[i * 3 + 1]!;
      if (body.bone[i] !== head || body.feature[i] === Feature.Eye || y < eyeY + 0.02) continue;
      skull.back = Math.min(skull.back, body.pos[i * 3 + 2]!);
      skull.front = Math.max(skull.front, body.pos[i * 3 + 2]!);
      skull.crown = Math.max(skull.crown, y);
    }
  }
  /** How far the scalp is taken in here: all of it above the hairline, which is highest on the forehead. */
  const underHair = (p: THREE.Vector3): number => {
    if (!thin && !sleek) return 0;
    const h = skull.crown - eyeY;
    const line = eyeY + h * (0.32 + (sleek ? 0.42 : 0.36) * THREE.MathUtils.smoothstep((p.z - skull.back) / (skull.front - skull.back), 0.55, 0.95));
    return THREE.MathUtils.clamp((p.y - line) / (h * 0.16), 0, 1);
  };
  const sunk = (p: THREE.Vector3): number => (thin ? (sleek ? 0.004 : 0.012) * underHair(p) : 0);
  /** Negative on the neck and the skin a collar leaves bare (a cone round the neck, widening up). */
  const neckMask = (p: THREE.Vector3): number => Math.min(Math.hypot(p.x, p.z - zN) - (collarR + (p.y - (neckY - 0.045)) * 1.4), neckY - 0.012 - p.y);
  const neckline = neckY - 0.035;
  /** The lower edge of a sari's blouse. */
  const blouseY = S.y - 0.262;
  const strapOut = Math.abs(S.x) * 0.78;
  const strapIn = Math.abs(S.x) * 0.42;
  /** Negative in an open collar's V, on the front of the chest. */
  const vMask = (p: THREE.Vector3): number => Math.max(Math.abs(p.x) - (p.y - (neckline - 0.09)) * 0.5, -p.z);
  const lipW = (sexOf(L) === 'f' ? 0.023 : 0.025) * (child ? 0.85 : 1);
  /** Negative inside the lips. */
  const lipMask = (p: THREE.Vector3): number => {
    if (p.z < mz - 0.025) return 1;
    const dy = p.y - my;
    const ry = dy > 0 ? 0.0085 : 0.0105;
    return (p.x / lipW) ** 2 + (dy / ry) ** 2 - 1;
  };

  const armT = (p: THREE.Vector3, bone: string, side: 'L' | 'R'): number => {
    const sh = J['arm' + side]!;
    const el = J['fore' + side]!;
    const wr = J['wrist' + side]!;
    if (bone.startsWith('arm')) return Math.max(0, (sh.y - p.y) / (sh.y - el.y));
    if (bone.startsWith('fore')) return 1 + Math.max(0, (el.y - p.y) / (el.y - wr.y));
    return 2.2;
  };

  /** Colour, how far the cloth stands off the skin, and its surface (Surf). */
  const painted = (a: At): [THREE.Color, number, number] => {
    const { p, bone } = a;
    const isArm = a.t >= 0;
    const fabric = Surf.Fabric;
    const skinSurf = zombie ? Surf.Rock : Surf.None;
    // Arms.
    if (isArm) {
      if (a.t < sleeveTo) {
        let c = sleeveCol;
        // A rolled or cuffed edge.
        if (a.t > sleeveTo - 0.08) c = shade(c, 0.82);
        if (ex.has('reflective') && Math.abs(a.t - 0.75) < 0.06) c = col('#d8e04a');
        if (ex.has('armband') && a.side < 0 && a.t > 0.3 && a.t < 0.48) c = a.t < 0.33 || a.t > 0.45 ? col('#cfeaff') : col('#2a8ae0');
        return [c, 0.006, fabric];
      }
      if (ex.has('armband') && a.side < 0 && a.t > 0.3 && a.t < 0.48) return [col('#2a8ae0'), 0.004, fabric];
      if (ex.has('watch') && a.side < 0 && a.t > 1.8 && a.t < 1.88) return [col('#2a2a2e'), 0.005, Surf.Generic];
      if (wear > 0.7 && a.side < 0 && a.t > 1.2 && a.t < 1.45) return [col('#e8e2d4'), 0.005, fabric];
      return [skin, 0, skinSurf];
    }
    // Feet and the bottom of the shin: shoes, or none in a temple.
    if (/^(foot|shin|leg)/.test(bone) && p.y < ankleY + 0.035) {
      if (ex.has('dhoti')) return [skin, 0, skinSurf];
      if (ex.has('oneShoe') && a.side < 0) return [skin, 0, skinSurf];
      if (p.y < 0.022) return [shade(shoes, 0.5), 0.009, Surf.Generic];
      return [p.y > ankleY + 0.02 ? shade(shoes, 0.85) : shoes, 0.009, Surf.Generic];
    }
    // The head and neck.
    if (bone === 'head' || (bone === 'torso' && p.y > neckY - 0.15 && neckMask(p) < 0)) {
      return [skin, bone === 'head' ? -sunk(p) : 0, skinSurf];
    }
    // Legs, below the hem.
    if (/^(foot|shin|leg)/.test(bone) || ((bone === 'hips' || bone === 'torso') && p.y < hemY)) {
      if (p.y < hemY || /^(foot|shin)/.test(bone)) {
        // Below a dhoti's hem the leg is bare.
        if (ex.has('dhoti') && p.y < ankleY + 0.1) return [skin, 0, skinSurf];
        // Under a school skirt: bare knees, and socks pulled up to just below them.
        if (style === 'school' && !fit.legs) return p.y < sockY ? [legs, 0.004, fabric] : [p.y > waistY - 0.1 ? trim : skin, 0, skinSurf];
        let c = legs;
        if (ex.has('reflective') && Math.abs(p.y - (kneeY - 0.1)) < 0.025) c = col('#d8e04a');
        // Trousers stand off the shin more than the thigh: cloth hangs from the knee.
        const loose = p.y < kneeY ? 0.008 + 0.006 * (1 - (p.y - ankleY) / (kneeY - ankleY)) : 0.008;
        return [c, style === 'sari' && !ex.has('seated') ? 0 : loose, fabric];
      }
    }
    // The body, from the hem up to the neckline.
    if (vNeck && vMask(p) < 0) return [skin, 0, skinSurf];
    if (style === 'vest' && Math.abs(p.x) > strapOut && p.y > S.y - 0.13) return [skin, 0, skinSurf];
    if (style === 'vest' && p.y > neckline - (p.z > 0 ? 0.1 : 0.05) && Math.abs(p.x) < strapIn) return [skin, 0, skinSurf];
    let c = top;
    // A shirt under overalls, a sari's blouse, a vest's skin above its line.
    if (style === 'overalls' && p.y > S.y - 0.16) c = trim;
    if (style === 'sari') {
      // A short blouse, a bare waist, and the skirt from the hips down.
      if (p.y > blouseY) c = trim;
      else if (p.y > waistY - 0.01) return [skin, 0, skinSurf];
    }
    // An open jacket shows the shirt down its front; a lab coat its scrubs in the V.
    if (style === 'jacket' && p.z > 0.02 && Math.abs(p.x) < 0.035) c = trim;
    if (ex.has('labcoat')) {
      c = col('#f6f5f0');
      if (p.z > 0.02 && Math.abs(p.x) < Math.min(0.085, Math.max(0, (p.y - (S.y - 0.25)) * 0.45))) c = trim;
    }
    if (tucked && Math.abs(p.y - waistY) < 0.022 && !ex.has('labcoat')) c = style === 'overalls' ? shade(top, 0.7) : col('#2a2420');
    if (ex.has('toolbelt') && Math.abs(p.y - waistY) < 0.03) c = col('#5a3e26');
    if (ex.has('reflective') && (Math.abs(p.y - (S.y - 0.15)) < 0.022 || Math.abs(p.y - (S.y - 0.34)) < 0.022)) c = col('#d8e04a');
    // (A skirt hangs over the hips: nothing under it stands off.)
    if (style === 'sari' && !ex.has('seated') && p.y < waistY + 0.02) return [c, 0, fabric];
    return [c, bone === 'hips' ? 0.008 : 0.007, fabric];
  };

  /** Skin under a real garment stays skin; only what no garment covers is painted. */
  const paint = (a: At): [THREE.Color, number, number] => {
    const { p, bone } = a;
    const bare: [THREE.Color, number, number] = [skin, 0, zombie ? Surf.Rock : Surf.None];
    if (a.t >= 0) return fit.top && a.t < sleeveTo ? bare : painted(a);
    if (bone === 'head') return painted(a);
    if (bone === 'hips' && ex.has('dhoti')) return [top, 0.003, Surf.Fabric];
    const leg = /^(foot|shin|leg)/.test(bone);
    if (leg && p.y < ankleY + 0.035) return fit.shoes ? bare : painted(a);
    const lower = leg || p.y < hemY;
    if (lower ? fit.legs || fit.top === 'dungarees' : fit.top) return bare;
    return painted(a);
  };

  // ---- Cut the mesh along every edge of the clothes, so hems, cuffs and bands come out crisp. ----
  const NB = HUMAN_BONES.length;
  const vp: number[] = [];
  const vsk: number[] = [];
  /** Each vertex's face-shape sources: up to 4 [column + 1, weight] pairs (see FaceData). */
  const vm: Array<Array<[number, number]>> = [];
  const vb: number[] = [];
  const vf: number[] = [];
  /** Where each vertex lies on the picture of a face (0..1 across it), or far outside. */
  const vu: number[] = [];
  for (let i = 0; i < body.n; i++) {
    const [u, v] = [body.uv[i * 2]!, body.uv[i * 2 + 1]!];
    vu.push(...(u > 0 ? [1 - (v - SKIN_BOX.v) / SKIN_BOX.size, (u - SKIN_BOX.u) / SKIN_BOX.size] : [-9, -9]));
    vp.push(body.pos[i * 3]!, body.pos[i * 3 + 1]!, body.pos[i * 3 + 2]!);
    const w = new Array<number>(NB).fill(0);
    for (let k = 0; k < 4; k++) w[body.skinIndex[i * 4 + k]!]! += body.skinWeight[i * 4 + k]!;
    vsk.push(...w);
    const slot = body.face.slot[i]!;
    vm.push(slot ? [[slot, 1]] : []);
    vb.push(body.bone[i]!);
    vf.push(body.feature[i]!);
  }
  let tris: number[] = Array.from(body.index);
  if (opts.dropRightArm) {
    // A weapon arm is fitted at the right shoulder instead: leave the right arm off.
    const isRightArm = (v: number): boolean => /^(armR|foreR|handR)$/.test(HUMAN_BONES[vb[v]!]!);
    const keep: number[] = [];
    for (let t = 0; t < tris.length; t += 3) if (!(isRightArm(tris[t]!) && isRightArm(tris[t + 1]!) && isRightArm(tris[t + 2]!))) keep.push(tris[t]!, tris[t + 1]!, tris[t + 2]!);
    tris = keep;
  }
  /** A sleeve cut short of the garment's own cuff. */
  const sleeveCut = fit.top === 'shirt' ? Math.min(sleeveTo, 1.84) : Infinity;
  /** Positive where a vest's cloth is cut away: off the shoulders, and scooped at the neck. */
  const vestSide = (p: THREE.Vector3, bone: string): number => (/^(arm|fore|hand)/.test(bone) ? Math.abs(p.x) - strapOut : roundMin(Math.abs(p.x) - strapOut, p.y - (S.y - 0.13), 0.05));
  const vestNeck = (p: THREE.Vector3): number => roundMin(strapIn - Math.abs(p.x), p.y - (neckline - (p.z > 0 ? 0.1 : 0.05)), 0.055);
  const barefoot = (p: THREE.Vector3): boolean => ex.has('oneShoe') && p.x < 0;
  {
    // Skin that a garment covers for good is left out.
    const at = new THREE.Vector3();
    const gone = new Uint8Array(body.n);
    for (let i = 0; i < body.n; i++) {
      at.set(vp[i * 3]!, vp[i * 3 + 1]!, vp[i * 3 + 2]!);
      const bone = HUMAN_BONES[vb[i]!]!;
      const t = /^(arm|fore|hand)/.test(bone) ? armT(at, bone, at.x < 0 ? 'L' : 'R') : -1;
      // (Each outfit's list covers its shirt and its trousers alike: keep to this garment's part.)
      const onLeg = t < 0 && (/^(leg|shin|foot)/.test(bone) || at.y < hipY + 0.05);
      const top = !!fit.top && covers(fit.top, i) && (fit.top === 'dungarees' || !onLeg) && !(at.y > neckline - (at.z < zN - 0.01 ? 0.005 : 0.04) && Math.abs(at.x) < 0.11) && t < sleeveCut - 0.16 && !(style === 'vest' && Math.max(vestSide(at, bone), vestNeck(at)) > -0.035);
      const under = !!fit.under && covers(fit.under, i) && at.y < neckline - 0.04 && !onLeg;
      const legsHid = !!fit.legs && t < 0 && at.y < waistY - 0.03 && covers(fit.legs, i);
      // A long skirt hides the legs down to the ankles, a school skirt down the thigh.
      const skirt = t < 0 && at.y < waistY - 0.05 && ((sari && !ex.has('seated') && at.y > ankleY + 0.06) || (style === 'school' && !fit.legs && at.y > kneeY + 0.18));
      gone[i] = top || under || legsHid || skirt || (fit.shoes && !barefoot(at) && covers('shoes', i)) ? 1 : 0;
    }
    // What is kept under a collar is pressed in, so coarse cloth never shows skin through it.
    const sink = fit.under ? 0.024 : body.spec.low ? 0.012 : 0.007;
    if (style === 'vest' && fit.top) for (let i = 0; i < body.n; i++) {
      const bone = HUMAN_BONES[vb[i]!]!;
      at.set(vp[i * 3]!, vp[i * 3 + 1]!, vp[i * 3 + 2]!);
      if (bone !== 'torso' || at.y < hipY || !covers(fit.top, i)) continue;
      const k = THREE.MathUtils.smoothstep(-Math.max(vestSide(at, bone), vestNeck(at)), 0, 0.02);
      for (let a = 0; a < 3; a++) vp[i * 3 + a]! -= body.normal[i * 3 + a]! * 0.012 * k;
    }
    for (let i = 0; i < body.n; i++) {
      const y = vp[i * 3 + 1]!;
      const behind = vp[i * 3 + 2]! < zN - 0.01 && !hiVis;
      if (!fit.top || y > neckline + (behind ? 0.03 : 0) || y < waistY || !/^torso$/.test(HUMAN_BONES[vb[i]!]!) || !(covers(fit.under ?? fit.top, i) || behind) || style === 'vest') continue;
      for (let a = 0; a < 3; a++) vp[i * 3 + a]! -= body.normal[i * 3 + a]! * sink * Math.min(1, (neckline + (behind ? 0.03 : 0) - y) / 0.02);
    }
    // The same for the arm just inside a T-shirt's sleeve.
    const tee = fit.under ?? fit.top;
    if ((tee === 'tee' || tee === 'blouse') && style !== 'vest') {
      for (let i = 0; i < body.n; i++) {
        const bone = HUMAN_BONES[vb[i]!]!;
        if (!bone.startsWith('arm')) continue;
        at.set(vp[i * 3]!, vp[i * 3 + 1]!, vp[i * 3 + 2]!);
        const k = Math.min(1, Math.max(0, (0.68 - armT(at, bone, at.x < 0 ? 'L' : 'R')) / 0.14));
        for (let a = 0; a < 3; a++) vp[i * 3 + a]! -= body.normal[i * 3 + a]! * 0.012 * k;
      }
    }
    const keep: number[] = [];
    for (let t = 0; t < tris.length; t += 3) if (!(gone[tris[t]!] && gone[tris[t + 1]!] && gone[tris[t + 2]!])) keep.push(tris[t]!, tris[t + 1]!, tris[t + 2]!);
    tris = keep;
  }
  const P3 = (i: number): THREE.Vector3 => new THREE.Vector3(vp[i * 3], vp[i * 3 + 1], vp[i * 3 + 2]);
  const boneName = (i: number): string => HUMAN_BONES[vb[i]!]!;
  const sideOf = (x: number): 'L' | 'R' => (x < 0 ? 'L' : 'R');
  const isArmBone = (b: string): boolean => b.startsWith('arm') || b.startsWith('fore') || b.startsWith('hand');
  const tOf = (i: number): number => {
    const b = boneName(i);
    return isArmBone(b) ? armT(P3(i), b, sideOf(vp[i * 3]!)) : -1;
  };
  /** A new vertex on edge a-b at fraction t: every attribute interpolated. */
  const lerpVertex = (a: number, b: number, t: number): number => {
    const id = vp.length / 3;
    for (let c = 0; c < 3; c++) vp.push(vp[a * 3 + c]! + (vp[b * 3 + c]! - vp[a * 3 + c]!) * t);
    for (let c = 0; c < NB; c++) vsk.push(vsk[a * NB + c]! + (vsk[b * NB + c]! - vsk[a * NB + c]!) * t);
    vm.push(mixSources(vm[a]!, vm[b]!, t));
    for (let c = 0; c < 2; c++) vu.push(vu[a * 2 + c]! + (vu[b * 2 + c]! - vu[a * 2 + c]!) * t);
    vb.push(t < 0.5 ? vb[a]! : vb[b]!);
    vf.push(t < 0.5 ? vf[a]! : vf[b]!);
    return id;
  };
  /** Splits every triangle the zero line of `field` crosses (NaN: leave that vertex's triangles). */
  const cut = (field: (i: number) => number): void => {
    const val = new Map<number, number>();
    const f = (i: number): number => {
      let v = val.get(i);
      if (v === undefined) {
        v = field(i);
        val.set(i, v);
      }
      return v;
    };
    const edges = new Map<number, number>();
    const at = (a: number, b: number): number => {
      const key = a < b ? a * 1_000_000 + b : b * 1_000_000 + a;
      let id = edges.get(key);
      if (id === undefined) {
        const fa = f(a);
        const fb = f(b);
        id = lerpVertex(a, b, fa / (fa - fb));
        val.set(id, 0);
        edges.set(key, id);
      }
      return id;
    };
    const out: number[] = [];
    for (let t = 0; t < tris.length; t += 3) {
      let a = tris[t]!;
      let b = tris[t + 1]!;
      let c = tris[t + 2]!;
      const fa = f(a);
      const fb = f(b);
      const fc = f(c);
      if (!Number.isFinite(fa) || !Number.isFinite(fb) || !Number.isFinite(fc)) {
        out.push(a, b, c);
        continue;
      }
      const sa = fa >= 0;
      const sb = fb >= 0;
      const sc = fc >= 0;
      if (sa === sb && sb === sc) {
        out.push(a, b, c);
        continue;
      }
      // Turn the triangle so the vertex alone on its side comes first, keeping the winding.
      if (sb !== sa && sb !== sc) [a, b, c] = [b, c, a];
      else if (sc !== sa && sc !== sb) [a, b, c] = [c, a, b];
      const ab = at(a, b);
      const ac = at(a, c);
      out.push(a, ab, ac, ab, b, c, ab, c, ac);
    }
    tris = out;
  };
  /**
   * Halves the long edges near the zero line of `field` until they are `size` or shorter, so a curved
   * or cornered edge (a neckline, a V, a coat front) is followed closely where the body is coarse.
   * Whole edges are split for every triangle that shares them, so no crack opens.
   */
  const refine = (field: (i: number) => number, size: number): void => {
    for (let pass = 0; pass < 6; pass++) {
      const val = new Map<number, number>();
      const f = (i: number): number => {
        let v = val.get(i);
        if (v === undefined) val.set(i, (v = field(i)));
        return v;
      };
      const len = (a: number, b: number): number => Math.hypot(vp[a * 3]! - vp[b * 3]!, vp[a * 3 + 1]! - vp[b * 3 + 1]!, vp[a * 3 + 2]! - vp[b * 3 + 2]!);
      const keyOf = (a: number, b: number): number => (a < b ? a * 1_000_000 + b : b * 1_000_000 + a);
      const split = new Map<number, number>();
      for (let t = 0; t < tris.length; t += 3) {
        const v = [tris[t]!, tris[t + 1]!, tris[t + 2]!];
        const l = [len(v[0]!, v[1]!), len(v[1]!, v[2]!), len(v[2]!, v[0]!)];
        const m = Math.max(...l);
        if (m <= size) continue;
        const near = Math.min(...v.map((i) => Math.abs(f(i))).filter((x) => Number.isFinite(x)));
        if (!(near < m)) continue;
        const k = l.indexOf(m);
        const [a, b] = [v[k]!, v[(k + 1) % 3]!];
        const key = keyOf(a, b);
        if (!split.has(key)) split.set(key, lerpVertex(Math.min(a, b), Math.max(a, b), 0.5));
      }
      if (!split.size) return;
      const out: number[] = [];
      const emit = (a: number, b: number, c: number): void => {
        for (const [x, y, z] of [[a, b, c], [b, c, a], [c, a, b]] as const) {
          const mid = split.get(keyOf(x, y));
          if (mid === undefined) continue;
          emit(x, mid, z);
          emit(mid, y, z);
          return;
        }
        out.push(a, b, c);
      };
      for (let t = 0; t < tris.length; t += 3) emit(tris[t]!, tris[t + 1]!, tris[t + 2]!);
      tris = out;
    }
  };
  const onBones = (re: RegExp, fn: (p: THREE.Vector3, i: number) => number) => (i: number): number => (re.test(boneName(i)) && vf[i] !== Feature.Eye ? fn(P3(i), i) : Number.NaN);
  const BODY = /^(torso|hips|leg[LR]|shin[LR])$/;
  const vy = (y: number) => (p: THREE.Vector3): number => p.y - y;
  // (Only for painted clothes: real ones bring their own edges.)
  const topPaint = !fit.top;
  if (!sari && topPaint) cut(onBones(BODY, vy(hemY)));
  // On Low the coarse edge is kept: these people stand small on a phone.
  const fine = (field: (i: number) => number, size: number): ((i: number) => number) => {
    // The infected come in crowds, so theirs are followed less closely.
    if (!body.spec.low) refine(field, zombie ? size * 1.7 : size);
    return field;
  };
  if (topPaint) cut(fine(onBones(/^(torso|head|arm[LR])$/, (p) => (p.y > neckY - 0.15 ? neckMask(p) : Number.NaN)), 0.024));
  // (The infected come in crowds: the picture of the face is mouth enough for them.)
  if (!zombie) cut(onBones(/^head$/, (p) => (p.z > mz - 0.03 && Math.abs(p.y - my) < 0.03 ? lipMask(p) : Number.NaN)));
  if (vNeck && topPaint) cut(fine(onBones(/^torso$/, (p) => (p.y > neckline - 0.14 && p.z > 0 ? vMask(p) : Number.NaN)), 0.018));
  if (sleeveTo > 0 && topPaint) {
    cut((i) => (tOf(i) >= 0 ? tOf(i) - sleeveTo : Number.NaN));
    cut((i) => (tOf(i) >= 0 ? tOf(i) - (sleeveTo - 0.08) : Number.NaN));
  }
  if (style === 'school' && !fit.legs) cut(onBones(/^(shin|leg)/, vy(sockY)));
  if (style === 'sari') {
    cut(onBones(/^torso$/, vy(blouseY)));
    cut(onBones(BODY, vy(waistY - 0.01)));
  }
  const leftArmBand = (t0: number) => (i: number): number => (tOf(i) >= 0 && vp[i * 3]! < 0 ? tOf(i) - t0 : Number.NaN);
  if (ex.has('armband') && topPaint) for (const t0 of [0.3, 0.33, 0.45, 0.48]) cut(leftArmBand(t0));
  if (ex.has('watch')) for (const t0 of [1.8, 1.88]) cut(leftArmBand(t0));
  if (wear > 0.7) for (const t0 of [1.2, 1.45]) cut(leftArmBand(t0));

  // ---- Paint: each triangle takes the clothing at its middle; vertices split where two meet. ----
  const welded = new THREE.BufferGeometry();
  welded.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(vp), 3));
  welded.setIndex(tris);
  welded.computeVertexNormals();
  const wn = (welded.getAttribute('normal') as THREE.BufferAttribute).array as Float32Array;
  welded.dispose();
  const eyeC = { L: J.eyeL!, R: J.eyeR! };
  /** Colour, puff, surface and a key naming the piece of clothing. */
  const look = (p: THREE.Vector3, n: THREE.Vector3, b: number, f: number): [THREE.Color, number, number, string] => {
    const bone = HUMAN_BONES[b]!;
    const side: -1 | 1 = p.x < 0 ? -1 : 1;
    const sd = sideOf(p.x);
    if (f === Feature.Eye) {
      const d = p.clone().sub(eyeC[sd]).normalize();
      if (zombie) return [col(L.eyes!), 0, Surf.None, 'eye'];
      return [d.z > 0.985 ? col('#0c0806') : d.z > 0.925 ? iris : col('#ece2d6'), 0, Surf.None, 'eye'];
    }
    if (bone === 'head' && lipMask(p) < 0) return [zombie ? shade(skin, 0.5) : lips, 0, Surf.None, 'lips'];
    let [c, push, s] = paint({ p, n, bone, t: isArmBone(bone) ? armT(p, bone, sd) : -1, side });
    const key = `${push}|${s}|${c.getHexString()}`;
    const face = bone === 'head' && p.z > J.head!.z + 0.02;
    // (What follows is what baked crowds show: up close the picture of a face replaces it.)
    if (!zombie && bone === 'head' && Math.abs(p.y - eyeY - 0.021) < 0.006 && Math.abs(Math.abs(p.x) - Math.abs(J.eyeL!.x)) < 0.022 && p.z > J.head!.z + 0.04) c = mix(skin, hair, 0.55);
    // Close-cropped hair under caps and at the temples, where the drawn hair or a hat leaves a gap.
    if (bone === 'head' && L.hairStyle !== 'bald') c = mix(c, hair, 0.85 * THREE.MathUtils.smoothstep(p.y, eyeY - 0.004, eyeY + 0.012) * (1 - THREE.MathUtils.smoothstep(p.z, J.head!.z + 0.012, J.head!.z + 0.04)));
    if (sleek && bone === 'head') c = mix(c, hair, 0.9 * underHair(p));
    // Down to the nape as well: cropped hair is thin there.
    if (bone === 'head' && worn !== null) c = mix(c, hair, 0.85 * THREE.MathUtils.smoothstep(p.y, eyeY - 0.062, eyeY - 0.046) * (1 - THREE.MathUtils.smoothstep(p.z, J.head!.z - 0.05, J.head!.z - 0.03)));
    // A beard goes on up the side of the face, past the edge of its picture, to meet the hair.
    if (!zombie && bone === 'head' && ex.has('beard')) {
      const at = THREE.MathUtils.smoothstep(Math.abs(p.x), 0.04, 0.052) * THREE.MathUtils.smoothstep(p.z, J.head!.z - 0.006, J.head!.z + 0.01);
      const span = THREE.MathUtils.smoothstep(p.y, eyeY - 0.135, eyeY - 0.11) * (1 - THREE.MathUtils.smoothstep(p.y, eyeY + 0.004, eyeY + 0.02));
      c = mix(c, body.spec.kind === 'oldman' ? mix(skin, hair, 0.55) : beard, 0.6 * at * span);
    }
    if (face && !zombie) {
      const under = p.y < eyeY - 0.05 && p.y > lipBot - 0.07;
      if (ex.has('beard') && under && p.y < lipTop + 0.004 && Math.abs(p.x) < 0.075) c = mix(skin, beard, 0.9);
      else if ((ex.has('stubble') || (wear > 0.45 && ex.has('moustache'))) && under && p.y < lipTop) c = mix(skin, col('#2a2420'), 0.3);
      if ((ex.has('moustache') || ex.has('beard')) && p.y > lipTop - 0.002 && p.y < lipTop + 0.016 && Math.abs(p.x) < 0.028 + (lipTop + 0.016 - p.y) * 0.5) c = mix(hair, skin, 0.1);
      const cheek = Math.max(0, 1 - Math.hypot(Math.abs(p.x) - 0.045, p.y - (eyeY - 0.035)) / 0.03);
      c = mix(c, mix(skin, col('#c0504a'), 0.5), cheek * 0.12);
      const socket = Math.max(0, 1 - Math.hypot(Math.abs(p.x) - Math.abs(J.eyeL!.x), (p.y - eyeY) * 1.3) / 0.022);
      c = shade(c, 1 - socket * 0.12);
    }
    if (zombie) {
      const blot = noise3(p.x * 14, p.y * 14, p.z * 14);
      if (push === 0) {
        c = mix(c, col('#5a4a5e'), Math.max(0, blot - 0.55) * 0.9);
        // Veins gone dark under the skin, one deep old wound, and hands that have dug in the dirt.
        const vein = Math.abs(noise3(p.x * 19 + soil, p.y * 11, p.z * 19) - 0.5);
        c = mix(c, col('#3f4a58'), (1 - THREE.MathUtils.smoothstep(vein, 0.02, 0.06)) * 0.5);
        c = mix(c, col('#33201f'), THREE.MathUtils.smoothstep(noise3(p.x * 7 + soil, p.y * 5 + soil, p.z * 7), 0.62, 0.7) * 0.8);
        if (isArmBone(bone)) c = mix(c, filth, THREE.MathUtils.smoothstep(armT(p, bone, sd) + (blot - 0.5) * 0.7, 1.5, 2.1) * 0.6);
      } else {
        const fromHem = p.y < hemY + 0.25 ? 1 - (p.y - Math.min(hemY, waistY)) / 0.25 : 0;
        c = mix(c, filth, Math.min(0.7, Math.max(0, fromHem) * 0.45 + Math.max(0, blot - 0.5) * 0.8));
        c = mix(c, STAIN, stained(p));
      }
    } else if (wear > 0.2 && push > 0) {
      const dust = noise3(p.x * 9 + 3, p.y * 9, p.z * 9);
      c = mix(c, col('#a08a6a'), Math.max(0, dust - 0.55) * wear * 1.4);
    }
    // Checks are woven in the shader (surf + 16), pinned to the rest pose.
    if (style === 'checked' && s === Surf.Fabric && key.endsWith(top.getHexString()) && p.y >= hemY) s = Surf.Fabric + 16;
    return [c, push, s, key];
  };
  const out = { p: [] as number[], n: [] as number[], c: [] as number[], s: [] as number[], uv: [] as number[], si: [] as number[], sw: [] as number[], fi: [] as number[], fw: [] as number[] };
  const copies = new Map<string, number>();
  const outTris: number[] = [];
  const pa = new THREE.Vector3();
  const na = new THREE.Vector3();
  const cen = new THREE.Vector3();
  // First pass: what each triangle wears. A vertex where two pieces meet stays at the lesser
  // puff on both sides, so no crack opens between a sleeve and the skin below it.
  const nt = tris.length / 3;
  const triKey: string[] = new Array(nt);
  const triMid: Array<ReturnType<typeof look>> = new Array(nt);
  const triF = new Uint8Array(nt);
  const triB = new Uint8Array(nt);
  const triFace: boolean[] = new Array(nt);
  const minPush = new Map<number, number>();
  // (Nor is it any good under white hair: it is a dark one.)
  const bald = L.hairStyle === 'bald' || (L.hairStyle !== 'veil' && hair.getHSL({ h: 0, s: 0, l: 0 }).l > 0.4);
  const onFace = (i: number): boolean => {
    const [u, v] = [vu[i * 2]!, vu[i * 2 + 1]!];
    // The picture's hairline is left off a bald head.
    if (bald && (v < 0.22 || (v < 0.46 && Math.abs(u - 0.5) > 0.3))) return false;
    return u > 0 && u < 1 && v > 0 && v < 1;
  };
  const cell = faceCell(L, body.spec.kind);
  const keysAt = new Map<number, string>();
  const seam = new Set<number>();
  for (let t = 0; t < nt; t++) {
    const ids = [tris[t * 3]!, tris[t * 3 + 1]!, tris[t * 3 + 2]!];
    cen.set(0, 0, 0);
    for (const i of ids) cen.add(P3(i));
    cen.multiplyScalar(1 / 3);
    // Majority feature and bone for the triangle.
    const fm = vf[ids[0]!] === vf[ids[1]!] || vf[ids[0]!] === vf[ids[2]!] ? vf[ids[0]!]! : vf[ids[1]!]!;
    const bm = vb[ids[0]!] === vb[ids[1]!] || vb[ids[0]!] === vb[ids[2]!] ? vb[ids[0]!]! : vb[ids[1]!]!;
    na.fromArray(wn, ids[0]! * 3);
    const mid = look(cen.clone(), na, bm, fm);
    triMid[t] = mid;
    // Bare skin on the front of the face wears the skin's picture; the edge of it is plain.
    triFace[t] = fm !== Feature.Eye && HUMAN_BONES[bm] === 'head' && mid[1] === 0 && ids.every(onFace);
    triKey[t] = mid[3] + '|' + fm + (triFace[t] ? '|f' : '');
    triF[t] = fm;
    triB[t] = bm;
    for (const i of ids) {
      minPush.set(i, Math.min(minPush.get(i) ?? Infinity, mid[1]));
      const k0 = keysAt.get(i);
      if (k0 === undefined) keysAt.set(i, triKey[t]!);
      else if (k0 !== triKey[t]) seam.add(i);
    }
  }
  for (let t = 0; t < nt; t++) {
    const ids = [tris[t * 3]!, tris[t * 3 + 1]!, tris[t * 3 + 2]!];
    cen.set(0, 0, 0);
    for (const i of ids) cen.add(P3(i));
    cen.multiplyScalar(1 / 3);
    const key = triKey[t]!;
    const mid = triMid[t]!;
    for (const i of ids) {
      const ck = `${i}|${key}`;
      let o = copies.get(ck);
      if (o === undefined) {
        o = out.p.length / 3;
        copies.set(ck, o);
        // Painted a touch inside the triangle, so a vertex on an edge takes this side's cloth.
        pa.copy(P3(i)).lerp(cen, 0.2);
        na.fromArray(wn, i * 3);
        const own = look(pa, na, vb[i]!, triF[t]!);
        // Where an uncut edge leaves a vertex outside its triangle's cloth, take the triangle's.
        const c = own[3] === mid[3] ? own[0] : mid[0];
        const push = seam.has(i) ? minPush.get(i)! : mid[1];
        out.p.push(vp[i * 3]! + na.x * push, vp[i * 3 + 1]! + na.y * push, vp[i * 3 + 2]! + na.z * push);
        if (triFace[t]) {
          // Under the nose the mesh is coarse, and its shade reads as a dark notch: light it with the lip.
          const under = Math.max(0, 1 - Math.hypot((vu[i * 2]! - 0.5) / 0.05, (vu[i * 2 + 1]! - 0.57) / 0.045));
          if (under > 0) na.lerp(pa.set(0, 0, 1), Math.min(0.75, under * 1.6)).normalize();
        }
        out.n.push(na.x, na.y, na.z);
        out.c.push(c.r, c.g, c.b);
        out.s.push(mid[2]);
        if (triFace[t]) {
          out.uv[o * 2] = SKIN_UV + ((cell % SKIN_COLS) + vu[i * 2]!) / SKIN_COLS;
          out.uv[o * 2 + 1] = (Math.floor(cell / SKIN_COLS) + vu[i * 2 + 1]!) / Math.ceil(SKIN_FACES.length / SKIN_COLS);
        } else if (triF[t] === Feature.Eye) {
          pa.copy(P3(i)).sub(eyeC[sideOf(vp[i * 3]!)]).normalize();
          // The back of the ball never shows: keep it out of the iris.
          if (pa.z < 0) pa.setLength(1 / Math.max(0.2, Math.hypot(pa.x, pa.y)));
          out.uv[o * 2] = EYE_UV + pa.x;
          out.uv[o * 2 + 1] = pa.y;
        }
        topFour(vsk, i * NB, out.si, out.sw);
        const src = vm[i]!;
        for (let k = 0; k < 4; k++) {
          out.fi.push(src[k] ? -src[k]![0] : 0);
          out.fw.push(src[k] ? src[k]![1] : 0);
        }
      }
      outTris.push(o);
    }
  }
  void triB;

  // ---- Real garments: cut to length, dyed, and added to the same mesh. ----
  const trunk = body.depth(['torso', 'hips']).copy();
  const whole = body.depth(['hips', 'legL', 'legR', 'torso', 'shinL', 'shinR']).copy();
  const clothT = (p: THREE.Vector3, bone: string): number => (isArmBone(bone) ? armT(p, bone, sideOf(p.x)) : -1);
  const band = (p: THREE.Vector3, bone: string, t0: number): number => (isArmBone(bone) ? clothT(p, bone) - t0 : Number.NaN);
  const coat = ex.has('labcoat');
  const tuck = !!fit.top && tucked && style !== 'overalls' && !coat;
  let hem = hemY;
  const trousers = fit.legs ? new Girth(hang(fit.legs, body, !!body.spec.low).pos, J.hips?.z ?? 0, hipY - 0.12, hipY + 0.2) : null;
  const beltY = tuck && trousers && Number.isFinite(trousers.rim) ? trousers.rim - 0.014 : waistY - 0.026;
  /** What a safety vest leaves of the shirt under it (positive): a V at the neck, and the shoulders' ends. */
  const vestV = (p: THREE.Vector3): number => (p.y - (neckline - 0.17)) * 0.42 - Math.abs(p.x);
  const vestArm = (p: THREE.Vector3): number => roundMin(Math.abs(p.x) - strapOut * 1.05, p.y - (S.y - 0.12), 0.04);
  const wearIt = (name: Garment, dye: (p: THREE.Vector3, bone: string) => THREE.Color, shape: (c: Cloth) => void): Cloth => {
    const cloth = new Cloth(hang(name, body, !!body.spec.low));
    if (opts.dropRightArm) {
      const T = cloth.tris;
      const right = Array.from({ length: cloth.weld.length }, (_, i) => /^(armR|foreR|handR)$/.test(cloth.bone(i)));
      cloth.tris = [];
      for (let t = 0; t < T.length; t += 3) if (!(right[T[t]!] && right[T[t + 1]!] && right[T[t + 2]!])) cloth.tris.push(T[t]!, T[t + 1]!, T[t + 2]!);
    }
    shape(cloth);
    const nor = cloth.normals();
    const made = new Map<string, number>();
    const q = new THREE.Vector3();
    const mid = new THREE.Vector3();
    const surf = name === 'shoes' ? Surf.Generic : style === 'checked' && name === fit.top ? Surf.Fabric + 16 : Surf.Fabric;
    for (let t = 0; t < cloth.tris.length; t += 3) {
      const ids = [cloth.tris[t]!, cloth.tris[t + 1]!, cloth.tris[t + 2]!];
      mid.set(0, 0, 0);
      for (const i of ids) mid.add(cloth.at(i, q));
      mid.multiplyScalar(1 / 3);
      const dyed = dye(mid, cloth.bone(ids[0]!));
      // Where cloth is open to the eye (a collar, a sleeve's end) its inside is drawn too.
      const bone0 = cloth.bone(ids[0]!);
      const t0 = clothT(mid, bone0);
      const open = name !== 'shoes' && !zombie && !body.spec.low && (t0 >= 0 ? t0 > Math.min(sleeveCut, 0.62) - 0.14 && t0 < 1.9 : mid.y > neckline - 0.05);
      for (const inside of open ? [false, true] : [false]) for (const i of inside ? [ids[0]!, ids[2]!, ids[1]!] : ids) {
        const c = inside ? shade(dyed, 0.6) : dyed;
        const key = `${i}|${c.getHexString()}|${inside}`;
        const face = inside ? -1 : 1;
        let o = made.get(key);
        if (o === undefined) {
          o = out.p.length / 3;
          made.set(key, o);
          cloth.at(i, q);
          let cv = c;
          if (zombie) {
            const blot = noise3(q.x * 14, q.y * 14, q.z * 14);
            const low = Math.max(0, 1 - q.y / 0.45) * 0.4;
            cv = mix(c, filth, Math.min(0.75, low + Math.max(0, blot - 0.42) * 1.1));
            cv = mix(cv, STAIN, stained(q));
          } else if (wear > 0.2) {
            const dust = noise3(q.x * 9 + 3, q.y * 9, q.z * 9);
            cv = mix(c, col('#a08a6a'), Math.min(0.5, Math.max(0, dust - 0.5) * wear * 1.2 + Math.max(0, 1 - q.y / 0.4) * wear * 0.35));
          }
          out.p.push(q.x, q.y, q.z);
          out.n.push(nor[i * 3]! * face, nor[i * 3 + 1]! * face, nor[i * 3 + 2]! * face);
          out.c.push(cv.r, cv.g, cv.b);
          out.s.push(surf);
          out.uv[o * 2] = cloth.uv[i * 2]!;
          out.uv[o * 2 + 1] = cloth.uv[i * 2 + 1]!;
          topFour(cloth.w, i * NB, out.si, out.sw);
          out.fi.push(0, 0, 0, 0);
          out.fw.push(0, 0, 0, 0);
        }
        outTris.push(o);
      }
    }
    if (name !== 'shoes') {
      cloth.into(trunk);
      cloth.into(whole);
    }
    return cloth;
  };
  const vis = col('#d8e04a');
  const isBand = (y: number, at: number, half: number): boolean => Math.abs(y - at) < half;
  const chest = [S.y - 0.15, S.y - 0.34];
  if (fit.under) {
    wearIt(fit.under, () => trim, (c) => {
      // Pressed flat under the bib.
      const nor = c.normals();
      for (let i = 0; i < c.weld.length; i++) {
        if (isArmBone(c.bone(i))) continue;
        const k = Math.min(1, Math.max(0, (S.y - 0.05 - c.p[i * 3 + 1]!) / 0.05)) * 0.024;
        for (let a = 0; a < 3; a++) c.p[i * 3 + a]! -= nor[i * 3 + a]! * k;
      }
    });
  }
  if (fit.top) {
    const main = coat ? col('#f6f5f0') : top;
    const vWidth = (y: number): number => Math.min(0.085, Math.max(0, (y - (S.y - 0.25)) * 0.45));
    const cloth = wearIt(
      fit.top,
      (p, bone) => {
        const t = clothT(p, bone);
        if (hiVis && (t >= 0 || vestArm(p) > 0 || (p.z > zN ? vestV(p) > 0 : p.y > neckline + 0.005))) return trim;
        if (t >= 0) {
          if (ex.has('reflective') && isBand(t, 0.75, 0.06)) return vis;
          if (ex.has('armband') && p.x < 0 && t > 0.3 && t < 0.48) return t < 0.33 || t > 0.45 ? col('#cfeaff') : col('#2a8ae0');
          return t > sleeveCut - 0.08 ? shade(main, 0.82) : main;
        }
        if (style === 'jacket' && p.z > 0.02 && Math.abs(p.x) < 0.035) return trim;
        if (coat && p.z > 0.02 && Math.abs(p.x) < vWidth(p.y)) return trim;
        if (ex.has('reflective') && chest.some((y) => isBand(p.y, y, 0.022))) return vis;
        return main;
      },
      (c) => {
        if (tuck) {
          // The tails are cut in a curve, high at the sides: drawn down till they reach the belt.
          const TURN = 24;
          const turn = (i: number): number => ((Math.atan2(c.p[i * 3]!, c.p[i * 3 + 2]!) / (Math.PI * 2) + 1) % 1) * TURN;
          const tail = new Float32Array(TURN).fill(Infinity);
          const ids = Array.from({ length: c.weld.length }, (_, i) => i).filter((i) => !isArmBone(c.bone(i)) && c.p[i * 3 + 1]! < waistY + 0.16);
          for (const i of ids) for (const d of [0, 1]) {
            const k = (Math.floor(turn(i)) + d) % TURN;
            tail[k] = Math.min(tail[k]!, c.p[i * 3 + 1]!);
          }
          for (const i of ids) {
            const t = turn(i);
            const [a, b] = [tail[Math.floor(t) % TURN]!, tail[(Math.floor(t) + 1) % TURN]!];
            const low = a + (b - a) * (t % 1);
            const down = low - (beltY - 0.03);
            if (Number.isFinite(low) && down > 0) c.p[i * 3 + 1]! -= down * Math.max(0, 1 - Math.max(0, c.p[i * 3 + 1]! - low) / 0.14);
          }
          // Tucked in: the shirt ends at the belt and draws in towards it.
          c.cut((p, bone) => (isArmBone(bone) ? Number.NaN : beltY - 0.004 - p.y), true);
          for (let i = 0; i < c.weld.length; i++) {
            if (isArmBone(c.bone(i))) continue;
            const k = Math.max(0, 1 - (c.p[i * 3 + 1]! - beltY) / 0.09);
            if (k <= 0) continue;
            const s = 1 - 0.07 * Math.min(1, k) ** 1.5;
            c.p[i * 3]! *= s;
            c.p[i * 3 + 2]! *= s;
          }
        }
        // A shirt worn loose falls outside the trousers, all the way round.
        if (!tuck && trousers) for (let i = 0; i < c.weld.length; i++) if (!isArmBone(c.bone(i))) trousers.clear(c.p, i, 0.006);
        if (hiVis) {
          if (!body.spec.low && !zombie) c.refine((p, bone) => (isArmBone(bone) ? 1 : Math.min(Math.abs(vestArm(p)), p.z > zN ? Math.abs(vestV(p)) : 1)), 0.03, [-0.21, S.y - 0.2, 0.21, S.y + 0.08]);
          c.cut((p, bone) => (isArmBone(bone) ? Number.NaN : vestArm(p)));
          c.cut((p, bone) => (isArmBone(bone) || p.z <= zN ? Number.NaN : vestV(p)));
          c.cut((p, bone) => (isArmBone(bone) || p.z > zN ? Number.NaN : p.y - (neckline + 0.005)));
        }
        if (Number.isFinite(sleeveCut)) {
          c.cut((p, bone) => band(p, bone, sleeveCut), true);
          c.cut((p, bone) => band(p, bone, sleeveCut - 0.08));
        }
        // A torn hem.
        if (ex.has('torn') && !tuck && style !== 'kurta') {
          let y0 = Infinity;
          for (let i = 0; i < c.weld.length; i++) if (!isArmBone(c.bone(i))) y0 = Math.min(y0, c.p[i * 3 + 1]!);
          c.cut((p, bone) => (isArmBone(bone) ? Number.NaN : y0 + 0.022 + 0.02 * Math.sin(Math.atan2(p.x, p.z) * 11 + p.x * 30) - p.y), true);
        }
        if (style === 'vest') {
          if (!body.spec.low && !zombie) c.refine((p, bone) => Math.max(vestSide(p, bone), vestNeck(p)), 0.03, [-0.18, S.y - 0.2, 0.18, S.y + 0.08]);
          c.cut(vestSide, true);
          c.cut(vestNeck, true);
        }
        // (Each side on its own: a triangle may reach right across the opening.)
        for (const s of [-1, 1]) {
          if (style === 'jacket') c.cut((p) => (p.z > 0.02 ? s * p.x - 0.035 : Number.NaN));
          if (coat) c.cut((p) => (p.z > 0.02 ? s * p.x - vWidth(p.y) : Number.NaN));
        }
        if (ex.has('reflective')) {
          for (const y of chest) for (const d of [-0.022, 0.022]) c.cut((p, bone) => (isArmBone(bone) ? Number.NaN : p.y - y - d));
          for (const t0 of [0.69, 0.81]) c.cut((p, bone) => band(p, bone, t0));
        }
        if (ex.has('armband')) for (const t0 of [0.3, 0.33, 0.45, 0.48]) c.cut((p, bone) => (p.x < 0 ? band(p, bone, t0) : Number.NaN));
      },
    );
    if (!tuck && fit.legs) {
      hem = Infinity;
      for (const i of cloth.tris) if (!isArmBone(cloth.bone(i))) hem = Math.min(hem, cloth.p[i * 3 + 1]!);
    }
  }
  if (fit.legs) {
    wearIt(
      fit.legs,
      (p) => (ex.has('reflective') && isBand(p.y, kneeY - 0.1, 0.025) ? vis : legs),
      (c) => {
        // The waistband under a loose shirt is never seen: it is drawn in, and its top left out.
        if (!tuck) for (let i = 0; i < c.weld.length; i++) {
          const k = Math.min(1, Math.max(0, (c.p[i * 3 + 1]! - hem + 0.02) / 0.05)) * 0.08;
          c.p[i * 3]! *= 1 - k;
          c.p[i * 3 + 2]! *= 1 - k;
        }
        if (tuck) c.cut((p) => p.y - (beltY + 0.006), true);
        // Nor are the thighs under a kurta's tails.
        if (style === 'kurta') c.cut((p) => p.y - (kneeY + 0.18), true);
        else if (!tuck && Number.isFinite(hem)) c.cut((p) => p.y - (hem + (ex.has('torn') ? 0.08 : 0.06)), true);
        if (ex.has('reflective')) for (const d of [-0.025, 0.025]) c.cut((p) => p.y - (kneeY - 0.1 + d));
      },
    );
  }
  if (fit.shoes) {
    wearIt(
      'shoes',
      (p) => (p.y < 0.02 ? shade(shoes, 0.5) : shoes),
      (c) => {
        if (ex.has('oneShoe')) c.tris = c.tris.filter((_, k, T) => c.p[T[k - (k % 3)]! * 3]! > 0);
        // Socks end just inside the trousers.
        if (fit.legs || fit.top === 'dungarees') c.tris = c.tris.filter((_, k, T) => [0, 1, 2].some((d) => c.p[T[k - (k % 3) + d]! * 3 + 1]! < 0.08));
        // Under a long skirt only the foot shows.
        if (sari && !ex.has('seated')) c.cut((p) => p.y - (ankleY - 0.03), true);
        if (style === 'school' && !fit.legs) c.cut((p) => p.y - (ankleY - 0.012), true);
        c.cut((p) => p.y - 0.02);
      },
    );
  }
  const nOut = out.p.length / 3;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(out.n, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(out.c, 3));
  g.setAttribute('surf', new THREE.Float32BufferAttribute(out.s, 1));
  g.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(nOut), 1));
  g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from({ length: nOut * 2 }, (_, i) => out.uv[i] ?? 0), 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(out.si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(out.sw, 4));
  g.setIndex(nOut > 65535 ? new THREE.Uint32BufferAttribute(outTris, 1) : new THREE.Uint16BufferAttribute(outTris, 1));
  g.setAttribute('aFaceI', new THREE.Float32BufferAttribute(out.fi, 4));
  g.setAttribute('aFaceW', new THREE.Float32BufferAttribute(out.fw, 4));
  g.userData.face = body.face;
  return { geometry: g, hemY: hem, waistY, trunk, whole, beltY, puff: fit.top ? 0.004 : 0.009 };
}

/**
 * The face-shape sources of a vertex cut at `t` along a-b: both ends' sources, weighted, the four
 * strongest kept (cuts rarely stack more than twice on a face, so this is exact in practice).
 */
function mixSources(a: Array<[number, number]>, b: Array<[number, number]>, t: number): Array<[number, number]> {
  if (!a.length && !b.length) return [];
  const m = new Map<number, number>();
  for (const [s, w] of a) m.set(s, (m.get(s) ?? 0) + w * (1 - t));
  for (const [s, w] of b) m.set(s, (m.get(s) ?? 0) + w * t);
  return [...m.entries()].filter(([, w]) => w > 1e-5).sort((x, y) => y[1] - x[1]).slice(0, 4);
}

/** Soft normals for loose triangles that share corners; a lining keeps its own, facing inwards. */
function smoothNormals(g: THREE.BufferGeometry): void {
  g.computeVertexNormals();
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  const at = new Map<string, Array<{ n: THREE.Vector3; ids: number[] }>>();
  for (let i = 0; i < p.count; i++) {
    const key = `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`;
    const v = new THREE.Vector3().fromBufferAttribute(n, i);
    let sides = at.get(key);
    if (!sides) at.set(key, (sides = []));
    const same = sides.find((s) => s.n.dot(v) > 0);
    if (same) {
      same.n.add(v);
      same.ids.push(i);
    } else sides.push({ n: v, ids: [i] });
  }
  for (const sides of at.values()) for (const s of sides) {
    s.n.normalize();
    for (const i of s.ids) n.setXYZ(i, s.n.x, s.n.y, s.n.z);
  }
}

/**
 * Cloth hanging round the body from y0 down to y1 (a sari's skirt, kurta tails, a coat's tails, a
 * school skirt): each ring follows the body's real outline at the top and flares to `flare` times
 * the hip's spread at the bottom, falling in soft folds. Built in the figure frame.
 */
export function hangingCloth(body: HumanBody, y0: number, y1: number, colour: string, flare: number, opts: { border?: string; folds?: number; open?: boolean; map?: DepthMap; snug?: boolean; lined?: boolean } = {}): THREE.BufferGeometry {
  const map = opts.map ?? body.depth(['hips', 'legL', 'legR', 'torso', 'shinL', 'shinR']);
  const SEG = body.spec.low ? 20 : 32;
  const ROWS = opts.snug ? 1 : 9;
  const cz = (map.frontAt(0, y0, 0.1) + map.backAt(0, y0, -0.1)) / 2;
  const top = map.ring(y0, cz, SEG);
  const pos: number[] = [];
  const colr: number[] = [];
  const base = col(colour);
  const border = opts.border ? col(opts.border) : null;
  const folds = opts.folds ?? 8;
  const rings: THREE.Vector3[][] = [];
  // Never inside the body or the trousers below: each ring is at least as wide as all it has passed.
  // (A coat's or a kurta's tails leave the garment above them close to it, and stand off further down:
  // begun a finger's breadth out, they looked like a box hung round the hips.)
  const tails = !!(opts.lined || opts.open);
  let reach = top.map((x) => x + (opts.snug ? 0.011 : tails ? 0.003 : 0.009));
  if (opts.snug) {
    // A belt clears what is just below it too, and runs taut.
    const under = map.ring(y1 - 0.01, cz, SEG);
    reach = reach.map((x, k) => Math.max(x, under[k]! + 0.008));
    reach = reach.map((x, k) => Math.max(x, (reach[(k + 1) % SEG]! + reach[(k + SEG - 1) % SEG]!) / 2));
  }
  for (let r = 0; r <= ROWS; r++) {
    // Closer rings near the top, where the cloth follows the hips.
    const v = (r / ROWS) ** 1.4;
    const y = y0 + (y1 - y0) * v;
    const ring: THREE.Vector3[] = [];
if (!opts.snug) {
      const at = map.ring(y, cz, SEG);
      const off = opts.open ? 0.024 : 0.012;
      const clear = tails ? THREE.MathUtils.lerp(0.003, off, Math.min(1, v * 5)) : off;
      reach = reach.map((x, k) => Math.max(x, at[k]! + clear));
      // Taut between its high points, not dipping into every hollow.
      reach = reach.map((x, k) => Math.max(x, (reach[(k + 1) % SEG]! + reach[(k + SEG - 1) % SEG]!) / 2));
    }
    for (let k = 0; k <= SEG; k++) {
      const a = (k / SEG) * Math.PI * 2;
      // Falls straight from the widest it has passed, spreading and folding as it goes down.
      const rr = reach[k % SEG]! * (1 + (flare - 1) * v * v) + Math.sin(a * folds) * (tails ? 0.009 : 0.014) * Math.min(1, v * 1.6);
      ring.push(new THREE.Vector3(Math.cos(a) * rr, y, cz + Math.sin(a) * rr));
    }
    rings.push(ring);
  }
  // An open coat is buttoned at the waist and falls apart below, at the front (angle pi/2 is +z).
  const front = SEG / 4;
  const parted = (r: number, side: number): THREE.Vector3 => {
    const p = rings[r]![front]!;
    const w = Math.min(1, (r / ROWS) ** 1.4 * 1.5) * 0.92;
    return p.clone().lerp(rings[r]![front + side]!, w);
  };
  for (let r = 0; r < ROWS; r++) {
    for (let k = 0; k < SEG; k++) {
      const left = opts.open && k === front - 1;
      const right = opts.open && k === front;
      const a = right ? parted(r, 1) : rings[r]![k]!;
      const b = left ? parted(r, -1) : rings[r]![k + 1]!;
      const c = right ? parted(r + 1, 1) : rings[r + 1]![k]!;
      const d = left ? parted(r + 1, -1) : rings[r + 1]![k + 1]!;
      const cc = border && r === ROWS - 1 ? border : base;
      const quad = pos.length / 3;
      // Outside, then the inside that shows past a hem or an open front.
      for (const q of tails ? [a, b, c, b, d, c, a, c, b, b, c, d] : [a, b, c, b, d, c]) {
        pos.push(q.x, q.y, q.z);
        const k = pos.length / 3 - quad > 6 ? 0.6 : 1;
        colr.push(cc.r * k, cc.g * k, cc.b * k);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  smoothNormals(g);
  return g;
}

/** A dupatta: across the chest in a soft curve, over both shoulders, and its ends down the back. */
export function dupatta(map: DepthMap, waistY: number, shoulder: THREE.Vector3, colour: string, lift: number): THREE.BufferGeometry {
  const X = Math.abs(shoulder.x) * 0.6;
  const ACROSS = 12;
  const topY = (x: number): number => {
    for (let y = shoulder.y + 0.12; y > shoulder.y - 0.1; y -= 0.004) if (Number.isFinite(map.frontAt(x, y, Number.NaN))) return y;
    return shoulder.y;
  };
  const grid: THREE.Vector3[][] = [];
  const side: number[] = [];
  /** The folds along it: they wander a little, and lie closer where it goes over a shoulder. */
  const fold = (u: number, along: number, gather: number): number => Math.cos(u * 8.6 + Math.sin(along * 5) * 0.9 + along * 1.7) * (0.6 + 0.4 * gather);
  const row = (front: boolean, at: (u: number) => [number, number], gather: number): void => {
    grid.push(Array.from({ length: ACROSS + 1 }, (_, k) => {
      const u = (k / ACROSS) * 2 - 1;
      const [x, y0] = at(u);
      const ty = topY(x);
      const y = Math.min(ty + 0.01, y0);
      const off = lift + gather * 0.01 + fold(u, grid.length / 14, gather) * 0.0055;
      return new THREE.Vector3(x, y, front ? map.frontAt(x, Math.min(y, ty), 0.05) + off : map.backAt(x, Math.min(y, ty), -0.05) - off);
    }));
    side.push(front ? 1 : -1);
  };
  const BACK = 10;
  const FRONT = 22;
  const half = 0.052;
  for (let i = 0; i <= BACK; i++) {
    const q = i / BACK;
    row(false, (u) => [-X + u * (half + 0.018 * (1 - q)), THREE.MathUtils.lerp(waistY + 0.05, topY(-X) + 0.01, q)], q ** 4);
  }
  const mid = (t: number): [number, number] => [-X + 2 * X * t, topY(X) + 0.004 - 0.185 * Math.sin(Math.PI * t) ** 0.75];
  for (let i = 0; i <= FRONT; i++) {
    const t = i / FRONT;
    const [a, b] = [mid(Math.max(0, t - 0.02)), mid(Math.min(1, t + 0.02))];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [nx, ny] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    const [x, y] = mid(t);
    row(true, (u) => [x + nx * u * half, y + ny * u * half], Math.abs(t * 2 - 1) ** 6);
  }
  for (let i = 0; i <= BACK; i++) {
    const q = 1 - i / BACK;
    row(false, (u) => [X - u * (half + 0.018 * (1 - q)), THREE.MathUtils.lerp(waistY + 0.05, topY(X) + 0.01, q)], q ** 4);
  }
  // Cloth spans the hollows of a body.
  for (let pass = 0; pass < 6; pass++) for (let i = 1; i + 1 < grid.length; i++) {
    const s = side[i]!;
    if (side[i - 1] !== s || side[i + 1] !== s) continue;
    for (let k = 0; k <= ACROSS; k++) {
      const p = grid[i]![k]!;
      const along = (grid[i - 1]![k]!.z + grid[i + 1]![k]!.z) / 2;
      p.z = s * Math.max(s * p.z, s * along - 0.001);
    }
  }
  const main = col(colour);
  const edge = shade(main, 0.72);
  return sheetOf(grid, (i, k) => (k === 0 || k === ACROSS - 1 || i < 1 || i > grid.length - 3 ? edge : main), (i, k) => 0.94 + 0.14 * fold((k / ACROSS) * 2 - 1, i / 14, 0.5));
}

/** A grid of points as cloth with two sides: what colour each square is, and how light each corner lies in its folds. */
function sheetOf(grid: THREE.Vector3[][], colour: (i: number, k: number) => THREE.Color, light: (i: number, k: number) => number): THREE.BufferGeometry {
  const pos: number[] = [];
  const colr: number[] = [];
  for (let i = 0; i + 1 < grid.length; i++) for (let k = 0; k + 1 < grid[i]!.length; k++) {
    const at = [[i, k], [i, k + 1], [i + 1, k], [i, k + 1], [i + 1, k + 1], [i + 1, k]] as const;
    const c = colour(i, k);
    for (const back of [false, true]) for (const [a, b] of back ? [...at].reverse() : at) {
      const p = grid[a]![b]!;
      const t = light(a, b) * (back ? 0.6 : 1);
      pos.push(p.x, p.y, p.z);
      colr.push(c.r * t, c.g * t, c.b * t);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  smoothNormals(g);
  return g;
}

/**
 * The skirt of a sari: wound round the hips and tucked in at the waist, a sheaf of pleats falling down
 * the front of it to the feet and broad soft folds round the rest, with its border at the hem.
 */
export function sariSkirt(body: HumanBody, map: DepthMap, y0: number, y1: number, colour: string, border: string): THREE.BufferGeometry {
  const SEG = 48;
  const ROWS = body.spec.low ? 8 : 12;
  // Round it: close together across the sheaf in front, where the pleats are, and wider apart elsewhere.
  const [sheaf, rest] = body.spec.low ? [18, 16] : [40, 30];
  const [A0, A1] = [Math.PI / 2 - 0.46, Math.PI / 2 + 0.54];
  const around = [...Array.from({ length: sheaf }, (_, i) => A0 + ((A1 - A0) * i) / sheaf), ...Array.from({ length: rest + 1 }, (_, i) => A1 + ((Math.PI * 2 - A1 + A0) * i) / rest)];
  const main = col(colour);
  const edge = col(border);
  const cz = (map.frontAt(0, y0, 0.1) + map.backAt(0, y0, -0.1)) / 2;
  let reach = map.ring(y0, cz, SEG).map((x) => x + 0.011);
  const rings: THREE.Vector3[][] = [];
  const tint: number[][] = [];
  const { smoothstep } = THREE.MathUtils;
  for (let r = 0; r <= ROWS; r++) {
    const v = r === ROWS ? 1 : (r / (ROWS - 1)) ** 1.25 * 0.94;
    const y = y0 + (y1 - y0) * v;
    const at = map.ring(y, cz, SEG);
    reach = reach.map((x, k) => Math.max(x, at[k]! + 0.011 + 0.003 * Math.min(1, v * 5)));
    reach = reach.map((x, k) => Math.max(x, (reach[(k + 1) % SEG]! + reach[(k + SEG - 1) % SEG]!) / 2));
    const ring: THREE.Vector3[] = [];
    const shades: number[] = [];
    for (const a of around) {
      const u = ((a / (Math.PI * 2)) % 1) * SEG;
      const near = THREE.MathUtils.lerp(reach[Math.floor(u) % SEG]!, reach[(Math.floor(u) + 1) % SEG]!, u % 1);
      const [c, si] = [Math.cos(a), Math.sin(a)];
      // The sheaf is a hand's breadth at the waist and opens out towards the feet.
      const wide = 0.24 + 0.17 * v;
      const fan = si > 0 ? Math.exp(-(((c + 0.04) / wide) ** 4)) : 0;
      const pleat = Math.cos((c + 0.04) / wide * 14) * fan;
      // The rest falls from the hips in long folds that lean a little, as cloth does that is wound.
      const soft = (1 - fan) * (Math.sin(a * 5 + v * 1.5 + 0.6) * 0.6 + Math.sin(a * 9 - v * 2.1) * 0.4);
      const open = smoothstep(v, 0.02, 0.5);
      const rr = near * (1 + 0.13 * v * v) + pleat * (0.003 + 0.007 * open) + fan * 0.016 * smoothstep(v, 0, 0.2) + soft * 0.016 * smoothstep(v, 0.12, 0.8);
      ring.push(new THREE.Vector3(c * rr, y, cz + si * rr));
      shades.push(0.9 + pleat * 0.24 * (0.5 + 0.5 * open) + soft * 0.16 * smoothstep(v, 0.1, 0.6));
    }
    rings.push(ring);
    tint.push(shades);
  }
  // (Rings run round; a sheet is seen from outside when its columns run the way these do.)
  return sheetOf(rings, (i) => (i === ROWS - 1 ? edge : main), (i, k) => tint[i]![k]!);
}

/**
 * A dhoti: one length of white cotton wrapped into two loose legs, tucked up between them, with its
 * pleats falling in a fan down the front and a coloured border along the hem. It clears the legs all
 * the way down and ends above the ankle.
 */
export function dhoti(body: HumanBody, map: DepthMap, y0: number, y1: number, colour: string, border: string): THREE.BufferGeometry {
  const SEG = body.spec.low ? 32 : 56;
  const ROWS = 12;
  const main = col(colour);
  const edge = col(border);
  const cz = (map.frontAt(0, y0, 0.1) + map.backAt(0, y0, -0.1)) / 2;
  let reach = map.ring(y0, cz, SEG).map((x) => x + 0.005);
  const rings: THREE.Vector3[][] = [];
  const tint: number[][] = [];
  const { smoothstep } = THREE.MathUtils;
  for (let r = 0; r <= ROWS; r++) {
    // The last two rows are the border.
    const v = r === ROWS ? 1 : (r / (ROWS - 1)) * 0.955;
    const y = y0 + (y1 - y0) * v;
    const at = map.ring(y, cz, SEG);
    reach = reach.map((x, k) => Math.max(x * (r ? 0.985 : 1), at[k]! + 0.005 + 0.011 * Math.min(1, v * 4)));
    reach = reach.map((x, k) => Math.max(x, (reach[(k + 1) % SEG]! + reach[(k + SEG - 1) % SEG]!) / 2));
    const loose = smoothstep(v, 0.1, 0.6);
    const ring: THREE.Vector3[] = [];
    const shades: number[] = [];
    for (let k = 0; k <= SEG; k++) {
      const a = (k / SEG) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      // Taken in between the legs, behind and (less, under the pleats) in front.
      const cleft = Math.exp(-((c / 0.26) ** 2)) * loose * (s < 0 ? 0.42 : 0.24);
      // Fine pleats down the front, broad soft folds round the rest.
      const fan = s > 0 ? Math.exp(-((c / 0.4) ** 2)) : 0;
      const wave = fan * Math.cos(c * 44) * 0.008 + (1 - fan) * Math.sin(a * 7 + v * 1.6) * 0.007;
      const rr = Math.max(reach[k % SEG]! * (1 - cleft), at[k % SEG]! + 0.012 * loose) + wave * Math.min(1, v * 2.5) + fan * 0.02 * loose;
      ring.push(new THREE.Vector3(c * rr, y - fan * 0.03 * loose * v, cz + s * rr));
      shades.push(1 + wave * 13 - cleft * 0.35);
    }
    rings.push(ring);
    tint.push(shades);
  }
  const pos: number[] = [];
  const colr: number[] = [];
  for (let r = 0; r < ROWS; r++) for (let k = 0; k < SEG; k++) {
    const at = [[r, k], [r, k + 1], [r + 1, k], [r, k + 1], [r + 1, k + 1], [r + 1, k]] as const;
    const c = r === ROWS - 1 ? edge : main;
    // Outside, then the inside that shows past the hem.
    for (const back of [false, true]) for (const [i, j] of back ? [...at].reverse() : at) {
      const p = rings[i]![j]!;
      const t = Math.min(1.04, tint[i]![j]!) * (back ? 0.6 : 1);
      pos.push(p.x, p.y, p.z);
      colr.push(c.r * t, c.g * t, c.b * t);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  smoothNormals(g);
  return g;
}

/** Where a length of cloth lies that is folded over the left shoulder: rows from its front end, over the top, to its back end. */
function overShoulder(map: DepthMap, waistY: number, shoulder: THREE.Vector3, lift: number, half = 0.056): THREE.Vector3[][] {
  const X = -Math.abs(shoulder.x) * 0.62;
  const ACROSS = 10;
  const DOWN = 14;
  const topY = (x: number): number => {
    for (let y = shoulder.y + 0.12; y > shoulder.y - 0.1; y -= 0.004) if (Number.isFinite(map.frontAt(x, y, Number.NaN))) return y;
    return shoulder.y;
  };
  const grid: THREE.Vector3[][] = [];
  for (let i = 0; i <= DOWN * 2; i++) {
    const front = i <= DOWN;
    // 0 at the end that hangs, 1 on top of the shoulder.
    const q = front ? i / DOWN : 2 - i / DOWN;
    const row: THREE.Vector3[] = [];
    for (let k = 0; k <= ACROSS; k++) {
      const u = (k / ACROSS) * 2 - 1;
      const x = X + u * (half - 0.008 * q) + (1 - q) * 0.004;
      const top = topY(x);
      const y = THREE.MathUtils.lerp(waistY + (front ? -0.03 : 0.02), top, 1 - (1 - q) ** 1.15);
      const off = lift + Math.abs(Math.cos(k * 1.9)) * 0.007 + 0.006 * q ** 6;
      row.push(new THREE.Vector3(x, y + 0.012 * q ** 8, front ? map.frontAt(x, y, 0.05) + off : map.backAt(x, y, -0.05) - off));
    }
    grid.push(row);
  }
  // It hangs from the chest and the shoulder blade: never further in than what is above it.
  for (let k = 0; k <= ACROSS; k++) for (const [from, step, s] of [[DOWN - 3, -1, 1], [DOWN + 3, 1, -1]] as const) {
    for (let i = from; i >= 0 && i <= DOWN * 2; i += step) {
      const p = grid[i]![k]!;
      const above = grid[i - step]![k]!;
      p.z = s * Math.max(s * p.z, s * above.z - 0.004);
    }
  }
  return grid;
}

/**
 * A man's shoulder cloth (an uparna): folded lengthwise, laid over the left shoulder, hanging
 * straight down in front and behind. A border runs along both edges and across each end.
 */
export function uparna(map: DepthMap, waistY: number, shoulder: THREE.Vector3, colour: string, border: string, lift: number): THREE.BufferGeometry {
  const grid = overShoulder(map, waistY, shoulder, lift);
  const DOWN = (grid.length - 1) / 2;
  const ACROSS = grid[0]!.length - 1;
  const pos: number[] = [];
  const colr: number[] = [];
  const main = col(colour);
  const edge = col(border);
  for (let i = 0; i < DOWN * 2; i++) for (let k = 0; k < ACROSS; k++) {
    const [a, b, c, d] = [grid[i]![k]!, grid[i]![k + 1]!, grid[i + 1]![k]!, grid[i + 1]![k + 1]!];
    const cc = k === 0 || k === ACROSS - 1 || i === 0 || i === DOWN * 2 - 1 ? edge : main;
    [a, b, c, b, d, c, a, c, b, b, c, d].forEach((p, n) => {
      const t = n < 6 ? 1 : 0.62;
      pos.push(p.x, p.y, p.z);
      colr.push(cc.r * t, cc.g * t, cc.b * t);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  smoothNormals(g);
  return g;
}

/**
 * A cast net folded over the left shoulder: its bulk hangs down the chest and the back, the meshes
 * cross on top of it, and each end is a rope with cork floats threaded on.
 */
export function castNet(b: GeoBuilder, map: DepthMap, waistY: number, shoulder: THREE.Vector3, lift: number): void {
  const grid = overShoulder(map, waistY, shoulder, lift, 0.066);
  const last = grid.length - 1;
  const across = grid[0]!.length - 1;
  const pos: number[] = [];
  for (let i = 0; i < last; i++) for (let k = 0; k < across; k++) {
    const [a, d, c, e] = [grid[i]![k]!, grid[i]![k + 1]!, grid[i + 1]![k]!, grid[i + 1]![k + 1]!];
    for (const p of [a, d, c, d, e, c, a, c, d, d, c, e]) pos.push(p.x, p.y, p.z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  smoothNormals(g);
  b.add(g, '#4c5a48', 0, 0, 0);
  const out = (p: THREE.Vector3, i: number, by: number): [number, number, number] => {
    const top = Math.max(0, 1 - Math.abs(i - last / 2) / 3);
    return [p.x, p.y + by * top, p.z + (i <= last / 2 ? 1 : -1) * by * (1 - top)];
  };
  // Every strand runs slantwise and turns back at the edge, so they cross in diamonds.
  for (let start = 0; start < across * 2; start += 4) {
    const line: [number, number, number][] = [];
    for (let i = 0; i <= last; i++) {
      const w = (start + i * 2) % (across * 2);
      line.push(out(grid[i]![w > across ? across * 2 - w : w]!, i, 0.005));
    }
    b.tube(line, 0.0032, '#a9b294', 0, 4);
  }
  for (const i of [0, last]) {
    const row = grid[i]!;
    b.tube(row.map((p) => out(p, i, 0.006)), 0.007, '#c9b68a', 0, 5);
    for (const k of [1, 5, 9]) {
      const [x, y, z] = out(row[k]!, i, 0.02);
      b.ellipsoid(0.019, 0.026, 0.019, x, y - 0.012, z, '#d9662c', 9);
    }
  }
}

/**
 * A sari's pallu: the end of the cloth, drawn from the right of the waist across the front of the
 * body and gathered into pleats over the left shoulder, then falling free down the back. It covers the
 * chest and most of the waist, lies on the measured trunk, spans its hollows, and carries its
 * border along both edges and across the end. `endY`: how far down the back it hangs.
 */
export function pallu(map: DepthMap, waistY: number, shoulder: THREE.Vector3, colour: string, border: string, lift: number, endY: number, fine = true): THREE.BufferGeometry {
  const FRONT = fine ? 22 : 13;
  const BACK = fine ? 11 : 6;
  const ACROSS = fine ? 18 : 10;
  const sx = Math.abs(shoulder.x);
  const wide = map.halfWidth(waistY + 0.03);
  const topY = (x: number): number => {
    for (let y = shoulder.y + 0.12; y > shoulder.y - 0.1; y -= 0.004) if (Number.isFinite(map.frontAt(x, y, Number.NaN))) return y;
    return shoulder.y;
  };
  // Its two edges as they cross the front: the upper one from under the right arm to the neck, the lower one from
  // the right hip across the waist and up the left side to the point of the shoulder.
  const inX = -sx * 0.4;
  const outX = -sx * 0.86;
  const bez = (p: ReadonlyArray<readonly [number, number]>, q: number): [number, number] => {
    const w = [(1 - q) ** 3, 3 * q * (1 - q) ** 2, 3 * q * q * (1 - q), q ** 3];
    return [p.reduce((n, v, i) => n + v[0] * w[i]!, 0), p.reduce((n, v, i) => n + v[1] * w[i]!, 0)];
  };
  const upper = [[wide * 0.97, waistY + 0.13], [wide * 0.6, waistY + 0.24], [0.035, shoulder.y - 0.1], [inX, topY(inX)]] as const;
  const lower = [[wide * 0.92, waistY - 0.03], [-wide * 0.35, waistY - 0.035], [-wide * 0.98, waistY + 0.1], [outX, topY(outX)]] as const;
  const grid: THREE.Vector3[][] = [];
  const tint: number[][] = [];
  const PLEATS = fine ? 4.5 : 2.5;
  for (let i = 0; i <= FRONT + BACK; i++) {
    const row: THREE.Vector3[] = [];
    const shades: number[] = [];
    const front = i <= FRONT;
    const q = front ? i / FRONT : (i - FRONT) / BACK;
    // Loose at the waist, gathered tight on the shoulder, and opening a little again as it falls behind.
    const tight = front ? THREE.MathUtils.smoothstep(q, 0.1, 0.95) : 1 - 0.45 * q;
    const over = front ? Math.max(0, (q - 0.75) / 0.25) : Math.max(0, 1 - q * 4);
    for (let k = 0; k <= ACROSS; k++) {
      const u = k / ACROSS;
      const wave = Math.cos(u * Math.PI * 2 * PLEATS + (front ? (1 - q) * 1.4 : 0));
      const off = lift + 0.012 * over + wave * (0.0018 + 0.0036 * tight) + (front ? 0.004 * Math.sin(Math.PI * q) : 0);
      if (front) {
        const [ax, ay] = bez(upper, q);
        const [bx, by] = bez(lower, q);
        const x = ax + (bx - ax) * u;
        const y = Math.min(topY(x) + 0.008, ay + (by - ay) * u);
        row.push(new THREE.Vector3(x, y, map.frontAt(x, y, 0.05) + off));
      } else {
        const spread = 1 + 0.75 * q;
        const mid = (inX + outX) / 2;
        const x = mid + ((inX - outX) / 2) * (1 - 2 * u) * spread;
        const ty = topY(x);
        const y = ty + (q < 0.08 ? 0.01 : 0) + (endY - ty) * q - 0.012 * Math.sin(u * 5) * q;
        row.push(new THREE.Vector3(x, y, map.backAt(x, Math.min(y, ty), -0.05) - off - 0.012 * q * Math.sin(u * 7 + 1) - 0.042 * THREE.MathUtils.smoothstep(waistY + 0.1 - y, 0, 0.09)));
      }
      shades.push(0.9 + wave * (0.09 + 0.12 * tight));
    }
    grid.push(row);
    tint.push(shades);
  }
  // Spans the hollows: no point lies deeper than the straight line between its neighbours.
  for (let pass = 0; pass < 8; pass++) for (let i = 1; i < FRONT + BACK; i++) {
    if (Math.abs(i - FRONT) <= 1) continue;
    const f = i <= FRONT ? 1 : -1;
    for (let k = 0; k <= ACROSS; k++) {
      const p = grid[i]![k]!;
      p.z = f * Math.max(f * p.z, (f * (grid[i - 1]![k]!.z + grid[i + 1]![k]!.z)) / 2 - 0.001);
    }
  }
  // Behind, it hangs from the shoulder blade: never further in than what is above it.
  for (let i = FRONT + 3; i <= FRONT + BACK; i++) for (let k = 0; k <= ACROSS; k++) {
    const p = grid[i]![k]!;
    p.z = Math.min(p.z, grid[i - 1]![k]!.z + 0.006);
  }
  const main = col(colour);
  const edge = col(border);
  const last = FRONT + BACK;
  const band = fine ? 2 : 1;
  return sheetOf(grid, (i, k) => (k < band || k >= ACROSS - band || i >= last - (fine ? 2 : 1) ? edge : main), (i, k) => tint[i]![k]!);
}

/**
 * A long cotton scarf (a gamcha): wound loosely round the neck in soft rolls, higher behind and
 * dipping in front, with two loose ends down the back that stream when the person moves
 * (faceMorph.ts). It lies on the measured trunk, over any collar.
 */
export function scarf(map: DepthMap, neck: THREE.Vector3, shoulder: THREE.Vector3, colour: string, ends: 'both' | 'side' | 'none'): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const colr: number[] = [];
  const uvs: number[] = [];
  const main = col(colour);
  const pale = mix(main, col('#f4e6cc'), 0.75);
  const quad = (g: THREE.Vector3[][], i: number, k: number, c: THREE.Color, uv: ((i: number, k: number) => [number, number]) | null, both: boolean): void => {
    const at = [[i, k], [i, k + 1], [i + 1, k], [i, k + 1], [i + 1, k + 1], [i + 1, k]] as const;
    for (const back of both ? [false, true] : [false]) for (const [a, b] of back ? [...at].reverse() : at) {
      const p = g[a]![b]!;
      // The slope between neighbours, for a smooth normal.
      const du = g[Math.min(g.length - 1, a + 1)]![b]!.clone().sub(g[Math.max(0, a - 1)]![b]!);
      const dv = g[a]![Math.min(g[a]!.length - 1, b + 1)]!.clone().sub(g[a]![Math.max(0, b - 1)]!);
      const n = dv.cross(du).normalize().multiplyScalar(back ? -1 : 1);
      pos.push(p.x, p.y, p.z);
      nor.push(n.x, n.y, n.z);
      const t = back ? 0.7 : 1;
      colr.push(c.r * t, c.g * t, c.b * t);
      uvs.push(...(uv ? uv(a, b) : ([0, 0] as const)));
    }
  };
  // The winding: rolls of cloth round the neck, each point pushed out clear of the chest and collar.
  const AROUND = 28;
  const ACROSS = 10;
  const loop: THREE.Vector3[][] = [];
  for (let i = 0; i <= AROUND; i++) {
    const a = (i / AROUND) * Math.PI * 2;
    const front = Math.max(0, Math.cos(a));
    const row: THREE.Vector3[] = [];
    for (let k = 0; k <= ACROSS; k++) {
      const u = k / ACROSS;
      // Two rolls and a bit, slipping over each other on the way round.
      const roll = Math.abs(Math.sin(u * Math.PI * 2.5 + Math.sin(a) * 0.5)) * 0.011 + Math.sin(a * 5 + u * 7) * 0.0025;
      const r = 0.062 + 0.036 * Math.sin(u * Math.PI * 0.62) + roll + front * 0.006;
      const y = neck.y + 0.022 - u * (0.066 + front * 0.03) - front * front * 0.014;
      const x = Math.sin(a) * r * 1.08;
      let z = neck.z + Math.cos(a) * r;
      if (u > 0.35 && Math.abs(Math.cos(a)) > 0.25) {
        const skin = Math.cos(a) > 0 ? map.frontAt(x, y, Number.NaN) : map.backAt(x, y, Number.NaN);
        if (Number.isFinite(skin)) z = Math.cos(a) > 0 ? Math.max(z, skin + 0.012 + roll) : Math.min(z, skin - 0.012 - roll);
      }
      row.push(new THREE.Vector3(x, y, z));
    }
    loop.push(row);
  }
  for (let i = 0; i < AROUND; i++) for (let k = 0; k < ACROSS; k++) quad(loop, i, k, k === ACROSS - 1 ? mix(main, pale, 0.5) : main, null, false);
  // Beside a braid or a tail of hair there is room for one, off the shoulder.
  const tails = ends === 'both' ? [[-0.052, 0.5, 0.05], [0.02, 0.4, 0.045]] : ends === 'side' ? [[-0.098, 0.48, 0.05]] : [];
  for (const [x0, len, wide] of tails as Array<[number, number, number]>) {
    const LONG = 12;
    const strip: THREE.Vector3[][] = [];
    for (let i = 0; i <= LONG; i++) {
      const q = i / LONG;
      const y = neck.y - 0.02 - q * len;
      const row: THREE.Vector3[] = [];
      for (let k = 0; k <= 4; k++) {
        const u = k / 2 - 1;
        const x = x0 * (1 + q * 0.6) - u * wide * (0.55 + 0.45 * Math.min(1, q * 2.2));
        const skin = map.backAt(x, Math.min(y, shoulder.y + 0.02), -0.08);
        row.push(new THREE.Vector3(x, y, Math.min(neck.z - 0.085, skin - 0.016) - Math.cos(u * 4) * 0.005 - q * 0.012));
      }
      strip.push(row);
    }
    const uv = (i: number, k: number): [number, number] => [FLOW_UV + (x0 < 0 ? 0 : 0.6) + k * 0.05, i / LONG];
    // Woven bands near each tip, as a gamcha has.
    for (let i = 0; i < LONG; i++) for (let k = 0; k < 4; k++) quad(strip, i, k, i === LONG - 1 || i === LONG - 3 ? pale : main, uv, true);
  }
  const g = new THREE.BufferGeometry();
  const n = pos.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('surf', new THREE.BufferAttribute(new Float32Array(n).fill(Surf.Fabric), 1));
  g.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(n), 1));
  return g;
}
