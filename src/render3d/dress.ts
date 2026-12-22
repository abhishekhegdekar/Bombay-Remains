import * as THREE from 'three';
import { Feature, HUMAN_BONES, type BodySpec, type HumanBody } from './human';
import { Surf } from './surfaces';
import { sexOf, type Look } from './rig';

/**
 * Dresses a real human body (human.ts) for a look: clothes are painted onto the skin's vertices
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
  const old = !child && hsl.l > 0.45 && hsl.s < 0.2;
  const kind = child ? (sex === 'f' ? 'girl' : 'boy') : old ? (sex === 'f' ? 'oldwoman' : 'oldman') : sex === 'f' ? 'woman' : 'man';
  const bw = L.build ?? 1;
  return {
    kind,
    // A brute is past any ordinary person's size.
    heavy: Math.max(0, (bw - 1.02) * (bw > 1.25 ? 4 : 2.4)),
    lean: Math.max(0, (0.97 - bw) * 6),
    // Uniformed men and brutes carry muscle.
    muscle: sex === 'm' && (L.topStyle === 'uniform' || bw > 1.25) ? (bw > 1.25 ? 1.2 : 0.6) : 0,
  };
}

export interface Dressed {
  geometry: THREE.BufferGeometry;
  /** Heights the kit is placed by, in the figure frame. */
  hemY: number;
  waistY: number;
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

