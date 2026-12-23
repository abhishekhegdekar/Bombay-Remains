/**
 * What a place on foot sounds like when nothing is happening in it: its bed (ambience.ts), and the
 * odd thing heard a room or a field away (sfx.ts far()). Kept free of Web Audio so it can be tested.
 */
import type { FootLevel } from '../systems/foot';
import { byFalls } from '../systems/staging';
import type { AmbienceMix } from './ambience';

type Place = Pick<FootLevel, 'layout' | 'look' | 'shore' | 'time' | 'tasks'>;

/** The background bed of a level. `sunrise` (0..1): the wind drops and the birds wake as the last night ends. */
export function footBed(l: Place, sunrise = 0): AmbienceMix {
  const sea = l.shore ?? 'sea';
  switch (l.layout) {
    case 'camp':
      // On the last night nobody sits round the fires talking.
      return l.tasks?.some((s) => s.dawn) ? { wind: 0.5 - 0.3 * sunrise, camp: 0.25 + 0.2 * sunrise, hills: 0.6 * Math.max(0, sunrise - 0.35) } : { camp: 1, wind: 0.2 };
    case 'gates': return { wind: 0.5, camp: 0.3 };
    case 'pump': case 'roadblock': return { wind: 0.6 };
    case 'shore': return sea === 'river' ? { sea: 0.3, wind: 0.35 } : { sea: 0.9, wind: 0.35 };
    case 'falls': return { sea: 0.65, wind: 0.15, hills: 0.4 };
    case 'temple': return { wind: 0.3, hills: 0.6 };
    // Up on the wall: the wind off the lake, and birds in the forest on both sides.
    case 'dam': return { wind: 0.65, sea: 0.2, hills: 0.35 };
    case 'mall': return { rain: 0.2, deep: 0.3 };
    case 'ward': return { rain: 0.12, deep: 0.6 };
    case 'tunnel': return { deep: 1, wind: 0.18 };
    // Fields and crickets; at the villa, the beach at the end of the garden.
    case 'house': return l.look === 'villa' ? { sea: 0.5, wind: 0.25 } : { hills: 0.45, wind: 0.3 };
    // Home in Sion: the evacuation, through the walls.
    default: return { rain: 0.2, city: 0.35 };
  }
}

/** The bed of a story scene at the door of one of these places; null where the scene has no sound of its own. */
export function doorBed(bg: string, place = ''): AmbienceMix | null {
  switch (bg) {
    case 'ghat': return byFalls(place) ? { sea: 0.55, hills: 0.35, wind: 0.15 } : null;
    // Inside the SUV on the move: the engine low under the wind.
    case 'ride': return { deep: 0.5, wind: 0.45 };
    // Up on a flyover or out over a river.
    case 'roadblock': return /karad|krishna/i.test(place) ? { sea: 0.3, wind: 0.45 } : { wind: 0.5, hills: 0.2 };
    case 'farm': case 'wada': return { hills: 0.45, wind: 0.3 };
    case 'hall': return { hills: 0.3, wind: 0.5 };
    case 'villa': return { sea: 0.6, wind: 0.25 };
    case 'tunnel': return { deep: 0.45, wind: 0.4 };
    case 'rail': return { hills: 0.35, wind: 0.35, deep: 0.2 };
    case 'riverbank': return { sea: 0.3, wind: 0.3, hills: 0.25 };
    case 'beach': return { sea: 0.9, wind: 0.3 };
    case 'headland': return { sea: 0.7, wind: 0.55 };
    case 'dam': return { sea: 0.2, wind: 0.5, hills: 0.3 };
    case 'ropeway': return { wind: 0.55, hills: 0.45 };
    case 'bluehouse': return { hills: 0.4, wind: 0.25 };
    default: return null;
  }
}

export type Far =
  | 'drip' | 'metal' | 'rail' | 'trolley' | 'door' | 'monitor' | 'howl' | 'owl' | 'shutter' | 'branch' | 'bottle' | 'knock' | 'chime' | 'rope' | 'koel' | 'crow';

const INDOOR: Partial<Record<FootLevel['layout'], readonly Far[]>> = {
  flat: ['door', 'knock'],
  apartment: ['door', 'knock', 'bottle'],
  stairwell: ['metal', 'door', 'knock', 'bottle'],
  mall: ['trolley', 'metal', 'bottle', 'door'],
  ward: ['monitor', 'trolley', 'door', 'metal', 'monitor'],
  tunnel: ['drip', 'drip', 'metal', 'bottle'],
};
const OUTDOOR: Partial<Record<FootLevel['layout'], readonly Far[]>> = {
  pump: ['shutter', 'metal', 'howl'],
  roadblock: ['metal', 'howl', 'bottle', 'shutter'],
  temple: ['chime', 'branch', 'owl'],
  falls: ['branch', 'owl'],
  shore: ['rope', 'metal'],
  house: ['shutter', 'owl', 'howl', 'branch'],
  gates: ['metal', 'howl'],
  dam: ['metal', 'rope', 'howl'],
  camp: ['howl', 'metal'],
};

/** How far into the sunrise the first bird calls. */
export const BIRDS_WAKE = 0.5;

/** What can be heard far off here. By day no owl calls and nothing howls. */
export function farSounds(l: Place, sunrise = 0): readonly Far[] {
  if (sunrise > BIRDS_WAKE) return ['koel', 'crow', 'koel'];
  const all = INDOOR[l.layout] ?? OUTDOOR[l.layout] ?? [];
  if (l.look === 'rail') return [...all, 'rail', 'rail'];
  if (l.look === 'villa') return ['shutter', 'rope', 'howl', 'branch'];
  if (l.time !== 'day' && l.time !== 'dawn') return all;
  const light = all.filter((f) => f !== 'owl' && f !== 'howl');
  // Crows find the dead; a koel calls wherever there are trees.
  return !OUTDOOR[l.layout] ? light : l.layout === 'temple' || l.layout === 'falls' || l.layout === 'dam' ? [...light, 'koel'] : [...light, 'crow'];
}

/** Seconds to the next one: rare enough to be noticed, and closer together in the dark. */
export const farEvery = (dark: boolean, roll: number): number => (dark ? 7 : 12) + roll * (dark ? 8 : 14);
