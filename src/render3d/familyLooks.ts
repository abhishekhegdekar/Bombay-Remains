import { type Look } from './rig';

/** How the family and the survivors look: clothes, hair and colours. */

/** The family and the survivors. Colours match the comic portraits. */
export const LOOKS = {
  raj: {
    face: 0, skin: '#b57d58', hair: '#1e1712', hairStyle: 'side', top: '#2f5688', top2: '#24497a', topStyle: 'checked',
    legs: '#3d4458', shoes: '#4a3322', extras: ['moustache', 'satchel', 'torch', 'watch', 'scarf'], rightArm: false, longSleeves: false,
    iris: '#3a2414', scarf: '#b9472a', muscle: 0.5,
  },
  tanvi: {
    face: 0, skin: '#c48c66', hair: '#1a1210', hairStyle: 'braid', top: '#44607a', top2: '#d9683c', topStyle: 'overalls',
    legs: '#44607a', shoes: '#2a2420', height: 0.95, build: 0.92, extras: ['toolbelt', 'bindi', 'lashes', 'pencil', 'scarf'],
    iris: '#5a3820', lips: '#8a4a40', scarf: '#d8a23a',
  },
  lara: {
    skin: '#c99272', hair: '#1e1712', hairStyle: 'braids', top: '#efbd45', top2: '#c8281f', topStyle: 'tshirt',
    legs: '#54759c', shoes: '#c4503a', height: 0.66, build: 0.9, headScale: 1.28, extras: ['backpack', 'lashes', 'scarf'],
    iris: '#4a2e18', lips: '#a8605a', scarf: '#c8412f',
  },
  /** Major Kavita, who runs the Nashik camp: olive uniform, maroon beret, rank on her shoulders. */
  kavita: {
    face: 2, skin: '#a8724e', hair: '#1a1410', hairStyle: 'beret', top: '#556040', top2: '#3e4630', topStyle: 'uniform',
    legs: '#4a5236', shoes: '#1c1c1e', height: 0.96, build: 0.95, extras: ['badge', 'watch', 'pips', 'holster', 'lashes'],
    longSleeves: true, iris: '#2a1a10', lips: '#7a4436',
  },
  /** Dr Meera: white coat over blue scrubs, glasses, a stethoscope round her neck. */
  meera: {
    face: 5, skin: '#b98260', hair: '#1a1210', hairStyle: 'french', top: '#f4f2ee', top2: '#4f86a6', topStyle: 'office',
    legs: '#3f6f8c', shoes: '#e8e4da', height: 0.95, build: 0.9, extras: ['glasses', 'labcoat', 'stethoscope', 'lashes', 'watch'],
    longSleeves: true, iris: '#3a2414', lips: '#8a4a42',
  },
  rider: {
    skin: '#a87452', hair: '#1a1410', hairStyle: 'cap', top: '#d2642f', top2: '#2a2a2e', topStyle: 'jacket',
    legs: '#2a2e38', shoes: '#1c1c1e', extras: ['reflective', 'beard', 'armband'], longSleeves: true,
  },
  auntie: {
    face: 3, skin: '#c08866', hair: '#3a3430', hairStyle: 'bun', top: '#2f8a6a', top2: '#d8a530', topStyle: 'sari',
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
  raj: { ...LOOKS.raj, top: '#4f7d8c', top2: undefined, topStyle: 'tshirt', legs: '#8d8a92', shoes: '#a8714e', extras: ['moustache'], scarf: undefined },
  tanvi: { ...LOOKS.tanvi, top: '#7d5a86', top2: '#e0c08a', topStyle: 'kurta', legs: '#d9ccb8', shoes: '#b57e5b', extras: ['lashes'], scarf: undefined },
  lara: { ...LOOKS.lara, top: '#8fc3d4', top2: '#f2efe6', topStyle: 'tshirt', legs: '#c98aa0', shoes: '#bb8464', extras: ['lashes'], scarf: undefined },
};

export type SurvivorLook = 'rider' | 'auntie' | 'student' | 'guard';
export const SURVIVOR_LOOKS: SurvivorLook[] = ['rider', 'auntie', 'student', 'guard'];
