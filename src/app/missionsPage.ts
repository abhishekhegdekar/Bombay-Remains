import { el, save, sfx, store, ui, type State } from './core';
import { DAILY_REWARD, missionText, nextStreak, type Mission } from '../systems/missions';

/** What this part needs of the game that is running. */
export interface Host {
  readonly bar: (host: HTMLElement, n: number, of: number) => void;
  readonly canClaim: () => boolean;
  readonly fmt: (n: number) => string;
  readonly refreshGoals: () => void;
  readonly renderWallet: () => void;
  readonly show: (which: HTMLElement | null) => void;
  readonly state: State;
  readonly today: () => string;
}

/** The missions page: the daily reward, today’s challenge and three missions. */
export function missionsPage(g: Host) {
  const { canClaim, fmt, refreshGoals, renderWallet, show, today } = g;
  // Missions screen: daily reward, today's challenge, three missions.
  const missionRow = (m: Mission, extra = ''): HTMLElement => {
    const row = document.createElement('div');
    const done = m.progress >= m.target;
    row.className = `mission${done ? ' is-done' : ''}`;
    const text = document.createElement('span');
    text.textContent = missionText(m);
    const payEl = document.createElement('span');
    payEl.className = 'mission-pay';
    payEl.textContent = done ? 'Done' : `+${fmt(m.reward)}`;
    const bar = document.createElement('span');
    bar.className = 'mission-bar';
    bar.innerHTML = `<i style="width:${Math.round((m.progress / m.target) * 100)}%"></i>`;
    const prog = document.createElement('span');
    prog.className = 'mission-prog';
    prog.textContent = `${fmt(m.progress)} of ${fmt(m.target)}${extra}`;
    row.append(text, payEl, bar, prog);
    return row;
  };
  const renderMissions = (): void => {
    refreshGoals();
    const claim = canClaim();
    const shown = claim ? nextStreak(save.streak.last, save.streak.day, today()) : save.streak.day;
    const days = el('dailyDays');
    days.textContent = '';
    DAILY_REWARD.forEach((coins, i) => {
      const d = document.createElement('span');
      const n = i + 1;
      d.className = `daily-day${n < shown || (n === shown && !claim) ? ' is-done' : ''}${n === shown ? ' is-today' : ''}`;
      d.innerHTML = `Day\u00a0${n}<b>${coins}</b>`;
      days.appendChild(d);
    });
    el('dailyStreak').textContent = save.streak.day > 1 || !claim ? `${shown}-day streak` : 'Come back every day for more';
    const btn = el<HTMLButtonElement>('btnClaim');
    btn.disabled = !claim;
    btn.textContent = claim ? `Claim ${DAILY_REWARD[shown - 1]} coins` : 'Come back tomorrow';
    const dm = el('dailyMission');
    dm.textContent = '';
    if (save.daily.mission) dm.appendChild(missionRow(save.daily.mission, ' · new one tomorrow'));
    const list = el('missionList');
    list.textContent = '';
    for (const m of save.missions) list.appendChild(missionRow(m));
  };
  el('btnClaim').addEventListener('click', () => {
    if (!canClaim()) return;
    const day = nextStreak(save.streak.last, save.streak.day, today());
    save.coins += DAILY_REWARD[day - 1]!;
    save.streak = { last: today(), day };
    store.save(save);
    sfx.coin(6);
    sfx.ding(3);
    renderWallet();
    renderMissions();
  });
  el('btnMissions').addEventListener('click', () => {
    sfx.unlock();
    renderMissions();
    show(el('missions'));
  });
  for (const id of ['btnMissionsDone', 'btnMissionsBack']) el(id).addEventListener('click', () => show(ui.menu));
  // A returning player sees the daily reward first.
  window.setTimeout(() => {
    if (g.state === 'menu' && !ui.menu.hidden && canClaim() && save.runs > 0) {
      renderMissions();
      show(el('missions'));
    }
  }, 900);
}
