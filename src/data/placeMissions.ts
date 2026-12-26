import type { FootLevel } from '../systems/foot';
import type { Side, Spot, Step } from '../systems/footTasks';
import type { Line } from './campaign';

/**
 * What there is to do at the places further into the story (their floors are in systems/footPlaces.ts):
 * the hospital, the two tunnels and the night train, the house held through the night, and the last
 * stand at the camp. Same rules and same units as footMissions.ts.
 */

type Mission = Pick<FootLevel, 'tasks' | 'out' | 'sleepers' | 'saves' | 'drums'>;

const raj = (text: string, mood?: Line['mood']): Line => ({ who: 'raj', text, mood });
const tanvi = (text: string, mood?: Line['mood']): Line => ({ who: 'tanvi', text, mood });
const lara = (text: string, mood?: Line['mood']): Line => ({ who: 'lara', text, mood });
const other = (name: string, text: string, mood?: Line['mood']): Line => ({ who: 'survivor', name, text, mood });

/** The same mission on the same floor the other way round (see FootLevel.mirror). */
export function mirrored(m: Mission, width: number): Mission {
  const p = (s: Spot): Spot => [width - s[0], s[1]];
  const side = <T extends Side | undefined>(s: T): T => (s === 'left' ? 'right' : s === 'right' ? 'left' : s) as T;
  const step = (s: Step): Step => {
    const base = {
      ...s,
      ...(s.rise ? { rise: s.rise.map((r) => ({ ...r, ...(r.at ? { at: p(r.at) } : {}), ...(r.from ? { from: side(r.from) } : {}), ...(Array.isArray(r.by) ? { by: p(r.by as Spot) } : {}) })) } : {}),
      ...(s.draws ? { draws: { ...s.draws, ...(s.draws.from ? { from: side(s.draws.from) } : {}) } } : {}),
      ...(s.cover ? { cover: { ...s.cover, from: p(s.cover.from) } } : {}),
      ...(s.lure && s.lure !== 'stop' ? { lure: { ...s.lure, at: p(s.lure.at) } } : {}),
    };
    switch (base.kind) {
      case 'work': return { ...base, at: base.at.map(p), ...(base.wall ? { wall: base.wall.map(p) } : {}) };
      case 'reach': return { ...base, at: base.at.map(p) };
      case 'carry': return { ...base, from: base.from.map(p), to: p(base.to) };
      case 'escort': return { ...base, at: p(base.at), to: p(base.to) };
      case 'hold': return { ...base, at: p(base.at) };
      default: return base;
    }
  };
  return { ...m, tasks: m.tasks?.map(step), sleepers: m.sleepers?.map((s) => (s.at ? { ...s, at: p(s.at) } : s)), ...(m.drums ? { drums: m.drums.map((d) => p([d[0], d[1]])) } : {}) };
}

// ---- Chapter 2: the hospital ----

const LATHA = 'Latha';

/** Four newborns behind the last door, a ward full of patients who never got up, and air for one more hour. */
export const HOSPITAL_MISSION: Mission = {
  out: 'The ambulance is running. Back to the SUV!',
  saves: 'saved:latha',
  sleepers: [
    { type: 'walker', at: [3.6, 11.3] }, { type: 'walker', at: [18.4, 12.7] }, { type: 'walker', at: [8.2, 16.5] }, { type: 'walker', at: [17.8, 18] },
    { type: 'walker', at: [4.2, 19] }, { type: 'runner', at: [9.4, 20.4] },
  ],
  tasks: [
    {
      kind: 'find', n: 1, label: 'Ward keys', lights: 'out', goal: 'The ward is locked. Find the keys at the front desk.',
      say: [other(LATHA, 'You are inside? Thank God. Whisper, please. They wake up if you shout.', 'tense'), other(LATHA, 'The ward keys are at the front desk. Sister Mary always hung them on the right.')],
    },
    {
      kind: 'reach', at: [[13.4, 11.4], [14.2, 16.8], [11, 21.4]], r: 1.3, label: 'The ward', goal: 'The patients never left. Cross the ward, softly.',
      say: [other(LATHA, 'Walk between the beds. Do not touch the ones who are standing up.', 'tense'), raj('How many patients did you have?'), other(LATHA, 'Forty. And eleven doctors.', 'sad')],
      parts: [
        raj('Someone has tucked them all in. Neatly.', 'tense'),
        other(LATHA, 'That was me. The first night. I thought it was a fever.', 'sad'),
        other(LATHA, 'I can see your torch under my door. I am behind it, with the babies.'),
      ],
    },
    {
      kind: 'carry', from: [[3.2, 27.5], [6.6, 29]], to: [18.4, 27.8], prop: 'cylinder', label: 'Oxygen', goal: 'Four babies on one cylinder. Carry two full ones from the stores to the plant room.',
      say: [other(LATHA, 'Four newborns, in incubators. One cylinder between them, and it is nearly empty.'), other(LATHA, 'Full ones are in the stores, on the left. The plant room is on the right.')],
      parts: [raj('One. How old are they?'), other(LATHA, 'Three days. The smallest one has a grip like a wrestler.', 'warm')],
      rise: [{ type: 'walker', at: [12.6, 20.6] }],
    },
    {
      kind: 'work', at: [[18.4, 28.6]], sec: 5, prop: 'valve', loud: 11, label: 'Oxygen plant', goal: 'Open the valves and start the plant.',
      draws: { every: 2.8, cap: 4, total: 5, from: 'front' },
      say: [other(LATHA, 'Left valve, then right, slowly. It will hiss. It hisses very loudly. I am sorry.', 'tense')],
    },
    {
      kind: 'hold', at: [11, 29.4], r: 3, sec: 29, label: 'Packing', goal: 'Latha is lifting the babies into one warm cot. Hold the passage.',
      draws: { every: 2.1, cap: 6, from: 'front' },
      say: [other(LATHA, 'They are breathing. All four. Give me one minute to wrap them up.', 'warm'), raj('The ward is getting out of bed.', 'tense')],
    },
    {
      kind: 'clear', n: 7, label: 'Night round', lights: 'on', goal: 'The surgeon is doing his round. Do not let him reach that door.',
      rise: [{ type: 'brute', hp: 15, name: 'The night surgeon', way: 'ears', at: [11, 18.8] }, { type: 'walker', n: 2, from: 'front' }],
      draws: { every: 2.4, cap: 6, total: 5, from: 'front' },
      say: [other(LATHA, 'The lights… That is Dr Bhide. He operated for two days without sleeping. Then he was bitten.', 'sad')],
    },
    {
      kind: 'escort', at: [11, 33], to: [11, 3.4], who: { name: LATHA, look: 'nurse' }, label: LATHA, goal: 'Walk Latha and the babies out to the ambulance.',
      draws: { every: 5, cap: 3, total: 4, from: 'back' },
      say: [other(LATHA, 'All four in one cot. They are asleep. Can you believe it? Asleep.', 'warm'), raj('Stay behind me. If I stop, you stop.')],
    },
  ],
};

