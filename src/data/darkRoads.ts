import type { FootLevel } from '../systems/foot';
import { HOUSE_OPENINGS } from '../systems/footPlaces';
import type { CampaignNode, Line, Place } from './campaign';
import { stop } from './expansion';
import { FARM_MISSION, HALL_MISSION, HOSPITAL_MISSION, LAST_STAND_MISSION, mirrored, REKHA_MISSION, SIREN_MISSION, TRAIN_MISSION, VILLA_MISSION, WADA_MISSION, WEDDING_MISSION } from './placeMissions';

/**
 * The dark stretches of the road (save v9): a hospital on the first night, a tunnel nobody comes
 * out of, a house to hold while the dead go by, and the last night at the camp. Every node here is
 * marked `since: 9`, so older saves can be moved to the same spot in the longer story.
 */
const SINCE = 9;

const FLOOR = { goal: 0, supplies: [], zombies: {} } as const satisfies Partial<FootLevel>;

// ---- Chapter 2: the hospital ----

const WARD_W = 22;

/** The same small hospital on every road, in the town it passes through; `turned`: its floor the other way round. */
export function hospital(town: string, at: Place, turned = false): CampaignNode[] {
  const mission = turned ? mirrored(HOSPITAL_MISSION, WARD_W) : HOSPITAL_MISSION;
  const keys: [number, number] = [turned ? WARD_W - 13.9 : 13.9, 5.2];
  return stop({
    place: `${town} hospital`, at,
    intro: {
      bg: 'clinic',
      lines: [
        { who: 'narrator', text: `${town} Civil Hospital. Every window is dark except one at the back, where somebody is blinking a torch. Three short, three long, three short.`, beat: 'sos' },
        { who: 'raj', text: 'I have dropped a hundred people at that gate. Some of them went in as one and came out as two.' },
        { who: 'narrator', text: 'A porter’s walkie-talkie comes down from the window on a long bandage, and knocks against the wall.', beat: 'bandage' },
        { who: 'survivor', name: 'Radio voice', text: 'Please do not drive away. I am a nurse. I have four newborn babies up here, and air for one more hour.', mood: 'tense', beat: 'nurse' },
        { who: 'raj', text: 'How many of them are inside?' },
        { who: 'survivor', name: 'Radio voice', text: 'All of the patients.', mood: 'sad', beat: 'nurse' },
        { who: 'lara', text: 'Papa. Babies.' },
        { who: 'tanvi', text: 'There is an ambulance by the door. I will get it started. You get them out.', act: 'point', beat: 'ambulance' },
      ],
    },
    level: {
      ...FLOOR, layout: 'ward', width: WARD_W, depth: 38, goal: 1, supplies: ['keys'], supplySpots: [keys], crates: 6, mirror: turned,
      supplyNames: { keys: 'Ward keys!' }, ...mission,
    },
    goal: 'Get to the newborns’ room at the back, and bring the nurse and the babies out.',
    outro: {
      bg: 'clinic',
      lines: [
        { who: 'narrator', text: 'Four newborns lie side by side in one cot, like loaves of bread. Lara counts them twice.', beat: 'cot' },
        { who: 'survivor', name: 'Latha', text: 'Latha. Staff nurse, night shift. It has been a very long night shift.', mood: 'warm' },
        { who: 'tanvi', text: 'The ambulance runs, but the tank is nearly dry. And you should not go back through the city.' },
        { who: 'survivor', name: 'Latha', text: 'Then I will drive the way you are driving. I have only ever driven a scooter. Do not tell the babies.' },
      ],
      choice: {
        prompt: 'How do you help Latha on her way?',
        options: [
          {
            label: 'Give her some of your diesel', fuel: -0.15, kind: true, flag: 'latha:fuel',
            reply: [
              { who: 'survivor', name: 'Latha', text: 'With this I can drive all night. If one of them is a boy, I will teach him to be like you.', mood: 'warm' },
              { who: 'tanvi', text: 'Two of them are boys. I looked. Drive carefully, sister.', mood: 'warm' },
            ],
          },
          {
            label: 'Give her the army’s radio channel', flag: 'latha:radio',
            reply: [
              { who: 'raj', text: 'Ask for Major Kavita. Say that Raj sent you. If nobody answers, keep asking.' },
              { who: 'survivor', name: 'Latha', text: 'I have been asking for two nights. I am very good at it now.', mood: 'sad' },
            ],
          },
        ],
      },
    },
  }, SINCE);
}

// ---- Chapter 3: the tunnels ----

