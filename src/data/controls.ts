/**
 * What every key, button and gesture does, in one place: the Controls screen, and the card before
 * Raj sets off on foot, are both written from it. In the words, [W] is a key, {a} a controller button
 * (drawn as that controller prints it) and plain text is said as it is.
 */
export type Device = 'keys' | 'xbox' | 'playstation' | 'touch';
export const DEVICES: readonly Device[] = ['keys', 'xbox', 'playstation', 'touch'];
export const DEVICE_NAMES: Record<Device, string> = { keys: 'Keyboard & mouse', xbox: 'Xbox', playstation: 'PlayStation', touch: 'Touch' };

export interface Control {
  /** What it does. */
  does: string;
  /** How, on each device; missing where there is no such thing. */
  keys?: string;
  pad?: string;
  touch?: string;
  note?: string;
  /** On the card before a walk: always, or only once he has the pistol, or Sheru, along, or Sheru has been Little Wolf. */
  card?: true | 'pistol' | 'dog' | 'wolf';
}

export const CONTROLS: ReadonlyArray<{ title: string; id: 'foot' | 'drive' | 'menus'; list: readonly Control[] }> = [
  {
    title: 'On foot', id: 'foot', list: [
      { does: 'Walk', keys: '[W] [A] [S] [D]', pad: '{lstick}', touch: 'Drag on the left', note: 'Push part way to walk softly', card: true },
      { does: 'Move the camera', keys: 'Mouse, or [Q] [E]', pad: '{rstick}', touch: 'Drag on the right', card: true },
      { does: 'Swing', keys: 'Left click, or [Space]', pad: '{x} or {rb}', touch: 'Swing button', note: 'Hold to keep swinging', card: true },
      { does: 'Dodge', keys: '[Shift]', pad: '{a}', touch: 'Dodge button', card: true },
      { does: 'Sneak', keys: '[X] to go low and up, or hold it', pad: '{b} to go low and up, or hold {lt}', touch: 'Sneak button', note: 'They see and hear less of you. From behind, one blow is enough', card: true },
      { does: 'Throw a stone', keys: '[G]', pad: '{lb}', touch: 'Sneak, then Throw', note: 'They go to look where it lands', card: true },
      { does: 'Fire', keys: 'Right click, or [F]', pad: '{rt}', touch: 'Fire button', note: 'Loud: a shot brings more of them', card: 'pistol' },
      { does: 'Reload', keys: '[R]', pad: '{left}', touch: 'Reload button', card: 'pistol' },
      { does: 'Send Sheru', keys: '[T]', pad: '{y}', touch: 'Sheru button', note: 'He pulls down the nearest zombie, or fetches what is close by, or leads the way', card: 'dog' },
      { does: 'Sheru, stay or come', keys: '[H]', pad: '{up}', touch: 'Hold the Sheru button', card: 'dog' },
      { does: 'Little Wolf', keys: '[V]', pad: '{ls} and {rs} together, or {right}', touch: 'The golden paw', note: 'Your blows fill the ring round the paw. When it is full, let him out', card: 'wolf' },
      { does: 'Camera behind Raj', keys: '[Z] or middle click', pad: '{rs}' },
      { does: 'Search, work, lift', keys: 'Stand by it', pad: 'Stand by it', touch: 'Stand by it', note: 'Swing puts down what you carry' },
    ],
  },
  {
    title: 'Driving', id: 'drive', list: [
      { does: 'Change lane', keys: '[←] [→] or [A] [D]', pad: '{lstick} or d-pad', touch: 'Swipe, or tap a side of the road' },
      { does: 'Faster', keys: '[↑] or [W]', pad: '{rt} (part way for a gentle boost)', touch: 'Hold Boost' },
      { does: 'Brake', keys: '[↓] or [S]', pad: '{lt} (as hard as you squeeze)', touch: 'Hold Brake' },
      { does: 'Ability', keys: '[Space], [E] or [Shift]', pad: '{x} or {rb}', touch: 'The round button' },
      { does: 'Look round', pad: '{rstick}', note: 'In the chase and cockpit views' },
      { does: 'Tilt', touch: 'Lean the phone, if Tilt to steer is on' },
    ],
  },
  {
    title: 'Any time', id: 'menus', list: [
      { does: 'Pause, and settings', keys: '[Esc] or [P]', pad: '{start}', touch: '❚❚ at the top' },
      { does: 'Quest book', keys: '[B]', pad: '{down} on foot, {ls} on the road', touch: 'The book at the top left' },
      { does: 'Change view', keys: '[C]', pad: '{select}', touch: 'The camera button' },
      { does: 'Next line of the story', keys: '[Enter], or click', pad: '{a}', touch: 'Tap' },
      { does: 'Skip a scene', keys: 'Skip', pad: '{y}', touch: 'Skip' },
      { does: 'Menus', keys: 'Arrow keys, [Enter], [Esc]', pad: 'D-pad, {a} to choose, {b} to go back', touch: 'Tap' },
    ],
  },
];

/** The places with rules of their own: what the stick and the one button do there. */
export const PLACE_CONTROLS: Record<string, readonly Control[]> = {
  tower: [
    { does: 'Climb', keys: '[W] [S]', pad: '{lstick}', touch: 'Drag on the left', card: true },
    { does: 'Jump a gap', keys: '[Space]', pad: '{x} or {a}', touch: 'The big button', card: true },
    { does: 'Hold on in the wind', keys: 'Let go of the keys', pad: 'Let go of the stick', touch: 'Lift your thumb', card: true },
    { does: 'Mend a relay box', keys: 'Stand still by it', pad: 'Stand still by it', touch: 'Stand still by it', card: true },
    { does: 'Move the camera', keys: 'Mouse, or [Q] [E]', pad: '{rstick}', touch: 'Drag on the right', card: true },
  ],
  lamp: [
    { does: 'Turn the light', keys: '[A] [D], or the mouse', pad: '{lstick} or {rstick}', touch: 'Drag', card: true },
    { does: 'Further out, closer in', keys: '[W] [S]', pad: '{lstick}', touch: 'Drag up and down on the left', card: true },
    { does: 'Pump the lamp', keys: '[Space], or click', pad: '{x} or {a}', touch: 'The big button', note: 'Before the light burns low', card: true },
    { does: 'Lead a boat in', keys: 'Keep the light close to her bow', pad: 'Keep the light close to her bow', touch: 'Keep the light close to her bow', card: true },
  ],
  rope: [
    { does: 'Crank along the wire', keys: '[W]', pad: '{lstick} up', touch: 'Drag up on the left', card: true },
    { does: 'Lean against the swing', keys: '[A] [D]', pad: '{lstick} left and right', touch: 'Drag left and right', card: true },
    { does: 'Step across, and hit', keys: '[Space], or click', pad: '{x} or {a}', touch: 'The big button', card: true },
    { does: 'Pass a pylon', keys: 'Hang straight', pad: 'Hang straight', touch: 'Hang straight', card: true },
  ],
};

export function howTo(c: Control, d: Device): string | undefined {
  return d === 'keys' ? c.keys : d === 'touch' ? c.touch : c.pad;
}

/** What the card before a walk shows: only what he can do now. */
export function cardFor(list: readonly Control[], has: { pistol: boolean; dog: boolean; wolf?: boolean }): Control[] {
  return list.filter((c) => c.card === true || (c.card === 'pistol' && has.pistol) || (c.card === 'dog' && has.dog) || (c.card === 'wolf' && has.dog && !!has.wolf));
}
