import type { FootLevel } from '../systems/foot';
import type { Step } from '../systems/footTasks';
import type { Line } from './campaign';

/**
 * What there is to do at each stop on foot, step by step (the rules are in systems/footTasks.ts).
 * Every stop is a small story of its own: somebody needs something, it goes wrong, and Raj gets it
 * done. Places are in metres on the level's floor: x across from the left, y in from the entrance.
 */

type Mission = Pick<FootLevel, 'tasks' | 'out' | 'sleepers' | 'saves' | 'drums'>;

const raj = (text: string, mood?: Line['mood']): Line => ({ who: 'raj', text, mood });
const tanvi = (text: string, mood?: Line['mood']): Line => ({ who: 'tanvi', text, mood });
const lara = (text: string, mood?: Line['mood']): Line => ({ who: 'lara', text, mood });
const kavita = (text: string, mood?: Line['mood']): Line => ({ who: 'kavita', text, mood });
const other = (name: string, text: string, mood?: Line['mood']): Line => ({ who: 'survivor', name, text, mood });
const walkers = (n: number): NonNullable<Step['rise']>[number] => ({ type: 'walker', n });

// ---- Chapter 1: Mumbai ----

/** The flat: pack, look out of the window as the power goes, hold the door, and Desai aunty. */
export const FLAT_MISSION: Mission = {
  out: 'Out by the front door. Quietly.',
  tasks: [
    {
      kind: 'find', n: 3, label: 'Grabbed', goal: 'Grab your phone, the torch and Lara’s inhaler.',
      say: [tanvi('Your phone is by the bed. I will dress Lara.'), lara('My inhaler is on my shelf, Papa. The blue one.'), tanvi('And the torch is in the kitchen. Second drawer.')],
    },
    {
      kind: 'carry', from: [[10, 11.6], [9.6, 12.6]], to: [6, 15.4], prop: 'water', label: 'Water', goal: 'Carry the two water cans from the kitchen to the front door.',
      say: [tanvi('Water, Raj. Both cans. We do not know when we will see a tap again.')],
      parts: [raj('Leave the albums. Take the photo from the fridge.'), lara('I have packed my colours, Papa. Only the good ones.')],
    },
    {
      kind: 'reach', at: [[10.6, 4.6]], r: 1.3, lights: 'out', label: 'Window', goal: 'The power is gone. Look out of the window.',
      say: [lara('Mumma! The lights!', 'tense'), tanvi('Shh. Come here, beta. Raj, what is happening down there?', 'tense')],
    },
    {
      kind: 'reach', at: [[6, 17.2]], r: 0.9, label: 'Peephole', goal: 'Something is scratching at the front door. Look through the peephole.',
      say: [raj('People are running. No. People are chasing people.', 'tense'), tanvi('Raj. The door.', 'tense')],
      parts: [raj('It is Desai aunty, from across the landing. Her saree is… Tanvi, take Lara to the bedroom.', 'tense')],
    },
    {
      kind: 'hold', at: [6, 17.2], r: 1.1, sec: 8, knocks: true, label: 'Hold it shut', goal: 'She is pushing. Put your weight against the door.',
      say: [other('Desai aunty', 'Raj… beta… open…', 'sad'), tanvi('She does not sound right. Raj, do not open it!', 'tense')],
    },
    {
      kind: 'clear', n: 1, label: 'Desai aunty', goal: 'The door gives. Keep her away from Lara.',
      rise: [{ type: 'walker', breaksIn: true, hp: 5, name: 'Desai aunty' }],
      say: [raj('Aunty, stop! It is me, Raj!', 'tense')],
    },
  ],
};

/** The stairwell: past the sleepers, the lights back on, and they come up from the lobby. */
export const STAIRWELL_MISSION: Mission = {
  out: 'Down to the lobby!',
  sleepers: [{ type: 'walker', at: [2.4, 14.6] }, { type: 'walker', at: [6.7, 17.4] }],
  tasks: [
    {
      kind: 'reach', at: [[1.3, 4.4], [7.7, 6.2]], r: 1.2, label: 'Doors', goal: 'Knock at the neighbours’ doors on your way.',
      say: [tanvi('Knock, Raj. We cannot just walk past them.'), raj('Joshi uncle first. Then the Kulkarnis.')],
      parts: [other('Joshi uncle', 'Go away! I have called the police! I called them four times!', 'tense'), raj('The Kulkarnis’ door is open. There is nobody inside. The stove is still on.', 'sad')],
    },
    {
      kind: 'reach', at: [[4.5, 12.6]], r: 1.6, label: 'Third floor', goal: 'Down to the next landing. Walk softly past anyone who is standing still.',
      say: [tanvi('We are three steps behind you.'), raj('Two of them on the landing. They are just… standing there.', 'tense'), tanvi('Then do not run. Let them stand.', 'tense')],
    },
    {
      kind: 'work', at: [[8.3, 15.6]], wall: [[9, 15.6]], sec: 4, prop: 'fuse', loud: 5, label: 'Fuse box', goal: 'Get the stair lights back at the fuse box.',
      say: [lara('Papa, I cannot see my feet.'), raj('The fuse box is on this landing. Give me a minute.')],
      lights: 'out',
    },
    {
      kind: 'clear', n: 5, label: 'On the stairs', lights: 'on', goal: 'The light brings them up from the lobby. Hold the stairs.',
      rise: [{ type: 'walker', at: [3, 27] }, { type: 'walker', at: [6, 28] }, { type: 'runner', at: [4.5, 29.5] }],
      draws: { every: 3, cap: 4, total: 3, from: 'back' },
      say: [tanvi('Raj. Feet on the stairs. A lot of feet.', 'tense'), raj('Behind me, both of you!', 'tense')],
    },
    {
      kind: 'reach', at: [[4.5, 27.4]], r: 1.6, label: 'First floor', goal: 'Keep going down. The lobby is one floor away.',
      say: [lara('Is Desai aunty going to be all right?', 'sad'), tanvi('Count the steps with me, beta. One. Two.', 'sad')],
      draws: { every: 5, cap: 3, total: 3, from: 'front' },
    },
  ],
};

/** The lobby and the parking: the keys, the shutter, the toolbox, a flat battery, and an alarm. */
export const APARTMENT_MISSION: Mission = {
  out: 'It starts! Everyone into the SUV!',
  tasks: [
    {
      kind: 'find', n: 1, label: 'Keys', goal: 'Colonel Rathod’s keys are in the society office, on the left.',
      say: [tanvi('The society office. He ran in there when the sirens started.'), raj('Rathod sahib? …Sorry, sir. I need your keys.', 'sad')],
    },
    {
      kind: 'work', at: [[14.4, 9.6]], sec: 6, prop: 'crank', loud: 11, moves: { kind: 'shutter', at: [11, 11], wide: 6, high: 2.94, bars: true }, label: 'Shutter', goal: 'Crank the parking shutter up by hand.',
      draws: { every: 2.6, cap: 4, total: 5, from: 'back' },
      say: [raj('The shutter motor is dead. There is a hand crank on this side.'), tanvi('It screams, Raj. The whole parking will hear it.', 'tense')],
    },
    {
      kind: 'find', n: 2, label: 'Toolbox', goal: 'Fetch Tanvi’s toolbox from her bay, at the back on the right.',
      say: [tanvi('My bay is at the back, on the right. The red box. Not the grey one, the grey one is Joshi’s.')],
    },
    {
      kind: 'carry', from: [[2.4, 26.7]], sits: [[1.8, 25.5, 0.5]], to: [13, 28.4], prop: 'battery', label: 'Battery', goal: 'The SUV’s battery is flat. Carry one across from the taxi.',
      say: [tanvi('The Colonel’s battery is dead. Take the one out of your taxi. She will not mind.'), raj('Eleven years, that taxi. Sorry, old girl.', 'sad')],
    },
    {
      kind: 'hold', at: [13, 27.6], r: 4.6, sec: 26, label: 'Tanvi needs', goal: 'Tanvi is fitting the battery. Keep them off her.',
      draws: { every: 2, cap: 7, from: 'front' },
      say: [lara('Papa, a car is shouting!', 'tense'), tanvi('Somebody’s alarm. Give me a minute, Raj. Red to red, black to black.', 'tense')],
    },
  ],
};

