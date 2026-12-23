import type { AmbienceMix } from '../audio/ambience';
import type { Sfx } from '../audio/sfx';
import type { Haptics } from '../core/haptics';
import type { Line } from '../data/campaign';
import type { Film } from '../render3d/wideScene';
import type { Mark } from './compass';

/**
 * A place that is played in a way of its own instead of on foot: the climb up the relay tower, the
 * lamp at Jaitapur, the wire at Tiger Point. Each has its rules (systems), its picture (render3d) and
 * its play (this, in ui); main.ts feeds it the stick and one button, and draws what it says here.
 */
export interface PlacePlay {
  readonly scene: PlaceScene;
  restart(assist: boolean): void;
  /** One step of play. True once it is over and its cut scene should begin. `look`: the right stick, Q and E. */
  update(dt: number, x: number, y: number, act: boolean, look: number): boolean;
  /** Draws it, `alpha` of the way from the last step to this one, so it runs smoothly on fast screens. */
  draw(alpha: number, dt: number): void;
  /** A finger dragged across the picture, radians. */
  drag(by: number): void;
  /** There is something to press the button for, and what it does now. */
  readonly canAct: boolean;
  readonly actWord: string;
  goal(): string;
  steps(): Array<{ text: string; done: boolean }>;
  gauge(): Gauge | null;
  /** The two bars: 0 to 100 and 0 to 1. */
  readonly hp: number;
  readonly breath: number;
  /** The two numbers at the top: how far, and how many. */
  tally(): readonly [far: string, count: string];
  /** What the compass points out. */
  marks(out: Mark[]): void;
  /** 0 to 1: how much there is to fear, for the music and the dark round the edges. */
  readonly threat: number;
  bed(): AmbienceMix;
}

/** Its picture: played, and then a cut scene by itself. */
export interface PlaceScene extends Film {
  readonly heading: number;
  resize(w: number, h: number): void;
  playFilm(): void;
}

/** What a place needs from the game round it. */
export interface PlaceStage {
  sfx: Sfx;
  haptics: Haptics;
  /** Lines on the radio strip, after whatever is on it. */
  say(lines: readonly Line[]): void;
  /** Words across the middle for a moment. */
  flash(text: string, ms: number): void;
  /** The button, as the player has it (`word` is what the touch button reads just then). */
  button(word: string): string;
}

/** The one bar under the compass. */
export interface Gauge {
  text: string;
  k: number;
  tone: '' | 'good' | 'bad';
}

/** Which places there are: the words under the stick, on the button and on the two bars, and the tip the first time. */
export const PLACES = {
  tower: { hint: 'Push up here to climb', word: 'Jump', bars: ['Health', 'Breath'], tip: 'climb' },
  lamp: { hint: 'Push here to move the light', word: 'Pump', bars: ['Boat', 'Lamp'], tip: 'lamp' },
  rope: { hint: 'Push up here to ride, sideways to lean', word: 'Hit', bars: ['Health', 'Grip'], tip: 'rope' },
} as const;
export type PlaceId = keyof typeof PLACES;
