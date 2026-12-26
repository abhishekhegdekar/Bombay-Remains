import * as THREE from 'three';
import { mixHex, shadeHex } from './tint';
import { SHADOW_ONLY, contactShadow } from './shadows';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeoBuilder } from './geo';
import { addSurfaces } from './surfaces';
import { HUMAN_BONES, HUMAN_MORPHS, humanBody, type FaceData } from './human';
import { driveFace, faceMaterial, noFace, RELAXED, type Curl } from './faceMorph';
import { bodySpecFor, dressBody, type Dressed } from './dress';
import { humanKit } from './kit';
import { finishedBody, keepBody, shareGeometry, type FinishedBody } from './bodyCache';
import { BAND, CLOTH_UV, EYE_UV, FLOW_UV, HAIR_UV, SKIN_UV, hairAtlas } from './hair';
import { SKIN_COLS } from './skinData';
import { SOFT_CLOSE_LIGHT } from './finish';
import { frameOf } from './driverArms';
import { placeHand, type HandPlace } from './limbs';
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
  | 'scarf' | 'lashes' | 'pencil' | 'stethoscope' | 'labcoat' | 'pips' | 'holster'
  // Trades of the people met on the road.
  | 'crucifix' | 'net' | 'lathi' | 'pearls'
  // A temple priest's: a wrapped dhoti for trousers (and bare feet), a folded cloth over one shoulder, sandal paste on the brow, a tuft at the back of a shaven head, a string of beads, a thick moustache.
  | 'whiskers' | 'dhoti' | 'uparna' | 'tilak' | 'shikha' | 'mala'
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
  /** 0..1 on top of an ordinary man's: somebody who lifts things for a living. */
  muscle?: number;
  /** Which face, 0 to 7, for somebody who must not share one with those they stand beside. */
  face?: number;
  /** Colour of a satchel (brown leather by default). */
  bag?: string;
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
  if ((['moustache', 'beard', 'stubble', 'whiskers', 'dhoti'] as const).some((e) => ex.includes(e))) return 'm';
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

/** The same look a few days later: `wear` 0..1. */
export function wornLook(look: Look, wear: number): Look {
  return wear <= 0 ? look : { ...look, wear };
}

