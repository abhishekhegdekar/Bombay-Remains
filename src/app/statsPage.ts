import { ACHIEVEMENTS } from '../systems/achievements';
import { VEHICLE_ORDER } from '../data/vehicles';
import { el, save, sfx, ui } from './core';
import { formatDistance } from '../ui/format';

/** What this part needs of the game that is running. */
export interface Host {
  readonly fmt: (n: number) => string;
  readonly show: (which: HTMLElement | null) => void;
}

/** The numbers of every run so far, and the achievements. */
export function statsPage(g: Host) {
  const { fmt, show } = g;
  // Lifetime stats.
  const renderStats = (): void => {
    const t = save.totals;
    const hrs = Math.floor(t.time / 3600);
    const mins = Math.floor((t.time % 3600) / 60);
    const rows: Array<[string, string]> = [
      ['Distance driven', `${fmt(Math.round(t.dist / 1000))} km`],
      ['Time played', hrs ? `${hrs} h ${mins} min` : `${mins} min`],
      ['Runs', fmt(save.runs)],
      ['Best score', fmt(save.bestScore)],
      ['Best distance', formatDistance(save.bestDistance)],
      ['Coins collected', fmt(t.coins)],
      ['Near misses', fmt(t.nearMisses)],
      ['Zombies', fmt(t.kills)],
      ['Vehicles owned', `${save.ownedVehicles.length} of ${VEHICLE_ORDER.length}`],
      ['Endings seen', `${save.campaign.endings.length} of 2`],
    ];
    const dl = el('statsList');
    dl.textContent = '';
    for (const [k, v] of rows) {
      const d = document.createElement('div');
      const dt = document.createElement('dt');
      dt.textContent = k;
      const dd = document.createElement('dd');
      dd.textContent = v;
      d.append(dt, dd);
      dl.appendChild(d);
    }
  };
  const renderAchievements = (): void => {
    const list = el('achList');
    list.textContent = '';
    for (const a of ACHIEVEMENTS) {
      const li = document.createElement('li');
      const got = save.achievements.includes(a.id);
      li.className = got ? 'is-got' : '';
      const b = document.createElement('b');
      b.textContent = a.name;
      const s = document.createElement('span');
      s.textContent = a.desc;
      li.append(b, s);
      list.appendChild(li);
    }
    el('achCount').textContent = `${save.achievements.length} of ${ACHIEVEMENTS.length}`;
  };
  el('btnStats').addEventListener('click', () => {
    sfx.unlock();
    renderStats();
    renderAchievements();
    show(el('stats'));
  });
  for (const id of ['btnStatsDone', 'btnStatsBack']) el(id).addEventListener('click', () => show(ui.menu));
}
