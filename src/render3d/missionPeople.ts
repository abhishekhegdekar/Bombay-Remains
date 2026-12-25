import type { Look } from './rig';

/** The people Raj walks out of trouble on foot, and the ones who call to him there (see data/footMissions.ts). */
export const MISSION_PEOPLE: Record<string, Look> = {
  /** The neighbour across the landing: a plum housecoat sari, silver bun, glasses. */
  'Desai aunty': {
    skin: '#b98260', hair: '#b8b4ac', hairStyle: 'bun', top: '#7a4a6a', top2: '#e8d8c0', topStyle: 'sari',
    legs: '#7a4a6a', shoes: '#6b4a2f', height: 0.88, build: 1.02, extras: ['bindi', 'glasses'], sex: 'f',
  },
  /** A mechanic's helper on his way home for a wedding: a mustard shirt, dusty trousers. */
  Imran: {
    skin: '#a06e4c', hair: '#1a1410', hairStyle: 'messy', top: '#c08a2e', topStyle: 'shirt',
    legs: '#4a4438', shoes: '#3a2a1e', build: 0.92, extras: ['stubble', 'watch'], wear: 0.7,
  },
  /** The night-shift cashier: the shop's red polo, a ponytail, a name badge. */
  Sana: {
    face: 4, skin: '#c08866', hair: '#1a1210', hairStyle: 'ponytail', top: '#b8322a', top2: '#f2efe6', topStyle: 'tshirt',
    legs: '#2a2e38', shoes: '#e8e4da', height: 0.92, build: 0.86, extras: ['badge', 'lashes'], sex: 'f', wear: 0.3,
  },
  /** An old pilgrim who will not leave the shrine: white headcloth, white beard, a saffron shawl. */
  Nana: {
    skin: '#8f6244', hair: '#ece8e0', hairStyle: 'headcloth', cap: '#f2efe6', top: '#e8a03a', top2: '#c8681f', topStyle: 'kurta',
    legs: '#f2efe6', shoes: '#5a4030', height: 0.9, build: 0.86, extras: ['beard', 'moustache'], longSleeves: true, wear: 0.3,
  },
  /** A commerce student, soaked through: a purple rain jacket, hair stuck flat, a whistle. */
  Priya: {
    face: 3, skin: '#c99272', hair: '#15100e', hairStyle: 'long', top: '#6a4a9a', top2: '#4a3270', topStyle: 'jacket',
    legs: '#3a4a6a', shoes: '#c8c4bc', height: 0.92, build: 0.86, extras: ['lashes', 'backpack'], longSleeves: true, sex: 'f', wear: 0.4,
  },
  /** The priest's grandson: an orange T-shirt too big for him. */
  Mohit: {
    skin: '#a87452', hair: '#1a1410', hairStyle: 'short', top: '#d8762a', topStyle: 'tshirt',
    legs: '#5a5444', shoes: '#4a3a2a', height: 0.6, build: 0.84, headScale: 1.3, extras: [], sex: 'm', wear: 0.3,
  },
  /** One of Ramdas's schoolchildren: two braids, a white shirt and an orange life jacket's worth of courage. */
  Meenu: {
    skin: '#9a6444', hair: '#1a1210', hairStyle: 'braids', top: '#f2f0ea', top2: '#8a2a3a', topStyle: 'school',
    legs: '#e6e2d8', shoes: '#1c1c1e', height: 0.57, build: 0.82, headScale: 1.32, extras: ['lashes'], sex: 'f', wear: 0.2,
  },
  /** Shalini's younger girl: a sea-green frock, sand to the knees. */
  Tara: {
    skin: '#9a6444', hair: '#1a1210', hairStyle: 'bangs', top: '#3a9a8a', top2: '#f2c230', topStyle: 'tshirt',
    legs: '#9a6444', shoes: '#8a6a4a', height: 0.54, build: 0.8, headScale: 1.34, extras: ['lashes'], sex: 'f', wear: 0.3,
  },
  /** Sunita's boy: a blue cricket shirt, one slipper. */
  Chotu: {
    skin: '#b98260', hair: '#1a1410', hairStyle: 'messy', top: '#2e7ac8', top2: '#f2c230', topStyle: 'tshirt',
    legs: '#d8d2c4', shoes: '#5a4030', height: 0.55, build: 0.82, headScale: 1.34, extras: [], sex: 'm', wear: 0.4,
  },
  /** The older of the two boys who sent the note: a grey school jumper. */
  Aarav: {
    skin: '#c99272', hair: '#1a1410', hairStyle: 'side', top: '#6a7078', top2: '#2a3a6a', topStyle: 'jacket',
    legs: '#2a3a6a', shoes: '#1c1c1e', height: 0.64, build: 0.84, headScale: 1.28, extras: ['backpack'], sex: 'm', wear: 0.3,
  },
  /** Their mother: a dark green kurta, a braid, three days without sleep. */
  'Their mother': {
    face: 2, skin: '#c08866', hair: '#1a1210', hairStyle: 'braid', top: '#2e5a48', top2: '#d8a530', topStyle: 'kurta',
    legs: '#3a3a42', shoes: '#4a3a2a', height: 0.93, build: 0.9, extras: ['bindi', 'dupatta', 'lashes'], longSleeves: true, sex: 'f', wear: 0.4,
  },
  /** The night nurse who stayed: a white tunic with a blue collar, a bun coming loose, four nights awake. */
  Latha: {
    face: 6, skin: '#9a6a48', hair: '#17110f', hairStyle: 'bun', top: '#eef1ee', top2: '#3f7f9a', topStyle: 'office',
    legs: '#eef1ee', shoes: '#f2f0ea', height: 0.92, build: 0.9, extras: ['lashes', 'watch', 'badge'], sex: 'f', wear: 0.35,
  },
  /** Tunnel control: an orange road-crew waistcoat over a grey salwar. */
  Rekha: {
    face: 1, skin: '#a87452', hair: '#1a1210', hairStyle: 'braid', top: '#e0701e', top2: '#37506e', topStyle: 'vest',
    legs: '#5a6068', shoes: '#4a3a2a', height: 0.92, build: 0.92, extras: ['reflective', 'lashes', 'bindi', 'badge'], longSleeves: true, sex: 'f', wear: 0.6,
  },
  /** Her boy, six: a red-and-white striped jersey down to his knees. */
  Rohan: {
    skin: '#a87452', hair: '#1a1410', hairStyle: 'side', top: '#c23a34', top2: '#f0ece0', topStyle: 'tshirt',
    legs: '#4a5a72', shoes: '#8a6a4a', height: 0.52, build: 0.82, headScale: 1.34, extras: ['stripe'], sex: 'm', wear: 0.25,
  },
  /** The bride: nine metres of red silk, gold border, jasmine in her hair, two days in a control room. */
  Sonali: {
    face: 7, skin: '#c08866', hair: '#15100e', hairStyle: 'bun', top: '#c0172a', top2: '#e8b63a', topStyle: 'sari',
    legs: '#c0172a', shoes: '#c79a3c', height: 0.93, build: 0.88, extras: ['bindi', 'lashes'], lips: '#a02438', sex: 'f', wear: 0.45,
  },
  /** The groom, still in his turban: cream sherwani, pink silk crushed flat. */
  Kabir: {
    skin: '#b07a54', hair: '#1a1410', hairStyle: 'turban', cap: '#e06a94', top: '#e6d9b8', top2: '#c79a3c', topStyle: 'kurta',
    legs: '#d8c8a0', shoes: '#8a4a2a', build: 0.95, extras: ['stubble', 'watch'], longSleeves: true, sex: 'm', wear: 0.45,
  },
  /** The loco pilot of the Night Mail: railway blue, a peaked cap, a watch he believes in. */
  Nair: {
    skin: '#7f5236', hair: '#4a4642', hairStyle: 'cap', cap: '#24324a', top: '#3f5f8a', top2: '#2c4668', topStyle: 'uniform',
    legs: '#2a3444', shoes: '#1c1c1e', height: 0.97, build: 1.04, extras: ['moustache', 'glasses', 'watch', 'badge'], sex: 'm', wear: 0.4,
  },
  /** The old woman left in the first coach: a purple cotton sari, a cloth bag held tight. */
  Kashibai: {
    skin: '#a06e4c', hair: '#e4e0d8', hairStyle: 'bun', top: '#5f3f7a', top2: '#4a9a6a', topStyle: 'sari',
    legs: '#5f3f7a', shoes: '#6b4a2f', height: 0.84, build: 0.9, extras: ['bindi', 'satchel'], sex: 'f', wear: 0.35,
  },
  /** A farmer who counts armies from his roof: white cap, white shirt, a brown shawl. */
  'Patil kaka': {
    skin: '#7f5438', hair: '#dcd8d0', hairStyle: 'topi', cap: '#f2efe6', top: '#ece6d6', top2: '#6a4a30', topStyle: 'kurta',
    legs: '#f0ece2', shoes: '#5a3a24', height: 0.93, build: 0.92, extras: ['moustache', 'scarf'], scarf: '#6a4a30', longSleeves: true, sex: 'm', wear: 0.4,
  },
  /** His wife: a green sari with a red border, silver hair, glass bangles. */
  'Patil kaki': {
    skin: '#8f6040', hair: '#cfcac0', hairStyle: 'bun', top: '#2f7a5a', top2: '#c23a34', topStyle: 'sari',
    legs: '#2f7a5a', shoes: '#5a3a24', height: 0.85, build: 0.98, extras: ['bindi'], sex: 'f', wear: 0.35,
  },
  /** The wrestling master: huge once, still wide, a saffron cloth round his head, a bare-armed vest. */
  'Vastad Mane': {
    skin: '#8f5f40', hair: '#d8d4cc', hairStyle: 'headcloth', cap: '#e0761e', top: '#d8d2c2', top2: '#a8402a', topStyle: 'tshirt',
    legs: '#a8402a', shoes: '#8f5f40', height: 0.99, build: 1.26, extras: ['moustache'], sex: 'm', wear: 0.3,
  },
  /** The youngest of his boys: shaved for wrestling, a red pair of shorts, earth to the elbows. */
  Nandu: {
    skin: '#8a5a3c', hair: '#2a201a', hairStyle: 'bald', top: '#b9ab8a', topStyle: 'tshirt',
    legs: '#c8281f', shoes: '#8a5a3c', height: 0.66, build: 0.98, headScale: 1.24, extras: [], sex: 'm', wear: 0.6,
  },
  /** Eighty-four, black dress, three rows of pearls: she is expecting guests. */
  'Dona Philomena': {
    skin: '#c99a76', hair: '#f0ece4', hairStyle: 'bun', top: '#2a2630', top2: '#ece4d2', topStyle: 'habit',
    legs: '#2a2630', shoes: '#1c1c1e', height: 0.86, build: 0.86, extras: ['glasses', 'pearls', 'lashes'], sex: 'f', wear: 0.1,
  },
  /** The Colonel's father: his old regimental beret, a khaki jersey, a moustache waxed for the occasion. */
  'Subedar Rathod': {
    skin: '#9a6a4a', hair: '#e8e4dc', hairStyle: 'beret', cap: '#2f4a38', top: '#77694a', top2: '#5a4e36', topStyle: 'jacket',
    legs: '#8a7f62', shoes: '#2a1e16', height: 0.95, build: 0.94, extras: ['moustache', 'badge', 'stripe'], longSleeves: true, sex: 'm', wear: 0.3,
  },
  /** The Colonel's son: school shorts, his father's army vest, far too big. */
  Veer: {
    skin: '#b07a54', hair: '#1a1410', hairStyle: 'short', top: '#4f5f3a', topStyle: 'tshirt',
    legs: '#2a3a6a', shoes: '#1c1c1e', height: 0.6, build: 0.84, headScale: 1.3, extras: ['badge'], sex: 'm', wear: 0.35,
  },
};