export const IGATPURI_TUNNEL: CampaignNode[] = stop({
  place: 'Igatpuri tunnel', at: [73.62, 19.75],
  intro: {
    bg: 'tunnel',
    lines: [
      { who: 'narrator', text: 'Igatpuri tunnel. A line of cars goes in at one end. Nothing comes out at the other.' },
      { who: 'kavita', text: 'Driver, that tunnel has been silent since Monday. The far end may be down. If there is another way, take it.' },
      { who: 'raj', text: 'The old road went with the last rains, Major. This is the way.' },
      { who: 'narrator', text: 'Somewhere inside, in the dark, a telephone starts to ring.' },
      { who: 'tanvi', text: 'That is an emergency phone. It only rings when somebody in there is calling out.', mood: 'tense' },
      { who: 'lara', text: 'Papa, aren’t you going to answer it?' },
    ],
  },
  level: { ...FLOOR, layout: 'tunnel', look: 'road', width: 15, depth: 64, crates: 7, ...REKHA_MISSION },
  goal: 'Answer the telephone, and find whoever is calling.',
  outro: {
    bg: 'bluehouse', company: 'bluehouse',
    lines: [
      { who: 'narrator', text: 'The service road comes out in the fields above Ghoti. Raj stops at a blue house by the school. A small boy opens the door, and an old woman stands behind him with a rolling pin.', beat: 'bluedoor' },
      { who: 'survivor', name: 'Rohan', text: 'Is my mother in your car?' },
      { who: 'raj', text: 'No, beta. She is at work. She got us through the tunnel. She put on every light in there, just for us.', mood: 'sad' },
      { who: 'survivor', name: 'Rohan', text: 'I know. I saw it from the roof. She always leaves the lights on for people.' },
      { who: 'lara', text: 'Papa…', mood: 'sad' },
    ],
    choice: {
      prompt: 'What do you do for Rohan?',
      options: [
        {
          label: 'Give him your spare radio, on channel four', kind: true, morale: 6, flag: 'rohan:radio',
          reply: [
            { who: 'narrator', text: 'For a while there is only hiss. Then a very tired voice says: “Rohan? Have you eaten?”', beat: 'hiss' },
            { who: 'survivor', name: 'Rohan', text: 'Aai! I had two bananas! There is a man here with a dog!', mood: 'warm' },
          ],
        },
        {
          label: 'Ask them both to come to the camp', kind: true, flag: 'rohan:camp',
          reply: [
            { who: 'survivor', name: 'Rohan', text: 'Aaji says that we can go when Aai’s shift is over.' },
            { who: 'raj', text: 'Aaji can drive that tractor, can’t she? Then follow our tyre marks. Tonight. Her shift is over, beta.', mood: 'sad' },
          ],
        },
        {
          label: 'Tell the old woman the truth', flag: 'rohan:truth',
          reply: [
            { who: 'narrator', text: 'Raj tells her at the gate, quietly, with his back to the boy. She listens to all of it, and does not put down the rolling pin.' },
            { who: 'tanvi', text: 'She thanked you. I would not have been able to thank anyone.', mood: 'sad' },
          ],
        },
      ],
    },
  },
}, SINCE);

const TUNNEL_W = 15;

export const KAMSHET_TUNNEL: CampaignNode[] = stop({
  place: 'Kamshet tunnel', at: [73.55, 18.76],
  intro: {
    bg: 'tunnel',
    lines: [
      { who: 'narrator', text: 'Kamshet tunnel. The far end has come down, and the slip road round it is shut with an iron gate and a very large padlock.', beat: 'slipgate' },
      { who: 'tanvi', text: 'There is a sign. “Keys with tunnel control.” And tunnel control is inside.', act: 'point', beat: 'slipsign' },
      { who: 'narrator', text: 'Out of the dark comes music. A shehnai, two drums, and a trumpet that is a little flat.' },
      { who: 'lara', text: 'A wedding, Papa! Can we see the bride?', mood: 'warm' },
      { who: 'raj', text: 'You stay in the car, beta. I will go and ask them about the key.', mood: 'tense' },
    ],
  },
  level: { ...FLOOR, layout: 'tunnel', look: 'road', width: TUNNEL_W, depth: 64, crates: 7, mirror: true, ...mirrored(WEDDING_MISSION, TUNNEL_W) },
  goal: 'Find the key to the slip road. Go softly. The wedding is still going on.',
  outro: {
    bg: 'tunnel', company: 'sonali',
    lines: [
      { who: 'narrator', text: 'The padlock falls open. Sonali sits on the bonnet in nine metres of red silk, and shakes the rice out of her hair.', beat: 'bonnet' },
      { who: 'survivor', name: 'Sonali', text: 'My mother counted the guests twice. Two hundred and six. She was so worried about the food.', mood: 'sad' },
      { who: 'tanvi', text: 'Where is he now, your Kabir?' },
      { who: 'survivor', name: 'Sonali', text: 'In the marriage hall in Pune, with the door barred, in a pink turban. He told me on the phone that he is not taking it off until I get there.', mood: 'warm' },
    ],
    choice: {
      prompt: 'How does Sonali get to Pune?',
      options: [
        {
          label: 'Drive her to the hall yourself', kind: true, fuel: -0.1, morale: 8, flag: 'sonali:hall',
          reply: [
            { who: 'narrator', text: 'They have not even shut the car doors when somebody comes running up the slip road with both arms in the air: a man in a very crushed pink turban.', beat: 'turban' },
            { who: 'survivor', name: 'Sonali', text: 'That is him. That is the fool. Fifty kilometres, in those shoes.', mood: 'warm', beat: 'fool' },
            { who: 'lara', text: 'Best wedding ever.', mood: 'warm' },
          ],
        },
        {
          label: 'Give her 15 scrap to fix the band’s van', scrap: -15, kind: true, flag: 'sonali:van',
          reply: [{ who: 'survivor', name: 'Sonali', text: 'I will drive it myself. I would like to see somebody try and stop a bride today.', mood: 'warm' }],
        },
        {
          label: 'Tell her to wait for him here', flag: 'sonali:wait',
          reply: [{ who: 'survivor', name: 'Sonali', text: 'I waited in a cupboard full of keys. I can wait on a roof. Go. And thank you.' }],
        },
      ],
    },
  },
}, SINCE);

