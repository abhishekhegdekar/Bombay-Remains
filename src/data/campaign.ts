import type { FootLevel } from '../systems/foot';
import type { BeatName } from '../render3d/blocking';
import type { CompanyName } from '../render3d/company';
import { APARTMENT_MISSION, FLAT_MISSION, GATES_MISSION, MALL_MISSION, PUMP_MISSION, ROADBLOCK_MISSION, ROADBLOCK_NIGHT_MISSION, STAIRWELL_MISSION } from './footMissions';
import { DARK_FATES, hospital, IGATPURI_TUNNEL, KAMSHET_TUNNEL, KOLHAPUR_HALL, lastStand, NIGHT_MAIL, PAROLA_FARM, RATHOD_HOUSE, SIOLIM_VILLA } from './darkRoads';
import { HIGH_FATES, JAITAPUR_LAMP, TIGER_POINT, VAITARNA_DAM } from './highPlaces';
import { TRUST_HIGH } from './quests';
import { retell } from './retell';
import { GANPATIPULE_SHORE, GIRNA_RIVER, IGATPURI_FALLS, JAITAPUR_LIGHTHOUSE, KARAD_RIVER, KASARA_TEMPLE, KASHEDI_TEMPLE, KHAMBATKI_TEMPLE, KHANDALA_FALLS, gangAtPump, gangAtRoadblock } from './expansion';

/**
 * The Story campaign: the siren night in Mumbai, the choice of survival camp, and the road
 * to it. A route is a list of nodes played in order: comic scenes, drives, on-foot stops and
 * Tanvi's garage. Places are real; the camps are made up.
 */

export type CampId = 'north' | 'south' | 'coast';
export type Speaker = 'narrator' | 'raj' | 'tanvi' | 'lara' | 'kavita' | 'alert' | 'sheru' | 'survivor';
export type SceneBg = 'night' | 'building' | 'garage' | 'radio' | 'toll' | 'road' | 'ghat' | 'pump' | 'camp' | 'dawn'
  // Checkpoints met on one road only, each its own place.
  | 'godown' | 'clinic' | 'flyover' | 'bridge' | 'jetty' | 'church'
  // The doors of the longer stops.
  | 'farm' | 'wada' | 'hall' | 'villa' | 'tunnel' | 'rail' | 'bluehouse' | 'riverbank' | 'beach' | 'headland'
  // Kale's wrecks: on the flyover, the bridge or at the border.
  | 'roadblock'
  // The turn of the road at the near end of the dam; the car park of the ropeway at Tiger Point.
  | 'dam' | 'ropeway'
  // Inside the SUV, on the move, at night.
  | 'ride';
export type Theme = 'city' | 'highway' | 'ghat' | 'coast';
export type TimeOfDay = 'night' | 'dawn' | 'day' | 'dusk';
export type Act = 'hug' | 'kneel' | 'point' | 'flinch' | 'wave';

export interface Line {
  who: Speaker;
  text: string;
  /** Name shown for a survivor. */
  name?: string;
  /** How the line feels: drives the camera, the face and the sting. Read from the words when unset. */
  mood?: 'calm' | 'tense' | 'sad' | 'warm';
  /** What the speaker does as they say it, in a staged scene: a hug (the nearest person hugs back), kneeling, pointing, flinching or waving. */
  act?: Act;
  /** The survivor walks in from off the set on this line (they are out of shot until then). */
  enter?: boolean;
  /** Where people are and what the camera sees, when it is more than standing and talking (blocking.ts). */
  beat?: BeatName;
  /** Plays only if this story flag is set, or only if it is not ('a|b' means any of them). */
  if?: string;
  unless?: string;
}

export interface ChoiceOption {
  label: string;
  /** What is said after the pick. */
  reply: Line[];
  /** Takes the survivor along: they help at the gates. */
  helper?: boolean;
  /** The survivor's name, for lines on the road and the epilogue. */
  crew?: string;
  /** Changes to the tank (0..1) and the scrap wallet. */
  fuel?: number;
  scrap?: number;
  /** Counts as a kindness for the ending. */
  kind?: boolean;
  /** A story flag remembered for later scenes and the ending. */
  flag?: string;
  /** More than one flag at once. */
  flags?: string[];
  /** Offered only if this story flag is set, or only if it is not ('a|b' means any of them). */
  if?: string;
  unless?: string;
  /** The short-cut fork: which road the next drive takes. */
  road?: 'short' | 'safe';
  /** Moves the family's morale (0..100). */
  morale?: number;
  /** Patches every broken part of the SUV. */
  fix?: boolean;
  /** Loud: the next drive starts with zombies already drawn in. */
  noise?: boolean;
}

export interface Scene {
  /** Played in Raj's own building, on the first night: his bedroom, the landing, the parking in the basement. */
  inside?: 'home' | 'landing' | 'basement';
  bg: SceneBg;
  /** The light, when the words say another time of day than the backdrop or the last drive would. */
  time?: TimeOfDay;
  /** Who and what else is there, because the words say so (company.ts). */
  company?: CompanyName;
  lines: Line[];
  choice?: { prompt: string; options: ChoiceOption[] };
}

/** Lon, lat. */
export type Place = [number, number];

interface NodeBase {
  /** Starts a new chapter: number and title. */
  chapter?: [number, string];
  /** Where this happens, shown on the route map. */
  place: string;
  at: Place;
  /** Added in this save version: older saves never counted it (see migrateNode). */
  since?: number;
  /** Passed over when any of these story flags is set (Kale's men towed the wrecks, or sold the fuel). */
  skipIf?: string[];
}

export interface DriveNode extends NodeBase {
  kind: 'drive';
  km: number;
  theme: Theme;
  time: TimeOfDay;
  /** Zombie density 0..1. */
  danger: number;
  /** Out from the camp and back, not a leg of the road: only Raj and Tanvi are in the car, and its km don't count. */
  alone?: 'out' | 'back';
  /** What the goal card says, where "Drive from here to there" won't do. */
  goal?: string;
}
export interface SceneNode extends NodeBase {
  kind: 'scene';
  scene: Scene;
  /** A 3D cut scene that plays before the comic scene. */
  cine?: 'opening' | 'announce' | 'arrival' | 'dam';
}
/** The gate opens after the generator runs: the gates cut scene and the first half of the ending. */
export interface GateNode extends NodeBase {
  kind: 'gate';
}
/** Inside the camp: the notice board of side quests, until the final night. */
export interface HubNode extends NodeBase {
  kind: 'hub';
}
export interface FootNode extends NodeBase {
  kind: 'foot';
  level: FootLevel;
  /** Objective shown before and during the level. */
  goal: string;
  /** What the found counter is called, where it isn't the place's usual. */
  label?: string;
  /** A stand at the camp: whoever came along on the road fights beside Raj there. */
  stand?: 'gates' | 'last';
}
/** A place with rules of its own instead of a level (ui/placePlay.ts). Its cut scene follows by itself. */
export interface PlaceNode extends NodeBase {
  kind: 'place';
  play: 'lamp' | 'rope';
  goal: string;
  /** What its counter is called. */
  label: string;
}
export interface GarageNode extends NodeBase {
  kind: 'garage';
}
export interface ChooseNode extends NodeBase {
  kind: 'choose';
  /** A 3D cut scene that plays once the road is chosen. */
  cine?: 'escape';
}
export interface EndNode extends NodeBase {
  kind: 'end';
}
export type CampaignNode = DriveNode | SceneNode | FootNode | PlaceNode | GarageNode | ChooseNode | GateNode | HubNode | EndNode;