// ---- Fuel ----

/** The pumps: cans in the shop, the station's own generator, a hose that fills slowly, and the way back. */
export const PUMP_MISSION: Mission = {
  drums: [[8, 14], [21, 19], [18, 7]],
  out: 'Enough fuel! Back to the SUV',
  sleepers: [{ type: 'walker', at: [4, 20] }, { type: 'walker', at: [13, 21] }],
  tasks: [
    {
      kind: 'find', n: 2, label: 'Empty cans', goal: 'Find two empty fuel cans around the station.',
      say: [tanvi('The underground tank is still half full. I can see the dipstick from here.'), raj('Then I need something to put it in.')],
    },
    {
      kind: 'work', at: [[14.6, 23.4]], sec: 5, prop: 'crank', loud: 12, label: 'Generator', goal: 'Start the station’s generator behind the shop.',
      draws: { every: 2.6, cap: 5, total: 6, from: 'back' },
      say: [raj('There is a generator behind the shop. One good crank and the pumps wake up.'), lara('And the bad people wake up too?', 'tense')],
    },
    {
      kind: 'hold', at: [13, 8.2], r: 3.6, sec: 29, label: 'Filling', goal: 'The middle pump is running. Stay by the hose.',
      draws: { every: 1.9, cap: 7, from: 'any' },
      say: [tanvi('It is running! Slowly. Do not leave the hose.'), raj('Twenty litres. Come on, come on…', 'tense')],
    },
    {
      kind: 'carry', from: [[11.6, 8], [14.4, 8]], to: [13, 2.6], prop: 'can', label: 'Full cans', goal: 'Carry both cans to the SUV.',
      draws: { every: 4, cap: 4, total: 6, from: 'back' },
      say: [tanvi('Bring them both. I have the cap off.')],
      parts: [tanvi('One. Go back for the other, quick!', 'tense'), tanvi('That will take us over the ghat.')],
    },
  ],
};

// ---- Wrecks across the road ----

/** The first roadblock: jacks, the winch on three wrecks, a man with a broken leg, and the lorry's driver. */
export const ROADBLOCK_MISSION: Mission = {
  drums: [[10, 14], [15, 20], [15, 8]],
  out: 'The lane is clear. Back to the SUV',
  saves: 'saved:imran',
  tasks: [
    {
      kind: 'find', n: 2, label: 'Jacks', goal: 'Wrecks block every lane. Find two car jacks in the boots.',
      say: [tanvi('With two jacks and the winch I can make us one lane. Just one.'), raj('One is all I need.')],
    },
    {
      kind: 'work', at: [[10.6, 8.6], [15.4, 13], [10.4, 18]], sec: 3.5, prop: 'winch', loud: 9, label: 'Wrecks', goal: 'Hook the winch to three wrecks and haul them aside.',
      draws: { every: 2.8, cap: 6, total: 12 },
      say: [tanvi('Hook on low, by the axle. Then crank until it moves.')],
      parts: [tanvi('That is one! Two more like that.'), raj('There is a baby seat in this one. Empty. Thank God, empty.', 'sad'), tanvi('That is our lane. Come back, Raj.')],
    },
    {
      kind: 'escort', at: [15.8, 25], to: [13, 3.2], who: { name: 'Imran', look: 'man', hurt: true }, label: 'Imran', goal: 'Someone is hiding between the lorries. Walk him out.',
      draws: { every: 4.5, cap: 4, total: 6 },
      say: [other('Imran', 'Bhai! Here! Between the lorries!', 'tense'), other('Imran', 'My brother’s car is on your side of the jam. I cannot run on this leg.')],
    },
    {
      kind: 'clear', n: 8, label: 'Still standing', goal: 'The lorry’s driver is up. Put him down before Tanvi pulls through.',
      rise: [{ type: 'brute', hp: 12, from: 'back', name: 'The lorry driver', way: 'bull' }, { type: 'walker', n: 4, from: 'back' }, { type: 'runner', n: 2, from: 'back' }],
      say: [lara('Papa! The big one is getting up!', 'tense')],
    },
  ],
};

/** The second one, at night and crowded: too many to fight, so a lorry's horn pulls them away. */
export const ROADBLOCK_NIGHT_MISSION: Mission = {
  drums: [[16, 10], [16, 22]],
  out: 'Go, go! Back to the SUV',
  sleepers: [{ type: 'walker' }, { type: 'walker' }, { type: 'walker' }, { type: 'walker' }, { type: 'walker' }, { type: 'runner' }],
  tasks: [
    {
      kind: 'reach', at: [[5.4, 10], [10.6, 17], [21.4, 20]], r: 1.6, label: 'Quietly', goal: 'They are asleep on their feet. Walk softly to the lorry on the far side.',
      say: [tanvi('There must be fifty of them up here. All standing still.', 'tense'), raj('Then I will not wake them. Engine off. Lights off.'), lara('Walk on your toes, Papa.')],
      parts: [raj('They sleep standing up. Like horses.', 'tense'), raj('One of them is still holding a tiffin box.', 'sad'), raj('This is the lorry. The key is still in it.')],
    },
    {
      kind: 'work', at: [[20.95, 27.5]], wall: [[21.85, 27.5]], sec: 3, prop: 'panel', loud: 4, label: 'Horn', goal: 'The horn will pull them to it. Wire it to stay on.',
      rings: { sec: 34, range: 34 },
      say: [raj('If this horn sticks, every one of them will come to it.'), tanvi('And you will be next to it. Have you thought about that part?', 'tense')],
    },
    {
      kind: 'work', at: [[10.4, 9], [15.6, 14]], sec: 5, prop: 'winch', loud: 3, label: 'Wrecks', goal: 'Run back while the horn holds them. Winch the two wrecks aside.',
      say: [raj('It worked. Go, go, go.', 'tense')],
      parts: [tanvi('One. Do not look at them. Look at the hook.', 'tense'), tanvi('That is wide enough!', 'tense')],
    },
    {
      kind: 'clear', n: 11, label: 'Coming back', goal: 'The horn has died, and they are coming back. Hold the gap.',
      rise: [{ type: 'runner', n: 2, from: 'back' }, { type: 'brute', from: 'back' }],
      draws: { every: 1.6, cap: 7, total: 9, from: 'back' },
      say: [tanvi('The horn stopped. Raj, the horn stopped!', 'tense')],
    },
  ],
};