// ---- North: the Igatpuri tunnel ----

const REKHA = 'Rekha';

/** A telephone rings in a dark tunnel. The operator can open the way out, but not her own door. */
export const REKHA_MISSION: Mission = {
  drums: [[7, 31], [3, 41], [5, 52]],
  out: 'The service road is open. Run for the SUV!',
  saves: 'tunnel:rekha',
  sleepers: [
    { type: 'walker', at: [6.2, 19.4] }, { type: 'walker', at: [9.2, 28] }, { type: 'walker', at: [4.9, 24.6] }, { type: 'walker', at: [5.2, 32] },
    { type: 'walker', at: [10.2, 36.6] }, { type: 'runner', at: [9.4, 34] }, { type: 'walker', at: [6, 40.2] }, { type: 'walker', at: [10.4, 45.6] },
  ],
  tasks: [
    {
      kind: 'work', at: [[13.9, 13]], sec: 2.5, prop: 'phone', lights: 'out', label: 'Telephone', goal: 'A telephone is ringing in the dark, on the right-hand wall. Answer it.',
      say: [lara('Papa, it has been ringing since we stopped.'), raj('Emergency phone. Somebody knows we are here.', 'tense')],
      parts: [other(REKHA, 'Do not speak loudly. This is tunnel control. My name is Rekha. They are asleep in the lanes.', 'tense')],
    },
    {
      kind: 'reach', at: [[8.8, 21.4], [6.4, 35.4], [8, 41.4]], r: 1.4, label: 'Quietly', goal: 'Walk softly between the cars to the control room, far down on the left.',
      say: [other(REKHA, 'Put your radio on channel four. I will talk in your ear. Walk softly, and do not run.'), raj('Channel four. I am walking.')],
      parts: [
        other(REKHA, 'That bus was the night service from Nashik. Forty people. I watched them on my cameras until the power went.', 'sad'),
        other(REKHA, 'The white car left its engine on to charge a phone. His daughter was calling him.', 'sad'),
        other(REKHA, 'I can see your torch now. Hello, torch.', 'warm'),
      ],
    },
    {
      kind: 'reach', at: [[5.5, 46.5]], r: 1.2, label: 'Control room', goal: 'Rekha is behind the control room door. Get her out.',
      say: [raj('Rekha? It is Raj. Open up. We have room in the car for you.')],
      parts: [other(REKHA, 'The door stays shut, bhaiya. One of them got my arm this morning.', 'sad')],
    },
    {
      kind: 'carry', from: [[13.4, 28.2], [2.2, 37.5]], to: [5.7, 46.5], prop: 'battery', label: 'Batteries', goal: 'She can open the service road from her desk. Bring two lorry batteries to her door.',
      say: [
        other(REKHA, 'Listen. The far end came down, but there is a service road, and its gate opens from this desk. I only need power.'),
        other(REKHA, 'Two lorry batteries. There is a hatch in the door for the cables. Do not touch my hand.'),
      ],
      parts: [raj('That is one. How long have you been in there?'), other(REKHA, 'Since Monday’s night shift. Somebody has to watch the tunnel.')],
    },
    {
      kind: 'work', at: [[14.25, 43.3]], wall: [[14.98, 43.3]], sec: 4.5, prop: 'fuse', loud: 13, label: 'Fans', goal: 'The service road is full of smoke. Throw the fan breaker on the far wall.',
      draws: { every: 2.6, cap: 5, total: 6, from: 'back' },
      say: [other(REKHA, 'Your little girl coughs. I heard her on the phone. So first we clear the smoke for her.', 'warm'), other(REKHA, 'The fans are loud. I am sorry. They will all hear them.', 'tense')],
    },
    {
      kind: 'hold', at: [6.6, 46.5], r: 3.2, sec: 29, label: 'Gate opening', goal: 'The gate is opening. Keep them off the cables at her door.',
      draws: { every: 2.1, cap: 6, from: 'any' },
      say: [other(REKHA, 'The gate motor is older than I am. Forty-five seconds. Stay by the cables!', 'tense')],
    },
    {
      kind: 'clear', n: 9, label: 'In the lanes', lights: 'on', goal: 'She has put the lights on, and now they can all see. Clear the lanes.',
      rise: [{ type: 'brute', hp: 16, name: 'The patrolman', way: 'guard', from: 'front' }, { type: 'runner', n: 2, from: 'front' }, { type: 'walker', n: 2, from: 'front' }],
      draws: { every: 2, cap: 7, total: 5, from: 'front' },
      say: [other(REKHA, 'I can give you light. It is the last of the power. Oh… there are so many.', 'tense'), other(REKHA, 'The big one is Shinde. He drove the patrol van. He brought me tea at four every morning.', 'sad')],
    },
    {
      kind: 'reach', at: [[5.5, 46.5]], r: 1.2, label: 'Rekha', goal: 'The gate is open. Go to Rekha at her door.',
      say: [other(REKHA, 'It is open. Go. No… wait. Come to the door for one minute, bhaiya.', 'sad')],
      parts: [other(REKHA, 'My son is six. Rohan. He is with my mother in Ghoti, the blue house by the school. Tell him I was at work.', 'sad')],
    },
    {
      kind: 'reach', at: [[7.6, 24], [7.5, 6]], r: 2, label: 'Way out', goal: 'Rekha is putting the lights out behind you. Run.',
      draws: { every: 2, cap: 6, total: 8, from: 'back' },
      say: [raj('I will tell him. Rekha, I will tell him myself.', 'sad'), other(REKHA, 'Then run. I will turn the lights off behind you, so they come to me.', 'warm')],
      parts: [other(REKHA, 'Past the bus now. Keep to the wall. Do not look back for me.', 'tense'), other(REKHA, 'This is tunnel control. All lanes clear. Drive safely.', 'warm')],
    },
  ],
};

// ---- South: the Kamshet tunnel ----

const SONALI = 'Sonali';

