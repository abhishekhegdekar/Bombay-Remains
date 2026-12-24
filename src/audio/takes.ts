/**
 * Which recordings make up each sound of the fights, the ride, the doors and the objects. A sound is
 * one or more layers (a crash is folding metal, glass and a heavy knock), each a take of a clip in
 * src/assets/audio/sfx. Pure data: Sfx plays it, and falls back to the sound made in code until the
 * clips have loaded. The clips are all levelled alike by tools/audio-library, so `vol` is the balance.
 */
export interface Layer {
  /** The clip, without its take number. */
  key: string;
  vol: number;
  /** Seconds after the sound starts. */
  at?: number;
  /** Playback speed: below 1 is deeper and slower. */
  rate?: number;
}

const l = (key: string, vol = 1, at = 0, rate = 1): Layer => ({ key, vol, at, rate });

export const RECORDED: Record<string, Layer[]> = {
  // The ride.
  thud: [l('pothole'), l('blow', 0.6, 0, 0.7)],
  bump: [l('pothole', 0.8), l('pothole', 0.55, 0.13, 0.9)],
  crash: [l('smash'), l('blow', 0.9, 0, 0.6), l('glass', 0.35, 0.05)],
  whack: [l('blow'), l('hit-bat', 0.45)],
  scrape: [l('scrape')],
  squeal: [l('squeal')],
  horn: [l('horn')],
  hornBlast: [l('hornblast')],
  hornDeep: [l('hornblast', 1, 0, 0.62), l('hornblast', 0.5, 0, 0.78)],
  shot: [l('shot')],
  coin: [l('coin')],
  fuel: [l('pour'), l('slosh', 0.5, 0.2)],
  // Fights.
  swish: [l('swing')],
  'hit:bat': [l('hit-bat'), l('blow', 0.6)],
  'hit:machete': [l('hit-machete'), l('blow', 0.7, 0.03)],
  'hit:axe': [l('hit-axe'), l('blow', 0.7, 0.02, 0.85)],
  pistol: [l('pistol')],
  reload: [l('gunclick', 0.7, 0.05), l('gunclick', 0.9, 0.7, 0.8), l('rack', 0.8, 0.95)],
  dryFire: [l('gunclick')],
  farShot: [l('farshot')],
  'hunt:throw': [l('swing', 1, 0, 0.9)],
  'hunt:silent': [l('blow'), l('bodyfall', 0.5, 0.24)],
  'hunt:glance': [l('clash')],
  'hunt:crash': [l('smash'), l('blow', 0.9, 0, 0.6)],
  'hunt:caught': [l('fireup')],
  'hunt:burst': [l('explosion'), l('glass', 0.25, 0.25)],
  'boards:hold': [l('woodknock'), l('blow', 0.8)],
  'boards:break': [l('woodbreak'), l('blow', 0.8), l('woodbreak', 0.5, 0.3, 0.85)],
  // Feet.
  'step:tile': [l('step-tile')],
  'step:concrete': [l('step-concrete')],
  'step:gravel': [l('step-gravel')],
  'step:metal': [l('step-metal')],
  'step:water': [l('step-water')],
  // Work with the hands.
  'work:fuse': [l('relay'), l('spark', 0.35, 0.2)],
  'work:panel': [l('relay'), l('spark', 0.35, 0.2)],
  'work:valve': [l('squeak', 0.6), l('ratchet', 0.6, 0.3)],
  'work:winch': [l('ratchet'), l('squeak', 0.35, 0.1, 0.8)],
  'work:crank': [l('crank')],
  'work:engine': [l('crank', 1, 0, 0.9), l('ratchet', 0.4, 0.2)],
  'work:bike': [l('crank', 1, 0, 1.15)],
  'work:pump': [l('squeak', 0.5, 0, 0.85), l('slosh', 0.8, 0.2)],
  'work:radio': [l('static', 1, 0, 1)],
  'work:board': [l('hammer', 0.45), l('hammer', 0.55, 0.16), l('hammer', 1, 0.36, 0.95)],
  'work:lamp': [l('lighter')],
  'work:rope': [l('gear')],
  'work:wire': [l('clang', 1, 0, 1.6)],
  load: [l('gear')],
  unload: [l('bodyfall', 1, 0, 0.9), l('clang', 0.2, 0.03)],
  radio: [l('squelch')],
  bell: [l('bell')],
  // Set pieces in the cut scenes and at the big places.
  'piece:starter': [l('starter')],
  'piece:ignite': [l('ignite')],
  'piece:slam': [l('blow'), l('bang', 0.5), l('blow', 0.6, 0.12)],
  'piece:helicopter': [l('helicopter')],
  'piece:quake': [l('rubble')],
  'piece:blaze': [l('debris')],
  'piece:storm': [l('thunder', 0.8, 0.9), l('thunder', 0.8, 4.8), l('thunder', 1, 9.5)],
  'piece:temple': [l('bell', 1, 0, 1.5), l('bell', 0.85, 0.9, 1.5), l('bell', 0.7, 1.8, 1.5)],
  'piece:horn': [l('shiphorn')],
  'piece:convoy': [l('hornblast', 1, 0, 0.62)],
  'piece:siren': [l('police')],
  'piece:ambulance': [l('ambulance')],
  'piece:train': [l('trainhorn', 0.7), l('train', 0.8, 0.2)],
  'piece:generator': [l('truckstart')],
  'piece:floods': [l('relay', 1, 0, 0.6), l('relay', 0.9, 0.22, 0.6), l('relay', 0.8, 0.44, 0.6)],
  'piece:floodgate': [l('metalcreak', 0.8), l('gateslam', 1, 1.25, 0.7)],
  'piece:flood': [l('rapids', 1, 0, 0.8), l('rubble', 0.5, 0.6, 0.8)],
  'piece:gate-roll': [l('gateroll')],
  'piece:gate-slam': [l('gateslam')],
  'piece:radio-in': [l('static'), l('squelch', 0.7, 1.05)],
  'piece:gust': [l('gust')],
  'piece:winch': [l('ratchet', 0.8, 0.1, 0.8), l('ratchet', 0.8, 0.85, 0.85), l('ratchet', 0.8, 1.6, 0.9), l('ratchet', 0.8, 2.3, 0.95)],
  'piece:cabinbump': [l('clang', 0.7, 0, 0.8), l('blow', 1, 0, 0.8)],
  'piece:bump': [l('bang', 1, 0, 0.8), l('creak', 0.4, 0.15, 0.7)],
  // A steel box going over a ship's rail.
  'piece:steelfall': [l('gateslam', 1, 0, 0.75), l('metalcreak', 0.35, 0, 0.9)],
  'piece:shipgroan': [l('metalcreak', 1, 0, 0.7)],
  'piece:splash': [l('splash')],
  'piece:swash': [l('wave')],
  'piece:shutter': [l('shutter')],
  'piece:lamplit': [l('lighter')],
  'piece:brake': [l('airbrake')],
  // Sheru's one howl; the light going out from him; the light in him ready to be let out.
  'piece:howl': [l('howl')],
  'piece:wolfwake': [l('fireup', 1, 0, 0.7), l('bell', 0.45, 0, 1.5), l('gust', 0.7, 0.1), l('thunder', 0.35, 0.05)],
  'piece:wolfready': [l('bell', 0.6, 0, 2), l('windchime', 0.5, 0.1)],
  'piece:flare': [l('rocket')],
  // Far off, for the nights on foot.
  'far:drip': [l('drip', 1), l('drip', 0.8, 0.6), l('drip', 0.6, 1.3)],
  'far:metal': [l('clang', 1, 0, 0.7)],
  'far:door': [l('creak', 1, 0, 0.85)],
  'far:shutter': [l('shutter')],
  'far:branch': [l('branch')],
  'far:knock': [l('woodknock'), l('woodknock', 0.9, 0.42), l('woodknock', 1, 0.84)],
  'far:chime': [l('windchime')],
  'far:crow': [l('crow')],
  'far:owl': [l('owl')],
  'far:howl': [l('howl')],
};

