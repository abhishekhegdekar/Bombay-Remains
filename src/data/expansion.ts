import type { FootLevel } from '../systems/foot';
import { GANPATIPULE_MISSION, GIRNA_MISSION, IGATPURI_MISSION, JAITAPUR_MISSION, KARAD_MISSION, KASARA_MISSION, KASHEDI_MISSION, KHAMBATKI_MISSION, KHANDALA_MISSION } from './footMissions';
import type { CampaignNode, ChoiceOption, Place, Scene, SceneNode } from './campaign';

/**
 * The longer road (save v8): Vikram Kale's gang at the pumps and the roadblocks, clues to the
 * cargo ship MV Nerina, and three places to stop and explore on every road, each with a task for
 * someone met there. Every node here is marked `since: 8`, so saves from before can be moved to
 * the same spot in the longer story.
 */

const KALE = 'Vikram Kale';

/** An explorable stop's on-foot level: open ground by day, fewer of them than in a town. */
function exploreLevel(base: Partial<FootLevel> & Pick<FootLevel, 'layout' | 'supplies' | 'goal'>): FootLevel {
  return { width: 30, depth: 40, zombies: { walker: 5, runner: 1 }, crates: 7, time: 'day', helps: true, ...base };
}

/** Kale's gang holds the fuel pump: pay and skip the stop, or bluff or force your way in and search it yourself. */
export function gangAtPump(place: string, at: Place): CampaignNode {
  return {
    kind: 'scene', since: 8, place, at,
    scene: {
      bg: 'pump', company: 'gang',
      lines: [
        { who: 'narrator', text: `${place}. A yellow pickup is parked across the forecourt. Six men with cricket bats sit on the fuel cans, and one of them has a shotgun across his knees.`, beat: 'forecourt' },
        { who: 'survivor', name: KALE, text: 'Stop there, SUV. This pump belongs to me now. Vikram Kale. Ask anyone from here to the docks.', mood: 'tense', enter: true },
        { who: 'raj', text: 'We only need enough diesel to reach the camp. I have my wife and a little girl with me.' },
        { who: 'survivor', name: KALE, text: 'Everybody has a little girl. Fuel costs. Everything costs now.' },
        { who: 'tanvi', text: 'Raj, the pumps have no power anyway. Whatever they have is in those cans.', mood: 'tense' },
      ],
      choice: {
        prompt: 'How do you get past Kale?',
        options: [
          {
            label: 'Pay 25 scrap for three cans', scrap: -25, fuel: 0.4, flag: 'gang:paid',
            reply: [
              { who: 'survivor', name: KALE, text: 'A man who pays. I remember men who pay. Fill up and go.' },
              { who: 'lara', text: 'He waved at Sheru, Papa. Bad men don’t wave at dogs.', mood: 'warm' },
            ],
          },
          {
            label: 'Say the army is right behind you', flag: 'gang:bluff',
            reply: [
              { who: 'survivor', name: KALE, text: 'The army. Of course. Then search the station yourself and be quick, before your army arrives.' },
              { who: 'tanvi', text: 'He knows you lied. He just wants us to go in there first. Listen, Raj. Something is moving in the shop.', mood: 'tense' },
            ],
          },
          {
            label: 'Drive straight through them', flag: 'gang:fought', noise: true,
            reply: [
              { who: 'narrator', text: 'Raj stands on the throttle. The men scatter, the pickup’s mirror goes flying, and the shotgun fires into the sky.', beat: 'scatter' },
              { who: 'survivor', name: KALE, text: 'You will remember my face, SUV!', mood: 'tense', act: 'point' },
              { who: 'tanvi', text: 'And every one of the dead heard that. The cans are still inside. Go!', mood: 'tense' },
            ],
          },
        ],
      },
    },
  };
}

/**
 * Kale again at the second roadblock. How the pump went decides how he talks, and if he talks,
 * he tells Raj what he unloaded from the Nerina.
 */
