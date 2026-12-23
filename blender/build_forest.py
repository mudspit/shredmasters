"""Builds the forest timber set: log cabin, lookout tower, wood stack, toadstools (forest.glb)."""
import math, os, random, sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

random.seed(17)
reset()
T, D, TEAL, BOLT, GLOW, STONE, CAP, STEM, CUT = mat("timber", (.62, .40, .24)), mat("timberdark", (.34, .21, .14)), mat("tealwood", (.10, .42, .42)), mat("bolt", (.05, .05, .055)), mat("glow", (1, .62, .2)), mat("stone"), mat("toadcap", (.72, .07, .03)), mat("toadstem", (.85, .78, .62)), mat("cutwood", (.62, .42, .24))


def beam(a, b, w, m, h=None):
    a, b = Vector(a), Vector(b); d = b - a
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object
    o.scale = (w, h or w, d.length); o.rotation_mode = "QUATERNION"; o.rotation_quaternion = d.to_track_quat("Z", "Y"); o.location = (a + b) / 2
    finish(o, m, False); return uvs(o, a, d)


def uvs(o, a, d):
    """Run the wood grain along the timber."""
    uv = o.data.uv_layers.active or o.data.uv_layers.new(); dn = d.normalized(); s1 = dn.orthogonal().normalized(); s2 = dn.cross(s1); off = rnd(0, 5)
    for p in o.data.polygons:
        side = s2 if abs(p.normal.dot(s1)) > abs(p.normal.dot(s2)) else s1
        for li in p.loop_indices: c = o.data.vertices[o.data.loops[li].vertex_index].co - a; uv.data[li].uv = (c.dot(dn) / 2.2 + off, c.dot(side) / .9 + off)
    return o


def pole(a, b, r, m, sides=7):
    a, b = Vector(a), Vector(b); d = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=r, depth=d.length); o = bpy.context.object
    o.rotation_mode = "QUATERNION"; o.rotation_quaternion = d.to_track_quat("Z", "Y"); o.location = (a + b) / 2; finish(o, m, False); return uvs(o, a, d)


def roof(w, y, z0, rise, n, m1, m2):
    """Two slopes of staggered shingle boards."""
    p = []
    for s in (-1, 1):
        for r in range(n):
            t0, t1 = r / n, (r + 1.25) / n; k = -w
            while k < w - .05:
                bw = rnd(.5, .85); e = min(w, k + bw)
                a, b = Vector(((k + e) / 2, s * y * (1 - t0), z0 + rise * t0 + .05)), Vector(((k + e) / 2, s * y * (1 - min(t1, 1)), z0 + rise * min(t1, 1) + .11)); d = b - a
                bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.scale = (e - k - .03, d.length, .06); o.rotation_euler = (math.atan2(d.z, d.y), 0, 0); o.location = (a + b) / 2
                p.append(uvs(finish(o, random.choice([m1, m1, m2]), False), a, d)); k = e
    return p


# log cabin with a porch lamp and lit window. Its front faces -Y
p = []; W, Q = 2.5, 1.9
for i in range(11):
    z = -.55 + i * .3
    for y in (-Q, Q):
        if y < 0 and .3 < z < 2.3:   # doorway in the front wall
            p += [pole((-W - .3, y, z), (-.55, y, z), .165, T if i % 3 else D), pole((.55, y, z), (W + .3, y, z), .165, T if i % 3 else D)]
        else: p.append(pole((-W - .3, y, z), (W + .3, y, z), .165, T if i % 3 else D))
    for x in (-W, W): p.append(pole((x, -Q - .3, z + .15), (x, Q + .3, z + .15), .165, D if i % 3 else T))
for x in (-W, W):
    for i in range(4): h = Q * (1 - (i + .5) / 4.2); p.append(pole((x, -h, 2.75 + i * .3), (x, h, 2.75 + i * .3), .16, T))
