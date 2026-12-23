import type { Lighting } from './maps';
import type { Theme, TimeOfDay } from './campaign';

/**
 * The story's light, one entry per region and time of day, so every drive in a chapter shares
 * one palette. The rule throughout: warm sun, cool blue shade (the hemisphere sky colour is what
 * fills the side turned from the sun), and air that goes pale and blue with distance (`sky` is
 * also the fog colour).
 *
 * - Mumbai at night: deep blue shade; the warmth comes from sodium lamps and fires.
 * - Highways and villages: clear, dusty, earthy.
 * - Ghats: cool mint air, blue valleys, a warm sun low enough to rake across the cliffs.
 * - Coast: bright sea light, salt haze.
 */
type Palette = Record<Theme, Record<TimeOfDay, Lighting>>;

const NIGHT_CITY: Lighting = { sky: '#1b1d3c', hemiSky: '#8c94c4', hemiGround: '#342a30', hemi: 1.4, sun: '#a8b8ff', sunIntensity: 0.85, exposure: 1.32, night: true };
const NIGHT_OPEN: Lighting = { sky: '#17274a', hemiSky: '#6a88cc', hemiGround: '#262a34', hemi: 1.35, sun: '#b4c8ff', sunIntensity: 1.1, exposure: 1.3, night: true };
const DAWN: Lighting = { sky: '#e6b9a0', hemiSky: '#c9cbeb', hemiGround: '#574235', hemi: 1.35, sun: '#ffbd80', sunIntensity: 1.9, exposure: 1.12, night: false, sunLow: 1 };
const DUSK: Lighting = { sky: '#6e5470', hemiSky: '#a2a8d8', hemiGround: '#3a2a30', hemi: 1.3, sun: '#ff9460', sunIntensity: 1.5, exposure: 1.2, night: true, sunLow: 0.85 };

export const STORY_PALETTE: Palette = {
  city: {
    night: NIGHT_CITY,
    dawn: DAWN,
    day: { sky: '#b9d3dc', hemiSky: '#bcd4f0', hemiGround: '#6a5948', hemi: 1.35, sun: '#ffe2b4', sunIntensity: 2.1, exposure: 1.12, night: false },
    dusk: DUSK,
  },
  highway: {
    night: NIGHT_OPEN,
    dawn: DAWN,
    day: { sky: '#aed6e8', hemiSky: '#b8d4f4', hemiGround: '#7e6a44', hemi: 1.3, sun: '#ffdc9c', sunIntensity: 2.45, exposure: 1.14, night: false, sunLow: 0.15 },
    dusk: DUSK,
  },
  ghat: {
    night: NIGHT_OPEN,
    dawn: { ...DAWN, sky: '#d9b9a8', hemiSky: '#b8c4ea' },
    day: { sky: '#aad8e0', hemiSky: '#b8d6ee', hemiGround: '#5c7044', hemi: 1.55, sun: '#ffd898', sunIntensity: 2.4, exposure: 1.14, night: false, sunLow: 0.35 },
    dusk: DUSK,
  },
  coast: {
    night: NIGHT_OPEN,
    dawn: DAWN,
    day: { sky: '#a8dcec', hemiSky: '#b6daf8', hemiGround: '#7e6e50', hemi: 1.35, sun: '#ffeab8', sunIntensity: 2.3, exposure: 1.12, night: false, sunLow: 0.1 },
    dusk: DUSK,
  },
};

export function storyLight(theme: Theme, time: TimeOfDay): Lighting {
  return STORY_PALETTE[theme][time];
}
