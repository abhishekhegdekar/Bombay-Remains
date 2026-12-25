import * as THREE from 'three';
import { GeoBuilder } from './geo';
import { MISSION_PEOPLE } from './missionPeople';
import { Figure, type Look } from './rig';
import { zombieLook, type ZombieKind } from './zombieRig';

/**
 * The dead who still have a name (Rise.name in systems/footTasks.ts): each is dressed as who they
 * were, and some never let go of what they had in their hands. The people who knew them say so.
 */
interface Named {
  look: Partial<Look> & Pick<Look, 'hair' | 'hairStyle' | 'top' | 'topStyle' | 'legs' | 'shoes'>;
  /** Taller or broader than its kind, 1 = the same. */
  big?: number;
  wide?: number;
  /** Clean clothes: the others have been days in theirs. */
  clean?: boolean;
  /** Held in the right hand: built with the handle through the origin and its length along +z. */
  holds?: (b: GeoBuilder) => void;
  /** Printed on the chest, large. */
  number?: string;
}

/** Which strokes a figure is made of, as on a jersey: top, upper right, lower right, bottom, lower left, upper left, middle. */
const STROKES: Record<string, string> = { '1': 'bc', '2': 'abged', '4': 'fgbc' };

const BRASS = '#c79a3c';
const WOOD = '#7a5230';
/** A stick or a shaft through the fist, from `back` metres behind it to `len` in front. */
const shaft = (b: GeoBuilder, r: number, back: number, len: number, colour: string): void => {
  b.add(new THREE.CylinderGeometry(r, r, back + len, 7), colour, 0, 0, (len - back) / 2, Math.PI / 2, 0, 0);
};

