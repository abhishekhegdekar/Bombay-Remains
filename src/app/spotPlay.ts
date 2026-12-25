import { type Quest } from '../data/quests';
import { FootWorld } from '../systems/foot';
import { FootControls } from '../core/footControls';
import type { DogJob } from '../systems/dogJobs';
import { Foot3D } from '../render3d/foot3d';
import { type PlacePlay } from '../ui/placePlay';
import { HuntHud } from '../ui/huntHud';
import { t } from '../i18n';
import { el, save, sfx, ui, type State } from './core';
import { Haptics } from '../core/haptics';
import { cinePlayer } from './cine';
import { storyStrip } from './strip';

/** What this part needs of the game that is running. */
export interface Host {
  readonly advance: () => void;
  readonly app: HTMLElement;
  readonly attackWord: (word: string) => void;
  readonly camKeys: Set<string>;
  readonly closeSpot: () => void;
  endingMusic: boolean;
  readonly finishQuest: () => void;
  readonly fmt: (n: number) => string;
  readonly foot: FootWorld;
  readonly foot3d: Foot3D;
  readonly footIn: FootControls;
  readonly gaugeEl: HTMLElement;
  readonly gaugeFill: HTMLElement;
  readonly gaugeText: HTMLElement;
  readonly haptics: Haptics;
  readonly heard: ReturnType<typeof storyStrip>['heard'];
  readonly hideComms: ReturnType<typeof storyStrip>['hideComms'];
  readonly huntHud: HuntHud;
  readonly padLook: number;
  readonly quest: Quest | null;
  readonly rollFilm: ReturnType<typeof cinePlayer>['rollFilm'];
  readonly runStrip: ReturnType<typeof storyStrip>['runStrip'];
  readonly setQuest: (text: string | null, done?: boolean) => void;
  shownCoins: number;
  shownGauge: string;
  shownTally: string;
  spotGoal: string;
  readonly staBar: HTMLElement;
  readonly staFill: HTMLElement;
  readonly state: State;
  readonly storyStripPart: ReturnType<typeof storyStrip>;
  readonly tip: (id: string) => void;
}