export const NIGHT_MAIL: CampaignNode[] = stop({
  place: 'Karbude rail tunnel', at: [73.42, 17.13],
  intro: {
    bg: 'rail',
    lines: [
      { who: 'kavita', text: 'Driver, you are close to the Karbude rail tunnel. The Konkan Night Mail stopped in there two days ago. Her pilot calls us every hour, and every hour I have nobody to send.' },
      { who: 'raj', text: 'How many people?' },
      { who: 'kavita', text: 'Forty-one, he says. He is very exact.' },
      { who: 'tanvi', text: 'There is a track beside the line. We can drive right up to the mouth of it.' },
      { who: 'lara', text: 'A night train! In a tunnel! In the dark!' },
      { who: 'raj', text: 'You make it sound like a holiday, beta.', mood: 'warm' },
    ],
  },
  level: { ...FLOOR, layout: 'tunnel', look: 'rail', width: 13.4, depth: 62, crates: 7, ...TRAIN_MISSION },
  goal: 'Find the loco pilot in the last coach, and get the Night Mail moving.',
  outro: {
    bg: 'rail',
    lines: [
      { who: 'narrator', text: 'The Night Mail comes out of the hill into the sun, one coach at a time. People hold their hands out of the windows, as if the light were rain.' },
      { who: 'survivor', name: 'Nair', text: 'I can take her to Karwar at walking pace, with a man in front looking at the rails. Three days. You will be there before us, sir.', enter: true },
      { who: 'lara', text: 'Can we go by train, Papa?' },
      { who: 'tanvi', text: 'The camp gate shuts tomorrow night, beta. We have to be there to hold it open for them.', mood: 'warm' },
      { who: 'survivor', name: 'Nair', text: 'One thing, sir. There are people on the platform at Ratnagiri. I heard them on the railway telephone. Sixty, maybe. The platform is… not empty of the others.', mood: 'tense' },
    ],
    choice: {
      prompt: 'What do you tell Nair?',
      options: [
        {
          label: 'Stop at Ratnagiri for them', kind: true, flag: 'train:stop',
          reply: [
            { who: 'survivor', name: 'Nair', text: 'Then the Night Mail will be late. She has never been late, sir.' },
            { who: 'survivor', name: 'Nair', text: '…I will write it in the log. “Late. For a good reason.”', mood: 'warm' },
          ],
        },
        {
          label: 'Do not stop for anything', flag: 'train:express',
          reply: [{ who: 'survivor', name: 'Nair', text: 'Forty-one who are alive. Yes, sir. I will not look at the platform.', mood: 'sad' }],
        },
      ],
    },
  },
}, SINCE);

// ---- Chapter 5: a house to hold ----

const HOUSE: Pick<FootLevel, 'layout' | 'width' | 'depth' | 'openings' | 'crates'> = { layout: 'house', width: 26, depth: 30, openings: HOUSE_OPENINGS, crates: 5 };

