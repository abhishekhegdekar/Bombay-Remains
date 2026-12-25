/**
 * Who else is at a stop, and what else stands there, because the words of its scene say so: Kale's
 * six men on their fuel cans, the pilgrims on the temple steps, the children in the ferry. A scene
 * names its company (`company` in campaign.ts); the stage puts them there. Kept free of three.js so
 * that tests can hold the picture to the words.
 */
import { LINE_Z, type Mark } from './blocking';
import { HOME_PEOPLE } from './homecoming';

/** Something in somebody's right hand, or (the shotgun) across their knees (held.ts). */
export type Held = 'bat' | 'shotgun' | 'pin' | 'lantern' | 'rifle' | 'spanner' | 'iron' | 'shovel' | 'spear' | 'biscuit' | 'flask' | 'wireless';

export interface Extra extends Mark {
  /** Whose looks they have: a name out of the story, or one of EXTRA_LOOKS (extraLooks.ts). */
  look: string;
  has?: Held;
  /** They are only here from this line of the scene on (0 is the first). */
  since?: number;
  /** They are not here until a line brings them on (a beat's `others`). */
  later?: true;
}

/** What the shared sets are given on top of their own (stopProps.ts). */
export type PropName = 'pickup' | 'cans' | 'bus' | 'busLit' | 'busYard' | 'pilgrims' | 'steam' | 'courierVan' | 'signalFire' | 'horde' | 'whiteDog' | 'fence' | 'tide' | 'beacon' | 'landing' | 'prowl' | 'fallen' | 'mace' | 'form' | 'formNever' | 'papers' | 'lanterns' | 'relay';

export interface Company {
  people?: Readonly<Record<string, Extra>>;
  props?: readonly PropName[];
  /** The one who speaks for this stop is not with them: only heard, or somewhere else in the picture. */
  unseen?: true;
  /** What the one who speaks for this stop has in their hand. */
  holds?: Held;
}

const AWAY = Math.PI;