/** A wedding party that never came out, still swaying to the band's music. */
export const WEDDING_MISSION: Mission = {
  drums: [[10, 28], [5, 52]],
  out: 'You have the key and the bride. Back to the SUV',
  saves: 'saved:sonali',
  sleepers: [
    { type: 'walker', at: [5.8, 45.6] }, { type: 'walker', at: [6.2, 47.4] }, { type: 'walker', at: [5.7, 48.6] }, { type: 'walker', at: [6.8, 46.4] }, { type: 'walker', at: [5.9, 44.2] },
    { type: 'walker', at: [9.4, 24] }, { type: 'walker', at: [5, 30.4] }, { type: 'walker', at: [9.6, 34.6] }, { type: 'runner', at: [6, 38.4] },
  ],
  tasks: [
    {
      kind: 'reach', at: [[9.4, 12.4], [9.2, 21.6], [6.4, 34.4]], r: 1.4, prints: 'petals', lights: 'out', label: 'Petals', goal: 'Follow the marigold petals into the tunnel. Softly.',
      lure: { kind: 'speaker', at: [9.6, 58.4] },
      say: [lara('Somebody is getting married, Papa! Listen!', 'warm'), tanvi('Listen again, Raj. It is the same eight bars. Over and over.', 'tense')],
      parts: [
        raj('Marigolds. Rice. One gold sandal.'),
        raj('This is the wedding bus. They are all still here. In their best clothes.', 'sad'),
        raj('They are swaying, Tanvi. To the music. As long as it plays, they only sway.', 'tense'),
      ],
    },
    {
      kind: 'hold', at: [2.9, 35.6], r: 1.9, sec: 16, hush: true, label: 'The procession', goal: 'The wedding procession is coming back through. Get behind the lorry, and keep still.',
      rise: [
        { type: 'walker', at: [7.4, 50], by: [7.2, 9.4] }, { type: 'walker', at: [8.7, 50.6], by: [7.2, 9.4] }, { type: 'walker', at: [7.6, 52.2], by: [7.2, 9.4] },
        { type: 'walker', at: [8.9, 52.8], by: [7.2, 9.4] }, { type: 'runner', at: [8.2, 54.4], by: [7.2, 9.4] }, { type: 'walker', at: [7.7, 56], by: [7.2, 9.4] },
      ],
      say: [raj('Drums. No. Feet.', 'tense'), raj('They are dancing him to the door. They do not know that it is over.', 'sad')],
    },
    {
      kind: 'reach', at: [[9.4, 42.6]], r: 1.3, label: 'Knocking', goal: 'That knocking is not the band. Go and see where it comes from.',
      say: [raj('There. Three knocks, then nothing. Somebody is counting to ten between them.', 'tense')],
      parts: [other(SONALI, 'Is somebody there? Please be somebody. I am in the control room. I have been in here for two days.', 'tense')],
    },
    {
      kind: 'work', at: [[9.6, 58.4]], sec: 3, prop: 'speaker', rings: { sec: 46, range: 30 }, label: 'Loudspeaker', goal: 'Five uncles stand against her door. Turn up the music at the far end to draw them off.',
      say: [
        other(SONALI, 'Those are my uncles outside. They pushed me in here and stood in front of the door. They are still standing there.', 'sad'),
        raj('The band left a loudspeaker at the far end. If I turn that one up, they will go to it.'),
      ],
      parts: [raj('Come on, uncles. The party is over here.', 'sad')],
    },
    {
      kind: 'escort', at: [5.5, 46.5], to: [7.6, 20], who: { name: SONALI, look: 'woman' }, label: SONALI, goal: 'The door is clear. Fetch the bride, and the key to the slip road.',
      say: [other(SONALI, 'There is a board of keys in here. One says SLIP ROAD. Is that what you came for?'), raj('That, and you. Quick, while the song lasts.')],
    },
    {
      kind: 'clear', n: 14, wakes: true, label: 'The wedding party', goal: 'The music has died, and they have stopped swaying. Keep them away from her.',
      rise: [{ type: 'brute', hp: 16, name: 'The bandmaster', way: 'crier', from: 'back' }, { type: 'runner', n: 2, from: 'back' }, { type: 'walker', n: 2, from: 'back' }],
      draws: { every: 1.9, cap: 7, total: 6, from: 'back' },
      say: [other(SONALI, 'The battery. The music was on the lorry’s battery…', 'tense'), other(SONALI, 'That is the bandmaster. He would not stop playing. Even when they came in, he would not stop.', 'sad')],
    },
    {
      kind: 'work', at: [[13.9, 13]], sec: 2.5, prop: 'phone', label: 'Telephone', goal: 'A phone by the entrance is ringing. Sonali knows who it is. Pick it up for her.',
      draws: { every: 4, cap: 3, total: 3, from: 'back' },
      say: [other(SONALI, 'That is him. That is Kabir. He has called every hour, and I could hear it, and I could not reach it.', 'tense')],
      parts: [other('Kabir', 'Sonali? Sonali! I am at the hall in Pune. I am still in this stupid turban. Where are you?', 'warm')],
    },
    {
      kind: 'escort', at: [11.4, 12.6], to: [7.5, 4.6], who: { name: SONALI, look: 'woman' }, label: SONALI, goal: 'Take the bride out into the daylight.',
      draws: { every: 2.6, cap: 5, total: 6, from: 'back' },
      say: [other(SONALI, 'He waited. Two days, and he waited.', 'warm'), raj('Then let us not be late as well.', 'warm')],
    },
  ],
};

// ---- Coast: the night train in the Karbude tunnel ----

const NAIR = 'Nair';

