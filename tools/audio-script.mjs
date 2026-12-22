/** Who speaks and how, and what each sound is: the input to audio-gen.mjs. */

const mood = (calm, tense, sad, warm) => ({ calm, tense, sad, warm });

/** ElevenLabs premade voices. `filter` is an ffmpeg step on the finished take. */
export const VOICE = {
  raj: { id: 'nPczCjzI2devNBz1zQrb', accent: '[Indian accent]', mood: mood('[casual, tired]', '[urgent, under his breath]', '[quiet, heavy]', '[soft, half smiling]') },
  tanvi: { id: 'EXAVITQu4vr4xnSDxMaL', accent: '[Indian accent]', mood: mood('[matter-of-fact]', '[sharp, scared]', '[quiet, voice low]', '[gentle]') },
  // An adult voice lifted a little, so Lara sounds nearer her age.
  lara: { id: 'cgSgspJ2msm6clMCkdW9', accent: '[little girl, Indian accent]', filter: 'asetrate=44100*1.07,aresample=44100', mood: mood('[curious]', '[frightened]', '[small, sad voice]', '[happy]') },
  kavita: { id: 'XrExE9yKIg1WjnnlVkGX', accent: '[Indian accent]', mood: mood('[calm officer on the radio]', '[clipped, urgent]', '[tired, low]', '[relieved]') },
  narrator: { id: 'onwK4e9ZLuTAKqWW03F9', accent: '[Indian accent]', mood: mood('[low, close, unhurried storyteller]', '[low, tense]', '[quiet, sad]', '[low, warm]') },
  alert: { id: 'Xb7hH8MSUJpSbSDYk0k2', accent: '[flat automated announcement]' },
  anwar: { id: 'pqHfZKP75CvOlQylNhV4', accent: '[Indian accent]', mood: mood('[friendly]', '[out of breath, shouting]', '[tired]', '[grateful]') },
  'vikram-kale': { id: 'N2lVS1w4EtoT3dr4eOWO', accent: '[Indian accent]', mood: mood('[slow, amused, menacing]', '[cold threat]', '[bitter, low]', '[dry chuckle]') },
};

/** Lines acted by hand. With a leading `|` the entry is the whole line, tags in place; else it is the direction before it. */
export const DIRECTION = {
  'Raj. Raj! Wake up. Listen to the sirens. That is not one ambulance.': '|[whispering] Raj. [urgent] Raj! Wake up. [hushed] Listen to the sirens... That is not one ambulance.',
  'Papa, someone is banging on doors downstairs. And screaming.': '[scared, small voice]',
  'Phone. Torch. Lara, where is your inhaler? Nobody opens the door.': '|[groggy, then alert] Phone. Torch. [worried] Lara, where is your inhaler? [low, firm] Nobody opens the door.',
  'That was Desai aunty… Papa, why did she try to bite you?': '|[shaken] That was Desai aunty… [voice trembling] Papa, why did she try to bite you?',
  'Don’t look, beta. Hold my hand and don’t let go.': '[soft, shaky, comforting]',
  'The one with the gun on the roof? Rathod sahib ran into the society office when the sirens started. He never came out.': '|[surprised] The one with the gun on the roof? [quieter] Rathod sahib ran into the society office when the sirens started... He never came out.',
  'Then his keys are in there. And I want my toolbox from our bay. We are not leaving without them.': '[determined]',
  'I go first with the torch. Stay three steps behind me.': '[steadying breath, low]',
  'Keys. Toolbox. Lara, belt on. He would want it used, Raj. Let’s use it well.': '|[brisk] Keys. Toolbox. Lara, belt on. [softer] He would want it used, Raj. Let’s use it well.',
  'Seventy-two hours. Tanvi, where do we go?': '|[exhales] Seventy-two hours. [quiet] Tanvi, where do we go?',
  'You know every road out of this city, Raj. You choose.': '[quiet, trusting]',
  'A tanker has gone up at the junction. Hold on!': '[shouting over the engine]',
  'Keep left, keep left!': '[shouting]',
  'Not tonight, beta. Tonight we drive.': '[gentle, resolute]',
  'Papa, stop! There is a puppy under the booth. He is all alone.': '|[excited] Papa, stop! [softly] There is a puppy under the booth. He is all alone.',
  '…Fine. But he sits with you, and he does not chew my seats.': '|[sighs] Fine. [mock stern] But he sits with you, and he does not chew my seats.',
  'His name is Sheru. Little lion.': '[delighted, proud]',
  'Papa… only one puff left in my inhaler.': '|[coughs] Papa… [weak] only one puff left in my inhaler.',
  'We will find more at the next town. I promise.': '[soft, hiding his worry]',
};

const DRY = 'close, dry recording, no music, no background';
/** One-shots are short on purpose: a second of generated sound costs 20 credits. */
export const SOUNDS = {
  'zombie-idle-1': { sec: 2.5, text: `Slow wet rasping breath of one zombie, throat rattle, quiet, ${DRY}` },
  'zombie-idle-2': { sec: 2.5, text: `Zombie quietly wheezing and gurgling through a ruined throat, ${DRY}` },
  'zombie-groan-1': { sec: 3, text: `Single close zombie groan, wet guttural throat rasp, slow and hungry, ${DRY}` },
  'zombie-groan-2': { sec: 3, text: `Deep long moan of a male zombie that has noticed prey, human voice, ${DRY}` },
  'zombie-groan-3': { sec: 2.5, text: `Female zombie moaning, hoarse, rising then falling, human voice, ${DRY}` },
  'zombie-attack-1': { sec: 1.5, text: `Single zombie lunging attack snarl, vicious guttural human scream, ${DRY}` },
  'zombie-attack-2': { sec: 1.5, text: `Zombie snapping and snarling as it grabs, short and vicious, human voice, ${DRY}` },
  'zombie-hit-1': { sec: 1, text: `Short zombie grunt of pain when struck, guttural human voice, ${DRY}` },
  'zombie-hit-2': { sec: 1, text: `Zombie grunts as a club lands with a dull body thud, ${DRY}` },
  'zombie-death-1': { sec: 2, text: `Zombie dying groan that falls away, then its body drops on concrete, ${DRY}` },
  'zombie-death-2': { sec: 2, text: `Last gurgling breath of a zombie then a heavy body fall, ${DRY}` },
  'zombie-shriek': { sec: 1.5, text: `Terrifying hoarse human shriek of a fast infected runner spotting prey, ${DRY}` },
  'dog-bark-1': { sec: 1, text: `Young dog barks twice, alert, ${DRY}` },
  'dog-bark-2': { sec: 1, text: `Puppy single sharp bark, ${DRY}` },
  'dog-growl': { sec: 2, text: `Young dog low warning growl, ${DRY}` },
  city: { sec: 14, loop: true, text: 'Mumbai at night during an evacuation heard from a distance, far sirens, faint crowd and horns, low wind, no music' },
  hills: { sec: 12, loop: true, text: 'Western Ghats forest, crickets, a few birds, light breeze in leaves, far waterfall, no music' },
  shore: { sec: 12, loop: true, text: 'Gentle Konkan beach waves on sand at night, soft wash, no gulls, no music' },
  camp: { sec: 12, loop: true, text: 'Survivor camp at night, crackling campfire, people murmuring far off, distant generator hum, no music' },
};
