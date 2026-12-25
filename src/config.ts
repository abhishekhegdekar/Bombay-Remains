import { native, inApp } from './platform/nativeApp';

/**
 * Links shown in the game, kept in one place. The Razorpay page is a public payment page: the game
 * only opens it in the browser. It never handles payments, keys or card details, and it never
 * knows whether anyone paid.
 */
export const LINKS = {
  /** Razorpay payment page for supporting the game. Empty hides every Donate button, as in the apps: neither
   * Google Play nor the App Store wants links to other ways of paying. */
  donate: inApp ? '' : 'https://razorpay.me/@abhishekpravinhegdekar',
  linkedin: 'https://www.linkedin.com/in/abhishek-hegdekar/',
  github: 'https://github.com/abhishekhegdekar',
} as const;

/**
 * Opens an outside page in the browser (a new tab, or the system browser from the installed app).
 * Returns false when the browser blocked it, so the caller can show the link instead.
 */
export function openExternal(url: string, open: (u: string, target: string) => Window | null = (u, t) => window.open(u, t)): boolean {
  if (!/^https:\/\//.test(url)) return false;
  if (native) return native.open(url);
  let w: Window | null = null;
  try {
    w = open(url, '_blank');
  } catch {
    w = null;
  }
  if (!w) return false;
  try {
    // Cut the link back to the game, the same as rel="noopener".
    w.opener = null;
  } catch {
    // Some browsers do not allow it; the page is still open.
  }
  return true;
}