/** The Konkan Night Mail, stopped in the dark with forty-one people in its last coach. */
export const TRAIN_MISSION: Mission = {
  drums: [[11, 29], [10, 50]],
  out: 'She is moving! Stand clear, and back to the SUV',
  saves: 'train:south',
  sleepers: [
    { type: 'walker', at: [2.6, 21.4] }, { type: 'walker', at: [1.9, 29.6] }, { type: 'walker', at: [3.2, 38.4] }, { type: 'walker', at: [10.6, 27] }, { type: 'walker', at: [10.9, 44] },
    { type: 'walker', at: [6.7, 25] }, { type: 'walker', at: [6.7, 38] }, { type: 'runner', at: [6.7, 42.6] }, { type: 'walker', at: [11, 53] },
  ],
  tasks: [
    {
      kind: 'reach', at: [[2.2, 17.4], [2, 33.6], [3.4, 50]], r: 1.4, lights: 'out', label: 'Night Mail', goal: 'Walk the length of the train to the last coach. Softly.',
      say: [
        other(NAIR, 'Who is that with the torch? This is Nair, loco pilot of the Night Mail. I am in the last coach, with my passengers.'),
        other(NAIR, 'Please walk softly, sir. The first two coaches are not empty.', 'tense'),
      ],
      parts: [
        raj('Coach S1. The berths are made up. Somebody’s chai is still on the table.', 'tense'),
        other(NAIR, 'Do not look into S2, sir. I locked it myself. There was nobody left to help in there.', 'sad'),
        other(NAIR, 'Forty-one passengers, sir. Yesterday it was forty. The new one is called Karbude, after the tunnel.', 'warm'),
      ],
    },
    {
      kind: 'work', at: [[3.7, 24.6], [9.8, 39.8], [3.7, 54.4]], sec: 3, prop: 'brake', loud: 5, label: 'Handbrakes', goal: 'The engine is good, but every coach is braked. Let off the three handbrakes.',
      say: [other(NAIR, 'When the signals died I put every handbrake on, as the book says. The book does not say who takes them off.')],
      parts: [
        other(NAIR, 'S1 is free! I felt her move!'),
        raj('S2 is off. Something inside knocked on the wall when I turned the wheel.', 'tense'),
        other(NAIR, 'S3 is free. Now we are a train again, sir.', 'warm'),
      ],
      rise: [{ type: 'walker', from: 'back' }],
    },
    {
      kind: 'escort', at: [6.7, 22.4], to: [5.2, 50.2], who: { name: 'Kashibai', look: 'elder' }, label: 'Kashibai', goal: 'An old woman is sitting alone in the first coach. Walk her to the others.',
      draws: { every: 7, cap: 3, total: 3, from: 'any' },
      say: [
        other('Kashibai', 'I went to the toilet, and when I came back everyone had moved. Nobody tells old people anything.'),
        raj('Come, Aaji. They have kept your seat.', 'warm'),
      ],
    },
    {
      kind: 'work', at: [[3.6, 10.5]], sec: 5.5, prop: 'engine', loud: 14, label: 'Engine', goal: 'Start the diesel, on the left side of the engine.',
      draws: { every: 2.4, cap: 5, total: 6, from: 'any' },
      say: [other(NAIR, 'Prime her until the needle moves, then hold the starter down. She is a grand old lady. She does not like to be hurried.')],
    },
    {
      kind: 'hold', at: [3.2, 9.6], r: 3.4, sec: 31, label: 'Brake pressure', goal: 'The brakes need air before she can roll. Keep them off the engine.',
      draws: { every: 2, cap: 7, from: 'any' },
      say: [other(NAIR, 'Five kilos of pressure, sir, and not before. I will watch the needle. You watch the platform.', 'tense')],
    },
    {
      kind: 'clear', n: 9, lights: 'on', label: 'Coach S2', goal: 'The lock on S2 has broken. Do not let them into the last coach.',
      rise: [{ type: 'brute', hp: 16, name: 'The ticket examiner', way: 'ears', at: [2.6, 34.8] }, { type: 'walker', at: [3, 45] }, { type: 'walker', at: [10.6, 34.8] }, { type: 'runner', n: 2, from: 'back' }],
      draws: { every: 2, cap: 7, total: 5, from: 'back' },
      say: [raj('The lights are on in the coaches. Nair, S2 is open!', 'tense'), other(NAIR, 'Mr Salvi will be the first one out. Thirty years on this train, and nobody ever travelled without a ticket.', 'sad')],
    },
    {
      kind: 'work', at: [[10.8, 3.4]], sec: 4, prop: 'brake', loud: 6, label: 'Points', goal: 'Set the points by the tunnel mouth, so she takes the line south.',
      draws: { every: 3, cap: 4, total: 4, from: 'back' },
      say: [other(NAIR, 'Pressure is five! One last thing. The points at the mouth are set for the siding. Pull the lever over to the right.')],
      parts: [other(NAIR, 'Main line south. Clear all the way to Karwar. Thank you, points.', 'warm')],
    },
  ],
};

// ---- Chapter 5: the house, held through the night ----

const KAKA = 'Patil kaka';

