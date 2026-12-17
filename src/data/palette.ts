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

const NIGHT_CITY: Lighting = { sky: '#141a30', hemiSky: '#8c94b8', hemiGround: '#30282e', hemi: 1.4, sun: '#a8b8ff', sunIntensity: 0.75, exposure: 1.32, night: true };
const NIGHT_OPEN: Lighting = { sky: '#121a2a', hemiSky: '#6a84c0', hemiGround: '#262630', hemi: 1.35, sun: '#b0c0ff', sunIntensity: 0.8, exposure: 1.3, night: true };
const DAWN: Lighting = { sky: '#e6b9a0', hemiSky: '#c9cbeb', hemiGround: '#574235', hemi: 1.35, sun: '#ffbd80', sunIntensity: 1.9, exposure: 1.12, night: false, sunLow: 1 };
const DUSK: Lighting = { sky: '#6e5470', hemiSky: '#a2a8d8', hemiGround: '#3a2a30', hemi: 1.3, sun: '#ff9460', sunIntensity: 1.5, exposure: 1.2, night: true, sunLow: 0.85 };

export const STORY_PALETTE: Palette = {
  city: {
    night: NIGHT_CITY,
    dawn: DAWN,
    day: { sky: '#cdd8d6', hemiSky: '#c6d9ee', hemiGround: '#6a5948', hemi: 1.45, sun: '#ffe6c2', sunIntensity: 1.8, exposure: 1.1, night: false },
    dusk: DUSK,
  },
  highway: {
    night: NIGHT_OPEN,
    dawn: DAWN,
    day: { sky: '#d3e4df', hemiSky: '#c8daee', hemiGround: '#7e6648', hemi: 1.4, sun: '#ffdfa8', sunIntensity: 2.0, exposure: 1.12, night: false, sunLow: 0.15 },
    dusk: DUSK,
  },
  ghat: {
    night: NIGHT_OPEN,
    dawn: { ...DAWN, sky: '#d9b9a8', hemiSky: '#b8c4ea' },
    day: { sky: '#c8e2e4', hemiSky: '#c6d8e8', hemiGround: '#5c6c44', hemi: 1.38, sun: '#ffdca4', sunIntensity: 2.05, exposure: 1.12, night: false, sunLow: 0.35 },
    dusk: DUSK,
  },
  coast: {
    night: NIGHT_OPEN,
    dawn: DAWN,
    day: { sky: '#d0ebea', hemiSky: '#c4def4', hemiGround: '#7a6a52', hemi: 1.45, sun: '#fff0cc', sunIntensity: 1.85, exposure: 1.1, night: false, sunLow: 0.1 },
    dusk: DUSK,
  },
};

export function storyLight(theme: Theme, time: TimeOfDay): Lighting {
  return STORY_PALETTE[theme][time];
}
