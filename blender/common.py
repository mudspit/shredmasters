"""Shared helpers for the model scripts, which export GLBs to ../public/models.
Blender +Y is forward (becomes -Z in three.js), Z is up, units are metres."""
import math
import os
import random

import bpy
from mathutils import Vector, noise

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "public", "models")
os.makedirs(OUT, exist_ok=True)
random.seed(7)
MATS = {}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()


def mat(name, color=(1, 1, 1)):
    if name not in MATS:
        m = bpy.data.materials.new(name)
        if not m.node_tree:
            m.use_nodes = True
        m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*color, 1)
        MATS[name] = m
    return MATS[name]


def finish(obj, m, smooth=True):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.data.materials.clear()
    obj.data.materials.append(m)
    for p in obj.data.polygons:
        p.use_smooth = smooth
    return obj


def tube(pts, r, m, res=3, smooth_path=False):
    """Swept tube. r is a number or one radius per point."""
    radii = r if isinstance(r, (list, tuple)) else [r] * len(pts)
    c = bpy.data.curves.new("t", "CURVE")
    c.dimensions = "3D"
    c.bevel_depth = 1
    c.bevel_resolution = res
    c.use_fill_caps = True
    s = c.splines.new("NURBS" if smooth_path else "POLY")
    s.points.add(len(pts) - 1)
    for p, co, rad in zip(s.points, pts, radii):
        p.co = (*co, 1)
        p.radius = rad
    if smooth_path:
        s.use_endpoint_u = True
        s.order_u = 3
        s.resolution_u = 4
    o = bpy.data.objects.new("t", c)
    bpy.context.collection.objects.link(o)
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target="MESH")
    return finish(bpy.context.object, m)


def ball(loc, scale, m, rot=(0, 0, 0), seg=14):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2 + 1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = scale
    return finish(o, m)


def box(loc, size, m, rot=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = size
    finish(o, m, False)
    if bevel:
        b = o.modifiers.new("b", "BEVEL")
        b.width = bevel
        b.segments = 2
        bpy.ops.object.modifier_apply(modifier="b")
    return o


def torus(loc, major, minor, m, seg=36, mseg=8):
    bpy.ops.mesh.primitive_torus_add(location=loc, rotation=(0, math.pi / 2, 0), major_radius=major,
                                     minor_radius=minor, major_segments=seg, minor_segments=mseg)
    return finish(bpy.context.object, m)


def join(name, parts, loc=(0, 0, 0)):
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    o = bpy.context.object
    o.name = name
    o.location = loc
    return o


def cards(name, quads, m):
    """quads: (centre, right, up, normal, shade). Makes brush-dab cards with soft normals."""
    verts, faces, uvs, cols, nors = [], [], [], [], []
    for c, r, u, n, shade in quads:
        i = len(verts)
        verts += [c - r - u, c + r - u, c + r + u, c - r + u]
        faces.append((i, i + 1, i + 2, i + 3))
        uvs += [(0, 0), (1, 0), (1, 1), (0, 1)]
        cols += [shade] * 4
        nors += [n.normalized()] * 4
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    uv = me.uv_layers.new(name="UVMap")
    for i, t in enumerate(uvs):
        uv.data[i].uv = t
    ca = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    for i, s in enumerate(cols):
        ca.data[i].color = (s, s, s, 1)
    me.normals_split_custom_set_from_vertices(nors)
    me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    return o


def export(name):
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + ".glb"), export_format="GLB",
                              export_apply=True, export_vertex_color="ACTIVE", export_yup=True)


def rnd(a, b):
    return random.uniform(a, b)


def trunk(pts, radii, m, sides=9, vlen=2.4, urep=1, flare=0.0):
    """Tapered trunk through pts with bark UVs (u around, v along)."""
    pts = [Vector(p) for p in pts]
    verts, faces, uvs, L = [], [], [], 0
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        u = d.cross(Vector((0, 1, .01))).normalized(); w = u.cross(d)
        if i: L += (p - pts[i - 1]).length
        for k in range(sides + 1):
            an = k / sides * math.tau
            r = radii[i] * (1 + (flare * max(0, 1 - i / 1.6) * (.6 + .5 * math.sin(an * 4 + 1)) if flare else 0))
            verts.append(p + u * math.cos(an) * r + w * math.sin(an) * r); uvs.append((k / sides * urep, L / vlen))
    for i in range(len(pts) - 1):
        for k in range(sides):
            q = i * (sides + 1) + k; faces.append((q, q + sides + 1, q + sides + 2, q + 1))
    me = bpy.data.meshes.new("trunk"); me.from_pydata(verts, [], faces)
    uv = me.uv_layers.new(name="UVMap")
    for lp in me.loops: uv.data[lp.index].uv = uvs[lp.vertex_index]
    o = bpy.data.objects.new("trunk", me); bpy.context.collection.objects.link(o)
    return finish(o, m)


def strip(quads_out, base, a, L, w, rise, droop, shade, seg=4):
    """Arched frond as a UV-mapped strip. Appends (verts, uvs, shade, normals)."""
    d = Vector((math.cos(a), math.sin(a), 0)); side = Vector((-d.y, d.x, 0))
    vs, us, ns = [], [], []
    for i in range(seg + 1):
        t = i / seg
        p = base + d * L * (t - .12 * t * t) + Vector((0, 0, 1)) * L * (rise * t - droop * t * t)
        n = (Vector((0, 0, 1)) * 1.2 + d * (.2 + t * .6)).normalized()
        for s in (-1, 1):
            vs.append(p + side * s * w * .5 - Vector((0, 0, 1)) * w * .10); us.append((.5 + s * .5, t)); ns.append(n)
    quads_out.append((vs, us, shade, ns))


def strips(name, items, m):
    verts, faces, uvs, cols, nors = [], [], [], [], []
    for vs, us, sh, ns in items:
        o = len(verts); verts += vs; uvs += us; nors += ns
        n = len(vs) // 2 - 1
        cols += [sh * (.55 + .6 * (i // 2) / n) for i in range(len(vs))]
        faces += [(o + 2 * i, o + 2 * i + 1, o + 2 * i + 3, o + 2 * i + 2) for i in range(n)]
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces)
    uv = me.uv_layers.new(name="UVMap")
    for lp in me.loops: uv.data[lp.index].uv = uvs[lp.vertex_index]
    ca = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    for i, c in enumerate(cols): ca.data[i].color = (c, c, c, 1)
    me.normals_split_custom_set_from_vertices(nors); me.materials.append(m)
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    return o
