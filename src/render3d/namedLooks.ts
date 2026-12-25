import { MISSION_PEOPLE } from './missionPeople';
import { LOOKS } from './familyLooks';
import { type Look } from './rig';

/** People met in the camp, dressed for their jobs. */
export const NAMED: Record<string, Look> = {
  ...MISSION_PEOPLE,
  'Major Kavita': LOOKS.kavita,
  'Dr Meera': LOOKS.meera,
  'Havaldar More': {
    skin: '#9a6a4a', hair: '#2a2420', hairStyle: 'short', top: '#5f6a48', top2: '#3e4630', topStyle: 'uniform',
    legs: '#4a5236', shoes: '#1c1c1e', build: 1.05, extras: ['moustache', 'toolbelt'], longSleeves: false,
  },
  'Naik Pawar': {
    skin: '#9a6a4a', hair: '#2a2420', hairStyle: 'cap', top: '#5f6a48', top2: '#3e4630', topStyle: 'uniform',
    legs: '#4a5236', shoes: '#1c1c1e', build: 1.08, extras: ['moustache', 'torch'], longSleeves: true,
  },
  'Dr Farah': {
    face: 7, skin: '#c08866', hair: '#1a1210', hairStyle: 'long', top: '#f2f0ea', top2: '#2e6fb7', topStyle: 'office',
    legs: '#3a4a6a', shoes: '#2a2420', height: 0.95, build: 0.9, extras: ['glasses', 'watch'], longSleeves: true,
  },
  Bhau: {
    skin: '#a87452', hair: '#3a3430', hairStyle: 'bald', top: '#e8e4da', top2: '#c8681f', topStyle: 'vest',
    legs: '#6a5a44', shoes: '#4a3a2a', build: 1.2, extras: ['moustache'],
  },
  Joseph: {
    skin: '#9a6a4a', hair: '#1a1410', hairStyle: 'side', top: '#3d5a6e', topStyle: 'shirt',
    legs: '#2a2e38', shoes: '#1c1c1e', build: 0.95, extras: ['glasses', 'watch', 'beard'],
  },
  Sunita: {
    face: 5, skin: '#c08866', hair: '#1a1210', hairStyle: 'bun', top: '#8a2a5a', top2: '#d8a530', topStyle: 'sari',
    legs: '#8a2a5a', shoes: '#6b4a2f', height: 0.92, extras: ['bindi', 'dupatta'],
  },
  // The people met on the road, each dressed for who they were before.
  /** A loom worker from Bhiwandi: white skullcap, trimmed beard, a grey kurta dusty from the mill. */
  Anwar: {
    skin: '#a06e4c', hair: '#1a1410', hairStyle: 'topi', top: '#9a9a92', top2: '#6a6a64', topStyle: 'kurta',
    legs: '#e8e4da', shoes: '#4a3a2a', build: 0.92, extras: ['beard', 'watch'], longSleeves: true, wear: 0.3,
  },
  /** An older Goan gentleman: grey hair, spectacles, moustache, a pressed checked shirt. */
  'Mr Pinto': {
    skin: '#c99a76', hair: '#c8c4bc', hairStyle: 'side', top: '#e8dcc0', top2: '#8a5a3a', topStyle: 'checked',
    legs: '#4a4a52', shoes: '#3a2a1e', height: 0.96, build: 1.02, extras: ['glasses', 'moustache', 'watch'], longSleeves: true,
  },
  /** A Maharashtra police sergeant: khaki uniform, dark beret, the bamboo lathi at his hip. */
  'Sergeant Bhosale': {
    skin: '#8f6244', hair: '#1a1410', hairStyle: 'beret', cap: '#1e2a4a', top: '#b49a62', top2: '#8a7444', topStyle: 'uniform',
    legs: '#a48a58', shoes: '#2a1e16', build: 1.12, extras: ['moustache', 'badge', 'lathi', 'watch'], longSleeves: false,
  },
  /** An old Koli fisherman: red headcloth, white vest, checked lungi, the net over his shoulder. */
  'Ganpat the fisherman': {
    skin: '#8a5a3a', hair: '#bcb8b0', hairStyle: 'headcloth', cap: '#c8281f', top: '#ece8dc', topStyle: 'vest',
    legs: '#3a6a9a', shoes: '#5a4030', height: 0.94, build: 0.95, extras: ['stubble', 'net'], wear: 0.25,
  },
  /** A teaching sister: blue-grey veil and habit with a white band, a wooden cross. */
  'Sister Agnes': {
    face: 3, skin: '#c99a76', hair: '#2a2420', hairStyle: 'veil', cap: '#3a4a6a', top: '#8a96a8', top2: '#6a7488', topStyle: 'habit',
    legs: '#8a96a8', shoes: '#2a2420', height: 0.9, build: 0.88, extras: ['crucifix', 'glasses', 'lashes'], longSleeves: true,
  },
  /** The gurudwara's sewadar: saffron turban, white beard, a plain white kurta. */
  'Sewadar ji': {
    skin: '#b07a54', hair: '#e8e4dc', hairStyle: 'turban', cap: '#e07a1f', top: '#f2efe6', top2: '#d8d2c4', topStyle: 'kurta',
    legs: '#f2efe6', shoes: '#4a3a2a', build: 1.05, extras: ['beard', 'moustache'], longSleeves: true,
  },
  // The longer road (v8): Kale's gang, and the people met at the stops to explore.
  /** A container-yard foreman turned gang boss: heavy build, thick moustache, a dark jacket over a vest, a gold watch. */
  'Vikram Kale': {
    // Big, not a wardrobe: a little broader and taller than Raj, so he reads as a hard man, not a tank.
    skin: '#8a5a3e', hair: '#141010', hairStyle: 'short', top: '#2e2c30', top2: '#4e4036', topStyle: 'jacket',
    legs: '#3a3a44', shoes: '#1a1614', height: 1.04, build: 1.08, extras: ['moustache', 'stubble', 'watch'], longSleeves: true, wear: 0.35,
  },
  /** A state transport conductor: khaki uniform, ticket bag, a pencil behind the ear. */
  'Conductor Kamble': {
    skin: '#9a6a4a', hair: '#2a2420', hairStyle: 'side', top: '#a89466', top2: '#7a6a48', topStyle: 'uniform',
    legs: '#8a7a54', shoes: '#2a1e16', build: 0.95, extras: ['moustache', 'satchel', 'pencil'], wear: 0.4,
  },
  /** A Girna boatman: a faded green T-shirt, red lungi, a white cloth tied round his head. */
  Sakharam: {
    skin: '#7a4e32', hair: '#2a2420', hairStyle: 'headcloth', cap: '#e8e4da', top: '#5a7a5a', topStyle: 'tshirt',
    legs: '#a83a2a', shoes: '#5a4030', build: 1.0, extras: ['stubble'], wear: 0.3,
  },
  /** A temple priest: a shaven head with its tuft, a thick white moustache, a cream kurta over a white dhoti, a saffron cloth over one shoulder, sandal paste on the forehead. */
  'Pujari Kulkarni': {
    skin: '#b07a56', hair: '#e8e4dc', hairStyle: 'bald', top: '#f0e6cf', top2: '#e07a1f', topStyle: 'kurta', sex: 'm',
    legs: '#f6f3ea', shoes: '#6b4a2f', height: 0.96, build: 1.02, extras: ['glasses', 'whiskers', 'dhoti', 'uparna', 'tilak', 'shikha', 'mala'],
  },
  /** The Krishna ferryman: grey stubble, faded blue shirt rolled to the elbows. */
  Ramdas: {
    skin: '#8a5a3a', hair: '#8a8680', hairStyle: 'messy', top: '#4a6a8a', topStyle: 'shirt',
    legs: '#5a5444', shoes: '#4a3a2a', build: 1.0, extras: ['stubble', 'moustache'], wear: 0.45,
  },
  /** A grandmother in a green nine-yard sari, silver hair in a bun, glasses. */
  Aaji: {
    skin: '#b07a54', hair: '#d8d4cc', hairStyle: 'bun', top: '#3a7a4a', top2: '#d8a530', topStyle: 'sari',
    legs: '#3a7a4a', shoes: '#6b4a2f', height: 0.86, build: 0.9, extras: ['glasses', 'bindi'], sex: 'f',
  },
  /** A Koli fisherwoman: bright sari tucked up for work, hair in a bun with flowers. */
  /** Fifteen and a half, in her father's jacket from the ropeway, its sleeves turned up twice. */
  Asmita: {
    face: 6, skin: '#a06e4c', hair: '#17110f', hairStyle: 'braid', top: '#8a6a34', top2: '#e8d9b0', topStyle: 'jacket',
    legs: '#2f4256', shoes: '#3a2a1e', height: 0.9, build: 0.9, extras: ['lashes', 'watch', 'toolbelt'], longSleeves: true, sex: 'f', wear: 0.4,
  },
  /** Nine, and speaks for all six of them. */
  Om: {
    skin: '#a87452', hair: '#1a1410', hairStyle: 'cap', cap: '#f0b41e', top: '#9cc4e0', top2: '#27406b', topStyle: 'school',
    legs: '#27406b', shoes: '#1c1c1e', height: 0.6, build: 0.84, headScale: 1.3, extras: ['glasses'], sex: 'm', wear: 0.35,
  },
  Shalini: {
    face: 1, skin: '#9a6444', hair: '#1a1210', hairStyle: 'bun', top: '#c8281f', top2: '#2e6fb7', topStyle: 'sari',
    legs: '#c8281f', shoes: '#5a4030', height: 0.92, build: 0.96, extras: ['bindi', 'lashes'], sex: 'f', wear: 0.2,
  },
  /** The lighthouse keeper: white hair, beard, navy sweater, a torch on his belt. */
  'Keeper D’Souza': {
    skin: '#c99a76', hair: '#ece8e0', hairStyle: 'side', top: '#2a3a5a', topStyle: 'jacket',
    legs: '#4a4a52', shoes: '#2a2420', height: 0.96, build: 1.02, extras: ['beard', 'moustache', 'glasses', 'torch'], longSleeves: true,
  },
  /** The oldest of the three skippers: a white beard, a crocheted cap, a jersey that has been to sea longer than most boats. */
  'Khalil Chacha': {
    skin: '#8a5a3c', hair: '#e8e4dc', hairStyle: 'topi', cap: '#eee8d8', top: '#5c7f86', topStyle: 'kurta',
    legs: '#d8d0bc', shoes: '#4a3a2a', height: 0.95, build: 0.98, extras: ['beard', 'moustache'], longSleeves: true, sex: 'm', wear: 0.4,
  },
  /** A village schoolteacher after a day at the tiller: a cotton sari, glasses on a string, a satchel with the register in it. */
  'Nalini Miss': {
    face: 7, skin: '#a87452', hair: '#1a1210', hairStyle: 'braid', top: '#e8d9b8', top2: '#9a3a5a', topStyle: 'sari',
    legs: '#e8d9b8', shoes: '#5a3a24', height: 0.91, build: 0.88, extras: ['glasses', 'bindi', 'lashes', 'satchel'], sex: 'f', wear: 0.3,
  },
  /** The gatekeeper of the dam: an irrigation department shirt older than his grandchildren, a white moustache, a checked muffler. */
  'Baban Kaka': {
    skin: '#8f6244', hair: '#e8e4dc', hairStyle: 'gandhi', cap: '#f2efe6', top: '#a8946a', top2: '#7c6a48', topStyle: 'uniform',
    legs: '#e8e2d2', shoes: '#4a3322', height: 0.93, build: 0.94, extras: ['moustache', 'glasses', 'scarf'], scarf: '#a83a2a', longSleeves: true, wear: 0.35,
  },
  /** A father on the road with his family: rumpled shirt, stubble, tired. */
  'The father': {
    skin: '#a87452', hair: '#1a1410', hairStyle: 'messy', top: '#6a7a5a', topStyle: 'shirt',
    legs: '#3a3a42', shoes: '#2a2420', build: 0.98, extras: ['stubble', 'backpack'], wear: 0.6,
  },
};