export function gangAtRoadblock(place: string, at: Place): CampaignNode {
  const clueFlags = ['gang:proud', 'clue:kale'];
  const options: ChoiceOption[] = [
    {
      label: 'Ask him to bring his people to the camp', flags: ['gang:camp', 'clue:kale'], kind: true, morale: 8, unless: 'gang:fought',
      reply: [
        { who: 'survivor', name: KALE, text: 'A camp. With a fence and a doctor and rules.' },
        { who: 'survivor', name: KALE, text: '…My boys tow the wrecks for you. Then we follow your lights. If they shut the gate on us, it is on your head, driver.' },
        { who: 'tanvi', text: 'They won’t shut it. Not if Raj is standing in it.', mood: 'warm' },
      ],
    },
    {
      label: 'Pay 20 scrap for the tow', scrap: -20, flags: ['gang:tow', 'clue:kale'], unless: 'gang:fought',
      reply: [{ who: 'survivor', name: KALE, text: 'Business. Good. Five minutes and the road is yours.' }],
    },
    {
      label: 'Clear the wrecks yourself', flags: clueFlags, unless: 'gang:fought',
      reply: [
        { who: 'survivor', name: KALE, text: 'Proud man. Go on then, the jacks are in the wrecks. We will watch.' },
        { who: 'lara', text: 'Papa, why does nobody help each other any more?', mood: 'sad' },
      ],
    },
    {
      label: 'Pay 40 scrap to pass', scrap: -40, flag: 'gang:tow', if: 'gang:fought',
      reply: [{ who: 'survivor', name: KALE, text: 'Forty for the mirror, and the road is yours. Now we are even, SUV.' }],
    },
    {
      label: 'Clear the wrecks yourself', flag: 'gang:proud', if: 'gang:fought',
      reply: [{ who: 'survivor', name: KALE, text: 'Go on. My boys want to see you sweat.' }],
    },
  ];
  return {
    kind: 'scene', since: 8, place, at,
    scene: {
      bg: 'roadblock', company: 'roadblock',
      lines: [
        { who: 'narrator', text: `${place}. Wrecks across every lane, and on the far side, the same yellow pickup.`, beat: 'jam' },
        { who: 'survivor', name: KALE, text: 'The customer! I said I remember men who pay. Look, we even kept the road warm for you.', if: 'gang:paid', mood: 'warm' },
        { who: 'survivor', name: KALE, text: 'The man with the army behind him. Funny. No army came. Nobody is coming, driver.', if: 'gang:bluff' },
        { who: 'survivor', name: KALE, text: 'You. Sandeep still can’t lift his arm. Give me one reason not to let them have you.', if: 'gang:fought', mood: 'tense', act: 'point' },
        { who: 'raj', text: 'Because we are all going the same way, Kale. Away from the dead.', if: 'gang:fought' },
        { who: 'raj', text: 'You knew this road before, didn’t you? You are not from out here.', unless: 'gang:fought' },
        { who: 'survivor', name: KALE, text: 'Docks. Twenty years of night shifts at the container yard. I unloaded the ship that started this.', unless: 'gang:fought', mood: 'sad' },
        { who: 'survivor', name: KALE, text: 'MV Nerina. Hold four. Men in white suits paid us triple to carry the cold boxes and not read the labels. Three days later my whole shift was burning up.', unless: 'gang:fought', mood: 'sad' },
        { who: 'tanvi', text: 'And you never told anyone?', unless: 'gang:fought' },
        { who: 'survivor', name: KALE, text: 'Who would I tell? The men in white suits? They were gone before the first siren.', unless: 'gang:fought' },
      ],
      choice: { prompt: 'What now with Kale?', options },
    },
  };
}

/** A stop on the way: why they pull over, the task on foot, and what comes of it. */
export interface Stop {
  place: string;
  at: Place;
  intro: Omit<Scene, 'choice'>;
  level: FootLevel;
  goal: string;
  label?: string;
  /** The cut scene of what the mission did, played before the talk after it. */
  film?: SceneNode['cine'];
  outro: Scene;
}

export function stop(s: Stop, since = 8): CampaignNode[] {
  return [
    { kind: 'scene', since, place: s.place, at: s.at, scene: s.intro },
    { kind: 'foot', since, place: s.place, at: s.at, level: s.level, goal: s.goal, label: s.label },
    { kind: 'scene', since, place: s.place, at: s.at, cine: s.film, scene: s.outro },
  ];
}

