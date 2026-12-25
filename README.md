<div align="center">

# Bombay Remains

**Part 1 · The Long Road** &nbsp;·&nbsp; v5.2.0

A low-poly 3D driving and survival game that plays in the browser on phones and computers, and as an Android app.
The night of the siren, Raj gets his family out of Mumbai and drives them 300 km to a survivor camp.

[**Download the game**](https://github.com/abhishekhegdekar/bombay-remains/releases/latest) &nbsp;·&nbsp; [Play from source](#run-it-from-source) &nbsp;·&nbsp; [Controls](#controls)

![Bombay Remains main menu: a wet Mumbai street at night](docs/screenshots/menu.webp)

</div>

## The game

**Story Mode.** At 2:47 in the morning every phone in the building screams at once. Raj, a cab driver; his wife Tanvi, a mechanic; their daughter Lara and Sheru the dog have 72 hours to reach a survivor camp.

- **Eight chapters and three roads to choose from:** over Kasara Ghat to Nashik, over Bhor Ghat to Pune, or down the Konkan coast. Each road is about two hours at an easy pace, or a bit over an hour if you skip the talking.
- **Drives in a dead colonel's armoured SUV:** ram or dodge the infected, keep the noise down and find fuel.
- **Missions on foot:** a dark hospital, a tunnel full of sleepers, a night siege in an old house, fuel pumps, temples and beaches. Carry, creep, tow, ring a bell to draw the dead away, and lead people out alive.
- **One high place on every road,** each with its own way to play, its own view and a cut scene: three flood gates to open on a hill dam, a lighthouse lamp to turn by hand for the boats, and a cable car stuck above the clouds with a school trip inside.
- **Sneak or fight:** crouch past the dead or throw a stone to turn their heads, watch for packs that call each other and circle, and find out what each kind of boss is weak to.
- **Sheru has a job of his own:** he barks before the dead come near, and marks round Raj show which side they come from. He calls you to loot worth having, and pulls down whoever you send him after. Fight well and his light fills: let it out, and he is Little Wolf.
- **Sixteen named infected** with their own look and sound, and a last stand at the camp that ends at sunrise.
- **3D dialogue scenes and cut scenes.** Your choices change later scenes and the ending.
- **Tanvi's workshop:** eight SUV upgrades and paint jobs, bought with points from Free Run.
- **Camp side quests:** help the people at the camp once you get there. One of them sends Raj up the old relay tower to bring the network back, with the whole valley below him at sunrise.
- **A quest book and a compass bar:** open the book on the left to see your goal, the camp's jobs and who is with you. The bar along the top shows which way to go, in degrees.

**Free Run.** Endless driving on seven roads: Mumbai, Bangalore, New York and London, the Konkan coast, the hairpins of Kasara Ghat, and Dead City, Mumbai after the siren, in Raj's SUV with its ram bar and roof gun. Each has its own traffic, weather and places to pass. Near misses build your combo, and coins buy new rides and cities. There are daily rewards, missions and 30 achievements.

**Also included:**
- **Graphics settings:** Low, Medium, High and Ultra, picked for your device the first time and lowered by itself if it runs slowly.
- **Gameplay settings:** blood is off by default, and there's an option where drives can't be lost.
- **Accessibility:** text size, colour-blind colours, sound captions, less camera shake and left-handed touch buttons.
- **Controllers and vibration:** both can be switched off in Settings.
- **Saves:** three save slots plus auto-save. No ads, accounts or tracking.

## Screenshots

| | |
|---|---|
| ![Free Run in Mumbai at night](docs/screenshots/freerun.webp) | ![Driving the SUV up Kashedi Ghat](docs/screenshots/ghat-drive.webp) |
| Free Run: an auto-rickshaw in Mumbai after rain | Story: the SUV climbing Kashedi Ghat |
| ![The Konkan coast road](docs/screenshots/coast-drive.webp) | ![The family below the ghat temple](docs/screenshots/ghat-scene.webp) |
| The Konkan coast road | A story scene at dusk below Khambatki temple |
| ![On foot in a dark hospital](docs/screenshots/on-foot.webp) | ![The camp on the last night](docs/screenshots/camp.webp) |
| On foot: a dark hospital and one voice on the intercom | The camp on the last night |

## Download and play

1. Open the [latest release](https://github.com/abhishekhegdekar/bombay-remains/releases/latest) and download **`bombay-remains.html`** (about 67 MB; the menu opens before the sounds have finished loading).
2. Double-click it to open it in Chrome, Edge, Firefox or Safari.

That is all. It is a single file with nothing to install, and it plays without an internet connection. Your progress is saved in that browser. To move it to another device, use **Settings → Your save → Export**, then **Import** on the other device.

**On Android** there is an app of its own, tuned for phones and tablets: see [android/](android/README.md). It plays offline and asks for no internet access.

On any other phone, copy the file to the phone and open it in the browser, or host it (see below) and use **Add to Home Screen**.

## Run it from source

You need [Node.js](https://nodejs.org) 22 or newer and Git.

```bash
git clone https://github.com/abhishekhegdekar/bombay-remains.git
cd bombay-remains
npm install
npm run dev
```

Open the address it prints (usually http://localhost:5173). The dev server also prints a network address. Open that on a phone connected to the same Wi-Fi to play there.

| Command | What it does |
|---|---|
| `npm run dev` | Development server with live reload |
| `npm test` | Unit tests (about 770): the spawner, collisions, saves, the campaign, physics, the budgets for characters and scenes, and a bot that plays every mission to the end |
| `npm run build` | Builds the website into `dist/`, with offline support. Host it anywhere static, such as GitHub Pages, Cloudflare Pages or Netlify |
| `npm run build:single` | Builds the one-file version into `dist-single/index.html` (the release download) |

## Controls

The Controls screen in the game has a page each for keyboard and mouse, Xbox, PlayStation and touch. A short card shows the ones you need before the first walk.

**On foot**

| | Keyboard and mouse | Xbox | PlayStation | Touch |
|---|---|---|---|---|
| Walk | WASD | Left stick | Left stick | Drag on the left |
| Move the camera | Mouse, or Q / E | Right stick | Right stick | Drag on the right |
| Swing | Left click or Space | X or RB | □ or R1 | Swing |
| Dodge | Shift | A | ✕ | Dodge |
| Sneak | X (tap or hold) | B, or hold LT | ○, or hold L2 | Sneak |
| Throw a stone | G | LB | L1 | Sneak, then Throw |
| Fire / reload | Right click or F / R | RT / d-pad left | R2 / d-pad left | Fire / Reload |
| Send Sheru / stay | T / H | Y / d-pad up | △ / d-pad up | Sheru: tap / hold |
| Little Wolf | V | Both sticks, or d-pad right | Both sticks, or d-pad right | The golden paw |

**Driving**

| | Keyboard | Xbox | PlayStation | Touch |
|---|---|---|---|---|
| Change lane | ← → or A / D | Left stick or d-pad | Left stick or d-pad | Swipe or tap a side |
| Faster / brake | ↑ ↓ or W / S | RT / LT | R2 / L2 | Boost / Brake |
| Ability | Space | X or RB | □ or R1 | The round button |

**Any time:** Esc or P pauses (Menu or Options on a controller), and graphics can be changed there without leaving the game. B opens the quest book and C changes the view.

## How it's made

TypeScript, [Three.js](https://threejs.org), the Web Audio API and Vite, with Vitest for tests.

Most of what you see and hear is made in code: the cities, the roads, the vehicles and the engines. The music, the creatures and the other sounds are public domain recordings. The people's bodies and clothes start from CC0 MakeHuman assets, and Sheru, the weapons and some textures from other free assets. [CREDITS.md](CREDITS.md) lists all of them with their licences.

```
src/
  main.ts     the loop that ties it all together
  app/        one file for each menu, page and part of play
  render3d/   3D world, characters, cut scenes, shadows, textures
  audio/      music, engine sounds, effects, ambience
  systems/    driving rules, physics, on-foot combat, missions
  data/       maps, vehicles, story, campaign, upgrades
  ui/         portraits, route map, formatting
tests/        unit tests
tools/        texture baker, scene and memory benchmarks
```

## Credits

Game built and story by **Abhishek Hegdekar** · [LinkedIn](https://www.linkedin.com/in/abhishek-hegdekar/) · [GitHub](https://github.com/abhishekhegdekar)

If you enjoyed it, you can [support future parts](https://razorpay.me/@abhishekpravinhegdekar).
