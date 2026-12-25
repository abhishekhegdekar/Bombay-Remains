import { GLYPHS, type PadFamily } from '../core/gamepad';
import { MouseLook } from '../core/mouseLook';
import { CONTROLS, howTo, type Device } from '../data/controls';
import { writeHow } from '../ui/controlsPage';
import { FootWorld } from '../systems/foot';
import { type DogOrder, FootControls } from '../core/footControls';
import type { DogJob } from '../systems/dogJobs';
import { prey } from '../systems/wolfLight';
import { Foot3D } from '../render3d/foot3d';
import { wolfCast, wolfRoom } from '../render3d/wolfFilm';
import { t } from '../i18n';
import { el, save, sfx, store, type State } from './core';
import { Haptics } from '../core/haptics';
import { cinePlayer } from './cine';

/** What this part needs of the game that is running. */
export interface Host {
  readonly DOG_WORDS: Record<DogJob | 'none', string>;
  readonly deviceNow: () => Device;
  readonly dogBtn: HTMLElement;
  readonly dogRing: HTMLElement;
  dogT: number;
  readonly dogWord: HTMLElement;
  readonly feelPiece: (kind: string) => void;
  readonly foot: FootWorld;
  readonly foot3d: Foot3D;
  readonly footIn: FootControls;
  readonly glyphFamily: () => PadFamily;
  readonly haptics: Haptics;
  readonly inCampaign: boolean;
  readonly mouse: MouseLook;
  readonly padUsed: boolean;
  readonly playCine: ReturnType<typeof cinePlayer>['playCine'];
  readonly show: (which: HTMLElement | null) => void;
  state: State;
  readonly tip: (id: string & string) => void;
  readonly tipEl: HTMLElement;
  readonly tipSoon: string | null;
}

