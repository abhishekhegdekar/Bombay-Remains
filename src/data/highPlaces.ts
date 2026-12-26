import type { FootLevel } from '../systems/foot';
import { DAM } from '../systems/footPlaces';
import type { CampaignNode, Line } from './campaign';
import { stop } from './expansion';

/**
 * The high places of the road (save v10), one on each way out of the city: the dam on the north road,
 * the ropeway at Tiger Point on the south road, and the lamp of the Jaitapur lighthouse on the coast road.
 * Each has its own country to look out over, its own work to do there, and a cut scene of what comes
 * of it. Every node here is marked `since: 10`, so older saves can be moved to the same spot in the
 * longer story.
 */
const SINCE = 10;

const raj = (text: string, mood?: Line['mood']): Line => ({ who: 'raj', text, mood });
const lara = (text: string, mood?: Line['mood']): Line => ({ who: 'lara', text, mood });
const other = (name: string, text: string, mood?: Line['mood']): Line => ({ who: 'survivor', name, text, mood });

// ---- North: the dam ----

const BABAN = 'Baban Kaka';
const [G1, G2, G3] = DAM.gates;
/** Where the handle of each hoist is turned from. */
const CRANK_X = 7.9;

/** A lake nobody has let out since Monday, a low bridge full of the dead below it, and one old man who knows the rule: siren first, then gates. */
export const DAM_MISSION: Pick<FootLevel, 'tasks' | 'out' | 'sleepers' | 'saves' | 'drums'> = {
  out: 'All three are open. Back to the SUV, and watch the river!',
  saves: 'dam:baban',
  drums: [[2.4, 47.4], [3, 66]],
  sleepers: [
    { type: 'walker', at: [6.6, 21.5] }, { type: 'walker', at: [3.4, 29.5] }, { type: 'walker', at: [6.2, 37.4] }, { type: 'walker', at: [4.6, 47] },
    { type: 'runner', at: [6.4, 54.5] }, { type: 'walker', at: [4, 63.6] }, { type: 'walker', at: [5.8, 72.5] }, { type: 'walker', at: [3.4, 77] },
  ],
  tasks: [
    {
      kind: 'reach', at: [[4.8, 27], [6.2, 58.5], [6.6, 86]], r: 1.5, label: 'Along the wall', goal: 'Cross the dam to the gate house at the far end. They are asleep on their feet. Go softly.',
      say: [other(BABAN, 'I can see you from my window. Come along the middle, and go softly. They sleep standing, like horses.', 'tense')],
      parts: [
        other(BABAN, 'That is my lake, on your left. She has not been this high since the year I was married.'),
        raj('I can see the low bridge from here. There must be two hundred of them on it.', 'tense'),
        other(BABAN, 'Good. That is the hard part done. Do not thank me, my knee will not let me get up.', 'warm'),
      ],
    },
    {
      kind: 'carry', from: [[3, 59.8], [4.4, 43.4]], sits: [[2.1, 58.7, 0.5], null], to: [7.2, DAM.siren[1]], prop: 'battery', into: 'siren', label: 'Batteries', goal: 'The flood siren is dead. Carry the batteries out of the taxi and the lorry.',
      say: [
        other(BABAN, 'Siren first, then gates. Always. In forty-one monsoons I never opened one without it.'),
        raj('Kaka, who is left to warn?'),
        other(BABAN, 'There are people in the school below us. And the others will come to it, like flies. Down into the river.', 'tense'),
      ],
      parts: [raj('One. This wall is longer than it looks.'), other(BABAN, 'And two! She has not had a new battery since my hair was black.', 'warm')],
    },
    {
      kind: 'work', at: [[7.2, DAM.siren[1]]], sec: 4, prop: 'siren', loud: 12, label: 'Flood siren', goal: 'Wind up the flood siren.',
      draws: { every: 2.6, cap: 4, total: 5, from: 'back' },
      say: [other(BABAN, 'Now wind it until it sings. It will bring a few of them up here as well. I am sorry for that.', 'tense')],
    },
    {
      kind: 'work', at: [[CRANK_X, G1], [CRANK_X, G2]], sec: 5, prop: 'crank', loud: 10, label: 'Flood gates', goal: 'They are coming down to the siren. Open the first two gates by hand.',
      lure: { kind: 'siren', at: [7.2, DAM.siren[1]] },
      draws: { every: 3, cap: 5, total: 9, from: 'back' },
      say: [raj('Look at them. They are walking off the bridge, straight into the river bed.', 'tense'), other(BABAN, 'Now the first gate. Slowly. Let the river wake up before you shout at it.')],
      parts: [other(BABAN, 'Listen to her! She has been holding her breath since Monday.', 'warm'), raj('Two open. It is up to their knees down there.', 'tense')],
    },
    {
      kind: 'clear', n: 5, label: 'The other shift', goal: 'Tukaram keeps the last gate shut. He runs straight at you: step aside and let him hit the wall.',
      rise: [{ type: 'brute', hp: 13, name: 'Tukaram', way: 'bull', at: [5, 27.5] }, { type: 'walker', n: 2, from: 'front' }],
      draws: { every: 2.6, cap: 5, total: 4, from: 'front' },
      say: [other(BABAN, 'Oh. That is Tukaram. He has the other shift. Thirty years we have shared one kettle.', 'sad'), other(BABAN, 'He never could stop once he started running. Do it kindly, if you can.', 'sad')],
    },
    {
      kind: 'work', at: [[CRANK_X, G3]], sec: 6, prop: 'crank', loud: 12, label: 'The last gate', goal: 'Open the last gate.',
      draws: { every: 2.6, cap: 5, total: 6, from: 'front' },
      say: [raj('He is down, kaka. I put his cap on him.', 'sad'), other(BABAN, 'Thank you. Now the last one. That was always his gate.', 'sad')],
    },
  ],
};