export interface Camp {
  id: CampId;
  name: string;
  near: string;
  at: Place;
  /** Card blurb on the choice screen. */
  blurb: string;
  traits: string;
  nodes: CampaignNode[];
}

const MUMBAI: Place = [72.87, 19.04];
const AT_SHAHAPUR: Place = [73.33, 19.45];
const AT_KHALAPUR: Place = [73.28, 18.83];
const AT_MAHAD: Place = [73.42, 18.08];

// On-foot levels.
/** Tanvi's bay in the parking, on the right at the back. */
const W_BAY = 19.6;
/** Raj's flat: phone, torch and Lara's inhaler, then Desai aunty comes through the door. */
export const FLAT: FootLevel = {
  layout: 'flat', width: 12, depth: 18, goal: 3, supplies: ['phone', 'inhaler', 'torch'], zombies: {}, crates: 3,
  supplySpots: [[6.4, 1.4], [9.4, 5.1], [10.2, 8.0]],
  start: [6, 3], exitBack: true, ...FLAT_MISSION,
};
/** Down three floors of the stairwell to the lobby. */
export const STAIRWELL: FootLevel = {
  layout: 'stairwell', width: 9, depth: 34, goal: 0, supplies: [], zombies: {}, crates: 4,
  start: [4.5, 1.6], exitBack: true, ...STAIRWELL_MISSION,
};
/** The lobby, the society office and the stilt parking. Once the toolbox is out, a car alarm brings them in. */
export const APARTMENT: FootLevel = {
  layout: 'apartment', width: 22, depth: 34, goal: 2, supplies: ['keys', 'tools'], zombies: { walker: 6, runner: 1 }, crates: 6,
  supplySpots: [[5.4, 6.4], [W_BAY, 27.2]],
  start: [11, 1.6], exitBack: true, ...APARTMENT_MISSION,
};
export const PUMP: FootLevel = {
  layout: 'pump', time: 'dawn', width: 26, depth: 30, goal: 2, supplies: ['fuel', 'fuel', 'fuel'], zombies: { walker: 5, runner: 2 }, crates: 8, ...PUMP_MISSION,
  supplyNames: { fuel: 'Empty can!' },
};
export const MALL: FootLevel = {
  layout: 'mall', width: 24, depth: 34, goal: 2, supplies: ['inhaler', 'fuel', 'fuel'], zombies: { walker: 4, runner: 1 }, crates: 9, ...MALL_MISSION,
};
/** The supermarket on the road: a shipping manifest from the Nerina lies in the stock room. */
/**
 * Chapter 4's supermarket, on every road. Besides the manifest, the security guard's pistol lies
 * by the entrance: Raj's only gun, found halfway through the journey rather than at the start.
 */
const MALL_CLUE: FootLevel = { ...MALL, clue: { name: 'A shipping manifest', flag: 'clue:manifest' }, pistol: { name: 'The security guard’s pistol' } };
export const GATES: FootLevel = {
  layout: 'gates', width: 28, depth: 32, goal: 3, supplies: ['part', 'part', 'part'], zombies: { walker: 5, runner: 2, brute: 1 }, crates: 7, ...GATES_MISSION,
};

export const ROADBLOCK: FootLevel = {
  layout: 'roadblock', width: 26, depth: 34, goal: 2, supplies: ['jack', 'jack', 'jack'], zombies: { walker: 6, runner: 1 }, crates: 8, ...ROADBLOCK_MISSION,
};
/** The second jam, at night: far too many of them to fight, all asleep on their feet. */
export const ROADBLOCK_NIGHT: FootLevel = {
  layout: 'roadblock', width: 26, depth: 34, goal: 0, supplies: [], zombies: {}, crates: 7, lorry: [22.85, 29.2], ...ROADBLOCK_NIGHT_MISSION,
};

/** Later chapters send more zombies into the same places. */
export function scaleLevel(level: FootLevel, chapter: number): FootLevel {
  const k = 1 + 0.12 * Math.max(0, chapter - 2);
  const zombies: FootLevel['zombies'] = {};
  for (const [t, n] of Object.entries(level.zombies) as Array<[keyof FootLevel['zombies'], number]>) zombies[t] = Math.round(n * k);
  // What a mission calls in comes a little faster and thicker too.
  const late = Math.max(0, Math.min(3, chapter - 2));
  const tasks = level.tasks?.map((s) => (s.draws ? { ...s, draws: { ...s.draws, every: s.draws.every * (1 - 0.08 * late), cap: s.draws.cap + late } } : s));
  // From the fourth chapter on, one of the quick ones in a crowd is a crier.
  const criers = chapter >= 4 && (zombies.runner ?? 0) > 0 && (zombies.walker ?? 0) > 3 ? 1 : 0;
  return { ...level, zombies, criers, ...(tasks ? { tasks } : {}) };
}

/** The two stands at the camp get easier for each survivor who came along and fights beside Raj. */
function helped(level: FootLevel, helpers: number): FootLevel {
  const h = Math.min(3, helpers);
  return h ? { ...level, tasks: level.tasks!.map((s) => (s.draws ? { ...s, draws: { ...s.draws, every: s.draws.every + h * 0.5, cap: s.draws.cap - h } } : s)) } : level;
}
export function gatesLevel(helpers: number, level = GATES): FootLevel {
  const h = Math.min(3, helpers);
  return { ...helped(level, h), zombies: { walker: 5 - h, runner: 3 - h, brute: h >= 2 ? 0 : 1 } };
}

/** A stop's level as it is played: thicker in the later chapters, easier at the camp with help. */
export function stopLevel(node: FootNode, chapter: number, helpers: number): FootLevel {
  if (node.stand === 'gates') return gatesLevel(helpers, node.level);
  if (node.stand === 'last') return helped(node.level, helpers);
  return scaleLevel(node.level, chapter);
}

/** The story's first line: the opening speaks it over the city, or the first scene does if that was skipped. */
export const OPENING_LINE: Line = { who: 'narrator', text: 'Sion, 2:47 in the morning. The news said to stay at home. So Raj parked his kaali-peeli taxi, locked the door and went to sleep.', beat: 'asleep' };

