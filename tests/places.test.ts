import { describe, expect, it } from 'vitest';
import { farEvery, farSounds, footBed } from '../src/audio/places';
import { SIGNATURES, signatureEvery, signatureOf } from '../src/audio/signature';
import { roomFor, surfaceFor } from '../src/audio/mix';
import { CAMP_ORDER, campaignNodes } from '../src/data/campaign';
import { MISSION_PEOPLE } from '../src/render3d/missionPeople';
import { NAMED_DEAD, namedLook } from '../src/render3d/namedDead';
import { FootWorld } from '../src/systems/foot';

const levels = CAMP_ORDER.flatMap((c) => campaignNodes(c).flatMap((n) => (n.kind === 'foot' ? [{ name: `${c}/${n.place}`, level: n.level }] : [])));

describe('what a place sounds like', () => {
  it('only home and the city’s buildings hear the evacuation or the rain', () => {
    for (const { name, level } of levels) {
      const bed = footBed(level);
      expect(Object.values(bed).some((v) => v! > 0), name).toBe(true);
      const home = level.layout === 'flat' || level.layout === 'apartment' || level.layout === 'stairwell';
      expect((bed.city ?? 0) > 0, name).toBe(home);
      if (level.layout === 'tunnel' || level.layout === 'house') expect(bed.rain ?? 0, name).toBe(0);
      expect(roomFor(level.layout), name).toBeTruthy();
      expect(surfaceFor(level.layout), name).toBeTruthy();
    }
    expect(footBed({ layout: 'house', look: 'villa' }).sea).toBeGreaterThan(0);
  });

  it('nobody sits talking round the fires on the last night', () => {
    const last = levels.filter((l) => l.level.layout === 'camp' && l.level.tasks?.some((s) => s.dawn));
    expect(last.length).toBe(3);
    for (const l of last) {
      expect(footBed(l.level).camp!).toBeLessThan(0.5);
      // And the birds wake as the sun comes up on it, not before.
      expect(footBed(l.level).hills).toBe(0);
      expect(footBed(l.level, 1).hills!).toBeGreaterThan(0.2);
      expect(footBed(l.level, 1).wind!).toBeLessThan(footBed(l.level).wind!);
      expect(farSounds(l.level)).not.toContain('koel');
      expect(farSounds(l.level, 0.8)).toContain('koel');
    }
  });

  it('every place has something far off to hear, and by day no owl calls', () => {
    for (const { name, level } of levels) {
      const far = farSounds(level);
      expect(far.length, name).toBeGreaterThan(0);
      if (level.time === 'day') expect(far.includes('owl') || far.includes('howl'), name).toBe(false);
    }
    expect(farEvery(true, 0.5)).toBeLessThan(farEvery(false, 0.5));
    expect(farEvery(true, 0)).toBeGreaterThan(5);
  });
});

describe('the dead with a name', () => {
  const names = new Set(levels.flatMap((l) => (l.level.tasks ?? []).flatMap((s) => (s.rise ?? []).flatMap((r) => (r.name ? [r.name] : [])))));

  it('are each dressed as who they were', () => {
    expect(names.size).toBeGreaterThan(10);
    for (const n of names) expect(NAMED_DEAD[n] ?? MISSION_PEOPLE[n], n).toBeTruthy();
    for (const n of Object.keys(SIGNATURES)) expect(NAMED_DEAD[n], n).toBeTruthy();
    // As big as their kind, whatever they wear.
    for (const n of names) expect(namedLook(n, 'brute')!.build!, n).toBeGreaterThan(1.05);
    expect(namedLook('Nobody at all', 'walker')).toBeNull();
  });

  it('are announced as they come in, and heard more often the nearer and the weaker', () => {
    const l = levels.find((q) => q.level.tasks?.some((s) => s.rise?.some((r) => r.name === 'The bandmaster')) || q.level.tasks?.some((s) => s.rise?.some((r) => r.name)))!;
    const step = l.level.tasks!.findIndex((s) => s.rise?.some((r) => r.name));
    const w = new FootWorld(5, l.level);
    w.reset(5, l.level, step);
    expect(w.tasks.boss?.name).toBeTruthy();
    expect(signatureOf('The bandmaster')).toBe('cornet');
    expect(signatureOf('Nobody at all')).toBe('none');
    expect(signatureEvery(1, 1, 0)).toBeLessThan(signatureEvery(0, 1, 0));
    expect(signatureEvery(0.5, 0.1, 0)).toBeLessThan(signatureEvery(0.5, 1, 0));
    expect(signatureEvery(1, 0, 0)).toBeGreaterThan(2);
  });
});