export const PAROLA_FARM: CampaignNode[] = stop({
  place: 'Parola farmhouse', at: [75.12, 20.88],
  intro: {
    bg: 'farm',
    time: 'night',
    lines: [
      { who: 'narrator', text: 'Near Parola, an old man runs out in front of the headlights, waving both arms.', beat: 'headlights' },
      { who: 'survivor', name: 'Patil kaka', text: 'Lights off! Off, off, off! Do you want to kill us all?', mood: 'tense', enter: true },
      { who: 'raj', text: 'What is it, kaka?' },
      { who: 'survivor', name: 'Patil kaka', text: 'Put your hand on the road.' },
      { who: 'narrator', text: 'Raj kneels, and lays his palm flat on the tar. It is humming.', beat: 'tar' },
      { who: 'survivor', name: 'Patil kaka', text: 'Feet. You cannot go round them, and you cannot go through them. My house is there. Come.', mood: 'tense' },
      { who: 'tanvi', text: 'Raj. Get the car behind the haystack.', mood: 'tense' },
    ],
  },
  level: { ...FLOOR, ...HOUSE, look: 'farm', ...FARM_MISSION },
  goal: 'Board up the farmhouse before they come, and keep everyone in it alive.',
  outro: {
    bg: 'farm',
    time: 'night',
    lines: [
      { who: 'narrator', text: 'The highway lies empty under the moon. Somebody has made tea on one small flame, as if it were any other night.' },
      { who: 'survivor', name: 'Patil kaka', text: 'Forty years I have been telling my wife that bullock would be the end of us. He is in the kitchen now. She let him in.', mood: 'warm' },
      { who: 'lara', text: 'He licked my whole face, Papa.', mood: 'warm' },
      { who: 'raj', text: 'They will come down this road again, kaka.' },
    ],
    choice: {
      prompt: 'What do you say to the Patils?',
      options: [
        {
          label: 'Ask them to come to the camp', kind: true, flag: 'patil:camp',
          reply: [
            { who: 'survivor', name: 'Patil kaka', text: 'This is my father’s house.' },
            { who: 'narrator', text: 'There is a shout from the kitchen. The old man listens to it with his eyes shut.' },
            { who: 'survivor', name: 'Patil kaka', text: 'She says that if Sarja can come, we can come. We will follow with the cart.', mood: 'warm' },
          ],
        },
        {
          label: 'Mend their doors before you go', kind: true, morale: 6, flag: 'patil:doors',
          reply: [{ who: 'survivor', name: 'Patil kaka', text: 'You hammer better than my son. I will put a lamp in the window at nine every night. One minute. So that you know.', mood: 'warm' }],
        },
        {
          label: 'Ask for diesel for the night’s work', fuel: 0.2, flag: 'patil:diesel',
          reply: [{ who: 'survivor', name: 'Patil kaka', text: 'From the pump set. Take it. A guest should not have to ask.' }],
        },
      ],
    },
  },
}, SINCE);

export const RATHOD_HOUSE: CampaignNode[] = stop({
  place: 'Rathod wada, Satara', at: [74.02, 17.62],
  intro: {
    bg: 'wada', company: 'roof',
    time: 'night',
    lines: [
      { who: 'narrator', text: 'South of Satara there are villages where every house has sent somebody to the army. Tonight only one of them has a light in it.', beat: 'onelamp' },
      { who: 'narrator', text: 'A shot. Something that Raj had not even seen falls off the side of the SUV.', mood: 'tense', beat: 'slowone' },
      { who: 'survivor', name: 'Subedar Rathod', text: 'Stay in the car! That was the slow one!', mood: 'tense', beat: 'onroof' },
      { who: 'tanvi', text: 'There is a man on that roof, Raj. A very old man, with a rifle.', mood: 'tense', beat: 'hisgate' },
      { who: 'lara', text: 'Papa, look at the gate. It is the same name as on our windscreen.' },
      { who: 'raj', text: 'Rathod. …Oh no. Tanvi, this is his house.', mood: 'sad' },
      { who: 'tanvi', text: 'Then somebody has to tell them.', mood: 'sad' },
    ],
  },
  level: { ...FLOOR, ...HOUSE, look: 'wada', done: 'The house is quiet.', ...WADA_MISSION },
  goal: 'The Colonel’s father is holding his house alone. Help him, and tell him about his son.',
  outro: {
    bg: 'wada', company: 'step',
    time: 'night',
    lines: [
      { who: 'narrator', text: 'They sit on the step, the four of them and the two of them, and share one packet of biscuits. Nobody has fired a shot for ten minutes.', beat: 'step' },
      { who: 'survivor', name: 'Subedar Rathod', text: 'He rang me that night. He said, Baba, I have to go in again, there are still people upstairs. I told him, then why are you talking to me?', mood: 'sad' },
      { who: 'raj', text: 'We were upstairs, sir.', mood: 'sad' },
      { who: 'survivor', name: 'Subedar Rathod', text: 'I know. I saw a child get out of his car. Then it is all right. It is not all right. But it is all right.', mood: 'warm' },
      { who: 'survivor', name: 'Veer', text: 'Can I sit in it? Only once?' },
    ],
    choice: {
      prompt: 'What does Raj do for the Rathods?',
      options: [
        {
          label: 'Get their old jeep going, and bring them', kind: true, morale: 4, flag: 'rathod:camp',
          reply: [
            { who: 'survivor', name: 'Subedar Rathod', text: 'That jeep last ran in 1999.' },
            { who: 'tanvi', text: 'Give me a spanner, a torch and twenty minutes.', mood: 'warm' },
            { who: 'survivor', name: 'Subedar Rathod', text: 'My son chose his neighbours well.', mood: 'warm' },
          ],
        },
        {
          label: 'Offer them the Colonel’s car', kind: true, morale: 8, flag: 'rathod:car',
          reply: [{ who: 'survivor', name: 'Subedar Rathod', text: 'And watch you walk to the camp with a little girl? He would come back only to shout at me. Keep it. Bring it here when this is over, and wash it first.', mood: 'warm' }],
        },
        {
          label: 'Ask what the Colonel’s first name was', kind: true, flag: 'rathod:name',
          reply: [
            { who: 'survivor', name: 'Subedar Rathod', text: 'Vikrant. His mother chose it. Nobody has asked me that in years.', mood: 'sad' },
            { who: 'raj', text: 'Vikrant Rathod. I will have it written up at the gate, sir. First on the board.' },
          ],
        },
      ],
    },
  },
}, SINCE);

