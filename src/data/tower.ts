import type { Line } from './campaign';

/**
 * What is said on the radio while Raj climbs the relay tower (systems/climb.ts): Joseph on the grass
 * with a handset, Raj with his hands full. Each set plays once, when its moment comes.
 */
export type TowerMoment = 'start' | 'deck1' | 'box1' | 'fixed1' | 'wind' | 'gap' | 'across' | 'below' | 'loose' | 'fixed2' | 'top' | 'echo';

const joseph = (text: string): Line => ({ who: 'survivor', name: 'Joseph', text });
const raj = (text: string): Line => ({ who: 'raj', text });

export const TOWER_LINES: Record<TowerMoment, Line[]> = {
  start: [joseph('Clip on to the cable, Raj. If you slip, it holds. Mostly.'), raj('Mostly.')],
  deck1: [joseph('Around the corner for the next ladder. Do not look down.'), raj('You just made me look down.')],
  box1: [joseph('That grey cabinet is the first relay. Reseat the boards, then throw the breakers.')],
  fixed1: [joseph('I have a green light! The bottom of the tower is alive.')],
  wind: [joseph('Wind coming up the valley. When it howls, stop and hold on.')],
  gap: [joseph('The planks blew off there in the storm. You will have to jump it.'), raj('Of course I will.')],
  across: [raj('I drive a taxi, Joseph. I want that written down somewhere.')],
  below: [joseph('Raj. A lineman went up the first night and never came down. Be careful on the next ladder.')],
  loose: [raj('Found him.'), joseph('His name was Sunil. He was fixing it so people could call for help.')],
  fixed2: [joseph('Second relay is green. Only the dish left, right at the top.')],
  top: [joseph('It points at nothing now. Turn it slowly until I hear them, then hold it still.'), raj('Joseph. You should see this.')],
  echo: [joseph('That is only our own echo off the hills. Try the side the sun comes up.')],
};
