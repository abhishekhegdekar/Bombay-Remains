import { ObstacleKind } from './obstacles';
import { BASE_STYLE, MAPS, type MapDef } from './maps';
import type { RunRules } from '../systems/world';
import type { Lighting } from './maps';
import type { Theme, TimeOfDay } from './campaign';

/**
 * Story Mode test drive: Mumbai on the night of the siren. The full chapters (comic panels,
 * route map, on-foot sections) build on this road in later steps.
 */
export const STORY_ROAD: MapDef = {
  ...MAPS.mumbai,
  name: 'Mumbai',
  tagline: 'The night of the siren. Get out of the city.',
  conditions: 'Night · Sirens',
  mix: {
    puddleRate: 0.2,
    specialRate: 0.6,
    specials: {
      [ObstacleKind.Zombie]: 6,
      [ObstacleKind.Horde]: 2,
      [ObstacleKind.Wreck]: 3,
      [ObstacleKind.Barricade]: 1,
      [ObstacleKind.StoppedCar]: 1,
    },
  },
  style: {
    ...MAPS.mumbai.style,
    litRate: 0.12,
    taxis: false,
    outbreak: true,
  },
  light: {
    ...MAPS.mumbai.light,
    exposure: 1.3,
    sky: '#24121a',
    hemiSky: '#d4a0ae',
    hemiGround: '#2a1e22',
    hemi: 1.35,
    sun: '#ff9a7a',
    sunIntensity: 1.0,
  },
  weather: 'clear',
  fog: 0.75,
  music: 'zombie',
};

/**
 * The story's open roads out of the city: low-rise towns, chawls and towers by the highway,
 * hills behind. Its own style, so Free Run cities can change without touching the story.
 */
export const HIGHWAY_ROAD: MapDef = {
  ...MAPS.mumbai,
  name: 'Highway',
  tagline: '',
  conditions: '',
  mix: { puddleRate: 0, specialRate: 0.32, specials: { [ObstacleKind.Cow]: 4, [ObstacleKind.SpeedBreaker]: 2, [ObstacleKind.Handcart]: 3 } },
  style: {
    ...BASE_STYLE,
    walls: ['#e9d7b8', '#cfc4a8', '#e3b98c', '#bcd2c0', '#f0e6d2', '#d8c0a0', '#c7d3dd'],
    litRate: 0.3,
    footpath: '#c3ad8b',
    ground: '#9b8a62',
    minFloors: 2,
    maxFloors: 5,
    towers: 0.25,
    chawls: 0.35,
    hills: true,
  },
  weather: 'clear',
  fog: 1,
  music: 'zombie',
};

/** Rules for the test drive: a standard tank, the first ram bar and the first roof gun. */
export const STORY_TEST_RULES: RunRules = { fuel: true, ram: 1, gun: 1, tank: 1 };

const LIGHT: Record<TimeOfDay, Lighting> = {
  night: STORY_ROAD.light,
  // Dawn and dusk: a low golden sun, long soft shadows, warm fill. Day: a soft pastel sky.
  dawn: { sky: '#e3ad94', hemiSky: '#ffe2c8', hemiGround: '#4f3e34', hemi: 1.35, sun: '#ffbe80', sunIntensity: 1.9, exposure: 1.12, night: false, sunLow: 1 },
  day: { sky: '#b6c8d2', hemiSky: '#eef2ee', hemiGround: '#544c3e', hemi: 1.5, sun: '#fff0d4', sunIntensity: 1.75, exposure: 1.05, night: false },
  dusk: { sky: '#74506a', hemiSky: '#f4b8a4', hemiGround: '#3a2a30', hemi: 1.3, sun: '#ff9460', sunIntensity: 1.45, exposure: 1.2, night: true, sunLow: 0.85 },
};

/** The road for one drive of the campaign: city streets, highway, ghat or coast, at a time of day. */
export function legRoad(theme: Theme, time: TimeOfDay, danger: number, name: string): MapDef {
  const d = Math.max(0, Math.min(1, danger));
  const city = theme === 'city';
  const base = city ? STORY_ROAD : HIGHWAY_ROAD;
  const dark = time === 'night' || time === 'dusk';
  return {
    ...base,
    name,
    tagline: '',
    conditions: '',
    laneCount: 3,
    mix: {
      puddleRate: theme === 'ghat' ? 0.3 : 0.1,
      specialRate: 0.35 + d * 0.35,
      specials: {
        [ObstacleKind.Zombie]: 3 + d * 6,
        [ObstacleKind.Horde]: d * 3,
        [ObstacleKind.Wreck]: city ? 3 : 2,
        [ObstacleKind.StoppedCar]: city ? 1 : 0.5,
        [ObstacleKind.Barricade]: city ? 1 : 0.3,
      },
    },
    style: {
      ...base.style,
      terrain: theme,
      outbreak: true,
      hills: theme !== 'city',
      lake: false,
      taxis: false,
      // litRate doubles as "it is dark" for the open-road builders: dhaba lights and house windows.
      litRate: dark ? (city ? 0.12 : 0.45) : 0.05,
      footpath: theme === 'ghat' ? '#7a6f5e' : theme === 'coast' ? '#b8a27a' : city ? base.style.footpath : '#a08a68',
      leaf: theme === 'ghat' ? ['#2f6b34', '#3f7d3a', '#37713a'] : base.style.leaf,
    },
    light: LIGHT[time],
    // Monsoon: rain over the city at night, drizzle in the ghats and over the city by day.
    weather: city ? (dark ? 'rain' : 'drizzle') : theme === 'ghat' ? 'drizzle' : 'clear',
    // Ghats keep a monsoon haze but open far enough to see the drop and the hills across the valley.
    fog: theme === 'ghat' ? 1 : dark ? 0.75 : 1,
    music: 'zombie',
  };
}
