"""Builds the bold frontier set: angular boulders, timber gate, fences, water tower, shack, plank wall (western.glb)."""
import math, os, random, sys

import bpy, bmesh
from mathutils import Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

random.seed(12)
reset()
T, D, TEAL, RUST, TIN, BOLT, STONE = mat("timber", (.62, .40, .24)), mat("timberdark", (.34, .21, .14)), mat("tealwood", (.10, .42, .42)), mat("rustmetal", (.50, .20, .09)), mat("tin", (.42, .47, .48)), mat("bolt", (.05, .05, .055)), mat("chunkstone")


def beam(a, b, w, m, h=None, j=.02):
    """Hewn timber from a to b, slightly bent and never quite square."""
    a, b = Vector(a), Vector(b); d = b - a
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object
    for v in o.data.vertices: v.co += Vector((rnd(-j, j) / w, rnd(-j, j) / (h or w), 0)) * 1.0
    o.scale = (w, h or w, d.length); o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = d.to_track_quat("Z", "Y"); o.location = (a + b) / 2
    bpy.context.view_layer.update(); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bv = o.modifiers.new("b", "BEVEL"); bv.width = min(w, h or w) * .09; bv.segments = 1; bpy.ops.object.modifier_apply(modifier="b")
    finish(o, m, False)
    uv = o.data.uv_layers.active or o.data.uv_layers.new(); L = d.length; dn = d.normalized(); s1 = dn.orthogonal().normalized(); s2 = dn.cross(s1); off = rnd(0, 5)
    for p in o.data.polygons:
        side = s2 if abs(p.normal.dot(s1)) > abs(p.normal.dot(s2)) else s1
        for li in p.loop_indices: c = o.data.vertices[o.data.loops[li].vertex_index].co - a; uv.data[li].uv = (c.dot(dn) / 2.2 + off, c.dot(side) / .9 + off)
    return o


def bolts(pts, r=.045): return [ball(p, (r, r, r), BOLT, seg=6) for p in pts]


def chunk(name, sx, sy, sz, cuts, seed):
    """Boulder carved by flat cuts, so it has big clean planes and sharp edges."""
    random.seed(seed); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1.25); o = bpy.context.object
    bm = bmesh.new(); bm.from_mesh(o.data)
    for i in range(cuts):
        n = Vector((rnd(-1, 1), rnd(-1, 1), rnd(-.45, 1))).normalized(); k = rnd(.62, .96)
        g = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=n * k, plane_no=n, clear_outer=True)
        ed = [e for e in g["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
        if ed: bmesh.ops.contextual_create(bm, geom=ed)
    bmesh.ops.dissolve_limit(bm, angle_limit=.09, verts=bm.verts[:], edges=bm.edges[:]); bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > .55], cuts=1); bm.to_mesh(o.data); bm.free()
    for v in o.data.vertices: v.co += v.co.normalized() * .05 * noise.noise(v.co * 2.4 + Vector((seed, 0, 0))); v.co = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz))
    dec = o.modifiers.new("d", "DECIMATE"); dec.ratio = min(1, 340 / len(o.data.polygons)); bpy.ops.object.modifier_apply(modifier="d")
    bv = o.modifiers.new("b", "BEVEL"); bv.width = .03; bv.segments = 1; bv.limit_method = "ANGLE"; bv.angle_limit = .45; bpy.ops.object.modifier_apply(modifier="b")
    finish(o, STONE, False).name = name
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.uv.cube_project(cube_size=1.3); bpy.ops.object.mode_set(mode="OBJECT")
    ca = o.data.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")   # worn pale edges on top, dark undersides
    for p in o.data.polygons:
        k = (.72 + .38 * max(0, p.normal.z)) * (1.22 if p.area < .012 else 1) * rnd(.93, 1.07)
        for li in p.loop_indices: ca.data[li].color = (k, k, k, 1)


