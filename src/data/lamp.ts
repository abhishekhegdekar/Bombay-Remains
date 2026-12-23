import type { Line } from './campaign';

/**
 * What is said while Raj turns the lamp at Jaitapur by hand (systems/beam.ts): Keeper D'Souza beside
 * him, and whoever is steering each boat on the wireless. Each set plays once, when its moment comes.
 */
export type LampMoment = 'start' | 'boat1' | 'caught' | 'lost' | 'bump' | 'holed' | 'low' | 'out' | 'home1' | 'boat2' | 'mist' | 'home2' | 'boat3' | 'ship' | 'seen' | 'past' | 'home3';

const keeper = (text: string): Line => ({ who: 'survivor', name: 'Keeper D’Souza', text });
const raj = (text: string): Line => ({ who: 'raj', text });
const shalini = (text: string): Line => ({ who: 'survivor', name: 'Shalini', text });
const khalil = (text: string): Line => ({ who: 'survivor', name: 'Khalil Chacha', text });
const nalini = (text: string): Line => ({ who: 'survivor', name: 'Nalini Miss', text });

export const LAMP_LINES: Record<LampMoment, Line[]> = {
  start: [keeper('Put the light on the water just in front of her, and she will follow it. Where the water is white, there is a rock.')],
  boat1: [shalini('Light! I have a light! Who is that up there?'), raj('Shalini? It is Raj, from the beach. Follow the light. I will bring you in.')],
  caught: [shalini('I see it. Go slowly, Raj. I have nine people standing up in a fishing boat.')],
  lost: [keeper('She cannot see it any more. Bring it back to her bow. Close.')],
  bump: [keeper('That was the reef saying good evening. Once is manners. Not twice.')],
  holed: [keeper('She is holed. They are bailing. Take her from outside again, and slowly. Nobody goes down on my light.')],
  low: [keeper('Pump, pump! She is going yellow.')],
  out: [keeper('The lamp is out! Pump, man, they are blind out there!')],
  home1: [shalini('We are in! My girls say thank you. They ask if you drive that as well.'), raj('Tonight I drive everything.')],
  boat2: [khalil('This is Khalil, with eleven people. My rudder is older than your keeper, so turn me early.'), keeper('There is nothing wrong with my age.')],
  mist: [keeper('Mist, off the land. Stay close to him now. He will only see what is under his nose.')],
  home2: [khalil('I can smell the land! Shukriya, light. Shukriya.'), keeper('That man has owed me a net since 1998.')],
  boat3: [nalini('Hello? I am a teacher. Third standard. I have never steered anything bigger than a class.'), raj('How many with you, miss?'), nalini('Fourteen. Eleven of them are under ten.')],
  ship: [keeper('Wait. What is that, out there? That is not a boat. She has no lights at all.'), keeper('Hold the little one back, and keep your light off that ship. Let her go by.')],
  seen: [keeper('Take it off her! Look at the rail. They are all looking at you.')],
  past: [nalini('It has gone past us. It was so big. The children did not make one sound, sir.'), raj('You did very well, miss. Now come home.')],
  home3: [nalini('Fourteen. I counted twice. Fourteen!'), keeper('Then come here and look at this, Raj. She is still out there.')],
};
