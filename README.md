# Pothole Dash

A mobile-first browser game in low-poly 3D. Dodge potholes in an auto-rickshaw, then drive Raj's family 300 km out of a zombie-struck Mumbai.

**Version 2.0**

- **Free Run:** an endless drive across Mumbai, Bangalore, New York and London. Each city has its own traffic, weather, music, grip, road events and landmarks. Coins buy seven vehicles and unlock maps. Points carry over to Story Mode.
- **Story Mode:** Raj (a cab driver), Tanvi (a mechanic), their daughter Lara and Sheru the dog have 72 hours to reach a survivor camp.
  - A 3D opening over the city at 2:47 am, comic scenes, and an on-foot escape from their building.
  - A choice of three camps, each its own road on a route map that shows km to go:
    - via Kasara Ghat and Nashik
    - via Bhor Ghat and Pune
    - down the Konkan coast
  - Drives through city, highway, ghat and coast roads.
  - Stops along the way:
    - fuel pump and supermarket runs on foot
    - Tanvi's workshop, with 8 SUV upgrades and paint
    - survivors you can take along
    - roadblocks where you hunt for car jacks to clear the wrecks
    - a roadside dhaba choice and a last night on the road
  - On foot: a bat, machete or fire axe, and a Dodge hop (Shift / L, or the Dodge button). Later chapters bring bigger crowds.
  - Every drive has its own moment (a helicopter, an army convoy, a burning tanker, a falling bridge, ghat fog, a coastal storm, a flare from the camp), and the family, the radio and the people you picked up talk while you drive.
  - Detailed, animated characters: Raj, Tanvi, Lara, Sheru (who barks when zombies are near) and the survivors, who ride along in the SUV.
  - Eight kinds of infected outfits, three zombie types, and roads full of the signs of the night: abandoned cars, barrel fires, barricades and dropped belongings.
  - The radio goes silent, the camp gates are under siege, and there are two endings, each with a 3D arrival, an epilogue that names your crew, a stats card and credits.
  - Blood is off by default; turn it on in Settings. With it off, hits throw dust and zombies just fall and fade.
- **New in 2.0:**
  - Scenes are staged in 3D: the family, the survivors and the SUV on a set, with camera cuts, a typewriter reveal, coloured name tags and a log.
  - Choices that change later scenes and the ending, and a short cut that changes the next drive.
  - A road trip that pushes back: noise draws zombies, zombies grab the doors, dents break the tyres, lights or radiator, and road events between drives move the family's morale.
  - Voices for every character, music that dips under talk, groans you can place left or right, footsteps per floor, a hit sound per weapon, and new themes for stops on foot, night drives and the ending. Separate Voices and Ambience sliders.
  - 30 achievements in Stats, game controller support, a speedometer, a compass on foot that points to the next supply, and a flash on the side a hit came from.
  - An easy-read font, a high-contrast HUD and Story assist (drives and stops can't be lost) in Settings.
  - Photo mode, a daily word hunt, mission sets and secret paints in Free Run.
- **New in 1.5 (launch build):**
  - A How to play guide on first launch, and from the menu any time.
  - A Goal tracker at the top left that always says what to do next.
  - Zombies fall like ragdolls: knees buckle, arms fly, and they bounce once on landing.
  - Procedural grime on streets and levels, flame tongues instead of glowing balls, and a soft vignette.
  - The Story streets are empty of passers-by and strays. Colonel Rathod's SUV, 300 km routes, calmer music that builds with danger.
- **New in 1.4:**
  - A New game card in Story Mode, and chapter select to play any chapter you have reached again.
  - A new opening: Raj's flat by torchlight, the watchman's announcement in the courtyard, three floors down the stairwell, the lobby, society office and stilt parking, and Colonel Rathod's armoured SUV bursting out of the government parking gate.
  - Characters with knees and elbows, blinking faces, and clothes that wear in chapter by chapter.
  - Riders on real bikes, spoked wheels, glass and glowing headlamps; parked scooters and motorbikes; people on the footpath.
  - Thane is gone from Free Run. Each city now has its own grip, road event, city card, missions and landmark.
  - A short tutorial on the first run, auto-Low graphics on slow devices, a loading card, save backup with export and import, text size, colour-blind colours, sound captions, less camera shake, and Hindi menus.
- **New in 1.3:**
  - Menu with Continue, three Story save slots plus auto-save, Restart and Restart chapter, Stats and Reset all.
  - Shorter drives (about two minutes) with a checkpoint halfway, and coin rushes.
  - Free Run missions, a daily challenge, a 7-day login reward and five power-ups (magnet, shield, double coins, nitro, coin chest). The first new ride takes about three runs.
  - Zombies with glowing eyes, grime and rot that set them apart from survivors (who wear a blue armband).
  - Decorated street cows that turn their heads and swish their tails, calves, stray dogs and pigeons.
  - Cracked, patched and oil-stained roads, puddles that shine on rainy maps, softer shadows, a smoother camera, and steam and stall smoke on the streets.
  - Tilt to steer, in Settings (off by default).
- **Offline:** install the game to your home screen; after the first visit it plays without a network.

## Play locally

```bash
npm install
npm run dev      # open the printed URL, also works from your phone on the same Wi-Fi
```

## Controls

| | Phone | Desktop |
|---|---|---|
| Change lane | Swipe, tap the left/right half, or tilt (turn on in Settings) | ← → or A / D |
| Boost / brake | Hold the Boost / Brake pedals | ↑ / ↓ or W / S |
| Walk (on foot) | Drag anywhere on the left | WASD or arrows |
| Swing (on foot) | Swing button | Space, J or K |
| Dodge (on foot) | Dodge button | Shift or L |
| Story scenes | Tap to continue | Enter or → |
| Pause | Pause button (auto-pauses when the tab is hidden) | P or Esc |

A game controller works too: the stick or d-pad changes lane and walks, RT or A boosts, LT or B brakes, X uses the ride's ability, A swings and B dodges on foot, and Start pauses.

## Scripts

- `npm test` runs the unit tests: spawner fairness, collision, save data and migrations, bot runs on every map, Story rules, on-foot levels and the campaign.
- `npm run build` builds the static site and service worker into `dist/` (deploy to Cloudflare Pages: build command `npm run build`, output `dist`).
- `npm run build:single` builds one self-contained HTML file into `dist-single/` for quick previews (no offline cache).

## Stack

TypeScript (strict), Vite, Three.js, Web Audio, Vitest. There are no image or sound files besides the app icons: every model, scene, map and tune is drawn or generated in code.
