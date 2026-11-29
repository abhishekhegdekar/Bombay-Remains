import { describe, expect, it } from 'vitest';
import { addRun, dailyChallenge, dayKey, DAILY_REWARD, fillMissions, missionText, newMission, nextStreak, MISSION_KINDS, type RunResult } from '../src/systems/missions';

const run = (o: Partial<RunResult> = {}): RunResult => ({ dist: 0, nearMisses: 0, bestCombo: 0, coins: 0, cleanDist: 0, powers: 0, ...o });

describe('missions', () => {
  it('one-run missions keep the best run; totals add up', () => {
    const d = newMission('dist', 0);
    expect(addRun(d, run({ dist: 400 }))).toBe(false);
    expect(addRun(d, run({ dist: 300 }))).toBe(false);
    expect(d.progress).toBe(400);
    expect(addRun(d, run({ dist: 700 }))).toBe(true);
    expect(addRun(d, run({ dist: 900 }))).toBe(false); // already done, pays once
    const t = newMission('total', 0);
    addRun(t, run({ dist: 2000 }));
    expect(addRun(t, run({ dist: 1200 }))).toBe(true);
  });
  it('later missions ask for more and pay more', () => {
    for (const k of MISSION_KINDS) {
      const a = newMission(k, 0);
      const b = newMission(k, 5);
      expect(b.target).toBeGreaterThan(a.target);
      expect(b.reward).toBeGreaterThan(a.reward);
      expect(missionText(a)).not.toContain('undefined');
    }
  });
  it('always three missions of different kinds, finished ones replaced', () => {
    const list = fillMissions([], 0, () => 0);
    expect(list.length).toBe(3);
    expect(new Set(list.map((m) => m.kind)).size).toBe(3);
    list[0]!.progress = list[0]!.target;
    const next = fillMissions(list, 1, () => 0);
    expect(next.length).toBe(3);
    expect(next.every((m) => m.progress < m.target)).toBe(true);
  });
  it('the daily challenge is the same all day and pays more than a mission', () => {
    expect(dailyChallenge('2026-11-29')).toEqual(dailyChallenge('2026-11-29'));
    const m = dailyChallenge('2026-11-29');
    expect(m.reward).toBeGreaterThan(newMission(m.kind, 6).reward);
  });
  it('the streak grows day by day, caps at 7, and resets after a missed day', () => {
    expect(nextStreak('', 0, '2026-11-29')).toBe(1);
    expect(nextStreak('2026-11-28', 1, '2026-11-29')).toBe(2);
    expect(nextStreak('2026-11-30', 7, '2026-12-01')).toBe(7);
    expect(nextStreak('2026-11-26', 4, '2026-11-29')).toBe(1);
    expect(nextStreak('2026-11-29', 3, '2026-11-29')).toBe(3);
    expect(DAILY_REWARD.length).toBe(7);
    expect(dayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});
