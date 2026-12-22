# Third-party assets

Bombay Remains builds almost everything in code. Where it uses outside data, it is listed here with its source and licence, even where the licence asks for no credit.

| Asset | Used for | Source | Licence |
|---|---|---|---|
| MakeHuman base mesh, default skeleton and weights, and macro/universal shape targets | The people and zombies' bodies and face shapes, baked by `tools/bake-human.mjs` into `src/render3d/humanData.ts` | [makehumancommunity/makehuman](https://github.com/makehumancommunity/makehuman), `makehuman/data/` | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (section C of the repository's LICENSE.md). Only the data is used; none of MakeHuman's AGPL code. |
| meshoptimizer | Simplifying the MakeHuman mesh at bake time (a build tool, not shipped) | [zeux/meshoptimizer](https://github.com/zeux/meshoptimizer) | MIT |
| MakeHuman hairstyles short01 to short04, long01, ponytail01 and braid01, and the bun by RehmanPolanski (MakeHuman hair01 pack) | People's hair, baked by `tools/bake-hair.mjs` into `src/render3d/hairData.ts` | npm package [ara3d-data](https://www.npmjs.com/package/ara3d-data) 1.4.0 (`assets/LICENSE.txt`), from [MakeHuman](http://www.makehumancommunity.org) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Animated Shiba Inu by Quaternius | Sheru's body and movements, baked by `tools/bake-dog.mjs` into `src/render3d/dogData.ts` | npm package [@netforge/asset-library-files](https://www.npmjs.com/package/@netforge/asset-library-files) 0.2.0, from [Quaternius](https://quaternius.com) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Machete, Wooden Axe 02, Service Pistol (models) and Baseball Bat (photo only) | The weapons, baked by `tools/bake-weapons.mjs` into `src/render3d/weaponData.ts`; the cricket bat's shape is the game's own | [Poly Haven](https://polyhaven.com/models) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
