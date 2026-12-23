import type { FootLevel } from '../systems/foot';
import { CHOTU_JOB, FENCE_JOB, LIGHTS_JOB, MEDICINE_JOB, NOTE_JOB, ROAD_JOB, SIGNAL_JOB, SUPPER_JOB, WATER_JOB } from './footMissions';
import type { Line, SceneBg } from './campaign';

/**
 * The camp after the gate: a notice board of side quests where Raj helps the people inside. Each
 * quest is a short scene, an on-foot job and a payoff scene. Quests earn Camp Trust and scrap; two
 * of them must be done before the final night. Pure data, so it can be unit tested.
 */

export type QuestId = 'lights' | 'medicine' | 'chotu' | 'fence' | 'water' | 'signal' | 'tower' | 'supper' | 'note' | 'road';

export interface Quest {
  id: QuestId;
  title: string;
  /** Who asks, shown on the board. */
  giver: string;
  /** One line on the board. */
  blurb: string;
  /** Must be done before the final night. */
  required?: boolean;
  /** Shows only if this story flag is set (Lara's note on the road). */
  needsFlag?: string;
  /** Opens only once this quest is done. */
  after?: QuestId;
  trust: number;
  scrap: number;
  bg: SceneBg;
  intro: Line[];
  /** The job on foot. The relay tower has none: it is climbed (systems/climb.ts). */
  level?: FootLevel;
  /** Objective shown before and during the job. */
  goal: string;
  /** HUD counter label. */
  label: string;
  /** Flashed when the job is done and Raj should head back. */
  doneFlash: string;
  /** Title on the results card. */
  doneTitle: string;
  outro: Line[];
}

const W = 28;
const D = 34;

