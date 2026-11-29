/**
 * Free Run systems that give a run a shape and reasons to come back: named districts, forks in
 * the road, taxi fares, a ghost of your best run, a weekly road, player levels and a report card.
 * Plain data and rules with no DOM, so all of it can be tested. World uses the run-time parts.
 */

/** A stretch of a city: its name, and how busy it is compared with the city's usual mix. */
export interface District {
  name: string;
  /** Multiplies the chance of special obstacles (carts, cows, traffic). */
  busy: number;
  /** Multiplies the chance of a coin trail. */
  coins: number;
}

/** Metres of road per district. A two-minute run passes three or four of them. */
export const DISTRICT_LEN = 800;

export const DISTRICTS: Record<string, District[]> = {
  mumbai: [
    { name: 'Dadar', busy: 1.2, coins: 1 },
    { name: 'Worli Sea Face', busy: 0.7, coins: 1.2 },
    { name: 'Crawford Market', busy: 1.5, coins: 1.3 },
    { name: 'Marine Drive', busy: 0.6, coins: 1.1 },
    { name: 'Bandra', busy: 1.1, coins: 1 },
    { name: 'Lalbaug', busy: 1.3, coins: 1.1 },
  ],
  bangalore: [
    { name: 'MG Road', busy: 1.2, coins: 1 },
    { name: 'Koramangala', busy: 1, coins: 1.2 },
    { name: 'Silk Board', busy: 1.6, coins: 1.1 },
    { name: 'Cubbon Park', busy: 0.6, coins: 1.1 },
    { name: 'Indiranagar', busy: 1.1, coins: 1.1 },
    { name: 'Whitefield', busy: 1.3, coins: 1 },
  ],
  newyork: [
    { name: 'Midtown', busy: 1.3, coins: 1 },
    { name: 'Chinatown', busy: 1.4, coins: 1.3 },
    { name: 'Harlem', busy: 1, coins: 1.1 },
    { name: 'the Financial District', busy: 1.2, coins: 1.2 },
    { name: 'the Upper West Side', busy: 0.8, coins: 1 },
    { name: 'Hell’s Kitchen', busy: 1.1, coins: 1.1 },
  ],
  london: [
    { name: 'Camden', busy: 1.2, coins: 1.1 },
    { name: 'the Embankment', busy: 0.7, coins: 1.1 },
    { name: 'Soho', busy: 1.4, coins: 1.3 },
    { name: 'Brixton', busy: 1.1, coins: 1 },
    { name: 'the City', busy: 1.2, coins: 1.2 },
    { name: 'Notting Hill', busy: 0.9, coins: 1.1 },
  ],
};

/** The district at a distance along a city's run (the run starts in the first one). */
export function districtAt(map: string, dist: number): { index: number; district: District } | null {
  const list = DISTRICTS[map];
  if (!list || list.length === 0) return null;
  const index = Math.floor(Math.max(0, dist) / DISTRICT_LEN) % list.length;
  return { index, district: list[index]! };
}

/**
 * Forks: the road splits for a while. Keep left for the market lane (more coins, more carts and
 * stalls) or right for the flyover (faster, clear, fewer coins). You pick by which half of the
 * road you are in when you reach the split.
 */
export type ForkSide = 'market' | 'flyover';

export const FORK = {
  /** The first split, then one every `every` metres. */
  first: 1100,
  every: 1600,
  /** Warning shown this far before the split. */
  warn: 160,
  /** How long the split lasts, metres. */
  len: 380,
  market: { busy: 1.7, coins: 2.2, speed: 1 },
  flyover: { busy: 0.4, coins: 0.35, speed: 1.12 },
} as const;

/**
 * Taxi fares (auto, electric auto and cab): someone waves from the kerb; drive over the marker
 * to pick them up, then reach the drop-off before the meter runs out.
 */
export const FARE = {
  /** Distance between fares, metres (random within the range). */
  gap: [420, 650] as const,
  /** How far away the drop-off is, and the seconds allowed per metre of it. */
  trip: [360, 560] as const,
  secPerMetre: 0.06,
  /** Coins for a fare, plus this many per second left on the meter. */
  pay: 25,
  perSecond: 2,
  /** Rides that take fares. */
  rides: ['auto', 'eauto', 'cab'] as readonly string[],
};

/** The ghost: your lane every few metres on your best run of a city, packed into a short string. */
export const GHOST_STEP = 4;
const GHOST_MAX = 3000;

/** Packs lane positions (0..7, quarter-lane steps) into one character each. */
export function packGhost(lanes: number[]): string {
  let out = '';
  for (const l of lanes.slice(0, GHOST_MAX)) out += String.fromCharCode(48 + Math.max(0, Math.min(31, Math.round(l * 4))));
  return out;
}

export function unpackGhost(s: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < s.length && i < GHOST_MAX; i++) out.push((s.charCodeAt(i) - 48) / 4);
  return out;
}

/** Where the ghost was at a distance, or null past the end of its run. */
export function ghostLane(lanes: number[], dist: number): number | null {
  const f = dist / GHOST_STEP;
  const i = Math.floor(f);
  if (i < 0 || i + 1 >= lanes.length) return null;
  const k = f - i;
  return lanes[i]! * (1 - k) + lanes[i + 1]! * k;
}