for i, a in enumerate([(1, .92, .82, 15, 3), (1.12, .84, .7, 17, 8), (.9, 1, .95, 14, 14)]): chunk(f"chunk{i}", *a)
for i, a in enumerate([(1.0, .85, 1.75, 16, 22), (1.2, .9, 1.25, 18, 35)]): chunk(f"butte{i}", *a)
random.seed(5)

# gate over the trail: posts, header, braces, chains for the sign (the sign itself is added by the game)
p = []
for s in (-1, 1):
    p += [beam((s * 4.9, 0, -2.5), (s * 4.75, 0, 6.3), .36, T), beam((s * 4.8, 0, 4.5), (s * 3.3, 0, 5.75), .2, D), beam((s * 5.9, .1, -1.2), (s * 4.95, 0, 2.6), .22, D)]
    p += bolts([(s * 4.78, y, z) for z in (5.75, 6.05) for y in (-.2, .2)]); p += [tube([(s * 2.4, 0, 5.8), (s * 2.42, 0, 5.3)], .035, BOLT, 1)]
    p += [tube([(s * 4.7, -.12, 4.2), (s * 3.9, -.14, 4.15), (s * 3.0, -.12, 4.9)], .018, BOLT, 1)]
p += [beam((-5.7, 0, 5.95), (5.7, 0, 5.85), .4, T, .34), beam((-5.2, 0, 6.33), (5.3, 0, 6.27), .2, D, .5)]
p += bolts([(x, y, 5.9) for x in (-2.4, 2.4) for y in (-.19, .19)], .06)
join("gate", p)

p = [beam((-1.25, 0, -.9), (-1.25, 0, 1.12), .24, T), beam((-1.4, -.16, .82), (1.4, -.16, .74), .17, T, .09), beam((-1.4, -.16, .38), (1.4, -.16, .44), .17, D, .09)]
join("fence0", p + bolts([(-1.25, -.23, .82), (-1.25, -.23, .39)], .032))
p = [beam((-1.25, 0, -.9), (-1.25, 0, 1.0), .26, D), tube([(-1.45, -.02, .66), (0, .02, .62), (1.45, 0, .67)], .115, T, 2)]
join("fence1", p)

# water tower
p = []; H = 6.2
for x in (-1, 1):
    for y in (-1, 1):
        p.append(beam((x * 1.75, y * 1.75, -2), (x * 1.15, y * 1.15, H), .24, T))
    p += [beam((x * 1.62, -1.62, .8), (x * 1.38, 1.38, 3.3), .13, D), beam((x * 1.62, 1.62, .8), (x * 1.38, -1.38, 3.3), .13, D), beam((-1.62, x * 1.62, .8), (1.38, x * 1.38, 3.3), .13, D), beam((-1.38, x * 1.38, 3.4), (1.2, x * 1.2, 5.8), .13, D)]
for z, r in ((.8, 1.62), (3.35, 1.38), (5.9, 1.2)):
    for s in (-1, 1): p += [beam((-r - .15, s * r, z), (r + .15, s * r, z), .14, D), beam((s * r, -r - .15, z), (s * r, r + .15, z), .14, D)]
p += [beam((-1.9, y, H + .06), (1.9, y, H + .06), .36, T, .1) for y in [-1.8 + .4 * i for i in range(10)]]
for i in range(20):
    a = i / 20 * math.tau; c, s = math.cos(a) * 1.5, math.sin(a) * 1.5; p.append(beam((c * 1.04, s * 1.04, H + .1), (c, s, H + 2.7), .47, TEAL if i % 5 else T, .1) if False else beam((c * 1.04, s * 1.04, H + .1), (c, s, H + 2.7), .3, TEAL if i % 5 else D, .3))
