# Changelog

## Security and documentation
- Added security headers, same-site check on posts, and keyed address hashes that are erased after about a day.
- Added an in-game How to play and Privacy screen.
- Added README, SECURITY, PRIVACY, architecture and operations notes, CI and Dependabot.

## Unreleased: online leaderboard, stage 1 (`feature/leaderboard`)

- New "Ranked: online times" mode: solo, stock bike. Riders give a name, country and optional town; no login.
- Top 100 per trail. A trail layout change starts a new board for it.
- Server (`api/scores.js`) refuses impossible times and limits posting. It cannot yet prove a run was ridden.
- Anonymous player counting (`api/play.js`). Read it in the database: views `player_stats`, `daily_players`, `trail_rides`. No public page shows it.
- Needs `DATABASE_URL` (free Neon database `shredmasters-board`, connected to Production and Preview in Vercel).

## Unreleased: forest gully and coconut palms (`feature/baloc-tunnel`)

- Baloc Trail gains a forest gully (curved dirt walls, open sky, trees leaning in) before the last climb, ten fast switchbacks boosting riders to about 80 km/h, with new medal times.
- Coconut palms in groves along the start, two mid sections and the run to the finish.

## Unreleased: Baloc Trail and voice volume (`feature/baloc-trail`)

- New single track, Baloc Trail: lush green hills, sharp S-bends, three climbs and a 20 m jump at the finish. Open from the start.
- Voice volume slider (0 to 150%) in the menu and pause screen, remembered between visits.

## Unreleased: superman pose fix (`fix/superman-pose`)

- Superman trick: legs stretch straight behind with the knees down, the hips follow the back, boots stay on the ankles and the waist no longer tears open.

## Unreleased: graphics overhaul v2 (`feature/graphics-overhaul-v2`)

- Added the graphics audit, asset rules, proposed art direction and build plan in `docs/GRAPHICS_OVERHAUL.md`.
- New sculpted rider for all rivals (`public/models/rider.glb`): real anatomy, cloth-simulated jersey and pants, full-face helmet, goggles, gloves, baked detail and mud. Each rival keeps their colours. Falls back to the old rider if the file cannot load.
- Bike: round tubes and wheels, staggered tyre knobs, more spokes, trail dirt.
- Rider build scripts in `blender/rider`, outside assets logged in `docs/ASSET_LICENSES.md`.
- Rider voices from real CC0 recordings: effort, knocks, crashes, excitement, and breathing that follows sprinting and stamina. Rivals each have their own voice, placed left or right and fading with distance.
- Stick-figure crowd replaced by eight realistic rendered people on camera-facing cards, with clapping and cheering poses. New menu button turns the crowd on or off (`?crowd=off` also works).
- Rider voices recast with shouted takes only and a harder helmet-mic sound. Calm spoken lines and slow groans removed. Breathing is now short hard puffs, only when sprinting or nearly spent.
- First-person view rebuilt (`public/models/cockpit.glb`): real gloved hands wrapped round the grips with a finger on the brake, draped sleeves, sculpted bar, grips, brakes, hoses, stem, crowns, fork and frame. Workshop paint still applies.
- Freestyle on Rampage and Hard Line: backflips, frontflips, whips, no-handers, supermans and combos, with style points, a little gold, and crashes for bad landings. Rivals do them too. Outside view on T, in the menu and the pause screen. Rules in `src/tricks.js`, tests in `test/tricks.test.mjs`.
- Two hand-drawn Freeride tracks, open from the start. Rampage (solo only): desert ridge, cliff drops up to 11 m, canyon gaps up to 22 m. Hard Line: technical single track with a rock drop, step-up, step-down, road gap and 27 m class doubles, built to the scale of the real events. Course script in `src/freeride.js`, tests in `test/freeride.test.mjs`.
- On those tracks the view tips down on long falls, a missed gap puts you back past the canyon, and each big jump shows its name.
- Tagalog shouts for every rider: "Aray ku!" on a crash, "Nakupo!" or "Woohoo!" on really high jumps, and "Oy! Oy! Oy!" / "Ang bagal mo!" when two riders go side by side. Built by `tools/build_tagalog.py`; timing rules in `src/banter.js`, with tests.
- Voices on/off button in the menu and pause screen, V key, remembered between visits.
- Model textures moved to WebP: `rider.glb` 4.2 MB to 2.4 MB.