// ---- North: Kasara, Igatpuri, Malegaon ----

export const KASARA_TEMPLE: CampaignNode[] = stop({
  place: 'Kasara ghat temple', at: [73.47, 19.63],
  intro: {
    bg: 'ghat', company: 'pilgrimsIn',
    lines: [
      { who: 'narrator', text: 'Dawn at the foot of Kasara Ghat. A little Hanuman temple sits above the road, and a state transport bus is stalled in front of it with its doors open.', beat: 'stalled' },
      { who: 'survivor', name: 'Conductor Kamble', text: 'Sahib! Stop! Twenty-two pilgrims from Shirdi, all inside the temple. The battery is dead and we drank the last water at midnight.', enter: true, act: 'wave' },
      { who: 'raj', text: 'Where would I find a battery up here?' },
      { who: 'survivor', name: 'Conductor Kamble', text: 'The tea stalls run their lights on truck batteries. And there are water cans in the priest’s store. But they came up from the valley in the night.', mood: 'tense' },
      { who: 'lara', text: 'Papa, can I ring the big bell? For luck?' },
      { who: 'tanvi', text: 'After Papa comes back. Quietly, beta.', mood: 'warm' },
    ],
  },
  level: exploreLevel({
    layout: 'temple', time: 'dawn', goal: 2, supplies: ['fuel', 'fuel', 'fuel'], zombies: { walker: 5, runner: 1 }, crates: 8,
    supplyNames: { fuel: 'Water can!' }, ...KASARA_MISSION,
  }),
  goal: 'Get water to the pilgrims and their bus running.',
  label: 'Found',
  outro: {
    bg: 'ghat', company: 'pilgrimsOut',
    lines: [
      { who: 'narrator', text: 'The bus coughs, then roars. Twenty-two pilgrims cheer from the steps.', beat: 'pilgrims' },
      { who: 'survivor', name: 'Conductor Kamble', text: 'We are going north too, to the army camp. We will follow you as far as Nashik.' },
      { who: 'narrator', text: 'Lara rings the temple bell, once, very gently. Sheru howls along with it.', mood: 'warm', beat: 'bell' },
      { who: 'tanvi', text: 'There. Now the whole ghat knows we are coming.', mood: 'warm' },
    ],
    choice: {
      prompt: 'The pilgrims offer what they have.',
      options: [
        { label: 'Take their spare diesel', fuel: 0.2, flag: 'pilgrims', reply: [{ who: 'survivor', name: 'Conductor Kamble', text: 'Take it, take it. You found our battery.' }] },
        { label: 'Tell them to keep it', kind: true, morale: 10, flag: 'pilgrims:kept', reply: [{ who: 'lara', text: 'An old lady gave me a laddoo anyway. And one for Sheru.', mood: 'warm' }] },
      ],
    },
  },
});

export const IGATPURI_FALLS: CampaignNode[] = stop({
  place: 'Igatpuri waterfall', at: [73.57, 19.69],
  intro: {
    bg: 'ghat', company: 'boiling',
    lines: [
      { who: 'narrator', text: 'Above Igatpuri, a waterfall comes down the cliff beside the old viewpoint. The SUV is steaming.' },
      { who: 'tanvi', text: 'The radiator is boiling and the radio is dead. I need clean water, and a battery for the set.', beat: 'steaming' },
      { who: 'raj', text: 'We came here once. Before Lara. You made me climb down to the pool in the rain.', mood: 'warm' },
      { who: 'tanvi', text: 'And you slipped and sat in it. Go on. Carefully, this time.', mood: 'warm' },
      { who: 'narrator', text: 'A courier van lies on its side by the railings. Its back doors are open.', beat: 'courier' },
    ],
  },
  level: exploreLevel({
    layout: 'falls', time: 'day', goal: 1, supplies: ['part', 'part'], zombies: { walker: 4, runner: 1 }, crates: 8,
    supplyNames: { part: 'Radio battery!' }, ...IGATPURI_MISSION,
    clue: { name: 'A courier’s waybill', flag: 'clue:waybill' },
  }),
  goal: 'Water for the radiator, a battery for the radio, and a wire up high.',
  label: 'Found',
  outro: {
    bg: 'ghat', company: 'courier',
    lines: [
      { who: 'narrator', text: 'The radio warms up with the new battery. Static, then a voice.', beat: 'wireless' },
      { who: 'kavita', text: '…Major Kavita for the driver in the Colonel’s SUV. If you hear this, you are still on schedule. Keep coming.' },
      { who: 'raj', text: 'Major, the courier van up here. Its waybill says “Nerina, Hold 4, cold chain, to Nashik lab.” What lab?', if: 'clue:waybill' },
      { who: 'kavita', text: 'There is no lab in Nashik on any list I have. Keep that paper safe, driver.', if: 'clue:waybill', mood: 'tense' },
      { who: 'lara', text: 'Papa, your trousers are wet again.', mood: 'warm', act: 'point' },
    ],
  },
});

