/**
 * What an Apple chip can draw, for the app on Mac, iPhone and iPad. Apple's chips all work the same way and
 * differ in little but the number of graphics cores and their generation, so the game need not guess as it
 * does in a browser: it knows how many dots each level may have and still come out at 60 pictures a second.
 */
import { phoneFacts, type PhoneFacts } from '../platform/nativeApp';
import type { GraphicsQuality } from '../storage/save';

/** What one core of each generation gets done, next to one of the M1's (Apple's own families 7, 8, 9 and so on). */
const GENERATION: Record<number, number> = { 5: 0.6, 6: 0.8, 7: 1, 8: 1.15, 9: 1.3, 10: 1.5 };

/** How much the chip gets done, counted in cores of an M1. */
export function applePower(f: Pick<PhoneFacts, 'chip' | 'gpuCores' | 'gpuFamily'>): number {
  // iPhones and iPads don't say how many cores: an M has 8 to 10, an iPhone's A chip 4 to 6.
  const cores = f.gpuCores || (/\bM\d/.test(f.chip) ? 8 : f.gpuFamily >= 9 ? 5.5 : 4.5);
  const gen = f.gpuFamily > 10 ? 10 : f.gpuFamily;
  return cores * (GENERATION[gen] ?? 0.5);
}

/** Millions of dots a picture, for each core of an M1, that leave room for a busy moment. */
const DOTS = { ultra: 0.25, high: 0.34, medium: 0.7 };

/** The most dots worth drawing at a level, before the picture is made larger to fit the screen. */
export function dotsFor(power: number, quality: GraphicsQuality, ultra: boolean): number {
  if (quality === 'low') return Infinity;
  return power * DOTS[ultra ? 'ultra' : quality] * 1e6;
}

/** The level to start at: Ultra where it still comes out as sharp as High would on an ordinary screen. */
export function appleLevel(f: PhoneFacts): { graphics: GraphicsQuality; ultra: boolean } {
  const power = applePower(f);
  const small = f.ramMb > 0 && f.ramMb < 3600;
  if (power < 3 || small) return { graphics: power < 2.5 ? 'low' : 'medium', ultra: false };
  return { graphics: 'high', ultra: f.os === 'mac' && power >= 15 };
}

const facts = phoneFacts();
const apple = facts && facts.os !== 'android' ? facts : null;
const power = apple ? applePower(apple) : 0;

/** This device's facts in the app for Apple's devices; null anywhere else. */
export const appleFacts = apple;

/** An iPad with a chip as strong as a Mac's: it may have Ultra too. */
export const strongApple = (): boolean => power >= 8;

/** The most dots worth drawing here at this level; no limit outside the app. */
export const dotBudget = (quality: GraphicsQuality, ultra: boolean): number => (apple ? dotsFor(power, quality, ultra) : Infinity);
