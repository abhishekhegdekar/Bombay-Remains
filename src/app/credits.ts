import { el, ui, type State } from './core';

/** What this part needs of the game that is running. */
export interface Host {
  readonly show: (which: HTMLElement | null) => void;
  state: State;
}

/** The credits rolling by, after an ending or from the menu. */
export function credits(g: Host) {
  const { show } = g;
  // End credits, then the stats card.
  let creditsDone: (() => void) | null = null;
  let creditsTimer = 0;
  const rollCredits = (crew: string[], done: () => void): void => {
    el('creditsCrew').textContent = crew.length ? `And riding along: ${crew.join(', ')}` : '';
    const roll = el('creditsRoll');
    roll.style.animation = 'none';
    void roll.offsetWidth;
    roll.style.animation = '';
    creditsDone = done;
    g.state = 'menu';
    el('donate').hidden = true;
    roll.style.animationPlayState = '';
    show(el('credits'));
    window.clearTimeout(creditsTimer);
    creditsTimer = window.setTimeout(endCredits, 26500);
  };
  const endCredits = (): void => {
    window.clearTimeout(creditsTimer);
    el('credits').hidden = true;
    const done = creditsDone;
    creditsDone = null;
    done?.();
  };
  el('btnCreditsSkip').addEventListener('click', (e) => {
    e.stopPropagation();
    endCredits();
  });
  el('btnCredits').addEventListener('click', () => rollCredits([], () => show(ui.over)));
  return {
    get creditsTimer() { return creditsTimer; },
    set creditsTimer(v) { creditsTimer = v; },
    endCredits,
    rollCredits,
  };
}
