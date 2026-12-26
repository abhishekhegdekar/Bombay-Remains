import { type Device } from '../data/controls';
import { drawControls } from '../ui/controlsPage';
import { t } from '../i18n';
import { el, save, sfx, store, ui } from './core';
import { credits } from './credits';
import { saveSlots } from './saveSlots';

/** What this part needs of the game that is running. */
export interface Host {
  readonly deviceNow: () => Device;
  readonly renderSlots: ReturnType<typeof saveSlots>['renderSlots'];
  readonly rollCredits: ReturnType<typeof credits>['rollCredits'];
  readonly saveSlotsPart: ReturnType<typeof saveSlots>;
  readonly show: (which: HTMLElement | null) => void;
}

/** How to play, and the page of controls. */
export function guide(g: Host) {
  const { deviceNow, renderSlots, rollCredits, saveSlotsPart, show } = g;
  // How to play: shown once on a new player's first visit, and from the menu any time.
  const guidePages = [...document.querySelectorAll<HTMLElement>('#guide .guide-page')];
  const guideDots = [...document.querySelectorAll<HTMLElement>('#guideDots i')];
  let guidePage = 0;
  const showGuidePage = (i: number): void => {
    guidePage = Math.max(0, Math.min(guidePages.length - 1, i));
    guidePages.forEach((p, k) => (p.hidden = k !== guidePage));
    guideDots.forEach((d, k) => d.classList.toggle('is-on', k === guidePage));
    el('btnGuidePrev').style.visibility = guidePage === 0 ? 'hidden' : 'visible';
    el('btnGuideNext').textContent = t(guidePage === guidePages.length - 1 ? 'Let’s go' : 'Next');
  };
  const openGuide = (): void => {
    showGuidePage(0);
    show(el('guide'));
  };
  const closeGuide = (): void => {
    if (!save.settings.guideSeen) {
      save.settings.guideSeen = true;
      store.save(save);
    }
    show(ui.menu);
  };
  el('btnGuide').addEventListener('click', () => {
    sfx.unlock();
    openGuide();
  });
  el('btnGuideBack').addEventListener('click', closeGuide);
  el('btnGuidePrev').addEventListener('click', () => showGuidePage(guidePage - 1));
  el('btnGuideNext').addEventListener('click', () => (guidePage === guidePages.length - 1 ? closeGuide() : showGuidePage(guidePage + 1)));
  el('btnMenuCredits').addEventListener('click', () => {
    sfx.unlock();
    rollCredits([], () => show(ui.menu));
  });
  // Load: the story's save slots, or a save file.
  el('btnLoad').addEventListener('click', () => {
    sfx.unlock();
    saveSlotsPart.slotsFrom = ui.menu;
    renderSlots();
    show(el('slots'));
  });
  el('btnSlotsFile').addEventListener('click', () => el('importFile').click());
  // Controls: from the menu or from Settings, and back to wherever it was opened from.
  let controlsFrom: HTMLElement = ui.menu;
  const ctlTabs = Array.from(el('ctlTabs').querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  // On a phone or tablet the page about touch comes first.
  const touchTab = ctlTabs.find((b) => b.dataset.device === 'touch');
  if (touchTab && window.matchMedia('(pointer: coarse)').matches) el('ctlTabs').prepend(touchTab);
  const openDevice = (d: Device): void => {
    for (const b of ctlTabs) {
      b.setAttribute('aria-selected', String(b.dataset.device === d));
      if (b.dataset.device === d) b.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
    drawControls(el('ctlBody'), d);
    el('ctlBody').scrollTop = 0;
  };
  for (const b of ctlTabs) b.addEventListener('click', () => openDevice(b.dataset.device as Device));
  const openControls = (from: HTMLElement): void => {
    controlsFrom = from;
    show(el('controls'));
    openDevice(deviceNow());
  };
  el('btnControls').addEventListener('click', () => openControls(ui.menu));
  el('btnSettingsControls').addEventListener('click', () => openControls(ui.settings));
  el('btnPauseControls').addEventListener('click', () => openControls(ui.paused));
  for (const id of ['btnControlsBack', 'btnControlsDone']) el(id).addEventListener('click', () => show(controlsFrom));
  return {
    closeGuide,
    get controlsFrom() { return controlsFrom; },
    set controlsFrom(v) { controlsFrom = v; },
    openControls,
    openGuide,
  };
}
