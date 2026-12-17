import type { CampId, Line, Theme, TimeOfDay } from './campaign';

/**
 * What happens while you drive: lines from the family, the radio and the survivors along,
 * and one set piece per drive. A beat fires when the drive reaches `at` (0..1 of the way).
 * Nothing here adds time; it plays over the driving.
 */
export type SetPiece = 'helicopter' | 'convoy' | 'blaze' | 'quake' | 'fog' | 'storm' | 'checkpoint' | 'temple' | 'flare' | 'village' | 'horn';

/** Real places built into the road on a drive (see render3d/sights.ts). */
export type Sight = 'vashi' | 'savitri' | 'kali' | 'gantry' | 'goaarch' | 'goachurch' | 'railbridge';

/** A real place on one drive: where it stands (0..1 of the way), its road sign, and what is said there. */
export interface RouteSight {
  at: number;
  kind: Sight;
  sign?: import('../render3d/signs').RoadSignId;
  lines?: Line[];
}

export interface Beat {
  at: number;
  lines: Line[];
  fx?: SetPiece;
  /** A spilled supply truck: scrap on every safe lane for a few seconds. */
  rush?: boolean;
}

const L = (who: Line['who'], text: string): Line => ({ who, text });

const ALERT_START: Beat = {
  at: 0.62,
  lines: [
    L('alert', 'EMERGENCY ALERT: Stay indoors. Do not travel. Await instructions.'),
    L('lara', 'Papa, the phone says stay inside.'),
    L('raj', 'Not tonight, beta. Tonight we drive.'),
  ],
};