/** The week a date is in, as a number that changes every Monday (UTC). */
export function weekKey(d: Date): number {
  const day = Math.floor(d.getTime() / 86400000);
  // 1970-01-01 was a Thursday; shift so weeks start on Monday.
  return Math.floor((day + 3) / 7);
}

/** The weekly road: the same seed and city for everyone in a week. */
export function weeklyRoad(week: number, maps: readonly string[]): { seed: number; map: string } {
  let h = (week * 2654435761) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507) >>> 0;
  h ^= h >>> 13;
  return { seed: (h % 900000) + 1000, map: maps[week % maps.length]! };
}

/** Player level from lifetime Free Run distance: each level needs a little more road than the last. */
export function levelFor(metres: number): { level: number; into: number; need: number } {
  let level = 1;
  let need = 1500;
  let left = Math.max(0, metres);
  while (left >= need && level < 99) {
    left -= need;
    level++;
    need = 1500 + (level - 1) * 500;
  }
  return { level, into: left, need };
}

/** Coins for reaching a level. Every fifth level also gives a paint. */
export const levelReward = (level: number): number => 50 + level * 25;

/** What one run did, for the report card. */
export interface RunReport {
  dist: number;
  best: number;
  nearMisses: number;
  bestCombo: number;
  /** Metres before the first dent (the whole run if none). */
  cleanDist: number;
  coins: number;
  fares: number;
  abilities: number;
}

/** A letter grade and up to three short notes: what went well, and one thing to try. */
export function reportCard(r: RunReport): { grade: 'S' | 'A' | 'B' | 'C' | 'D'; notes: string[] } {
  const vsBest = r.best > 0 ? r.dist / r.best : 1;
  let pts = 0;
  pts += Math.min(40, vsBest * 32);
  pts += Math.min(20, r.nearMisses * 1.2);
  pts += Math.min(15, r.bestCombo * 2.5);
  pts += Math.min(15, (r.cleanDist / Math.max(1, r.dist)) * 15);
  pts += Math.min(10, r.fares * 4 + r.abilities * 2);
  const grade = pts >= 85 ? 'S' : pts >= 70 ? 'A' : pts >= 52 ? 'B' : pts >= 35 ? 'C' : 'D';
  const notes: string[] = [];
  if (r.best > 0 && r.dist >= r.best) notes.push('Your longest run yet');
  else if (vsBest >= 0.8) notes.push('Close to your best distance');
  if (r.bestCombo >= 5) notes.push(`A ×${r.bestCombo} near-miss chain`);
  if (r.fares > 0) notes.push(r.fares === 1 ? 'Dropped off a fare' : `Dropped off ${r.fares} fares`);
  if (r.cleanDist >= r.dist && r.dist > 300) notes.push('Not a scratch until the end');
  // One thing to try next time.
  if (r.abilities === 0) notes.push('Tip: your ride has an ability. Press Space when the ring is full');
  else if (r.nearMisses < 5) notes.push('Tip: pass close to traffic for near-miss points');
  else if (r.cleanDist < r.dist * 0.3) notes.push('Tip: brake early when the road gets busy');
  return { grade, notes: notes.slice(0, 3) };
}

/**
 * Word hunt: each day has a short word. Every Free Run hides the next missing letter somewhere on
 * the road; collect them all, over as many runs as it takes, for a prize.
 */
export const HUNT_WORDS = ['CHAI', 'AUTO', 'DHOL', 'RAIN', 'MANGO', 'TIFFIN', 'BAZAAR', 'MASALA', 'HORN', 'LASSI', 'TAXI', 'JUGAAD', 'MONSOON', 'SAMOSA'];
export const HUNT_PRIZE = 150;

/** Today's word from a day key such as "2026-11-29". */
export function huntWord(day: string): string {
  let h = 0;
  for (let i = 0; i < day.length; i++) h = (h * 31 + day.charCodeAt(i)) >>> 0;
  return HUNT_WORDS[h % HUNT_WORDS.length]!;
}

/** The next letter to find, or null when the word is complete. */
export function huntNext(word: string, found: number): string | null {
  return found < word.length ? word[found]! : null;
}

/** Secret unlocks: hidden goals that each give a paint nobody can buy. */
export interface Secret {
  id: string;
  /** Shown once it is found. */
  name: string;
  hint: string;
  paint: string;
  test: (r: { bestCombo: number; fares: number; cleanDist: number; dist: number; abilities: number }) => boolean;
}

export const SECRETS: Secret[] = [
  { id: 'shave', name: 'Close shave', hint: 'A ×10 near-miss chain', paint: 'chrome', test: (r) => r.bestCombo >= 10 },
  { id: 'meter', name: 'Meter running', hint: 'Three fares in one run', paint: 'saffron', test: (r) => r.fares >= 3 },
  { id: 'clean', name: 'Untouchable', hint: '2 km without a dent', paint: 'galaxy', test: (r) => r.cleanDist >= 2000 },
  { id: 'tricks', name: 'Show-off', hint: 'Use your ability five times in a run', paint: 'candy', test: (r) => r.abilities >= 5 },
];

/** Every this many missions done in a row of three completes a set, for a bonus. */
export const MISSION_SET = 3;
export const SET_BONUS = 200;