export const GIRNA_RIVER: CampaignNode[] = stop({
  place: 'Girna riverbank, Malegaon', at: [74.55, 20.57],
  intro: {
    bg: 'riverbank', company: 'boatman',
    lines: [
      { who: 'narrator', text: 'Past Malegaon the highway runs beside the Girna river. On the ghat steps, a boatman sits with his wife and two boys beside a boat with no oars.', beat: 'boatman' },
      { who: 'survivor', name: 'Sakharam', text: 'The dead don’t cross water. My cousin’s village is on the island. But somebody took my oars and the life rings.' },
      { who: 'survivor', name: 'Sakharam', text: 'They are in the huts along the bank, I think. Along with the people who took them.', mood: 'tense' },
      { who: 'lara', text: 'Papa, can I show the boys how Sheru shakes hands?' },
      { who: 'raj', text: 'From inside the car. Doors locked.' },
    ],
  },
  level: exploreLevel({
    layout: 'shore', shore: 'river', time: 'dusk', goal: 2, supplies: ['jack', 'jack', 'jack'], zombies: { walker: 5, runner: 1 }, crates: 8,
    supplyNames: { jack: 'Life ring!' }, ...GIRNA_MISSION,
  }),
  goal: 'Find Sakharam’s oars and life rings, and see his family off.',
  label: 'Found',
  outro: {
    bg: 'riverbank', company: 'afloat', time: 'dusk',
    lines: [
      { who: 'narrator', text: 'The boat is back on the water. The boys are in the bow already, waving at Sheru with both arms.', beat: 'afloat' },
      { who: 'survivor', name: 'Sakharam', text: 'If you are ever on this river again, ask for Sakharam. Every boat on the Girna will know my name.' },
      { who: 'tanvi', text: 'You skipped a stone four times, Raj. I saw that.', mood: 'warm' },
      { who: 'raj', text: 'Lara taught me. Five is the record.', mood: 'warm' },
    ],
    choice: {
      prompt: 'Sakharam offers his fishing catch.',
      options: [
        { label: 'Take the fish for dinner', morale: 10, flag: 'boat:fish', reply: [{ who: 'tanvi', text: 'Fried fish tonight. Lara, no feeding the bones to Sheru.', mood: 'warm' }] },
        { label: 'Give them 10 scrap for the island', scrap: -10, kind: true, flag: 'boat:gave', reply: [{ who: 'survivor', name: 'Sakharam', text: 'For the island. I won’t forget it.' }] },
      ],
    },
  },
});

// ---- South: Khandala, Khambatki, Karad ----

