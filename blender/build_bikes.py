"""Builds the downhill bike, riders and first-person cockpit (rider.glb, cockpit.glb).
Blender +Y is forward, +X is the rider's right, Z is up, units are metres. The tyre touches z = 0."""
import math, os, random, sys

import bpy
from mathutils import Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

V = Vector
TAU = math.tau
AXF, AXR, BB, CLAMP = V((0, .65, .37)), V((0, -.6, .37)), V((0, -.17, .35)), V((0, .38, 1.07))
FORK = V((0, .4506, -.8927))   # direction down the fork legs (63 degree head angle)


def leg(z):
    """Point on the fork-leg line at height z."""
    return AXF + FORK * ((z - AXF.z) / FORK.z)


def path(pts, n):
    """Catmull-Rom resample of points and any per-point numbers."""
    pts = [tuple(p) for p in pts]
    out = []
    for i in range(n):
        t = i / (n - 1) * (len(pts) - 1); k = min(int(t), len(pts) - 2); f = t - k
        a, b, c, d = pts[max(k - 1, 0)], pts[k], pts[k + 1], pts[min(k + 2, len(pts) - 1)]
        out.append(tuple(.5 * (2 * q + (r - p) * f + (2 * p - 5 * q + 4 * r - s) * f * f + (3 * q - p - 3 * r + s) * f ** 3) for p, q, r, s in zip(a, b, c, d)))
    return out