export function dressBody(body: HumanBody, L: Look, opts: { dropRightArm?: boolean } = {}): Dressed {
  const J = body.joints;
  const ex = new Set(L.extras ?? []);
  const style = L.topStyle;
  const zombie = !!L.eyes;
  const wear = zombie ? 0 : L.wear ?? 0;
  const skin = col(L.skin);
  const hair = col(L.hair);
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
  const neckY = J.neck!.y;
  const tucked = style === 'office' || style === 'uniform' || style === 'school' || style === 'overalls';
  const sari = style === 'sari' || style === 'habit';
  const hemY = tucked ? waistY - 0.01 : sari ? ankleY : style === 'kurta' || ex.has('labcoat') ? kneeY + 0.08 : hipY - 0.07;
  const sleeveTo =
    style === 'vest' ? -1 : style === 'tshirt' ? 0.5 : style === 'sari' ? 0.42 : L.longSleeves || style === 'habit' || ex.has('labcoat') ? 1.93 : 0.82;
  const sleeveCol = style === 'sari' || style === 'overalls' ? trim : ex.has('labcoat') ? col('#f6f5f0') : top;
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
  const collarR = sexOf(L) === 'f' ? 0.08 : 0.074;
  /** Negative on the neck and the skin a collar leaves bare (a cone round the neck, widening up). */
  const neckMask = (p: THREE.Vector3): number => Math.min(Math.hypot(p.x, p.z - zN) - (collarR + (p.y - (neckY - 0.045)) * 1.4), neckY - 0.012 - p.y);
  const neckline = neckY - 0.035;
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
  const paint = (a: At): [THREE.Color, number, number] => {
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
    // Feet and the bottom of the shin: shoes.
    if (/^(foot|shin|leg)/.test(bone) && p.y < ankleY + 0.035) {
      if (ex.has('oneShoe') && a.side < 0) return [skin, 0, skinSurf];
      if (p.y < 0.022) return [shade(shoes, 0.5), 0.009, Surf.Generic];
      return [p.y > ankleY + 0.02 ? shade(shoes, 0.85) : shoes, 0.009, Surf.Generic];
    }
    // The head and neck.
    if (bone === 'head' || (bone === 'torso' && p.y > neckY - 0.15 && neckMask(p) < 0 && style !== 'habit')) {
      return [skin, 0, skinSurf];
    }
    // Legs, below the hem.
    if (/^(foot|shin|leg)/.test(bone) || ((bone === 'hips' || bone === 'torso') && p.y < hemY)) {
      if (p.y < hemY || /^(foot|shin)/.test(bone)) {
        let c = legs;
        if (ex.has('reflective') && Math.abs(p.y - (kneeY - 0.1)) < 0.025) c = col('#d8e04a');
        // Trousers stand off the shin more than the thigh: cloth hangs from the knee.
        const loose = p.y < kneeY ? 0.008 + 0.006 * (1 - (p.y - ankleY) / (kneeY - ankleY)) : 0.008;
        return [c, loose, fabric];
      }
    }
    // The body, from the hem up to the neckline.
    if (vNeck && vMask(p) < 0) return [skin, 0, skinSurf];
    if (style === 'vest' && Math.abs(p.x) > strapOut && p.y > S.y - 0.13) return [skin, 0, skinSurf];
    if (style === 'vest' && p.y > neckline - (p.z > 0 ? 0.1 : 0.05) && Math.abs(p.x) < strapIn) return [skin, 0, skinSurf];
    let c = top;
    // A shirt under overalls, a sari's blouse, a vest's skin above its line.
    const split = style === 'overalls' ? S.y - 0.16 : style === 'sari' ? S.y - 0.11 : 0;
    if (split && p.y > split) c = trim;
    // An open jacket shows the shirt down its front; a lab coat its scrubs in the V.
    if (style === 'jacket' && p.z > 0.02 && Math.abs(p.x) < 0.035) c = trim;
    if (ex.has('labcoat')) {
      c = col('#f6f5f0');
      if (p.z > 0.02 && Math.abs(p.x) < Math.min(0.085, Math.max(0, (p.y - (S.y - 0.25)) * 0.45))) c = trim;
    }
    if (tucked && Math.abs(p.y - waistY) < 0.022 && !ex.has('labcoat')) c = style === 'overalls' ? shade(top, 0.7) : col('#2a2420');
    if (ex.has('toolbelt') && Math.abs(p.y - waistY) < 0.03) c = col('#5a3e26');
    if (ex.has('reflective') && (Math.abs(p.y - (S.y - 0.15)) < 0.022 || Math.abs(p.y - (S.y - 0.34)) < 0.022)) c = col('#d8e04a');
    if (ex.has('dupatta') && p.y > S.y - 0.1 && p.y < S.y + 0.02) c = trim;
    return [c, bone === 'hips' ? 0.008 : 0.007, fabric];
  };

  // ---- Cut the mesh along every edge of the clothes, so hems, cuffs and bands come out crisp. ----
  const NB = HUMAN_BONES.length;
  const vp: number[] = [];
  const vsk: number[] = [];
  /** Each vertex's face-shape sources: up to 4 [column + 1, weight] pairs (see FaceData). */
  const vm: Array<Array<[number, number]>> = [];
  const vb: number[] = [];
  const vf: number[] = [];
  for (let i = 0; i < body.n; i++) {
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
    const isRightArm = (v: number): boolean => /^(armR|foreR|fingersR)$/.test(HUMAN_BONES[vb[v]!]!);
    const keep: number[] = [];
    for (let t = 0; t < tris.length; t += 3) if (!(isRightArm(tris[t]!) && isRightArm(tris[t + 1]!) && isRightArm(tris[t + 2]!))) keep.push(tris[t]!, tris[t + 1]!, tris[t + 2]!);
    tris = keep;
  }
  const P3 = (i: number): THREE.Vector3 => new THREE.Vector3(vp[i * 3], vp[i * 3 + 1], vp[i * 3 + 2]);
  const boneName = (i: number): string => HUMAN_BONES[vb[i]!]!;
  const sideOf = (x: number): 'L' | 'R' => (x < 0 ? 'L' : 'R');
  const isArmBone = (b: string): boolean => b.startsWith('arm') || b.startsWith('fore') || b.startsWith('fingers');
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
  if (!sari) cut(onBones(BODY, vy(hemY)));
  // On Low the coarse edge is kept: these people stand small on a phone.
  const fine = (field: (i: number) => number, size: number): ((i: number) => number) => {
    // The infected come in crowds, so theirs are followed less closely.
    if (!body.spec.low) refine(field, zombie ? size * 1.7 : size);
    return field;
  };
  if (style !== 'habit') cut(fine(onBones(/^(torso|head|arm[LR])$/, (p) => (p.y > neckY - 0.15 ? neckMask(p) : Number.NaN)), 0.024));
  cut(onBones(/^head$/, (p) => (p.z > mz - 0.03 && Math.abs(p.y - my) < 0.03 ? lipMask(p) : Number.NaN)));
  if (vNeck) cut(fine(onBones(/^torso$/, (p) => (p.y > neckline - 0.14 && p.z > 0 ? vMask(p) : Number.NaN)), 0.018));
  if (sleeveTo > 0) {
    cut((i) => (tOf(i) >= 0 ? tOf(i) - sleeveTo : Number.NaN));
    cut((i) => (tOf(i) >= 0 ? tOf(i) - (sleeveTo - 0.08) : Number.NaN));
  }
  cut(onBones(/^(leg|shin|foot)[LR]$/, vy(ankleY + 0.035)));
  cut(onBones(/^(shin|foot)[LR]$/, vy(0.022)));
  if ((tucked && !ex.has('labcoat')) || ex.has('toolbelt')) {
    const w = ex.has('toolbelt') ? 0.03 : 0.022;
    cut(onBones(BODY, vy(waistY - w)));
    cut(onBones(BODY, vy(waistY + w)));
  }
  if (style === 'overalls') cut(onBones(/^torso$/, vy(S.y - 0.16)));
  if (style === 'sari') cut(onBones(/^torso$/, vy(S.y - 0.11)));
  if (style === 'vest') {
    // Two broad straps over the shoulders, scooped at the neck and cut away at the arms.
    cut(fine(onBones(/^(torso|arm[LR])$/, (p) => Math.min(Math.abs(p.x) - strapOut, p.y - (S.y - 0.13))), 0.026));
    cut(fine(onBones(/^torso$/, (p) => Math.min(strapIn - Math.abs(p.x), p.y - (neckline - (p.z > 0 ? 0.1 : 0.05)))), 0.026));
  }
  if (style === 'jacket') cut(fine(onBones(/^(torso|hips)$/, (p) => (p.z > 0.02 ? Math.abs(p.x) - 0.035 : Number.NaN)), 0.03));
  if (ex.has('labcoat')) cut(fine(onBones(/^torso$/, (p) => (p.z > 0.02 ? Math.abs(p.x) - Math.min(0.085, Math.max(0, (p.y - (S.y - 0.25)) * 0.45)) : Number.NaN)), 0.026));
  if (ex.has('reflective')) {
    for (const y of [S.y - 0.15, S.y - 0.34]) for (const d of [-0.022, 0.022]) cut(onBones(/^(torso|hips)$/, vy(y + d)));
    for (const d of [-0.025, 0.025]) cut(onBones(/^(leg|shin)[LR]$/, vy(kneeY - 0.1 + d)));
    for (const t0 of [0.69, 0.81]) cut((i) => (tOf(i) >= 0 ? tOf(i) - t0 : Number.NaN));
  }
  const leftArmBand = (t0: number) => (i: number): number => (tOf(i) >= 0 && vp[i * 3]! < 0 ? tOf(i) - t0 : Number.NaN);
  if (ex.has('armband')) for (const t0 of [0.3, 0.33, 0.45, 0.48]) cut(leftArmBand(t0));
  if (ex.has('watch')) for (const t0 of [1.8, 1.88]) cut(leftArmBand(t0));
  if (wear > 0.7) for (const t0 of [1.2, 1.45]) cut(leftArmBand(t0));
  if (ex.has('dupatta')) for (const y of [S.y - 0.1, S.y + 0.02]) cut(onBones(/^torso$/, vy(y)));

  // ---- Paint: each triangle takes the clothing at its middle; vertices split where two meet. ----
  const nv0 = vp.length / 3;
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
    if (face && !zombie) {
      const under = p.y < eyeY - 0.05 && p.y > lipBot - 0.07;
      if (ex.has('beard') && under && p.y < lipTop + 0.004 && Math.abs(p.x) < 0.075) c = mix(skin, hair, 0.9);
      else if ((ex.has('stubble') || (wear > 0.45 && ex.has('moustache'))) && under && p.y < lipTop) c = mix(skin, col('#2a2420'), 0.3);
      if ((ex.has('moustache') || ex.has('beard')) && p.y > lipTop - 0.002 && p.y < lipTop + 0.016 && Math.abs(p.x) < 0.028 + (lipTop + 0.016 - p.y) * 0.5) c = mix(hair, skin, 0.1);
      const cheek = Math.max(0, 1 - Math.hypot(Math.abs(p.x) - 0.045, p.y - (eyeY - 0.035)) / 0.03);
      c = mix(c, mix(skin, col('#c0504a'), 0.5), cheek * 0.12);
      const socket = Math.max(0, 1 - Math.hypot(Math.abs(p.x) - Math.abs(J.eyeL!.x), (p.y - eyeY) * 1.3) / 0.022);
      c = shade(c, 1 - socket * 0.12);
    }
    if (zombie) {
      const blot = noise3(p.x * 14, p.y * 14, p.z * 14);
      if (push === 0) c = mix(c, col('#5a4a5e'), Math.max(0, blot - 0.55) * 0.9);
      else {
        const fromHem = p.y < hemY + 0.25 ? 1 - (p.y - Math.min(hemY, waistY)) / 0.25 : 0;
        c = mix(c, filth, Math.min(0.7, Math.max(0, fromHem) * 0.45 + Math.max(0, blot - 0.5) * 0.8));
      }
    } else if (wear > 0.2 && push > 0) {
      const dust = noise3(p.x * 9 + 3, p.y * 9, p.z * 9);
      c = mix(c, col('#a08a6a'), Math.max(0, dust - 0.55) * wear * 1.4);
    }
    // Checks are woven in the shader (surf + 16), pinned to the rest pose.
    if (style === 'checked' && s === Surf.Fabric && key.endsWith(top.getHexString()) && p.y >= hemY) s = Surf.Fabric + 16;
    return [c, push, s, key];
  };
  const out = { p: [] as number[], n: [] as number[], c: [] as number[], s: [] as number[], si: [] as number[], sw: [] as number[], fi: [] as number[], fw: [] as number[] };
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
  const minPush = new Map<number, number>();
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
    triKey[t] = mid[3] + '|' + fm;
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
        out.n.push(na.x, na.y, na.z);
        out.c.push(c.r, c.g, c.b);
        out.s.push(mid[2]);
        const ws = Array.from({ length: NB }, (_, k) => [k, vsk[i * NB + k]!] as const).sort((x, y) => y[1] - x[1]).slice(0, 4);
        const sum = ws.reduce((a2, [, w]) => a2 + w, 0) || 1;
        for (const [k, w] of ws) {
          out.si.push(k);
          out.sw.push(w / sum);
        }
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
  void nv0;
  const nOut = out.p.length / 3;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(out.n, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(out.c, 3));
  g.setAttribute('surf', new THREE.Float32BufferAttribute(out.s, 1));
  g.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(nOut), 1));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(nOut * 2), 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(out.si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(out.sw, 4));
  g.setIndex(nOut > 65535 ? new THREE.Uint32BufferAttribute(outTris, 1) : new THREE.Uint16BufferAttribute(outTris, 1));
  g.setAttribute('aFaceI', new THREE.Float32BufferAttribute(out.fi, 4));
  g.setAttribute('aFaceW', new THREE.Float32BufferAttribute(out.fw, 4));
  g.userData.face = body.face;
  return { geometry: g, hemY, waistY };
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

