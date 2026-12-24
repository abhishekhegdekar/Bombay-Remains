import { describe, expect, it } from 'vitest';
import { CAMPS, CAMP_ORDER, campaignNodes, ending, legMetres, type DriveNode, type SceneNode } from '../src/data/campaign';
import { beatsIn, forkDrive, forkMetres, moodOf, pickShot, stageTime, typedChars, visibleLines } from '../src/systems/staging';
import { parseSave, defaultSave } from '../src/storage/save';

describe('camera shots', () => {
  it('opens wide, keeps the narrator wide and the radio on the SUV', () => {
    expect(pickShot(0, 'raj', 'calm', null)).toBe('wide');
    expect(pickShot(3, 'narrator', 'calm', 'close')).toBe('wide');
    expect(pickShot(2, 'kavita', 'calm', null)).toBe('radio');
  });

  it('goes close on tense lines and never repeats a framing otherwise', () => {
    expect(pickShot(4, 'tanvi', 'tense', 'close')).toBe('close');
    let prev = pickShot(1, 'raj', 'calm', 'wide');
    for (let i = 2; i < 12; i++) {
      const s = pickShot(i, i % 2 ? 'raj' : 'tanvi', 'calm', prev);
      expect(s).not.toBe(prev);
      prev = s;
    }
  });
});

describe('moods', () => {
  it('reads a line’s feeling from its words unless it is set', () => {
    expect(moodOf({ who: 'tanvi', text: 'Those are eyes. A whole crowd of them. Drive!' })).toBe('tense');
    expect(moodOf({ who: 'lara', text: 'Papa, they were so small…' })).toBe('sad');
    expect(moodOf({ who: 'tanvi', text: 'We made it. All of us.' })).toBe('warm');
    expect(moodOf({ who: 'raj', text: 'Can you fit a bigger ram bar?' })).toBe('calm');
    expect(moodOf({ who: 'raj', text: 'Go!', mood: 'calm' })).toBe('calm');
  });
});

describe('typewriter', () => {
  it('types the line out and stops at its end', () => {
    expect(typedChars('Hello there', 0)).toBe(0);
    expect(typedChars('Hello there', 0.1)).toBeGreaterThan(0);
    expect(typedChars('Hello there', 10)).toBe(11);
  });
});

describe('story forks', () => {
  it('every road has three choices: a survivor, the diesel and the short cut', () => {
    for (const id of CAMP_ORDER) {
      const scenes = CAMPS[id].nodes.filter((n): n is SceneNode => n.kind === 'scene' && !!n.scene.choice);
      const opts = scenes.flatMap((n) => n.scene.choice!.options);
      expect(opts.some((o) => o.helper), id).toBe(true);
      expect(opts.some((o) => o.flag === 'note'), id).toBe(true);
      expect(opts.some((o) => o.road === 'short'), id).toBe(true);
    }
  });

  it('the short cut comes before a drive, and that drive is shorter and busier', () => {
    for (const id of CAMP_ORDER) {
      const nodes = campaignNodes(id);
      const i = nodes.findIndex((n) => n.kind === 'scene' && n.scene.choice?.options.some((o) => o.road));
      const drive = nodes.slice(i + 1).find((n): n is DriveNode => n.kind === 'drive')!;
      expect(drive, id).toBeDefined();
      const short = forkDrive(drive, 'short');
      const safe = forkDrive(drive, 'safe');
      expect(short.danger).toBeGreaterThan(drive.danger);
      expect(safe.danger).toBeLessThan(drive.danger);
      const m = legMetres(drive.km);
      expect(forkMetres(m, 'short')).toBeLessThan(m);
      expect(forkMetres(m, 'safe')).toBeGreaterThan(m);
      expect(forkMetres(m, null)).toBe(m);
    }
  });

  it('a later scene and the ending change with the choices', () => {
    const last = CAMPS.north.nodes.find((n): n is SceneNode => n.kind === 'scene' && n.scene.bg === 'ride')!;
    const none = visibleLines(last.scene.lines, []);
    const withNote = visibleLines(last.scene.lines, ['note', 'shortcut']);
    expect(withNote.length).toBeGreaterThan(none.length);
    expect(withNote.some((l) => l.text.includes('my note'))).toBe(true);
    expect(none.some((l) => l.if)).toBe(false);
    const e = ending(0, 1, 'north');
    expect(visibleLines(e.lines, ['note']).length).toBe(visibleLines(e.lines, []).length + 1);
  });

  it('story flags and the road pick survive a save round trip', () => {
    const d = defaultSave();
    d.campaign.flags = ['note', 'shortcut'];
    d.campaign.road = 'short';
    const back = parseSave(JSON.stringify(d));
    expect(back.campaign.flags).toEqual(['note', 'shortcut']);
    expect(back.campaign.road).toBe('short');
    const old = parseSave(JSON.stringify({ ...d, campaign: { ...d.campaign, flags: undefined, road: 'maybe' } }));
    expect(old.campaign.flags).toEqual([]);
    expect(old.campaign.road).toBeNull();
  });
});

describe('staged light', () => {
  it('follows the backdrop, else the last drive', () => {
    expect(stageTime('camp', 'day')).toBe('night');
    expect(stageTime('dawn', null)).toBe('dawn');
    expect(stageTime('toll', 'dawn')).toBe('dawn');
    expect(stageTime('road', null)).toBe('night');
  });
});

describe('who has to be made for a scene', () => {
  it('counts the beats of every answer to its choice, not only its own lines', () => {
    const tunnel = campaignNodes('south').find((n): n is SceneNode => n.kind === 'scene' && n.scene.company === 'sonali')!;
    expect(tunnel.scene.lines.some((l) => l.beat === 'turban')).toBe(false);
    expect(beatsIn(tunnel.scene, [])).toContain('turban');
  });
});
