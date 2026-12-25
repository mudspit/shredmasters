# Shred Masters

A downhill mountain bike game for the browser: fourteen trails, five rivals, freeride tricks, a bike to upgrade and an online leaderboard.

**Play:** https://shredmasters.mudpixel.com

## Run it locally
Needs Node 22 or later.

```sh
npm ci
npm run dev      # http://localhost:5188
npm test
npm run build
```

The game runs without a database; the leaderboard then reports that it is not connected. To use one, copy `.env.example` to `.env.local` (never commit it) and run the API with `vercel dev`.

## Documentation
| Document | What it covers |
|---|---|
| [Architecture](docs/ARCHITECTURE.md) | Code layout, leaderboard API, database tables |
| [Operations](docs/OPERATIONS.md) | Deploy, roll back, player counts, removing a rider, secrets |
| [Privacy](PRIVACY.md) | What the game stores |
| [Security](SECURITY.md) | How to report a problem, known limits |
| [Changelog](CHANGELOG.md) | Release history |
| [Asset licences](docs/ASSET_LICENSES.md) | Outside models, sounds and their terms |

## Controls
`W` pedal, `S` brake, `A` `D` steer, `Space` hop, `Shift` sprint, `R` reset, `Esc` pause, `M` sound, `V` voices, `G` look. In the air: `S` backflip, `F` frontflip, `Q` `E` whip, `X` no hands, `C` superman, `T` outside view. Touch buttons and gamepads work too.

## Rebuilding art
- Textures: `python blender/make_textures.py`, `python blender/make_biome_textures.py`, then `python blender/make_forest_wall.py` (needs numpy and Pillow)
- Models: run `blender --background --factory-startup --python blender/<script>` with `build_assets.py`, `build_biomes.py`, `build_western.py`, `build_fan.py` or `build_forest.py`

## Credits and rights
Music: "Pulaski Hi and Lois" by El Patapsco (https://archive.org/details/ElPatapscoYamanoteLine), [CC BY 2.5](https://creativecommons.org/licenses/by/2.5/), trailing silence trimmed. Keep the credit in the menu.

Copyright Sherwin Martin / Mudpixel. All rights reserved. The source is public to read; no licence to reuse it or its art is granted. Third-party assets keep their own terms.