// Shared opening: the siren night.
const PROLOGUE: CampaignNode[] = [
  {
    kind: 'scene', chapter: [1, 'Siren Night'], place: 'Sion, Mumbai', at: MUMBAI, cine: 'opening',
    scene: {
      bg: 'night', inside: 'home',
      lines: [
        OPENING_LINE,
        { who: 'alert', text: 'EMERGENCY ALERT. Stay indoors. Do not go near anyone who is sick. Wait for instructions.', beat: 'alert' },
        { who: 'tanvi', text: 'Raj. Raj! Wake up. Listen to the sirens. That is not one ambulance.', beat: 'wake' },
        { who: 'lara', text: 'Papa, someone is banging on doors downstairs. And screaming.', beat: 'child' },
        { who: 'raj', text: 'Phone. Torch. Lara, where is your inhaler? Nobody opens the door.', beat: 'up' },
      ],
    },
  },
  {
    kind: 'foot', place: 'Sion, Mumbai', at: MUMBAI, level: FLAT,
    goal: 'Grab your phone, the torch and Lara’s inhaler.',
  },
  {
    kind: 'scene', place: 'Sion, Mumbai', at: MUMBAI, cine: 'announce',
    scene: {
      bg: 'building', inside: 'landing',
      lines: [
        { who: 'lara', text: 'That was Desai aunty… Papa, why did she try to bite you?' },
        { who: 'tanvi', text: 'Don’t look, beta. Hold my hand and don’t let go.', act: 'hug' },
        { who: 'raj', text: 'The watchman says the lift is dead and the police want everyone out. We take the stairs.' },
        { who: 'tanvi', text: 'Our little car will never get through the jams. But behind our building is the government staff parking. Colonel Rathod’s SUV.' },
        { who: 'raj', text: 'The one with the gun on the roof? Rathod sahib ran into the society office when the sirens started. He never came out.' },
        { who: 'tanvi', text: 'Then his keys are in there. And I want my toolbox from our bay. We are not leaving without them.' },
        { who: 'raj', text: 'I go first with the torch. Stay three steps behind me.' },
      ],
    },
  },
  {
    kind: 'foot', place: 'Sion, Mumbai', at: MUMBAI, level: STAIRWELL,
    goal: 'Down the stairs to the lobby, floor by floor. Tanvi and Lara are right behind you.',
  },
  {
    kind: 'foot', place: 'Sion, Mumbai', at: MUMBAI, level: APARTMENT,
    goal: 'Colonel Rathod’s keys are in the society office, Tanvi’s toolbox in her bay. Then get to his SUV in the government parking.',
  },
  {
    kind: 'scene', place: 'Sion, Mumbai', at: MUMBAI,
    scene: {
      bg: 'garage', inside: 'basement',
      lines: [
        { who: 'narrator', text: 'The Colonel’s SUV waits in the government bay: armour plates, a roof gun, a full tank. His name is still on the wall beside it.', beat: 'bay' },
        { who: 'tanvi', text: 'Keys. Toolbox. Lara, belt on. He would want it used, Raj. Let’s use it well.', beat: 'belt' },
        { who: 'narrator', text: 'The army radio under the dashboard crackles to life.', beat: 'crackle' },
        { who: 'kavita', text: '…this is Major Kavita, Sahyadri Command, on all frequencies. Mumbai cannot be held. Get out of the city.', beat: 'major' },
        { who: 'kavita', text: 'Three survivor camps are holding. Choose one and drive. The camp gates close in 72 hours.', beat: 'major' },
        { who: 'raj', text: 'Seventy-two hours. Tanvi, where do we go?', beat: 'whereTo' },
        { who: 'tanvi', text: 'You know every road out of this city, Raj. You choose.', beat: 'whereTo' },
      ],
    },
  },
  // The escape plays once the road is picked: they have the keys, the toolbox and somewhere to go.
  { kind: 'choose', place: 'Sion, Mumbai', at: MUMBAI, cine: 'escape' },
];

/** v1.4 put three nodes into the prologue (the flat, the announcement, the stairwell); older saves move along. */
export const PROLOGUE_INSERTED = 3;

const sheru = (place: string, at: Place, toll: string): CampaignNode => ({
  kind: 'scene', chapter: [2, 'The Road Out'], place, at,
  scene: {
    bg: 'toll',
    lines: [
      { who: 'narrator', text: `${toll} toll plaza. The booths are empty and the barriers are up.`, beat: 'tollEmpty' },
      { who: 'lara', text: 'Papa, stop! There is a dog under the booth. He is all alone.', act: 'point', beat: 'booth' },
      { who: 'sheru', text: 'Woof!', beat: 'puppyOut' },
      { who: 'raj', text: '…Fine. But he sits with you, and he does not chew my seats.' },
      { who: 'lara', text: 'His name is Sheru. My little wolf.' },
    ],
  },
});

const inhalerScene = (place: string, at: Place): CampaignNode => ({
  kind: 'scene', place, at,
  scene: {
    bg: 'ghat',
    lines: [
      { who: 'narrator', text: 'At the top of the ghat, the fog lifts for a moment. Lara is coughing.', beat: 'cough' },
      { who: 'lara', text: 'Papa… only one puff left in my inhaler.' },
      { who: 'raj', text: 'We will find more at the next town. I promise.', act: 'kneel' },
      { who: 'tanvi', text: 'And the SUV needs work. I heard the engine knock on every bend.' },
    ],
  },
});

const garageScene = (place: string, at: Place): CampaignNode => ({
  kind: 'scene', place, at,
  scene: {
    bg: 'garage',
    lines: [
      { who: 'tanvi', text: `A closed garage in ${place}, with a full tool wall. Give me an hour and all the scrap you found.` },
      { who: 'raj', text: 'Can you fit a bigger ram bar?' },
      { who: 'tanvi', text: 'I can fit anything, if you can pay for it.' },
    ],
  },
});

const silence = (place: string, at: Place): CampaignNode => ({
  kind: 'scene', chapter: [5, 'Radio Silence'], place, at,
  scene: {
    bg: 'radio',
    lines: [
      { who: 'raj', text: 'Major Kavita, come in. Major? This is Raj, the driver. Come in.', beat: 'wireless' },
      { who: 'kavita', text: '…shhhhhhh…' },
      { who: 'tanvi', text: 'Nothing since this morning. Not even the recorded message.' },
      { who: 'lara', text: 'Is the camp still there?' },
      { who: 'lara', text: 'Papa, did Sheru really shine? Like a real wolf?', if: 'wolf' },
      { who: 'raj', text: 'He did. I have asked him about it. He is not saying.', if: 'wolf', mood: 'warm' },
      { who: 'raj', text: 'The camp is there. It has to be. We drive through the night.' },
      { who: 'tanvi', text: 'Past the next town the highway splits. The old state road cuts an hour off, but nobody has driven it since the sirens.', mood: 'tense' },
    ],
    choice: {
      prompt: 'Which road through the night?',
      options: [
        { label: 'Take the short cut', road: 'short', flag: 'shortcut', reply: [{ who: 'raj', text: 'An hour is an hour. Hold on to something.', mood: 'tense' }] },
        { label: 'Stay on the highway', road: 'safe', flag: 'highway', reply: [{ who: 'tanvi', text: 'Slow and sure. Lara, try to sleep.', mood: 'calm' }] },
      ],
    },
  },
});

const arrival = (camp: string, place: string, at: Place): CampaignNode => ({
  kind: 'scene', chapter: [6, 'The Gates'], place, at,
  scene: {
    bg: 'camp',
    lines: [
      { who: 'narrator', text: `${camp}. The gate is shut. The floodlights are dark. Hundreds of them are pressed against the fence.` },
      { who: 'kavita', text: 'Raj…? I see your headlights from the tower. The generator is down. No power, no radio, no gate.' },
      { who: 'kavita', text: 'Three spare parts are in the supply crates in the yard. Bring them to the generator by the gate. Hurry.' },
      { who: 'tanvi', text: 'I will fit them. You keep them off me.' },
    ],
  },
});