for z in (.5, 1.4, 2.3): p.append(finish((bpy.ops.mesh.primitive_torus_add(location=(0, 0, H + z), major_radius=1.7 - z * .02, minor_radius=.035, major_segments=20, minor_segments=5), bpy.context.object)[1], BOLT))
bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=2.0, radius2=.08, depth=1.2, location=(0, 0, H + 3.25)); p.append(finish(bpy.context.object, RUST, False))
p.append(tube([(1.2, 0, H + .3), (1.9, 0, H + .1), (2.0, 0, 3.6)], .11, TIN, 2)); join("tower0", p)


def sheet(x0, x1, y0, z0, y1, z1, m):
    """Corrugated sheet running from the low edge to the high edge."""
    n = int((x1 - x0) / .075); vs, fs = [], []; up = Vector((0, y1 - y0, z1 - z0)).normalized().cross(Vector((-1, 0, 0)))
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n; k = .028 * (1 if i % 2 else -1); vs += [Vector((x, y0, z0)) + up * k, Vector((x, y1, z1)) + up * k]
        if i: fs.append((2 * i - 2, 2 * i, 2 * i + 1, 2 * i - 1))
    me = bpy.data.meshes.new("s"); me.from_pydata(vs, [], fs); o = bpy.data.objects.new("s", me); bpy.context.collection.objects.link(o); return finish(o, m, False)


# prospector's shack: patched planks, tin roof, porch
p = []; W, Dp = 2.6, 2.0
for i in range(13):
    x = -W + .2 + i * .4
    if not 5 <= i <= 7: p.append(beam((x, -Dp, -1.5), (x + rnd(-.03, .03), -Dp, 2.7 + rnd(-.05, .05)), .38, random.choice([T, T, D, TEAL]), .07))
    else: p.append(beam((x, -Dp, 2.15), (x, -Dp, 2.7), .38, D, .07))
    p.append(beam((x, Dp, -1.5), (x, Dp, 3.4), .38, D, .07))
for s in (-1, 1):
    for i in range(10): y = -Dp + .2 + i * .4; p.append(beam((s * W, y, -1.5), (s * W, y, 2.7 + (y + Dp) * .19), .07, random.choice([T, T, TEAL, D]), .38))
    p += [beam((s * 2.5, -3.7, -1.5), (s * 2.5, -3.7, 2.35), .2, T), beam((s * 2.5, -3.7, 1.7), (s * 1.8, -3.7, 2.3), .11, D)]
p += [beam((-2.8, -3.7, 2.38), (2.8, -3.7, 2.38), .2, T), box((0, -1.6, .6), (1.3, .1, 3.2), BOLT)]
for i in range(4): p.append(sheet(-3.0 + i * 1.5, -1.52 + i * 1.5, -2.25, 2.72 + (i % 2) * .03, 2.4, 3.62 + (i % 2) * .03, RUST if i % 3 else TIN)); p.append(sheet(-3.0 + i * 1.5, -1.52 + i * 1.5, -4.0, 2.48, -2.0, 2.72 + (i % 2) * .03, TIN if i % 2 else RUST))
p += [beam((-1.7, -2.08, 1.0), (.0 - .75, -2.08, 1.35), .16, T, .05), beam((1.0, -2.08, .7), (2.3, -2.08, .5), .16, D, .05)]
join("shack0", p)

# leaning plank wall, half painted
p = []
for i in range(11):
    x = -2.2 + i * .44; h = 2.5 + rnd(-.7, .8); lean = rnd(-.1, .1); p.append(beam((x, 0, -1.2), (x + lean, .1, h), .41, [TEAL, T, TEAL, RUST, T, TEAL, D][i % 7], .07))
p += [beam((-2.4, .12, .7), (2.4, .12, .85), .18, D, .09), beam((-2.4, -.1, 1.5), (1.2, -.1, 2.0), .17, T, .06), beam((-1.4, 1.5, -1), (-1.4, .15, 2), .16, D), beam((1.4, 1.5, -1), (1.4, .15, 2), .16, D)]
join("wall0", p)
export("western")
print("WESTERN DONE")
