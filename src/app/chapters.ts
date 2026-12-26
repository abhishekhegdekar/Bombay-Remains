import { CAMPS, CAMP_ORDER, campaignNodes, chapterAt, type CampId, type CampaignNode } from '../data/campaign';
import { newCampaign } from '../storage/save';
import { type VehicleDef } from '../data/vehicles';
import { type MapDef } from '../data/maps';
import { type CineKind } from '../render3d/cinematic';
import { el, save, sfx, store } from './core';
import { mapPicker } from './mapPicker';

/** What this part needs of the game that is running. */
export interface Host {
  readonly again: () => void;
  readonly camp: () => CampId | null;
  continueSub: () => string | null;
  readonly map: MapDef;
  readonly node: () => CampaignNode | undefined;
  readonly playCine: (kind: CineKind | 'dam' | 'wolf', done: () => void) => void;
  readonly renderStoryPick: () => void;
  readonly renderWallet: () => void;
  readonly runNode: (carryOn?: boolean) => void;
  readonly setMode: ReturnType<typeof mapPicker>['setMode'];
  readonly show: (which: HTMLElement | null) => void;
  readonly start: () => void;
  readonly storyStatus: () => string;
  readonly vehicle: VehicleDef;
}

/** Chapter select: every chapter reached on any route can be played again from its start. */
export function chapterSelect(g: Host) {
  const { camp, node, playCine, renderStoryPick, renderWallet, runNode, show, start, storyStatus } = g;
  /** Chapter select: every chapter reached on any route can be played again from its start. */
  const chapterList = el('chapterList');
  const renderChapters = (): void => {
    chapterList.textContent = '';
    if (save.campaign.started) {
      // Saves from before chapter select: count the chapter the story is in now.
      const key = camp() ?? '';
      save.chapters[key] = Math.max(save.chapters[key] ?? 0, chapterAt(camp(), save.campaign.node)[0]);
    }
    const entries: Array<{ camp: CampId | null; num: number; title: string; at: number }> = [];
    const add = (c: CampId | null, upTo: number, from: number): void => {
      campaignNodes(c).forEach((n, i) => {
        if (n.chapter && n.chapter[0] >= from && n.chapter[0] <= upTo) entries.push({ camp: c, num: n.chapter[0], title: n.chapter[1], at: i });
      });
    };
    if ((save.chapters[''] ?? 0) >= 1 || save.campaign.started) add(null, 1, 1);
    for (const c of CAMP_ORDER) if ((save.chapters[c] ?? 0) >= 2) add(c, save.chapters[c]!, 2);
    el('chapterHead').hidden = entries.length === 0;
    for (const e of entries) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chapter-chip';
      const label = `${e.num} · ${e.title}${e.camp ? ` · ${CAMPS[e.camp].name}` : ''}`;
      b.textContent = label;
      let armed = 0;
      b.addEventListener('click', () => {
        const free = save.slots.findIndex((x) => x === null);
        if (performance.now() >= armed) {
          armed = performance.now() + 3000;
          b.textContent = save.campaign.started
            ? free >= 0 ? `Tap again · story so far goes to Slot ${free + 1}` : 'Tap again · slots full, story so far is lost'
            : 'Tap again to play';
          sfx.thud();
          window.setTimeout(() => {
            if (performance.now() >= armed) b.textContent = label;
          }, 3100);
          return;
        }
        if (save.campaign.started && free >= 0) save.slots[free] = { at: Date.now(), campaign: structuredClone(save.campaign) };
        // A replayed chapter starts fresh: a full tank, nobody picked up yet.
        save.campaign = { ...newCampaign(save.campaign.endings), started: true, camp: e.camp, node: e.at };
        save.last = 'story';
        store.save(save);
        sfx.unlock();
        renderWallet();
        runNode();
      });
      chapterList.appendChild(b);
    }
  };
  el('btnStoryGo').addEventListener('click', () => {
    sfx.unlock();
    runNode(true);
  });
  /** A button that needs a second tap within 3 s to do something that cannot be undone. */
  const confirmTap = (b: HTMLElement, label: string, act: () => void): void => {
    let armed = 0;
    b.addEventListener('click', () => {
      if (performance.now() < armed) {
        armed = 0;
        b.textContent = label;
        act();
        return;
      }
      armed = performance.now() + 3000;
      b.textContent = 'Tap again to confirm';
      sfx.thud();
      window.setTimeout(() => {
        if (performance.now() >= armed) b.textContent = label;
      }, 3100);
    });
  };
  // New game: back to Chapter 1. The story so far goes into an empty slot so it is never lost by accident.
  const newGameBtn = el('storyNewBtn');
  let newArmed = 0;
  el('btnProlog').addEventListener('click', () => {
    const back = el('storyPick');
    playCine('prologue', () => show(back));
  });
  el('btnStoryNew').addEventListener('click', () => {
    const free = save.slots.findIndex((x) => x === null);
    if (performance.now() >= newArmed) {
      newArmed = performance.now() + 3000;
      newGameBtn.textContent = free >= 0 ? 'Tap again' : 'Tap again to lose it';
      sfx.thud();
      window.setTimeout(() => {
        if (performance.now() >= newArmed) newGameBtn.textContent = 'Start';
      }, 3100);
      return;
    }
    newArmed = 0;
    newGameBtn.textContent = 'Start';
    if (free >= 0) save.slots[free] = { at: Date.now(), campaign: structuredClone(save.campaign) };
    save.campaign = newCampaign(save.campaign.endings);
    save.last = 'story';
    store.save(save);
    sfx.unlock();
    renderStoryPick();
    renderWallet();
    runNode();
  });

  // Continue from the menu: back into the story, or another Free Run on the last map.
  g.continueSub = (): string | null => {
    if (save.last === 'story' && save.campaign.started) return node()?.place ?? storyStatus().replace(/^Continue · /, '');
    if (save.last === 'free' && save.runs > 0) return `Free Run · ${g.map.name} in ${g.map.dead ? 'Raj’s SUV' : `the ${g.vehicle.name}`}`;
    return null;
  };
  renderWallet();
  el('btnContinue').addEventListener('click', () => {
    sfx.unlock();
    if (save.last === 'story' && save.campaign.started) runNode(true);
    else {
      g.setMode('free');
      start();
    }
  });
  return { confirmTap, renderChapters };
}