p += roof(W + .75, Q + .8, 2.35, 1.95, 5, TEAL, D)
p += [box((0, -Q + .1, 1.05), (1.1, .08, 2.1), D), beam((-.62, -Q - .15, -.2), (-.62, -Q - .15, 2.3), .16, D), beam((.62, -Q - .15, -.2), (.62, -Q - .15, 2.3), .16, D), beam((-.8, -Q - .15, 2.3), (.8, -Q - .15, 2.3), .2, D)]
for x in (1.55,): p += [box((x, -Q - .15, 1.3), (.75, .06, .7), GLOW), beam((x - .45, -Q - .2, .9), (x + .45, -Q - .2, .9), .1, D), beam((x - .45, -Q - .2, 1.7), (x + .45, -Q - .2, 1.7), .1, D), beam((x, -Q - .2, .9), (x, -Q - .2, 1.7), .06, D), beam((x - .42, -Q - .2, .9), (x - .42, -Q - .2, 1.7), .1, D), beam((x + .42, -Q - .2, .9), (x + .42, -Q - .2, 1.7), .1, D)]
p += [box((0, 0, -1.6), (5.4, 4.2, 2.1), STONE, bevel=.1), box((1.5, .9, 3.6), (.75, .75, 2.6), STONE, bevel=.06), box((1.5, .9, 4.95), (.95, .95, .2), STONE)]
join("cabin0", p)

# ranger lookout: tall braced legs, railed deck, little hut, pennant
p = []; H = 6.6
for x in (-1, 1):
    for y in (-1, 1): p.append(pole((x * 1.75, y * 1.75, -3), (x * 1.2, y * 1.2, H), .15, T)); p.append(beam((x * .95, y * .95, H), (x * .95, y * .95, H + 2.3), .14, D))
    for z0, z1 in ((.4, 3.2), (3.4, 6.2)):
        a, b = 1.75 - .057 * (z0 + 3), 1.75 - .057 * (z1 + 3)
        for q in (-1, 1): p += [beam((x * a, -q * a, z0), (x * b, q * b, z1), .1, D), beam((-q * a, x * a, z0), (q * b, x * b, z1), .1, D)]
p += [beam((-1.9, y, H + .05), (1.9, y, H + .05), .36, T, .09) for y in [-1.8 + .4 * i for i in range(10)]]
for s in (-1, 1):
    for z in (.5, .95): p += [beam((-1.85, s * 1.85, H + z), (1.85, s * 1.85, H + z), .08, T), beam((s * 1.85, -1.85, H + z), (s * 1.85, 1.85, H + z), .08, T)]
    p += [beam((x, s * 1.85, H), (x, s * 1.85, H + 1.05), .1, D) for x in (-1.85, 0, 1.85)]
    p += [beam((s * .98, y, H), (s * .98, y, H + 1.1), .3, TEAL, .06) for y in (-.8, -.48, -.16, .16, .48, .8)]
p += roof(1.7, 1.6, H + 2.2, 1.0, 3, TEAL, D)
p += [beam((-.3, -2.35, -2.5), (-.3, -1.85, H + .9), .08, D), beam((.3, -2.35, -2.5), (.3, -1.85, H + .9), .08, D)] + [beam((-.3, -2.35 + .054 * (z + 2.5), z), (.3, -2.35 + .054 * (z + 2.5), z), .05, T) for z in [-1.2 + .45 * i for i in range(18)]]
join("lookout0", p)

# stacked firewood between two posts
p = []
for r in range(5):
    for i in range(9 - r % 2):
        x, z = -1.35 + i * .33 + (r % 2) * .16, -.15 + r * .29; q = rnd(.135, .165); p.append(pole((x, -.5 + rnd(-.06, .06), z), (x, .5, z), q, D)); p.append(pole((x, -.56, z), (x, -.5, z), q * .86, CUT))
for x in (-1.65, 1.6): p.append(beam((x, 0, -1), (x, 0, 1.7), .18, T))
p += [beam((-1.9, -.45, 1.5), (1.9, -.45, 1.5), .5, TEAL, .06), beam((-1.9, .1, 1.62), (1.9, .1, 1.62), .55, T, .06), beam((-1.9, .5, 1.72), (1.9, .5, 1.72), .4, TEAL, .06)]
join("stack0", p)

# clump of toadstools
p = []
for x, y, h, r in ((0, 0, .34, .2), (.24, .1, .22, .13), (-.17, .16, .17, .1)):
    p.append(tube([(x, y, -.08), (x + .01, y, h)], [r * .36, r * .26], STEM, 1))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=1, location=(x, y, h)); o = bpy.context.object
    for v in o.data.vertices: v.co.z = v.co.z * .75 if v.co.z > 0 else v.co.z * .12
    o.scale = (r, r, r); p.append(finish(o, CAP))
    for k in range(5): a = k * 1.257 + x * 9; p.append(ball((x + math.cos(a) * r * .62, y + math.sin(a) * r * .62, h + r * .57), (r * .13, r * .13, r * .06), STEM, seg=6))
join("toad", p)
export("forest")
for o in bpy.data.objects: print("TRIS", o.name, sum(len(f.vertices) - 2 for f in o.data.polygons))
print("FOREST DONE")