/** The places with rules of their own (dam, lighthouse, cable car, tower), step by step. */
export function spotPlay(g: Host) {
  const { advance, app, attackWord, camKeys, closeSpot, finishQuest, fmt, foot, foot3d, footIn, gaugeEl, gaugeFill, gaugeText, haptics, heard, hideComms, huntHud, rollFilm, runStrip, setQuest, staBar, staFill, storyStripPart, tip } = g;
  /** One step of a place with its own rules; when it is over, its cut scene, and then what came of it. */
  const updateSpot = (at: PlacePlay, dt: number): void => {
    const play = g.state === 'play';
    // (Both are read, so neither waits in the queue for later.)
    const [hit, hop] = [footIn.takeAttack(), footIn.takeDodge()];
    footIn.takeFire();
    footIn.takeReload();
    const look = (camKeys.has('KeyQ') ? 1 : 0) - (camKeys.has('KeyE') ? 1 : 0) - g.padLook;
    const won = at.update(dt, play ? footIn.moveX : 0, play ? footIn.moveY : 0, play && (hit || hop), play ? look : 0);
    if (play) runStrip(dt);
    const goal = at.goal();
    if (goal !== g.spotGoal) {
      g.spotGoal = goal;
      setQuest(goal);
    }
    if (!won) return;
    hideComms();
    setQuest(null);
    gaugeEl.hidden = true;
    g.endingMusic = true;
    at.scene.playFilm();
    rollFilm(at.scene, () => {
      g.endingMusic = false;
      // (A job at the camp, or a stop on the road.)
      if (g.quest) {
        closeSpot();
        finishQuest();
      } else advance();
    });
  };
  /** Its numbers: how far, how many, the two bars, and the one bar under the compass. */
  const drawSpotHud = (at: PlacePlay): void => {
    ui.hudHpFill.style.transform = `scaleX(${(at.hp / 100).toFixed(3)})`;
    ui.hudHp.classList.toggle('is-low', at.hp < 30);
    staFill.style.transform = `scaleX(${at.breath.toFixed(3)})`;
    staBar.classList.toggle('is-low', at.breath < 0.3);
    const [far, count] = at.tally();
    if (ui.dist.textContent !== far) ui.dist.textContent = far;
    if (g.shownTally !== count) {
      g.shownTally = count;
      ui.score.textContent = t(count);
    }
    if (g.shownCoins !== save.scrap) {
      g.shownCoins = save.scrap;
      ui.hudCoins.textContent = fmt(g.shownCoins);
    }
    app.classList.toggle('can-act', at.canAct);
    attackWord(at.actWord);
    const gauge = g.state === 'play' ? at.gauge() : null;
    const key = gauge ? `${gauge.text}|${gauge.k.toFixed(2)}|${gauge.tone}` : '';
    if (key === g.shownGauge) return;
    g.shownGauge = key;
    gaugeEl.hidden = !gauge;
    if (!gauge) return;
    gaugeText.textContent = t(gauge.text);
    gaugeFill.style.transform = `scaleX(${gauge.k.toFixed(3)})`;
    gaugeEl.classList.toggle('is-good', gauge.tone === 'good');
    gaugeEl.classList.toggle('is-bad', gauge.tone === 'bad');
  };
  /** What the hunt sounds and feels like, and the first-time tips that go with it (systems/hunt.ts). */
  let sneakTipT = 0;
  const huntFeel = (dt: number, play: boolean): void => {
    const e = foot.pack.events;
    const ox = -foot.level.width / 2;
    const at = heard(e.x, e.y, 24);
    huntHud.update(dt, foot);
    if (foot.events.empty) foot3d.popText(t('No stones left'), foot.x, foot.y + 0.8, '#d8d0c0');
    if (e.threw) {
      sfx.hunt('throw');
      haptics.play('toss');
    }
    if (e.stone) {
      if (at) sfx.hunt('stone', at.pan, at.near);
      foot3d.hunt.ring('stone', e.x, e.y, ox);
    }
    if (e.silent) {
      sfx.hunt('silent');
      haptics.play('silent');
      foot3d.popText(t('Unseen!'), foot.events.hitX, foot.events.hitY + 0.6, '#bfe8d0');
    }
    if (e.glance) {
      sfx.hunt('glance', at?.pan ?? 0, at?.near ?? 1);
      haptics.play('glance');
    }
    if (e.rally && at) sfx.hunt('rally', at.pan, at.near);
    if (e.caught && at) sfx.hunt('caught', at.pan, at.near);
    if (e.burst) {
      const ear = heard(e.x, e.y, 40);
      sfx.hunt('burst', ear?.pan ?? 0, ear?.near ?? 0.3);
      haptics.play('burst');
      foot3d.hunt.burst(e.x, e.y, ox);
      foot3d.addShake(16);
    }
    const z = e.who;
    if (z && e.did) {
      const ear = heard(z.x, z.y, 26);
      if (e.did === 'crash' && ear) {
        sfx.hunt('crash', ear.pan, ear.near);
        haptics.play('hit');
        foot3d.addShake(9);
      } else if (e.did === 'cry' && ear) {
        sfx.hunt('cry', ear.pan, ear.near);
        foot3d.hunt.ring('cry', z.x, z.y, ox);
        haptics.play('shriek');
      } else if (e.did === 'wind' && z.way === 'bull' && ear) {
        sfx.hunt('wind', ear.pan, ear.near);
        haptics.play('charge');
      } else if ((e.did === 'listen' || e.did === 'flail') && ear) sfx.hunt(e.did, ear.pan, ear.near);
    }
    // The first time one of them stands about near him and has not seen him: how to go about it.
    if (!play || save.tips.includes('sneak') || foot.t < 4 || storyStripPart.tipSoon) return;
    sneakTipT -= dt;
    if (sneakTipT > 0) return;
    sneakTipT = 0.5;
    if (foot.zombies.some((q) => q.active && q.down === 0 && !q.asleep && !q.by && foot.pack.unaware(q) && Math.hypot(q.x - foot.x, q.y - foot.y) < 9)) tip('sneak');
  };
  const aimDot = el('aimDot');
  const dogBtn = el('btnDog');
  const dogWord = el('dogWord');
  const dogRing = dogBtn.querySelector<HTMLElement>('.dog-ring')!;
  const DOG_WORDS: Record<DogJob | 'none', string> = { light: 'Wolf', attack: 'Attack', fetch: 'Fetch', show: 'Show', lead: 'Lead', stay: 'Stay', none: 'Sheru' };
  let dogT = 0;
  return {
    DOG_WORDS,
    aimDot,
    dogBtn,
    dogRing,
    get dogT() { return dogT; },
    set dogT(v) { dogT = v; },
    dogWord,
    drawSpotHud,
    huntFeel,
    updateSpot,
  };
}