export const NAMED_DEAD: Record<string, Named> = {
  /** Six years at the front desk of the ward, two weeks awake: a white coat gone brown. */
  'The night surgeon': {
    look: { hair: '#8a8478', hairStyle: 'side', top: '#7fb0a4', topStyle: 'shirt', legs: '#7fb0a4', shoes: '#d8d4c8', extras: ['labcoat', 'stethoscope', 'glasses'], sex: 'm' },
    big: 1.02, wide: 0.86,
  },
  /** Shinde, of the tunnel's patrol van. His torch still works, just. */
  'The patrolman': {
    look: { hair: '#1e1a16', hairStyle: 'police', cap: '#2a3450', top: '#3a4a72', top2: '#d8d24a', topStyle: 'uniform', legs: '#2a3450', shoes: '#1c1c1e', extras: ['badge', 'moustache', 'reflective'], longSleeves: true, sex: 'm' },
    holds: (b) => {
      shaft(b, 0.022, 0.08, 0.16, '#26282c');
      b.add(new THREE.CylinderGeometry(0.038, 0.026, 0.07, 10), '#3a3d42', 0, 0, 0.19, Math.PI / 2, 0, 0);
      b.add(new THREE.CylinderGeometry(0.033, 0.033, 0.006, 10), '#fff2c4', 0, 0, 0.227, Math.PI / 2, 0, 0);
    },
  },
  /** Red coat, gold braid, and the cornet he would not stop playing. */
  'The bandmaster': {
    look: { hair: '#1e1a16', hairStyle: 'police', cap: '#8a1420', top: '#b01c2c', top2: '#e8b63a', topStyle: 'uniform', legs: '#f0ece0', shoes: '#1c1c1e', extras: ['moustache', 'pips', 'badge'], longSleeves: true, sex: 'm' },
    holds: (b) => horn(b, 0.5, 3),
  },
  /** The black coat, the white trousers, the punch in his hand. */
  'The ticket examiner': {
    look: { hair: '#6a645a', hairStyle: 'side', top: '#22242a', top2: '#c23a34', topStyle: 'jacket', legs: '#d8d4c8', shoes: '#1c1c1e', extras: ['tie', 'badge', 'glasses', 'moustache'], longSleeves: true, sex: 'm' },
    wide: 0.94,
    holds: (b) => {
      b.box(0.014, 0.03, 0.17, 0, 0.016, 0.02, '#a8aeb4', 0.12);
      b.box(0.014, 0.03, 0.17, 0, -0.016, 0.02, '#8a9096', -0.12);
      b.box(0.024, 0.06, 0.05, 0, 0, 0.12, '#a8aeb4');
    },
  },
  /** Deshmukh, who always swore that he would come for the house: he has brought the ledger. */
  'The moneylender': {
    look: { hair: '#d0ccc4', hairStyle: 'turban', cap: '#b8322a', top: '#efe6cc', top2: '#8a6a2a', topStyle: 'kurta', legs: '#e8e0cc', shoes: '#4a2a1a', extras: ['moustache', 'watch', 'glasses'], longSleeves: true, sex: 'm' },
    wide: 1.12,
    holds: (b) => {
      b.box(0.05, 0.3, 0.22, -0.01, 0, 0.09, '#a8241c');
      b.box(0.036, 0.285, 0.21, -0.01, 0, 0.1, '#e8dcb8');
      for (const y of [-0.1, 0, 0.1]) b.box(0.054, 0.012, 0.224, -0.01, y, 0.09, '#d8b45a');
    },
  },
  /** Jadhav, bugler to the Colonel's company for eleven years. */
  'The bugler': {
    look: { hair: '#2a2420', hairStyle: 'beret', cap: '#2f4a38', top: '#5a6640', top2: '#3f4a2c', topStyle: 'uniform', legs: '#4c5636', shoes: '#1c1c1e', extras: ['stripe', 'badge', 'moustache'], longSleeves: true, sex: 'm' },
    holds: (b) => horn(b, 0.44, 0),
  },
  /** Three years running he won the silver mace. He still has it. */
  'Ranjit the champion': {
    look: { hair: '#1a1410', hairStyle: 'short', top: '#c8621e', topStyle: 'vest', legs: '#a8241c', shoes: '#7a6a54', extras: ['moustache', 'armband'], sex: 'm' },
    big: 1.07, wide: 1.16,
    holds: (b) => {
      shaft(b, 0.02, 0.2, 0.62, '#b8bcc0');
      b.ellipsoid(0.13, 0.13, 0.15, 0, 0, 0.74, '#c8ccd0', 14);
      for (let k = 0; k < 8; k++) b.box(0.012, 0.27, 0.02, 0, 0, 0.74, '#9aa0a6', 0, 0, (k / 8) * Math.PI);
      b.add(new THREE.ConeGeometry(0.035, 0.1, 8), BRASS, 0, 0, 0.92, Math.PI / 2, 0, 0);
      b.add(new THREE.CylinderGeometry(0.04, 0.03, 0.04, 8), BRASS, 0, 0, 0.58, Math.PI / 2, 0, 0);
    },
  },
  /** Khaki, a cap, a bag of letters from Lisbon. */
  'The postman': {
    look: { hair: '#4a443c', hairStyle: 'police', cap: '#8a6a3a', top: '#b08a4a', top2: '#a8241c', topStyle: 'uniform', legs: '#a07c40', shoes: '#3a2a1e', extras: ['satchel', 'badge', 'moustache'], sex: 'm' },
    wide: 0.94,
    holds: (b) => {
      for (let k = 0; k < 5; k++) b.box(0.007, 0.11, 0.17, -0.016 + k * 0.009, Math.sin(k * 2.4) * 0.012, 0.07 + Math.cos(k * 1.7) * 0.014, k % 2 ? '#e8e0c8' : '#c8d0d8', 0, 0, Math.sin(k * 3.1) * 0.05);
      b.box(0.05, 0.014, 0.176, 0, 0, 0.07, '#8a3a2a');
    },
  },
  /** He was in the cab with his seat belt on. */
  'The lorry driver': {
    look: { hair: '#2a2420', hairStyle: 'headcloth', cap: '#c23a34', top: '#5a7a4a', top2: '#c8b25a', topStyle: 'checked', legs: '#4a4e58', shoes: '#4a3626', extras: ['stubble', 'torn'], sex: 'm' },
    wide: 1.08,
    holds: (b) => {
      shaft(b, 0.013, 0.12, 0.4, '#8a8f94');
      b.box(0.03, 0.07, 0.03, 0, 0.026, 0.4, '#8a8f94');
    },
  },
  /** A sealed white suit, a hood, a number on the chest and no name. */
  'The man in white': {
    look: { hair: '#e6eaea', hairStyle: 'veil', cap: '#e6eaea', top: '#e6eaea', top2: '#dde4e5', topStyle: 'jacket', legs: '#e6eaea', shoes: '#c8d0d2', extras: ['glasses'], longSleeves: true, sex: 'm' },
    big: 1.05, wide: 0.88, clean: true, number: '412',
    holds: (b) => {
      // The cold box he carried in with him.
      b.box(0.012, 0.012, 0.15, 0, 0, 0, '#3a3d42');
      for (const z of [-0.075, 0.075]) b.box(0.012, 0.07, 0.012, 0, -0.035, z, '#3a3d42');
      b.box(0.17, 0.2, 0.28, 0, -0.17, 0, '#dfe6e8');
      b.box(0.176, 0.03, 0.286, 0, -0.09, 0, '#2f8fa8');
      b.box(0.18, 0.07, 0.1, 0, -0.18, 0, '#c8321e');
    },
  },
  /** The supermarket's night manager: tie, badge, every key to the place. */
  'The night manager': {
    look: { hair: '#2a2420', hairStyle: 'side', top: '#d8dce2', top2: '#b8322a', topStyle: 'office', legs: '#2a2e38', shoes: '#1c1c1e', extras: ['tie', 'badge', 'glasses'], longSleeves: true, sex: 'm' },
    holds: (b) => {
      b.add(new THREE.TorusGeometry(0.05, 0.006, 5, 14), '#a8aeb4', 0, -0.03, 0.03, 0, Math.PI / 2, 0);
      for (let k = 0; k < 5; k++) b.box(0.006, 0.09, 0.02, Math.sin(k * 2) * 0.008, -0.12 + Math.abs(k - 2) * 0.012, 0.0 + k * 0.014, k % 2 ? BRASS : '#a8aeb4', (k - 2) * 0.2);
    },
  },
  /** Subedar Rane, nineteen years at the camp's gate. */
  'The gatekeeper': {
    look: { hair: '#8a8478', hairStyle: 'beret', cap: '#7a1c22', top: '#6a6f4a', top2: '#4a4e34', topStyle: 'uniform', legs: '#5c6142', shoes: '#1c1c1e', extras: ['moustache', 'badge', 'stripe', 'pips'], longSleeves: true, sex: 'm' },
    holds: (b) => shaft(b, 0.016, 0.35, 0.75, '#b08a4a'),
  },
  /** The other shift at Vaitarna: he went to shut a gate on Monday, and still has the handle. */
  Tukaram: {
    look: { hair: '#5a544a', hairStyle: 'headcloth', cap: '#efe9d8', top: '#a8946a', top2: '#7c6a48', topStyle: 'uniform', legs: '#8a7a54', shoes: '#3a2a1e', extras: ['moustache', 'stubble'], longSleeves: true, sex: 'm' },
    big: 1.05, wide: 1.14,
    holds: (b) => {
      shaft(b, 0.019, 0.16, 0.44, '#6d747a');
      b.box(0.034, 0.24, 0.03, 0, 0.11, 0.43, '#6d747a');
      b.add(new THREE.CylinderGeometry(0.024, 0.024, 0.15, 10), '#a8432e', 0, 0.22, 0.5, Math.PI / 2, 0, 0);
    },
  },
  /** From the van on the ghat: a helmet, a windcheater, a parcel bag. */
  'The courier': {
    look: { hair: '#1a1410', hairStyle: 'helmet', helmet: '#d8a020', top: '#2a5a9a', top2: '#e8e2d2', topStyle: 'jacket', legs: '#2a2e38', shoes: '#1c1c1e', extras: ['backpack', 'reflective'], longSleeves: true, sex: 'm' },
  },
  /** Barefoot, a vest, a net over his shoulder, and an oar. */
  'The boat thief': {
    look: { hair: '#2a2420', hairStyle: 'headcloth', cap: '#2e6a9c', top: '#cfd2cc', topStyle: 'vest', legs: '#3a5a7a', shoes: '#7f8b79', extras: ['net', 'stubble'], sex: 'm' },
    holds: (b) => {
      shaft(b, 0.018, 0.4, 0.62, WOOD);
      b.box(0.02, 0.13, 0.36, 0, 0, 0.76, '#8a6038');
    },
  },
  'The bus driver': {
    look: { hair: '#4a443c', hairStyle: 'side', top: '#b49a62', top2: '#7a6a44', topStyle: 'uniform', legs: '#a58c56', shoes: '#3a2a1e', extras: ['moustache', 'badge', 'watch'], sex: 'm' },
    wide: 1.06,
  },
  'The security man': {
    look: { hair: '#2a2420', hairStyle: 'police', cap: '#22304e', top: '#8fb0cc', top2: '#22304e', topStyle: 'uniform', legs: '#22304e', shoes: '#1c1c1e', extras: ['badge', 'pips', 'stubble'], sex: 'm' },
    holds: (b) => shaft(b, 0.015, 0.12, 0.6, '#a07c40'),
  },
};