/** The first morning inside: Kavita in person, and the notice board. */
const inside = (camp: string, place: string, at: Place): CampaignNode => ({
  kind: 'scene', chapter: [7, 'Inside the Wire'], place, at,
  scene: {
    bg: 'camp',
    time: 'dawn',
    company: 'morning',
    lines: [
      { who: 'narrator', text: `Morning at ${camp}. Rows of tents, smoke from the mess, children queueing for milk. Outside the wire, the dead still stand and wait.` },
      { who: 'survivor', name: 'Major Kavita', text: 'Raj. Finally a face to go with the voice. Sleep, eat, and then come to the notice board by the mess tent.' },
      { who: 'raj', text: 'Major, three nights before the sirens I drove a dock worker to hospital. He was burning up. Was it the ship?' },
      { who: 'survivor', name: 'Major Kavita', text: 'You saw it too. A cargo ship came in that night. We sealed the port three days too late.' },
      { who: 'survivor', name: 'Major Kavita', text: 'Its papers say it sailed from a port that stopped answering the radio a month ago. Somebody knew, Raj. One day we find out who.', mood: 'tense' },
      { who: 'raj', text: 'Maybe sooner than you think, Major. We picked things up on the road.', if: 'clue:manifest|clue:waybill|clue:notes|clue:log|clue:kale' },
      { who: 'tanvi', text: 'A manifest from a supermarket stock room: “MV Nerina, Hold 4, biological samples, keep frozen.”', if: 'clue:manifest', beat: 'paperManifest' },
      { who: 'raj', text: 'A courier’s waybill from a van on the ghat: Hold 4 again, cold chain, to a lab in Nashik that isn’t on your lists.', if: 'clue:waybill', beat: 'paperWaybill' },
      { who: 'tanvi', text: 'A nurse’s notebook. Every first case was a dock worker from the same night shift. Fever, then rage, in thirty hours.', if: 'clue:notes', beat: 'paperNotes' },
      { who: 'raj', text: 'A lighthouse keeper’s log. Ratnagiri turned the Nerina away nine days before. No papers. She went north until somebody said yes.', if: 'clue:log', beat: 'paperLog' },
      { who: 'raj', text: 'And a man called Vikram Kale who unloaded her. Men in white suits paid his shift triple to carry the cold boxes and not ask.', if: 'clue:kale' },
      { who: 'survivor', name: 'Major Kavita', text: 'Hold 4. Cold boxes. Men who left before the sirens. This was not an accident, Raj. It was a delivery.', if: 'clue:manifest|clue:waybill|clue:notes|clue:log|clue:kale', mood: 'tense' },
      { who: 'survivor', name: 'Major Kavita', text: 'I am sending all of it to Command tonight. You did more on that road than drive.', if: 'clue:manifest|clue:waybill|clue:notes|clue:log|clue:kale' },
      { who: 'survivor', name: 'Major Kavita', text: 'One more thing. My man in the tower swears your dog was on fire last night. Gold fire. I told him to get some sleep.', if: 'wolf' },
      { who: 'lara', text: 'That was not fire. That is just my little wolf.', if: 'wolf', mood: 'warm' },
      { who: 'survivor', name: 'Major Kavita', text: 'Everyone inside this fence works. Two jobs cannot wait: the fence lights, and the north fence after that.' },
      { who: 'tanvi', text: 'And the rest of the board? Half the camp needs help with something.' },
      { who: 'raj', text: 'Then we help. We are not going anywhere tonight.', mood: 'warm' },
    ],
  },
});

const finale = (camp: string, place: string, at: Place): CampaignNode[] => [
  arrival(camp, place, at),
  { kind: 'foot', place, at, level: GATES, stand: 'gates', goal: 'Find three generator parts in the yard and bring them to the gate.' },
  { kind: 'gate', place, at },
  inside(camp, place, at),
  { kind: 'hub', place, at },
  ...lastStand(place, at),
  { kind: 'end', place, at },
];

/** Who else is there when they meet them. */
const STOP_COMPANY: Readonly<Record<string, CompanyName>> = { meera: 'students', anwar: 'godown', bhosale: 'sentry' };
/** The ones who have nobody with them. */
const ALONE: ReadonlySet<string> = new Set(['anwar', 'bhosale', 'ganpat']);

/** A survivor met on the road, with the three usual answers. */
function survivor(chapter: [number, string] | undefined, place: string, at: Place, bg: SceneBg, name: string, id: string, lines: string[], take: string, give: string, leave: string): CampaignNode {
  const them = ALONE.has(id) ? 'him' : 'them';
  return {
    kind: 'scene', chapter, place, at,
    scene: {
      bg,
      ...(STOP_COMPANY[id] ? { company: STOP_COMPANY[id] } : {}),
      lines: lines.map((text, i): Line => (i % 2 === 0 ? { who: 'survivor', name, text, ...(i === 0 ? { enter: true, act: 'wave' as const } : {}) } : { who: 'raj', text })),
      choice: {
        prompt: `What do you do about ${name}?`,
        options: [
          { label: `Take ${them} with us`, helper: true, crew: name, kind: true, fuel: -0.12, flag: `took:${id}`, reply: [{ who: 'tanvi', text: take }] },
          { label: `Give ${them} 15 scrap`, scrap: -15, kind: true, flag: `gave:${id}`, reply: [{ who: 'survivor', name, text: give }] },
          { label: 'Drive on', flag: `left:${id}`, reply: [{ who: 'lara', text: leave }] },
        ],
      },
    },
  };
}

const roadblock = (place: string, at: Place, chapter?: [number, string]): CampaignNode => ({
  kind: 'foot', chapter, place, at, level: ROADBLOCK,
  goal: 'Wrecks block every lane. Make one wide enough for the SUV.',
});

/** The same thing at night, further on, where there are far too many of them to fight. */
const nightBlock = (place: string, at: Place): CampaignNode => ({
  kind: 'foot', skipIf: ['gang:camp', 'gang:tow'], place, at, level: ROADBLOCK_NIGHT,
  goal: 'Wrecks across the road again, and the dead asleep between them. Make a lane without waking them all.',
});

const dhaba = (place: string, at: Place, time?: TimeOfDay): CampaignNode => ({
  kind: 'scene', place, at,
  scene: {
    bg: 'road', time,
    lines: [
      { who: 'narrator', text: `A highway dhaba near ${place}. The lights still run on a generator. Nobody is inside.` },
      { who: 'tanvi', text: 'The chai is still warm in the pot. They left in a hurry.', beat: 'chai' },
      { who: 'lara', text: 'Papa, can Sheru have the biscuits? He is so hungry.', beat: 'biscuits' },
      { who: 'raj', text: 'Ten minutes. Eat something. Then we drive.' },
      { who: 'tanvi', text: 'There is a drum of diesel behind the kitchen.', beat: 'drum' },
    ],
    choice: {
      prompt: 'What about the diesel?',
      options: [
        { label: 'Fill the tank from the drum', fuel: 0.3, flag: 'diesel', reply: [{ who: 'tanvi', text: 'Full enough to reach the next town.' }] },
        {
          label: 'Leave it for the next family', kind: true, flag: 'note',
          reply: [{ who: 'lara', text: 'I wrote them a note: “Head for the camp. Good luck. Lara and Sheru.”' }],
        },
      ],
    },
  },
});

const lastNight = (place: string, at: Place): CampaignNode => ({
  kind: 'scene', place, at,
  scene: {
    bg: 'ride', time: 'night',
    lines: [
      { who: 'narrator', text: `Past ${place}, deep in the night.`, beat: 'highway' },
      { who: 'narrator', text: 'Lara is asleep with her head on Sheru.', beat: 'dozing' },
      { who: 'tanvi', text: 'Raj, you have not slept in two days.' },
      { who: 'raj', text: 'After the gate. I will sleep for a week after the gate.' },
      { who: 'tanvi', text: 'That short cut took the paint off both sides, Raj.', if: 'shortcut' },
      { who: 'raj', text: 'And bought us an hour. We will need it.', if: 'shortcut' },
      { who: 'tanvi', text: 'The long way was the right way. Look how many of them are out tonight.', if: 'highway' },
      { who: 'narrator', text: 'A car behind them flashes its lights, twice, and pulls out to overtake.', if: 'note', beat: 'flash' },
      { who: 'narrator', text: 'Taped inside its windscreen is a sheet of paper in a child’s handwriting.', if: 'note', beat: 'taped' },
      { who: 'narrator', text: 'Lara wakes up and presses her face to the glass.', if: 'note', beat: 'pressed' },
      { who: 'lara', text: 'Papa, that is my note! They found the diesel!', if: 'note', mood: 'warm', beat: 'glass' },
      { who: 'sheru', text: 'Grrr… WOOF! WOOF!', beat: 'growl' },
      { who: 'tanvi', text: 'Headlights on the road… no. Those are eyes. A whole crowd of them. Drive!', mood: 'tense', beat: 'eyes' },
    ],
  },
});