export const KHANDALA_FALLS: CampaignNode[] = stop({
  place: 'Khandala viewpoint', at: [73.37, 18.76],
  intro: {
    bg: 'ghat', company: 'overheated',
    lines: [
      { who: 'narrator', text: 'Halfway up Bhor Ghat, the old road passes a waterfall above the Khandala viewpoint. The temperature needle is in the red.' },
      { who: 'tanvi', text: 'The fan belt has snapped and the coolant is gone. Water from the pool, and a belt from one of those cars by the railings.', beat: 'steaming' },
      { who: 'lara', text: 'Mumma, is that a rainbow in the waterfall?', act: 'point', beat: 'rainbowfall' },
      { who: 'tanvi', text: 'It is. Make a wish while Papa works.', mood: 'warm' },
    ],
  },
  level: exploreLevel({
    layout: 'falls', time: 'day', goal: 2, supplies: ['fuel', 'part', 'fuel'], zombies: { walker: 5, runner: 1 }, crates: 7,
    supplyNames: { fuel: 'Can of water!', part: 'Fan belt!' }, ...KHANDALA_MISSION,
  }),
  goal: 'Find a fan belt and water for the SUV. And find out who is whistling.',
  label: 'Found',
  outro: {
    bg: 'ghat',
    lines: [
      { who: 'narrator', text: 'The new belt squeals, then settles. The needle drops back to the middle.' },
      { who: 'survivor', name: 'Priya', text: 'My hostel warden has a van at the Lonavala check post. If you can take me that far, I can hold your spanner.', enter: true },
      { who: 'tanvi', text: 'Righty tighty. You learn fast. Get in.', mood: 'warm' },
      { who: 'raj', text: 'What did you wish for, Lara?' },
      { who: 'lara', text: 'That Sheru gets to see the sea one day. And that we all get there.', mood: 'warm' },
      { who: 'tanvi', text: 'Both of those, then.', mood: 'warm' },
    ],
  },
});

export const KHAMBATKI_TEMPLE: CampaignNode[] = stop({
  place: 'Khambatki ghat temple', at: [74.01, 18.06],
  intro: {
    bg: 'ghat', company: 'priest',
    lines: [
      { who: 'narrator', text: 'Near the top of Khambatki Ghat, an old priest stands in the road in front of his temple, waving a lamp.', beat: 'priest' },
      { who: 'survivor', name: 'Pujari Kulkarni', text: 'My grandson Mohit is hiding in the bus in the courtyard. He went to fetch the medicine box and they came. I am too slow to reach him.', enter: true, act: 'wave' },
      { who: 'raj', text: 'Stay by the car with my wife. I will bring him out.' },
      { who: 'survivor', name: 'Pujari Kulkarni', text: 'There was a nurse on that bus. From the docks hospital. She did not make it. Her bag is still on the seat.', mood: 'sad' },
    ],
  },
  level: exploreLevel({
    layout: 'temple', time: 'dusk', goal: 2, supplies: ['keys', 'tools', 'keys'], zombies: { walker: 3 }, crates: 8,
    supplyNames: { keys: 'Bus door key!', tools: 'Medicine box!' }, ...KHAMBATKI_MISSION,
    clue: { name: 'A nurse’s notebook', flag: 'clue:notes' },
  }),
  goal: 'Bring Mohit out of the bus without waking the dead around it.',
  label: 'Found',
  outro: {
    bg: 'ghat', company: 'mohit',
    lines: [
      { who: 'narrator', text: 'Mohit runs to his grandfather and holds on and does not let go.', beat: 'mohit' },
      { who: 'survivor', name: 'Pujari Kulkarni', text: 'Whatever you need from the temple store is yours. And whatever I have left to give, that too.' },
      { who: 'raj', text: 'Tanvi, the nurse’s notebook. “All first cases, dock night shift. Fever, then rage, in 30 hours. Ship docked Tuesday.”', if: 'clue:notes', mood: 'tense' },
      { who: 'tanvi', text: 'She was writing it down while it happened. Keep it for Kavita.', if: 'clue:notes', mood: 'sad' },
    ],
    choice: {
      prompt: 'The priest offers you the temple’s stores.',
      options: [
        { label: 'Take rice and oil for the road', fuel: 0.1, morale: 8, flag: 'temple:took', reply: [{ who: 'tanvi', text: 'Enough for a week. Thank you, Pujari ji.' }] },
        { label: 'Leave it for Mohit', kind: true, flag: 'temple:left', reply: [{ who: 'survivor', name: 'Pujari Kulkarni', text: 'Then take a blessing instead. It weighs less.', mood: 'warm' }] },
      ],
    },
  },
});

