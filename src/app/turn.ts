/**
 * Story Mode is played with the screen on its side. The apps turn the screen themselves; a browser can do
 * that only in full screen, so there a card asks for it, and the game waits behind it.
 */
import { native } from '../platform/nativeApp';
import { el } from './core';

export interface Host {
  /** Holds the game still while the card is up. */
  readonly hold: (on: boolean) => void;
  readonly toMenu: () => void;
}

/** Long enough for a phone to turn its screen, so that the card does not flash up. */
const TURNING_MS = 900;

type Lockable = ScreenOrientation & { lock?: (way: 'landscape') => Promise<void> };

/** Screens that belong to neither: they leave the screen the way it is. */
const EITHER = new Set(['settings', 'controls', 'guide', 'support', 'exitAsk', 'stats', 'missions', 'slots', 'book', 'garage', 'credits']);
const UPRIGHT_TOO = new Set(['menu', 'maps']);
const STORY = new Set(['storyPick', 'scene', 'cine', 'route', 'workshop', 'campBoard', 'finale', 'footGuide', 'wolfCard']);

/** Whether the screen has to be on its side, for the card or page that opens (null: play itself). */
export function sideways(page: string | null, mode: 'free' | 'story' | 'foot', now: boolean): boolean {
  if (page !== null) {
    if (UPRIGHT_TOO.has(page)) return false;
    if (STORY.has(page)) return true;
    if (EITHER.has(page)) return now;
  }
  return mode !== 'free';
}

export function screenTurner(g: Host): (page: string | null, mode: 'free' | 'story' | 'foot') => void {
  const card = el('turnCard');
  const full = el('btnTurnFull');
  const touch = window.matchMedia('(pointer: coarse)');
  let want = false;
  /** The app has no say over a window of its own, as in split screen: then the story plays in what there is. */
  let excused = false;
  let timer = 0;

  const look = (): void => {
    window.clearTimeout(timer);
    const wrong = want && !excused && touch.matches && window.innerHeight > window.innerWidth;
    if (!wrong) {
      if (!card.hidden) {
        card.hidden = true;
        g.hold(false);
      }
      return;
    }
    if (!card.hidden) return;
    timer = window.setTimeout(() => {
      full.hidden = native !== null || !document.fullscreenEnabled || !(screen.orientation as Lockable | undefined)?.lock;
      card.hidden = false;
      g.hold(true);
    }, TURNING_MS);
  };
  const lock = (): void => {
    void (screen.orientation as Lockable | undefined)?.lock?.('landscape').catch(() => undefined);
  };
  window.addEventListener('resize', look);
  full.addEventListener('click', () => {
    void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(lock, () => undefined);
  });
  el('btnTurnMenu').addEventListener('click', g.toMenu);
  // Back and Esc are the card's while it is up.
  window.addEventListener('keydown', (e) => {
    if (card.hidden || e.key !== 'Escape') return;
    e.stopImmediatePropagation();
    g.toMenu();
  }, true);

  return (page, mode) => {
    const next = sideways(page, mode, want);
    if (next !== want) {
      want = next;
      if (native) excused = !native.turn(want);
      else if (document.fullscreenElement) {
        if (want) lock();
        else screen.orientation?.unlock?.();
      }
    }
    look();
  };
}
