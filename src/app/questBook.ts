import { Input } from '../core/input';
import { type CampId, type CampaignNode, type DriveNode } from '../data/campaign';
import { type Quest } from '../data/quests';
import { FootWorld } from '../systems/foot';
import { FootControls } from '../core/footControls';
import { type PlacePlay } from '../ui/placePlay';
import { moraleWord } from '../systems/roadTrip';
import { journal } from '../systems/journal';
import { writeBook, type BookPage, type NowPage } from '../ui/questBook';
import { whatToDo } from '../ui/goal';
import { t } from '../i18n';
import { el, save, sfx, store, ui, type State } from './core';
import { Haptics } from '../core/haptics';
import { World } from '../systems/world';
import { missionText } from '../systems/missions';
import { formatDistance } from '../ui/format';

/** What this part needs of the game that is running. */
export interface Host {
  readonly camp: () => CampId | null;
  readonly driveMetres: (n: DriveNode) => number;
  readonly driveOffset: number;
  readonly fmt: (n: number) => string;
  readonly foot: FootWorld;
  readonly footIn: FootControls;
  readonly haptics: Haptics;
  readonly hoursLeft: () => number;
  readonly inCampaign: boolean;
  readonly input: Input;
  readonly mode: 'free' | 'story' | 'foot';
  readonly node: () => CampaignNode | undefined;
  readonly quest: Quest | null;
  readonly questDone: boolean;
  readonly questEl: HTMLElement;
  readonly questText: () => string | null;
  readonly questTextEl: HTMLElement;
  readonly resume: () => void;
  readonly roadKm: () => [number, number] | null;
  readonly setBoard: () => void;
  readonly setQuest: (text: string | null, done?: boolean) => void;
  readonly show: (which: HTMLElement | null) => void;
  readonly spot: PlacePlay | null;
  state: State;
  readonly world: World;
}

