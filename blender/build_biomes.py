"""Builds the mountain and desert props and the gold coin (biomes.glb)."""
import math, os, random, sys

import bpy
from mathutils import Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

random.seed(31)
reset()
bark, needle, stone, green, tuft, bloom = mat("bark"), mat("needle"), mat("stone"), mat("cactus", (.13, .21, .085)), mat("tuft"), mat("bloom")
gold, face = mat("coin", (1, .62, .1)), mat("coinface", (1, .5, .05))
Z = Vector((0, 0, 1))

for v, (h, r, reach) in enumerate([(15, .24, 2.9), (9.5, .17, 2.3)]):   # mountain pines
    items = []; n = 15 - v * 3
    for i in range(n):
        t = i / (n - 1); z = h * (.1 + .87 * t); L = reach * (1 - t) ** .8 * rnd(.85, 1.1) + .35
        for k in range(7 if t < .7 else 5):
            strip(items, Vector((0, 0, z + rnd(-.2, .2))), k * math.tau / 7 + i * 1.3 + rnd(-.2, .2), L * rnd(.8, 1.12), L * .62 + .12, .12 + t * .7, .5, (.6 + .5 * t) * rnd(.85, 1.1), 3)
    join(f"pine{v}", [strips("n", items, needle), trunk([(0, 0, -.5), (.03, 0, .4), (0, .05, h * .5), (0, 0, h)], [r * 1.35, r, r * .6, .02], bark, 8, 2.4, 1, .4)])


def ribbed(pts, radii):
    pts = [Vector(p) for p in pts]; n = 20; verts, faces = [], []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); u = d.cross(Vector((.01, 1, .01))).normalized(); w = u.cross(d)
        for k in range(n):
            a = k / n * math.tau; q = radii[i] * (1.1 if k % 2 else .86); verts.append(p + u * math.cos(a) * q + w * math.sin(a) * q)
    for i in range(len(pts) - 1):
        for k in range(n): faces.append((i * n + k, (i + 1) * n + k, (i + 1) * n + (k + 1) % n, i * n + (k + 1) % n))
    me = bpy.data.meshes.new("c"); me.from_pydata(verts, [], faces); o = bpy.data.objects.new("c", me); bpy.context.collection.objects.link(o); return finish(o, green)


for v, (h, arms) in enumerate([(5.2, [(-1, 1.9, 1.7), (1, 2.6, 1.3)]), (3.4, [(1, 1.5, .9)])]):
    parts = [ribbed([(0, 0, -.3), (0, 0, h * .4), (0, 0, h * .9), (0, 0, h * .97), (0, 0, h)], [.24, .29, .25, .17, .02])]
    for s, z, up in arms:
        parts.append(ribbed([(s * .1, 0, z), (s * .5, 0, z + .02), (s * .72, 0, z + .22), (s * .76, 0, z + .5), (s * .76, 0, z + up), (s * .76, 0, z + up + .16)], [.15, .16, .17, .17, .16, .02]))
    join(f"cactus{v}", parts)

for v in range(2):   # rock spires, about 1 unit in radius and 3 tall
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=1); o = bpy.context.object
    for q in o.data.vertices:
        n = q.co.normalized(); z = n.z * 1.75 + 1.15; f = Vector((n.x * 1.5 + v * 7, n.y * 1.5, z * .55))
        taper = 1.15 - .22 * z + .3 * noise.noise(f) + .16 * noise.noise(f * 2.7); ledge = .13 * noise.noise(Vector((v * 3.1, 0, z * 3.3)))
        k = max(.05, taper + ledge) * (1 + .35 * max(0, 1 - abs(n.z)) ** 2); q.co = Vector((n.x * k, n.y * k, z + .35 * noise.noise(f * 1.6)))
    dec = o.modifiers.new("d", "DECIMATE"); dec.ratio = .3; bpy.ops.object.modifier_apply(modifier="d")
    finish(o, stone, False).name = f"crag{v}"
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.uv.cube_project(cube_size=1.2); bpy.ops.object.mode_set(mode="OBJECT")

for name, m, s in (("tuft", tuft, .34), ("bloom", bloom, .3)):
    cards(name, [(Vector((0, 0, s * .92)), Vector((math.cos(a), math.sin(a), 0)) * s, Z * s, Z + Vector((math.cos(a * 2), .3, 0)) * .2, 1) for a in (.2, 1.25, 2.3)], m)

# coin: milled rim with a mountain on each face, standing upright
parts = []
bpy.ops.mesh.primitive_cylinder_add(vertices=30, radius=.3, depth=.045, rotation=(math.pi / 2, 0, 0)); parts.append(finish(bpy.context.object, face, False))
bpy.ops.mesh.primitive_torus_add(rotation=(math.pi / 2, 0, 0), major_radius=.3, minor_radius=.036, major_segments=30, minor_segments=7); parts.append(finish(bpy.context.object, gold))
for s in (-1, 1):
    for x, z, w, h in ((-.05, -.13, .15, .26), (.1, -.13, .11, .17)):
        y0, y1 = s * .02, s * .05; vs = [(x - w, y0, z), (x + w, y0, z), (x, y0, z + h), (x, y1, z + h * .3)]
        me = bpy.data.meshes.new("p"); me.from_pydata(vs, [], [(0, 1, 3), (1, 2, 3), (2, 0, 3)] if s < 0 else [(1, 0, 3), (2, 1, 3), (0, 2, 3)]); o = bpy.data.objects.new("p", me); bpy.context.collection.objects.link(o); parts.append(finish(o, gold, False))
join("coin", parts)
export("biomes")
print("BIOMES DONE")