/** A farmhouse with its lamps out, and ten thousand of them coming down the highway. */
export const FARM_MISSION: Mission = {
  drums: [[10, 16], [16, 25]],
  out: 'It has passed. Back to the SUV',
  saves: 'saved:patil',
  tasks: [
    {
      kind: 'carry', from: [[3.2, 15.4], [22.2, 13.2], [21.6, 21.4]], to: [13, 11.4], prop: 'plank', label: 'Planks', goal: 'Bring three loads of planks in from the yard.',
      say: [
        other(KAKA, 'Put your headlights out! There is a crowd coming down the highway. Two kilometres long. I counted from the roof.', 'tense'),
        other(KAKA, 'A dark house, they walk past. So we make it dark, and we make it strong. Planks, driver!'),
      ],
      parts: [tanvi('I have the nails. Lara, count them out for me.'), other(KAKA, 'My father built these walls after the great flood. They will do.'), other(KAKA, 'Good wood. That was going to be my daughter’s wedding cot.')],
    },
    {
      kind: 'work', at: [[7, 12.6], [19, 11.4], [19, 18]], sec: 3, prop: 'board', shuts: [1, 2, 3], loud: 4, label: 'Boarded up', goal: 'Nail the planks across the three side doors.',
      say: [tanvi('Stand still to hammer, Raj. You always walk about when you hammer.')],
      parts: [lara('Forty-one nails left, Papa.'), raj('Next one. I can hear them now. Like rain, far away.', 'tense'), other(KAKA, 'Only the front and the back now. Where is my wife?')],
    },
    {
      kind: 'escort', at: [21, 22.6], to: [13, 12], who: { name: 'Patil kaki', look: 'elder' }, label: 'Patil kaki', goal: 'Patil kaki is out with her bullock, saying good night. Bring her in.',
      rise: [{ type: 'walker', n: 2, from: 'right' }],
      say: [other(KAKA, 'She is with Sarja. Our bullock. Forty years, and she says good night to him before she says it to me.'), other('Patil kaki', 'He has not eaten. He knows. Animals always know.', 'sad')],
    },
    {
      kind: 'work', at: [[13, 9.2], [10.4, 20.3]], sec: 3, prop: 'board', shuts: [0, 4], loud: 3, label: 'Boarded up', goal: 'Everyone is in. Shut the front and the back.',
      say: [tanvi('They are at the milestone, Raj. I can see the shapes of them.', 'tense')],
      parts: [other(KAKA, 'And now the lamps. All of them. Nobody speaks.', 'tense'), lara('Sheru, you too. Shh.', 'tense')],
    },
    {
      kind: 'hold', at: [13, 12.6], r: 7, sec: 25, hush: true, lights: 'out', label: 'Passing', goal: 'Stand still, or walk softly, until they have gone by.',
      rise: [{ type: 'walker', n: 5, from: 'left', by: true }, { type: 'walker', n: 4, from: 'right', by: true }, { type: 'runner', from: 'left', by: true }],
      say: [tanvi('Hold my hand, beta. Squeeze it if you are frightened.', 'tense'), other('Patil kaki', 'There goes the postman. There goes the schoolmaster. Everybody I know.', 'sad')],
    },
    {
      kind: 'hold', at: [13, 13], r: 8.6, sec: 49, breaks: [2], label: 'Hold the house', goal: 'Sarja has broken his rope, and his bell has told them. Hold the house and mend the boards.',
      draws: { every: 1.9, cap: 9, from: 'any' },
      say: [other(KAKA, 'That bell. That is Sarja’s bell! The fool has come looking for us!', 'tense'), raj('The right side is open! Tanvi, take everyone to the back wall!', 'tense')],
    },
    {
      kind: 'clear', n: 8, breaks: [0], label: 'At the door', goal: 'The front door is down. Throw them out of the house.',
      rise: [{ type: 'brute', hp: 20, name: 'The moneylender', way: 'guard', at: [13, 3.6] }, { type: 'walker', at: [11, 3] }, { type: 'walker', at: [15.2, 3] }, { type: 'runner', from: 'front' }],
      draws: { every: 2.2, cap: 7, total: 4, from: 'any' },
      say: [other(KAKA, 'Deshmukh, the moneylender! He always swore that he would come for this house!', 'tense')],
    },
    {
      kind: 'reach', at: [[13, 5.6]], r: 1.6, label: 'The road', goal: 'It has gone quiet. Go and look at the road.',
      say: [tanvi('Listen. Raj, listen.', 'calm')],
      parts: [raj('Empty. The whole highway. Kaka, I can hear frogs.', 'warm')],
    },
  ],
};

const SUBEDAR = 'Subedar Rathod';
const VEER = 'Veer';

/** The Colonel's father on his roof with a rifle older than he is, the Colonel's boy, and what Raj has to tell them. */
export const WADA_MISSION: Mission = {
  out: 'Say goodbye, and back to the SUV',
  saves: 'saved:rathod',
  tasks: [
    {
      kind: 'carry', from: [[22.6, 21.2], [4.2, 20]], to: [13, 11.4], prop: 'ammo', label: 'Cartridges', goal: 'The old man has five rounds left. Fetch the two boxes of cartridges from his yard.',
      draws: { every: 4, cap: 4, total: 7, from: 'any' }, cover: { every: 7, from: [13, 11] },
      say: [
        other(SUBEDAR, 'You are in my son’s car. We will talk about that. First, look behind you.', 'tense'),
        other(SUBEDAR, 'I have a rifle and five rounds. There are two boxes in the yard. Fetch!'),
      ],
      parts: [other(SUBEDAR, 'Good. This rifle is older than I am, and it shoots straighter.'), other(SUBEDAR, 'Now I can be of some use to you.', 'warm')],
    },
    {
      kind: 'work', at: [[21.2, 5.2]], sec: 10, prop: 'pump', loud: 7, label: 'Water', goal: 'They have had no water for two days. Work the pump by the well.',
      draws: { every: 2.4, cap: 6, total: 9, from: 'any' }, cover: { every: 3.4, from: [13, 11] },
      say: [other(VEER, 'We drank the flower water, uncle. There is no more flower water.', 'sad'), other(SUBEDAR, 'Go to the well. I will keep them off your back. Walk straight. Zigzags spoil my aim.')],
      parts: [other(SUBEDAR, 'Nine rounds, nine hits. Do not tell anyone that I am enjoying this.', 'warm')],
    },
    {
      kind: 'escort', at: [6.4, 3.4], to: [13, 12], who: { name: VEER, look: 'child' }, label: VEER, goal: 'Veer has run out to the SUV. Bring him back into the house.',
      rise: [{ type: 'runner', from: 'left' }, { type: 'walker', n: 2, from: 'front' }], cover: { every: 4, from: [13, 11] },
      say: [other(SUBEDAR, 'Veer? He was behind me! Where is the boy?', 'tense'), other(VEER, 'I am waiting for him to get out. He always sits for one minute before he gets out.', 'sad')],
    },
    {
      kind: 'hold', at: [13, 8.4], r: 5, sec: 31, label: 'The gate', goal: 'Every one of them in the village is awake. Hold the front of the house with the old man.',
      draws: { every: 1.5, cap: 8, from: 'any' }, cover: { every: 2.8, from: [13, 11] },
      say: [raj('He gave us his car, Veer. He is the reason that we are alive.', 'sad'), other(SUBEDAR, 'Forty of them on the road! Stand your ground, driver!', 'tense')],
    },
    {
      kind: 'clear', n: 7, label: 'At the gate', goal: 'The bugler has brought the rest of them. Put them down.',
      rise: [{ type: 'brute', hp: 18, name: 'The bugler', way: 'crier', at: [13, 2.4] }, { type: 'runner', n: 2, from: 'front' }],
      draws: { every: 2.4, cap: 6, total: 4, from: 'any' }, cover: { every: 4.4, from: [13, 11] },
      say: [other(SUBEDAR, 'That is Jadhav. We joined up on the same day. He played at my wedding. I… you do it. Please.', 'sad')],
    },
    {
      kind: 'work', at: [[15.4, 19.9]], sec: 5, prop: 'lamp', label: 'The lamp', goal: 'It is quiet. Light the lamp in front of the Colonel’s photograph.',
      say: [other(SUBEDAR, 'He is dead, is he not? You may say it. I have been a soldier for a long time.', 'sad'), raj('He went back in, sir, so that other people could get out. This was on the seat. It is his cap.', 'sad')],
      parts: [other(SUBEDAR, 'Then he died facing the right way. Stand with me, both of you. One minute.', 'sad')],
    },
  ],
};