export const VAITARNA_DAM: CampaignNode[] = stop({
  place: 'Vaitarna Dam', at: [73.67, 19.82],
  intro: {
    bg: 'dam', time: 'day', company: 'keeper',
    lines: [
      { who: 'narrator', text: 'Vaitarna Dam, at noon. The highway bridge at Ghoti went down on Tuesday, so the road has brought them here.' },
      { who: 'narrator', text: 'The only other way over the river is a low bridge at the foot of the wall. It is full from end to end.', mood: 'tense', beat: 'lowbridge' },
      raj('There must be two hundred of them down there. We can’t drive through that.', 'tense'),
      { ...other(BABAN, 'You with the gun on your car. Please do not use it, and please do not use the horn. I am in my chair, at the far end. My knee is finished, but the wireless works.'), beat: 'gatehouse' },
      { ...raj('We hear you, kaka. Is there any other way across?'), beat: 'wireless' },
      { ...other(BABAN, 'No. But I have three flood gates and a very full lake. They walk to any loud noise, yes? So we call them down into the river. And then we open the gates.'), beat: 'gates' },
      lara('He wants to wash them all away?'),
      { ...other(BABAN, 'Nobody has let any water out since Monday, beta. Today we open the gates, or tonight she comes over the top. There is a school down there, full of people.', 'tense'), beat: 'keeper' },
    ],
  },
  level: { goal: 0, supplies: [], zombies: {}, layout: 'dam', time: 'day', width: DAM.width, depth: DAM.depth, crates: 7, ...DAM_MISSION },
  goal: 'Wake the flood siren, open the three gates, and clear the low bridge.',
  label: 'Gates',
  film: 'dam',
  outro: {
    bg: 'dam', time: 'day',
    lines: [
      { who: 'narrator', text: 'He walks them all the way back to their car, on one good leg, and will not take anybody’s arm.', mood: 'warm' },
      { ...other(BABAN, 'The school called on the wireless. They heard the siren, and all of them are up on the hill. A hundred and sixty. They would like to know who to thank.', 'warm'), beat: 'rainbow' },
      raj('Tell them that it was the gatekeeper.', 'warm'),
      lara('Kaka, come with us! We have a dog.'),
    ],
    choice: {
      prompt: 'Baban Kaka looks back at his three gates.',
      options: [
        {
          label: 'Leave him your flask of tea and a walking stick', kind: true, morale: 6, flag: 'baban:tea',
          reply: [{ who: 'survivor', name: BABAN, text: 'Ginger! Tukaram never put enough ginger. Go now. I will sound her for you when you are over.', mood: 'warm' }],
        },
        {
          label: 'Ask him to come to the camp', kind: true, flag: 'baban:camp',
          reply: [
            { who: 'survivor', name: BABAN, text: 'And who shuts them again, beta? The school drinks out of this lake. Somebody has to be on shift.' },
            { who: 'raj', text: 'Then we will send you somebody. For the other shift.' },
          ],
        },
        {
          label: 'Take the diesel from the gate house', fuel: 0.2, flag: 'baban:diesel',
          reply: [{ who: 'survivor', name: BABAN, text: 'Take it, take it. The generator died with the bulb. My gates only ever needed arms.' }],
        },
      ],
    },
  },
}, SINCE);

// ---- South: the ropeway over the cloud at Tiger Point, above Lonavala ----

