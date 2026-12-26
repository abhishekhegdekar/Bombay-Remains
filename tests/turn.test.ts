import { describe, expect, it, vi } from 'vitest';
import html from '../index.html?raw';

vi.mock('../src/app/core', () => ({ el: () => null }));
const { sideways } = await import('../src/app/turn');

describe('the way the screen is held', () => {
  it('Story Mode is on its side: play, scenes, cut scenes, the route, the camp and pause', () => {
    expect(sideways(null, 'story', false)).toBe(true);
    expect(sideways(null, 'foot', false)).toBe(true);
    for (const page of ['storyPick', 'scene', 'cine', 'route', 'campBoard', 'workshop', 'finale']) expect(sideways(page, 'free', false), page).toBe(true);
    expect(sideways('paused', 'story', true)).toBe(true);
    expect(sideways('over', 'foot', true)).toBe(true);
  });

  it('Free Run and the menu are as the player holds the phone', () => {
    expect(sideways(null, 'free', false)).toBe(false);
    expect(sideways('paused', 'free', false)).toBe(false);
    for (const mode of ['free', 'story', 'foot'] as const) expect(sideways('menu', mode, true)).toBe(false);
  });

  it('a page opened from the story leaves the screen as it is, and so does one from the menu', () => {
    for (const page of ['settings', 'controls', 'book']) {
      expect(sideways(page, 'story', true)).toBe(true);
      expect(sideways(page, 'story', false)).toBe(false);
    }
  });
});

describe('buttons on foot', () => {
  it('the layer that takes the walking thumb lies under Pause, the camera and the quest book', () => {
    expect(html.indexOf('id="footPad"')).toBeGreaterThan(0);
    expect(html.indexOf('id="footPad"')).toBeLessThan(html.indexOf('id="hud"'));
  });
});
