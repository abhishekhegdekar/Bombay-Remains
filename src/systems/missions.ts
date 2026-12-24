/**
 * Free Run goals: three missions at a time, a daily challenge and a daily reward.
 * Pure data and rules, no DOM, so it can be tested.
 */
export type MissionKind = 'dist' | 'near' | 'combo' | 'coins' | 'clean' | 'total' | 'runs' | 'power' | 'city' | 'kills';

export interface Mission {
  kind: MissionKind;
  target: number;
  reward: number;
  /** Progress so far. One-run missions keep the best run; `total` and `runs` add up. */
  progress: number;
  /** City missions: the map they count on. */
  map?: string;
}

/** What one Free Run did, for mission progress. */
export interface RunResult {
  dist: number;
  nearMisses: number;
  bestCombo: number;
  coins: number;
  /** Metres driven before the first dent (the whole run if no dent). */
  cleanDist: number;
  /** Power-ups picked up. */
  powers: number;
  /** Zombies knocked down (Dead City). */
  kills?: number;
  /** The map the run was on. */
  map?: string;
}

interface Template {
  /** Target at mission level 0, and how much it grows per level. */
  base: number;
  step: number;
  /** Coins paid at level 0, and per level. */
  pay: number;
  payStep: number;
  round: number;
  /** Adds up across runs (true) or counts the best single run (false). */
  sum: boolean;
}

const T: Record<MissionKind, Template> = {
  dist: { base: 600, step: 150, pay: 60, payStep: 10, round: 50, sum: false },
  near: { base: 8, step: 2, pay: 60, payStep: 10, round: 1, sum: false },
  combo: { base: 3, step: 1, pay: 70, payStep: 12, round: 1, sum: false },
  coins: { base: 30, step: 8, pay: 50, payStep: 10, round: 5, sum: false },
  clean: { base: 300, step: 80, pay: 70, payStep: 12, round: 50, sum: false },
  total: { base: 3000, step: 600, pay: 80, payStep: 15, round: 500, sum: true },
  runs: { base: 4, step: 1, pay: 50, payStep: 8, round: 1, sum: true },
  power: { base: 2, step: 1, pay: 60, payStep: 10, round: 1, sum: true },
  city: { base: 1000, step: 250, pay: 80, payStep: 12, round: 50, sum: true },
  kills: { base: 25, step: 8, pay: 70, payStep: 12, round: 5, sum: true },
};

/** City names for mission text (kept here so this file stays free of map data). */
const CITY: Record<string, string> = { mumbai: 'Mumbai', deadcity: 'Dead City', konkan: 'Konkan Coast', ghat: 'Kasara Ghat', bangalore: 'Bangalore', newyork: 'New York', london: 'London' };

export const MISSION_KINDS = Object.keys(T) as MissionKind[];

const roundTo = (x: number, r: number): number => Math.max(r, Math.round(x / r) * r);

/** A mission of this kind at this level (levels rise as missions are finished). */
export function newMission(kind: MissionKind, level: number, map?: string): Mission {
  const t = T[kind];
  const lv = Math.min(level, 12);
  const m: Mission = { kind, target: roundTo(t.base + t.step * lv, t.round), reward: roundTo(t.pay + t.payStep * lv, 5), progress: 0 };
  if (kind === 'city') m.map = map ?? 'mumbai';
  return m;
}

const km = (m: number): string => (m >= 1000 ? `${(m / 1000).toLocaleString('en-IN', { maximumFractionDigits: 1 })} km` : `${m} m`);

/** What the player reads. */
export function missionText(m: Mission): string {
  switch (m.kind) {
    case 'dist': return `Drive ${km(m.target)} in one run`;
    case 'near': return `Get ${m.target} near misses in one run`;
    case 'combo': return `Reach a ×${m.target} combo`;
    case 'coins': return `Pick up ${m.target} coins in one run`;
    case 'clean': return `Drive ${km(m.target)} without a dent`;
    case 'total': return `Drive ${km(m.target)} in total`;
    case 'runs': return `Finish ${m.target} runs`;
    case 'power': return `Pick up ${m.target} power-ups`;
    case 'kills': return `Knock down ${m.target} zombies in Dead City`;
    case 'city': return `Drive ${km(m.target)} in ${CITY[m.map ?? 'mumbai'] ?? 'Mumbai'}`;
  }
}

function measure(m: Mission, r: RunResult): number {
  switch (m.kind) {
    case 'dist': return Math.floor(r.dist);
    case 'near': return r.nearMisses;
    case 'combo': return r.bestCombo;
    case 'coins': return r.coins;
    case 'clean': return Math.floor(r.cleanDist);
    case 'total': return Math.floor(r.dist);
    case 'runs': return 1;
    case 'power': return r.powers;
    case 'kills': return r.kills ?? 0;
    case 'city': return r.map === m.map ? Math.floor(r.dist) : 0;
  }
}

/** Adds a run to a mission's progress. Returns true when this run finished it. */
export function addRun(m: Mission, r: RunResult): boolean {
  if (m.progress >= m.target) return false;
  const v = measure(m, r);
  m.progress = T[m.kind].sum ? m.progress + v : Math.max(m.progress, v);
  if (m.progress >= m.target) {
    m.progress = m.target;
    return true;
  }
  return false;
}

/**
 * Three missions of different kinds. `pick` chooses among candidates (random in the game, fixed in tests).
 * City missions pick one of the `maps` the player owns.
 */
export function fillMissions(list: Mission[], level: number, pick: (n: number) => number, maps: string[] = ['mumbai']): Mission[] {
  const out = list.filter((m) => m.progress < m.target);
  while (out.length < 3) {
    const free = MISSION_KINDS.filter((k) => !out.some((m) => m.kind === k));
    const kind = free[pick(free.length)]!;
    out.push(newMission(kind, level, kind === 'city' ? maps[pick(maps.length)] ?? 'mumbai' : undefined));
  }
  return out;
}

/** The calendar day in the player's time zone, as YYYY-MM-DD. */
export function dayKey(d: Date): string {
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Today's challenge: the same for everyone on the same day, harder than a mission and worth more. */
export function dailyChallenge(day: string): Mission {
  const kinds: MissionKind[] = ['dist', 'near', 'combo', 'coins', 'clean'];
  const kind = kinds[hash(day) % kinds.length]!;
  const m = newMission(kind, 6);
  return { ...m, reward: m.reward * 3 };
}

/** Coins for each day of a login streak; day 7 and after pays the most. */
export const DAILY_REWARD = [50, 75, 100, 150, 200, 250, 400];

/** The streak after claiming today. `last` is the last day claimed, or '' if never. */
export function nextStreak(last: string, day: number, today: string): number {
  if (last === today) return day;
  const y = new Date(`${today}T12:00:00`);
  y.setDate(y.getDate() - 1);
  return last === dayKey(y) ? Math.min(DAILY_REWARD.length, day + 1) : 1;
}
