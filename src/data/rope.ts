import type { Line } from './campaign';

/**
 * What is said while Raj is out on the wire at Tiger Point (systems/ride.ts): Asmita at the winch, over
 * the wireless, and Om through the window of the cabin. Each set plays once, when its moment comes.
 */
export type RopeMoment = 'start' | 'warn' | 'near1' | 'grab' | 'past1' | 'near2' | 'strike' | 'slip' | 'there' | 'wide' | 'over' | 'half' | 'free' | 'ping1' | 'ping2' | 'home2' | 'board' | 'clear' | 'last' | 'drop';

const raj = (text: string): Line => ({ who: 'raj', text });
const asmita = (text: string): Line => ({ who: 'survivor', name: 'Asmita', text });
const om = (text: string): Line => ({ who: 'survivor', name: 'Om', text });

export const ROPE_LINES: Record<RopeMoment, Line[]> = {
  start: [asmita('Crank with your arms, steer with your back. When it swings, lean the other way. And do not look down.'), raj('I looked down.'), asmita('Everybody does.')],
  warn: [asmita('Hear the wire humming? That is wind on its way. Lean into it before it gets to you.')],
  near1: [asmita('Two of our riggers went up that pylon on Sunday. They are still there. Lean right, well away from them.')],
  grab: [raj('It has my belt!'), asmita('Right! Lean right!')],
  past1: [asmita('Sorry, Vishnu dada. Sorry, Popat dada.'), raj('You knew them.'), asmita('They taught me to drive this.')],
  near2: [asmita('Second pylon. Nobody on that one. Just go past it hanging straight, or it will hit you.')],
  strike: [asmita('I felt that down here. Wait until you hang straight, and then go past.')],
  slip: [raj('I am off the plank! I am on the harness.'), asmita('That is Baba’s harness. It has never let go of anybody. Get your breath, and climb back.')],
  there: [om('Uncle! Uncle! We are six in here! Are you from the government?'), raj('I am from Mumbai. Sit on the floor, all of you, and hold on to each other.')],
  wide: [om('Not now, Uncle! You have to come when it swings to you!')],
  over: [om('He is on the roof! There is a man on our roof!'), asmita('The iron lever, by your knee. It has rusted shut. Hit it until it lets go.')],
  half: [om('Uncle, are you fixing it, or are you angry with it?'), raj('Both, beta.')],
  free: [asmita('It is loose! I have you on the winch. Gently now, the wire is older than Baba.'), om('We are moving! We are MOVING!')],
  ping1: [asmita('That was a strand. There were three. Slower, Raj uncle, please.')],
  ping2: [asmita('One strand left. Nobody jumps. Nobody even sneezes.')],
  home2: [om('Uncle, do you want some chikki? We have forty boxes. We are a bit tired of it.'), raj('When my hands are free, Om.')],
  board: [om('Uncle? There are more feet on the roof. They are not your feet.')],
  clear: [om('It has gone quiet. Did they get off?'), raj('They got off, beta.')],
  last: [asmita('The wire is going! I am giving you everything the winch has. Hold on to something!')],
  drop: [asmita('It is slipping! Nearly here! Nearly!')],
};
