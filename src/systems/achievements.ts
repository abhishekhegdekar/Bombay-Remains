/**
 * Thirty local achievements. Most are read straight from the save; a few are feats the game
 * reports when they happen (a clean drive, the ending with everyone aboard).
 */
import type { SaveData } from '../storage/save';
import { VEHICLE_ORDER } from '../data/vehicles';
import { MAP_ORDER } from '../data/maps';

export type Feat = 'everyone' | 'nogun' | 'untouched';

export interface Achievement {
  id: string;
  name: string;
  desc: string;
  /** True when the save shows it is earned. Feats have no test: the game unlocks them. */
  test?: (s: SaveData) => boolean;
}

const km = (s: SaveData): number => s.totals.dist / 1000;
const maxUpgrade = (s: SaveData): number => Math.max(0, ...Object.values(s.upgrades));

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first', name: 'First drive', desc: 'Finish a run', test: (s) => s.runs >= 1 },
  { id: 'km10', name: 'Ten kilometres', desc: 'Drive 10 km in all', test: (s) => km(s) >= 10 },
  { id: 'km100', name: 'Drive 100 km', desc: 'Drive 100 km in all', test: (s) => km(s) >= 100 },
  { id: 'km500', name: 'Long haul', desc: 'Drive 500 km in all', test: (s) => km(s) >= 500 },
  { id: 'run2k', name: 'Two in one go', desc: 'Drive 2 km in one Free Run', test: (s) => s.bestDistance >= 2000 },
  { id: 'run5k', name: 'Marathon', desc: 'Drive 5 km in one Free Run', test: (s) => s.bestDistance >= 5000 },
  { id: 'score5k', name: 'High scorer', desc: 'Score 5,000 in one run', test: (s) => s.bestScore >= 5000 },
  { id: 'score25k', name: 'Road legend', desc: 'Score 25,000 in one run', test: (s) => s.bestScore >= 25000 },
  { id: 'near100', name: 'Close shave', desc: 'Make 100 near misses', test: (s) => s.totals.nearMisses >= 100 },
  { id: 'near1000', name: 'Paint-thin', desc: 'Make 1,000 near misses', test: (s) => s.totals.nearMisses >= 1000 },
  { id: 'coins1k', name: 'Pocket money', desc: 'Earn 1,000 coins in all', test: (s) => s.totals.coins >= 1000 },
  { id: 'coins10k', name: 'Savings', desc: 'Earn 10,000 coins in all', test: (s) => s.totals.coins >= 10000 },
  { id: 'kills50', name: 'Fighting back', desc: 'Put down 50 zombies', test: (s) => s.totals.kills >= 50 },
  { id: 'kills500', name: 'Clean streets', desc: 'Put down 500 zombies', test: (s) => s.totals.kills >= 500 },
  { id: 'fleet', name: 'Small fleet', desc: 'Own 3 rides', test: (s) => s.ownedVehicles.length >= 3 },
  { id: 'garage', name: 'Full garage', desc: 'Own every ride', test: (s) => VEHICLE_ORDER.every((v) => s.ownedVehicles.includes(v)) },
  { id: 'globe', name: 'Globetrotter', desc: 'Unlock every city', test: (s) => MAP_ORDER.every((m) => s.ownedMaps.includes(m)) },
  { id: 'paints', name: 'Fresh coat', desc: 'Buy 3 paints', test: (s) => s.ridePaints.length >= 3 },
  { id: 'armoury', name: 'Armoury', desc: 'Own the machete and the axe', test: (s) => s.weapons.includes('machete') && s.weapons.includes('axe') },
  { id: 'tuned', name: 'Fully tuned', desc: 'Take an SUV upgrade to the top', test: (s) => maxUpgrade(s) >= 3 },
  { id: 'level10', name: 'Regular', desc: 'Reach driver level 10', test: (s) => s.level >= 10 },
  { id: 'streak7', name: 'Every day', desc: 'Play 7 days in a row', test: (s) => s.streak.day >= 7 },
  { id: 'secret', name: 'Look closer', desc: 'Find a secret', test: (s) => s.secrets.length >= 1 },
  { id: 'missions', name: 'Errand runner', desc: 'Reach mission level 10', test: (s) => s.missionLevel >= 10 },
  { id: 'hour', name: 'One more go', desc: 'Play for an hour in all', test: (s) => s.totals.time >= 3600 },
  { id: 'ending', name: 'Made it', desc: 'Reach a camp in Story Mode', test: (s) => s.campaign.endings.length >= 1 },
  { id: 'both', name: 'Both endings', desc: 'See both endings', test: (s) => s.campaign.endings.length >= 2 },
  { id: 'everyone', name: 'Save everyone', desc: 'Reach the camp with two or more survivors aboard' },
  { id: 'nogun', name: 'Finish without the gun', desc: 'Reach a camp without buying the roof gun' },
  { id: 'untouched', name: 'Not a scratch', desc: 'Finish a Story drive without losing armour' },
];

/** Ids the save now earns that are not unlocked yet. */
export function newlyEarned(s: SaveData): Achievement[] {
  return ACHIEVEMENTS.filter((a) => a.test && !s.achievements.includes(a.id) && a.test(s));
}

/** Unlocks every achievement the save earns, and a feat if given; returns the new ones. */
export function unlock(s: SaveData, feat?: Feat): Achievement[] {
  const out = newlyEarned(s);
  if (feat && !s.achievements.includes(feat)) {
    const a = ACHIEVEMENTS.find((k) => k.id === feat);
    if (a) out.push(a);
  }
  for (const a of out) s.achievements.push(a.id);
  return out;
}

export const isAchievementId = (id: string): boolean => ACHIEVEMENTS.some((a) => a.id === id);
