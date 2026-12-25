import { SPEAKER_NAMES, portrait } from '../ui/portraits';
import { openExternal } from '../config';
import { DONATE_URL, el, type State } from './core';
import { credits } from './credits';

/** What this part needs of the game that is running. */
export interface Host {
  readonly show: (which: HTMLElement | null) => void;
  state: State;
  readonly toMenu: () => void;
}

/** The last screen of Part 1: the family together, the title, and who made it. */
export function finale(g: Host) {
  const { show } = g;
  /** The last screen of Part 1: the family together, the title, and who made it. */
  let finaleDone: (() => void) | null = null;
  const showFinale = (done: () => void): void => {
    finaleDone = done;
    const row = el('finaleCast');
    row.textContent = '';
    for (const who of ['raj', 'tanvi', 'lara', 'sheru'] as const) {
      const fig = document.createElement('figure');
      fig.className = 'fn-face';
      fig.innerHTML = portrait(who);
      const cap = document.createElement('figcaption');
      cap.textContent = SPEAKER_NAMES[who];
      fig.appendChild(cap);
      row.appendChild(fig);
    }
    g.state = 'menu';
    show(el('finale'));
    el('btnFinaleOn').focus();
  };
  el('btnFinaleOn').addEventListener('click', () => {
    const d = finaleDone;
    finaleDone = null;
    d?.();
  });
  el('btnFinaleMenu').addEventListener('click', () => {
    finaleDone = null;
    g.toMenu();
  });
  el('btnFinaleDonate').addEventListener('click', () => {
    if (!openExternal(DONATE_URL)) window.location.href = DONATE_URL;
  });
  el('btnFinaleDonate').hidden = !DONATE_URL;

  const creditsPart = credits({
    show,
    get state() { return g.state; },
    set state(v) { g.state = v; },
  });
  const { endCredits, rollCredits } = creditsPart;
  return { creditsPart, endCredits, rollCredits, showFinale };
}
