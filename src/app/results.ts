import type { TopLane } from '../ui/topLane';
import { unlock, type Feat } from '../systems/achievements';
import { FootWorld, type FootLevel } from '../systems/foot';
import { RIDE_PAINTS, type VehicleDef } from '../data/vehicles';
import { type MapDef } from '../data/maps';
import { t } from '../i18n';
import { el, save, sfx, store, ui, type State } from './core';
import { World } from '../systems/world';
import { addRun, missionText } from '../systems/missions';
import { BALANCE as B } from '../data/balance';
import { MISSION_SET, SECRETS, SET_BONUS, levelFor, levelReward, reportCard } from '../systems/freeRun';
import { formatDistance } from '../ui/format';
import { storyStrip } from './strip';

/** What this part needs of the game that is running. */
export interface Host {
  readonly campaignOver: ReturnType<typeof storyStrip>['campaignOver'];
  readonly countOf: (n: number, what: string) => string;
  readonly fmt: (n: number) => string;
  readonly foot: FootWorld;
  readonly footOut: (level: FootLevel) => string;
  readonly hideComms: ReturnType<typeof storyStrip>['hideComms'];
  readonly inCampaign: boolean;
  readonly lane: TopLane;
  readonly map: MapDef;
  readonly mode: 'free' | 'story' | 'foot';
  overAction: 'again' | 'continue' | 'restart' | 'checkpoint';
  overReady: boolean;
  overTimer: number;
  readonly refreshGoals: () => void;
  readonly renderWallet: () => void;
  readonly replay: (node: HTMLElement, cls: string) => void;
  readonly show: (which: HTMLElement | null) => void;
  state: State;
  readonly vehicle: VehicleDef;
  readonly world: World;
}

