"""Builds the forest and trail props (nature.glb). Bikes and riders are made in src/RiderAndBike.js."""
import math, os, random, sys

import bpy
from mathutils import Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

random.seed(7)


# ------------------------------------------------------------ forest + trail props
def nature():
    reset()
    bark, fibre, leaf, frond, stone, cut = mat("bark"), mat("fibre"), mat("leaf"), mat("frond"), mat("stone"), mat("cutwood", (.62, .42, .24))
    Z = Vector((0, 0, 1))

    def canopy(centres, size, per, lo=.5):
        q = []
        top = max(c.z for c in centres); bot = min(c.z for c in centres) - size
        for c in centres:
            for _ in range(per):
                a = rnd(0, math.tau); out = Vector((math.cos(a), math.sin(a), rnd(-.25, .7))).normalized()
                up = (out * .8 + Z * rnd(-.2, 1.1)).normalized(); r3 = Vector((rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)))
                side = up.cross(r3).normalized()
                s = size * rnd(.75, 1.2); p = c + up * s * .45
                n = (out * .6 + Z).normalized()
                q.append((p, side * s * .6, up * s * .62, n, lo + (1 - lo) * (p.z - bot) / (top - bot + .1) * rnd(.8, 1.1)))
        return q

    for v, (h, r) in enumerate([(27, .32), (33, .42), (22, .23)]):   # tall straight gums
        bx, by = rnd(-.5, .5), rnd(-.5, .5)
        path = lambda t: Vector((bx * math.sin(t * 2.6) * 1.1, by * math.sin(t * 3.4) * .9, -.5 + t * (h + .5)))
        ts = [0, .035, .1, .22, .4, .6, .8, 1]
        parts = [trunk([path(t) for t in ts], [r * k for k in (1.25, 1.08, .97, .9, .78, .6, .38, .1)], bark, 10, 2.6, 2, .5)]
        cs = []
        for i in range(15 + v):
            t = rnd(.48, .98); a = i * 2.4 + rnd(-.4, .4); o = Vector((math.cos(a), math.sin(a), rnd(.25, .8))) * rnd(1.0, 3.8) * (1.15 - t * .5)
            b = path(t); cs.append(b + o)
            parts.append(trunk([b, b + o * .55 + Z * .1, b + o], [r * .22, r * .13, .015], bark, 4, 2.4))
        for i in range(3):  # dead snags low down
            t = rnd(.08, .4); a = rnd(0, 6.3); b = path(t); o = Vector((math.cos(a), math.sin(a), rnd(-.1, .4))) * rnd(.4, 1.1)
            parts.append(trunk([b, b + o * .5, b + o + Z * -.1], [.035, .022, .008], bark, 4, 2.4))
        join(f"gum{v}", [cards("l", canopy(cs, 3.1, 6), leaf)] + parts)

    for v in range(2):  # skinny understorey poles
        h = 8 + v * 3; lean = rnd(.3, .9)
        path = lambda t: Vector((lean * t * t * 1.4, math.sin(t * 5 + v) * .15, -.3 + t * h))
        parts = [trunk([path(t) for t in (0, .15, .35, .6, .8, 1)], [.085, .075, .066, .05, .035, .01], bark, 6, 2.2)]
        cs = [path(rnd(.2, 1)) + Vector((rnd(-1.1, 1.1), rnd(-1.1, 1.1), 0)) for _ in range(11)]
        join(f"pole{v}", [cards("l", canopy(cs, 1.6, 4, .4), leaf)] + parts)

    for v in range(2):  # tree ferns
        h = 1.7 + v * 1.1; items = []
        top = Vector((.12 * v, 0, h))
        for i in range(17):
            a = i * 2.399 + rnd(-.15, .15); young = i > 11
            strip(items, top, a, rnd(1.9, 2.5) * (.8 if young else 1), .95, .75 if young else .42, .5 if young else .72, rnd(.75, 1.1))
        for i in range(7):   # dead skirt
            strip(items, top - Z * .15, i * .9 + rnd(-.2, .2), rnd(.9, 1.4), .5, -.5, .6, .3, 3)
        join(f"treefern{v}", [strips("f", items, frond), trunk([(0, 0, -.4), (.03, 0, .1), (.06 * v, 0, h * .6), tuple(top)], [.23, .19, .15, .17], fibre, 9, 1.2, 2)])
    items = []
    for i in range(10):
        strip(items, Vector((0, 0, .04)), i * 2.399 + rnd(-.2, .2), rnd(.65, 1.0), .36, rnd(.55, .95), .75, rnd(.75, 1.1), 3)
    strips("fern", items, frond)
    q = canopy([Vector((rnd(-.6, .6), rnd(-.6, .6), rnd(.15, 1.1))) for _ in range(8)], .85, 4, .3)
    cards("shrub", q, leaf)

    parts = []  # dropped branches
    for i in range(4):
        a = rnd(0, 3.1); L = rnd(.6, 1.5); d = Vector((math.cos(a), math.sin(a), 0)); c = Vector((rnd(-.6, .6), rnd(-.6, .6), 0)); r = rnd(.012, .035)
        parts.append(trunk([c - d * L, c + Vector((rnd(-.1, .1), rnd(-.1, .1), .07)), c + d * L + Z * .02], [r, r * .8, r * .4], bark, 5, 1.6))
    join("sticks", parts)
    parts = [trunk([(-4.5, .2, .18), (-2, 0, .2), (1, .05, .2), (4.2, -.1, .16)], [.26, .25, .22, .18], bark, 10, 2.4, 2)]
    parts.append(tube([(-4.51, .2, .18), (-4.49, .2, .18)], .25, cut, 3))
    join("fallen", parts)

    for v in range(3):  # boulders, about unit radius
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=1)
        o = bpy.context.object
        for vert in o.data.vertices:
            n = vert.co.normalized()
            k = 1 + .5 * noise.noise(n * 1.3 + Vector((v * 9, 0, 0))) + .2 * noise.noise(n * 3.2 + Vector((0, v * 5, 0))) + .05 * noise.noise(n * 9)
            vert.co = n * k; vert.co.z *= .78
        dec = o.modifiers.new("d", "DECIMATE"); dec.ratio = .22
        bpy.ops.object.modifier_apply(modifier="d")
        finish(o, stone).name = f"rock{v}"
        bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.uv.cube_project(cube_size=1.6); bpy.ops.object.mode_set(mode="OBJECT")

    parts = [trunk([(-3.7, 0, .1), (-1.2, .03, .13), (1.3, -.03, .13), (3.7, 0, .1)], [.25, .235, .22, .2], bark, 12, 2.4, 2)]
    for x, r in ((-3.71, .245), (3.71, .195)):
        parts.append(tube([(x - .015, 0, .1), (x + .015, 0, .1)], r, cut, 3))
    for x in (-1.6, 0, 1.6):   # tyre-worn pale patches, so the log reads at speed
        parts.append(tube([(x - .2, 0, .13), (x + .2, 0, .13)], .236, cut, 3))
    join("log", parts)
    export("nature")


nature()
print("ASSETS DONE")