export const KOLHAPUR_HALL: CampaignNode[] = stop({
  place: 'Wrestling hall, Kolhapur', at: [74.24, 16.66],
  intro: {
    bg: 'hall', company: 'horde',
    time: 'night',
    lines: [
      { who: 'narrator', text: 'Kolhapur, past midnight. A wrestling hall stands alone in the cane fields with every lamp lit. Behind the SUV, the whole road is moving.', beat: 'chased' },
      { who: 'survivor', name: 'Vastad Mane', text: 'You, in the big car! In here! Bring the child! Bring the dog!', enter: true, act: 'wave' },
      { who: 'raj', text: 'There must be five hundred of them behind us!', mood: 'tense', beat: 'horde' },
      { who: 'survivor', name: 'Vastad Mane', text: 'Good. I have wrestled at worse odds, and I was fat then.' },
      { who: 'tanvi', text: 'Why are all your lamps lit? They can see you from the highway!', mood: 'tense' },
      { who: 'survivor', name: 'Vastad Mane', text: 'My champion is out there somewhere. He should be able to find his way home.', mood: 'sad' },
    ],
  },
  level: { ...FLOOR, ...HOUSE, look: 'hall', ...HALL_MISSION },
  goal: 'Hold the wrestling hall until the crowd on the road has gone by.',
  outro: {
    bg: 'hall', company: 'mourning',
    time: 'night',
    lines: [
      { who: 'narrator', text: 'Vastad Mane lays a silver mace on the step of his hall, and puts out the last lamp himself.', beat: 'mace' },
      { who: 'survivor', name: 'Vastad Mane', text: 'Thirty years I taught that boy how to fall. I never thought I would have to watch it.', mood: 'sad' },
      { who: 'raj', text: 'He came home, Vastad. You left the lights on, and he came home.', mood: 'sad' },
      { who: 'survivor', name: 'Vastad Mane', text: 'I have three boys left, and a school van with an empty tank.' },
    ],
    choice: {
      prompt: 'What about the three boys?',
      options: [
        {
          label: 'Fill the school van from your tank', fuel: -0.15, kind: true, flag: 'vastad:van',
          reply: [{ who: 'survivor', name: 'Vastad Mane', text: 'Boys! Van! Shoes on! Five hundred squats for whoever is last!', mood: 'warm', beat: 'boys' }],
        },
        {
          label: 'Promise to send the army for them', flag: 'vastad:promise',
          reply: [{ who: 'survivor', name: 'Vastad Mane', text: 'People promise. You, I will believe. We will be on the roof.' }],
        },
      ],
    },
  },
}, SINCE);

