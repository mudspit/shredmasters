# First-person arms and cockpit

Builds `public/models/cockpit.glb`. Same tools as `blender/rider`, which must be run first (it makes `/tmp/r/body.blend`). Works in `/tmp/p`.

1. `dump_pose.py`: first-person rig pose from the running dev server
2. `arm.py`: wraps a real hand round the grip, index finger on the brake
3. `gear.py`: sculpts bar, grips, brakes, stem, crowns, fork and frame
4. `glove.py` (with `glovefn.py`): glove detail and the draped sleeve
5. `plow.py`: game mesh, UVs, baked maps
6. `ppaint.py`: materials, decals, mud, skin weights, GLB