export const CAMPS: Record<CampId, Camp> = {
  north: {
    id: 'north',
    name: 'Camp Tapi',
    near: 'near Jalgaon',
    at: [75.56, 21.0],
    blurb: 'North-east over Kasara Ghat and through Nashik, to an army camp on the Tapi river.',
    traits: 'Shortest road · Most zombies',
    nodes: [
      { kind: 'drive', place: 'Sion to Thane', at: [72.97, 19.2], km: 28, theme: 'city', time: 'night', danger: 0.7 },
      sheru('Thane', [72.97, 19.2], 'Anand Nagar'),
      ...hospital('Thane', [72.98, 19.21]),
      { kind: 'drive', since: 9, place: 'Thane to Bhiwandi', at: [73.06, 19.3], km: 15, theme: 'city', time: 'night', danger: 0.65 },
      survivor(undefined, 'Bhiwandi', [73.06, 19.3], 'godown', 'Anwar', 'anwar', [
        'Bhai! Stop! My truck tyre is gone and they are coming out of the godowns!',
        'How many of you?',
        'Just me. I have driven this highway for twenty years. I know every short cut to Nashik.',
      ], 'Squeeze in, Anwar. Mind the dog.', 'Shukriya. I can fix the tyre with this. Go, go!', 'Papa… he is still waving at us.'),
      roadblock('Bhiwandi bypass', [73.1, 19.32]),
      { kind: 'drive', place: 'Bhiwandi to Shahapur', at: [73.33, 19.45], km: 45, theme: 'highway', time: 'dawn', danger: 0.45 },
      gangAtPump('Shahapur fuel pump', AT_SHAHAPUR),
      { kind: 'foot', skipIf: ['gang:paid'], place: 'Shahapur fuel pump', at: [73.33, 19.45], level: PUMP, goal: 'The pumps have no power. Get two cans filled and back to the SUV.' },
      {
        kind: 'scene', chapter: [3, 'Kasara Ghat'], place: 'Kasara', at: [73.48, 19.64],
        scene: {
          bg: 'radio',
          lines: [
            { who: 'kavita', text: 'Driver, Kasara Ghat is under fog and the railings are down in places. Go slow on the bends.' },
            { who: 'tanvi', text: 'Fog is good. They cannot see us either.' },
          ],
        },
      },
      ...KASARA_TEMPLE,
      { kind: 'drive', place: 'Kasara Ghat', at: [73.56, 19.7], km: 32, theme: 'ghat', time: 'day', danger: 0.5 },
      inhalerScene('Igatpuri', [73.56, 19.7]),
      ...IGATPURI_FALLS,
      { kind: 'drive', since: 9, place: 'Igatpuri to the tunnel', at: [73.62, 19.75], km: 15, theme: 'ghat', time: 'day', danger: 0.5 },
      ...IGATPURI_TUNNEL,
      ...VAITARNA_DAM,
      { kind: 'drive', place: 'Ghoti to Nashik', at: [73.79, 20.0], km: 45, theme: 'highway', time: 'day', danger: 0.55 },
      garageScene('Nashik', [73.79, 20.0]),
      { kind: 'garage', place: 'Nashik', at: [73.79, 20.0] },
      { kind: 'drive', chapter: [4, 'Supplies'], place: 'Nashik to Chandwad', at: [74.25, 20.33], km: 65, theme: 'highway', time: 'day', danger: 0.55 },
      dhaba('Chandwad', [74.25, 20.33]),
      { kind: 'drive', place: 'Chandwad to Malegaon', at: [74.53, 20.55], km: 40, theme: 'highway', time: 'day', danger: 0.6 },
      { kind: 'foot', place: 'Malegaon supermarket', at: [74.53, 20.55], level: MALL_CLUE, goal: 'Find Lara’s inhaler and a can of fuel. Look out for anything about the ship.' },
      survivor(undefined, 'Malegaon', [74.53, 20.55], 'clinic', 'Dr Meera', 'meera', [
        'Please! I am a doctor. I was on duty when the first ones came in from the docks. My two nursing students are with me. We ran out of fuel.',
        'Where are you headed?',
        'Camp Tapi. They will need doctors there more than anywhere.',
      ], 'A doctor. Lara, you sit on my lap. Everyone in.', 'Thank you. We will walk to the next town and find a car.', 'Mumma, what if I need a doctor?'),
      ...GIRNA_RIVER,
      { kind: 'drive', place: 'Malegaon to Dhule', at: [74.77, 20.9], km: 50, theme: 'highway', time: 'dusk', danger: 0.65 },
      silence('Dhule', [74.77, 20.9]),
      gangAtRoadblock('Dhule flyover', [74.8, 20.92]),
      nightBlock('Dhule flyover', [74.8, 20.92]),
      { kind: 'drive', place: 'Dhule to Parola', at: [75.12, 20.88], km: 45, theme: 'highway', time: 'night', danger: 0.8 },
      ...PAROLA_FARM,
      { kind: 'drive', since: 9, place: 'Parola to Erandol', at: [75.33, 20.92], km: 40, theme: 'highway', time: 'night', danger: 0.7 },
      lastNight('Erandol', [75.33, 20.92]),
      { kind: 'drive', place: 'Erandol to Jalgaon', at: [75.56, 21.0], km: 55, theme: 'highway', time: 'night', danger: 0.9 },
      ...finale('Camp Tapi', 'Camp Tapi', [75.56, 21.0]),
    ],
  },
  south: {
    id: 'south',
    name: 'Camp Ghataprabha',
    near: 'near Belagavi',
    at: [74.5, 15.85],
    blurb: 'South-east up Bhor Ghat, past Pune and Satara, to a hill camp across the Karnataka border.',
    traits: 'Middle road · Two ghats',
    nodes: retell('south', [
      { kind: 'drive', place: 'Sion to Vashi', at: [73.0, 19.07], km: 25, theme: 'city', time: 'night', danger: 0.65 },
      sheru('Vashi', [73.0, 19.07], 'Vashi'),
      ...hospital('Vashi', [73.0, 19.08], true),
      { kind: 'drive', since: 9, place: 'Vashi to Panvel', at: [73.11, 18.99], km: 20, theme: 'city', time: 'night', danger: 0.65 },
      survivor(undefined, 'Panvel', [73.11, 18.99], 'flyover', 'Mr Pinto', 'pinto', [
        'Our car died on the flyover! My wife and son are inside. Please, sir!',
        'How far were you going?',
        'Anywhere but here. I was a mechanic in the Navy. I can help.',
      ], 'Another mechanic. Fine, but I am the boss of this SUV.', 'God bless you. We will try to start the car again.', 'Their boy was crying, Papa.'),
      roadblock('Panvel toll plaza', [73.15, 18.95]),
      { kind: 'drive', place: 'Panvel to Khalapur', at: [73.28, 18.83], km: 30, theme: 'highway', time: 'dawn', danger: 0.4 },
      gangAtPump('Khalapur fuel pump', AT_KHALAPUR),
      { kind: 'foot', skipIf: ['gang:paid'], place: 'Khalapur fuel pump', at: [73.28, 18.83], level: PUMP, goal: 'The pumps have no power. Get two cans filled and back to the SUV.' },
      {
        kind: 'scene', chapter: [3, 'Bhor Ghat'], place: 'Khopoli', at: [73.34, 18.79],
        scene: {
          bg: 'radio',
          lines: [
            { who: 'kavita', text: 'Driver, the expressway tunnels are blocked. Take the old Bhor Ghat road through Khandala. Heavy fog.' },
            { who: 'raj', text: 'The old ghat. My father drove trucks up here.' },
            { who: 'tanvi', text: 'Then drive like your father. Slowly.' },
          ],
        },
      },
      { kind: 'drive', place: 'Bhor Ghat, Khandala', at: [73.37, 18.76], km: 25, theme: 'ghat', time: 'day', danger: 0.45 },
      ...KHANDALA_FALLS,
      inhalerScene('Lonavala', [73.4, 18.75]),
      garageScene('Lonavala', [73.4, 18.75]),
      { kind: 'garage', place: 'Lonavala', at: [73.4, 18.75] },
      ...TIGER_POINT,
      { kind: 'drive', since: 9, place: 'Lonavala to Kamshet', at: [73.55, 18.76], km: 15, theme: 'highway', time: 'day', danger: 0.5 },
      ...KAMSHET_TUNNEL,
      { kind: 'drive', chapter: [4, 'Supplies'], place: 'Kamshet to Pune', at: [73.86, 18.52], km: 65, theme: 'city', time: 'day', danger: 0.6 },
      { kind: 'foot', place: 'Pune supermarket', at: [73.86, 18.52], level: MALL_CLUE, goal: 'Find Lara’s inhaler and a can of fuel. Look out for anything about the ship.' },
      survivor(undefined, 'Pune', [73.86, 18.52], 'bridge', 'Sergeant Bhosale', 'bhosale', [
        'Civilian vehicle, halt! …Sorry. Habit. My unit is gone. I am the only one left.',
        'We are going to Camp Ghataprabha.',
        'I know it. I can get you past the army checkposts.',
      ], 'A soldier with a rifle. Yes. Get in.', 'Keep it. Go. I will hold this bridge for the next family.', 'Papa, he looked so tired.'),
      { kind: 'drive', place: 'Katraj and Khambatki Ghats', at: [73.98, 18.07], km: 45, theme: 'ghat', time: 'dusk', danger: 0.55 },
      ...KHAMBATKI_TEMPLE,
      dhaba('Shirwal', [73.98, 18.07]),
      { kind: 'drive', place: 'Shirwal to Satara', at: [74.0, 17.68], km: 50, theme: 'highway', time: 'dusk', danger: 0.6 },
      silence('Satara', [74.0, 17.68]),
      ...RATHOD_HOUSE,
      { kind: 'drive', since: 9, place: 'Satara to Karad', at: [74.18, 17.29], km: 55, theme: 'highway', time: 'night', danger: 0.75 },
      gangAtRoadblock('Karad bridge', [74.18, 17.29]),
      nightBlock('Karad bridge', [74.18, 17.29]),
      ...KARAD_RIVER,
      { kind: 'drive', place: 'Karad to Kolhapur', at: [74.24, 16.7], km: 120, theme: 'highway', time: 'night', danger: 0.8 },
      ...KOLHAPUR_HALL,
      { kind: 'drive', since: 9, place: 'Kolhapur to Kagal', at: [74.31, 16.58], km: 20, theme: 'highway', time: 'night', danger: 0.75 },
      lastNight('Kagal', [74.31, 16.58]),
      { kind: 'drive', place: 'Kagal to Belagavi', at: [74.5, 15.85], km: 105, theme: 'highway', time: 'night', danger: 0.9 },
      ...finale('Camp Ghataprabha', 'Camp Ghataprabha', [74.5, 15.85]),
    ]),
  },
  coast: {
    id: 'coast',
    name: 'Naval Camp Kali',
    near: 'near Karwar',
    at: [74.12, 14.81],
    blurb: 'Down the Konkan coast, over Kashedi Ghat and past Goa, to a naval camp by the sea.',
    traits: 'Longest road · Fewer zombies · More fuel',
    nodes: retell('coast', [
      { kind: 'drive', place: 'Sion to Vashi', at: [73.0, 19.07], km: 25, theme: 'city', time: 'night', danger: 0.6 },
      sheru('Vashi', [73.0, 19.07], 'Vashi'),
      ...hospital('Vashi', [73.0, 19.08]),
      { kind: 'drive', since: 9, place: 'Vashi to Pen', at: [73.09, 18.74], km: 45, theme: 'highway', time: 'night', danger: 0.55 },
      survivor(undefined, 'Pen', [73.09, 18.74], 'jetty', 'Ganpat the fisherman', 'ganpat', [
        'Arre, wait! The boats are gone, the village is gone. Take an old man south?',
        'You know the coast?',
        'Every beach and every creek from here to Goa.',
      ], 'Sit in the front, Ganpat kaka. Show us the way.', 'This will get me a boat ride. Go safe, beta.', 'He gave Sheru a biscuit.'),
      roadblock('Pen market', [73.09, 18.74]),
      { kind: 'drive', place: 'Pen to Mahad', at: [73.42, 18.08], km: 120, theme: 'highway', time: 'dawn', danger: 0.35 },
      gangAtPump('Mahad fuel pump', AT_MAHAD),
      { kind: 'foot', skipIf: ['gang:paid'], place: 'Mahad fuel pump', at: [73.42, 18.08], level: PUMP, goal: 'The pumps have no power. Get two cans filled and back to the SUV.' },
      {
        kind: 'scene', chapter: [3, 'Kashedi Ghat'], place: 'Poladpur', at: [73.47, 17.98],
        scene: {
          bg: 'radio',
          lines: [
            { who: 'kavita', text: 'Driver, Kashedi Ghat is the only road south. It is narrow and the fog is thick. Do not stop.' },
            { who: 'lara', text: 'The hill goes right up into the clouds, Papa!' },
          ],
        },
      },
      { kind: 'drive', place: 'Kashedi Ghat', at: [73.4, 17.85], km: 30, theme: 'ghat', time: 'day', danger: 0.4 },
      ...KASHEDI_TEMPLE,
      inhalerScene('Khed', [73.4, 17.72]),
      { kind: 'drive', place: 'Khed to Chiplun', at: [73.52, 17.53], km: 25, theme: 'highway', time: 'day', danger: 0.45 },
      garageScene('Chiplun', [73.52, 17.53]),
      { kind: 'garage', place: 'Chiplun', at: [73.52, 17.53] },
      { kind: 'drive', since: 9, place: 'Chiplun to Ukshi', at: [73.42, 17.13], km: 40, theme: 'highway', time: 'day', danger: 0.5 },
      ...NIGHT_MAIL,
      { kind: 'drive', chapter: [4, 'Supplies'], place: 'Ukshi to Ratnagiri', at: [73.3, 16.99], km: 90, theme: 'coast', time: 'day', danger: 0.45 },
      ...GANPATIPULE_SHORE,
      { kind: 'foot', place: 'Ratnagiri supermarket', at: [73.3, 16.99], level: MALL_CLUE, goal: 'Find Lara’s inhaler and a can of fuel. Look out for anything about the ship.' },
      survivor(undefined, 'Ratnagiri', [73.3, 16.99], 'church', 'Sister Agnes', 'agnes', [
        'Please. I have three children from the school with me. We have been hiding in the church.',
        'There is not much room.',
        'They are small. They can sit on laps.',
      ], 'Then we make room. Children in the back.', 'Thank you, my son. We will wait for the next car.', 'Papa, they were so small…'),
      { kind: 'drive', place: 'Ratnagiri to Rajapur', at: [73.52, 16.65], km: 60, theme: 'coast', time: 'day', danger: 0.5 },
      ...JAITAPUR_LIGHTHOUSE,
      ...JAITAPUR_LAMP,
      dhaba('Rajapur', [73.52, 16.65], 'dusk'),
      { kind: 'drive', place: 'Rajapur to Sawantwadi', at: [73.82, 15.9], km: 70, theme: 'coast', time: 'dusk', danger: 0.55 },
      silence('Sawantwadi', [73.82, 15.9]),
      gangAtRoadblock('Goa border check post', [73.85, 15.75]),
      nightBlock('Goa border check post', [73.85, 15.75]),
      { kind: 'drive', place: 'Sawantwadi to Siolim', at: [73.77, 15.62], km: 45, theme: 'coast', time: 'night', danger: 0.7 },
      ...SIOLIM_VILLA,
      { kind: 'drive', since: 9, place: 'Siolim to Margao', at: [73.96, 15.28], km: 35, theme: 'coast', time: 'night', danger: 0.65 },
      lastNight('Margao', [73.96, 15.28]),
      { kind: 'drive', place: 'Margao to Karwar', at: [74.12, 14.81], km: 90, theme: 'coast', time: 'night', danger: 0.8 },
      ...finale('Naval Camp Kali', 'Naval Camp Kali', [74.12, 14.81]),
    ]),
  },
};

