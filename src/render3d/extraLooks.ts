import type { Look } from './rig';

/** People at the story's stops who never speak, but whom its words put there (company.ts). */
const KIDS: ReadonlyArray<Pick<Look, 'skin' | 'hairStyle' | 'height' | 'sex' | 'headScale'>> = [
  { skin: '#a87452', hairStyle: 'short', height: 0.6, sex: 'm', headScale: 1.3 },
  { skin: '#9a6444', hairStyle: 'braids', height: 0.56, sex: 'f', headScale: 1.32 },
  { skin: '#8a5a3c', hairStyle: 'messy', height: 0.53, sex: 'm', headScale: 1.34 },
  { skin: '#c08866', hairStyle: 'ponytail', height: 0.61, sex: 'f', headScale: 1.3 },
  { skin: '#b07a54', hairStyle: 'side', height: 0.57, sex: 'm', headScale: 1.32 },
];

const SOCKS = '#e6e2d8';
/** Ramdas's schoolchildren in white shirts, maroon trousers and skirts; Nalini Miss's in bottle green. */
const pupil = (i: number, cloth = '#8a2a3a'): Look => ({ ...KIDS[i]!, hair: '#1a1410', top: '#f2f0ea', top2: cloth, topStyle: 'school', legs: KIDS[i]!.sex === 'f' ? SOCKS : cloth, shoes: '#1c1c1e', build: 0.83, extras: KIDS[i]!.sex === 'f' ? ['lashes'] : [], wear: 0.2 });
/** The school trip from Akola: sky-blue shirts, navy, and a yellow cap for whoever still has theirs. */
const trip = (i: number, cap = false): Look => ({ ...pupil(i, '#27406b'), top: '#9cc4e0', ...(cap ? { hairStyle: 'cap', cap: '#f0b41e' } : {}), wear: 0.35 });
/** The same children in life jackets far too big for them. */
const jacket = (i: number): Look => ({ ...KIDS[i]!, hair: '#1a1410', top: '#e8641e', top2: '#f0e6c8', topStyle: 'vest', legs: '#8a2a3a', shoes: '#1c1c1e', build: 0.98, extras: ['reflective'], sex: KIDS[i]!.sex, wear: 0.2 });