const ASMITA = 'Asmita';
const OM = 'Om';
const ROPEWAY: Pick<CampaignNode, 'since' | 'place' | 'at'> = { since: SINCE, place: 'Tiger Point', at: [73.36, 18.67] };

export const TIGER_POINT: CampaignNode[] = [
  {
    kind: 'scene', ...ROPEWAY,
    scene: {
      bg: 'ropeway', time: 'day',
      lines: [
        { who: 'narrator', text: 'Since Khandala, a girl has been calling on the wireless: “Tiger Point ropeway. Anybody. Please.” So they turn off the road.', beat: 'overcloud' },
        { ...other(ASMITA, 'You came! I am Asmita. This is my Baba’s ropeway. He went down the hill on Sunday to get help. I have had the winch since.'), enter: true },
        { ...other(ASMITA, 'That is our cabin number four, with six children in it. A school trip, from Akola. The brake jammed, and there they stopped.', 'tense'), beat: 'cabinfour' },
        lara('Since Sunday? What do they eat?'),
        other(ASMITA, 'Chikki. Forty boxes of it were going over to the other side with them. Om says he will never look at a peanut again.', 'warm'),
        raj('Is there any way out to them?'),
        { ...other(ASMITA, 'The service trolley. It is a plank with two wheels, and you wind it along by hand. You are going to hate it.'), beat: 'plank' },
        other(ASMITA, 'I would go myself. But I promised Baba that I would not go on the wire. And somebody has to work the winch.', 'sad'),
        { who: 'tanvi', text: 'How old are you, Asmita?' },
        other(ASMITA, 'Fifteen and a half.'),
        { who: 'tanvi', text: 'Then I will stand at the winch with you. Raj, put the harness on. And check it twice.', mood: 'tense' },
      ],
    },
  },
  { kind: 'place', ...ROPEWAY, play: 'rope', goal: 'Ride the wire out to the stuck cabin, and bring six children home.', label: 'Wire' },
  {
    kind: 'scene', ...ROPEWAY,
    scene: {
      bg: 'ropeway', time: 'day', company: 'trip',
      lines: [
        { who: 'narrator', text: 'Six children stand on solid ground. One of them jumps on it a few times, to be sure.', beat: 'solidground', mood: 'warm' },
        { ...other(OM, 'Uncle, our teacher says a thank-you must be in writing. I have no pen. So this is only for now: thank you.', 'warm'), beat: 'thankyou' },
        raj('That one will do very well, Om.', 'warm'),
        { ...other(ASMITA, 'Forty years, and it never dropped anybody. And today I dropped Baba’s best cabin into a cloud.', 'sad'), beat: 'wireend' },
        { who: 'tanvi', text: 'It was empty, Asmita. That is the only thing he will ask about.', mood: 'warm', beat: 'empty' },
        lara('He will have to walk up. And you will be able to see him from all the way up here.', 'warm'),
      ],
      choice: {
        prompt: 'Six children, forty boxes of chikki, and a girl waiting for her father.',
        options: [
          {
            label: 'Radio the camp to send a truck for them', kind: true, flag: 'chikki:camp',
            reply: [
              { who: 'kavita', text: 'I have a truck near Khopoli, driver. It can be with them in an hour. And tell that girl that I need somebody who knows a winch.' },
              other(ASMITA, 'I will paint it on the winch house, for Baba. In the biggest letters we have.', 'warm'),
            ],
          },
          {
            label: 'Leave them your food and a wireless, to wait for him', kind: true, morale: 6, flag: 'chikki:wait',
            reply: [
              other(ASMITA, 'He said four days. It is not even four days yet.', 'sad'),
              raj('Then lock the gate, and open it only to somebody who knows your name.', 'warm'),
            ],
          },
          {
            label: 'Take some chikki for the road', morale: 4, flag: 'chikki:box',
            reply: [other(OM, 'Take ten boxes. Please. Take twenty.'), lara('Papa, he means it. Look at his face.', 'warm')],
          },
        ],
      },
    },
  },
];

// ---- Coast: the lamp at Jaitapur, after the stop at the foot of it (JAITAPUR_LIGHTHOUSE) ----

const KEEPER = 'Keeper D’Souza';
const NALINI = 'Nalini Miss';
const JAITAPUR: Pick<CampaignNode, 'since' | 'place' | 'at'> = { since: SINCE, place: 'Jaitapur lighthouse', at: [73.33, 16.6] };

