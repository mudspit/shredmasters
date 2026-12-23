# Sculpted rider

Builds `public/models/rider.glb`. Free tools only: Blender's Python module (`pip install bpy scikit-image scipy pillow`), the MPFB extension and the CC0 MakeHuman system assets unpacked to `/tmp/r/mh`. Scripts read and write in `/tmp/r`.

1. `dump_pose.py`: reads the coasting pose and bike from the running dev server (needs Playwright)
2. `body.py`: athletic body posed on the grips and pedals
3. `cloth.py`: cuts jersey, pants and gloves from the body and drapes them with cloth simulation
4. `helmet.py`: sculpts helmet, visor and goggles
5. `low.py`, `bake.py`: game mesh, UVs, normal, occlusion and position maps, skin weights
6. `paint.py`: livery, seams, wear, mud, then writes the GLB

If `BONES`, `REST` or limb lengths change in `src/RiderAndBike.js`, start again from step 1.