/**
 * How loud each sound plays, times its layers. Set from the measured loudness of
 * the sounds made in code, whose balance the game was tuned with, with the faintest ones brought up.
 */
export const LEVEL: Record<string, number> = {
  thud: 1.37, bump: 1.1, crash: 1.5, whack: 0.8, scrape: 0.5, squeal: 0.12, horn: 0.48, hornBlast: 0.55, hornDeep: 0.52, shot: 0.66, coin: 0.32,
  fuel: 0.38, swish: 0.12, 'hit:bat': 0.53, 'hit:machete': 0.72, 'hit:axe': 0.55, pistol: 1.5, reload: 0.21, dryFire: 0.13, farShot: 0.46,
  'hunt:throw': 0.12, 'hunt:silent': 0.72, 'hunt:glance': 0.47, 'hunt:crash': 1.35, 'hunt:caught': 0.29, 'hunt:burst': 1.5, 'boards:hold': 1.32,
  'boards:break': 1.42, 'step:tile': 0.15, 'step:concrete': 0.13, 'step:gravel': 0.13, 'step:metal': 0.23, 'step:water': 0.25, 'work:fuse': 0.35,
  'work:panel': 0.36, 'work:valve': 0.18, 'work:winch': 0.15, 'work:crank': 0.43, 'work:engine': 0.4, 'work:bike': 0.45, 'work:pump': 0.2,
  'work:radio': 0.13, 'work:board': 0.45, 'work:lamp': 0.16, 'work:rope': 0.12, 'work:wire': 0.22, load: 0.15, unload: 0.91, radio: 0.15, bell: 0.52,
  'piece:starter': 0.22, 'piece:ignite': 0.46, 'piece:slam': 1.42, 'piece:helicopter': 0.35, 'piece:quake': 1.5, 'piece:blaze': 1.5,
  'piece:storm': 1.5, 'piece:temple': 0.58, 'piece:horn': 0.43, 'piece:convoy': 0.44, 'piece:siren': 0.21, 'piece:ambulance': 0.7,
  'piece:train': 0.31, 'piece:generator': 0.46, 'piece:floods': 0.3, 'piece:floodgate': 1.5, 'piece:flood': 1.26, 'piece:gate-roll': 0.43,
  'piece:gate-slam': 1.5, 'piece:radio-in': 0.25, 'piece:gust': 0.47, 'piece:winch': 1.33, 'piece:cabinbump': 1.14, 'piece:bump': 1.5,
  'piece:steelfall': 1, 'piece:shipgroan': 1.21, 'piece:splash': 0.77, 'piece:swash': 0.6, 'piece:shutter': 0.44, 'piece:lamplit': 0.98, 'piece:brake': 0.18,
  'piece:flare': 0.51, 'piece:howl': 0.75, 'piece:wolfwake': 0.7, 'piece:wolfready': 0.34, 'far:drip': 0.23, 'far:metal': 0.3, 'far:door': 0.48, 'far:shutter': 0.26, 'far:branch': 0.24, 'far:knock': 0.37,
  'far:chime': 0.5, 'far:crow': 0.21, 'far:owl': 0.46, 'far:howl': 0.24,
};