export const KARAD_RIVER: CampaignNode[] = stop({
  place: 'Krishna river ghat, Karad', at: [74.18, 17.28],
  intro: {
    bg: 'riverbank', company: 'ferryIn',
    lines: [
      { who: 'narrator', text: 'Below the Karad bridge, a ferryman is loading children into a boat on the Krishna. On the far bank a school bus waits.', beat: 'loading' },
      { who: 'survivor', name: 'Ramdas', text: 'The bridge is full of them. The boat is the only way across. But I have no life jackets, and these children cannot swim.' },
      { who: 'survivor', name: 'Ramdas', text: 'The boat club stored them in the huts along the bank.' },
      { who: 'lara', text: 'Papa, that girl has a dog too! Look, a little white one!', mood: 'warm', act: 'point', beat: 'whitedog' },
    ],
  },
  level: exploreLevel({
    layout: 'shore', shore: 'river', time: undefined, goal: 3, supplies: ['jack', 'jack', 'jack', 'jack'], zombies: { walker: 6, runner: 2 }, crates: 8,
    supplyNames: { jack: 'Life jackets!' }, ...KARAD_MISSION,
  }),
  goal: 'Get fourteen children across the Krishna.',
  label: 'Jackets',
  outro: {
    bg: 'riverbank', company: 'ferryOut',
    lines: [
      { who: 'narrator', text: 'One by one, in orange jackets far too big for them, the children cross the Krishna. The bus on the far side flashes its lights.', beat: 'crossing' },
      { who: 'survivor', name: 'Ramdas', text: 'That is all of them. All fourteen.' },
      { who: 'lara', text: 'Sheru and the white dog said goodbye. They touched noses.', mood: 'warm', beat: 'farewell' },
    ],
  },
});

// ---- Coast: Kashedi, Ganpatipule, Jaitapur ----

export const KASHEDI_TEMPLE: CampaignNode[] = stop({
  place: 'Kashedi ghat temple', at: [73.42, 17.86],
  intro: {
    bg: 'ghat',
    lines: [
      { who: 'narrator', text: 'In the fog on Kashedi Ghat, a temple bell is ringing by itself. No. Somebody is ringing it.', beat: 'ringing' },
      { who: 'survivor', name: 'Aaji', text: 'Finally, a car that stops! I have rung this bell since yesterday. My grandson’s bike is in the courtyard with no fuel, and my pills are in the bus.', enter: true },
      { who: 'raj', text: 'Your grandson?' },
      { who: 'survivor', name: 'Aaji', text: 'Went for help on foot. He will come back. Until then, I ring.', mood: 'sad' },
    ],
  },
  level: exploreLevel({
    layout: 'temple', time: 'day', goal: 2, supplies: ['tools', 'fuel', 'fuel'], zombies: { walker: 5, runner: 1 }, crates: 7,
    supplyNames: { tools: 'Aaji’s pills!', fuel: 'Empty can!' }, ...KASHEDI_MISSION,
  }),
  goal: 'Find Aaji’s pills, fuel the bike, and keep the bell ringing.',
  label: 'Found',
  outro: {
    bg: 'ghat', company: 'grandson',
    lines: [
      { who: 'narrator', text: 'The fire is still burning when a young man comes running up the road through the fog, waving both arms.', beat: 'grandson' },
      { who: 'survivor', name: 'Aaji', text: 'See? I told you. He always comes back.', mood: 'warm', act: 'wave' },
      { who: 'tanvi', text: 'Lara, give Aaji one of your biscuits. She rang that bell for a whole day.', mood: 'warm' },
    ],
  },
});