/** The set piece for each drive, by camp and place. */
const SCRIPTED: Record<string, Beat[]> = {
  // Camp Tapi: north over Kasara Ghat.
  'north:Sion to Thane': [
    { at: 0.22, fx: 'blaze', lines: [L('raj', 'A tanker has gone up at the junction. Hold on!'), L('tanvi', 'Keep left, keep left!')] },
    ALERT_START,
  ],
  'north:Bhiwandi to Shahapur': [
    { at: 0.35, fx: 'convoy', lines: [L('raj', 'Army trucks! Heading back towards the city.'), L('tanvi', 'Nobody else is going that way.')] },
  ],
  'north:Kasara Ghat': [
    { at: 0.18, fx: 'fog', lines: [L('tanvi', 'I cannot see the next bend.'), L('raj', 'Then we listen. Windows down a little.')] },
    { at: 0.6, lines: [L('sheru', 'Woof! Woof woof!'), L('raj', 'Something on the road ahead. Hold Sheru, Lara.')] },
  ],
  'north:Igatpuri to Nashik': [
    { at: 0.4, fx: 'temple', lines: [L('lara', 'Bells! Is someone ringing them?'), L('tanvi', 'It is the wind, Lara. Just the wind.')] },
  ],
  'north:Nashik to Chandwad': [
    { at: 0.5, fx: 'helicopter', lines: [L('raj', 'A helicopter! Hey! Down here!'), L('tanvi', 'It is flying north, the same way as us. That is a good sign.')] },
  ],
  'north:Chandwad to Malegaon': [
    { at: 0.45, fx: 'checkpoint', lines: [L('raj', 'A police check post. Empty.'), L('tanvi', 'The lights are still flashing. They left in a hurry.')] },
  ],
  'north:Malegaon to Dhule': [
    { at: 0.55, fx: 'blaze', lines: [L('raj', 'Fire on the flyover. A fuel tanker.'), L('lara', 'It is so hot, I can feel it through the window!')] },
  ],
  'north:Dhule to Erandol': [
    { at: 0.3, fx: 'storm', lines: [L('tanvi', 'Thunder. Out here, in this season?'), L('raj', 'Good. The noise covers our engine.')] },
  ],
  'north:Erandol to Jalgaon': [
    { at: 0.3, fx: 'helicopter', lines: [L('raj', 'The helicopter again. It is circling.'), L('tanvi', 'It is showing us the road. Follow the light!')] },
    { at: 0.82, fx: 'flare', lines: [L('lara', 'A red star going up!'), L('tanvi', 'A flare. That is the camp. Raj, that is Camp Tapi!')] },
  ],

  // Camp Ghataprabha: south over Bhor Ghat.
  'south:Sion to Panvel': [
    { at: 0.25, fx: 'blaze', lines: [L('raj', 'Fire at the Chembur signal. Hold on!')] },
    ALERT_START,
  ],
  'south:Panvel to Khalapur': [
    { at: 0.4, fx: 'convoy', lines: [L('raj', 'Army trucks, going down to Mumbai.'), L('tanvi', 'Brave people.')] },
  ],
  'south:Bhor Ghat, Khandala': [
    { at: 0.2, fx: 'fog', lines: [L('raj', 'My father used to say the fog in Khandala has hands.'), L('lara', 'Papa, stop it!')] },
    { at: 0.65, fx: 'temple', lines: [L('tanvi', 'The little temple at the bend. The lamp is still lit.'), L('raj', 'Someone was here today. Or something.')] },
  ],
  'south:Lonavala to Pune': [
    { at: 0.45, fx: 'helicopter', lines: [L('raj', 'Helicopter over the expressway!'), L('tanvi', 'It is not stopping. Keep driving.')] },
  ],
  'south:Katraj and Khambatki Ghats': [
    { at: 0.25, fx: 'storm', lines: [L('tanvi', 'Rain. On the ghat. Of course.'), L('raj', 'Wipers on. Eyes on the road.')] },
  ],
  'south:Shirwal to Satara': [
    { at: 0.45, fx: 'checkpoint', lines: [L('raj', 'An army check post. Sandbags, a jeep, nobody.'), L('lara', 'Where did the soldiers go?')] },
  ],
  'south:Karad to Kolhapur': [
    { at: 0.3, fx: 'quake', lines: [L('raj', 'The bridge is shaking! Go, go, go!'), L('tanvi', 'It fell. Right behind us. There is no going back now.')] },
  ],
  'south:Kolhapur to Belagavi': [
    { at: 0.5, fx: 'helicopter', lines: [L('tanvi', 'Lights in the sky, over the hills.')] },
    { at: 0.84, fx: 'flare', lines: [L('lara', 'Papa! A flag on the hill, and a red light!'), L('raj', 'Camp Ghataprabha. We made it, Lara. Almost.')] },
  ],

  // Naval Camp Kali: down the Konkan coast.
  'coast:Sion to Panvel': [
    { at: 0.25, fx: 'blaze', lines: [L('raj', 'Fire at the Chembur signal. Hold on!')] },
    ALERT_START,
  ],
  'coast:Pen to Mahad': [
    { at: 0.4, fx: 'convoy', lines: [L('raj', 'Navy trucks, going south too.'), L('tanvi', 'Then we are on the right road.')] },
  ],
  'coast:Kashedi Ghat': [
    { at: 0.2, fx: 'fog', lines: [L('lara', 'We are inside the cloud now!'), L('raj', 'Then sit still and count the bends for me.')] },
  ],
  'coast:Khed to Chiplun': [
    { at: 0.45, fx: 'temple', lines: [L('tanvi', 'A temple by the river. Nobody is there.'), L('lara', 'Can we stop and pray?'), L('raj', 'We pray while we drive, beta.')] },
  ],
  'coast:Chiplun to Ratnagiri': [
    { at: 0.3, fx: 'storm', lines: [L('raj', 'A storm coming off the sea.'), L('tanvi', 'Look at the waves. They are coming over the road!')] },
  ],
  'coast:Ratnagiri to Rajapur': [
    { at: 0.45, fx: 'village', lines: [L('lara', 'People on the boats! They are waving at us!'), L('tanvi', 'They are safe on the water. Wave back, Lara.')] },
  ],
  'coast:Rajapur to Sawantwadi': [
    { at: 0.5, fx: 'helicopter', lines: [L('raj', 'A navy helicopter, flying south.'), L('tanvi', 'Towards Karwar. Towards the camp.')] },
  ],
  'coast:Sawantwadi to Goa': [
    { at: 0.3, fx: 'checkpoint', lines: [L('raj', 'What is left of the border post.'), L('tanvi', 'Do not look, Lara. Look at the sea.')] },
  ],
  'coast:Goa to Karwar': [
    { at: 0.3, fx: 'storm', lines: [L('tanvi', 'Another storm. The last one, I promise you.')] },
    { at: 0.84, fx: 'horn', lines: [L('lara', 'What is that sound?'), L('raj', 'A ship’s horn. The navy is still here!')] },
  ],
};