/** A brass horn: a bell, a tube folded once, a mouthpiece, and valves if it has any. */
function horn(b: GeoBuilder, len: number, valves: number): void {
  const n = 7;
  // The bell flares over its last third.
  b.add(new THREE.LatheGeometry(Array.from({ length: n }, (_, k) => new THREE.Vector2(0.012 + 0.075 * (k / (n - 1)) ** 3, (k / (n - 1)) * len * 0.45)), 14), BRASS, 0, 0, len * 0.4, Math.PI / 2, 0, 0);
  shaft(b, 0.011, 0.14, len * 0.42, BRASS);
  b.tube([[0, 0, -0.12], [0, -0.05, -0.16], [0, -0.085, -0.1], [0, -0.085, len * 0.3], [0, -0.05, len * 0.38], [0, 0, len * 0.34]], 0.01, '#b48a34', 0.03, 6);
  b.add(new THREE.CylinderGeometry(0.017, 0.009, 0.04, 8), '#d8c07a', 0, 0, -0.17, Math.PI / 2, 0, 0);
  for (let k = 0; k < valves; k++) b.cylinder(0.011, 0.11, 0, -0.03, 0.03 + k * 0.032, '#d8c07a', 7);
}

/** How one of the named dead is dressed: as they were, in the state they are in. */
export function namedLook(name: string, kind: ZombieKind): Look | null {
  const n: Named | undefined = NAMED_DEAD[name] ?? (MISSION_PEOPLE[name] ? { look: MISSION_PEOPLE[name] } : undefined);
  if (!n) return null;
  // Skin, eyes and size are those of its kind; the clothes are worn, as theirs are.
  const base = zombieLook(kind, name.length * 5, n.look, n.clean);
  const h = (n.look.height ?? 1) * (n.big ?? 1);
  return {
    ...base,
    height: (base.height ?? 1) * h,
    build: (base.build ?? 1) * (n.look.build ?? 1) * (n.wide ?? 1),
    fist: n.holds ? 'R' : undefined,
  };
}