/** The quest book: where the story stands, this minute’s goal, the camp’s jobs and who is along. */
export function questBook(g: Host) {
  const { fmt, foot, footIn, haptics, input, questEl, questText, questTextEl, resume, setQuest, show, world } = g;
  // The quest book: where the story stands, this minute's goal, the camp's jobs and who is along.
  // Opened on the left from play, the pause card or the camp's notice board; time stands still while it is up.
  let bookFrom: 'play' | 'paused' | 'board' = 'play';
  const steadyGoal = (): boolean => g.mode === 'foot' && !g.spot && foot.exitOpen && (foot.tasks.on ? foot.tasks.over : g.questDone);
  const bookPage = (): BookPage => {
    const cp = save.campaign;
    const story = g.inCampaign || bookFrom === 'board';
    const n = story ? g.node() : undefined;
    const c = story ? g.camp() : null;
    const facts: Array<[string, string]> = [];
    let now: NowPage | null = null;
    if (bookFrom !== 'board') {
      const steps: NowPage['steps'] = [];
      if (g.spot) steps.push(...g.spot.steps());
      else if (g.mode === 'foot') {
        const all = foot.level.tasks ?? [];
        const at = foot.tasks.over ? all.length : foot.tasks.i;
        all.slice(0, at + 1).forEach((s, i) => steps.push({ text: t(whatToDo(s.goal)), done: i < at, count: i === at ? foot.tasks.count() : undefined }));
        if (!all.length && foot.level.goal > 0) facts.push([t(ui.hudLabel.textContent ?? 'Found'), `${Math.min(foot.found, foot.level.goal)} of ${foot.level.goal}`]);
      } else if (g.mode === 'story' && g.inCampaign && n?.kind === 'drive') {
        const m = g.driveMetres(n);
        facts.push(['This drive', `${formatDistance(Math.min(m, world.dist + g.driveOffset))} of ${formatDistance(m)}`]);
        facts.push(['Tank', `${Math.round(Math.max(0, world.fuel) * 100)}%`]);
      } else facts.push([t('Distance'), formatDistance(world.dist)]);
      const goal = steadyGoal() ? foot.level.out ?? g.quest?.doneFlash ?? 'Got everything. Now out.' : questText() ?? '';
      now = { place: g.quest?.title ?? n?.place ?? (g.mode === 'free' ? 'Free Run' : 'The road'), goal: t(goal), steps };
    }
    const j = story ? journal(cp) : null;
    const km = g.roadKm();
    if (j?.road && km) j.road = { done: km[0], total: km[1] };
    if (j && c) facts.push(['Hours to spare', String(g.hoursLeft())]);
    if (j) {
      facts.push(['Zombies put down', fmt(cp.kills + (g.mode === 'foot' && !g.spot && bookFrom !== 'board' ? foot.kills : 0))]);
      facts.push(['Kind acts', String(cp.kindness)]);
    }
    if (j) facts.push(['Scrap', fmt(save.scrap)]);
    else facts.push(['Coins', fmt(save.coins)], ['Best run', formatDistance(save.bestDistance)]);
    return {
      journal: j, now, guided: save.settings.guide,
      missions: g.mode === 'free' ? [...save.missions, ...(save.daily.mission ? [save.daily.mission] : [])].map((m) => ({ text: missionText(m), done: m.progress >= m.target, count: `${fmt(m.progress)} of ${fmt(m.target)}` })) : [],
      facts, crew: j ? cp.crew : [], morale: j && c ? { k: cp.morale / 100, word: moraleWord(cp.morale) } : null,
    };
  };
  const drawBook = (focus?: string): void => {
    const body = el('bookBody');
    const top = body.scrollTop;
    writeBook(body, bookPage(), {
      guide: (on) => {
        save.settings.guide = on;
        store.save(save);
        if (bookFrom !== 'board' && !g.questDone) setQuest(questText());
        questEl.hidden = !on || !questTextEl.textContent;
        drawBook('#btnBookGuide');
      },
      track: (id) => {
        save.campaign.track = id;
        store.save(save);
        drawBook(`[data-job="${id}"]`);
      },
    });
    body.scrollTop = focus ? top : 0;
    if (focus) body.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
  };
  const openBook = (from: typeof bookFrom): void => {
    bookFrom = from;
    if (from === 'play') {
      if (g.state !== 'play' && g.state !== 'countdown') return;
      g.state = 'paused';
      ui.count.hidden = true;
      sfx.suspend();
      haptics.stop();
    }
    drawBook();
    show(el('book'));
    // The board stays up behind it, with the camp at night.
    if (from === 'board') el('campBoard').hidden = false;
    el('btnBookClose').focus({ preventScroll: true });
  };
  const closeBook = (): void => {
    if (el('book').hidden) return;
    if (bookFrom === 'board') {
      g.setBoard();
    } else if (bookFrom === 'paused') show(ui.paused);
    else if (g.mode === 'foot') {
      // On foot he looks up and walks on; at the wheel the road counts back in.
      sfx.unlock();
      input.clear();
      footIn.reset();
      g.state = 'play';
      show(null);
    } else resume();
  };
  const toggleBook = (): void => {
    if (!el('book').hidden) closeBook();
    else if (g.state === 'play' || g.state === 'countdown') openBook('play');
    else if (!ui.paused.hidden) openBook('paused');
    else if (!el('campBoard').hidden) openBook('board');
  };
  el('btnBook').addEventListener('click', (e) => {
    e.stopPropagation();
    openBook('play');
  });
  el('btnBook').addEventListener('pointerdown', (e) => e.stopPropagation());
  el('btnPauseBook').addEventListener('click', () => openBook('paused'));
  el('btnBoardBook').addEventListener('click', () => openBook('board'));
  el('btnBookClose').addEventListener('click', closeBook);
  // A tap beside the page closes it.
  el('book').addEventListener('click', (e) => {
    if (e.target === el('book')) closeBook();
  });
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyB' || e.repeat || e.target instanceof HTMLInputElement) return;
    toggleBook();
  });
  return { closeBook, toggleBook };
}