// ---- The supermarket ----

/** Dark aisles full of sleepers, the lights, a girl in the stock room, and a shutter that comes down. */
export const MALL_MISSION: Mission = {
  out: 'The shutter is up! Back to the SUV',
  saves: 'saved:sana',
  sleepers: [{ type: 'walker', at: [8, 18.2] }, { type: 'walker', at: [16, 18.4] }, { type: 'walker', at: [4.2, 28.8] }, { type: 'walker', at: [19, 28.6] }, { type: 'runner', at: [12, 28.4] }],
  tasks: [
    {
      kind: 'find', n: 1, lights: 'out', label: 'Found', goal: 'No power in here. Search for Lara’s inhaler by torchlight.',
      say: [tanvi('Pharmacy shelves are always at the back.'), raj('Some of them are asleep in the aisles. I will go softly.', 'tense'), lara('The blue ones, Papa. Please.')],
    },
    {
      kind: 'work', at: [[12, 30.75]], wall: [[12, 31.45]], sec: 4.5, prop: 'fuse', loud: 6, label: 'Mains', goal: 'Something is knocking behind the stock room door. Get the mains back on.',
      say: [other('Sana', 'Hello? Is somebody there? The door is electric. I cannot open it!', 'tense'), raj('Hold on. I will find the switch.')],
    },
    {
      kind: 'clear', n: 8, lights: 'on', label: 'In the aisles', goal: 'The lights woke the whole shop. Clear the aisles.',
      draws: { every: 1.8, cap: 7, total: 8, from: 'back' },
      say: [tanvi('Raj! The whole shop just lit up. I can see them from here!', 'tense')],
    },
    {
      kind: 'escort', at: [20.6, 31], to: [12, 4], who: { name: 'Sana', look: 'woman' }, label: 'Sana', goal: 'Walk Sana from the stock room to the tills.',
      draws: { every: 5, cap: 3, total: 4, from: 'left' },
      say: [other('Sana', 'Two days I have been in there. I only came for the night shift.', 'sad')],
    },
    {
      kind: 'find', n: 2, label: 'Fuel', goal: 'Sana says there is fuel on the shelves. Find a can of it.',
      say: [other('Sana', 'We keep fuel for the generator on the shelves. Take it. Nobody is counting.')],
    },
    {
      kind: 'work', at: [[14.6, 3.4]], sec: 9, prop: 'crank', loud: 14, moves: { kind: 'shutter', at: [12, -0.02], wide: 3.86, high: 2.74, since: 3 }, label: 'Shutter', goal: 'The front shutter has come down. Crank it open.',
      rise: [{ type: 'brute', hp: 12, name: 'The night manager', way: 'ears', from: 'back' }],
      draws: { every: 2.2, cap: 7, total: 12, from: 'back' },
      say: [raj('The shutter! It fell when the power came back.', 'tense'), other('Sana', 'That is Mr Shetty. The manager. He was always the last to leave.', 'tense')],
      parts: [other('Sana', 'Go, bhaiya. My father comes with the milk van at first light. I will wait on the roof.', 'warm')],
    },
  ],
};

// ---- The gates ----

/** The yard outside the camp: the parts, a battery from the army truck, and the longest minute. */
export const GATES_MISSION: Mission = {
  drums: [[8, 15], [21, 6], [6, 17]],
  out: 'The generator is running! To the gate!',
  tasks: [
    {
      kind: 'find', n: 3, label: 'Parts', goal: 'Find three generator parts in the yard.',
      draws: { every: 2.6, cap: 9 },
      say: [kavita('Fuel pump, belt, regulator. They are in the crates we could not bring in.'), tanvi('I am at the generator. Bring them to me one by one or all at once, I do not care. Just come back.', 'tense')],
    },
    {
      kind: 'carry', from: [[4.8, 21.6]], to: [15.6, 4.8], prop: 'battery', label: 'Battery', goal: 'Take the battery out of the army truck and bring it to Tanvi.',
      draws: { every: 2.8, cap: 9 },
      say: [tanvi('The starter battery is gone too. There is an army truck on the left. Take its heart out.')],
    },
    {
      kind: 'hold', at: [15, 6], r: 5, sec: 39, label: 'Tanvi needs', goal: 'Tanvi is fitting the parts. Keep them off her.',
      draws: { every: 1.7, cap: 11 },
      say: [tanvi('One minute. Do not let anything touch me.', 'tense'), kavita('Tower to yard. More coming from the tree line, driver. A lot more.', 'tense'), lara('Papa, on your left! On your left!', 'tense')],
    },
    {
      kind: 'clear', n: 6, label: 'At the gate', goal: 'The biggest of them has reached the gate. Bring it down.',
      rise: [{ type: 'brute', hp: 18, name: 'The gatekeeper', way: 'guard', from: 'back' }, { type: 'walker', n: 3, from: 'back' }],
      say: [kavita('That one was my gatekeeper. Subedar Rane. Nineteen years.', 'sad'), kavita('Do it quickly, driver. Please.', 'sad')],
    },
    {
      kind: 'work', at: [[16, 4.8]], sec: 4.5, prop: 'crank', loud: 10, label: 'Start it', goal: 'Crank the generator!',
      draws: { every: 2, cap: 8 },
      say: [tanvi('Now, Raj! Turn it! Turn it!', 'tense')],
    },
  ],
};

// ---- Stops to explore, one mission each ----

/** Kasara: water and a battery for the bus, the bell to draw them off, and an old man at the shrine. */
export const KASARA_MISSION: Mission = {
  out: 'Everyone is on the bus. Back to the SUV',
  tasks: [
    {
      kind: 'find', n: 2, label: 'Water', goal: 'Find two cans of water for the pilgrims.',
      say: [other('Conductor Kamble', 'The priest keeps water cans in the store. The children first, please.'), lara('I counted, Papa. Eight children.')],
    },
    {
      kind: 'carry', from: [[5, 25.6]], to: [23.2, 9], prop: 'battery', label: 'Battery', goal: 'Carry the tea stall’s truck battery to the bus.',
      say: [other('Conductor Kamble', 'That stall ran its lights on a truck battery. It is the only one up here.')],
    },
    {
      kind: 'work', at: [[23.2, 12]], sec: 9, prop: 'engine', loud: 15, label: 'Engine', goal: 'Hold the cable on while Kamble turns the engine over.',
      draws: { every: 2.2, cap: 6, total: 10, from: 'back' },
      say: [other('Conductor Kamble', 'Hold the red one tight. She always coughs first.'), tanvi('They can hear that all the way down the valley!', 'tense')],
    },
    {
      kind: 'work', at: [[9, 29]], sec: 2.5, prop: 'bell', loud: 0, label: 'Bell', goal: 'Too many of them by the shrine. Ring the big bell to pull them away.',
      rise: [{ type: 'walker', n: 4, at: [15, 27] }, { type: 'runner', at: [18, 27] }],
      rings: { sec: 45, range: 26 },
      say: [other('Conductor Kamble', 'One old man is still at the shrine. He will not leave without his prayers.', 'sad'), lara('The bell, Papa! They will all go and look at the bell!')],
    },
    {
      kind: 'escort', at: [20, 32], to: [23, 6.4], who: { name: 'Nana', look: 'elder' }, label: 'Nana', goal: 'Bring the old man to the bus while the bell still rings.',
      say: [other('Nana', 'I have walked to Shirdi forty times, beta. I can walk to a bus.', 'warm')],
    },
    {
      kind: 'clear', n: 7, label: 'On the steps', goal: 'The bell has stopped. Keep them off the bus while it loads.',
      draws: { every: 1.8, cap: 6, total: 7, from: 'back' },
      say: [other('Conductor Kamble', 'Children first, then the old ones! Two minutes, bhau!', 'tense'), lara('The bell stopped, Papa!', 'tense')],
    },
  ],
};

