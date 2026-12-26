import { expect, it, vi } from 'vitest';

/** A page whose panel is drawn 1.25 times its size, in a browser that tells the screen's measure or the element's own. */
function page(tellsScreen: boolean): Element {
  const own = { left: 100, right: 140, top: 20, bottom: 60, width: 40, height: 40 };
  const by = tellsScreen ? 1.25 : 1;
  const rect = (k: number) => Object.fromEntries(Object.entries(own).map(([n, v]) => [n, v * k]));
  const probe = { style: {}, getBoundingClientRect: () => ({ width: tellsScreen ? 20 : 10 }), remove: () => undefined };
  const doc = { createElement: () => probe, body: { append: () => undefined } };
  const panel = { zoom: '1.25', parentElement: null };
  return { zoom: '1', parentElement: panel, ownerDocument: doc, getBoundingClientRect: () => rect(by) } as unknown as Element;
}

it.each([true, false])('finds a button on a tablet, whatever the browser says of zoomed boxes (%s)', async (tells) => {
  vi.resetModules();
  vi.stubGlobal('getComputedStyle', (e: { zoom: string }) => ({ zoom: e.zoom }));
  const { boxOf } = await import('../src/core/where');
  expect(boxOf(page(tells))).toMatchObject({ left: 125, right: 175, top: 25, bottom: 75 });
  vi.unstubAllGlobals();
});