const VASTAD = 'Vastad Mane';

/** A wrestling hall, its old master, a boy on the well, and the champion nobody ever put down. */
export const HALL_MISSION: Mission = {
  out: 'The hall is yours, Vastad. Back to the SUV',
  saves: 'saved:vastad',
  tasks: [
    {
      kind: 'reach', at: [[13, 11]], r: 1.4, label: 'The hall', goal: 'Lamps are lit in the wrestling hall. Get inside.',
      say: [other(VASTAD, 'Inside! Everybody inside! And take your shoes off. This is still a wrestling hall.'), lara('Papa, he said shoes off.')],
      parts: [other(VASTAD, 'There are hundreds of them behind you on the road. We hold this hall, or we do not see the morning.', 'tense')],
    },
    {
      kind: 'work', at: [[7, 12.6], [19, 11.4]], sec: 3, prop: 'board', shuts: [1, 2], loud: 4, label: 'Boarded up', goal: 'Nail the benches across the two side doors.',
      rise: [{ type: 'walker', from: 'left' }],
      say: [other(VASTAD, 'The benches are teak. Champions have sat on them. Break them up.')],
      parts: [other(VASTAD, 'You hammer like a taxi driver.'), raj('I am a taxi driver.', 'warm')],
    },
    {
      kind: 'escort', at: [21.6, 6.8], to: [13, 12], who: { name: 'Nandu', look: 'child' }, label: 'Nandu', goal: 'Nandu went out to the well for water and never came back. Fetch him.',
      rise: [{ type: 'walker', n: 2, from: 'right' }, { type: 'runner', from: 'front' }],
      say: [other(VASTAD, 'I have three boys left. Two are behind the cupboard. Nandu went for water.', 'tense'), other('Nandu', 'I am not crying. I was only sitting here.', 'sad')],
    },
    {
      kind: 'work', at: [[13, 9.2], [19, 18], [10.4, 20.3]], sec: 3, prop: 'board', shuts: [0, 3, 4], loud: 6, label: 'Boarded up', goal: 'They are in the yard. Shut the front, the right and the back.',
      draws: { every: 4, cap: 4, total: 5, from: 'front' },
      say: [tanvi('Raj, the yard is filling up!', 'tense')],
      parts: [tanvi('Front is shut!', 'tense'), other(VASTAD, 'One more! Behind you, by the weights!', 'tense'), raj('That is all of them. Now let them knock.')],
    },
    {
      kind: 'hold', at: [13, 14.4], r: 8.6, sec: 46, label: 'Hold the hall', goal: 'Hold the hall. Mend every door they beat on.',
      draws: { every: 1.8, cap: 9, from: 'any' },
      say: [other(VASTAD, 'Feet apart. Breathe. A wrestler does not run round the pit, taxi driver. He goes where he is needed.', 'tense')],
    },
    {
      kind: 'work', at: [[4, 23.4]], sec: 2.5, prop: 'gong', rings: { sec: 26, range: 40 }, breaks: [4], label: 'The gong', goal: 'Out by the back. Ring the gong in the yard, and draw them off the doors.',
      draws: { every: 3.4, cap: 6, from: 'front' },
      say: [other(VASTAD, 'The gong! They come to a gong like pupils. Ring it, and then get away from it!', 'tense')],
      parts: [other(VASTAD, 'Look at them go. Forty years I have been ringing that gong to make boys come running.', 'sad')],
    },
    {
      kind: 'clear', n: 7, label: 'The champion', goal: 'Ranjit has not gone to the gong. He has come home to his pit. End it.',
      rise: [{ type: 'brute', hp: 24, name: 'Ranjit the champion', way: 'bull', at: [13, 14] }],
      draws: { every: 2.6, cap: 6, total: 6, from: 'back' },
      say: [other(VASTAD, 'Ranjit. My Ranjit. He won the silver mace three years running. Nobody has ever put him down.', 'sad'), raj('Forgive me, Vastad.', 'sad')],
    },
    {
      kind: 'hold', at: [13, 13.6], r: 6.5, sec: 14, hush: true, lights: 'out', label: 'Silence', goal: 'The gong has stopped. Lamps out, and not a sound, until the last of them have gone by.',
      rise: [{ type: 'walker', n: 4, from: 'left', by: true }, { type: 'walker', n: 3, from: 'right', by: true }],
      say: [other(VASTAD, 'Lamps out. One minute of silence. For him, and for us.', 'sad')],
    },
  ],
};

const DONA = 'Dona Philomena';

