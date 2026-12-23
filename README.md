# Shred Masters
First-person mountain bike racing on eleven trails in five regions, with times to beat, gold to collect and a bike to upgrade, with a realistic helmet-camera look (press G to switch between bold, realistic and painted looks) (three.js, models from Blender).

- Play: `npm install` once, then `npm run dev` and open http://localhost:5188
- Rebuild textures: `python blender\make_textures.py`, `python blender\make_biome_textures.py`, then `python blender\make_forest_wall.py` (needs numpy and Pillow)
- Rebuild models: `& "D:\Program Files\blender.exe" --background --factory-startup --python blender\build_assets.py` (forest), and the same with `blender\build_biomes.py` (mountains, desert, coin), `blender\build_western.py` (timber props, boulders), `blender\build_fan.py` (spectators) and `blender\build_forest.py` (cabin, lookout, wood stack)
- Checks: `node test/sim.test.mjs` (physics, rivals finish), `node test/career.test.mjs` (medals, upgrades, saves), `node test/human.test.mjs` (difficulty against rivals), `node test/pace.mjs` (lap times for each upgrade level)

Tuning: medal times, prices and upgrade effects are in `src/career.js`; courses, obstacles and colours are in `src/track.js`; riding and rival AI in `src/sim.js`; bikes, riders and the handlebar view in `src/RiderAndBike.js` (built in code; set `USE_GLB_ASSETS` there to use your own Blender models, and see the notes at the top for naming); camera lens, blur, colour and brushwork in `src/post.js`; forest and materials in `src/world.js`.

Progress is saved in the browser under `shred-save`. After changing a trail, rerun `test/pace.mjs` and update `PAR` in `src/career.js`.

Music: "Pulaski Hi and Lois" by El Patapsco (from https://archive.org/details/ElPatapscoYamanoteLine), licensed CC BY 2.5 (https://creativecommons.org/licenses/by/2.5/), trailing silence trimmed. Keep the credit in the menu.
