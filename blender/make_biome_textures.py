"""Mountain, desert and autumn textures: grass, sand, pine needles, grass tufts, wildflowers."""
from tex_common import *
import tex_common
R = tex_common.R = np.random.default_rng(21)
S = 1024
# alpine turf: short blades, clover patches, small stones showing through
a, b = noise(S, S, 1.5, 2), noise(S, S, .9, 16); h = a * 1.6 + b
c = mix(np.ones((S, S, 3)) * (62, 66, 34), (84, 74, 48), ss(-.2, 1.5, a)); c *= (1 + noise(S, S, .4, 60) * .1)[..., None]
pebbles(c, h, 90, 2, 11, S)
leaves(c, h, 9000, 14, 34, [(92, 104, 48), (78, 92, 40), (108, 112, 56), (128, 122, 70), (66, 82, 36), (142, 130, 82)], S)
c *= np.clip(1 + (h - blur(h, 6)) * .05, .55, 1.25)[..., None]; save("grass", c, blur(h, .7), .45)
# desert floor: wind-rippled sand, gravel, cracks
a, b, f = noise(S, S, 1.5, 2), noise(S, S, 1.0, 14, 1, 2), noise(S, S, .3, 90); h = a * 1.4 + b * 1.1 + f * .5
c = mix(np.ones((S, S, 3)) * (132, 98, 72), (112, 80, 58), ss(-.4, 1.4, a)); c = mix(c, (150, 116, 86), ss(.3, 1.8, b) * .7); c *= (1 + f * .05)[..., None]
pebbles(c, h, 1500, 1.4, 11, S); c *= np.clip(1 + (h - blur(h, 8)) * .04, .55, 1.2)[..., None]; save("sand", c, blur(h, .7), .42)

# pine branch, stem at the bottom
W, H = 768, 1536; im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
NG = [(46, 66, 42), (38, 58, 40), (58, 78, 46), (66, 84, 50)]
def needles(x, y, a, L, n, ln):
    for i in range(n):
        t = i / n; px, py = x + math.cos(a) * L * t, y + math.sin(a) * L * t
        for s in (-1, 1):
            q = a + s * R.uniform(.45, .95); l = ln * (1 - .45 * t) * R.uniform(.8, 1.2)
            d.line([(px, py), (px + math.cos(q) * l, py + math.sin(q) * l)], fill=g(NG) + (255,), width=5)
    d.line([(x, y), (x + math.cos(a) * L, y + math.sin(a) * L)], fill=(74, 58, 42, 255), width=5)
N = 24
for i in range(N):
    t = i / (N - 1); y = H - 40 - t * (H - 170); L = 350 * min(1, .35 + t * 3) * (1 - t ** 1.7) + 34
    for s in (-1, 1): needles(W / 2, y, -math.pi / 2 + s * R.uniform(.8, 1.05), L, max(7, int(L / 9)), 46)
needles(W / 2, H - 30, -math.pi / 2, H - 90, 120, 50); d.line([(W / 2, H), (W / 2, 120)], fill=(80, 62, 46, 255), width=11); alpha_save(im, "needle", (512, 1024))

# grass tuft and wildflowers, roots at the bottom
def tuft(flowers):
    W = 1024; im = Image.new("RGBA", (W, W), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for i in range(150 if not flowers else 70):
        x = W / 2 + R.normal(0, 120); a = -math.pi / 2 + (x - W / 2) / 420 + R.normal(0, .16); L = R.uniform(360, 880) * (.75 if flowers else 1); w = R.uniform(5, 10); cur = R.normal(0, .5); col = g([(104, 116, 56), (88, 102, 46), (132, 132, 74), (156, 146, 92)])
        lp, rp = [], []; px, py = x, W
        for k in range(12):
            t = k / 11; q = a + cur * t * t; lp.append((px - w * (1 - t), py)); rp.append((px + w * (1 - t), py)); px += math.cos(q) * L / 11; py += math.sin(q) * L / 11
        d.polygon(lp + rp[::-1], fill=col + (255,))
    if flowers:
        for i in range(17):
            x, y = W / 2 + R.normal(0, 210), R.uniform(170, 600); r = R.uniform(34, 52); col = [(236, 232, 218), (240, 200, 62), (146, 112, 196)][i % 3]
            d.line([(W / 2 + (x - W / 2) * .4, W), (x, y)], fill=(92, 108, 50, 255), width=8)
            for k in range(7):
                q = k / 7 * 6.283 + i; e = (x + math.cos(q) * r * .7, y + math.sin(q) * r * .55); d.ellipse([e[0] - r * .42, e[1] - r * .36, e[0] + r * .42, e[1] + r * .36], fill=tuple(int(v * R.uniform(.85, 1)) for v in col) + (255,))
            d.ellipse([x - r * .3, y - r * .26, x + r * .3, y + r * .26], fill=(214, 160, 40, 255))
    alpha_save(im, "bloom" if flowers else "tuft", (512, 512))
tuft(False); tuft(True)
print("BIOME TEXTURES DONE")
