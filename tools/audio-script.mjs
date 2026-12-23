/** What each sound is: the input to audio-gen.mjs. */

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
