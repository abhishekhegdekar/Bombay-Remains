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
    skin: '#c08866', hair: '#1a1210', hairStyle: 'ponytail', top: '#b8322a', top2: '#f2efe6', topStyle: 'tshirt',
    legs: '#2a2e38', shoes: '#e8e4da', height: 0.92, build: 0.86, extras: ['badge', 'lashes'], sex: 'f', wear: 0.3,
  },
  /** An old pilgrim who will not leave the shrine: white headcloth, white beard, a saffron shawl. */
  Nana: {
    skin: '#8f6244', hair: '#ece8e0', hairStyle: 'headcloth', cap: '#f2efe6', top: '#e8a03a', top2: '#c8681f', topStyle: 'kurta',
    legs: '#f2efe6', shoes: '#5a4030', height: 0.9, build: 0.86, extras: ['beard', 'moustache'], longSleeves: true, wear: 0.3,
  },
  /** A commerce student, soaked through: a purple rain jacket, hair stuck flat, a whistle. */
  Priya: {
    skin: '#c99272', hair: '#15100e', hairStyle: 'long', top: '#6a4a9a', top2: '#4a3270', topStyle: 'jacket',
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
    legs: '#8a2a3a', shoes: '#1c1c1e', height: 0.57, build: 0.82, headScale: 1.32, extras: ['lashes'], sex: 'f', wear: 0.2,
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
    skin: '#c08866', hair: '#1a1210', hairStyle: 'braid', top: '#2e5a48', top2: '#d8a530', topStyle: 'kurta',
    legs: '#3a3a42', shoes: '#4a3a2a', height: 0.93, build: 0.9, extras: ['bindi', 'dupatta', 'lashes'], longSleeves: true, sex: 'f', wear: 0.4,
  },
};