/** Sheru’s button, and the card and slow moment that teach Little Wolf. */
export function dogHelp(g: Host) {
  const { DOG_WORDS, deviceNow, dogBtn, dogRing, dogWord, feelPiece, foot, foot3d, footIn, haptics, mouse, playCine, show, tip, tipEl } = g;
  /** The Sheru button says what he would do if he were sent now; dimmed while he gets his breath back. */
  const drawDogButton = (dt: number): void => {
    g.dogT -= dt;
    if (g.dogT > 0) return;
    g.dogT = 0.12;
    const on = foot3d.hasDog && !foot.escaped;
    dogBtn.hidden = !on;
    if (!on) return;
    const jobs = foot3d.jobs;
    dogRing.style.setProperty('--c', jobs.wolf.charge.toFixed(3));
    const next = jobs.next(foot);
    if (next && next !== 'lead' && foot.t > 7 && tipEl.hidden && !g.tipSoon && !save.tips.includes('dog')) tip('dog');
    const word = jobs.called ? 'Come' : jobs.job ? DOG_WORDS[jobs.job] : DOG_WORDS[next ?? 'none'];
    if (dogWord.textContent !== t(word)) dogWord.textContent = t(word);
    dogBtn.classList.toggle('is-on', jobs.job !== null);
    dogBtn.classList.toggle('is-resting', jobs.rest > 0);
  };
  const askDog = (order: DogOrder): void => {
    const did = foot3d.askSheru(order);
    if (!did) return;
    g.dogT = 0;
    const say: Record<NonNullable<typeof did>, string> = { attack: 'Sheru, get it!', fetch: 'Fetch, Sheru!', show: 'What is it, boy?', lead: 'Show me the way!', stay: 'Stay, Sheru.', light: 'Little Wolf!', come: 'Come, Sheru!', rest: 'He needs a breath' };
    foot3d.popText(t(say[did]), foot.x, foot.y + 0.8, did === 'rest' ? '#9ab0c8' : '#ffd27a');
    if (did !== 'rest') haptics.play('swing');
  };
  // Little Wolf (systems/wolfLight.ts): Raj's blows fill the ring; the first time it is full there is a scene and a card.
  const wolfBtn = el('btnWolf');
  const wolfAsk = el('wolfAsk');
  /** Seconds left of the slow moment after the card, in which nobody can hurt Raj and he is asked to try it. */
  let lesson = 0;
  let wolfT = 0;
  let wolfWas = false;
  const wolfHow = (): void => {
    const c = CONTROLS[0]!.list.find((x) => x.card === 'wolf')!;
    const d = deviceNow();
    for (const id of ['wcHow', 'waHow']) writeHow(el(id), howTo(c, d)!, d);
    const keys = GLYPHS[g.glyphFamily()];
    el('wolfKey').textContent = `${keys.ls}+${keys.rs}`;
  };
  wolfBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    footIn.pressWolf();
  });
  el('btnWolfGo').addEventListener('click', () => {
    if (el('wolfCard').hidden) return;
    lesson = 9;
    footIn.reset();
    sfx.unlock();
    g.state = 'play';
    show(null);
    if (mouse.on || !g.padUsed) mouse.take(true);
  });
  const wolfWakes = (): void => {
    const wolf = foot3d.jobs.wolf;
    foot.clearEvents();
    playCine('wolf', () => {
      wolf.woken = true;
      wolf.charge = 1;
      if (g.inCampaign && !save.campaign.flags.includes('wolf')) {
        save.campaign.flags.push('wolf');
        store.save(save);
      }
      g.state = 'paused';
      wolfHow();
      show(el('wolfCard'));
    });
  };
  /** One step of it. Gives back how fast time goes. */
  const wolfStep = (dt: number, play: boolean): number => {
    const wolf = foot3d.jobs.wolf;
    const on = !!wolf && play && foot3d.hasDog && !foot.escaped && foot.alive;
    if (!on) {
      wolfBtn.hidden = wolfAsk.hidden = true;
      if (!play) return 1;
      lesson = 0;
      footIn.takeWolf();
      return 1;
    }
    if (footIn.takeWolf()) {
      if (foot3d.wakeWolf()) {
        lesson = 0;
        sfx.setPiece('howl');
        sfx.setPiece('wolfwake');
        haptics.play('thunder');
        foot3d.popText(t('Little Wolf!'), foot.x, foot.y + 1, '#ffd23a');
      } else if (wolf.woken && !wolf.lit) foot3d.popText(t('Not yet: fight on'), foot.x, foot.y + 0.8, '#d8c89a');
    }
    if (wolf.ready && !wolfWas) {
      sfx.setPiece('wolfready');
      feelPiece('wolfready');
    }
    wolfWas = wolf.ready;
    wolfBtn.hidden = !wolf.ready;
    wolfAsk.hidden = lesson <= 0;
    wolfT -= dt;
    // Full for the first time, in the middle of a fight, with room for the scene: he does it by himself.
    if (!wolf.woken && wolf.charge >= 1 && wolfT <= 0) {
      wolfT = 0.4;
      const { live, spare } = wolfCast(foot);
      const named = foot.zombies.some((z) => z.way && prey(z) && Math.hypot(z.x - foot.x, z.y - foot.y) < 9);
      const busy = foot.dodgeT > 0 || foot.tasks.held >= 0 || foot.leave;
      if (g.inCampaign && live.length && live.length + spare.length >= 3 && Math.hypot(live[0]!.x - foot.x, live[0]!.y - foot.y) < 7 && !named && !busy && wolfRoom(foot, (x, y) => foot3d.camFree(x, y)) !== null) wolfWakes();
    }
    if (lesson <= 0) return 1;
    lesson -= dt;
    foot.invuln = Math.max(foot.invuln, 0.2);
    return 0.3;
  };
  // The button on the screen: a tap sends him, held down it has him stay (or come).
  let dogHeld = 0;
  dogBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    window.clearTimeout(dogHeld);
    dogHeld = window.setTimeout(() => {
      dogHeld = 0;
      footIn.pressDog('stay');
    }, 420);
  });
  dogBtn.addEventListener('pointerup', () => {
    if (!dogHeld) return;
    window.clearTimeout(dogHeld);
    dogHeld = 0;
    footIn.pressDog('go');
  });
  dogBtn.addEventListener('pointercancel', () => {
    window.clearTimeout(dogHeld);
    dogHeld = 0;
  });
  return {
    askDog,
    drawDogButton,
    get lesson() { return lesson; },
    set lesson(v) { lesson = v; },
    wolfHow,
    wolfStep,
  };
}
