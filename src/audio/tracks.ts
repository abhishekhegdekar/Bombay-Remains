/**
 * What plays when: the recorded pieces for each part of the game, and when a fight is bad enough for
 * the music to turn. Kept free of Web Audio so it can be tested. The pieces themselves (all public
 * domain) are cut and levelled by tools/audio-library.
 */
export type RunTheme = 'mumbai' | 'bangalore' | 'newyork' | 'london' | 'zombie' | 'stealth' | 'night' | 'camp' | 'scene' | 'ending';
export type Mood = 'off' | 'menu' | 'run' | 'over';
export type Playlist = 'menu' | 'city' | 'day' | 'night' | 'foot' | 'rest' | 'danger' | 'over' | 'ending';

export const PLAYLISTS: Record<Playlist, readonly string[]> = {
  /** Warm piano and strings. */
  menu: ['motions', 'nostalgic-piano', 'landras-dream', 'isolation-waltz'],
  /** Free Run: light guitars and harp. */
  city: ['river-meditation', 'connecting-rainbows', 'wisdom-in-the-sun', 'champ-de-tournesol'],
  /** Story drives by day. */
  day: ['mana-two-1', 'la-citadelle', 'champ-de-tournesol', 'wisdom-in-the-sun'],
  /** Story drives in the dark. */
  night: ['infinite-wonder', 'ice-and-snow', 'shining-stars'],
  /** On foot, among the dead: sparse, so they can be heard. */
  foot: ['mana-two-3', 'midnight-in-the-green-house', 'satin-danger', 'forest-night', 'night-vigil', 'kalimba-relaxation-music'],
  /** Camps, and people talking. */
  rest: ['painting-room', 'pond', 'lovely-piano-song'],
  /** Only while it is really bad. */
  danger: ['guerilla-tactics', 'desert-fox', 'behind-enemy-lines', 'travelers-notebook', 'the-drama'],
  over: ['patience-party'],
  ending: ['romantic-inspiration', 'a-waltz-for-naseem'],
};

/** How loud each playlist sits, before the Music slider: the pieces are all levelled alike. */
export const PLAYLIST_LEVEL: Record<Playlist, number> = { menu: 1.4, city: 1.2, day: 1.15, night: 1.15, foot: 0.95, rest: 1.05, danger: 1.2, over: 1.1, ending: 1.45 };

/** Danger that turns the music, danger it has to fall under to turn back, and how long a turn lasts at least. */
export const TURN = { on: 0.7, off: 0.38, hold: 8 } as const;

/** Whether the fight music should be on, given whether it is now and for how many seconds. */
export function inDanger(was: boolean, danger: number, forSec: number): boolean {
  if (!was) return danger >= TURN.on;
  return danger > TURN.off || forSec < TURN.hold;
}

export function playlistFor(mood: Mood, theme: RunTheme, danger: boolean): Playlist | null {
  if (mood === 'off') return null;
  if (mood === 'over') return 'over';
  if (mood === 'menu') return theme === 'scene' || theme === 'camp' ? 'rest' : 'menu';
  switch (theme) {
    case 'ending': return 'ending';
    case 'scene': case 'camp': return 'rest';
    // Free Run has nothing to be afraid of: it stays light however fast it goes.
    case 'mumbai': case 'bangalore': case 'newyork': case 'london': return 'city';
    case 'stealth': return danger ? 'danger' : 'foot';
    case 'night': return danger ? 'danger' : 'night';
    case 'zombie': return danger ? 'danger' : 'day';
  }
}

/** Seconds for one piece to give way to the next: quick into danger, slow back out of it. */
export function fadeFor(from: Playlist | null, to: Playlist): number {
  if (to === 'danger') return 1.6;
  if (from === 'danger') return 6;
  if (from === to) return 5;
  return from === null ? 2 : 3;
}