/** Igatpuri: water from the pool, a battery, the courier van that is not empty, and an aerial up high. */
export const IGATPURI_MISSION: Mission = {
  out: 'That is everything. Back to the SUV',
  tasks: [
    {
      kind: 'work', at: [[11.4, 32.6]], sec: 3.5, prop: 'can', loud: 0, label: 'Filling', goal: 'Fill the cans at the pool.',
      say: [tanvi('Cold and clean, please. Not the bit you sat in.', 'warm'), raj('It was eleven years ago.', 'warm')],
    },
    {
      kind: 'carry', from: [[12.4, 32.2], [10.4, 32.2]], to: [15, 3], prop: 'water', label: 'Water', goal: 'Carry both cans of water to the SUV.',
      draws: { every: 6, cap: 3, total: 6, from: 'left' },
      say: [tanvi('She needs both. She is an old army lady and she is thirsty.')],
      parts: [lara('Is that where you slipped, Papa?', 'warm'), tanvi('There she goes. Listen to her drink.', 'warm')],
    },
    {
      kind: 'clear', n: 6, label: 'The van', goal: 'Something is in the back of the courier van. Put it down.',
      rise: [{ type: 'runner', at: [24, 14], hp: 8, name: 'The courier', way: 'crier' }, { type: 'walker', n: 4, at: [24, 26] }, { type: 'runner', n: 2, at: [22, 28] }],
      say: [lara('Papa… the van is moving.', 'tense'), raj('Doors, Tanvi. Lock the doors.', 'tense')],
    },
    {
      kind: 'find', n: 1, label: 'Battery', goal: 'The radio needs a battery. Find the one from the courier van.',
      say: [raj('A cold van. With a lock on the outside. What were you carrying, my friend?')],
    },
    {
      kind: 'work', at: [[21.6, 31], [4.6, 27.4]], sec: 4, prop: 'rope', loud: 5, label: 'Aerial', goal: 'Tie the aerial wire up high, at both ends of the viewpoint.',
      draws: { every: 3.4, cap: 5, total: 7 },
      say: [tanvi('Now the aerial. As high as you can, both ends. The ghat eats every signal.')],
      parts: [tanvi('Good. Now the other end, and keep it tight.'), tanvi('I have a hiss. A hiss is good. Come back!', 'warm')],
    },
  ],
};

/** The Girna: oars and rings, the hut where the thieves are, and the boat pushed off under pressure. */
export const GIRNA_MISSION: Mission = {
  drums: [[21, 11], [13, 15]],
  out: 'They are away. Back to the SUV',
  tasks: [
    {
      kind: 'find', n: 2, label: 'Life rings', goal: 'Find the life rings along the bank.',
      say: [other('Sakharam', 'Look by the huts, bhau. They threw away what they could not sell.')],
    },
    {
      kind: 'work', at: [[6, 23]], sec: 3.5, prop: 'shed', loud: 8, label: 'Hut door', goal: 'The oars are locked in the last hut. Force the door.',
      say: [other('Sakharam', 'The last hut. They locked it from inside when the first of them got bitten.', 'tense')],
    },
    {
      kind: 'clear', n: 5, label: 'The thieves', goal: 'The thieves are still in there. Put them down.',
      rise: [{ type: 'walker', at: [6.4, 24] }, { type: 'walker', at: [7, 22] }, { type: 'runner', n: 2, at: [6, 25] }, { type: 'brute', at: [8, 24], hp: 11, name: 'The boat thief', way: 'bull' }],
      say: [raj('All of them. All of them got bitten.', 'tense')],
    },
    {
      kind: 'carry', from: [[6.2, 21.4], [7.4, 24.2]], to: [15, 28.6], prop: 'plank', label: 'Oars', goal: 'Carry the oars down to the boat.',
      draws: { every: 5, cap: 3, total: 5, from: 'left' },
      say: [other('Sakharam', 'My father cut those oars. Careful with the left one.', 'warm')],
      parts: [other('Sakharam', 'That is the one with my name on it.', 'warm'), other('Sakharam', 'Both. Bhau, both! Boys, get in!', 'warm')],
    },
    {
      kind: 'hold', at: [15, 27.6], r: 5, sec: 29, label: 'Pushing off', goal: 'Hold the bank while the family pushes off.',
      draws: { every: 1.8, cap: 7, from: 'front' },
      say: [other('Sakharam', 'The mud has her. One more push! Boys, together!', 'tense'), lara('They are coming down the steps, Papa!', 'tense')],
    },
  ],
};

/** Khandala: a belt and water, then a whistle from behind the falls. */
export const KHANDALA_MISSION: Mission = {
  out: 'The needle is dropping. Back to the SUV',
  saves: 'saved:priya',
  sleepers: [{ type: 'walker', at: [11, 30] }, { type: 'walker', at: [18, 31] }, { type: 'walker', at: [15, 27] }],
  tasks: [
    {
      kind: 'find', n: 2, label: 'Found', goal: 'Find a fan belt in the cars and a can for the water.',
      say: [tanvi('Any belt that looks like a figure of eight. I will make it fit.'), lara('Papa, do you hear a whistle?')],
    },
    {
      kind: 'reach', at: [[9, 20], [20, 25], [12.4, 32.4]], r: 1.5, prints: true, label: 'Prints', goal: 'There are sleepers by the pool. Follow the wet footprints, softly.',
      say: [raj('That is not a bird. Somebody is blowing a whistle by the water.')],
      parts: [raj('Small feet. Running. And then not running.', 'tense'), raj('The whistle is louder here.'), raj('Behind the water. There is somebody behind the water!')],
    },
    {
      kind: 'escort', at: [10.8, 32.6], to: [15, 3], who: { name: 'Priya', look: 'woman' }, label: 'Priya', goal: 'Walk Priya back up to the road.',
      draws: { every: 3.6, cap: 4, total: 8, from: 'right' },
      say: [other('Priya', 'I stood behind the water. All night. They cannot hear you behind the water.', 'sad'), raj('You can stop whistling now. Come on.', 'warm')],
    },
    {
      kind: 'hold', at: [15, 4.6], r: 4.8, sec: 29, label: 'Tanvi needs', goal: 'Tanvi is fitting the belt. Keep them off the car.',
      draws: { every: 1.9, cap: 7, from: 'back' },
      say: [tanvi('Forty-five seconds for the belt. Priya, hold this. Righty tighty.'), other('Priya', 'I study commerce!', 'tense')],
    },
  ],
};