/** How a run or a walk ended: the card with the numbers, the rewards and what comes next; and the achievements. */
export function results(g: Host) {
  const { countOf, fmt, foot, footOut, refreshGoals, renderWallet, replay, show, world } = g;
  // Achievements: unlocked from the save after each run, or by a feat; a toast shows each new one.
  const achQueue: Array<{ name: string; desc: string }> = [];
  let achShowing = false;
  const nextAch = (): void => {
    const a = achQueue.shift();
    const box = el('achToast');
    if (!a) {
      achShowing = false;
      box.hidden = true;
      return;
    }
    achShowing = true;
    el('achName').textContent = a.name;
    el('achDesc').textContent = a.desc;
    box.hidden = false;
    g.lane.now();
    replay(box, 'is-in');
    sfx.ding(3);
    window.setTimeout(nextAch, 3200);
  };
  const achieve = (feat?: Feat): void => {
    const got = unlock(save, feat);
    if (!got.length) return;
    store.save(save);
    achQueue.push(...got);
    if (!achShowing) nextAch();
  };
  const gameOver = (): void => {
    g.state = 'over';
    if (g.mode === 'foot') g.hideComms();
    for (const x of document.querySelectorAll<HTMLElement>('.stats-extra')) x.hidden = true;
    el('btnCredits').hidden = true;
    const d = world.dist;
    const score = world.score;
    const story = g.mode !== 'free';
    // Every Free Run pays something for the distance, so even a short run moves you toward the next ride.
    const distBonus = story ? 0 : Math.floor(d / B.distanceCoinMetres);
    const isBest = !story && score > save.bestScore;
    // Best distance on this road, for the report card (kept in the record older saves used for a ghost).
    const prevBestDist = g.mode === 'free' ? (save.ghosts[g.map.id]?.d ?? 0) : 0;
    save.runs++;
    if (isBest) save.bestScore = score;
    const tot = save.totals;
    if (g.mode === 'foot') tot.kills += foot.kills;
    else {
      tot.dist += d;
      tot.coins += world.coinCount + distBonus;
      tot.kills += world.kills;
      tot.nearMisses += world.nearMisses;
    }
    achieve(g.mode === 'story' && world.endReason === 'arrived' && world.firstDentAt < 0 ? 'untouched' : undefined);
    if (g.mode === 'foot') {
      // Escaping keeps the scrap and adds a bonus; going down still keeps half of it.
      save.scrap += foot.escaped ? foot.scrap + 15 : Math.floor(foot.scrap / 2);
      if (g.inCampaign) save.campaign.kills += foot.kills;
      // Rounds spent or found count only if Raj got out; going down puts him back as he went in.
      if (g.inCampaign && foot.escaped && foot.hasPistol) {
        save.campaign.mag = foot.mag;
        save.campaign.ammo = foot.ammo;
      }
    } else if (story) {
      save.scrap += world.coinCount;
    } else {
      save.points += score;
      save.coins += world.coinCount + distBonus;
      save.bestByMap[g.map.id] = Math.max(save.bestByMap[g.map.id] ?? 0, score);
      if (d > save.bestDistance) save.bestDistance = d;
      if (d > prevBestDist) save.ghosts[g.map.id] = { d, l: '' };
    }
    store.save(save);
    ui.overDist.textContent = formatDistance(d);
    ui.overScore.textContent = score.toLocaleString('en-IN');
    ui.overNear.textContent = String(world.nearMisses);
    ui.overCombo.textContent = world.bestCombo > 1 ? `×${world.bestCombo}` : String(world.bestCombo);
    ui.overBest.textContent = `Best score: ${save.bestScore.toLocaleString('en-IN')} · Best distance: ${formatDistance(save.bestDistance)}`;
    if (g.mode === 'free') {
      const run = {
        dist: d, nearMisses: world.nearMisses, bestCombo: world.bestCombo, coins: world.coinCount,
        cleanDist: world.firstDentAt < 0 ? d : world.firstDentAt, powers: world.powersTaken, kills: world.kills, map: g.map.id,
      };
      const done: string[] = [];
      let pay = 0;
      for (const m of save.missions) {
        if (addRun(m, run)) {
          pay += m.reward;
          save.missionLevel++;
          done.push(`${missionText(m)} (+${fmt(m.reward)})`);
          // Every third mission finishes a set, for a bonus.
          if (save.missionLevel % MISSION_SET === 0) {
            pay += SET_BONUS;
            done.push(`Mission set ${save.missionLevel / MISSION_SET} complete (+${fmt(SET_BONUS)})`);
          }
        }
      }
      const dm = save.daily.mission;
      if (dm && !save.daily.done && addRun(dm, run)) {
        save.daily.done = true;
        pay += dm.reward;
        done.push(`Daily challenge: ${missionText(dm)} (+${fmt(dm.reward)})`);
      }
      save.coins += pay;
      refreshGoals();
      store.save(save);
      if (done.length) {
        ui.overBest.textContent = `Mission done! ${done.join(' · ')}`;
        sfx.ding(3);
      } else {
        // The closest mission, so there is always a next thing to go for.
        const next = [...save.missions].sort((a, b) => b.progress / b.target - a.progress / a.target)[0];
        if (next) ui.overBest.textContent = `Next mission: ${missionText(next)} · ${fmt(next.progress)} of ${fmt(next.target)}`;
      }
    }
    ui.overBadge.hidden = !isBest;
    ui.overTitle.textContent = story
      ? (world.endReason === 'fuel' ? 'Out of fuel!' : 'The SUV is wrecked!')
      : isBest ? 'New record!' : g.map.dead ? 'The SUV is wrecked!' : `${g.vehicle.id === 'auto' ? 'Auto' : g.vehicle.name} broke down!`;
    const earned: string[] = [];
    if (story) {
      earned.push(`${countOf(world.kills, 'zombie')} knocked down`);
      if (world.coinCount > 0) earned.push(`+${fmt(world.coinCount)} scrap`);
    } else {
      if (g.map.dead && world.kills > 0) earned.push(`${countOf(world.kills, 'zombie')} knocked down`);
      if (world.coinCount + distBonus > 0) earned.push(`+${fmt(world.coinCount + distBonus)} coins (${fmt(distBonus)} for distance)`);
      if (score > 0) earned.push(`+${fmt(score)} points for Story Mode`);
    }
    // Free Run: the player level, and a report card on the run.
    const gradeEl = el('overGrade');
    gradeEl.hidden = g.mode !== 'free';
    if (g.mode === 'free') {
      save.freeDist += d;
      const lv = levelFor(save.freeDist).level;
      while (save.level < lv) {
        save.level++;
        const pay = levelReward(save.level);
        save.coins += pay;
        earned.push(`Level ${save.level}! +${fmt(pay)} coins`);
        // Every fifth level gives the next paint free.
        if (save.level % 5 === 0) {
          const p = RIDE_PAINTS.find((x) => x.price >= 0 && !save.ridePaints.includes(x.id));
          if (p) {
            save.ridePaints.push(p.id);
            earned.push(`${p.name} paint unlocked`);
          }
        }
      }
      // Secret goals: each found one gives a paint you can't buy.
      const sr = { bestCombo: world.bestCombo, fares: world.faresDone, cleanDist: world.firstDentAt < 0 ? d : world.firstDentAt, dist: d, abilities: world.abilitiesUsed, kills: world.kills };
      for (const sec of SECRETS) {
        if (save.secrets.includes(sec.id) || !sec.test(sr)) continue;
        save.secrets.push(sec.id);
        if (!save.ridePaints.includes(sec.paint)) save.ridePaints.push(sec.paint);
        earned.push(`Secret found: ${sec.name}! ${RIDE_PAINTS.find((x) => x.id === sec.paint)?.name ?? ''} paint unlocked`);
        sfx.ding(5);
      }
      store.save(save);
      const card = reportCard({
        dist: d, best: prevBestDist, nearMisses: world.nearMisses, bestCombo: world.bestCombo,
        cleanDist: world.firstDentAt < 0 ? d : world.firstDentAt, coins: world.coinCount, fares: world.faresDone, abilities: world.abilitiesUsed, kills: world.kills,
      });
      gradeEl.innerHTML = '<span class="grade-letter"></span><span class="grade-notes"></span>';
      gradeEl.querySelector('.grade-letter')!.textContent = card.grade;
      gradeEl.querySelector('.grade-notes')!.textContent = card.notes.map((n) => t(n)).join(' · ');
      gradeEl.dataset.grade = card.grade;
    }
    ui.overEarned.textContent = earned.join(' · ');
    const labels = g.mode === 'foot' ? ['You found', 'Zombies', 'Health', 'Scrap'] : ['You drove', 'Score', 'Near misses', 'Best combo'];
    ['overFinalLabel', 'overL1', 'overL2', 'overL3'].forEach((id, i) => (el(id).textContent = labels[i]!));
    ui.btnAgain.textContent = g.mode === 'foot' ? 'Go in again' : 'Drive again';
    if (g.mode === 'foot') {
      const q = foot.tasks;
      if (q.on) el('overFinalLabel').textContent = 'You did';
      ui.overDist.textContent = q.on ? `${q.i} of ${q.steps.length} jobs` : foot.level.goal ? `${Math.min(foot.found, foot.level.goal)} of ${foot.level.goal} supplies` : 'On the stairs';
      ui.overScore.textContent = String(foot.kills);
      ui.overNear.textContent = `${Math.round(foot.hp)}%`;
      ui.overCombo.textContent = String(foot.scrap);
      ui.overBadge.hidden = true;
      ui.overBest.textContent = '';
      ui.overTitle.textContent = foot.escaped ? footOut(foot.level) : 'Raj is down. Tanvi pulls him out.';
      ui.overEarned.textContent = foot.escaped ? `+${foot.scrap + 15} scrap (+15 for getting out)` : `+${Math.floor(foot.scrap / 2)} scrap`;
    }
    g.overAction = 'again';
    if (g.inCampaign) g.campaignOver();
    renderWallet();
    g.overTimer = window.setTimeout(() => {
      g.overReady = true;
      show(ui.over);
      ui.btnAgain.focus({ preventScroll: true });
    }, g.mode === 'foot' && foot.escaped ? 250 : 1300);
  };
  return { achieve, gameOver };
}