/**
 * Cloth hanging round the body from y0 down to y1 (a sari's skirt, kurta tails, a coat's tails, a
 * school skirt): each ring follows the body's real outline at the top and flares to `flare` times
 * the hip's spread at the bottom, falling in soft folds. Built in the figure frame.
 */
export function hangingCloth(body: HumanBody, y0: number, y1: number, colour: string, flare: number, opts: { border?: string; folds?: number; open?: boolean } = {}): THREE.BufferGeometry {
  const map = body.depth(['hips', 'legL', 'legR', 'torso', 'shinL', 'shinR']);
  const SEG = 28;
  const ROWS = 7;
  const cz = (map.frontAt(0, y0, 0.1) + map.backAt(0, y0, -0.1)) / 2;
  const top = map.ring(y0, cz, SEG);
  const hip = map.ring(Math.min(y0, body.joints.legL!.y - 0.06), cz, SEG);
  const pos: number[] = [];
  const colr: number[] = [];
  const base = col(colour);
  const border = opts.border ? col(opts.border) : null;
  const folds = opts.folds ?? 9;
  const rings: THREE.Vector3[][] = [];
  for (let r = 0; r <= ROWS; r++) {
    const v = r / ROWS;
    const y = y0 + (y1 - y0) * v;
    const ring: THREE.Vector3[] = [];
    for (let k = 0; k <= SEG; k++) {
      const a = (k / SEG) * Math.PI * 2;
      const rr0 = Math.max(top[k % SEG]!, hip[k % SEG]!) + 0.012;
      // Falls straight from the widest of hips and waist, then spreads below.
      const rr = rr0 * (1 + (flare - 1) * v * v) + Math.sin(a * folds) * 0.006 * v;
      ring.push(new THREE.Vector3(Math.cos(a) * rr, y, cz + Math.sin(a) * rr));
    }
    rings.push(ring);
  }
  for (let r = 0; r < ROWS; r++) {
    for (let k = 0; k < SEG; k++) {
      // An open coat leaves a gap at the front (angle pi/2 is +z).
      const am = ((k + 0.5) / SEG) * Math.PI * 2;
      if (opts.open && Math.abs(am - Math.PI / 2) < 0.22) continue;
      const a = rings[r]![k]!;
      const b = rings[r]![k + 1]!;
      const c = rings[r + 1]![k]!;
      const d = rings[r + 1]![k + 1]!;
      const cc = border && r === ROWS - 1 ? border : base;
      for (const q of [a, c, b, b, c, d]) {
        pos.push(q.x, q.y, q.z);
        colr.push(cc.r, cc.g, cc.b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  g.computeVertexNormals();
  return g;
}
