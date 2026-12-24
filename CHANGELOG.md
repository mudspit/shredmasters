# Changelog

## Unreleased: graphics overhaul v2 (`feature/graphics-overhaul-v2`)

- Added the graphics audit, asset rules, proposed art direction and build plan in `docs/GRAPHICS_OVERHAUL.md`.
- New sculpted rider for all rivals (`public/models/rider.glb`): real anatomy, cloth-simulated jersey and pants, full-face helmet, goggles, gloves, baked detail and mud. Each rival keeps their colours. Falls back to the old rider if the file cannot load.
- Bike: round tubes and wheels, staggered tyre knobs, more spokes, trail dirt.
- Rider build scripts in `blender/rider`, outside assets logged in `docs/ASSET_LICENSES.md`.
- Rider voices from real CC0 recordings: effort, knocks, crashes, excitement, and breathing that follows sprinting and stamina. Rivals each have their own voice, placed left or right and fading with distance.
- Stick-figure crowd replaced by eight realistic rendered people on camera-facing cards, with clapping and cheering poses. New menu button turns the crowd on or off (`?crowd=off` also works).
- Rider voices recast with shouted takes only and a harder helmet-mic sound. Calm spoken lines and slow groans removed. Breathing is now short hard puffs, only when sprinting or nearly spent.
- First-person view rebuilt (`public/models/cockpit.glb`): real gloved hands wrapped round the grips with a finger on the brake, draped sleeves, sculpted bar, grips, brakes, hoses, stem, crowns, fork and frame. Workshop paint still applies.
- Tagalog shouts for every rider: "Aray ku!" on a crash, "Nakupo!" or "Woohoo!" on really high jumps, and "Oy! Oy! Oy!" / "Ang bagal mo!" when two riders go side by side. Built by `tools/build_tagalog.py`; timing rules in `src/banter.js`, with tests.
- Voices on/off button in the menu and pause screen, V key, remembered between visits.
- Model textures moved to WebP: `rider.glb` 4.2 MB to 2.4 MB.