/** An old house in Goa, storm shutters, a gramophone in the garden, and letters from Lisbon. */
export const VILLA_MISSION: Mission = {
  drums: [[15, 16], [14, 19]],
  out: 'They have gone down to the beach. Back to the SUV',
  saves: 'saved:dona',
  tasks: [
    {
      kind: 'reach', at: [[13, 11]], r: 1.4, label: 'The villa', goal: 'An old woman is waving a lamp from the big house. Get everyone inside.',
      say: [other(DONA, 'Not on the flower beds, please! Come round by the front, like guests!'), tanvi('She is wearing pearls, Raj. It is one in the morning.')],
      parts: [other(DONA, 'They come up from the beach at one, every night. You are just in time for the storm shutters.')],
    },
    {
      kind: 'carry', from: [[21.4, 21.6], [3.2, 16.4]], to: [13, 12], prop: 'plank', label: 'Shutters', goal: 'The storm shutters are out in the garden. Bring both loads in.',
      rise: [{ type: 'walker', from: 'right' }],
      say: [other(DONA, 'My husband took them down for painting. In 1998. They are still by the boat.')],
      parts: [other(DONA, 'Mind the piano!'), other(DONA, 'Good. He always said that he would finish that job.', 'warm')],
    },
    {
      kind: 'work', at: [[7, 12.6], [19, 11.4], [19, 18], [10.4, 20.3]], sec: 2.5, prop: 'board', shuts: [1, 2, 3, 4], loud: 4, label: 'Shuttered', goal: 'Fit the storm shutters over the four garden doors.',
      draws: { every: 6, cap: 3, total: 3, from: 'back' },
      say: [lara('Can I play the piano while Papa hammers?'), tanvi('No, beta. Definitely not.', 'tense')],
      parts: [other(DONA, 'That one sticks. Hit it as if it owed you money.'), raj('Two. There are lights on the beach. No. Eyes.', 'tense'), other(DONA, 'One left, by the kitchen.'), other(DONA, 'Now they will want music.')],
    },
    {
      kind: 'work', at: [[4, 19.6]], sec: 2.5, prop: 'gramophone', rings: { sec: 34, range: 40 }, label: 'Gramophone', goal: 'They cannot leave a song alone. Wind up the gramophone in the garden.',
      rise: [{ type: 'walker', n: 4, from: 'back' }],
      say: [other(DONA, 'My fado record, side one. It lasts exactly as long as a prayer. Put it on, and come straight back in.')],
      parts: [raj('They have stopped. They are all just… listening.', 'tense')],
    },
    {
      kind: 'work', at: [[13, 9.2]], sec: 3, prop: 'board', shuts: [0], loud: 0, label: 'Front door', goal: 'Back inside while the record plays. Shut the front door behind you.',
      say: [tanvi('Run, Raj, run! It is a short song!', 'tense')],
      parts: [other(DONA, 'And now the lamps, children.')],
    },
    {
      kind: 'hold', at: [13, 12], r: 7, sec: 21, hush: true, lights: 'out', label: 'Listening', goal: 'The song is over. Stand still, or walk softly, while they look for the singer.',
      rise: [{ type: 'walker', n: 5, from: 'left', by: true }, { type: 'walker', n: 3, from: 'right', by: true }],
      say: [other(DONA, 'She sang that for us at the club in 1955. I wore green.', 'warm'), lara('Mumma, somebody is breathing outside the window.', 'tense')],
    },
    {
      kind: 'hold', at: [13, 13], r: 8.6, sec: 47, breaks: [1], label: 'Hold the villa', goal: 'The shutter by the piano has fallen on the keys. Hold the house.',
      draws: { every: 1.9, cap: 9, from: 'any' },
      say: [other(DONA, 'B flat. It has always been a very loud B flat.', 'tense'), raj('Left side! They are through the left side!', 'tense')],
    },
    {
      kind: 'escort', at: [7.4, 18.8], to: [13, 11], who: { name: DONA, look: 'elder' }, label: DONA, goal: 'Dona Philomena has gone back for her letters. Bring her away from the windows.',
      draws: { every: 4, cap: 4, total: 5, from: 'any' },
      say: [other(DONA, 'My son writes from Lisbon. Every month for twenty years. I am not leaving them for those people to stand on.', 'sad')],
    },
    {
      kind: 'clear', n: 7, breaks: [0], label: 'Last post', goal: 'Somebody has walked straight through the front door. Stop him.',
      rise: [{ type: 'brute', hp: 20, name: 'The postman', way: 'ears', at: [13, 3.6] }, { type: 'walker', n: 2, from: 'front' }],
      draws: { every: 2.4, cap: 7, total: 4, from: 'any' },
      say: [other(DONA, 'Oh. That is Caetano. He brought me every one of those letters. He never once came in without knocking.', 'sad')],
    },
  ],
};

// ---- Chapter 8: the last night at the camp ----

const MAJOR = 'Major Kavita';
const MORE = 'Havaldar More';

/** The lorry with the siren on its roof: past everything that has come to listen, and then the quiet. */
export const SIREN_MISSION: Mission = {
  drums: [[15, 13], [13, 21], [16, 8]],
  out: 'Back to the car. The camp needs us!',
  saves: 'clue:observer',
  sleepers: [
    { type: 'walker', at: [16.3, 22.9] }, { type: 'walker', at: [15.2, 25.6] }, { type: 'walker', at: [16.4, 30.6] }, { type: 'walker', at: [22.5, 20.6] }, { type: 'runner', at: [23.7, 24.1] },
    { type: 'walker', at: [23.9, 28.7] }, { type: 'walker', at: [13.6, 29.4] }, { type: 'walker', at: [15.4, 18.2] }, { type: 'walker', at: [7.4, 21] }, { type: 'walker', at: [20.4, 18.4] }, { type: 'walker' }, { type: 'walker' },
  ],
  tasks: [
    {
      kind: 'reach', at: [[5.4, 9.4], [10.2, 17], [11, 23.6]], r: 1.6, label: 'Quietly', goal: 'They are listening to the siren. Walk softly through the jam to the clearing.',
      lure: { kind: 'siren', at: [19.4, 25] },
      say: [tanvi('Engine running, lights off. I can see you, Raj. I can see all of them.', 'tense'), raj('They are standing round it like people waiting for a train.', 'tense')],
      parts: [raj('Not one of them has turned its head.', 'tense'), raj('Fresh tyre marks. This lorry came here tonight.'), raj('Three chairs. Three cups. The tea is still warm.', 'tense')],
    },
    {
      kind: 'work', at: [[13.6, 25.2]], sec: 7, prop: 'radio', label: 'Their radio', goal: 'Somebody is talking on the radio by their table. Listen.',
      say: [{ who: 'narrator', text: '“Station three, this is Control. Report, please. What is the time to failure?”' }, raj('The chairs are all facing our camp.', 'tense')],
      parts: [raj('They are not asking if we are alive. They are asking how long it takes.', 'tense')],
    },
    {
      kind: 'work', at: [[17.1, 27.9], [21.7, 26.4], [19.4, 21.4]], sec: 4.5, prop: 'siren', label: 'Batteries', goal: 'The siren runs off three battery cases round the lorry. Go in among them, and pull every switch.',
      say: [tanvi('Whatever that radio is, leave it. Cut the siren and come back to me.', 'tense'), raj('Three batteries. Somebody did not want this to be easy.', 'tense')],
      parts: [raj('One. I could have touched his sleeve.', 'tense'), raj('When it stops, they will have nothing left to listen to. Only me.', 'tense'), raj('…Quiet.', 'tense')],
    },
    {
      kind: 'clear', n: 13, label: 'Awake', goal: 'They have all turned round. Put them down.', lure: 'stop', wakes: true,
      rise: [{ type: 'brute', hp: 22, name: 'The lorry driver', way: 'bull', at: [21.6, 31.8] }, { type: 'runner', from: 'back' }],
      draws: { every: 2.4, cap: 8, total: 5, from: 'back' },
      say: [tanvi('Raj. Raj, they have all turned round.', 'tense'), raj('The big one was in the cab. He still has his seat belt on.', 'tense')],
    },
    {
      kind: 'carry', from: [[17.4, 20.8], [21.2, 20.9], [12.4, 27.4]], to: [13, 2.2], prop: 'box', label: 'Medicine', goal: 'The lorry is full of medicine. Carry three boxes to the SUV for Dr Farah.',
      draws: { every: 3.4, cap: 4, total: 9, from: 'back' },
      say: [raj('Bandages. Plasma. Adrenaline. They had all this in here, and they sat outside and drank tea.', 'tense'), tanvi('Bring it. Dr Farah was cutting up bedsheets this morning.')],
      parts: [tanvi('One. That is two hundred bandages, Raj.', 'warm'), tanvi('There are more of them, coming down the road behind you.', 'tense'), tanvi('That is all of it. Get in, get in!', 'tense')],
    },
    {
      kind: 'hold', at: [13, 3.6], r: 4.4, sec: 22, label: 'The engine', goal: 'The engine will not catch. Keep them off the SUV until Tanvi gets it going.',
      draws: { every: 1.6, cap: 7, from: 'any' },
      say: [tanvi('No. No, no, no. She has flooded. Half a minute, Raj!', 'tense'), raj('You can have half a minute. You can’t have more.', 'tense')],
    },
  ],
};