const held = new Map<string, THREE.BufferGeometry>();

/** One of the named dead, with what they hold. Null when nobody has that name. */
export function namedFigure(name: string, kind: ZombieKind, mat: THREE.Material, glow: THREE.Material): Figure | null {
  const look = namedLook(name, kind);
  if (!look) return null;
  const fig = new Figure(look, mat, glow);
  const made = (key: string, make: (b: GeoBuilder) => void): THREE.Mesh => {
    let geo = held.get(key);
    if (!geo) {
      const b = new GeoBuilder();
      make(b);
      held.set(key, (geo = b.build()));
    }
    return new THREE.Mesh(geo, mat);
  };
  const { holds, number } = NAMED_DEAD[name] ?? {};
  if (holds) {
    const m = made(name, holds);
    m.position.copy(fig.holdR);
    m.castShadow = true;
    fig.handR.add(m);
  }
  if (number) {
    const y = fig.armR.position.y - 0.17;
    fig.torso.add(made(`${name} number`, (b) => [...number].forEach((d, i) => {
      const x = (i - (number.length - 1) / 2) * 0.072 - (d === '1' ? 0.02 : 0);
      const z = (dx: number, dy: number): number => fig.trunk.front(x + dx, y + dy) + 0.012;
      const stroke = (c: string, dx: number, dy: number, w: number, h: number): void => {
        if (STROKES[d]?.includes(c)) b.box(w, h, 0.008, x + dx, y + dy, z(dx, dy), '#22282c');
      };
      stroke('a', 0, 0.05, 0.05, 0.012);
      stroke('b', 0.02, 0.026, 0.012, 0.056);
      stroke('c', 0.02, -0.026, 0.012, 0.056);
      stroke('d', 0, -0.05, 0.05, 0.012);
      stroke('e', -0.02, -0.026, 0.012, 0.056);
      stroke('f', -0.02, 0.026, 0.012, 0.056);
      stroke('g', 0, 0, 0.05, 0.012);
    })));
  }
  return fig;
}
