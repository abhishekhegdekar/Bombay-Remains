import { describe, expect, it } from 'vitest';
import { LINKS, openExternal } from '../src/config';

describe('support links', () => {
  it('keeps every outside link on https', () => {
    for (const url of Object.values(LINKS)) if (url) expect(url).toMatch(/^https:\/\//);
  });

  it('opens the page in a new tab and cuts the link back to the game', () => {
    const tab = { opener: {} as unknown } as Window;
    const calls: string[][] = [];
    expect(openExternal(LINKS.donate, (u, t) => (calls.push([u, t]), tab))).toBe(true);
    expect(calls).toEqual([[LINKS.donate, '_blank']]);
    expect(tab.opener).toBeNull();
  });

  it('reports a blocked or failed launch so the link can be shown instead', () => {
    expect(openExternal(LINKS.donate, () => null)).toBe(false);
    expect(openExternal(LINKS.donate, () => { throw new Error('blocked'); })).toBe(false);
  });

  it('never opens anything that is not an https page', () => {
    let called = false;
    expect(openExternal('javascript:alert(1)', () => ((called = true), null))).toBe(false);
    expect(called).toBe(false);
  });
});
