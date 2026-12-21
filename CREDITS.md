# Third-party assets

Bombay Remains builds almost everything in code. Where it uses outside data, it is listed here with its source and licence, even where the licence asks for no credit.

| Asset | Used for | Source | Licence |
|---|---|---|---|
| MakeHuman base mesh, default skeleton and weights, and macro/universal shape targets | The people and zombies' bodies and face shapes, baked by `tools/bake-human.mjs` into `src/render3d/humanData.ts` | [makehumancommunity/makehuman](https://github.com/makehumancommunity/makehuman), `makehuman/data/` | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (section C of the repository's LICENSE.md). Only the data is used; none of MakeHuman's AGPL code. |
| meshoptimizer | Simplifying the MakeHuman mesh at bake time (a build tool, not shipped) | [zeux/meshoptimizer](https://github.com/zeux/meshoptimizer) | MIT |