/**
 * The real places on each drive, in the order you meet them on the actual roads: the Eastern
 * Express Highway to Thane, the Vashi bridge over Thane Creek, the expressway to Pune, the railway
 * in Kasara Ghat, the Savitri at Mahad, the Goa border and the Kali at Karwar.
 */
const ROUTE: Record<string, RouteSight[]> = {
  'north:Sion to Thane': [
    { at: 0.4, kind: 'gantry', sign: 'thane', lines: [L('tanvi', 'Thane, straight on. Stay on the highway.')] },
  ],
  'north:Kasara Ghat': [
    { at: 0.12, kind: 'gantry', sign: 'kasara' },
    { at: 0.42, kind: 'railbridge', lines: [L('lara', 'A train! Stopped right over the road!'), L('raj', 'The Kasara line. Nobody is driving it now.')] },
  ],
  'south:Sion to Panvel': [
    { at: 0.44, kind: 'vashi', sign: 'vashi', lines: [L('raj', 'Vashi bridge. Nothing but the creek on both sides.'), L('tanvi', 'A local train, stopped on the rail bridge. Do not look in the windows, Lara.')] },
  ],
  'coast:Sion to Panvel': [
    { at: 0.44, kind: 'vashi', sign: 'vashi', lines: [L('raj', 'Vashi bridge. Nothing but the creek on both sides.'), L('tanvi', 'A local train, stopped on the rail bridge. Do not look in the windows, Lara.')] },
  ],
  'south:Panvel to Khalapur': [
    { at: 0.18, kind: 'gantry', sign: 'pune', lines: [L('tanvi', 'Pune, ninety kilometres.'), L('raj', 'And the ghat before that.')] },
  ],
  'coast:Pen to Mahad': [
    { at: 0.18, kind: 'gantry', sign: 'mahad' },
    { at: 0.76, kind: 'savitri', sign: 'savitri', lines: [L('tanvi', 'The Savitri. The old bridge went down in the floods, years ago.'), L('raj', 'This one is new. It will hold.')] },
  ],
  'coast:Sawantwadi to Goa': [
    { at: 0.44, kind: 'goaarch', sign: 'goa', lines: [L('lara', 'Welcome to Goa! The arch says welcome!'), L('tanvi', 'Not much of a welcome tonight.')] },
    { at: 0.7, kind: 'goachurch', lines: [L('lara', 'A white church, Papa. The bells are quiet.')] },
  ],
  'coast:Goa to Karwar': [
    { at: 0.5, kind: 'gantry', sign: 'karwar' },
    { at: 0.62, kind: 'kali', sign: 'kali', lines: [L('raj', 'The Kali river. Karwar is on the other side.'), L('tanvi', 'The old bridge is down. Look, in the water.')] },
  ],
};

/** The real places on one drive, in order. */
export function routeSights(camp: CampId, place: string): RouteSight[] {
  return ROUTE[`${camp}:${place}`] ?? [];
}

/** Radio lines while Major Kavita is still on the air. */
const RADIO: string[] = [
  'All drivers: keep off the flyovers, they are blocked.',
  'Camps are open. Drive in daylight when you can.',
  'If you have room in your vehicle, take people with you.',
  'Fuel pumps have no power. Look for cans at the stations.',
  'Do not stop for anyone lying on the road.',
  'The eastern docks are sealed. Stay away from the port.',
  'Anyone who worked at the port last week: report to a camp medical tent.',
];

const FAMILY: Record<Theme, Line[]> = {
  city: [L('lara', 'All the shops are dark, Papa.'), L('tanvi', 'Keep away from the footpath. They come out of the lanes.'), L('raj', 'I drove this road every day for twelve years. I have never seen it empty.')],
  highway: [L('lara', 'Are we there yet?'), L('tanvi', 'Watch the temperature. The engine is working hard.'), L('raj', 'Open road. Hold on, everyone.'), L('sheru', 'Woof!')],
  ghat: [L('tanvi', 'Low gear on the way down. Trust me.'), L('lara', 'My ears are popping!'), L('raj', 'Monkeys on the wall. They are not scared at all.')],
  coast: [L('lara', 'I can smell the sea!'), L('tanvi', 'Coconut trees all the way. Like our honeymoon, Raj.'), L('raj', 'Do not make me smile. I need to drive.')],
};

