"""A giant weathered skull rock for the 3skulls trail. Faces +Y (three.js -Z), about 2 units tall, origin at its base."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *


def blob(loc, size, power=2.0, seg=32):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=1)
    o = bpy.context.object
    for v in o.data.vertices:
        v.co = Vector([math.copysign(abs(c) ** (2 / power), c) * s for c, s in zip(v.co, size)])
    o.location = loc
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return o


def merge(a, b, op):
    m = a.modifiers.new("b", "BOOLEAN"); m.operation = op; m.object = b; m.solver = "EXACT"
    bpy.context.view_layer.objects.active = a; bpy.ops.object.modifier_apply(modifier="b"); bpy.data.objects.remove(b)


reset()
s = blob((0, -.12, 1.3), (.78, .92, .74))
for p, r, k in [((0, .42, .82), (.52, .42, .42), 2.6), ((0, .5, .4), (.36, .34, .26), 3.2), ((-.5, .45, .92), (.24, .26, .17), 2.4), ((.5, .45, .92), (.24, .26, .17), 2.4), ((0, .62, 1.38), (.56, .2, .13), 2.4), ((0, -.1, .25), (.42, .5, .35), 2.6)]:
    merge(s, blob(p, r, k), "UNION")
for p, r, k in [((-.29, .82, 1.1), (.215, .4, .2), 2.4), ((.29, .84, 1.09), (.225, .4, .21), 2.4), ((-.055, .95, .8), (.07, .3, .14), 2.2), ((.055, .95, .8), (.07, .3, .14), 2.2)]:
    merge(s, blob(p, r, k), "DIFFERENCE")
for i in range(-2, 3):
    merge(s, blob((i * .125, .9, .46), (.017, .25, .15), 4, 16), "DIFFERENCE")
merge(s, blob((0, .92, .44), (.4, .25, .016), 5, 16), "DIFFERENCE")
bpy.context.view_layer.objects.active = s
m = s.modifiers.new("r", "REMESH"); m.mode = "VOXEL"; m.voxel_size = .035; bpy.ops.object.modifier_apply(modifier="r")
for v in s.data.vertices:
    v.co += v.co.normalized() * (noise.noise(v.co * 2.3) * .07 + noise.noise(v.co * 6) * .025)
m = s.modifiers.new("d", "DECIMATE"); m.ratio = 1500 / max(1, len(s.data.polygons) * 2); bpy.ops.object.modifier_apply(modifier="d")
finish(s, mat("skullrock", (.8, .74, .64)), smooth=False); s.name = "skull0"
print("SKULL faces", len(s.data.polygons)); export("skull")