/**
 * Story kilometres per road. The places are real, but the drive is kept to about 300 km so the
 * story stays tight: the shortest road is a little less, the coast road the full 300.
 */
export const ROUTE_KM: Record<CampId, number> = { north: 260, south: 280, coast: 300 };

/** The drives that take the family along the road to the camp, without the one out from it. */
export function roadDrives(nodes: readonly CampaignNode[]): DriveNode[] {
  return nodes.filter((n): n is DriveNode => n.kind === 'drive' && !n.alone);
}

/** Scales each road's legs to its ROUTE_KM, rounded to 5 km, keeping their proportions. */
function fitRoute(camp: Camp, total: number): void {
  const drives = roadDrives(camp.nodes);
  const raw = drives.reduce((s, n) => s + n.km, 0);
  let left = total;
  drives.forEach((n, i) => {
    n.km = i === drives.length - 1 ? left : Math.max(10, Math.round((n.km * total) / raw / 5) * 5);
    left -= n.km;
  });
}
for (const id of Object.keys(ROUTE_KM) as CampId[]) fitRoute(CAMPS[id], ROUTE_KM[id]);

export const CAMP_ORDER: CampId[] = ['north', 'south', 'coast'];

export function isCampId(x: unknown): x is CampId {
  return x === 'north' || x === 'south' || x === 'coast';
}

