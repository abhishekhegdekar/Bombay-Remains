import { CAMPS, type CampId } from '../data/campaign';
import { boardQuests, campTrust, nightReady, questOpen, type Quest } from '../data/quests';
import { paintColour } from '../data/upgrades';
import { StoryStage } from '../render3d/stage';
import { trackedJob } from '../systems/journal';
import { el, save, store, type State } from './core';
import { Veil } from '../ui/veil';
import { mapPicker } from './mapPicker';

/** What this part needs of the game that is running. */
export interface Host {
  readonly app: HTMLElement;
  boardStaged: boolean;
  readonly camp: () => CampId | null;
  readonly mode: 'free' | 'story' | 'foot';
  readonly setMode: ReturnType<typeof mapPicker>['setMode'];
  readonly show: (which: HTMLElement | null) => void;
  readonly stage: StoryStage;
  readonly startQuest: (q: Quest) => void;
  state: State;
  readonly veil: Veil;
}

/** The camp’s notice board: side quests, Camp Trust and the way on to the final night. */
export function noticeBoard(g: Host) {
  const { app, camp, show, stage, veil } = g;
  /** The camp notice board: side quests, Camp Trust, and the way on to the final night. */
  function openBoard(): void {
    veil.cover('', setBoard);
  }
  function setBoard(): void {
    const c = camp();
    if (!c) return;
    const cp = save.campaign;
    g.state = 'menu';
    if (g.mode !== 'story') g.setMode('story');
    el('boardCamp').textContent = CAMPS[c].name;
    const { trust, max } = campTrust(cp.quests, cp.flags);
    el('boardTrust').textContent = `${trust} of ${max}`;
    el('boardTrustFill').style.transform = `scaleX(${max ? (trust / max).toFixed(3) : '0'})`;
    const list = el('questList');
    list.textContent = '';
    let first: HTMLElement | null = null;
    const followed = trackedJob(cp);
    for (const q of boardQuests(CAMPS[c].name, cp.flags)) {
      const done = cp.quests.includes(q.id);
      const open = questOpen(q, cp.quests);
      const row = document.createElement('div');
      row.className = `quest${done ? ' is-done' : ''}${!done && !open ? ' is-locked' : ''}${q.id === followed ? ' is-tracked' : ''}`;
      const head = document.createElement('div');
      head.className = 'quest-head';
      const title = document.createElement('span');
      title.className = 'quest-title';
      title.textContent = q.title;
      head.appendChild(title);
      if (q.required) {
        const tag = document.createElement('span');
        tag.className = 'quest-tag';
        tag.textContent = 'Needed';
        head.appendChild(tag);
      }
      const giver = document.createElement('span');
      giver.className = 'quest-giver';
      giver.textContent = q.giver;
      const blurb = document.createElement('span');
      blurb.className = 'quest-blurb';
      const before = q.after ? boardQuests('', cp.flags).find((x) => x.id === q.after) : undefined;
      blurb.textContent = !done && !open && before ? `After “${before.title}”. ${q.blurb}` : q.blurb;
      const go = document.createElement('button');
      go.type = 'button';
      go.className = 'quest-go';
      go.disabled = done || !open;
      go.textContent = done ? 'Done' : open ? 'Help' : 'Later';
      go.setAttribute('aria-label', `${q.title}: ${go.textContent}`);
      const reward = document.createElement('span');
      reward.className = 'quest-reward';
      reward.textContent = `+${q.trust} trust · +${q.scrap} scrap`;
      go.addEventListener('click', () => g.startQuest(q));
      row.append(head, giver, blurb, reward, go);
      list.appendChild(row);
      if (!go.disabled && (!first || q.id === followed)) first = go;
    }
    const ready = nightReady(cp.quests);
    const night = el('btnNight') as HTMLButtonElement;
    night.disabled = !ready;
    el('boardNote').textContent = ready
      ? trust >= max ? 'Everyone in the camp knows your name.' : 'The jobs marked Needed are done. The rest can still help people before the final night.'
      : 'Do the jobs marked Needed to reach the final night.';
    store.save(save);
    // Behind the board, the camp at night: the staged set, held on its wide shot.
    if (save.settings.graphics !== 'low' && !g.boardStaged) {
      stage.resize(app.clientWidth, app.clientHeight);
      stage.build('camp', 'night', { dog: true, survivor: null, crew: cp.helpers, crewNames: cp.crew, paint: paintColour(save.paint) });
      stage.speak('narrator', 'calm', 'wide');
      g.boardStaged = true;
    }
    show(el('campBoard'));
    (first ?? night).focus({ preventScroll: true });
  }
  /** Frees the board's backdrop when leaving it. */
  const leaveBoard = (): void => {
    if (!g.boardStaged) return;
    g.boardStaged = false;
    stage.dispose();
  };
  return { leaveBoard, openBoard, setBoard };
}
