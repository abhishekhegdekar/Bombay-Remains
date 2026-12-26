import { CAMPS, chapterAt, isCampId, kmDone, routeKm } from '../data/campaign';
import { type CampaignSave } from '../storage/save';
import { el, save, sfx, store, ui } from './core';
import { statsPage } from './statsPage';

/** What this part needs of the game that is running. */
export interface Host {
  readonly fmt: (n: number) => string;
  readonly renderStoryPick: () => void;
  readonly renderWallet: () => void;
  readonly runNode: (carryOn?: boolean) => void;
  readonly show: (which: HTMLElement | null) => void;
}

/** Save slots: copies of the story to go back to. */
export function saveSlots(g: Host) {
  const { fmt, renderStoryPick, renderWallet, runNode, show } = g;
  // Save slots: copies of the story you can go back to.
  const slotLabel = (c: CampaignSave): string => {
    const [num, title] = chapterAt(isCampId(c.camp) ? c.camp : null, c.node);
    return `Chapter ${num}: ${title}`;
  };
  const slotMeta = (c: CampaignSave, at: number): string => {
    const parts: string[] = [];
    if (isCampId(c.camp)) parts.push(CAMPS[c.camp].name, `${Math.max(0, Math.round(routeKm(c.camp) - kmDone(c.camp, c.node)))} km to go`.replace(/^0 km to go$/, 'At the camp'));
    if (c.helpers) parts.push(`${c.helpers} survivor${c.helpers > 1 ? 's' : ''}`);
    if (at) parts.push(new Date(at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }));
    return parts.join(' · ');
  };
  const renderSlots = (): void => {
    const list = el('slotList');
    list.textContent = '';
    const cur = document.createElement('div');
    cur.className = 'slot';
    cur.innerHTML = `<span class="slot-name"></span><span class="slot-meta"></span>`;
    cur.querySelector('.slot-name')!.textContent = save.campaign.started ? `Now: ${slotLabel(save.campaign)}` : 'No story in progress';
    cur.querySelector('.slot-meta')!.textContent = save.campaign.started ? `Auto-saved · ${slotMeta(save.campaign, 0)}` : 'Start the story, then save it here.';
    list.appendChild(cur);
    save.slots.forEach((slot, i) => {
      const row = document.createElement('div');
      row.className = `slot${slot ? '' : ' is-empty'}`;
      const name = document.createElement('span');
      name.className = 'slot-name';
      name.textContent = slot ? `Slot ${i + 1} · ${slotLabel(slot.campaign)}` : `Slot ${i + 1} · empty`;
      const meta = document.createElement('span');
      meta.className = 'slot-meta';
      meta.textContent = slot ? slotMeta(slot.campaign, slot.at) : 'Nothing saved here yet.';
      const acts = document.createElement('div');
      acts.className = 'slot-actions';
      const mk = (label: string, main: boolean, disabled: boolean, fn: () => void): void => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.disabled = disabled;
        if (main) b.className = 'is-main';
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          fn();
        });
        acts.appendChild(b);
      };
      mk('Save', false, !save.campaign.started, () => {
        save.slots[i] = { at: Date.now(), campaign: structuredClone(save.campaign) };
        store.save(save);
        sfx.ding(2);
        renderSlots();
      });
      mk('Load', true, !slot, () => {
        if (!slot) return;
        // Keep endings seen across every slot.
        const endings = [...new Set([...save.campaign.endings, ...slot.campaign.endings])];
        save.campaign = { ...structuredClone(slot.campaign), endings };
        save.last = 'story';
        store.save(save);
        sfx.ding(3);
        renderStoryPick();
        renderWallet();
        runNode(true);
      });
      row.append(name, meta, acts);
      list.appendChild(row);
    });
    const used = save.slots.filter(Boolean).length;
    el('storySlotsCount').textContent = used ? `${used} of 3 used` : '3 slots';
  };
  let slotsFrom: HTMLElement = ui.storyPick;
  el('btnStorySlots').addEventListener('click', () => {
    slotsFrom = ui.storyPick;
    renderSlots();
    show(el('slots'));
  });
  el('btnSlotsBack').addEventListener('click', () => el('btnSlotsDone').click());
  el('btnSlotsDone').addEventListener('click', () => {
    if (slotsFrom === ui.menu) {
      show(ui.menu);
      return;
    }
    renderStoryPick();
    show(ui.storyPick);
  });

  statsPage({
    fmt,
    show,
  });
  return {
    renderSlots,
    get slotsFrom() { return slotsFrom; },
    set slotsFrom(v) { slotsFrom = v; },
  };
}