export function questsFor(campName: string): Quest[] {
  return [
    {
      id: 'lights', title: 'Lights On', giver: 'Havaldar More, camp engineer', required: true, trust: 2, scrap: 20, bg: 'camp',
      blurb: 'The generator runs, but the fence lights are dark. It needs fuel from the motor pool.',
      intro: [
        { who: 'survivor', name: 'Havaldar More', text: 'Your wife got the generator going. Now it is thirsty, and the fence lights are still dark.' },
        { who: 'survivor', name: 'Havaldar More', text: 'Two full cans are in the motor pool, at the back. And three breakers along the fence. Some of the dead got in by the river side before we shut it.' },
        { who: 'raj', text: 'Cans, then breakers. Keep the generator warm.' },
      ],
      level: {
        layout: 'camp', width: W, depth: D, goal: 0, supplies: [], zombies: {}, crates: 5, people: 3, ...LIGHTS_JOB,
      },
      goal: 'Fuel the generator and get the fence lights burning.',
      label: 'Fuel cans', doneFlash: 'The fence is lit! Back to the generator', doneTitle: 'The fence lights blaze on!',
      outro: [
        { who: 'narrator', text: 'The searchlights snap on one by one along the fence. For the first time, the camp sees what is waiting outside.' },
        { who: 'survivor', name: 'Havaldar More', text: 'Thousands. Out to the tree line. God help us.' },
        { who: 'raj', text: 'They can see us too, now. Good. Let them look at a fence that is lit.', mood: 'tense' },
      ],
    },
    {
      id: 'fence', title: 'Hold the North Fence', giver: 'Major Kavita', required: true, after: 'lights', trust: 3, scrap: 30, bg: 'camp',
      blurb: 'The lights drew them in. A fence section is buckling, and the night shift is short of hands.',
      intro: [
        { who: 'survivor', name: 'Major Kavita', text: `So you are the taxi driver from the radio. Welcome to ${campName}. You look worse than you sounded.` },
        { who: 'survivor', name: 'Major Kavita', text: 'The lights brought them to the north fence. A whole section is leaning. I need people who can swing and keep swinging.' },
        { who: 'raj', text: 'Show me where.' },
        { who: 'tanvi', text: 'Raj. Come back to us.', mood: 'sad' },
      ],
      level: {
        layout: 'gates', width: W, depth: 32, goal: 0, supplies: [], zombies: { walker: 4, runner: 1 }, crates: 4, ...FENCE_JOB,
      },
      goal: 'Hold the north fence until it can stand by itself.',
      label: 'Held back', doneFlash: 'The fence holds! Fall back to the gate', doneTitle: 'The north fence holds',
      outro: [
        { who: 'narrator', text: 'By two in the morning the fence is straight again, and the soldiers are passing Raj their water.' },
        { who: 'survivor', name: 'Major Kavita', text: 'You did not run. Most people run. You are one of us now, Raj.' },
        { who: 'raj', text: 'I just want my daughter to sleep tonight.', mood: 'warm' },
      ],
    },
    {
      id: 'medicine', title: 'Medicine Run', giver: 'Dr. Farah, medical tent', trust: 2, scrap: 25, bg: 'camp',
      blurb: 'The medical tent is out of inhalers and antibiotics. There is a chemist in the market up the road.',
      intro: [
        { who: 'survivor', name: 'Dr. Farah', text: 'Your daughter has asthma. So do eleven other children here, and I have four inhalers left.' },
        { who: 'survivor', name: 'Dr. Farah', text: 'The chemist in the market up the road was never looted. It is crawling with them, but it is full.' },
        { who: 'raj', text: 'Write me a list. I will bring all of it.' },
      ],
      level: {
        layout: 'mall', width: 24, depth: 34, goal: 3, supplies: ['inhaler', 'inhaler', 'inhaler', 'inhaler'], zombies: { walker: 2 }, crates: 9,
        supplyNames: { inhaler: 'Box of medicine!' }, ...MEDICINE_JOB,
      },
      goal: 'Bring back everything on Dr. Farah’s list. Quietly.',
      label: 'Medicine', doneFlash: 'Enough medicine! Back to the door', doneTitle: 'Back with the medicine',
      outro: [
        { who: 'survivor', name: 'Dr. Farah', text: 'Inhalers, antibiotics, insulin. This is months, Raj. Months.' },
        { who: 'lara', text: 'Papa, Dr. Farah says I can help her count the boxes.', mood: 'warm' },
        { who: 'tanvi', text: 'Go on, beta. Count carefully.' },
      ],
    },
    {
      id: 'chotu', title: 'Where Is Chotu?', giver: 'Sunita, a worried mother', trust: 2, scrap: 10, bg: 'camp',
      blurb: 'A six-year-old has been missing since the fence lights came on. Sheru has his scent.',
      intro: [
        { who: 'survivor', name: 'Sunita', text: 'My son, Chotu. He ran when the lights came on and the noise started. Nobody has seen him for an hour.' },
        { who: 'lara', text: 'Sheru can find anybody. He found me when I hid in the dhobi’s cupboard.' },
        { who: 'sheru', text: 'Woof!' },
        { who: 'raj', text: 'Give Sheru something of his. We will look in every tent.' },
      ],
      level: {
        layout: 'camp', width: W, depth: D, goal: 1, supplies: ['phone'], zombies: {}, crates: 5, people: 8,
        supplyNames: { phone: 'His slipper! Sheru has the scent' }, ...CHOTU_JOB,
      },
      goal: 'Follow Sheru and find Chotu.',
      label: 'Clues', doneFlash: 'Sheru is barking at the store shed! Back to Sunita', doneTitle: 'Chotu is found',
      outro: [
        { who: 'narrator', text: 'Sunita sees them coming up the lane: Chotu on Raj’s shoulders, and Sheru in front like a band leader.' },
        { who: 'survivor', name: 'Sunita', text: 'Chotu! You naughty, naughty boy. Thank you. Thank you, both of you.' },
        { who: 'lara', text: 'He gave me his cricket ball, Papa. He says Sheru is the best dog in the whole camp.', mood: 'warm' },
      ],
    },
    {
      id: 'water', title: 'Clean Water', giver: 'Bhau, camp cook', trust: 2, scrap: 20, bg: 'camp',
      blurb: 'The water pump at the river intake has stopped. Some of them came in that way.',
      intro: [
        { who: 'survivor', name: 'Bhau', text: 'No water, no dal. The intake pump at the back has stopped, and I am not going there. They came in that way.' },
        { who: 'tanvi', text: 'If it is the valve or the belt, I can fix it. Bring me both.' },
        { who: 'raj', text: 'Clear the intake, bring the parts. Keep the pot warm, Bhau.' },
      ],
      level: {
        layout: 'camp', width: W, depth: D, goal: 2, supplies: ['tools', 'part'], zombies: { walker: 3 }, crates: 6, people: 1, exitBack: true,
        supplyNames: { tools: 'Pump valve!', part: 'Drive belt!' }, ...WATER_JOB,
      },
      goal: 'Get the river pump running again.',
      label: 'Pump parts', doneFlash: 'Both parts! Get them to the intake at the back', doneTitle: 'The pump is running',
      outro: [
        { who: 'narrator', text: 'The pipe coughs, coughs again, and then clean water gushes into the tanks. Half the camp comes running with buckets.' },
        { who: 'survivor', name: 'Bhau', text: 'Tonight everybody eats properly. Raj, you and your family sit at the front.' },
      ],
    },
    {
      id: 'signal', title: 'The Last Signal', giver: 'Joseph, radio operator', after: 'lights', trust: 2, scrap: 15, bg: 'camp',
      blurb: 'The mast lost its antenna in the storm. Joseph keeps hearing half of a voice.',
      intro: [
        { who: 'survivor', name: 'Joseph', text: 'Every night, two in the morning, someone tries to reach us. I only get half a word.' },
        { who: 'survivor', name: 'Joseph', text: 'The storm took the antenna apart. The pieces are all over the camp, and the cable is in the motor pool.' },
        { who: 'raj', text: 'Then let us hear the whole word.' },
      ],
      level: {
        layout: 'camp', width: W, depth: D, goal: 3, supplies: ['part', 'part', 'tools'], zombies: {}, crates: 6, people: 6,
        supplyNames: { part: 'Antenna section!', tools: 'Roll of cable!' }, ...SIGNAL_JOB,
      },
      goal: 'Put the antenna back together, and listen.',
      label: 'Antenna', doneFlash: 'All of it! Back to Joseph', doneTitle: 'The radio crackles',
      outro: [
        { who: 'narrator', text: 'The hiss clears. For the first time, the voice comes through whole.' },
        { who: 'alert', text: '…any camp still holding… we are alive… north, past the mountains… we have a way through… please answer…' },
        { who: 'survivor', name: 'Joseph', text: 'Another camp. Far away, but alive. Somebody has to go and answer that.', mood: 'tense' },
        { who: 'raj', text: 'Not tonight. But somebody will.' },
      ],
    },
    {
      id: 'tower', title: 'The Tall One', giver: 'Joseph, radio operator', after: 'signal', trust: 3, scrap: 30, bg: 'camp',
      blurb: 'The big relay tower behind the camp went dead in the storm. From its top, the whole valley could hear.',
      intro: [
        { who: 'survivor', name: 'Joseph', text: 'My little antenna hears one voice. That tower out there could hear every radio between here and the hills.' },
        { who: 'survivor', name: 'Joseph', text: 'Two relay boxes to restart on the way up, and a dish to turn at the top. Seventy metres. Go now and you will see the sun come up.' },
        { who: 'raj', text: 'And why am I the one going up?' },
        { who: 'survivor', name: 'Joseph', text: 'I have one good knee, my friend. And you never learned to say no.', mood: 'warm' },
      ],
      goal: 'Climb the relay tower and bring it back to life.',
      label: 'Height', doneFlash: 'The whole valley can hear us', doneTitle: 'The tower speaks',
      outro: [
        { who: 'narrator', text: 'By nightfall there are eleven pins on Joseph’s map. A tea garden. A dam house. A school on a hill where everybody made it.' },
        { who: 'survivor', name: 'Joseph', text: 'Eleven, Raj. Yesterday I thought we were the last ones.', mood: 'warm' },
        { who: 'raj', text: 'Tell them to keep a light on. We will come round.' },
      ],
    },
    {
      id: 'supper', title: 'Supper for Everyone', giver: 'Tanvi', trust: 1, scrap: 10, bg: 'camp',
      blurb: 'Tanvi has talked Bhau into a proper meal. She needs rice, dal and firewood.',
      intro: [
        { who: 'tanvi', text: 'Bhau has a pot big enough to bathe in, and nothing to put in it. Rice, dal and firewood, Raj.' },
        { who: 'raj', text: 'You want me to go shopping. In a camp. In the apocalypse.' },
        { who: 'tanvi', text: 'Yes. And do not come back with the wet wood.', mood: 'warm' },
      ],
      level: {
        layout: 'camp', width: W, depth: D, goal: 2, supplies: ['keys', 'tools'], zombies: {}, crates: 5, people: 10,
        supplyNames: { keys: 'Dal!', tools: 'Spices!' }, ...SUPPER_JOB,
      },
      goal: 'Cook supper for two hundred people.',
      label: 'Supper', doneFlash: 'Everything! Back to Tanvi', doneTitle: 'Supper is on',
      outro: [
        { who: 'narrator', text: 'Under the string lights, two hundred people eat dal-chawal off steel plates. Somebody starts singing an old film song.' },
        { who: 'tanvi', text: 'Do you remember our first flat in Sion? One gas cylinder, one plate. We used to fight over the last roti.', mood: 'warm' },
        { who: 'raj', text: 'You always won.' },
        { who: 'tanvi', text: 'I still will. Eat, Raj.' },
      ],
    },
    {
      id: 'note', title: 'The Note', giver: 'Naik Pawar, gate guard', needsFlag: 'note', trust: 2, scrap: 15, bg: 'camp',
      blurb: 'A car is at the side fence. The family inside has a child’s note taped to the windscreen.',
      intro: [
        { who: 'survivor', name: 'Naik Pawar', text: 'A car at the side fence. They have a paper on the windscreen, a child wrote it. They say a girl and a dog told them to come.' },
        { who: 'lara', text: 'That is my note! Papa, they found the diesel!', mood: 'warm' },
        { who: 'survivor', name: 'Naik Pawar', text: 'I can cut the wire, but the gap must be clear. They are all around that car.' },
        { who: 'raj', text: 'Cut it. I will clear it.' },
      ],
      level: {
        layout: 'gates', width: W, depth: 32, goal: 0, supplies: [], zombies: { walker: 5, runner: 1 }, crates: 4, ...NOTE_JOB,
      },
      goal: 'Get the family in the car through the wire.',
      label: 'Cleared', doneFlash: 'The gap is clear! Back to the gate', doneTitle: 'The family is inside',
      outro: [
        { who: 'narrator', text: 'The wire is shut again. A mother, a father and two boys sit on an ammunition box and can’t stop shaking. The younger boy is still holding Lara’s note.' },
        { who: 'lara', text: 'You read it! "Head for the camp. Good luck. Lara and Sheru." That is me. And that is Sheru.', mood: 'warm' },
        { who: 'tanvi', text: 'One note, Raj. One piece of paper, and four people are alive.', mood: 'warm' },
      ],
    },
    {
      id: 'road', title: 'Ready for the Road', giver: 'Tanvi', after: 'fence', trust: 2, scrap: 30, bg: 'garage',
      blurb: 'Kavita wants drivers for the road. Tanvi wants the SUV rebuilt before anyone says yes.',
      intro: [
        { who: 'tanvi', text: 'Kavita asked you to drive for her. Do not pretend she did not, I saw your face.' },
        { who: 'tanvi', text: 'If you go, you go in a car I trust. A spare alternator, a welding kit and steel plate for the doors. All of it is somewhere in this camp.' },
        { who: 'raj', text: 'And if I say no to Kavita?' },
        { who: 'tanvi', text: 'Then the car is ready when we need it. Either way. Go.' },
      ],
      level: {
        layout: 'camp', width: W, depth: D, goal: 2, supplies: ['part', 'tools'], zombies: {}, crates: 6, people: 6,
        supplyNames: { part: 'Spare alternator!', tools: 'Welding kit!' }, ...ROAD_JOB,
      },
      goal: 'Help Tanvi rebuild the SUV.',
      label: 'Parts', doneFlash: 'Everything Tanvi asked for! Back to the gate', doneTitle: 'The SUV is rebuilt',
      outro: [
        { who: 'narrator', text: 'Two days of welding later, the SUV has plated doors, a roof rack and a new grille. Tanvi has signed her name on the dashboard.' },
        { who: 'tanvi', text: 'Now it is a car that comes back.', mood: 'warm' },
        { who: 'raj', text: 'Tell Kavita yes. But we go together, all of us, or not at all.' },
      ],
    },
  ];
}

/** The quests that show on the board, given the story flags. */
export function boardQuests(campName: string, flags: readonly string[]): Quest[] {
  return questsFor(campName).filter((q) => !q.needsFlag || flags.includes(q.needsFlag));
}

/** Whether a quest can be started: not done, and the quest it follows is done. */
export function questOpen(q: Quest, done: readonly string[]): boolean {
  return !done.includes(q.id) && (!q.after || done.includes(q.after));
}

/** The final night opens once every required quest is done. */
export function nightReady(done: readonly string[]): boolean {
  return questsFor('').every((q) => !q.required || done.includes(q.id));
}

/** Camp Trust earned so far, and the most there is on this board. */
export function campTrust(done: readonly string[], flags: readonly string[]): { trust: number; max: number } {
  const board = boardQuests('', flags);
  return {
    trust: board.reduce((s, q) => s + (done.includes(q.id) ? q.trust : 0), 0),
    max: board.reduce((s, q) => s + q.trust, 0),
  };
}

/** Trust high enough for the whole camp to turn out on the final night. */
export const TRUST_HIGH = 12;
