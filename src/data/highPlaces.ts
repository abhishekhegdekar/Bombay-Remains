import type { FootLevel } from '../systems/foot';
import { DAM } from '../systems/footPlaces';
import type { CampaignNode, Line } from './campaign';
import { stop } from './expansion';

/**
 * The high places of the road (save v10), one on each way out of the city: the dam on the north road
 * and the lamp of the Jaitapur lighthouse on the coast road.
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
      kind: 'carry', from: [[4.6, 57.2], [4.4, 43.4]], to: [7.2, DAM.siren[1]], prop: 'battery', into: 'siren', label: 'Batteries', goal: 'The flood siren is dead. Carry it the batteries out of the taxi and the lorry.',
      say: [
        other(BABAN, 'Siren first, then gates. Always. In forty-one monsoons I never opened one without it.'),
        raj('Kaka, who is left to warn?'),
        other(BABAN, 'There are people in the school below us. And the others will come to it, like flies. Down into the river.', 'tense'),
      ],
      parts: [raj('One. This wall is longer than it looks.')],
    },
    {
      kind: 'work', at: [[7.2, DAM.siren[1]]], sec: 7, prop: 'siren', loud: 12, label: 'Flood siren', goal: 'Wind up the flood siren.',
      draws: { every: 2.6, cap: 4, total: 5, from: 'back' },
      say: [other(BABAN, 'Now wind it until it sings. It will bring a few of them up here as well. I am sorry for that.', 'tense')],
    },
    {
      kind: 'work', at: [[CRANK_X, G1], [CRANK_X, G2]], sec: 9, prop: 'crank', loud: 10, label: 'Flood gates', goal: 'They are coming down to the siren. Open the first two gates by hand.',
      lure: { kind: 'siren', at: [7.2, DAM.siren[1]] },
      draws: { every: 3, cap: 5, total: 9, from: 'back' },
      say: [raj('Look at them. They are walking off the bridge, straight into the river bed.', 'tense'), other(BABAN, 'Now the first gate. Slowly. Let the river wake up before you shout at it.')],
      parts: [other(BABAN, 'Listen to her! She has been holding her breath since Monday.', 'warm')],
    },
    {
      kind: 'clear', n: 5, label: 'The other shift', goal: 'Tukaram keeps the last gate shut. He runs straight at you: step aside and let him hit the wall.',
      rise: [{ type: 'brute', hp: 15, name: 'Tukaram', way: 'bull', at: [5, 27.5] }, { type: 'walker', n: 2, from: 'front' }],
      draws: { every: 2.6, cap: 5, total: 4, from: 'front' },
      say: [other(BABAN, 'Oh. That is Tukaram. He has the other shift. Thirty years we have shared one kettle.', 'sad'), other(BABAN, 'He never could stop once he started running. Do it kindly, if you can.', 'sad')],
    },
    {
      kind: 'work', at: [[CRANK_X, G3]], sec: 11, prop: 'crank', loud: 12, label: 'The last gate', goal: 'Open the last gate.',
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
  { who: 'narrator', text: 'The school below Vaitarna calls in every Monday. The water is good and the gates are good. The gatekeeper would like to know if anybody has more ginger.', if: 'baban:tea', mood: 'warm' },
  { who: 'narrator', text: 'Two boys went out to Vaitarna with the supply truck. The next day the wireless said: one of them can make tea. He is the other shift now.', if: 'baban:camp', mood: 'warm' },
  { who: 'narrator', text: 'There is a blue mark on the Major’s map, on the river at Vaitarna. Every Sunday at noon a siren goes there, and then the gates. Always in that order.', if: 'baban:diesel', mood: 'warm' },
  { who: 'narrator', text: 'Three fishing boats come round the point in a line, the smallest in the middle. Nalini Miss has the register open before her feet are dry.', if: 'boats:camp', mood: 'warm' },
  { who: 'narrator', text: 'Every night at eight the camp’s radio finds a headland a long way north. Eleven small voices say the same thing: the light is burning.', if: 'boats:light', mood: 'warm' },
  { who: 'narrator', text: 'The navy finds the Nerina adrift off Karwar, and sinks her in deep water. Nobody on the jetty cheers.', if: 'boats:camp|boats:light|boats:diesel', mood: 'sad' },
];