export const SIOLIM_VILLA: CampaignNode[] = stop({
  place: 'Villa by the beach, Siolim', at: [73.77, 15.62],
  intro: {
    bg: 'villa', company: 'lamp',
    time: 'night',
    lines: [
      { who: 'narrator', text: 'Siolim, Goa. The tide has left fishing boats all over the beach road. At the gate of an old villa stands a very old lady with a lamp and three rows of pearls.', beat: 'gate' },
      { who: 'survivor', name: 'Dona Philomena', text: 'You, with the dog. Do you play an instrument?', enter: true },
      { who: 'raj', text: 'No, madam.' },
      { who: 'survivor', name: 'Dona Philomena', text: 'A pity. Can you use a hammer?' },
      { who: 'tanvi', text: 'Madam, you cannot stay out here. The beach is full of them.', mood: 'tense' },
      { who: 'survivor', name: 'Dona Philomena', text: 'I know. They come up at one o’clock, for the music. You are twelve minutes early. Come in, wipe your feet.' },
    ],
  },
  level: { ...FLOOR, ...HOUSE, look: 'villa', ...VILLA_MISSION },
  goal: 'Shutter the villa, and keep Dona Philomena safe until they go back down to the beach.',
  outro: {
    bg: 'villa',
    time: 'night',
    lines: [
      { who: 'narrator', text: 'The sand is covered in footprints, and every one of them goes back down to the water.' },
      { who: 'survivor', name: 'Dona Philomena', text: 'They will be back tomorrow at one. But I have my letters, and only one broken shutter. A good night, all in all.' },
      { who: 'lara', text: 'She let me play the B flat, Papa. Only once.', mood: 'warm' },
      { who: 'raj', text: 'We can’t leave you here alone, madam.' },
    ],
    choice: {
      prompt: 'What does Dona Philomena need?',
      options: [
        {
          label: 'Ask her to come to the camp', kind: true, flag: 'dona:camp',
          reply: [
            { who: 'survivor', name: 'Dona Philomena', text: 'To a camp? In a tent? Is there a piano?' },
            { who: 'raj', text: '…No, madam.' },
            { who: 'survivor', name: 'Dona Philomena', text: 'Then there will have to be one. Tell your navy to bring eight strong men.', mood: 'warm' },
          ],
        },
        {
          label: 'Carry the gramophone down to the beach', kind: true, morale: 6, flag: 'dona:beach',
          reply: [{ who: 'survivor', name: 'Dona Philomena', text: 'By the water, where they like it. If they can dance down there, they need not come up here. You are cleverer than you look.', mood: 'warm' }],
        },
      ],
    },
  },
}, SINCE);

// ---- Chapter 8: the last night ----

export const LAST_STAND: FootLevel = {
  ...FLOOR, layout: 'camp', width: 28, depth: 34, crates: 6, people: 0, alone: true, done: 'The camp held.', ...LAST_STAND_MISSION,
};

/** Out on the highway: the end of a jam, a clearing beyond it, and the lorry with the siren on its roof. */
export const WHITE_LORRY: FootLevel = {
  ...FLOOR, layout: 'roadblock', look: 'siren', width: 26, depth: 34, crates: 5, alone: true, done: 'The siren is dead. Back to the camp!', ...SIREN_MISSION,
};

/** Everyone Raj helped on the way who made it to the camp comes to the fence that night. */
const AT_THE_FENCE: Line[] = [
  { who: 'narrator', text: 'They come to the fence in ones and twos, with whatever they have in their hands.', if: 'gang:camp|took:bhosale|gave:bhosale|rathod:camp|vastad:van|train:stop|train:express|took:pinto|took:anwar|took:ganpat|patil:camp|sonali:hall|sonali:van|latha:fuel|saved:sana|saved:imran', beat: 'fence' },
  { who: 'narrator', text: 'Vikram Kale, with his shotgun and five of his men. “I pay my debts, driver.”', if: 'gang:camp', beat: 'kale' },
  { who: 'narrator', text: 'Sergeant Bhosale, in a uniform he has ironed.', if: 'took:bhosale|gave:bhosale', beat: 'bhosale' },
  { who: 'narrator', text: 'Subedar Rathod, eighty-one, with a rifle and a folding chair. He asks which end of the fence is the worst.', if: 'rathod:camp', beat: 'rathod' },
  { who: 'narrator', text: 'Vastad Mane and three small boys, all of them barefoot, all of them stretching.', if: 'vastad:van', beat: 'mane' },
  { who: 'narrator', text: 'Nair, the loco pilot, with a coal shovel and a wristwatch.', if: 'train:stop|train:express', beat: 'nair' },
  { who: 'narrator', text: 'Mr Pinto, with a spanner as long as his arm.', if: 'took:pinto', beat: 'pinto' },
  { who: 'narrator', text: 'Anwar bhai, with a tyre iron and a flask of tea.', if: 'took:anwar', beat: 'anwar' },
  { who: 'narrator', text: 'Ganpat kaka, with a fishing spear older than the Major.', if: 'took:ganpat', beat: 'ganpat' },
  { who: 'narrator', text: 'Patil kaka, leading a bullock. Nobody asks.', if: 'patil:camp', beat: 'patil' },
  { who: 'narrator', text: 'A man in a crushed pink turban, and a bride with a cricket bat.', if: 'sonali:hall|sonali:van', beat: 'bride' },
  { who: 'narrator', text: 'Latha, the night nurse, who says that she was awake anyway.', if: 'latha:fuel', beat: 'latha' },
];

