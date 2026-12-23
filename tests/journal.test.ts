import { describe, expect, it } from 'vitest';
import { atCamp, journal, trackedJob } from '../src/systems/journal';
import { campaignNodes } from '../src/data/campaign';
import { newCampaign, type CampaignSave } from '../src/storage/save';

const hub = campaignNodes('north').findIndex((n) => n.kind === 'hub');
const save = (o: Partial<CampaignSave>): CampaignSave => ({ ...newCampaign(), started: true, camp: 'north', ...o });

describe('quest book', () => {
  it('is empty before the story starts, and gives away nothing that is still to come', () => {
    const j = journal(newCampaign());
    expect(j.chapters).toEqual([]);
    expect(j.jobs).toEqual([]);
    expect(j.road).toBeNull();
    const early = journal(save({ node: 12 }));
    expect(early.chapters.map((c) => c.state)).toEqual(['done', 'now']);
    expect(early.jobs).toEqual([]);
    expect(early.jobsNote).not.toBe('');
  });

  it('counts the road and the chapters up to where they are', () => {
    const half = journal(save({ node: 37 }));
    const end = journal(save({ node: hub }));
    expect(half.road!.done).toBeGreaterThan(0);
    expect(half.road!.done).toBeLessThan(half.road!.total);
    expect(end.road!.done).toBe(end.road!.total);
    expect(end.chapters.at(-1)!.state).toBe('now');
    expect(new Set(end.chapters.map((c) => c.num)).size).toBe(end.chapters.length);
  });

  it('lists the camp jobs once inside: the followed one first, the done ones last', () => {
    const c = save({ node: hub });
    expect(atCamp(c)).toBe(true);
    const fresh = journal(c);
    expect(fresh.jobs[0]).toMatchObject({ id: 'lights', tracked: true, state: 'open', needed: true });
    expect(fresh.jobs.find((x) => x.id === 'fence')).toMatchObject({ state: 'locked' });
    const later = journal(save({ node: hub, quests: ['lights'] }));
    expect(later.jobs[0]!.id).toBe('fence');
    expect(later.jobs.at(-1)).toMatchObject({ id: 'lights', state: 'done' });
    expect(later.trust!.have).toBeGreaterThan(0);
    // Lara's note is only a job if she wrote one.
    expect(later.jobs.some((x) => x.id === 'note')).toBe(false);
    expect(journal(save({ node: hub, flags: ['note'] })).jobs.some((x) => x.id === 'note')).toBe(true);
  });

  it('follows the job picked, and moves on when it is done', () => {
    expect(trackedJob(save({ node: hub, quests: ['lights'], track: 'signal' }))).toBe('signal');
    expect(trackedJob(save({ node: hub, quests: ['lights', 'signal'], track: 'signal' }))).toBe('fence');
    // Not open yet: the next one the camp needs instead.
    expect(trackedJob(save({ node: hub, track: 'signal' }))).toBe('lights');
    expect(trackedJob(save({ node: 5 }))).toBeNull();
  });
});