export const EXTRA_LOOKS: Record<string, Look> = {
  // Kale's men: the night shift from the container yard, a week on the road.
  gang1: { skin: '#8a5a3c', hair: '#17110f', hairStyle: 'messy', top: '#7a3a2c', top2: '#3a2a24', topStyle: 'checked', legs: '#33363e', shoes: '#241c16', build: 1.08, extras: ['moustache', 'stubble'], longSleeves: true, sex: 'm', wear: 0.6 },
  gang2: { skin: '#a06e4c', hair: '#1a1410', hairStyle: 'short', top: '#c8c2b0', topStyle: 'vest', legs: '#4a5236', shoes: '#241c16', build: 1.02, extras: ['stubble', 'watch'], sex: 'm', wear: 0.65 },
  gang3: { skin: '#7a4e34', hair: '#141010', hairStyle: 'side', top: '#2f5a7a', topStyle: 'tshirt', legs: '#3a3a42', shoes: '#1c1c1e', build: 0.94, extras: ['moustache'], sex: 'm', wear: 0.6 },
  gang4: { skin: '#94623f', hair: '#1a1410', hairStyle: 'headcloth', cap: '#a8342a', top: '#5a5a4a', topStyle: 'shirt', legs: '#2a2e38', shoes: '#241c16', build: 1.12, extras: ['beard', 'moustache'], sex: 'm', wear: 0.55 },
  gang5: { skin: '#a87452', hair: '#1a1410', hairStyle: 'messy', top: '#b8862e', topStyle: 'tshirt', legs: '#4a4438', shoes: '#3a2a1e', build: 0.9, extras: ['stubble'], sex: 'm', wear: 0.6 },
  gang6: { skin: '#6f4630', hair: '#141010', hairStyle: 'cap', cap: '#3a4a5a', top: '#4a6a52', topStyle: 'shirt', legs: '#3a3432', shoes: '#241c16', build: 1.0, extras: ['moustache'], sex: 'm', wear: 0.6 },
  // Dr Meera's two: pale blue tunics, up for as long as she has been.
  student1: { skin: '#a87452', hair: '#17110f', hairStyle: 'braid', top: '#a9c8d8', top2: '#eef1ee', topStyle: 'office', legs: '#eef1ee', shoes: '#f2f0ea', height: 0.9, build: 0.86, extras: ['lashes', 'badge', 'backpack'], sex: 'f', wear: 0.35 },
  student2: { skin: '#c08866', hair: '#1a1210', hairStyle: 'bun', top: '#a9c8d8', top2: '#eef1ee', topStyle: 'office', legs: '#eef1ee', shoes: '#f2f0ea', height: 0.93, build: 0.92, extras: ['lashes', 'badge', 'satchel', 'glasses'], sex: 'f', wear: 0.4 },
  /** Aaji's boy, who went for help on foot: a yellow windcheater, mud to the knees. */
  grandson: { skin: '#a87452', hair: '#1a1410', hairStyle: 'messy', top: '#d8a02a', top2: '#2a3a4a', topStyle: 'jacket', legs: '#4a5a72', shoes: '#4a3a2a', build: 0.9, extras: ['stubble'], longSleeves: true, sex: 'm', wear: 0.5 },
  /** Rohan's grandmother: a brown nine-yard sari, flour to the elbows. */
  grandmother: { skin: '#94623f', hair: '#d8d4cc', hairStyle: 'bun', top: '#7a4a2e', top2: '#d8a530', topStyle: 'sari', legs: '#7a4a2e', shoes: '#5a3a24', height: 0.87, build: 1.02, extras: ['bindi', 'glasses'], sex: 'f', wear: 0.3 },
  // Off the pilgrims' bus: marigold, saffron, a silver-haired grandfather and a girl with his umbrella.
  yatri1: { skin: '#94623f', hair: '#e4e0d8', hairStyle: 'short', cap: '#e8792a', top: '#f2ead8', topStyle: 'kurta', legs: '#f2f0ea', shoes: '#5a3a24', height: 0.97, build: 0.95, extras: ['moustache', 'glasses'], longSleeves: true, sex: 'm', wear: 0.3 },
  yatri2: { skin: '#a87452', hair: '#1a1210', hairStyle: 'bun', top: '#c8326a', top2: '#e8b030', topStyle: 'sari', legs: '#c8326a', shoes: '#7a4a2e', height: 0.92, build: 1.0, extras: ['bindi', 'lashes'], sex: 'f', wear: 0.25 },
  yatri3: { skin: '#c08866', hair: '#17110f', hairStyle: 'braid', top: '#2f8a7a', top2: '#f0c040', topStyle: 'kurta', legs: '#e8e0cc', shoes: '#7a4a2e', height: 0.9, build: 0.86, extras: ['lashes', 'bindi'], sex: 'f', wear: 0.25 },
  yatri4: { skin: '#8a5a3c', hair: '#1a1410', hairStyle: 'side', top: '#e8792a', top2: '#c8502a', topStyle: 'kurta', legs: '#4a4438', shoes: '#3a2a1e', height: 1.0, build: 1.04, extras: ['moustache'], longSleeves: true, sex: 'm', wear: 0.3 },
  // Vastad Mane's three: shorts, bare feet, dust to the elbows.
  boy1: { skin: '#8a5a3c', hair: '#1a1410', hairStyle: 'short', top: '#d8d2c0', topStyle: 'vest', legs: '#a8342a', shoes: '#8a5a3c', height: 0.66, build: 0.92, headScale: 1.26, extras: [], sex: 'm', wear: 0.4 },
  boy2: { skin: '#a06e4c', hair: '#1a1410', hairStyle: 'messy', top: '#e0d8c4', topStyle: 'vest', legs: '#2f5a7a', shoes: '#a06e4c', height: 0.6, build: 0.88, headScale: 1.3, extras: [], sex: 'm', wear: 0.4 },
  boy3: { skin: '#7a4e34', hair: '#141010', hairStyle: 'short', top: '#d8d2c0', topStyle: 'vest', legs: '#b8862e', shoes: '#7a4e34', height: 0.55, build: 0.95, headScale: 1.33, extras: [], sex: 'm', wear: 0.4 },
  boatwife: { skin: '#7a4e32', hair: '#1a1210', hairStyle: 'bun', top: '#b8862e', top2: '#8a2f3a', topStyle: 'sari', legs: '#b8862e', shoes: '#5a4030', height: 0.9, build: 0.92, extras: ['bindi', 'lashes', 'seated'], sex: 'f', wear: 0.35 },
  boatboy1: { skin: '#7a4e32', hair: '#1a1410', hairStyle: 'short', top: '#c8503a', topStyle: 'tshirt', legs: '#3a4a5a', shoes: '#7a4e32', height: 0.63, build: 0.84, headScale: 1.28, extras: [], sex: 'm', wear: 0.4 },
  boatboy2: { skin: '#825436', hair: '#1a1410', hairStyle: 'messy', top: '#3f7a8a', topStyle: 'vest', legs: '#5a4a38', shoes: '#825436', height: 0.54, build: 0.82, headScale: 1.33, extras: [], sex: 'm', wear: 0.4 },
  pupil1: pupil(0), pupil2: pupil(1), pupil3: pupil(2), pupil4: pupil(3), pupil5: pupil(4),
  class1: pupil(3, '#1f5a44'), class2: pupil(0, '#1f5a44'), class3: pupil(1, '#1f5a44'), class4: pupil(4, '#1f5a44'),
  trip1: trip(1), trip2: trip(4, true), trip3: trip(3), trip4: trip(2), trip5: trip(0, true),
  jacket1: jacket(3), jacket2: jacket(2),
  /** Shalini's elder girl. */
  elder: { skin: '#9a6444', hair: '#1a1210', hairStyle: 'braid', top: '#d8762a', top2: '#2e6fb7', topStyle: 'kurta', legs: '#8a3a5a', shoes: '#9a6444', height: 0.64, build: 0.83, headScale: 1.27, extras: ['lashes'], sex: 'f', wear: 0.3 },
};