/** Khambatki: the key and the medicine box, softly round the bus, and Mohit back to his grandfather. */
export const KHAMBATKI_MISSION: Mission = {
  out: 'Mohit is safe. Back to the SUV',
  sleepers: [{ type: 'walker', at: [21.6, 9.4] }, { type: 'walker', at: [22, 18.6] }, { type: 'walker', at: [20.4, 14] }, { type: 'walker', at: [23.4, 21] }, { type: 'runner', at: [18.8, 17] }],
  tasks: [
    {
      kind: 'find', n: 2, label: 'Found', goal: 'Find the bus door key and the medicine box.',
      say: [other('Pujari Kulkarni', 'The key is on a red thread. The driver always hung it with the offerings.'), raj('And the ones round the bus?', 'tense'), other('Pujari Kulkarni', 'Asleep, since the sun went. Do not wake them. Mohit is very quiet. He is a good boy.', 'sad')],
    },
    {
      kind: 'work', at: [[23, 16]], sec: 5, prop: 'airline', loud: 1.6, label: 'Bus door', goal: 'Creep to the bus and let the air out of its door, softly.',
      say: [raj('Slowly. Heel, then toe.', 'tense')],
    },
    {
      kind: 'escort', at: [22.6, 14.4], to: [15, 3.4], who: { name: 'Mohit', look: 'child' }, label: 'Mohit', goal: 'Take Mohit to his grandfather.',
      say: [other('Mohit', 'Are you the driver?', 'sad'), raj('I am a driver. Hold on to my shirt.', 'warm')],
    },
    {
      kind: 'work', at: [[9, 28]], sec: 3, prop: 'bell', loud: 0, label: 'Bell', goal: 'More are climbing the steps. Ring the evening bell to turn them round.',
      rise: [{ type: 'walker', n: 5, from: 'front' }, { type: 'runner', n: 2, from: 'left' }],
      rings: { sec: 20, range: 30 },
      say: [other('Pujari Kulkarni', 'It is time for the evening bell. Sixty years it has not missed one.'), tanvi('Raj, they are on the steps!', 'tense')],
    },
    {
      kind: 'clear', n: 8, label: 'In the courtyard', goal: 'They are all looking at the bell. Finish it.',
      rise: [{ type: 'brute', hp: 14, name: 'The bus driver', way: 'bull', at: [23, 20] }],
      draws: { every: 2, cap: 7, total: 6 },
      say: [raj('Now, while they listen.', 'tense')],
    },
  ],
};

/** Karad: life jackets, a girl under the last hut, and two trips across the river. */
export const KARAD_MISSION: Mission = {
  out: 'The last boat is across. Back to the SUV',
  tasks: [
    {
      kind: 'find', n: 3, label: 'Jackets', goal: 'Find three bundles of life jackets in the huts along the river.',
      say: [other('Ramdas', 'Fourteen children. Orange jackets, tied in fives. The boat club never locked anything.')],
    },
    {
      kind: 'reach', at: [[9, 12], [20, 17], [7, 23.6]], r: 1.5, prints: true, label: 'Prints', goal: 'One child is missing. Follow the small footprints.',
      say: [other('Ramdas', 'Wait. Thirteen. I count thirteen. Where is Meenu?', 'tense'), lara('The one with the white dog! She went that way, I saw her!', 'tense')],
      parts: [raj('Small feet, and four smaller ones beside them.'), raj('She stopped here. Then she ran.', 'tense'), raj('Under the hut. I can hear a dog.')],
    },
    {
      kind: 'escort', at: [6, 25], to: [15, 28.6], who: { name: 'Meenu', look: 'child' }, label: 'Meenu', goal: 'Bring Meenu to the boat.',
      rise: [{ type: 'walker', n: 3, from: 'left' }, { type: 'runner', n: 2, from: 'left' }],
      draws: { every: 5, cap: 4, total: 4, from: 'front' },
      say: [other('Meenu', 'Moti ran under the hut. I could not leave Moti.', 'sad'), raj('Then Moti comes too.', 'warm')],
    },
    {
      kind: 'hold', at: [15, 27], r: 5.4, sec: 39, ferry: true, label: 'Two trips', goal: 'The boat needs two trips. Keep the bank until it is back.',
      draws: { every: 1.8, cap: 7, from: 'front' },
      say: [other('Ramdas', 'Seven now, seven after. Keep the bank, bhau. I row fast.', 'tense'), tanvi('The bridge has seen us. They are coming down, Raj!', 'tense'), other('Ramdas', 'Halfway back! Hold on!', 'tense')],
    },
  ],
};

/** Kashedi: pills and petrol, the bike, and keeping the bell alive. */
export const KASHEDI_MISSION: Mission = {
  out: 'Listen. Someone is on the road. Back to the SUV',
  tasks: [
    {
      kind: 'find', n: 2, label: 'Found', goal: 'Find Aaji’s pills in the bus and an empty can for petrol.',
      say: [other('Aaji', 'The white ones after food, the pink ones before. Not that there is food.'), lara('We have biscuits, Aaji!', 'warm')],
    },
    {
      kind: 'carry', from: [[5, 25.4]], to: [9.4, 12], prop: 'can', label: 'Petrol', goal: 'Carry the petrol from the stall to the bike.',
      say: [other('Aaji', 'The bike is his father’s. He polishes it every Sunday.', 'sad')],
    },
    {
      kind: 'work', at: [[18.6, 25]], sec: 12, prop: 'bell', loud: 14, label: 'Bell', goal: 'Aaji has to sit down. Keep the bell ringing for her.',
      draws: { every: 2.2, cap: 6, total: 12 },
      say: [other('Aaji', 'My arm… Beta, do not let it stop. If it stops, he will think I am gone.', 'sad'), raj('It will not stop, Aaji.', 'warm')],
    },
    {
      kind: 'carry', from: [[24.6, 27], [22, 30]], to: [18.6, 22.6], prop: 'wood', into: 'stove', label: 'Beacon', goal: 'Light a fire he can see from the road. Bring dry wood.',
      say: [other('Aaji', 'In the fog he will not see the steps. When he was small I lit a fire for him, here, every Friday.', 'warm')],
      parts: [other('Aaji', 'More. In this fog, more.'), lara('I can see it from the car, Papa! It is like a star!', 'warm')],
    },
    {
      kind: 'work', at: [[9.4, 13.4]], sec: 5, prop: 'bike', loud: 12, label: 'Bike', goal: 'Get the bike started for when he comes.',
      draws: { every: 3, cap: 5, total: 5 },
      say: [tanvi('Choke out, then kick. Twice, then once more like you mean it.')],
    },
    {
      kind: 'clear', n: 9, label: 'On the steps', goal: 'The noise has brought them up the steps. Clear the courtyard.',
      rise: [walkers(3), { type: 'runner' }, { type: 'brute' }],
      draws: { every: 2, cap: 6, total: 6 },
      say: [other('Aaji', 'In my courtyard! With their shoes on!', 'tense')],
    },
  ],
};