/** All nodes in play order: the shared opening, then the chosen camp's road. */
export function campaignNodes(camp: CampId | null): CampaignNode[] {
  return camp ? [...PROLOGUE, ...CAMPS[camp].nodes] : PROLOGUE;
}

export const PROLOGUE_LENGTH = PROLOGUE.length;

/**
 * Where an older save's place in the story is now: the nodes added after the version it was made in
 * (marked `since`) are left out of the old count, so it lands on the same node it was at. A save past
 * the end of the old list keeps its distance from the end.
 */
export function migrateNode(camp: CampId | null, oldIndex: number, from = 7): number {
  const list = campaignNodes(camp);
  const old = list.filter((n) => (n.since ?? 0) <= from);
  const i = Math.max(0, Math.floor(oldIndex));
  if (i >= old.length) return list.length + (i - old.length);
  return list.indexOf(old[i]!);
}

/** Game metres driven for a leg of `km` story kilometres. */
/**
 * How long a drive is in game metres. The map's km are the story's; on the road every drive
 * lasts about 1.5 to 2 minutes, so nothing outstays its welcome.
 */
export function legMetres(km: number): number {
  return Math.round(Math.min(2000, Math.max(1200, 1100 + km * 8)));
}

/** Drives this long get a checkpoint halfway: a crash after it restarts from there. */
export const CHECKPOINT_MIN = 1500;

/** Total road kilometres to the camp. */
export function routeKm(camp: CampId): number {
  return roadDrives(CAMPS[camp].nodes).reduce((s, n) => s + n.km, 0);
}

/** Kilometres already covered before node `index` (in campaignNodes order). */
export function kmDone(camp: CampId, index: number): number {
  return roadDrives(campaignNodes(camp).slice(0, Math.max(0, index))).reduce((s, n) => s + n.km, 0);
}

/** The chapter a node belongs to: the last chapter header at or before it. */
export function chapterAt(camp: CampId | null, index: number): [number, string] {
  const nodes = campaignNodes(camp);
  let ch: [number, string] = [1, 'Siren Night'];
  for (let i = 0; i <= Math.min(index, nodes.length - 1); i++) if (nodes[i]!.chapter) ch = nodes[i]!.chapter!;
  return ch;
}

export interface Ending {
  title: string;
  /** At the gate, as it opens. */
  gate: Line[];
  /** The final night in the camp, after the side quests. */
  lines: Line[];
}

