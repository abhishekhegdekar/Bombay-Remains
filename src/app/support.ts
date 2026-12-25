import { LINKS, openExternal } from '../config';
import { t } from '../i18n';
import { appOS, inApp, native } from '../platform/nativeApp';
import { DONATE_URL, el, save, store, ui } from './core';
import { credits } from './credits';

/** What this part needs of the game that is running. */
export interface Host {
  readonly creditsPart: ReturnType<typeof credits>;
  readonly endCredits: ReturnType<typeof credits>['endCredits'];
  readonly show: (which: HTMLElement | null) => void;
}

/** The maker’s links, the donate panel and the exit button. */
export function support(g: Host) {
  const { creditsPart, endCredits, show } = g;
  // Exit: only an installed app can close itself, so the button only shows there. (On an iPhone or iPad no app does.)
  // The installed app opens full screen (see the manifest); a browser tab made full screen by the page doesn't count.
  const mm = (q: string): boolean => window.matchMedia?.(q).matches === true;
  const installed = appOS === 'ios' ? false : inApp || mm('(display-mode: standalone)') || (mm('(display-mode: fullscreen)') && !document.fullscreenElement) || (navigator as { standalone?: boolean }).standalone === true;
  el('btnExit').hidden = !installed;
  el('btnExit').addEventListener('click', () => show(el('exitAsk')));
  el('btnExitNo').addEventListener('click', () => show(ui.menu));
  el('btnExitYes').addEventListener('click', () => {
    store.save(save);
    if (native) {
      native.exit();
      return;
    }
    window.close();
    // Some systems don't let an app close itself: say how instead.
    window.setTimeout(() => {
      show(ui.menu);
      el('menuNote').textContent = t('Your game is saved. Use your device\u2019s Home or Back to leave.');
    }, 400);
  });
  // Credits: the maker's links, and the donate panel.
  const mail = ['abhishekhegdekar', 'gmail.com'].join('@');
  const mailLink = el<HTMLAnchorElement>('creditsMail');
  mailLink.textContent = mail;
  mailLink.href = `mailto:${mail}`;
  const donate = el('donate');
  const donateLink = el<HTMLAnchorElement>('donateLink');
  if (DONATE_URL) {
    donateLink.href = DONATE_URL;
    donateLink.hidden = false;
    el('donateSoon').hidden = true;
  }
  // Support the game, from the home page.
  for (const a of document.querySelectorAll<HTMLAnchorElement>('a[data-link]')) a.href = LINKS[a.dataset.link as 'linkedin' | 'github'];
  const supportGo = el<HTMLButtonElement>('btnSupportGo');
  const supportNote = el('supportNote');
  if (DONATE_URL) {
    supportGo.hidden = false;
    el('supportSoon').hidden = true;
  }
  if (inApp) {
    // No other way of paying is shown or spoken of in the app (see LINKS).
    for (const id of ['supportSoon', 'supportHow', 'btnDonate']) el(id).hidden = true;
    el('supportLede').textContent = 'Bombay Remains is free, with no ads. The best help is to tell a friend about it, and to follow along for Part 2.';
  }
  supportGo.addEventListener('click', () => {
    const offline = navigator.onLine === false;
    const opened = openExternal(DONATE_URL);
    supportNote.hidden = false;
    // Opening the page is all the game knows: it never says that a payment went through.
    supportNote.textContent = !opened
      ? `Your browser blocked the page. Open this link yourself: ${DONATE_URL}`
      : offline
        ? 'You seem to be offline. The page will load once you are back online.'
        : 'Razorpay opened in your browser. Thank you for thinking of us.';
  });
  el('btnSupport').addEventListener('click', () => {
    supportNote.hidden = true;
    show(el('support'));
    (DONATE_URL ? supportGo : el('btnSupportBack')).focus();
  });
  el('btnSupportBack').addEventListener('click', () => {
    show(ui.menu);
    el('btnSupport').focus();
  });
  el('btnDonate').addEventListener('click', (e) => {
    e.stopPropagation();
    // Hold the roll while the panel is open.
    window.clearTimeout(creditsPart.creditsTimer);
    el('creditsRoll').style.animationPlayState = 'paused';
    donate.hidden = false;
    el('btnDonateClose').focus();
  });
  el('btnDonateClose').addEventListener('click', (e) => {
    e.stopPropagation();
    donate.hidden = true;
    el('creditsRoll').style.animationPlayState = '';
    creditsPart.creditsTimer = window.setTimeout(endCredits, 9000);
  });
}