/** Ganpatipule: the boat's parts and engine, a girl on the rocks, and what comes out of the surf. */
export const GANPATIPULE_MISSION: Mission = {
  out: 'They are afloat. Back to the SUV',
  tasks: [
    {
      kind: 'find', n: 3, label: 'Found', goal: 'Find a fuel line, a spark plug and oars in the fishing village.',
      say: [other('Shalini', 'My husband never put a tool back in the same place twice.', 'warm')],
    },
    {
      kind: 'work', at: [[15, 28.4]], sec: 7.5, prop: 'engine', loud: 13, label: 'Outboard', goal: 'Fit the parts and turn the outboard over.',
      draws: { every: 2.3, cap: 6, total: 9, from: 'left' },
      say: [other('Shalini', 'Pull it hard and swear at it. That is how he does it.')],
    },
    {
      kind: 'reach', at: [[22, 22], [24.6, 15], [25.6, 27]], r: 1.6, prints: true, label: 'Prints', goal: 'One of her girls is not on the rocks. Follow the small footprints in the sand.',
      say: [other('Shalini', 'Tara? …Tara was with her sister. Where is Tara?', 'tense'), raj('Small feet, going that way. I will find her.')],
      parts: [raj('She sat here. There is a little pile of shells.'), raj('Now she is running.', 'tense'), raj('There. On the rocks. Do not shout. Do not frighten her.')],
    },
    {
      kind: 'escort', at: [26, 28.4], to: [15, 28], who: { name: 'Tara', look: 'child' }, label: 'Tara', goal: 'Bring Tara back to the boat.',
      draws: { every: 4, cap: 4, total: 5, from: 'back', types: ['crawler', 'walker'] },
      say: [other('Tara', 'I was looking for shells for the baby.', 'sad'), raj('Show me on the way.', 'warm')],
    },
    {
      kind: 'clear', n: 11, label: 'From the surf', goal: 'They are coming out of the surf. Stop them on the sand.',
      rise: [{ type: 'crawler', n: 4, from: 'back' }, { type: 'walker', n: 2, from: 'back' }],
      draws: { every: 2, cap: 8, total: 8, from: 'back', types: ['crawler', 'walker', 'walker'] },
      say: [other('Shalini', 'I said they sink. I never said they stop.', 'tense')],
    },
  ],
};

/** Jaitapur: diesel for the light, and holding the tower while everything out there walks to it. */
export const JAITAPUR_MISSION: Mission = {
  drums: [[11, 16], [16, 23]],
  out: 'The light is turning. Back to the SUV',
  tasks: [
    {
      kind: 'find', n: 2, label: 'Drum keys', goal: 'The diesel store is locked. Find the two padlock keys the keeper dropped.',
      say: [other('Keeper D’Souza', 'I dropped the keys when I ran. An old man should not have to run.'), lara('It is all right, uncle. Papa finds everything.', 'warm')],
    },
    {
      kind: 'carry', from: [[5, 18], [4.6, 20]], to: [20.4, 26.6], prop: 'can', into: 'engine', label: 'Diesel', goal: 'Carry two cans of diesel to the lighthouse generator.',
      draws: { every: 7, cap: 4, total: 6, from: 'left' },
      say: [other('Keeper D’Souza', 'Two will do for tonight. Tomorrow I will worry about tomorrow.')],
      parts: [other('Keeper D’Souza', 'One. She drinks like a sailor.', 'warm'), other('Keeper D’Souza', 'Good man. Now the handle, before she cools.')],
    },
    {
      kind: 'work', at: [[20.4, 25]], sec: 4.5, prop: 'crank', loud: 14, label: 'Generator', goal: 'Crank the generator before the light goes dark.',
      draws: { every: 2.6, cap: 5, total: 6 },
      say: [other('Keeper D’Souza', 'She is slowing down. Thirty-one years, and she is slowing down. Quick!', 'tense')],
    },
    {
      kind: 'hold', at: [21, 25.4], r: 5, sec: 36, label: 'The keeper needs', goal: 'The beam draws them. Hold the door while the keeper winds the lamp.',
      draws: { every: 1.9, cap: 7 },
      say: [tanvi('Raj, the whole headland is walking towards that light!', 'tense'), other('Keeper D’Souza', 'Ships and moths and the dead. Everybody comes to the light. Hold the door!', 'tense')],
    },
  ],
};

// ---- Camp jobs ----

export const LIGHTS_JOB: Mission = {
  out: 'The fence is lit! Back to the generator',
  tasks: [
    {
      kind: 'carry', from: [[22.6, 25], [21.4, 24]], to: [16, 5], prop: 'can', label: 'Fuel cans',
      parts: [other('Havaldar More', 'One. My grandmother carries faster.', 'warm'), other('Havaldar More', 'Good. Good man. Now the breakers.')], goal: 'Carry two fuel cans from the motor pool to the generator by the gate.',
      say: [other('Havaldar More', 'Full cans, mind. And mind your back, they weigh more than they look.')],
    },
    {
      kind: 'work', at: [[6.6, 7], [21.6, 7.4], [16, 18]], sec: 3.5, prop: 'fuse', loud: 4, label: 'Breakers', goal: 'Throw the three breakers along the fence.',
      parts: [other('Havaldar More', 'Left is in!'), other('Havaldar More', 'Right is in! Did it spark?'), raj('All of them sparked, More sahib.')],
      say: [other('Havaldar More', 'Three breakers. Left, right, middle. If it sparks, let go. If it does not spark, hit it.')],
      lights: 'out',
    },
    {
      kind: 'clear', n: 7, label: 'Inside the wire', goal: 'Some of them came in by the river side. Find them before they find the tents.',
      rise: [{ type: 'walker', n: 4, from: 'back' }, { type: 'runner', n: 2, from: 'right' }, { type: 'brute', from: 'back' }],
      say: [other('Havaldar More', 'Movement by the mess! Inside the wire, inside the wire!', 'tense')],
    },
    {
      kind: 'work', at: [[16, 4.8]], sec: 4, prop: 'crank', loud: 0, label: 'Generator', goal: 'Now crank the generator and give More his lights.',
      say: [other('Havaldar More', 'All three are in. Turn her over, Raj!', 'warm')],
    },
  ],
};

export const FENCE_JOB: Mission = {
  drums: [[8, 15], [9, 17], [7, 22]],
  out: 'The fence holds! Fall back to the gate',
  tasks: [
    {
      kind: 'clear', n: 7, label: 'Held back', goal: 'Hold the north fence. Put down seven of them.',
      draws: { every: 2.1, cap: 7, from: 'back' },
      say: [other('Major Kavita', 'They found the weak section. Keep swinging and keep moving!', 'tense')],
    },
    {
      kind: 'carry', from: [[6, 6], [8, 5.4], [21, 6]], to: [14, 23.4], prop: 'plank', label: 'Planks', goal: 'Bring three loads of timber to prop the fence.',
      draws: { every: 5, cap: 4, from: 'back' },
      say: [other('Major Kavita', 'Timber is by the sandbags. Prop it before the next push!', 'tense')],
      parts: [other('Major Kavita', 'One prop in!'), other('Major Kavita', 'Two! It is leaning less!'), other('Major Kavita', 'That will stand. For an hour.')],
    },
    {
      kind: 'work', at: [[12, 23.6], [16.4, 23.6]], sec: 4, prop: 'wire', loud: 9, label: 'Wired', goal: 'Wire the two broken posts together.',
      draws: { every: 2.4, cap: 6, from: 'back' },
      say: [other('Major Kavita', 'Twist it tight. I will cover the left.')],
    },
    {
      kind: 'hold', at: [14, 20.6], r: 5.4, sec: 26, label: 'Hold', goal: 'Here they come. Hold the line until the soldiers are up.',
      draws: { every: 1.8, cap: 8, from: 'back' },
      say: [other('Major Kavita', 'Forty seconds! My night shift is putting its boots on!', 'tense')],
    },
    {
      kind: 'clear', n: 6, label: 'The last push', goal: 'One of them is bending the fence by itself. Bring it down.',
      rise: [{ type: 'brute', hp: 18, name: 'The big one', way: 'bull', from: 'back' }, { type: 'walker', n: 3, from: 'back' }, { type: 'runner', n: 2, from: 'back' }],
      say: [other('Major Kavita', 'What in God’s name is that?', 'tense')],
    },
  ],
};

