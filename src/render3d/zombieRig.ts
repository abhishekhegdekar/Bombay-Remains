import * as THREE from 'three';
import { mixHex } from './tint';
import { Figure, type Look, sexOf } from './rig';

/** How the dead look and move: grimy clothes, a limp, a lunge, a fall. */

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
/** Clothes that would pass for this skin are dyed darker and bluer, or the dead look undressed. */
function apart(hex: string, skin: string): string {
  const [c, k] = [new THREE.Color(hex), new THREE.Color(skin)];
  const far = Math.hypot(c.r - k.r, c.g - k.g, c.b - k.b);
  if (far > 0.17) return hex;
  return `#${c.lerp(new THREE.Color('#33415a'), 0.62).getHexString()}`;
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
    top: apart(old(o.top), skin),
    top2: o.top2 ? old(o.top2) : undefined,
    legs: apart(old(o.legs), skin),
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

/** Struck and still up: the body goes with the blow and the head after it, the arms are flung, and it comes back. */
export function flinch(f: Figure, t: number, side: number, much: number): void {
  const at = (late: number, len: number): number => {
    const u = (t - late) / len;
    return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * Math.pow(u, 0.55)) * (1 - u * 0.4) * much;
  };
  const [body, head] = [at(0, 0.42), at(0.04, 0.5)];
  f.torso.rotation.y += side * 0.62 * body;
  f.torso.rotation.x -= 0.34 * body;
  f.torso.rotation.z += side * 0.2 * body;
  f.head.rotation.y += side * 0.5 * head;
  f.head.rotation.z += side * 0.42 * head;
  f.head.rotation.x -= 0.2 * head;
  f.armL.rotation.x += 0.5 * body;
  f.armR.rotation.x += 0.5 * body;
  f.armL.rotation.z -= (0.35 + side * 0.25) * body;
  f.armR.rotation.z += (0.35 - side * 0.25) * body;
  f.hips.position.y -= 0.05 * body;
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