export const COMPANY = {
  /** The pump: six on cans, one of them with the shotgun. */
  gang: {
    props: ['pickup', 'cans'],
    people: {
      gun: { look: 'gang1', at: [6.5, 0.0], face: -0.35, y: 0.46, hold: 'sit', has: 'shotgun' },
      one: { look: 'gang2', at: [4.55, -0.75], face: 0.15, y: 0.46, hold: 'sit', has: 'bat' },
      two: { look: 'gang3', at: [5.5, -0.2], face: -0.15, y: 0.46, hold: 'sit', has: 'bat' },
      three: { look: 'gang4', at: [7.55, -0.1], face: -0.5, y: 0.46, hold: 'sit', has: 'bat' },
      four: { look: 'gang5', at: [8.5, -0.55], face: -0.7, y: 0.46, hold: 'sit', has: 'bat' },
      five: { look: 'gang6', at: [9.2, -1.4], face: -0.9, y: 0.46, hold: 'sit', has: 'bat' },
    },
  },
  /** The jam: the same pickup beyond it, three of them this side. */
  roadblock: {
    people: {
      gun: { look: 'gang1', at: [6.0, 1.5], face: -1.2, has: 'shotgun' },
      one: { look: 'gang2', at: [7.3, 0.7], face: -1.1, has: 'bat' },
      two: { look: 'gang4', at: [6.9, 2.6], face: -1.5, has: 'bat' },
    },
  },
  /** Dr Meera's two students, by the ambulance until they know who has stopped. */
  students: {
    people: {
      first: { look: 'student1', at: [6.2, -1.6], face: -0.8 },
      second: { look: 'student2', at: [6.95, -1.35], face: -0.95 },
    },
  },
  /** Bhiwandi: the ones Anwar is running from. */
  godown: { props: ['prowl'] },
  /** Pune: the last man on the bridge, still under arms. */
  sentry: { holds: 'rifle' },
  /** Satara: an old man on his roof, and the one he has just shot off the SUV. */
  roof: { props: ['fallen'], holds: 'rifle' },
  /** Kamshet: Kabir did not wait in Pune. */
  sonali: { people: { Kabir: { look: 'Kabir', at: [-4.6, -2.7], face: -1.55, later: true } } },
  /** Kolhapur, after: the champion's mace, and the three who are left. */
  mourning: {
    props: ['mace'],
    people: {
      boy1: { look: 'boy1', at: [5.9, -8.9], face: -0.5 },
      boy2: { look: 'boy2', at: [6.7, -9.1], face: -0.55 },
      boy3: { look: 'boy3', at: [7.4, -8.8], face: -0.7 },
    },
  },
  pilgrimsIn: { props: ['bus'] },
  /** Two dozen on the steps; the nearest four are as finely made as the family. */
  pilgrimsOut: {
    props: ['busLit', 'pilgrims'],
    people: {
      yatri1: { look: 'yatri1', at: [4.1, -8.55], face: 0.1, hold: 'cheer' },
      yatri2: { look: 'yatri2', at: [6.45, -8.45], face: -0.35, hold: 'cheer' },
      yatri3: { look: 'yatri3', at: [3.3, -8.95], face: 0.3, hold: 'cheer' },
      yatri4: { look: 'yatri4', at: [7.2, -8.85], face: -0.4, hold: 'cheer' },
    },
  },
  boiling: { props: ['steam', 'courierVan'] },
  courier: { props: ['courierVan'] },
  overheated: { props: ['steam'] },
  priest: { props: ['busYard'], holds: 'lantern' },
  mohit: { props: ['busYard'], people: { Mohit: { look: 'Mohit', at: [4.35, 1.4], face: -1.2 } } },
  grandson: { props: ['signalFire'], people: { grandson: { look: 'grandson', at: [4.5, 1.5], face: -0.9 } } },
  /** Rekha's boy and her mother: she has not put the rolling pin down. */
  bluehouse: { people: { grandmother: { look: 'grandmother', at: [2.75, -12.75], face: 0.0, y: 0.42, has: 'pin' } } },
  boatman: {
    people: {
      wife: { look: 'boatwife', at: [4.75, -10.85], face: 0.1, y: 0.42, hold: 'sit' },
      boy1: { look: 'boatboy1', at: [5.55, -10.8], face: 0.0, y: 0.45, hold: 'sit' },
      boy2: { look: 'boatboy2', at: [6.2, -10.74], face: -0.25, y: 0.45, hold: 'sit' },
    },
  },
  afloat: {
    people: {
      wife: { look: 'boatwife', at: [6.39, -17.55], face: -0.6, y: -0.63, hold: 'sit' },
      boy1: { look: 'boatboy1', at: [7.62, -18.86], face: -0.5, y: -0.9, hold: 'cheer' },
      boy2: { look: 'boatboy2', at: [8.27, -19.55], face: -0.5, y: -0.9, hold: 'wave' },
    },
  },
  /** Fourteen of them: five down in the boat already, the rest on the steps. */
  ferryIn: {
    props: ['whiteDog'],
    people: {
      Meenu: { look: 'Meenu', at: [6.35, -10.6], face: -0.75 },
      in1: { look: 'pupil1', at: [3.6, -16.1], face: 1.1, y: -0.63, hold: 'sit' },
      in2: { look: 'pupil2', at: [4.75, -15.87], face: 0.9, y: -0.63, hold: 'sit' },
      in3: { look: 'pupil3', at: [4.75, -16.45], face: 1.2, y: -0.63, hold: 'sit' },
      next: { look: 'pupil4', at: [5.35, -14.0], face: 2.2, y: -0.63 },
      wait1: { look: 'pupil2', at: [7.35, -10.55], face: -1.3 },
      wait2: { look: 'pupil5', at: [8.05, -10.45], face: -1.4 },
      wait3: { look: 'pupil1', at: [8.7, -10.45], face: -1.5 },
    },
  },
  ferryOut: {
    people: {
      last1: { look: 'jacket1', at: [4.9, -10.75], face: AWAY - 0.1 },
      last2: { look: 'jacket2', at: [5.6, -10.6], face: AWAY + 0.1 },
    },
  },
  /** Shalini's girls, until they come down to the boat. */
  girls: {
    people: {
      Tara: { look: 'Tara', at: [3.75, -17.05], face: -0.7, y: 0.0 },
      elder: { look: 'elder', at: [3.1, -17.75], face: -0.6, y: 0.0 },
    },
  },
  /** At Rathod's step: the grandson, once he has got up the courage. */
  step: {
    people: { Veer: { look: 'Veer', at: [4.1, -11.25], face: -0.5, y: 0.44, hold: 'sit', has: 'biscuit' } },
  },
  horde: { props: ['horde'] },
  /** The last night: whoever Raj helped on the way here, in the order the words name them. */
  muster: {
    props: ['fence', 'form'],
    people: {
      Bhau: { look: 'Bhau', at: [21.0, LINE_Z - 0.1], face: 0.2, from: [17.4, 14.6], secs: 5.5, has: 'pin', later: true },
      Joseph: { look: 'Joseph', at: [21.9, LINE_Z + 0.3], face: 0.0, from: [18.6, 15.6], secs: 5.5, has: 'spanner', later: true },
      Sunita: { look: 'Sunita', at: [22.9, LINE_Z - 0.2], face: -0.1, from: [19.9, 13.4], secs: 6, has: 'bat', later: true },
      Pawar: { look: 'Naik Pawar', at: [24.1, LINE_Z + 0.2], face: 0, from: [22.0, 16.0], secs: 5, has: 'rifle', later: true },
      Kale: { look: 'Vikram Kale', at: [-3.4, LINE_Z - 0.4], face: AWAY - 0.35, has: 'shotgun', later: true },
      gang1: { look: 'gang1', at: [-4.7, LINE_Z + 0.35], face: AWAY - 0.5, has: 'bat', later: true },
      gang2: { look: 'gang2', at: [-5.6, LINE_Z - 0.25], face: AWAY - 0.55, has: 'bat', later: true },
      gang3: { look: 'gang4', at: [-2.6, LINE_Z + 0.75], face: AWAY - 0.2, has: 'bat', later: true },
      gang4: { look: 'gang5', at: [-6.6, LINE_Z + 0.6], face: AWAY - 0.6, has: 'bat', later: true },
      gang5: { look: 'gang6', at: [-3.9, LINE_Z + 1.0], face: AWAY - 0.3, has: 'bat', later: true },
      Bhosale: { look: 'Sergeant Bhosale', at: [-1.4, LINE_Z], face: AWAY - 0.35, later: true },
      Rathod: { look: 'Subedar Rathod', at: [0.3, LINE_Z], face: AWAY - 0.4, y: 0.46, hold: 'sit', has: 'rifle', later: true },
      Mane: { look: 'Vastad Mane', at: [1.9, LINE_Z + 0.1], face: AWAY - 0.35, hold: 'cheer', later: true },
      boy1: { look: 'boy1', at: [2.85, LINE_Z - 0.35], face: AWAY - 0.45, hold: 'cheer', later: true },
      boy2: { look: 'boy2', at: [3.5, LINE_Z + 0.15], face: AWAY - 0.5, hold: 'cheer', later: true },
      boy3: { look: 'boy3', at: [2.6, LINE_Z + 0.75], face: AWAY - 0.3, hold: 'cheer', later: true },
      Nair: { look: 'Nair', at: [5.0, LINE_Z], face: AWAY - 0.35, has: 'shovel', later: true },
      Pinto: { look: 'Mr Pinto', at: [6.5, LINE_Z], face: AWAY - 0.4, has: 'spanner', later: true },
      Anwar: { look: 'Anwar', at: [8.0, LINE_Z], face: AWAY - 0.35, has: 'iron', later: true },
      Ganpat: { look: 'Ganpat the fisherman', at: [9.5, LINE_Z], face: AWAY - 0.4, has: 'spear', later: true },
      Patil: { look: 'Patil kaka', at: [11.1, LINE_Z - 0.2], face: AWAY - 0.35, later: true },
      Kabir: { look: 'Kabir', at: [14.1, LINE_Z], face: AWAY - 0.45, later: true },
      Sonali: { look: 'Sonali', at: [14.9, LINE_Z - 0.1], face: AWAY - 0.35, has: 'bat', later: true },
      Latha: { look: 'Latha', at: [16.5, LINE_Z], face: AWAY - 0.35, later: true },
    },
  },
  /** The evenings after: whoever the last scene has news of. */
  home: { props: ['fence', 'lanterns', 'relay'], people: HOME_PEOPLE },
  /** And the morning after it. */
  tide: { props: ['tide', 'formNever'] },
  /** The first morning at the camp, and what they found on the road laid out for the Major. */
  morning: { props: ['papers'] },
  lamp: { holds: 'lantern' },
  /** The gatekeeper in his chair at the far end of the dam, talking to them on the wireless. */
  keeper: { unseen: true, people: { 'Baban Kaka': { look: 'Baban Kaka', at: [-5.62, -99.2], face: 0.1, y: 0.47, hold: 'sit', has: 'wireless' } } },
  // ---- Jaitapur: the light that fails, and the people who came in by the one Raj turned ----
  lightout: { props: ['beacon'] },
  landed: {
    props: ['landing'],
    people: {
      'Keeper D’Souza': { look: 'Keeper D’Souza', at: [5.35, 0.55], face: -1.1, has: 'lantern' },
      'Khalil Chacha': { look: 'Khalil Chacha', at: [6.6, -1.5], face: -0.9 },
      Shalini: { look: 'Shalini', at: [7.7, -2.5], face: -0.95 },
      class1: { look: 'class1', at: [4.75, -1.55], face: -0.5 },
      class2: { look: 'class2', at: [5.35, -2.35], face: -0.6 },
      class3: { look: 'class3', at: [4.35, -2.55], face: -0.35 },
      class4: { look: 'class4', at: [3.6, -1.95], face: -0.1 },
    },
  },
  // ---- Tiger Point: everybody who was in the cabin, and the girl who wound them home ----
  trip: {
    people: {
      Asmita: { look: 'Asmita', at: [5.2, 0.9], face: -0.9 },
      trip1: { look: 'trip1', at: [3.9, 0.75], face: -0.5, hold: 'hop' },
      trip2: { look: 'trip2', at: [4.55, -0.25], face: -0.6 },
      trip3: { look: 'trip3', at: [3.3, -0.35], face: -0.3 },
      trip4: { look: 'trip4', at: [5.6, -0.9], face: -0.7 },
      trip5: { look: 'trip5', at: [4.0, -1.25], face: -0.35 },
    },
  },
} satisfies Record<string, Company>;

export type CompanyName = keyof typeof COMPANY;
