import type { FootLevel } from '../systems/foot';
import { DAM } from '../systems/footPlaces';
import type { CampaignNode, Line } from './campaign';
import { stop } from './expansion';

/**
 * The high places of the road (save v10), one on each way out of the city: the dam on the north road.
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
    bg: 'ghat',
    lines: [
      { who: 'narrator', text: 'Vaitarna Dam. The highway bridge at Ghoti went down on Tuesday. The only other way over the river is a low bridge at the foot of this wall.' },
      { who: 'raj', text: 'And the low bridge is full of them. We can’t drive through that.', mood: 'tense' },
      { who: 'survivor', name: BABAN, text: 'You with the big blue car. Please do not use the horn. I am in the gate house, at the far end. My knee is finished, but the wireless works.' },
      { who: 'raj', text: 'Is there another way across, kaka?' },
      { who: 'survivor', name: BABAN, text: 'No. But I have three flood gates and a very full lake. They walk to any loud noise, yes? So we call them down into the river. And then we open the gates.' },
      { who: 'lara', text: 'He wants to wash them all away?' },
      { who: 'survivor', name: BABAN, text: 'Nobody has let any water out since Monday, beta. Today I open the gates, or tonight she comes over the top. There is a school down there, full of people.', mood: 'tense' },
    ],
  },
  level: { goal: 0, supplies: [], zombies: {}, layout: 'dam', time: 'day', width: DAM.width, depth: DAM.depth, crates: 7, ...DAM_MISSION },
  goal: 'Wake the flood siren, open the three gates, and clear the low bridge.',
  outro: {
    bg: 'ghat',
    lines: [
      { who: 'narrator', text: 'By four o’clock the river is back in its bed, and the low bridge is washed clean. There is not one of them left on it.' },
      { who: 'survivor', name: BABAN, text: 'The school rang on the wireless. They heard the siren, and all of them are up on the hill. A hundred and sixty. They would like to know who to thank.', mood: 'warm' },
      { who: 'raj', text: 'Tell them that it was the gatekeeper.', mood: 'warm' },
      lara('Kaka, come with us! We have a dog.'),
    ],
    choice: {
      prompt: 'Baban Kaka looks at his three gates.',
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
