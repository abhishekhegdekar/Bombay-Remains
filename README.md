<div align="center">

# Bombay Remains

**Part 1 · The Long Road** &nbsp;·&nbsp; v3.1

A low-poly 3D driving and survival game that plays in the browser on phones and computers.
The night of the siren, Raj gets his family out of Mumbai and drives them 300 km to a survivor camp.

[**Download the game**](https://github.com/abhishekhegdekar/pothole-dash/releases/latest) &nbsp;·&nbsp; [Play from source](#run-it-from-source) &nbsp;·&nbsp; [Controls](#controls)

![Bombay Remains main menu: a wet Mumbai street at night](docs/screenshots/menu.webp)

</div>

## The game

**Story Mode.** At 2:47 in the morning every phone in the building screams at once. Raj, a cab driver; his wife Tanvi, a mechanic; their daughter Lara and Sheru the dog have 72 hours to reach a survivor camp.

- **Seven chapters and three roads to choose from:** over Kasara Ghat to Nashik, over Bhor Ghat to Pune, or down the Konkan coast.
- **Drives in a dead colonel's armoured SUV:** ram or dodge the infected, keep the noise down and find fuel.
- **On-foot stops:** clear fuel pumps, a supermarket, roadblocks and temples with a bat, machete or fire axe, later a pistol.
- **3D dialogue scenes and cut scenes.** Your choices change later scenes and the ending.
- **Tanvi's workshop:** eight SUV upgrades and paint jobs, bought with points from Free Run.
- **Camp side quests:** help the people at the camp once you get there.

**Free Run.** Endless driving across Mumbai, Bangalore, New York and London, each with its own traffic, weather and music. Near misses build your combo, and coins buy new rides and cities. There are daily rewards, missions and 30 achievements.

**Also included:**
- **Graphics settings:** Low, Medium and High. The game drops to Low by itself on slow devices.
- **Gameplay settings:** blood is off by default, and there's an option where drives can't be lost.
- **Accessibility:** text size, colour-blind colours, sound captions, less camera shake and controller support.
- **Saves:** three save slots plus auto-save. No ads, accounts or tracking.

## Screenshots

| | |
|---|---|
| ![Free Run in Mumbai at night](docs/screenshots/freerun.webp) | ![Driving the SUV up Kasara Ghat](docs/screenshots/ghat-drive.webp) |
| Free Run: an auto-rickshaw in Mumbai after rain | Story: the SUV climbing Kasara Ghat |
| ![The Konkan coast road](docs/screenshots/coast-drive.webp) | ![The family at the foot of the ghat](docs/screenshots/ghat-scene.webp) |
| The Konkan coast road | A story scene at dawn below the ghat |
| ![On foot at a fuel pump](docs/screenshots/on-foot.webp) | ![Arriving at Camp Tapi](docs/screenshots/camp.webp) |
| On foot: finding fuel at a dark pump | Arriving at the camp gates |

## Download and play

1. Open the [latest release](https://github.com/abhishekhegdekar/pothole-dash/releases/latest) and download **`bombay-remains.html`** (about 10 MB).
2. Double-click it to open it in Chrome, Edge, Firefox or Safari.

That is all. It is a single file with nothing to install, and it plays without an internet connection. Your progress is saved in that browser. To move it to another device, use **Settings → Your save → Export**, then **Import** on the other device.

On a phone, copy the file to the phone and open it in the browser, or host it (see below) and use **Add to Home Screen**.

## Run it from source

You need [Node.js](https://nodejs.org) 22 or newer and Git.

```bash
git clone https://github.com/abhishekhegdekar/pothole-dash.git
cd pothole-dash
npm install
npm run dev
```

Open the address it prints (usually http://localhost:5173). The dev server also prints a network address. Open that on a phone connected to the same Wi-Fi to play there.

| Command | What it does |
|---|---|
| `npm run dev` | Development server with live reload |
| `npm test` | Unit tests (about 350): the spawner, collisions, saves, the campaign, physics and the budgets for characters and scenes |
| `npm run build` | Builds the website into `dist/`, with offline support. Host it anywhere static, such as GitHub Pages, Cloudflare Pages or Netlify |
| `npm run build:single` | Builds the one-file version into `dist-single/index.html` (the release download) |

## Controls

| | Phone | Keyboard |
|---|---|---|
| Change lane | Swipe or tap left / right | ← → or A / D |
| Boost / brake | Boost and Brake pedals | ↑ ↓ or W / S |
| Ride ability | Ability button | Space |
| Walk (on foot) | Drag on the left side | WASD or arrows |
| Swing / dodge | Swing and Dodge buttons | J or K / Shift or L |
| Story scenes | Tap | Enter or → |
| Pause | Pause button | P or Esc |

A game controller works too: the stick steers and walks, RT and LT boost and brake, A swings and B dodges.

## How it's made

TypeScript, [Three.js](https://threejs.org), the Web Audio API and Vite, with Vitest for tests.

Everything you see and hear is made in code: the city, the textures, the music, the voices and the sound effects. The people's bodies start from the CC0 MakeHuman base mesh, baked and dressed in code (see [CREDITS.md](CREDITS.md)). The only image files are the app icons.

```
src/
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