/** The siren outside the wire, the fight at the gate, and the morning. */
export const lastStand = (place: string, at: Place): CampaignNode[] => [
  {
    kind: 'scene', since: SINCE, chapter: [8, 'The Last Night'], place, at,
    scene: {
      bg: 'camp', time: 'night',
      lines: [
        { who: 'narrator', text: 'The last night of the week. At ten past eleven, a siren starts up on the far side of the fence, and does not stop.' },
        { who: 'survivor', name: 'Major Kavita', text: 'That is not one of ours. It is bolted to the roof of a white lorry, out on the highway, with the engine running and nobody in it.', mood: 'tense' },
        { who: 'raj', text: 'Then somebody parked it there.', mood: 'tense' },
        { who: 'survivor', name: 'Major Kavita', text: 'Somebody did. And everything that is dead between here and the hills is walking to it. Past it, there is only us.', mood: 'tense' },
        { who: 'raj', text: 'Kale said the men in the white suits were gone before the first siren.', if: 'clue:kale' },
        { who: 'survivor', name: 'Major Kavita', text: 'Perhaps they only went far enough to watch.', if: 'clue:kale', mood: 'tense' },
        { who: 'survivor', name: 'Major Kavita', text: 'I have eleven soldiers and one gate. I cannot send even one of them out there.' },
        { who: 'raj', text: 'You need somebody who drives at night for a living.' },
        { who: 'tanvi', text: 'He means both of us. Do not make that face, Raj. Who is going to keep the engine running?', mood: 'warm' },
        { who: 'tanvi', text: 'Lara, go to Dr Farah’s tent with Sheru, and get under the bed. We will be back before you have counted to three thousand.' },
        { who: 'lara', text: 'Promise?', mood: 'sad' },
        { who: 'raj', text: 'Promise.', act: 'kneel' },
        { who: 'lara', text: 'One. Two. Three.', mood: 'sad' },
      ],
    },
  },
  {
    kind: 'drive', since: SINCE, alone: 'out', place: `${place} to the siren`, at, km: 4,
    goal: 'Drive to the siren. Keep off the verges: they have not noticed you.',
    theme: place.startsWith('Naval') ? 'coast' : 'highway', time: 'night', danger: 1,
  },
  { kind: 'foot', since: SINCE, place: 'The white lorry', at, level: WHITE_LORRY, goal: 'Walk through them to the white lorry, and cut the siren.' },
  {
    kind: 'drive', since: SINCE, alone: 'back', place: `The siren to ${place}`, at, km: 4,
    goal: 'Get back to the camp before they do. Drive through them.',
    theme: place.startsWith('Naval') ? 'coast' : 'highway', time: 'night', danger: 1,
  },
  {
    kind: 'scene', since: SINCE, place, at,
    scene: {
      bg: 'camp', time: 'night', company: 'muster',
      lines: [
        { who: 'narrator', text: 'The gate shuts behind the SUV with a hand’s width to spare. For the first time in an hour, it is quiet enough to hear the grass.' },
        { who: 'survivor', name: 'Major Kavita', text: 'You did it. I heard it stop from up on the tower. What was in there?' },
        { who: 'raj', text: 'Medicine, for Dr Farah. And this. It was on their table, on a clipboard.', mood: 'tense' },
        { who: 'narrator', text: 'It is a printed form, half filled in with a neat hand. “Station three. Population, four hundred and twelve. Time to failure.” The last line is blank.', beat: 'form' },
        { who: 'tanvi', text: 'Four hundred and twelve. That is us. They counted us.', mood: 'tense' },
        { who: 'survivor', name: 'Major Kavita', text: 'Then they are waiting for a number. The siren is dead, but half the district was already walking, and dead men do not turn round.', mood: 'tense' },
        { who: 'raj', text: 'How long do we have?', mood: 'tense' },
        { who: 'survivor', name: 'Major Kavita', text: 'Long enough to wake everybody up.', mood: 'tense' },
        ...AT_THE_FENCE,
        { who: 'lara', text: 'Two thousand, nine hundred and four. You were nearly late, Papa.', act: 'hug' },
        { who: 'raj', text: 'Nearly. Back to the tent, beta. Take Sheru. Start again from one.', mood: 'warm' },
      ],
    },
  },
  { kind: 'foot', since: SINCE, place, at, level: LAST_STAND, stand: 'last', goal: 'Hold the camp until the sun comes up.' },
  {
    kind: 'scene', since: SINCE, place, at,
    scene: {
      bg: 'camp', time: 'dawn', company: 'tide',
      lines: [
        { who: 'narrator', text: 'Sunrise. The dead lie along the wire like something the sea brought in. For a long time, nobody at the fence says anything at all.', beat: 'tide' },
        { who: 'lara', text: 'Is it morning? Sheru says that it is morning.', beat: 'sunrise' },
        { who: 'tanvi', text: 'It is morning, beta. It really is.', mood: 'warm', beat: 'itsMorning' },
        { who: 'survivor', name: 'Major Kavita', text: 'The gate held, the wire held, and four hundred people are asking about breakfast. That is your doing, Raj. All of yours.', mood: 'warm' },
        { who: 'survivor', name: 'Major Kavita', text: 'The one in the white suit had a card on him. No name. A number, a drawing of a ship, and one word. “Observer.”', mood: 'tense' },
        { who: 'raj', text: 'There were three chairs at that table. He was only one of them.', mood: 'tense' },
        { who: 'survivor', name: 'Major Kavita', text: 'They wanted to know how long a camp can last. So I filled in their form.', mood: 'tense' },
        { who: 'narrator', text: '“Time to failure.” Under it, in the Major’s square handwriting, is one word. “Never.”', mood: 'warm', beat: 'form' },
      ],
    },
  },
];