/** Then everything that was walking to the siren gets to the wire instead. */
export const LAST_STAND_MISSION: Mission = {
  drums: [[16, 11], [16, 18], [10, 19]],
  out: 'It is over. Go to them, Raj',
  tasks: [
    {
      kind: 'carry', from: [[4.7, 23.6], [4.7, 27.2], [21.6, 29.6]], to: [13.2, 6.6], prop: 'ammo', label: 'Ammunition', goal: 'Carry three boxes of ammunition from the stores to the gate.',
      say: [
        other(MAJOR, 'All hands to the gate! Every one of them from here to the hills heard that siren, and they are still coming.', 'tense'),
        other(MORE, 'Boxes on the army truck, Raj! And one by your car!'),
      ],
      parts: [other(MORE, 'That is the rifles fed.'), other(MORE, 'Keep them coming!'), other(MAJOR, 'Good. Now nobody shoots until I say.', 'tense')],
    },
    {
      kind: 'work', at: [[6.6, 3.4], [21.6, 3.2]], sec: 3.5, prop: 'wire', loud: 6, label: 'Wire', goal: 'The wire is loose on both sides of the gate. Twist it tight.',
      draws: { every: 5, cap: 3, total: 4, from: 'front' },
      say: [tanvi('Lara is with Dr Farah. Sheru is on her feet, and he won’t move. Go on. I have the wrench.', 'warm')],
      parts: [tanvi('Mine is done. Yours looks like knitting.', 'warm'), raj('Here they come.', 'tense')],
    },
    {
      kind: 'hold', at: [14, 7.4], r: 5.6, sec: 39, label: 'The gate', goal: 'Hold the gate with the soldiers.',
      draws: { every: 1.5, cap: 9, from: 'front' }, cover: { every: 3.6, from: [14, 1] },
      say: [other(MAJOR, 'Now! Pick your target! Raj, whatever gets past the rifles is yours!', 'tense')],
    },
    {
      kind: 'work', at: [[16, 4.9]], sec: 5, prop: 'crank', loud: 9, lights: 'out', label: 'Generator', goal: 'The lights are gone, and so are the rifles. Get the generator back.',
      draws: { every: 2.2, cap: 7, from: 'front' },
      say: [other(MORE, 'The generator! It did not fail, Raj. The fuel line has been cut. Cut, with a knife!', 'tense'), raj('Cut by who?', 'tense')],
      parts: [other(MORE, 'She lives! Lights, lights, lights!', 'warm')],
    },
    {
      kind: 'escort', at: [11, 9.4], to: [19.6, 23.4], who: { name: MAJOR, look: 'soldier', hurt: true }, label: MAJOR, goal: 'The Major is hurt. Walk her to the medical tent at the back.', lights: 'on',
      draws: { every: 3.2, cap: 5, total: 8, from: 'any' }, cover: { every: 5, from: [14, 1] },
      say: [other(MAJOR, 'It is my leg. It is only my leg. Stop looking at me like that and watch the lane.', 'tense'), other(MAJOR, 'I saw him, Raj. By the generator. A man in a white suit. Inside my wire.', 'tense')],
    },
    {
      kind: 'work', at: [[8, 23.2]], sec: 3, prop: 'gong', rings: { sec: 26, range: 40 }, label: 'Mess gong', goal: 'They are among the tents, with the children. Beat the mess gong, and bring them to you.',
      rise: [{ type: 'walker', at: [8.6, 10.6] }, { type: 'walker', at: [19.6, 15.4] }, { type: 'walker', at: [8.2, 18.6] }, { type: 'runner', at: [19.4, 10.4] }],
      say: [lara('Papa! They are outside our tent! Sheru is growling!', 'tense'), raj('Get under the bed, beta. Papa is going to make a lot of noise.', 'tense')],
      parts: [other('Bhau', 'Supper is served, you ugly devils!', 'tense')],
    },
    {
      kind: 'clear', n: 11, label: 'In the camp', goal: 'The man in white has come in with them. Put him down before he gets to the tents.',
      rise: [{ type: 'brute', hp: 24, name: 'The man in white', way: 'guard', at: [14, 12.6] }, { type: 'runner', n: 2, from: 'front' }],
      draws: { every: 1.8, cap: 8, total: 9, from: 'front' }, cover: { every: 5, from: [14, 1] },
      say: [raj('A white suit. A number on his chest. Nobody bit this one. He did it to himself.', 'tense')],
    },
    {
      kind: 'work', at: [[14, 3]], sec: 4.5, prop: 'winch', loud: 8, moves: { kind: 'gate', at: [14, -0.75], wide: 4.6, high: 1.3, since: 1 }, label: 'The gate', goal: 'The gate is hanging open. Winch it shut.',
      draws: { every: 2, cap: 7, from: 'front' }, cover: { every: 4, from: [14, 1] },
      say: [other(MORE, 'The gate, Raj! He opened it from the inside! Winch it shut!', 'tense')],
      parts: [other(MORE, 'Shut! It is shut!', 'warm')],
    },
    {
      kind: 'hold', at: [14, 7.6], r: 6, sec: 39, dawn: true, label: 'Until sunrise', goal: 'One more minute until the sun comes up. Stand with them.',
      draws: { every: 1.6, cap: 9, from: 'any' }, cover: { every: 3, from: [14, 1] },
      say: [tanvi('Move over. I have a wrench, and I am very angry.', 'tense'), raj('Look at the sky, Tanvi. It is going grey.', 'warm')],
    },
  ],
};