/** "A", "A and B", "A, B and C". */
function names(list: string[]): string {
  return list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

/**
 * Two endings, picked by the survivors Raj brought along: everyone runs in together, or the gate
 * closes behind the family. The gate half plays as it opens; the final night plays after the camp,
 * shaped by the side quests done there and the Camp Trust they earned.
 */
export function ending(helpers: number, kindness: number, camp: CampId, crew: string[] = [], quests: readonly string[] = [], trust = 0): Ending {
  const name = CAMPS[camp].name;
  const did = (q: string): boolean => quests.includes(q);
  const crewLine: Line[] = crew.length
    ? [{ who: 'narrator', text: `${names(crew)} ${crew.length > 1 ? 'have bunks in the same tent' : 'has a bunk near the gate'} now. ${crew[0]} has been helping in the camp kitchen since the first morning.`, beat: 'homeKitchen' }]
    : [];
  // The family who found Lara's note: met at the fence in a quest, or arriving on their own.
  const noteLine: Line[] = did('note')
    ? [{ who: 'narrator', text: 'The family who found Lara’s note have a tent two rows down. Their boys follow Sheru everywhere.', if: 'note', beat: 'homeNote' }]
    : [{ who: 'narrator', text: 'The family who found Lara’s note got here a day later. It is still on the windscreen of their car. Their boys follow Sheru everywhere.', if: 'note', beat: 'homeNote' }];
  // The people met on the road: what became of each, by what Raj did. Lines carry their own flags.
  const fates: Line[] = [
    { who: 'narrator', text: 'On the third evening, a truck rolls in on a patched tyre, and Anwar jumps down from it. “Bhai! I told you I knew the short cuts!”', if: 'gave:anwar', beat: 'homeAnwar', mood: 'warm' },
    { who: 'narrator', text: 'Nobody at the camp has seen a truck driver called Anwar. Raj asks every new arrival.', if: 'left:anwar', beat: 'homeAsks', mood: 'sad' },
    { who: 'narrator', text: 'Dr Meera and her two students walked in on the fifth day, dusty to the knees. The medical tent has three more pairs of hands.', if: 'gave:meera', beat: 'homeMeera', mood: 'warm' },
    { who: 'narrator', text: 'When Lara coughs at night, Tanvi stands by the fire and thinks of the doctor they drove past in Malegaon.', if: 'left:meera', beat: 'homeAwake', mood: 'sad' },
    { who: 'narrator', text: 'The Pintos came in on the fourth day. Mr Pinto had rebuilt the car with his own hands, and he and Tanvi have not stopped talking about it since.', if: 'gave:pinto', beat: 'homePinto', mood: 'warm' },
    { who: 'narrator', text: 'Raj still sees the Pintos’ boy crying in the back of a dead car on the flyover.', if: 'left:pinto', beat: 'homeWire', mood: 'sad' },
    { who: 'narrator', text: 'A convoy from Pune comes in late, and a tired sergeant gets down at the gate. Bhosale held his bridge.', if: 'gave:bhosale', beat: 'homeBhosale', mood: 'warm' },
    { who: 'narrator', text: 'Nobody holds the Pune bridge any more. The convoys stop coming that way.', if: 'left:bhosale', beat: 'homeAsks', mood: 'sad' },
    { who: 'narrator', text: 'Ganpat kaka sailed all the way from Pen. He walks up from the naval jetty, grinning, with fish for the whole mess.', if: 'gave:ganpat', beat: 'homeGanpat', mood: 'warm' },
    { who: 'narrator', text: 'Lara asks about the old fisherman from Pen. Nobody has an answer for her.', if: 'left:ganpat', beat: 'homeLara', mood: 'sad' },
    { who: 'narrator', text: 'Sister Agnes and her three children came in the back of a truck on the fourth day. The smallest one goes everywhere with Sheru.', if: 'gave:agnes', beat: 'homeAgnes', mood: 'warm' },
    { who: 'narrator', text: 'Raj looks for three small children in school uniform in every truck that comes in. They never come.', if: 'left:agnes', beat: 'homeAsks', mood: 'sad' },
    { who: 'narrator', text: 'Vikram Kale brought eleven people and a tanker of diesel in with him. He and his men run the fuel depot. Nobody asked them to.', if: 'gang:camp', beat: 'homeKale', mood: 'warm' },
    { who: 'narrator', text: 'Sakharam and his boatmen walk in from the river one evening. Every man of them knows Raj’s name.', if: 'boat:gave', beat: 'homeBoatmen', mood: 'warm' },
    { who: 'narrator', text: 'Imran limps in at the gate with his brother beside him. He made it to the wedding. Half of it, he says.', if: 'saved:imran', beat: 'homeImran', mood: 'warm' },
    { who: 'narrator', text: 'Sana came in on her father’s milk van. She runs the camp store now, and gives nobody credit except Lara.', if: 'saved:sana', beat: 'homeSana', mood: 'warm' },
    { who: 'narrator', text: 'Every evening somebody blows a whistle for supper: three short, three long. Priya won’t let anyone else do it.', if: 'saved:priya', beat: 'homePriya', mood: 'warm' },
    { who: 'narrator', text: 'Shalini and her girls got here first, by sea. They have saved Lara a shell.', if: 'boat:camp', beat: 'homeGirls', mood: 'warm' },
    ...DARK_FATES,
    ...HIGH_FATES,
  ];
  const night: Line[] = [
    { who: 'narrator', text: `The evening after, at ${name}. The fence lights hum${did('lights') ? ', every one of them burning' : ''}.` },
    ...(trust >= TRUST_HIGH
      ? [{ who: 'narrator' as const, text: 'Half the camp comes to sit by the family’s fire. People Raj helped bring chai, a blanket, biscuits for Sheru.', beat: 'homeFire' as const }]
      : []),
    { who: 'lara', text: 'Sheru shines a little when he dreams, Papa. Only when nobody is looking. I looked.', if: 'wolf', mood: 'warm', beat: 'homeDreams' },
    ...(did('chotu') ? [{ who: 'lara' as const, text: 'Chotu taught me to bowl, Papa. I got him out twice.', mood: 'warm' as const }] : []),
    ...(did('tower') ? [{ who: 'narrator' as const, text: 'On the relay tower the beacon turns. All down the valley, one by one, small lights answer it.', mood: 'warm' as const, beat: 'homeTower' as const }] : []),
    ...(did('medicine') ? [{ who: 'tanvi' as const, text: 'Dr Farah says Lara’s chest is the clearest it has been in a year.', mood: 'warm' as const }] : []),
  ];
  // Part 2's thread: another ship, if Raj brought back anything about the first one.
  const shipLines: Line[] = [
    { who: 'survivor', name: 'Major Kavita', text: 'Raj. Command answered about your papers. The company that chartered the Nerina has a second ship.', if: 'clue:manifest|clue:waybill|clue:notes|clue:log|clue:kale', mood: 'tense' },
    { who: 'survivor', name: 'Major Kavita', text: 'The coast guard saw her this morning, heading north. Same colours. Same cold boxes on deck.', if: 'clue:manifest|clue:waybill|clue:notes|clue:log|clue:kale', mood: 'tense' },
  ];
  const offer: Line[] = did('signal')
    ? [
        { who: 'survivor', name: 'Major Kavita', text: 'Joseph played me the message again. Another camp, north, past the mountains. They have a way through.' },
        { who: 'survivor', name: 'Major Kavita', text: 'I need someone to drive there and come back. Someone who does not leave people behind.' },
      ]
    : [{ who: 'survivor', name: 'Major Kavita', text: 'There are more families out on that road. I need drivers who do not leave people behind. Interested?' }];
  const ready: Line[] = did('road')
    ? [{ who: 'raj', text: 'The car is ready. Tanvi made sure of that. We go together, all of us.' }]
    : [{ who: 'raj', text: 'Give me a full tank and a map.' }];
  if (helpers >= 2) {
    return {
      title: 'Ending: Everyone Gets In',
      gate: [
        { who: 'narrator', text: 'The floodlights burst on. The gate grinds open, and everyone who rode in the SUV runs through it together.' },
        { who: 'survivor', name: 'Major Kavita', text: `Raj. You did not just save your family. You brought people who will keep ${name} alive.` },
        { who: 'tanvi', text: 'We made it. All of us.', act: 'hug' },
        { who: 'lara', text: 'Sheru too!', act: 'hug' },
      ],
      lines: [
        ...crewLine,
        ...noteLine,
        ...fates,
        ...night,
        ...shipLines,
        ...offer,
        ...ready,
        { who: 'narrator', text: 'Three weeks later, long before it is light, a battered SUV stands packed. Raj has the keys. Tanvi has the map. Sheru has the window.', beat: 'homePacked' },
      ],
    };
  }
  return {
    title: 'Ending: The Gate Closes',
    gate: [
      { who: 'narrator', text: `The floodlights burst on. The gate opens just wide enough for the SUV, and slams shut behind it.` },
      { who: 'survivor', name: 'Major Kavita', text: `Welcome to ${name}. You are safe now. All three of you.` },
      { who: 'lara', text: 'And Sheru.' },
      { who: 'raj', text: 'Safe…' },
    ],
    lines: [
      ...fates,
      ...night,
      ...shipLines,
      {
        who: 'narrator',
        text: kindness > 0
          ? 'That night Raj stands at the fence, thinking of the people he helped and the ones he could not bring. Maybe next time.'
          : 'That night Raj stands at the fence, looking at the dark road. He thinks of every car he did not stop for.',
        beat: 'homeWire',
      },
      ...(crew.length ? [{ who: 'narrator' as const, text: `The doctors let ${names(crew)} in by the side gate that first night. Raj keeps the radio on, every night, for the ones still out there.`, beat: 'homeRadio' as const }] : []),
      ...noteLine,
      ...(did('signal') ? offer : []),
      { who: 'narrator', text: 'A month later, Lara pins a drawing to the camp board: the city, the ghats, the long road, and a small dog in the back seat.', beat: 'homeLara' },
    ],
  };
}