const NIGHT: Line[] = [L('lara', 'I cannot sleep. Can I sit in front?'), L('tanvi', 'Headlights low. Nobody needs to know we are here.')];

/** Things the people you picked up say, by the order they joined. */
const CREW: string[] = [
  'Take the left lane. The right one is broken after this bridge.',
  'There is a short cut after the next village. Trust me.',
  'Slow down here. People hide behind the trucks.',
  'I can hear them in the fields. Keep going.',
];

function pick<T>(arr: T[], seed: number): T {
  return arr[Math.abs(Math.floor(seed)) % arr.length]!;
}

export interface BeatContext {
  camp: CampId;
  place: string;
  theme: Theme;
  time: TimeOfDay;
  /** Names of the survivors riding along, in the order they joined. */
  crew: string[];
  /** Major Kavita is still on the radio (before the silence). */
  radio: boolean;
  /** A number that changes per drive, for picking lines. */
  seed: number;
}

/** Spilled supplies on the road: a short rush of scrap to grab. */
const RUSH: Line[][] = [
  [L('tanvi', 'A truck has spilled its load. Grab the scrap!')],
  [L('raj', 'Boxes all over the road. Pick them up, we need the parts.')],
  [L('lara', 'Papa, look! Shiny things on the road!'), L('tanvi', 'Scrap. Drive through it, Raj.')],
];

/**
 * Every beat for one drive, in order. Something happens about every 20 to 30 seconds:
 * the radio early on, the set piece, a scrap rush, and the family or the crew talking.
 */
export function driveBeats(c: BeatContext): Beat[] {
  const scripted = SCRIPTED[`${c.camp}:${c.place}`] ?? [];
  // What is said at the real places comes a beat after the place comes into view.
  const sights = routeSights(c.camp, c.place).filter((r) => r.lines?.length).map((r): Beat => ({ at: r.at + 0.012, lines: r.lines! }));
  const out: Beat[] = [...scripted, ...sights];
  const free = (at: number): boolean => out.every((b) => Math.abs(b.at - at) > 0.14);
  // Early: the radio while it lasts, then the silence.
  if (free(0.08)) {
    out.push({
      at: 0.08,
      lines: c.radio ? [{ who: 'kavita', text: pick(RADIO, c.seed) }] : [L('narrator', 'Only static on the radio now.')],
    });
  }
  // A scrap rush somewhere in the second half.
  const rushAt = [0.62, 0.55, 0.74, 0.4].find(free);
  if (rushAt !== undefined) out.push({ at: rushAt, rush: true, lines: pick(RUSH, c.seed + 1) });
  // Fill the gaps: the family, or someone you picked up.
  const pool = c.time === 'night' || c.time === 'dusk' ? [...FAMILY[c.theme], ...NIGHT] : FAMILY[c.theme];
  const said = new Set<string>();
  /** A line from the pool that nobody has said yet on this drive. */
  const fresh = (list: Line[], seed: number): Line | null => {
    for (let i = 0; i < list.length; i++) {
      const l = pick(list, seed + i);
      if (!said.has(l.text)) {
        said.add(l.text);
        return l;
      }
    }
    return null;
  };
  let k = 0;
  for (const at of [0.3, 0.47, 0.86, 0.2, 0.75, 0.6]) {
    if (!free(at)) continue;
    const crewTurn = c.crew.length > 0 && (c.seed + k) % 2 === 0;
    const line = crewTurn
      ? fresh(CREW.map((text) => ({ who: 'survivor' as const, name: c.crew[(c.seed + k) % c.crew.length]!, text })), c.seed + c.crew.length + k)
      : fresh(pool, c.seed * 7 + 3 + k * 5);
    if (line) out.push({ at, lines: [line] });
    k++;
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Rough hours used so far on the 72-hour clock, from the nodes already done. */
export function hoursUsed(kinds: Array<{ kind: string; km?: number }>): number {
  let h = 0;
  for (const n of kinds) {
    if (n.kind === 'drive') h += (n.km ?? 0) / 12; // Broken roads, detours and dark: about 12 km an hour.
    else if (n.kind === 'foot') h += 1.5;
    else if (n.kind === 'garage') h += 3;
    else if (n.kind === 'scene') h += 0.6;
  }
  return h;
}
