/**
 * In the Android app the app itself says how far the camera hole reaches in, as --safe-top and so on:
 * older web views do not fill in env(safe-area-inset-*) for a page that runs edge to edge. Each env() in
 * the styles becomes a var() with the old value as its fallback.
 */
import type { Plugin } from 'vite';

export const withSafeArea = (css: string): string => css.replace(/env\(safe-area-inset-(top|right|bottom|left)(?:, ?0px)?\)/g, 'var(--safe-$1, env(safe-area-inset-$1, 0px))');

export function safeArea(): Plugin {
  return {
    name: 'safe-area',
    enforce: 'pre',
    transform(code, id) {
      return id.endsWith('.css') ? withSafeArea(code) : null;
    },
  };
}