export const JAITAPUR_LAMP: CampaignNode[] = [
  { kind: 'place', ...JAITAPUR, play: 'lamp', goal: 'Turn the old lamp by hand and lead three boats in past the reef.', label: 'Boats' },
  {
    kind: 'scene', ...JAITAPUR,
    scene: {
      bg: 'headland', time: 'dusk', company: 'landed',
      lines: [
        { who: 'narrator', text: 'Three boats lie below the light. Somebody is counting children, out loud, for the third time.', beat: 'boatsin' },
        { ...other(NALINI, '…thirteen. Fourteen. They want to know who was up there. They have been calling you “the Light”.', 'warm'), beat: 'counted' },
        lara('That is not the Light. That is Papa.', 'warm'),
        { ...other(KEEPER, 'The Nerina came past here nine days before the sirens. She asked for Ratnagiri port. Ratnagiri said no. No papers, no health certificate.', 'tense'), if: 'clue:log' },
        { ...other(KEEPER, 'So she went north. To a port where somebody said yes. It is all in the log, with the times. Take it.'), if: 'clue:log' },
        { ...other(KEEPER, 'And tonight she came back, with nobody at the wheel. I will write that down as well.', 'sad'), if: 'clue:log' },
        { ...other(KEEPER, 'The Nerina. She came past here once before, going north. That time there were men at the rail, and they waved.', 'sad'), unless: 'clue:log' },
        { who: 'tanvi', text: 'She is drifting south, Raj. So are we.', mood: 'tense' },
        raj('Then the navy hears about her before she finds a beach.'),
      ],
      choice: {
        prompt: 'Three boats of families, and no home to go back to.',
        options: [
          {
            label: 'Send them on to the naval camp', kind: true, flag: 'boats:camp',
            reply: [other(NALINI, 'Your navy people. Do they have a school?'), raj('They will when you get there, miss.', 'warm')],
          },
          {
            label: 'Ask them to stay and keep the light', kind: true, flag: 'boats:light',
            reply: [other(KEEPER, 'Thirty-one years I have asked for an assistant. And tonight God sends me eleven.', 'warm'), other(NALINI, 'The big ones can pump. The small ones can shout.', 'warm')],
          },
          {
            label: 'Ask them for diesel for the road', fuel: 0.3, flag: 'boats:diesel',
            reply: [other('Khalil Chacha', 'For the man with the light? Take both cans. I would have carried them up to you myself, with better knees.', 'warm')],
          },
        ],
      },
    },
  },
];

/** What became of the people met up there, told at the end (each line by what Raj did). */
export const HIGH_FATES: Line[] = [
  { who: 'narrator', text: 'The school below Vaitarna calls in every Monday. The water is good and the gates are good. The gatekeeper would like to know if anybody has more ginger.', if: 'baban:tea', beat: 'homeRadio', mood: 'warm' },
  { who: 'narrator', text: 'Two boys went out to Vaitarna with the supply truck. The next day the wireless said: “One of them can make tea. He is the other shift now.”', if: 'baban:camp', beat: 'homeRadio', mood: 'warm' },
  { who: 'narrator', text: 'Every Sunday at noon the radio carries a siren from Vaitarna, and then the gates. Always in that order.', if: 'baban:diesel', beat: 'homeRadio', mood: 'warm' },
  { who: 'narrator', text: 'The big gate at Ghataprabha is wound up and down by a girl of fifteen and a half. One evening a thin, tired man asks for her there, by name.', if: 'chikki:camp', beat: 'homeRope', mood: 'warm' },
  { who: 'narrator', text: 'A man comes up the old road to Tiger Point on foot, with a bandaged hand. He stops to count the faces at the winch house window. Seven.', if: 'chikki:wait', beat: 'homeFire', mood: 'warm' },
  { who: 'narrator', text: 'Nobody in this family will eat chikki for a year. Lara has kept the tin. Inside the lid it says, in very careful letters: “Thank you, Uncle. In writing. Om.”', if: 'chikki:box', beat: 'homeLara', mood: 'warm' },
  { who: 'narrator', text: 'Three fishing boats came in at the jetty in a line, the smallest in the middle. Nalini Miss calls the register twice before she lets anybody eat.', if: 'boats:camp', beat: 'homeClass', mood: 'warm' },
  { who: 'narrator', text: 'Every night at eight the camp’s radio finds a headland a long way north. Eleven small voices say the same thing: the light is burning.', if: 'boats:light', beat: 'homeRadio', mood: 'warm' },
  { who: 'narrator', text: 'The navy finds the Nerina adrift off Karwar, and sinks her in deep water. Nobody on the jetty cheers.', if: 'boats:camp|boats:light|boats:diesel', beat: 'homeWire', mood: 'sad' },
];