export const MEDICINE_JOB: Mission = {
  out: 'Enough medicine! Back to the door',
  sleepers: [{ type: 'walker', at: [7, 18] }, { type: 'walker', at: [12.4, 18.6] }, { type: 'walker', at: [17.6, 18] }, { type: 'walker', at: [5, 29] }, { type: 'walker', at: [11, 29] }, { type: 'walker', at: [18, 29.4] }, { type: 'runner', at: [21, 18.4] }],
  tasks: [
    {
      kind: 'find', n: 3, lights: 'out', label: 'Medicine', goal: 'They are asleep in the dark. Find three boxes of medicine, softly.',
      say: [other('Dr Farah', 'I have you on the radio. Green labels first. And Raj, whisper.'), raj('It is full of them. All asleep.', 'tense')],
    },
    {
      kind: 'work', at: [[12, 31]], sec: 4, prop: 'shed', loud: 5, label: 'Cold store', goal: 'Dr Farah needs insulin. Force the cold store at the back.',
      say: [other('Dr Farah', 'Insulin. Behind the counter there will be a cold store. I have two people who will not see Sunday without it.', 'sad')],
    },
    {
      kind: 'carry', from: [[10.4, 31], [13.8, 31]], to: [12, 3], prop: 'box', label: 'Insulin', goal: 'Carry the two insulin boxes to the door.',
      draws: { every: 8, cap: 4, total: 4, from: 'back' },
      say: [other('Dr Farah', 'Keep them level. And cold. And do not drop them.'), raj('Anything else, Doctor?')],
      parts: [other('Dr Farah', 'One box is Sunday. Two boxes is next month, Raj.'), other('Dr Farah', 'Both. You have no idea. Now get out of there.', 'warm')],
    },
    {
      kind: 'clear', n: 7, label: 'Between you and out', goal: 'They are all awake now. Clear the door.',
      rise: [{ type: 'brute', hp: 10, name: 'The security man', way: 'guard', from: 'back' }, { type: 'walker', n: 4, from: 'back' }, { type: 'runner', n: 2, from: 'back' }],
      say: [raj('So much for whispering.', 'tense')],
    },
  ],
};

export const CHOTU_JOB: Mission = {
  out: 'Chotu is with you. Back to Sunita at the gate',
  tasks: [
    {
      kind: 'find', n: 1, label: 'Clue', goal: 'Find something of Chotu’s near the tents for Sheru to smell.',
      say: [lara('Sheru needs a smell first. Something he wore.'), other('Sunita', 'He lost a slipper. He always loses one slipper.', 'sad')],
    },
    {
      kind: 'reach', at: [[20.4, 12.6], [9.4, 18], [19, 24]], r: 1.6, prints: true, label: 'Trail', goal: 'Sheru has it. Follow the little footprints.',
      say: [{ who: 'sheru', text: 'Woof!' }, lara('He has got it, Papa! Go with him, go!', 'warm')],
      parts: [lara('He hid behind the water drums first. I would have too.'), raj('Then across the lane. In the dark, with one slipper.', 'sad'), { who: 'sheru', text: 'Woof! Woof!' }],
    },
    {
      kind: 'work', at: [[8.6, 23.4]], sec: 4, prop: 'shed', loud: 0, lights: 'out', label: 'Shed door', goal: 'The trail ends at the store shed, and the door is jammed. Lift it open.',
      say: [raj('Chotu? It is Raj uncle. Lara’s papa. Are you in there?'), other('Chotu', 'There is one outside. It keeps scratching.', 'tense')],
    },
    {
      kind: 'clear', n: 5, label: 'In the dark', goal: 'He was right. Something is between the tents.',
      rise: [{ type: 'crawler', n: 3, at: [13, 20] }, { type: 'walker', n: 2, from: 'back' }],
      say: [{ who: 'sheru', text: 'Grrr…', mood: 'tense' }, raj('Stay behind the sacks, Chotu. Do not move.', 'tense')],
    },
    {
      kind: 'escort', at: [9.6, 22.2], to: [14, 3], who: { name: 'Chotu', look: 'child' }, label: 'Chotu', goal: 'Take Chotu home to his mother.',
      say: [other('Chotu', 'Is Sheru a police dog?', 'warm'), raj('Yes. He is on a case.', 'warm')],
    },
  ],
};

export const WATER_JOB: Mission = {
  out: 'Water! Through the back to tell Tanvi',
  tasks: [
    {
      kind: 'find', n: 2, label: 'Pump parts', goal: 'Find the pump valve and the drive belt.',
      say: [tanvi('A brass valve and a flat belt. If you bring me a round belt, I will make you eat it.', 'warm')],
    },
    {
      kind: 'clear', n: 8, label: 'At the intake', goal: 'Clear the ones that came in along the pipe.',
      rise: [{ type: 'walker', n: 2, from: 'back' }, { type: 'crawler', n: 2, from: 'back' }],
      draws: { every: 2.4, cap: 6, total: 5, from: 'back' },
      say: [other('Bhau', 'They come up through the pipe hatch! I saw a hand!', 'tense')],
    },
    {
      kind: 'work', at: [[14, 30], [10.6, 30.6]], sec: 4, prop: 'valve', loud: 6, label: 'Valves', goal: 'Shut the hatch valve, then open the clean one.',
      draws: { every: 4, cap: 4, total: 4, from: 'back' },
      say: [tanvi('Right one closed first. If you open the left one early, we all drink river.')],
      parts: [tanvi('That is the hatch shut. No more visitors.'), tanvi('And that is the clean one. Lovely.', 'warm')],
    },
    {
      kind: 'work', at: [[16.6, 30.2]], sec: 10, prop: 'pump', loud: 5, label: 'Priming', goal: 'Prime the pump by hand until the pipe coughs.',
      draws: { every: 3.4, cap: 4, total: 4, from: 'left' },
      say: [tanvi('Now pump. It has to pull the air out first. Keep the rhythm, keep the rhythm.')],
    },
  ],
};