/** What became of the people met in the dark, told at the end (each line by what Raj did). */
export const DARK_FATES: Line[] = [
  { who: 'narrator', text: 'Latha’s ambulance got here a day before the SUV did. The four cots in the medical tent have names on them now, she tells Lara: Raj, Tanvi, Lara and Sheru.', if: 'latha:fuel', beat: 'homeLatha', mood: 'warm' },
  { who: 'narrator', text: 'An army truck found an ambulance dry on the highway, its heater on the last of the battery. The nurse was still calling. All four babies are in the medical tent. All four.', if: 'latha:radio', beat: 'homeRadio', mood: 'warm' },
  { who: 'narrator', text: 'A boy’s voice comes up on channel four one evening. He says that his mother talked to him until the battery ran out, and that she said to thank the taxi driver.', if: 'rohan:radio', beat: 'homeRadio', mood: 'sad' },
  { who: 'narrator', text: 'A grandmother drove here from Ghoti on a red tractor to fetch Rohan, and then she stayed. He picked the bunk by the window. From there, he says, you can see all the lights.', if: 'rohan:camp', beat: 'homeRohan', mood: 'warm' },
  { who: 'narrator', text: 'Raj keeps one radio on channel four. It has been quiet since the tunnel. He leaves it on.', if: 'rohan:truth', beat: 'homeRadio', mood: 'sad' },
  { who: 'narrator', text: 'Sonali and Kabir are married on Tuesday, next to the mess tent, by Bhau the cook, who says that he is allowed to. Lara throws the petals.', if: 'sonali:hall|sonali:van', beat: 'homeWedding', mood: 'warm' },
  { who: 'narrator', text: 'A man in a crushed pink turban and a woman in red silk walk in on the fifth day. They would like to know who does weddings here.', if: 'sonali:wait', beat: 'homeCouple', mood: 'warm' },
  { who: 'narrator', text: 'The Night Mail comes in late, with a hundred and nine people on board. Under “Reason for delay”, Nair has written every one of their names.', if: 'train:stop', beat: 'homeNair', mood: 'warm' },
  { who: 'narrator', text: 'The Night Mail came in to the minute, with forty-one people on board. Nair never talks about the platform at Ratnagiri.', if: 'train:express', beat: 'homeNair', mood: 'sad' },
  { who: 'narrator', text: 'Sarja the bullock has a tent of his own. Nobody was brave enough to tell Patil kaki that he could not.', if: 'patil:camp', beat: 'homePatil', mood: 'warm' },
  { who: 'narrator', text: 'The patrol that goes by Parola says that there is a lamp in a farmhouse window every night at nine. One minute. Then it goes out.', if: 'patil:doors', beat: 'homeAsks', mood: 'warm' },
  { who: 'narrator', text: 'The patrol found the Parola farmhouse empty, the cups washed and the cart gone. Patil kaka always did know when to move.', if: 'patil:diesel', beat: 'homeAsks' },
  { who: 'narrator', text: 'Subedar Rathod walks in at the gate as if it were his. He looks the sentry up and down, and the sentry stands up straight before he knows why.', if: 'rathod:camp', beat: 'homeRathod', mood: 'warm' },
  { who: 'narrator', text: 'Veer writes from the wada at Satara. Grandfather is teaching him to drive. The lamp has not gone out once.', if: 'rathod:car', beat: 'homeFire', mood: 'warm' },
  { who: 'narrator', text: 'The Major has written the Colonel’s name on the board at the gate, above all the others. Raj reads it every time he goes past.', if: 'rathod:name', beat: 'homeBoard', mood: 'warm' },
  { who: 'narrator', text: 'Every morning at five, three boys and forty new pupils do squats behind the mess tent. Vastad Mane counts. He never seems to get past nine.', if: 'vastad:van', beat: 'homeMane', mood: 'warm' },
  { who: 'narrator', text: 'Raj asked about the wrestling hall every day until the Major sent a truck. It came back with three boys, one old man and a silver mace.', if: 'vastad:promise', beat: 'homeMane', mood: 'warm' },
  { who: 'narrator', text: 'It took eight sailors to get the piano off the truck. Dona Philomena teaches at four o’clock, and Lara has not missed a day. The B flat is still too loud.', if: 'dona:camp', beat: 'homeDona', mood: 'warm' },
  { who: 'narrator', text: 'The navy says there is music on the beach at Siolim every night at one, and a great crowd of them standing in the surf, listening.', if: 'dona:beach', beat: 'homeAsks' },
];
