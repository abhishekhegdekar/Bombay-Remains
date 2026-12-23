import { describe, expect, it } from 'vitest';
import { clipId, clipVoice } from '../src/audio/clipId';
import { clipNames, hasClip, seamless } from '../src/audio/clips';
import { campaignNodes } from '../src/data/campaign';
import { storyLines } from '../tools/audio-lines';

describe('recorded sounds', () => {
  it('every line of the opening is spoken', () => {
    for (const n of campaignNodes(null)) {
      if (n.kind !== 'scene') continue;
      for (const l of n.scene.lines) expect(hasClip(`voice/${clipId(l)}`), l.text).toBe(true);
    }
  });

  it('every spoken file still belongs to a line in the story', () => {
    // Rewording a line leaves its old recording behind: run tools/voices/make.py, which also clears it away.
    const wanted = new Set(storyLines().map((l) => `voice/${clipId(l)}`));
    expect(clipNames().filter((n) => n.startsWith('voice/') && !wanted.has(n))).toEqual([]);
  });

  it('no two lines share a file name', () => {
    const lines = storyLines();
    expect(new Set(lines.map(clipId)).size).toBe(lines.length);
  });

  it('Major Kavita keeps her voice when met in person', () => {
    expect(clipVoice({ who: 'survivor', name: 'Major Kavita' })).toBe('kavita');
    expect(clipVoice({ who: 'survivor', name: 'Vikram Kale' })).toBe('vikram-kale');
  });

  it('has a take of every creature sound and every bed', () => {
    for (const k of ['idle', 'groan', 'attack', 'hit', 'death']) expect(clipNames().some((n) => n.startsWith(`sfx/zombie-${k}`)), k).toBe(true);
    for (const n of ['sfx/zombie-shriek', 'sfx/dog-bark-1', 'sfx/dog-growl', 'bed/city', 'bed/hills', 'bed/shore', 'bed/camp']) expect(hasClip(n), n).toBe(true);
  });

  it('loops meet without a step', () => {
    const make = (channels: number, length: number, sampleRate: number): AudioBuffer => {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { numberOfChannels: channels, length, sampleRate, getChannelData: (i: number) => data[i]! } as unknown as AudioBuffer;
    };
    const ctx = { createBuffer: make } as unknown as BaseAudioContext;
    const src = make(1, 1000, 100);
    src.getChannelData(0).forEach((_, i, d) => (d[i] = i / 1000));
    const out = seamless(ctx, src, 1);
    const d = out.getChannelData(0);
    expect(out.length).toBe(900);
    // The first sample carries straight on from the last one.
    expect(Math.abs(d[0]! - d[899]!)).toBeLessThan(0.01);
  });
});