export const GANPATIPULE_SHORE: CampaignNode[] = stop({
  place: 'Ganpatipule beach', at: [73.27, 17.15],
  intro: {
    bg: 'beach',
    lines: [
      { who: 'narrator', text: 'Ganpatipule. White sand, palm trees, and a fishing village gone quiet. A woman is pushing a boat towards the water on her own.', beat: 'shove' },
      { who: 'survivor', name: 'Shalini', text: 'My husband’s boat. The engine needs a fuel line and a spark plug, and the oars are in the net sheds. My children are in the temple on the rocks.' },
      { who: 'raj', text: 'The sea is safe?' },
      { who: 'survivor', name: 'Shalini', text: 'The dead sink. The sea is the safest road there is now.' },
      { who: 'lara', text: 'Sheru has never seen the sea, Papa! Look at him!', mood: 'warm', beat: 'firstsea' },
    ],
  },
  level: exploreLevel({
    layout: 'shore', shore: 'sea', time: 'day', goal: 3, supplies: ['tools', 'part', 'jack', 'part'], zombies: { walker: 6, runner: 1 }, crates: 8,
    supplyNames: { tools: 'Fuel line!', part: 'Spark plug!', jack: 'Oars!' }, ...GANPATIPULE_MISSION,
  }),
  goal: 'Get Shalini’s boat running and her girls aboard.',
  label: 'Found',
  outro: {
    bg: 'beach', company: 'girls',
    lines: [
      { who: 'narrator', text: 'The outboard catches on the third pull. Shalini’s two girls run down from the rocks and leap in.', beat: 'leap' },
      { who: 'narrator', text: 'On the sand, Lara and Sheru chase the waves in and run from them out, again and again.', mood: 'warm', beat: 'waves' },
      { who: 'tanvi', text: 'Five minutes more, Raj. Let her have five minutes.', mood: 'warm' },
      { who: 'raj', text: 'Ten.', mood: 'warm' },
    ],
    choice: {
      prompt: 'Shalini is sailing south too.',
      options: [
        { label: 'Ask her to meet us at the naval camp', kind: true, flag: 'boat:camp', reply: [{ who: 'survivor', name: 'Shalini', text: 'Naval Camp Kali. If the sea is kind, I will be there before you.' }] },
        { label: 'Wish her luck', reply: [{ who: 'survivor', name: 'Shalini', text: 'And you. Go safe on that road.' }] },
      ],
    },
  },
});

export const JAITAPUR_LIGHTHOUSE: CampaignNode[] = stop({
  place: 'Jaitapur lighthouse', at: [73.33, 16.6],
  intro: {
    bg: 'headland',
    lines: [
      { who: 'narrator', text: 'Jaitapur. On the headland, the lighthouse is still turning, even in daylight. Someone is keeping it running.' },
      { who: 'survivor', name: 'Keeper D’Souza', text: 'Thirty-one years I have kept this light. I will not let it go out now. But I need diesel for the generator, and the dead are between me and the store.', enter: true },
      { who: 'survivor', name: 'Keeper D’Souza', text: 'And there is something you should see. In my log. About a ship that came by here, before Mumbai.', mood: 'tense' },
    ],
  },
  level: exploreLevel({
    layout: 'shore', shore: 'lighthouse', time: 'dusk', goal: 2, supplies: ['keys', 'keys', 'keys'], zombies: { walker: 5, runner: 1 }, crates: 8,
    supplyNames: { keys: 'Padlock key!' }, ...JAITAPUR_MISSION,
    clue: { name: 'The keeper’s log', flag: 'clue:log' },
  }),
  goal: 'Keep the lighthouse burning.',
  label: 'Diesel',
  outro: {
    bg: 'headland', time: 'dusk', company: 'lightout',
    lines: [
      { who: 'narrator', text: 'At dusk the great lamp turns over the sea, steady and bright.', beat: 'beacon' },
      { who: 'lara', text: 'Can boats see the light from far away?' },
      { who: 'survivor', name: 'Keeper D’Souza', text: 'Thirty kilometres, little one. Every boat out there tonight knows where the land is.', mood: 'warm' },
      { who: 'narrator', text: 'And then, without a sound, the light goes out.', mood: 'tense', beat: 'lightout' },
      { who: 'survivor', name: 'Keeper D’Souza', text: 'The motor. And the big bulb with it. Thirty-one years, and it is tonight.', mood: 'tense' },
      { who: 'survivor', name: 'Keeper D’Souza', text: 'I heard them on the wireless. Three boats, full of families. And between them and my harbour there is a reef.', mood: 'tense' },
      { who: 'raj', text: 'What did you do before there was a motor?' },
      { who: 'survivor', name: 'Keeper D’Souza', text: 'An oil burner, a pump, and a strong young man to turn the glass by hand. I still have the burner. I still have the pump.' },
      { who: 'tanvi', text: 'Go up, Raj. We will keep the door.', mood: 'warm' },
    ],
  },
});