export const SIGNAL_JOB: Mission = {
  out: 'It is a voice! Back to Joseph by the gate',
  tasks: [
    {
      kind: 'find', n: 3, label: 'Antenna', goal: 'Find two antenna sections and the roll of cable.',
      say: [other('Joseph', 'The storm threw it all over the camp. Children have been using a piece as a cricket stump.', 'warm')],
    },
    {
      kind: 'carry', from: [[21.6, 24.6]], to: [5.4, 29.6], prop: 'coil', label: 'Cable', goal: 'Carry the cable drum from the motor pool to the mast.',
      say: [other('Joseph', 'The rest of the cable is with the trucks. It is only heavy, not complicated.')],
    },
    {
      kind: 'work', at: [[5.6, 28.4], [14, 24.4], [21.6, 13]], sec: 4, prop: 'radio', loud: 0, label: 'Tuned', goal: 'Walk the receiver round the camp and tune it at three places.',
      say: [other('Joseph', 'Now listen at three corners. We are looking for where the hiss gets thin.')],
      parts: [other('Joseph', 'Film songs. Somebody left a film song playing in Bhopal. Move on.', 'sad'), other('Joseph', 'That is only the weather. The next one, Raj.'), other('Joseph', 'There. There! The hiss is thin there. Do not touch the dial!', 'warm')],
    },
    {
      kind: 'hold', at: [14, 22], r: 3, sec: 17, prop: 'radio', lights: 'out', label: 'Two o’clock', goal: 'Two in the morning. Stand still and listen.',
      say: [other('Joseph', 'Lights off. The generator puts a hum on everything. Now we wait.'), { who: 'alert', text: '…any… camp… still…' }, other('Joseph', 'Do you hear that? Raj, do you hear that?', 'tense'), { who: 'alert', text: '…still holding… we are… alive…' }],
    },
  ],
};

export const SUPPER_JOB: Mission = {
  out: 'Supper is on! Back to Tanvi',
  tasks: [
    {
      kind: 'find', n: 2, label: 'Dal and spice', goal: 'Find the dal and the spices around the tents.',
      say: [tanvi('Ask nicely. And if Bhau says he has no jeera, he is lying.', 'warm')],
    },
    {
      kind: 'carry', from: [[21.4, 12.6], [22.4, 18]], to: [14, 23.6], prop: 'sack', into: 'stove', label: 'Rice', goal: 'Carry two sacks of rice to the big pot.',
      say: [other('Bhau', 'Two sacks. Two hundred people. You do the sum.')],
      parts: [other('Bhau', 'One. My knees thank you.', 'warm'), other('Bhau', 'Now it looks like a wedding.', 'warm')],
    },
    {
      kind: 'carry', from: [[6.4, 13], [5.6, 18.4]], to: [14, 23.6], prop: 'wood', label: 'Firewood', goal: 'Now the dry firewood, from behind the tents.',
      say: [tanvi('Dry wood, Raj. If it hisses at you, put it back.', 'warm')],
    },
    {
      kind: 'work', at: [[14, 25.2]], sec: 5, prop: 'stove', loud: 0, label: 'Stirring', goal: 'Stir the pot while Tanvi does the tempering.',
      say: [tanvi('Stir from the bottom. Slowly. It is not an engine.', 'warm'), raj('Everything is an engine.', 'warm')],
    },
    {
      kind: 'reach', at: [[7, 21], [21, 21], [21, 11], [7, 11]], r: 1.9, label: 'Tents called', goal: 'Call the tents to supper, one side and then the other.',
      say: [lara('Supper! Supper is ready! Papa, you have to shout it.', 'warm')],
      parts: [raj('Supper! …Was that loud enough?', 'warm'), lara('Louder, Papa! They are old on this side!', 'warm'), raj('SUPPER!', 'warm'), lara('They are coming! All of them are coming!', 'warm')],
    },
  ],
};

export const NOTE_JOB: Mission = {
  out: 'All four are in! Back to the gate',
  tasks: [
    {
      kind: 'reach', at: [[14, 22.6]], r: 1.8, label: 'Fence gap', goal: 'Get to the side fence. The car is just beyond it.',
      say: [other('Naik Pawar', 'Straight down, by the second line of sandbags. Their engine is dead.')],
    },
    {
      kind: 'work', at: [[14, 24.6]], sec: 5, prop: 'wire', loud: 10, label: 'Cutting', goal: 'Cut a gap in the wire.',
      draws: { every: 2, cap: 7, total: 10, from: 'back' },
      say: [other('Naik Pawar', 'Bottom strand first or it will take your eye out!', 'tense')],
    },
    {
      kind: 'escort', at: [16.6, 27], to: [14, 4], who: { name: 'Aarav', look: 'child' }, label: 'Aarav', goal: 'Bring the older boy through to the gate.',
      draws: { every: 5, cap: 4, total: 4, from: 'back' },
      say: [other('Aarav', 'Are you Lara’s papa? The note said a dog. Where is the dog?', 'tense')],
    },
    {
      kind: 'carry', from: [[17, 25.8]], to: [14, 4], prop: 'box', label: 'Baby things', goal: 'Their mother is carrying the little one. Bring the box she cannot leave.',
      draws: { every: 4, cap: 5, total: 6, from: 'back' },
      say: [other('Their mother', 'His medicine is in the box. Please, I cannot carry both.', 'sad')],
    },
    {
      kind: 'hold', at: [14, 20], r: 5, sec: 29, label: 'Closing it', goal: 'Hold the gap while Pawar wires it shut.',
      draws: { every: 1.9, cap: 7, from: 'back' },
      say: [other('Naik Pawar', 'Everybody in! Give me thirty seconds on this wire!', 'tense')],
    },
  ],
};

export const ROAD_JOB: Mission = {
  out: 'She is rebuilt. Back to the gate',
  tasks: [
    {
      kind: 'find', n: 2, label: 'Parts', goal: 'Find a spare alternator and the welding kit.',
      say: [tanvi('The welding kit is with whoever borrowed it last. Everybody says it was not them.', 'warm')],
    },
    {
      kind: 'carry', from: [[7, 24], [6.6, 13], [21, 13]], to: [22.6, 28], prop: 'plank', label: 'Steel plate', goal: 'Carry three stacks of plate to the SUV in the motor pool.',
      say: [tanvi('Three stacks. One for each side and one for the thing I am not telling you about yet.')],
      parts: [tanvi('Left side. Good.'), raj('What is the third one for?'), tanvi('A bed for Sheru, over the back axle. Armoured. Do not tell Lara.', 'warm')],
    },
    {
      kind: 'work', at: [[22.4, 27]], sec: 5.5, prop: 'engine', loud: 12, label: 'Fitting', goal: 'Hold the plate while Tanvi welds.',
      say: [tanvi('Do not look at the light. Raj. I said do not look at the light.', 'warm')],
    },
    {
      kind: 'clear', n: 8, label: 'Over the wire', goal: 'The sparks have brought some over the back fence. Keep them off her.',
      rise: [{ type: 'walker', n: 4, from: 'back' }, { type: 'runner', n: 2, from: 'back' }],
      draws: { every: 2.4, cap: 6, total: 4, from: 'back' },
      say: [tanvi('I am not stopping halfway through a seam. Deal with that, please.', 'tense')],
    },
    {
      kind: 'work', at: [[23, 24.6]], sec: 3.5, prop: 'panel', loud: 0, label: 'Test', goal: 'Run the last check: lights, horn, gun.',
      say: [tanvi('Now sit in her and tell me what you hear.'), raj('Nothing. I hear nothing wrong at all.', 'warm')],
    },
  ],
};
