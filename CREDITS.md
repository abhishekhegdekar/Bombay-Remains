# Third-party assets

Bombay Remains builds almost everything in code. Where it uses outside data, it is listed here with its source and licence, even where the licence asks for no credit.

| Asset | Used for | Source | Licence |
|---|---|---|---|
| MakeHuman base mesh, default skeleton and weights, and macro/universal shape targets | The people and zombies' bodies and face shapes, baked by `tools/bake-human.mjs` into `src/render3d/humanData.ts` | [makehumancommunity/makehuman](https://github.com/makehumancommunity/makehuman), `makehuman/data/` | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (section C of the repository's LICENSE.md). Only the data is used; none of MakeHuman's AGPL code. |
| meshoptimizer | Simplifying the MakeHuman mesh at bake time (a build tool, not shipped) | [zeux/meshoptimizer](https://github.com/zeux/meshoptimizer) | MIT |
| MakeHuman hairstyles short01 to short04, long01, ponytail01 and braid01, the bun by RehmanPolanski, the double braid and French braid by Elvaerwyn, and the curled bob with a fringe by Toigo (MakeHuman hair packs) | People's hair, baked by `tools/bake-hair.mjs` into `src/render3d/hairData.ts` | npm package [ara3d-data](https://www.npmjs.com/package/ara3d-data) 1.4.0 (`assets/LICENSE.txt`), from [MakeHuman](http://www.makehumancommunity.org) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| MakeHuman outfits male_casualsuit03, male_casualsuit04, female_casualsuit01 and male_worksuit01, and shoes01 | People's shirts, T-shirts, jeans, dungarees and shoes, baked by `tools/bake-clothes.mjs` into `src/render3d/clothesData.ts` | npm package [ara3d-data](https://www.npmjs.com/package/ara3d-data) 1.4.0 (`assets/LICENSE.txt`), from [MakeHuman](http://www.makehumancommunity.org) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| MakeHuman skin pictures (young, middle-aged and old, asian female and male) | The detail on people's faces, baked by `tools/bake-skin.mjs` into `src/render3d/skinData.ts`; brows, lash lines, stubble and beards are painted by the script | npm package [ara3d-data](https://www.npmjs.com/package/ara3d-data) 1.4.0 (`assets/LICENSE.txt`), from [MakeHuman](http://www.makehumancommunity.org) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| MakeHuman base mesh hand (base mesh, skeleton and weights) | The driver's hands closed round the steering wheel, baked by `tools/bake-grip.mjs` into `src/render3d/gripData.ts` | [makehumancommunity/makehuman](https://github.com/makehumancommunity/makehuman), `makehuman/data/` | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (section C of its LICENSE.md) |
| Animated Shiba Inu by Quaternius | Sheru's body and movements, baked by `tools/bake-dog.mjs` into `src/render3d/dogData.ts` | npm package [@netforge/asset-library-files](https://www.npmjs.com/package/@netforge/asset-library-files) 0.2.0, from [Quaternius](https://quaternius.com) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Cow from the Realtime Ranchers model pack | The cows, calves and Sarja the bullock, baked by `tools/bake-cow.mjs` into `src/render3d/cowData.ts`; coats, horns, cloth and movements are the game's own | [OpenGameArt](https://opengameart.org/content/realtime-ranchers-3d-model-pack) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Machete, Wooden Axe 02, Service Pistol (models) and Baseball Bat (photo only) | The weapons, baked by `tools/bake-weapons.mjs` into `src/render3d/weaponData.ts`; the cricket bat's shape is the game's own | [Poly Haven](https://polyhaven.com/models) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

## Sound

The zombies' and Sheru's sounds and the background beds (`src/assets/audio/sfx` and `bed`) were generated with [ElevenLabs](https://elevenlabs.io) (elevenlabs.io) by `tools/audio-gen.mjs`. **Made on the ElevenLabs free plan (Dec 22, 2026): non-commercial use only, with credit to elevenlabs.io.** Upgrading later doesn't change the licence of these files. Before any commercial release, replace them or make them again on a paid plan: delete `tools/.cache/audio` and those two folders, then run the tool.

The music is from the public domain [FreePD.com](https://freepd.com) collection ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)), taken from the archive at [Youmiel/FreePD-Data](https://huggingface.co/datasets/Youmiel/FreePD-Data), cut and levelled by `tools/audio-library`:

- Rafael Krux: Motions, Nostalgic Piano, Ice and Snow, Shining Stars, Pond, Lovely Piano Song, Romantic Inspiration, Guerilla Tactics, Desert Fox Underscore
- Jason Shaw: River Meditation
- Kevin MacLeod: Connecting Rainbows, Wisdom in the Sun, Mana Two - Part 1, Mana Two - Part 3, Infinite Wonder, Midnight in the Green House, Painting Room, Patience Party
- Komiku: Champ de tournesol, La Citadelle
- dogsounds: A Waltz For Naseem

The fights, weapons, footsteps, crashes, doors and objects are CC0 recordings from Freesound; each is listed with its maker in [tools/audio-library/SOURCES.md](tools/audio-library/SOURCES.md). The engines, the menu clicks and a few effects are made in code.