class Build:
    """Collects closed parts, then makes one object with one slot per material."""
    def __init__(self):
        self.v, self.f, self.m, self.s = [], [], [], []

    def add(self, verts, faces, m, smooth=True):
        vol = 0
        for f in faces:
            for i in range(1, len(f) - 1):
                vol += verts[f[0]].dot(verts[f[i]].cross(verts[f[i + 1]]))
        if vol < 0: faces = [tuple(reversed(f)) for f in faces]
        o = len(self.v); self.v += verts
        for f in faces:
            self.f.append(tuple(o + i for i in f)); self.m.append(m)
            self.s.append(smooth)

    def loft(self, pts, size, m, n=None, sides=10, side=(1, 0, 0), p=2.0, disp=None):
        """Sweep a rounded section. size: number, (half width, half height), or one of those per point."""
        if not isinstance(size, list): size = [size] * len(pts)
        size = [q if isinstance(q, tuple) else (q, q) for q in size]
        n = n or (2 if len(pts) == 2 else len(pts) * 4 - 3)
        P = [V(q) for q in path(pts, n)] if len(pts) > 2 else [V(pts[0]).lerp(V(pts[1]), i / (n - 1)) for i in range(n)]
        Z = path(size, n) if len(size) > 2 else [tuple(a + (b - a) * i / (n - 1) for a, b in zip(size[0], size[1])) for i in range(n)]
        verts, faces, u = [], [], V(side)
        for i, c in enumerate(P):
            d = (P[min(i + 1, n - 1)] - P[max(i - 1, 0)]).normalized()
            u = (u - d * u.dot(d)).normalized(); w = d.cross(u)
            for k in range(sides):
                a = k / sides * TAU; x, y = math.cos(a), math.sin(a)
                x = math.copysign(abs(x) ** (2 / p), x) * Z[i][0]; y = math.copysign(abs(y) ** (2 / p), y) * Z[i][1]
                q = u * x + w * y
                if disp: q *= 1 + disp(c + q, i / (n - 1), a)
                verts.append(c + q)
        for i in range(n - 1):
            for k in range(sides):
                a, b = i * sides + k, i * sides + (k + 1) % sides
                faces.append((a, b, b + sides, a + sides))
        faces += [tuple(range(sides - 1, -1, -1)), tuple((n - 1) * sides + k for k in range(sides))]
        # caps get their own vertices so the rim stays crisp
        o = len(verts); verts += verts[:sides] + verts[(n - 1) * sides:n * sides]
        faces[-2] = tuple(o + k for k in range(sides - 1, -1, -1)); faces[-1] = tuple(o + sides + k for k in range(sides))
        self.add(verts, faces, m)

    def lathe(self, prof, m, seg=48, c=(0, 0, 0)):
        """Closed (x, radius) outline spun round the axle."""
        c, k = V(c), len(prof)
        verts = [c + V((x, math.cos(i / seg * TAU) * r, math.sin(i / seg * TAU) * r)) for i in range(seg) for x, r in prof]
        self.add(verts, [(i * k + j, i * k + (j + 1) % k, (i + 1) % seg * k + (j + 1) % k, (i + 1) % seg * k + j) for i in range(seg) for j in range(k)], m)

    def ring(self, x, r0, r1, th, m, seg=48, c=(0, 0, 0)):
        """Flat ring; r1 may be a function of the step, for teeth and wavy rotors."""
        c = V(c); f = r1 if callable(r1) else (lambda i: r1); g = r0 if callable(r0) else (lambda i: r0); verts = []
        for i in range(seg):
            a = i / seg * TAU
            for s, r in ((-1, g(i)), (-1, f(i)), (1, f(i)), (1, g(i))): verts.append(c + V((x + s * th / 2, math.cos(a) * r, math.sin(a) * r)))
        self.add(verts, [(i * 4 + j, i * 4 + (j + 1) % 4, (i + 1) % seg * 4 + (j + 1) % 4, (i + 1) % seg * 4 + j) for i in range(seg) for j in range(4)], m, False)

    def box(self, c, h, m, x=(1, 0, 0), y=(0, 1, 0), taper=1.0):
        """Box from half sizes along x, y and their cross product; taper shrinks the top."""
        c, x, y = V(c), V(x).normalized(), V(y).normalized(); z = x.cross(y).normalized()
        vs = [c + x * (sx * h[0] * (taper if sz > 0 else 1)) + y * (sy * h[1] * (taper if sz > 0 else 1)) + z * (sz * h[2]) for sz in (-1, 1) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        fs = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        self.add(vs, fs, m, False)

    def ball(self, c, r, m, seg=16, rot=0, disp=None):
        c = V(c); r = (r, r, r) if not isinstance(r, tuple) else r; rows = seg // 2; verts = [c + V((0, 0, r[2]))]
        cr, sr = math.cos(rot), math.sin(rot)
        for i in range(1, rows):
            for k in range(seg):
                a, b = i / rows * math.pi, k / seg * TAU
                verts.append(V((math.sin(a) * math.cos(b) * r[0], math.sin(a) * math.sin(b) * r[1], math.cos(a) * r[2])))
        verts.append(V((0, 0, -r[2]))); verts[0] = V((0, 0, r[2]))
        if disp: verts = [q * (1 + disp(q)) for q in verts]
        verts = [c + V((q.x, q.y * cr - q.z * sr, q.y * sr + q.z * cr)) for q in verts]
        fs = [(0, 1 + k, 1 + (k + 1) % seg) for k in range(seg)]
        for i in range(rows - 2):
            for k in range(seg): a, b = 1 + i * seg + k, 1 + i * seg + (k + 1) % seg; fs.append((a, a + seg, b + seg, b))
        e = len(verts) - 1; o = 1 + (rows - 2) * seg
        self.add(verts, fs + [(e, o + (k + 1) % seg, o + k) for k in range(seg)], m)

    def object(self, name, at=(0, 0, 0)):
        at = V(at); ms = list(dict.fromkeys(self.m))
        me = bpy.data.meshes.new(name); me.from_pydata([v - at for v in self.v], [], self.f)
        for q in ms: me.materials.append(q)
        for p, q, s in zip(me.polygons, self.m, self.s): p.material_index = ms.index(q); p.use_smooth = s
        me.update(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o

    def melt(self, src, m, voxel, tris, smooth=6, folds=None):
        """Fuse the overlapping parts of src into one organic skin, wrinkle it, and add it here."""
        o = src.object("melt"); bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.context.view_layer.objects.active = o
        r = o.modifiers.new("r", "REMESH"); r.mode = "VOXEL"; r.voxel_size = voxel
        q = o.modifiers.new("s", "SMOOTH"); q.iterations = smooth; q.factor = .5
        for x in ("r", "s"): bpy.ops.object.modifier_apply(modifier=x)
        if folds:
            ns = [v.normal.copy() for v in o.data.vertices]
            for v, nn in zip(o.data.vertices, ns): v.co += nn * folds(v.co)
        count = sum(len(p.vertices) - 2 for p in o.data.polygons)
        d = o.modifiers.new("d", "DECIMATE"); d.ratio = min(1, tris / max(count, 1)); bpy.ops.object.modifier_apply(modifier="d")
        self.add([v.co.copy() for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons], m)
        bpy.data.objects.remove(o)


def mats():
    M = {}
    for n, c in dict(paint=(.02, .16, .17), fork=(.9, .18, .01), black=(.018, .018, .02), rubber=(.022, .021, .021), metal=(.5, .5, .52), gold=(.42, .27, .1),
                     cable=(.22, .46, .02), jersey=(.17, .32, .02), accent=(.03, .03, .034), pants=(.012, .013, .016), vest=(.014, .014, .016), glove=(.013, .013, .015),
                     glovepad=(.17, .33, .02), lens=(.95, .2, .015), frame=(.75, .75, .73), skin=(.42, .25, .17), plate=(.02, .14, .5), sole=(.28, .27, .25)).items():
        M[n] = mat(n, c)
    return M


# ------------------------------------------------------------ wheels
def wheel(name, at, M, rear=False, knobs=52):
    b = Build(); R = .372
    b.lathe([(-.019, .291), (-.030, .306), (-.034, .326), (-.031, .345), (-.020, .358), (0, .363), (.020, .358), (.031, .345), (.034, .326), (.030, .306), (.019, .291)], M["rubber"], 56)
    b.lathe([(-.017, .300), (-.018, .285), (-.011, .270), (.011, .270), (.018, .285), (.017, .300)], M["black"], 56)
    for i in range(knobs):
        a = i / knobs * TAU; t = V((0, -math.sin(a), math.cos(a)))
        for x, r, tilt, h in (((-.0085, R - .005, 0, (.0062, .0105, .0065)), (.0085, R - .005, 0, (.0062, .0105, .0065)), (-.0285, .354, -.75, (.0062, .0085, .0085)), (.0285, .354, .75, (.0062, .0085, .0085)))
                              if i % 2 else ((0, R - .005, 0, (.0085, .0075, .0062)), (-.0205, .3625, -.42, (.0052, .0095, .0075)), (.0205, .3625, .42, (.0052, .0095, .0075)), )):
            c = V((x, math.cos(a) * r, math.sin(a) * r)); out = V((math.sin(tilt), math.cos(a) * math.cos(tilt), math.sin(a) * math.cos(tilt)))
            ax = t.cross(out).normalized(); b.box(c, h, M["rubber"], ax, t if ax.cross(t).dot(out) > 0 else -t, .78)
    for i in range(28):  # crossed spokes
        a = i / 28 * TAU; s = -1 if i % 2 else 1; q = a + (.62 if i % 4 < 2 else -.62)
        b.loft([(s * .026, math.cos(q) * .026, math.sin(q) * .026), (s * .004, math.cos(a) * .272, math.sin(a) * .272)], .0013, M["metal"], sides=3)
        b.box((0, math.cos(a) * .266, math.sin(a) * .266), (.002, .002, .006), M["metal"], (1, 0, 0), (0, -math.sin(a), math.cos(a)))
    b.lathe([(-.05, .0), (-.05, .013), (-.030, .013), (-.029, .03), (-.024, .03), (-.02, .017), (.02, .017), (.024, .03), (.029, .03), (.030, .013), (.05, .013), (.05, .0)], M["black"], 18)
    b.ring(-.041, .076, lambda i: .1 + .0035 * (1 if i % 6 < 3 else -1), .002, M["metal"], 48)   # rotor
    for i in range(6):
        a = i / 6 * TAU; b.loft([(-.041, math.cos(a - .5) * .022, math.sin(a - .5) * .022), (-.041, math.cos(a) * .08, math.sin(a) * .08)], (.0011, .0065), M["metal"], sides=4)
    b.ring(-.041, .012, .028, .003, M["black"], 18)
    if rear:
        for k in range(7):
            r = .024 + k * .0052; b.ring(.047 - k * .0036, .014, lambda i, r=r: r + (.003 if i % 2 else 0), .0018, M["metal"], 28 + 2 * k)
    return b.object(name) if at is None else at_(b.object(name), at)


def at_(o, at): o.location = at; return o


# ------------------------------------------------------------ bars, stem and double-crown fork
def front_end(b, M, lod=1.0, plate=True):
    n = lambda k: max(5, int(k * lod)); c = CLAMP
    bar = lambda x: V((x, -.05 * min(1, abs(x) / .4) ** 1.6, .034 * (lambda q: q * q * (3 - 2 * q))(min(1, max(0, (abs(x) - .045) / .15)))))
    xs = [-.395, -.3, -.22, -.19, -.15, -.11, -.075, -.045, 0, .045, .075, .11, .15, .19, .22, .3, .395]
    b.loft([c + bar(x) for x in xs], [.0112 if abs(x) > .2 else .0165 if abs(x) < .06 else .0165 - .0053 * min(1, (abs(x) - .06) / .13) for x in xs], M["black"], n=33, sides=n(14), side=(0, 0, 1))
    for s in (-1, 1):
        g = lambda x: c + bar(s * x)
        b.loft([g(.262), g(.394)], .0165, M["cable"], n=2, sides=n(16), side=(0, 0, 1))
        for i in range(int(13 * lod)): b.lathe([(-.0022, .015), (-.0018, .0182), (.0018, .0182), (.0022, .015)], M["cable"], n(16), g(.273 + i * .0088 / lod))
        for x in (.262, .392): b.lathe([(-.005, .012), (-.005, .0198), (.005, .0198), (.005, .012)], M["black"], n(18), g(x))
        b.loft([g(.396), g(.401)], .0195, M["black"], n=2, sides=n(16), side=(0, 0, 1))
        # brake: clamp, reservoir, curved lever blade
        b.lathe([(-.008, .010), (-.008, .0175), (.008, .0175), (.008, .010)], M["black"], n(14), g(.222))
        b.loft([g(.225) + V((0, .017, -.004)), g(.2) + V((0, .034, -.007)), g(.16) + V((0, .036, -.006))], [(.0085, .010), (.0105, .0105), (.007, .007)], M["black"], n=7, sides=n(10), side=(0, 0, 1), p=2.8)
        b.loft([g(.206) + V((0, .034, -.008)), g(.23) + V((0, .054, -.011)), g(.262) + V((0, .062, -.012)), g(.3) + V((0, .057, -.012)), g(.33) + V((0, .064, -.012))], [(.004, .0055), (.0045, .0065), (.004, .0055), (.004, .005), (.005, .0065)], M["metal"], n=13, sides=n(8), side=(0, 0, 1))
        b.box(g(.236) + V((0, .006, .012)), (.007, .009, .002), M["metal"])
        # hose to the caliper or into the frame
        f = [g(.16) + V((0, .036, -.006)), g(.1) + V((0, .07, .006)), V((s * .05, .52, 1.03)), V((s * .068, .47, .93))]
        if s < 0: f += [leg(.86) + V((-.128, -.01, 0)), leg(.6) + V((-.128, -.01, 0)), leg(.47) + V((-.105, -.035, 0))]
        else: f = f[:2] + [V((.055, .47, 1.0)), V((.06, .39, .92)), V((.045, .3, .86))]
        b.loft(f, .0026 if s < 0 else .0026, M["cable"], n=26 if s < 0 else 18, sides=5)
    b.loft([c + bar(.215) + V((0, -.012, -.014)), c + bar(.2) + V((0, -.034, -.026)), c + bar(.225) + V((0, -.052, -.028))], [(.004, .006), (.0035, .007), (.004, .010)], M["black"], n=7, sides=8, side=(0, 0, 1))  # shifter paddle
    b.loft([c + bar(.2) + V((0, .01, -.016)), V((.09, .47, 1.04)), V((.03, .45, .95)), V((.035, .3, .87))], .0024, M["black"], n=18, sides=5)
    # stem clamped on the upper crown
    ax = -FORK; crown_u, crown_l = leg(.995), leg(.862); back = V((0, -.034, 0))
    b.loft([c + V((0, .004, -.002)), crown_u + back + V((0, -.012, .03))], [(.027, .021), (.024, .015)], M["black"], n=5, sides=12, p=4)
    for x in (-.021, .021):
        b.box(c + V((x, .017, 0)), (.0075, .007, .024), M["black"])
        for z in (-.016, .016): b.loft([c + V((x, .02, z)), c + V((x, .027, z))], .0036, M["metal"], sides=6)
        b.loft([crown_u + back + V((x * .8, 0, .034)), crown_u + back + V((x * .8, 0, .05))], .0045, M["metal"], sides=6)
    top = crown_u + back + ax * .045; b.loft([top - ax * .03, top], .019, M["black"], sides=n(18)); b.loft([top, top + ax * .004], .0165, M["metal"], sides=n(18)); b.loft([top + ax * .004, top + ax * .0055], .006, M["black"], sides=6)
    for q, h in ((crown_u, .013), (crown_l, .017)):   # crowns: a waisted bridge between the legs
        b.loft([q + V((-.1, 0, 0)), q + V((-.055, -.016, 0)), q + back, q + V((.055, -.016, 0)), q + V((.1, 0, 0))], [(h, .023), (h, .02), (h, .031), (h, .02), (h, .023)], M["black"], n=17, sides=12, side=tuple(ax), p=3.6)
        for s in (-1, 1):
            o = q + V((s * .1, 0, 0)); b.loft([o - ax * h * 1.15, o + ax * h * 1.15], .0275, M["black"], sides=n(18))
            for z in (-.4, .4): b.loft([o + V((s * .012, -.03, 0)) + ax * h * z, o + V((s * .026, -.022, 0)) + ax * h * z], .0032, M["metal"], sides=6)
    b.loft([crown_l + back, crown_u + back], .0265, M["paint"], sides=n(18))    # head tube
    for s in (-1, 1):
        X = V((s * .1, 0, 0))
        b.loft([leg(1.012) + X, leg(.72) + X], .0195, M["gold"], sides=n(20))
        b.loft([leg(1.012) + X, leg(1.02) + X], .0205, M["black"], sides=n(18)); b.loft([leg(1.02) + X, leg(1.032) + X], .0125, M["plate" if s < 0 else "fork"], sides=8)
        b.loft([leg(.762) + X, leg(.748) + X], .0275, M["black"], sides=n(20))
        b.loft([leg(.75) + X, leg(.70) + X, leg(.52) + X, leg(.41) + X, leg(.345) + X], [(.028, .028), (.0265, .0275), (.025, .027), (.022, .028), (.017, .024)], M["fork"], n=13, sides=n(18))
        b.loft([AXF + V((s * .055, 0, 0)), AXF + V((s * .126, 0, 0))], .0135, M["black"], sides=12)
    a = leg(.745); fw = V((0, .035, .016))   # arch
    b.loft([a + V((-.098, 0, -.025)), a + fw + V((-.074, 0, .012)), a + fw * 1.3 + V((-.035, 0, .034)), a + fw * 1.35 + V((0, 0, .036)), a + fw * 1.3 + V((.035, 0, .034)), a + fw + V((.074, 0, .012)), a + V((.098, 0, -.025))],
           [(.02, .011), (.02, .010), (.018, .009), (.017, .008), (.018, .009), (.02, .010), (.02, .011)], M["fork"], n=25, sides=10, side=tuple(ax), p=3)
    b.loft([AXF + V((-.062, -.105, .035)), AXF + V((-.062, -.08, .085))], [(.018, .02), (.018, .02)], M["black"], n=3, sides=10, p=4)   # caliper
    for i in range(5):  # flexible mudguard
        q0, q1 = i / 5, (i + 1) / 5; P = lambda q: V((0, .65 - math.cos(.95 + q * .95) * .415, .37 + math.sin(.95 + q * .95) * .415)); u = P(q1) - P(q0)
        b.box((P(q0) + P(q1)) / 2, (.036, u.length * .52, .0012), M["black"], (1, 0, 0), u)
    if plate:   # curved number board
        b.loft([c + V((x, .075 - x * x * 2.4, -.018)) for x in (-.095, -.06, 0, .06, .095)], [(.045, .0014), (.058, .0014), (.062, .0014), (.058, .0014), (.045, .0014)], M["plate"], n=11, sides=8, side=(0, 0, 1), p=9)
        for i in range(2): b.box(c + V((-.026 + i * .05, .0765, -.012)), (.006 + i * .010, .0012, .026), M["frame"])


# ------------------------------------------------------------ frame, shock, drivetrain
def frame(b, M, lod=1.0, only_front=False):
    n = lambda k: max(6, int(k * lod)); P = M["paint"]; pv = V((0, -.135, .425))
    b.loft([(0, .372, .925), (0, .30, .915), (0, .1, .845), (0, -.1, .765), (0, -.255, .70)], [(.026, .034), (.024, .028), (.021, .023), (.02, .021), (.021, .022)], P, n=17, sides=n(16), p=2.7)
    b.loft([(0, .385, .895), (0, .315, .82), (0, .18, .645), (0, .05, .49), (0, -.06, .392), (0, -.17, .35)], [(.027, .04), (.033, .037), (.036, .035), (.036, .034), (.039, .037), (.04, .036)], P, n=26, sides=n(18), p=3)
    if only_front: return
    b.loft([(0, -.165, .35), (0, -.20, .47), (0, -.235, .60), (0, -.27, .73), (0, -.283, .775)], [(.036, .042), (.024, .03), (.02, .025), (.02, .021), (.0195, .0195)], P, n=17, sides=n(16), p=2.6)
    b.loft([(0, -.279, .765), (0, -.262, .79), (0, -.16, .79), (0, -.06, .79)], [(.012, .012), (.011, .017), (.010, .014), (.009, .006)], P, n=9, sides=10, p=2.6)   # gusset
    b.lathe([(-.046, 0), (-.046, .026), (.046, .026), (.046, 0)], M["black"], n(20), BB)
    # swingarm around the tyre
    for s in (-1, 1):
        b.loft([pv + V((s * .03, 0, 0)), (s * .056, -.25, .425), (s * .064, -.42, .40), (s * .066, -.6, .37)], [(.013, .036), (.011, .03), (.010, .022), (.010, .024)], P, n=13, sides=n(12), p=3.4)
        b.loft([(s * .066, -.6, .375), (s * .062, -.47, .50), (s * .052, -.33, .605), (s * .04, -.235, .655)], [(.009, .02), (.008, .014), (.009, .017), (.011, .02)], P, n=13, sides=n(12), p=3.2)
        b.loft([(s * .043, -.245, .665), (s * .043, -.205, .61), (s * .034, -.165, .565)], [(.007, .021), (.008, .027), (.007, .016)], M["black"], n=7, sides=10, p=3)   # rocker link
        for q, r in ((V((s * .052, -.238, .652)), .0125), (V((s * .053, -.207, .605)), .0135), (pv + V((s * .044, 0, 0)), .02), (V((s * .076, -.6, .37)), .016)):
            b.loft([q - V((s * .005, 0, 0)), q + V((s * .004, 0, 0))], r, M["metal"], sides=n(14))
    b.loft([pv + V((-.045, 0, 0)), pv + V((.045, 0, 0))], .024, M["black"], sides=n(16))
    b.box((0, -.21, .445), (.03, .02, .02), P)
    # coil shock with piggyback reservoir
    s0, s1 = V((0, -.165, .565)), V((0, .085, .575)); d = (s1 - s0).normalized()
    b.loft([s0, s1], .011, M["metal"], sides=12); b.loft([s0 + d * .15, s1 - d * .012], .0205, M["black"], sides=n(16))
    for t in (.03, .165): b.loft([s0 + d * t, s0 + d * (t + .009)], .032, M["black"], sides=n(18))
    turns = 6.5; k = int(turns * 12 * lod)
    b.loft([s0 + d * (.04 + .124 * i / k) + V((math.cos(i / k * turns * TAU), 0, math.sin(i / k * turns * TAU))) * .0265 for i in range(k + 1)], .0052, M["fork"], n=k + 1, sides=5, side=(0, 1, 0))
    b.loft([s0 + d * .085 + V((0, 0, -.052)), s1 + V((0, -.012, -.052))], .0175, M["gold"], sides=n(16)); b.box(s1 + V((0, -.02, -.026)), (.014, .016, .03), M["black"])
    b.box(s1 + V((0, .015, -.004)), (.02, .02, .014), P)
    # seat post and saddle
    b.loft([(0, -.283, .77), (0, -.335, .925)], .0155, M["black"], sides=n(16)); b.loft([(0, -.279, .762), (0, -.285, .782)], .0235, M["black"], sides=n(16))
    for s in (-1, 1): b.loft([(s * .022, -.42, .945), (s * .022, -.36, .927), (s * .02, -.30, .927), (s * .008, -.225, .945)], .0035, M["metal"], n=9, sides=6)
    b.loft([(0, -.475, .966), (0, -.455, .97), (0, -.40, .967), (0, -.33, .96), (0, -.26, .957), (0, -.205, .952), (0, -.19, .945)], [(.04, .008), (.068, .017), (.066, .02), (.038, .019), (.022, .018), (.018, .015), (.010, .006)], M["black"], n=22, sides=n(18), p=2.4)
    # derailleur, chain guide, chain
    b.loft([(.066, -.605, .345), (.085, -.632, .312), (.08, -.625, .27)], [(.007, .014), (.012, .02), (.007, .013)], M["black"], n=7, sides=10, p=3)
    b.box((.068, -.61, .235), (.003, .011, .045), M["metal"], (1, 0, 0), (0, 1, .25))
    for z, y in ((.265, -.602), (.208, -.617)): b.ring(.063, .004, lambda i: .017 + (.003 if i % 2 else 0), .003, M["black"], 20, (0, y, z))
    b.loft([(.075, -.65, .29), (.09, -.71, .33), (.085, -.70, .41), (.068, -.6, .43), (.064, -.45, .425)], .0026, M["cable"], n=15, sides=5)
    b.loft([(.058, -.135, .445), (.066, -.105, .43), (.066, -.085, .40)], [(.006, .013), (.007, .02), (.005, .012)], M["black"], n=6, sides=8, p=3)
    chain = [(-.17, .428), (-.6, .413)], [(-.17, .272), (-.595, .19)]
    for a, z in chain:
        A, Z = V((.055, *a)), V((.055, *z)); L = (Z - A).length; k = int(L / .0127 * lod); u = (Z - A).normalized()
        for i in range(k): q = A + u * (L * (i + .5) / k); b.box(q, (.0035 if i % 2 else .0022, L / k * .52, .0042), M["metal"], (1, 0, 0), u)
    b.loft([AXR + V((-.055, .07, .05)), AXR + V((-.055, .10, .03))], [(.016, .026), (.016, .022)], M["black"], n=3, sides=10, p=4)


def crankset(M):
    b = Build(); r = .078
    b.ring(.055, .062, lambda i: r + (.0045 if i % 2 else 0), .003, M["black"], 64)
    for i in range(5):
        a = i / 5 * TAU; b.loft([(.057, math.cos(a) * .015, math.sin(a) * .015), (.057, math.cos(a) * .067, math.sin(a) * .067)], [(.0045, .012), (.003, .007)], M["black"], sides=6)
    for s in (-1, 1):   # left arm up, right arm down at crank angle zero
        b.loft([(s * .072, 0, 0), (s * .076, 0, -s * .06), (s * .082, 0, -s * .12), (s * .085, 0, -s * .165)], [(.012, .019), (.0095, .0145), (.0085, .0125), (.0085, .015)], M["black"], n=9, sides=12, side=(1, 0, 0), p=3.2)
        b.loft([(s * .045, 0, 0), (s * .085, 0, 0)], .017, M["black"], sides=16); b.loft([(s * .085, 0, 0), (s * .0865, 0, 0)], .011, M["metal"], sides=12)
    b.object("crank")
    b = Build()   # flat pedal, centred
    for y in (-.045, .045): b.box((0, y, 0), (.048, .006, .0075), M["black"])
    for x in (-.046, .046): b.box((x, 0, 0), (.005, .048, .0075), M["black"])
    b.loft([(-.055, 0, 0), (.05, 0, 0)], .010, M["black"], sides=10, side=(0, 1, 0)); b.box((0, 0, 0), (.004, .044, .006), M["black"])
    for x in (-.04, 0, .04):
        for y in (-.045, .045): b.box((x, y, 0), (.0022, .0022, .013), M["metal"])
    b.object("pedal")


# ------------------------------------------------------------ rider
def nz(p, f, o=0): return noise.noise(V((p.x * f + o, p.y * f + o * 2.7, p.z * f - o)))


def arm(s): return [(s * .165, .015, 1.425), (s * .27, .015, 1.37), (s * .385, .045, 1.265), (s * .435, .10, 1.205), (s * .405, .20, 1.165), (s * .36, .285, 1.135)]


def hand(b, m, pad, s, at, full=1.0):
    """Gloved hand gripping a bar along x; at = grip centre."""
    at = V(at); h = Build(); q = lambda x, y, z: at + V((s * x, y, z))
    h.loft([q(0, -.016, .032), q(0, -.045, .034), q(.002, -.078, .022), q(.006, -.112, .008)], [(.040, .0135), (.042, .0165), (.036, .018), (.026, .020)], m, n=9, sides=14, p=2.5)
    h.loft([q(.006, -.10, .008), q(.012, -.15, -.004)], [(.028, .023), (.032, .027)], m, n=4, sides=14)
    for i in range(4):
        x = -.033 + i * .0215; r = (.0102, .0108, .0104, .0092)[i]
        f = [q(x, -.022, .033), q(x, .004, .033), q(x, .026, .018), q(x, .030, -.006), q(x, .012, -.025)] if i else [q(x, -.022, .033), q(x - .003, .012, .033), q(x - .006, .04, .012), q(x - .006, .062, -.004), q(x - .004, .056, -.022)]
        h.loft(f, [r * 1.06, r * 1.05, r, r * .95, r * .85], m, n=11, sides=8)
    h.loft([q(-.030, -.062, .012), q(-.05, -.036, .002), q(-.054, -.008, -.014), q(-.046, .018, -.024)], [.0165, .0135, .0118, .0098], m, n=9, sides=8)
    b.melt(h, m, .0034, int(3000 * full), 3, lambda p: .0011 * nz(p, 85))
    if full > .5:
        for i in range(1, 4):   # knuckle armour
            x = -.033 + i * .0215; b.loft([q(x, -.036, .0515), q(x, -.016, .0495), q(x, .000, .0455)], [(.0065, .0022), (.0082, .0042), (.006, .002)], pad, n=7, sides=8, p=2.6)
        b.loft([q(.012, -.134, .0), q(.0135, -.152, -.004)], [(.0335, .029), (.0345, .030)], M_["vest"], n=3, sides=18)


def rider(M):
    b = Build(); J = Build()
    tor = [(0, -.40, 1.11), (0, -.31, 1.215), (0, -.18, 1.325), (0, -.05, 1.405), (0, .055, 1.45)]
    J.loft(tor, [(.142, .105), (.148, .108), (.172, .118), (.182, .10), (.10, .062)], M["jersey"], n=15, sides=20, p=2.4)
    J.loft([(-.19, .0, 1.41), (0, .0, 1.43), (.19, .0, 1.41)], [.058, .075, .058], M["jersey"], n=9, sides=12, side=(0, 1, 0))
    for s in (-1, 1): J.loft(arm(s), [.069, .062, .054, .052, .047, .037], M["jersey"], n=16, sides=12, side=(0, 0, 1))
    def folds(p):   # creases bunch at the elbows, waist and armpits
        e = min((p - V((s * .43, .09, 1.21))).length for s in (-1, 1)); w = abs(p.y + .33); k = math.exp(-(e / .11) ** 2) + .8 * math.exp(-(w / .09) ** 2) + .35
        return k * (.017 * abs(noise.noise(V((p.x * 7, p.y * 17 + p.x * 9, p.z * 19)))) - .004) + .004 * nz(p, 22)
    b.melt(J, M["jersey"], .0095, 7000, 4, folds)
    # riding vest: harness, pack on the back
    b.loft(tor[1:4], [(.166, .126), (.186, .137), (.162, .118)], M["vest"], n=9, sides=20, p=2.6, disp=lambda p, t, a: .012 * nz(p, 18))
    b.loft([(0, -.345, 1.31), (0, -.24, 1.415), (0, -.12, 1.495), (0, -.05, 1.52)], [(.07, .02), (.10, .036), (.095, .034), (.06, .014)], M["vest"], n=13, sides=16, p=3.4, disp=lambda p, t, a: .02 * nz(p, 22))
    for z in (.32, .62): q = V((0, -.345, 1.33)).lerp(V((0, -.05, 1.545)), z); b.box(q, (.088, .006, .004), M["frame"], (1, 0, 0), (0, .81, .58))
    for s in (-1, 1): b.loft([(s * .085, -.13, 1.49), (s * .105, -.02, 1.507), (s * .115, .065, 1.44), (s * .10, .08, 1.36)], [(.026, .008), (.027, .01), (.027, .01), (.024, .008)], M["vest"], n=13, sides=10, p=3)
    H = Build(); H.ball((0, -.385, 1.105), (.155, .135, .125), M["pants"], 20)
    for s in (-1, 1): H.loft([(s * .075, -.39, 1.10), (s * .10, -.30, 1.045)], [.102, .092], M["pants"], n=4, sides=14)
    b.melt(H, M["pants"], .012, 1300, 5, lambda p: .006 * abs(nz(p, 17)) - .002)
    for s in (-1, 1):
        hand(b, M["glove"], M["glovepad"], s, CLAMP + V((s * .325, -.036, .034)), .32)
    head(b, M); b.object("rider")
    # legs: jointed in the game, centred, 0.46 long, top at +z
    crease = lambda k: lambda p, t, a: .10 * abs(noise.noise(V((p.x * 9 + k, p.y * 9, p.z * 24 + p.x * 12)))) - .03
    b = Build(); b.loft([(0, .006, -.255), (0, .012, -.19), (0, .004, -.02), (0, -.004, .13), (0, -.006, .25)], [(.066, .07), (.071, .077), (.078, .083), (.09, .098), (.096, .105)], M["pants"], n=24, sides=16, side=(1, 0, 0), disp=crease(1)); b.object("thigh")
    b = Build(); b.loft([(0, .01, .25), (0, .014, .2), (0, -.008, .07), (0, -.012, -.06), (0, 0, -.2), (0, .004, -.235)], [(.064, .066), (.069, .073), (.062, .071), (.052, .058), (.043, .045), (.047, .05)], M["pants"], n=26, sides=16, side=(1, 0, 0), disp=crease(5))
    b.loft([(0, .072, .24), (0, .086, .17), (0, .068, .085)], [(.034, .011), (.042, .014), (.026, .006)], M["vest"], n=9, sides=12, p=2.8); b.object("shin")
    b = Build(); b.loft([(0, -.10, .012), (0, -.06, .013), (0, .05, .011), (0, .135, .012), (0, .172, .018)], [(.031, .012), (.036, .013), (.043, .013), (.04, .013), (.02, .008)], M["sole"], n=17, sides=14, p=3)
    b.loft([(0, -.096, .04), (0, -.06, .056), (0, .0, .058), (0, .07, .041), (0, .13, .032), (0, .162, .027)], [(.027, .027), (.034, .042), (.036, .042), (.039, .026), (.034, .018), (.016, .008)], M["accent"], n=20, sides=16, p=2.3)
    b.loft([(0, -.045, .075), (0, -.045, .135)], [(.037, .046), (.036, .042)], M["accent"], n=4, sides=16)
    for i in range(4): b.box((0, .022 + i * .02, .085 - i * .0125), (.024, .0032, .002), M["frame"], (1, 0, 0), (0, 1, -.55))
    b.object("shoe")


def head(b, M):
    c = V((0, .148, 1.598))
    b.loft([(0, .03, 1.42), (0, .075, 1.485), (0, .10, 1.525)], [.074, .064, .062], M["jersey"], n=6, sides=16); b.loft([(0, .08, 1.48), (0, .13, 1.57)], .056, M["vest"], n=3, sides=14)
    b.ball(c + V((0, .012, -.02)), (.082, .1, .10), M["skin"], 18); b.ball(c + V((0, .012, -.062)), (.094, .112, .066), M["black"], 18)
    shell = lambda q: (.10 * max(0, -q.y / .15) ** 2 if q.z < 0 else 0) - .10 * max(0, (-q.z - .05) / .13)
    b.ball(c + V((0, -.004, .022)), (.114, .148, .122), M["black"], 26, .08, shell)
    # raised ribs leave dark vents between them
    for x, w in ((-.085, .013), (-.048, .0145), (0, .016), (.048, .0145), (.085, .013)):
        pts = []
        for i in range(9):
            a = .30 + i / 8 * 2.45; k = math.sqrt(max(.05, 1 - (x / .124) ** 2)); pts.append(c + V((x * (.75 + .25 * math.sin(a)), math.cos(a) * .157 * k - .004, .022 + math.sin(a) * .131 * k)))
        b.loft(pts, [(w * .55, .007)] + [(w, .0115)] * 7 + [(w * .7, .008)], M["accent"], n=25, sides=8, p=3)
    b.loft([c + V((-.092, .06, .045)), c + V((-.122, -.05, .035)), c + V((-.085, -.13, .02)), c + V((0, -.158, .015)), c + V((.085, -.13, .02)), c + V((.122, -.05, .035)), c + V((.092, .06, .045))], (.017, .009), M["accent"], n=25, sides=10, side=(0, 0, 1), p=3)
    b.loft([c + V((-.104, .02, -.03)), c + V((-.110, -.04, -.05)), c + V((-.08, -.108, -.06)), c + V((0, -.132, -.06)), c + V((.08, -.108, -.06)), c + V((.110, -.04, -.05)), c + V((.104, .02, -.03))], (.036, .011), M["accent"], n=25, sides=10, side=(0, 0, 1), p=3)
    b.loft([c + V((-.104, -.03, -.055)), c + V((-.097, .06, -.068)), c + V((-.058, .128, -.078)), c + V((0, .149, -.08)), c + V((.058, .128, -.078)), c + V((.097, .06, -.068)), c + V((.104, -.03, -.055))], [(.048, .012), (.042, .013), (.030, .014), (.031, .016), (.030, .014), (.042, .013), (.048, .012)], M["accent"], n=29, sides=10, side=(0, 0, 1), p=3)
    for x in (-.03, 0, .03): b.box(c + V((x, .161 - abs(x) * .22, -.08)), (.009, .006, .010), M["black"])
    b.loft([c + V((0, .105, .108)), c + V((0, .172, .136)), c + V((0, .262, .142))], [(.092, .007), (.1, .0055), (.074, .004)], M["accent"], n=9, sides=14, p=3.4)   # peak
    g = [c + V((-.094, .05, .010)), c + V((-.074, .102, .008)), c + V((0, .130, .006)), c + V((.074, .102, .008)), c + V((.094, .05, .010))]
    b.loft(g, [(.026, .008), (.035, .010), (.036, .010), (.035, .010), (.026, .008)], M["frame"], n=17, sides=10, side=(0, 0, 1), p=2.6); b.loft([p + V((0, .0075, .001)) for p in g], [(.014, .004), (.027, .007), (.025, .0075), (.027, .007), (.014, .004)], M["lens"], n=17, sides=10, side=(0, 0, 1), p=2.8)
    b.loft([c + V((-.084, .078, .012)), c + V((-.121, .0, .016)), c + V((-.112, -.075, .014)), c + V((0, -.168, .01)), c + V((.112, -.075, .014)), c + V((.121, .0, .016)), c + V((.084, .078, .012))], (.0165, .0025), M["frame"], n=27, sides=6, side=(0, 0, 1))


def build_rider():
    global M_
    reset(); M = M_ = mats()
    wheel("wheelR", AXR, M, True); wheel("wheelF", AXF, M)
    b = Build(); frame(b, M, .8); front_end(b, M, .7); b.object("bike")
    crankset(M); rider(M)
    paint, black, skin, jersey, accent, pants = M["paint"], M["black"], M["skin"], M["jersey"], M["accent"], M["pants"]
    # spectator
    q = [tube([(0, 0, .75), (0, 0, 1.15), (0, 0, 1.45)], [.17, .2, .15], jersey, 4, True),
         ball((0, .01, 1.63), (.1, .11, .13), skin), ball((0, -.01, 1.7), (.115, .12, .09), accent)]
    for s in (-1, 1):
        q.append(tube([(s * .08, 0, .8), (s * .1, 0, .05)], [.085, .06], pants, 3))
        q.append(ball((s * .1, .05, .05), (.06, .13, .05), black))
        q.append(tube([(s * .19, 0, 1.38), (s * .36, .06, 1.6), (s * .3, .08, 1.92)], [.06, .05, .04], jersey, 3, True))
        q.append(ball((s * .3, .08, 1.95), (.045, .045, .05), skin))
    join("fan", q)
    export("rider")


def build_cockpit():
    global M_
    reset(); M = M_ = mats()
    b = Build(); front_end(b, M, 1.5, plate=False)
    for s in (-1, 1):
        g = CLAMP + V((s * .325, -.036, .034)); hand(b, M["glove"], M["glovepad"], s, g, 1.4)
        def fold(p, t, a):   # soft sleeve: diagonal drag lines, bunched near the cuff and elbow
            k = .45 + .9 * math.exp(-(t / .16) ** 2) + .7 * t; q = V((math.cos(a) * 1.3 + s * 3, math.sin(a) * 1.3, t * 11 + math.sin(a + s) * .9))
            return k * (.13 * abs(noise.noise(q)) - .035) + .035 * noise.noise(V((math.cos(a) * 2.5, math.sin(a) * 2.5, t * 26 + s)))
        w = g + V((s * .0125, -.142, -.002))
        b.loft([w, w + V((s * .018, -.075, -.012)), w + V((s * .06, -.22, -.03)), w + V((s * .13, -.44, -.07))], [(.0355, .0315), (.041, .037), (.051, .048), (.06, .057)], M["jersey"], n=70, sides=36, disp=fold)
    b.object("cockpit", CLAMP)
    at_(wheel("cwheel", None, M, knobs=60), AXF - CLAMP)
    b = Build(); frame(b, M, 1.4); b.object("cframe")
    export("cockpit")


if __name__ == "__main__":
    build_rider(); build_cockpit(); print("BIKES DONE")
