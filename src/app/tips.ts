import { type Device } from '../data/controls';
import { writeHow } from '../ui/controlsPage';
import type { TopLane } from '../ui/topLane';
import { t } from '../i18n';
import { el, save, store } from './core';

/** What this part needs of the game that is running. */
export interface Host {
  readonly deviceNow: () => Device;
  readonly lane: TopLane;
}

/** Tips shown once each, and notices that wait for a tap. */
export function tips(g: Host) {
  const { deviceNow } = g;
  // First-time tips: shown once each, tap to close.
  const TIPS: Record<string, [string, string]> = {
    route: ['The road to the camp', 'Each stop is a drive or a stop on foot. Fuel carries over between drives, so grab cans on the road.'],
    drive: ['Driving the SUV', 'Ram zombies with the bumper, but every ram wears it down. Red cans refill the tank; an empty tank ends the drive. The roof gun fires by itself.'],
    climb: ['Up the relay tower', 'Climb with %walk%, and stand still by a dead relay box to mend it. When the wind howls, let go and hold on. %act% jumps a gap.'],
    lamp: ['The old lamp', 'Turn the light with %walk%, left and right; up and down reaches further out or closer in. A boat follows a light that stays close to her bow. %act% pumps.'],
    rope: ['Out on the wire', 'Crank yourself along with %walk%, and lean left and right against the swing. Wind takes your grip, and a pylon has to be passed hanging straight. %act% steps across and hits.'],
    foot: ['On foot', 'Walk with %walk%. %swing% hits the nearest zombie, %dodge% hops out of a lunge. Stand next to a crate to search it.'],
    sleepers: ['They sleep standing up', 'Running wakes them, and so does a fight close by. Walk softly: push the stick only half way, or sneak with %sneak%.'],
    sneak: ['It has not seen you', 'Go low with %sneak% and come up from behind: one blow is enough, and quiet. While you are low, %stone% throws a stone, and they go to look.'],
    dog: ['Send Sheru', '%dog% sends him at the nearest of them, and he hangs on. With nobody about he fetches from the boxes close by, or leads the way.'],
    carry: ['Both hands full', 'You are slower with a load. Swinging or dodging puts it down where you stand; step back to it to pick it up.'],
    escort: ['Somebody is with you', 'They stop and crouch when one of them comes near. Clear the way, and don’t run too far ahead.'],
    lure: ['Listen to that', 'The dead walk to the loudest thing they can hear. While it rings, they leave you alone.'],
    shop: ['Tanvi’s workshop', 'Free Run points and Story scrap buy upgrades. They last for the whole story, so drive Free Run to earn more points.'],
  };
  /** The keys and buttons in a tip, for what the player has in hand. */
  const TIP_KEYS: Record<string, [keys: string, pad: string, touch: string]> = {
    walk: ['[W] [A] [S] [D]', '{lstick}', 'your left thumb'], act: ['[Space]', '{x}', 'The big button'], swing: ['[Space]', '{x}', 'Swing'], dodge: ['[Shift]', '{a}', 'Dodge'],
    sneak: ['[X]', '{b}', 'Sneak'], stone: ['[G]', '{lb}', 'Throw'], dog: ['[T]', '{y}', 'Sheru’s button'],
  };
  let tipTimer = 0;
  const tipEl = el('tip');
  const hideTip = (): void => {
    tipEl.hidden = true;
    window.clearTimeout(tipTimer);
  };
  tipEl.addEventListener('click', hideTip);
  const tip = (id: keyof typeof TIPS & string): void => {
    // Not in a boss fight, which has a hint of its own to read: the next time will do.
    if (save.tips.includes(id) || !el('bossBar').hidden) return;
    save.tips.push(id);
    store.save(save);
    el('tipTitle').textContent = TIPS[id]![0];
    const d = deviceNow();
    writeHow(el('tipText'), t(TIPS[id]![1]).replace(/%(\w+)%/g, (_, k: string) => TIP_KEYS[k]![d === 'keys' ? 0 : d === 'touch' ? 2 : 1]), d);
    tipEl.hidden = false;
    g.lane.now();
    window.clearTimeout(tipTimer);
    tipTimer = window.setTimeout(hideTip, 7500);
  };

  /** Something the player must know, whatever they are doing: up until it is tapped, or a good while. */
  const notice = (title: string, text: string): void => {
    el('tipTitle').textContent = t(title);
    el('tipText').textContent = t(text);
    tipEl.hidden = false;
    g.lane.now();
    window.clearTimeout(tipTimer);
    tipTimer = window.setTimeout(hideTip, 20_000);
  };
  /** Progress that does not reach the disk is lost on closing: say so at once, and again every ten minutes. */
  let saveWarned = -Infinity;
  const watchSave = (): void => {
    if (!store.failing || performance.now() - saveWarned < 600_000) return;
    saveWarned = performance.now();
    notice('Your progress is not being saved', 'This phone or browser has no room left, or does not let the game save. Free some space, or keep your save as a file: Settings, Your save, Export.');
  };
  return { hideTip, notice, tip, tipEl, watchSave };
}
