import type { FootWorld } from '../systems/foot';
import type { Way } from '../systems/hunt';
import { t } from '../i18n';

/** What each way of fighting asks of the player, in a few words under the bar. */
export const PLANS: Record<Way, string> = {
  bull: 'Blows slide off it. Step aside, and let it run into something.',
  guard: 'It guards its front and turns slowly. Go round it.',
  ears: 'It is blind. Keep still or go low, and strike while it listens.',
  crier: 'It calls the others. Run it down, or stop its breath with a blow.',
};
/** Seconds the plan stays up, and how long it is back for once blows slide off. */
const SHOWN = 9;
const AGAIN = 4;

/**
 * What the player knows of the hunt (systems/hunt.ts): under the compass, the one with a name, how
 * strong it still is and what to do about it; or, while Raj goes low, an eye that opens as they
 * begin to see him, and his stones. The button for the dodge says when it throws instead.
 */
export class HuntHud {
  private readonly boss: HTMLElement;
  private readonly name: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly plan: HTMLElement;
  private readonly eye: HTMLElement;
  private readonly iris: SVGElement;
  private readonly stones: HTMLElement;
  private readonly sneak: HTMLElement;
  private readonly dodge: HTMLElement;
  private readonly dodgeWord: HTMLElement;
  private readonly dodgeCount: HTMLElement;
  private shown = '';
  private eyeShown = '';
  private left = 0;
  private met = '';

  constructor(el: (id: string) => HTMLElement) {
    this.boss = el('bossBar');
    this.name = el('bossName');
    this.fill = el('bossFill');
    this.plan = el('bossPlan');
    this.eye = el('footEye');
    this.iris = this.eye.querySelector('.fe-iris')!;
    this.stones = el('footStones');
    this.sneak = el('btnSneak');
    this.dodge = el('btnDodge');
    this.dodgeWord = el('dodgeWord');
    this.dodgeCount = el('dodgeCount');
  }

  hide(): void {
    if (!this.shown && !this.eyeShown) return;
    this.boss.hidden = this.eye.hidden = true;
    this.shown = this.eyeShown = this.met = '';
    this.left = 0;
    this.sneak.classList.remove('is-on');
    this.dodge.classList.remove('is-throw');
  }

  update(dt: number, fw: FootWorld): void {
    const p = fw.pack;
    const z = fw.alive && !fw.leave ? fw.tasks.boss : null;
    if (z?.way && z.name !== this.met) {
      this.met = z.name!;
      this.left = SHOWN;
    }
    if (p.events.glance) this.left = Math.max(this.left, AGAIN);
    this.left = Math.max(0, this.left - dt);
    const hp = z ? Math.max(0, z.hp) / (z.hp0 ?? z.hp) : 0;
    const key = z ? `${z.name}|${hp.toFixed(2)}|${this.left > 0}|${z.act === 'dazed' || z.act === 'open'}` : '';
    if (key !== this.shown) {
      this.shown = key;
      this.boss.hidden = !z;
      if (z) {
        this.name.textContent = t(z.name!);
        this.fill.style.transform = `scaleX(${hp.toFixed(3)})`;
        this.boss.classList.toggle('is-weak', z.act === 'dazed' || z.act === 'open');
        this.plan.textContent = z.way && this.left > 0 ? t(PLANS[z.way]) : '';
      }
    }

    const low = p.low && fw.alive;
    const seen = Math.min(1, p.eye);
    const throws = low && !p.pressed;
    const eye = `${low}|${Math.round(seen * 20)}|${p.stones}|${throws}|${!!z}`;
    if (eye === this.eyeShown) return;
    this.eyeShown = eye;
    this.eye.hidden = !low || (!!z && z.way !== 'ears');
    this.eye.classList.toggle('is-under', !!z);
    this.eye.classList.toggle('is-near', seen > 0.3 && seen < 1);
    this.eye.classList.toggle('is-seen', seen >= 1);
    // Shut while nobody looks, wide open when one of them has him.
    this.eye.style.setProperty('--open', (0.24 + seen * 0.76).toFixed(2));
    this.iris.style.opacity = seen > 0.05 ? '1' : '0';
    this.stones.textContent = `${p.stones}`;
    this.sneak.classList.toggle('is-on', low);
    this.sneak.setAttribute('aria-pressed', String(low));
    this.dodge.classList.toggle('is-throw', throws);
    this.dodge.classList.toggle('is-empty', throws && p.stones === 0);
    this.dodgeWord.textContent = t(throws ? 'Throw' : 'Dodge');
    this.dodge.setAttribute('aria-label', t(throws ? 'Throw a stone' : 'Dodge'));
    this.dodgeCount.textContent = throws ? `${p.stones}` : '';
  }
}