export { mixHex, shadeHex };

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

  /** The dressed body waiting to be skinned (figure frame), for human figures. */
  private humanGeo: THREE.BufferGeometry | null = null;
  /** This look's finished body from an earlier figure, or the one being made to keep for the next. */
  private finished: FinishedBody | null = null;
  private keepAs: { key: string; dressed: FinishedBody['dressed']; glow: FinishedBody['glow'] } | null = null;
  /** The mesh whose morphs move a human figure's face (its skinned body). */
  morphFace: THREE.Mesh | null = null;

  /** How finely street crowds are made (see crowdBody.ts): Medium and High, Low close by, and Low. */
  static crowdDetail: 'mid' | 'few' | 'box' | 'far' = 'mid';
  /** Off while a body is made only to be let down for a crowd: it is not one to hold on to. */
  static keep = true;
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
   * Everyone is a real human body (human.ts: MakeHuman CC0 shapes, dressed in dress.ts, kit from
   * kit.ts). `'crowd'` is for the people the crowd shader walks about: nothing is built here, the look
   * is all CrowdBuilder needs (it makes them from these same bodies, see crowdBody.ts).
   */
  constructor(readonly look: Look, baseMat: THREE.Material, glowMat?: THREE.Material, crowd?: 'crowd') {
    if (crowd) return;
    const mat = figureMaterial(baseMat);
    const wasLow = GeoBuilder.lowDetail;
    const wasSoft = GeoBuilder.soft;
    const wasCap = GeoBuilder.segCap;
    GeoBuilder.lowDetail = false;
    GeoBuilder.soft = true;
    GeoBuilder.segCap = 0;
    try {
      this.buildHuman(look, mat, glowMat);
    } finally {
      GeoBuilder.lowDetail = wasLow;
      GeoBuilder.soft = wasSoft;
      GeoBuilder.segCap = wasCap;
    }
    this.skin(mat);
    if (this.morphFace) {
      this.setExpression(this.exprName, true);
      // The infected hang their jaws open.
      if (look.eyes) this.faceWant[4] = 0.55;
    }
    // The living only: the infected come in crowds, and a draw call each on a slow phone is too dear.
    if (Figure.contactShadows && !look.eyes) {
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
    const stand = Figure.keep ? shadowStandIn(bounds, skeleton) : null;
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
    else if (Figure.keep) {
      const { hemY, waistY, beltY, trunk, whole, puff } = dressed;
      this.keepAs = { key, dressed: { hemY, waistY, beltY, trunk, whole, puff }, glow: glows };
    }
    // Real proportions: a child is a child's body, so the whole figure scales evenly.
    this.root.scale.setScalar(L.height ?? 1);
  }

  /** How much higher a bent or swung leg's ankle is than when it hangs straight, metres. */
  private legShort(leg: THREE.Group, shin: THREE.Group, foot: THREE.Group): number {
    const [a, b] = [leg.rotation.x, shin.rotation.x];
    return -shin.position.y * (1 - Math.cos(a)) - foot.position.y * (1 - Math.cos(a + b));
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
    const step = (this.longSkirt ? 0.36 : 0.7) * (1 + run * 0.12);
    const limpL = p.limpRight ? 0 : limp;
    const limpR = p.limpRight ? limp : 0;
    // Loose cloth streams with speed: quicker ripples, and it takes a moment to rise and settle.
    const dt = Math.min(0.1, Math.max(0, p.time - this.flowAt));
    this.flowAt = p.time;
    this.flow[1] += (Math.min(2, p.stride + run) - this.flow[1]) * Math.min(1, dt * 3);
    this.flow[0] += dt * (2.2 + this.flow[1] * 3.6);
    this.legL.rotation.set(sw * step * (1 - limpL * 0.6), 0, 0.02 * shift);
    this.legR.rotation.set(-sw * step * (1 - limpR * 0.6), 0, 0.02 * shift);
    // Knees fold as each leg swings through; standing, the unweighted knee relaxes.
    const c = Math.cos(p.phase);
    this.shinL.rotation.set(p.stride * (0.12 + (0.9 + run * 0.7) * Math.max(0, -c)) * (1 - limpL * 0.7) + Math.max(0, -shift) * 0.12, 0, 0);
    this.shinR.rotation.set(p.stride * (0.12 + (0.9 + run * 0.7) * Math.max(0, c)) * (1 - limpR * 0.7) + Math.max(0, shift) * 0.12, 0, 0);
    // The knee gives a little under the weight as the body passes over the foot: the head stays more level.
    const give = (0.14 + run * 0.2) * p.stride * c * c * (1 - limp);
    for (const [leg, shin] of [[this.legL, this.shinL], [this.legR, this.shinR]] as const) {
      leg.rotation.x -= give;
      shin.rotation.x += give * 2;
    }
    // The hips ride on the leg that reaches farther down: high as it passes under them, low with the feet
    // apart. (At one height all through, everybody hung in the air at each step.) A run leaves the ground.
    // They roll with each step, and a limp dips on one side.
    const sunk = Math.min(this.legShort(this.legL, this.shinL, this.footL), this.legShort(this.legR, this.shinR, this.footR));
    this.hips.position.y = -sunk * (1 - run * 0.5) + Math.abs(Math.cos(p.phase)) * 0.012 * p.stride * this.bounce - Math.max(0, (p.limpRight ? 1 : -1) * Math.sin(p.phase)) * limp * 0.06 - Math.abs(shift) * 0.008;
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
    // Feet roll from heel to toe: the heel strikes with the toes up, the sole lies flat through the
    // step and the heel lifts as the foot pushes off. Standing, they stay flat on the ground.
    // (Only full-detail people have ankles; for the rest these joints carry nothing.)
    const sn = Math.sin(p.phase);
    const roll = (q: number, back: number): number =>
      back > 0 ? (q > 0 ? 0.5 * Math.max(0, (q - 0.3) / 0.7) ** 2 : -0.25 * Math.max(0, (-q - 0.6) / 0.4) ** 2) : q > 0 ? 0.5 * q : 0.25 * q;
    const rk = p.stride * (this.longSkirt ? 0.5 : 1);
    this.footL.rotation.set(roll(sn, c) * rk * (1 - limpL * 0.7) - (this.legL.rotation.x + this.shinL.rotation.x), -this.toeOut, 0);
    this.footR.rotation.set(roll(-sn, -c) * rk * (1 - limpR * 0.7) - (this.legR.rotation.x + this.shinR.rotation.x), this.toeOut, 0);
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
    // (Between phrases the hand stays up at the waist: nobody talks with both arms hanging.)
    const up = (0.35 + r(2) * 0.45) * (0.45 + 0.55 * env) * k;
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
    if (h.L) this.hand('L', h.L, k, h.curlL);
    if (h.R) this.hand('R', h.R, k, h.curlR);
  }

  /** Standing at ease: the weight on one leg (`side` 1 the right), the other knee loose and its foot a little out. */
  lounge(side: 1 | -1, k: number): void {
    if (k <= 0 || this.longSkirt) return;
    const [leg, shin, foot] = side > 0 ? [this.legL, this.shinL, this.footL] : [this.legR, this.shinR, this.footR];
    this.hips.rotation.z += side * 0.045 * k;
    this.hips.position.x += side * 0.022 * k;
    this.torso.rotation.z -= side * 0.07 * k;
    this.torso.rotation.y += side * 0.09 * k;
    leg.rotation.x -= 0.2 * k;
    leg.rotation.z -= side * 0.085 * k;
    shin.rotation.x += 0.27 * k;
    foot.rotation.x -= 0.07 * k;
    foot.rotation.y -= side * 0.22 * k;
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
