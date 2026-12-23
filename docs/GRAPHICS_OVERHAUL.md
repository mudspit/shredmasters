# Graphics overhaul v2

Branch `feature/graphics-overhaul-v2`, cut from production commit `9e18302`. Nothing here goes to `main` without Sherwin's explicit approval.

## Audit of the live game (24 Dec 2026)

![Rival rider, before](audit/rider-before.jpg)

| Area | State | Verdict |
|---|---|---|
| Rider | 2,516 triangles, generated in code from lofted tubes and boxes. No UVs or textures. Every part is rigid, so elbows, knees and shoulders are separate pieces | Fails the brief. Replace first |
| Spectators | Same problem: ball heads, no faces, tube limbs | Replace second, reusing the rider base |
| Cockpit (hands, bars) | 3,444 triangles, same method. On screen all the time in first person | Replace with the rider: highest screen time in the game |
| Bike | 4,004 triangles, good proportions, working suspension. No UVs, no dirt or wear, faceted tyres | Rebuild with textures, keep the pivots |
| Forest and ground | Textured, wind, instancing, ambient occlusion | Keep, improve density and lighting |
| Lens and grading | AO, bloom, motion blur, three looks | Keep |

Measured on Downhill: 530 draw calls and 744k triangles per frame. Riders are a tiny share of that, so there is room for better ones.

## Hardware

NVIDIA GTX 1650 (read from the browser). These cards normally carry 4 GB of VRAM; not confirmed on this PC.

| Tool | Decision | Why |
|---|---|---|
| Blender | Use | Free. Runs headless from `blender/` scripts |
| MPFB (MakeHuman for Blender) | Use for bodies | Free, output is CC0, real anatomy and a game rig |
| Poly Haven, ambientCG | Use for materials | CC0 |
| TripoSR | Skip | MIT, but default settings need about 6 GB VRAM |
| Stable Fast 3D | Skip | About 6 GB VRAM, experimental on Windows, gated download |
| Mixamo | Avoid | Free in games, but raw files may not be redistributed, and this repo is public |

## Asset rules

- This repository is public: commit only assets whose licence allows redistribution (CC0, or CC BY with credit).
- Log each outside asset in `docs/ASSET_LICENSES.md` before committing it: source, author, licence, date.
- Never commit Mixamo, or "royalty free, no redistribution" marketplace files.

## Art direction (proposed, awaiting approval)

- **Style:** stylised realism. True human proportions, simplified detail, real materials.
- **Rider:** lean downhill racer, about 7.5 heads tall. Loose jersey with folds, full-face helmet, goggles, knee guards, gloves.
- **Colour:** charcoal, mud brown and forest green, with amber `#FCB41C` as the only accent. One strong jersey colour per rival.
- **Surfaces:** mud on tyres, shins and down tube; scuffed helmet; matte cloth.
- **Light:** low warm sun, cool shade.
- **Motion:** heavy and absorbed. Hips move over the bike, elbows out, head stays level.

## Technical plan

1. Rider: anatomical base, clothing and helmet, one skin with smooth joints, UVs, 1K PBR set. Budget 15k triangles near, 4k far.
2. `RiderAndBike.js` currently swaps in rigid parts per pivot only. Extend it so a skinned GLB can follow the existing pivots. Physics and AI stay untouched.
3. First-person arms and gloves from the same model.
4. Bike with textures and dirt.
5. Spectators from the rider base, in casual clothes.
6. Lighting and foliage pass, then performance check on the GTX 1650.

Each stage gets its own preview and needs approval before the next.

## Known limits

- Code cannot judge style. Every stage needs a human look.
- No free, redistributable downhill rider model was found in a first search, so the kit has to be made.
