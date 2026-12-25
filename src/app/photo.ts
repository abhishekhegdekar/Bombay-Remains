import { giveFile, inApp } from '../platform/androidApp';
import { defaultSave } from '../storage/save';
import { Renderer3D } from '../render3d/renderer3d';
import { t } from '../i18n';
import { el, save, sfx, store, ui, type State } from './core';

/** What this part needs of the game that is running. */
export interface Host {
  readonly chapterStart: () => number;
  readonly confirmTap: (b: HTMLElement, label: string, act: () => void) => void;
  readonly flash: (text: string, ms?: number) => void;
  readonly inCampaign: boolean;
  readonly mode: 'free' | 'story' | 'foot';
  readonly overReady: boolean;
  readonly renderer: Renderer3D;
  readonly runNode: () => void;
  readonly show: (which: HTMLElement | null) => void;
  readonly start: () => void;
  readonly state: State;
  readonly toMenu: () => void;
}

/** Photo mode: from the pause card, orbit the ride, pick a filter and save a picture. */
export function photoMode(g: Host) {
  const { chapterStart, confirmTap, flash, runNode, show, start, toMenu } = g;
  // Photo mode: from the pause menu, orbit the ride, pick a filter and save a picture.
  const PHOTO_FILTERS: Array<[string, string]> = [
    ['Normal', ''],
    ['Warm', 'sepia(0.25) saturate(1.3) brightness(1.05)'],
    ['Monsoon', 'saturate(0.75) hue-rotate(-12deg) contrast(1.1) brightness(0.95)'],
    ['Noir', 'grayscale(1) contrast(1.3)'],
    ['Old film', 'sepia(0.7) contrast(1.1) brightness(0.95)'],
    ['Neon', 'saturate(1.8) contrast(1.15)'],
  ];
  let photoFilter = 0;
  const photoBar = el('photoBar');
  const gameCanvas = el<HTMLCanvasElement>('game');
  const renderFilters = (): void => {
    const host = el('photoFilters');
    host.textContent = '';
    PHOTO_FILTERS.forEach(([name], i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = t(name);
      b.setAttribute('aria-pressed', String(i === photoFilter));
      b.addEventListener('click', () => {
        photoFilter = i;
        gameCanvas.style.filter = PHOTO_FILTERS[i]![1];
        renderFilters();
      });
      host.appendChild(b);
    });
  };
  const openPhoto = (): void => {
    if (g.mode === 'foot') return;
    g.renderer.photo = { yaw: 0.6, pitch: 0.45, dist: 9 };
    ui.paused.hidden = true;
    document.body.classList.add('photo-on');
    photoBar.hidden = false;
    renderFilters();
    gameCanvas.style.filter = PHOTO_FILTERS[photoFilter]![1];
  };
  const closePhoto = (): void => {
    if (!g.renderer.photo) return;
    g.renderer.photo = null;
    document.body.classList.remove('photo-on');
    photoBar.hidden = true;
    gameCanvas.style.filter = '';
    show(ui.paused);
  };
  el('btnPhoto').addEventListener('click', openPhoto);
  el('btnPhotoDone').addEventListener('click', closePhoto);
  const zoom = (k: number): void => {
    if (g.renderer.photo) g.renderer.photo.dist = Math.max(4, Math.min(22, g.renderer.photo.dist * k));
  };
  el('btnPhotoIn').addEventListener('click', () => zoom(0.85));
  el('btnPhotoOut').addEventListener('click', () => zoom(1.18));
  let dragX = -1;
  let dragY = 0;
  gameCanvas.addEventListener('pointerdown', (e) => {
    if (!g.renderer.photo) return;
    dragX = e.clientX;
    dragY = e.clientY;
  });
  window.addEventListener('pointermove', (e) => {
    const ph = g.renderer.photo;
    if (!ph || dragX < 0) return;
    ph.yaw -= (e.clientX - dragX) * 0.008;
    ph.pitch = Math.max(0.06, Math.min(1.4, ph.pitch + (e.clientY - dragY) * 0.006));
    dragX = e.clientX;
    dragY = e.clientY;
  });
  window.addEventListener('pointerup', () => (dragX = -1));
  gameCanvas.addEventListener('wheel', (e) => {
    if (!g.renderer.photo) return;
    e.preventDefault();
    zoom(e.deltaY > 0 ? 1.1 : 0.9);
  }, { passive: false });
  el('btnPhotoSave').addEventListener('click', () => {
    const url = g.renderer.snapshot(PHOTO_FILTERS[photoFilter]![1]);
    if (!url) return;
    sfx.ding(2);
    void fetch(url).then((r) => r.blob()).then((b) => giveFile(`bombay-remains-${Date.now()}.png`, b));
    // (The app says so itself, once the player has picked a place.)
    if (!inApp) flash(t('Photo saved'), 1200);
  });

  el('btnRestart').addEventListener('click', () => {
    if (g.state !== 'paused') return;
    start();
  });
  el('btnRestartChapter').addEventListener('click', () => {
    if (g.state !== 'paused' || !g.inCampaign) return;
    save.campaign.node = chapterStart();
    store.save(save);
    runNode();
  });
  confirmTap(el('btnResetAll'), 'Reset all progress', () => {
    Object.assign(save, defaultSave(), { settings: save.settings, muted: save.muted });
    store.save(save);
    window.location.reload();
  });
  ui.btnMenu.addEventListener('click', () => g.overReady && toMenu());
  const unlockOnce = (): void => sfx.unlock();
  window.addEventListener('pointerdown', unlockOnce, { once: true });
  window.addEventListener('keydown', unlockOnce, { once: true });
  return { closePhoto };
}
