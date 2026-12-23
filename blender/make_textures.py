"""Generates the forest and trail textures (tileable, no downloads)."""
from tex_common import *

S = 1024
BROWN = [(150, 112, 80), (188, 158, 126), (108, 72, 48), (74, 50, 37), (146, 84, 62), (170, 128, 98), (124, 100, 74), (120, 112, 66)]
# packed trail dirt
a, b, f = noise(S, S, 1.5, 2), noise(S, S, 1.0, 14), noise(S, S, .35, 90)
h = a * 2.2 + b * 1.3 + f * .7
c = np.ones((S, S, 3)) * (170, 133, 97)
c = mix(c, (134, 98, 68), ss(-.4, 1.6, a)); c = mix(c, (194, 160, 122), ss(.5, 2.2, b) * .7); c *= (1 + f * .055)[..., None]
pebbles(c, h, 620, 1.6, 15, S); leaves(c, h, 60, 16, 36, BROWN, S)
c *= np.clip(1 + (h - blur(h, 9)) * .035, .55, 1.25)[..., None]; save("dirt", c, blur(h, .7), .42)
# leaf litter
a = noise(S, S, 1.4, 2); h = a * 2 + noise(S, S, .8, 20)
c = mix(np.ones((S, S, 3)) * (66, 47, 34), (92, 67, 48), ss(-1, 1.5, a)); c *= (1 + noise(S, S, .4, 60) * .12)[..., None]
leaves(c, h, 1500, 20, 44, BROWN[2:6], S)
for _ in range(70):  # twigs
    L, t = R.uniform(60, 240), R.uniform(1.2, 3.6); an = R.uniform(0, 6.3); x0, y0 = R.integers(0, S, 2); cur = R.uniform(-.4, .4); col = np.array([(96, 76, 60), (140, 118, 96), (64, 48, 38)][R.integers(3)], float)
    for s in np.arange(0, L, .8):
        an += cur * .8 / L * 2; x0 = x0 + math.cos(an) * .8; y0 = y0 + math.sin(an) * .8; m = int(t) + 2; yy, xx = np.mgrid[-m:m + 1, -m:m + 1]; k = np.clip(t - np.hypot(xx, yy) + .5, 0, 1); iy, ix = (int(y0) + yy) % S, (int(x0) + xx) % S
        c[iy, ix] = c[iy, ix] * (1 - k[..., None]) + col * (1.15 - .3 * (yy + xx)[..., None] / (t + 1) * .5) * k[..., None]; h[iy, ix] = np.maximum(h[iy, ix], k * t * 1.6)
leaves(c, h, 1500, 18, 50, BROWN, S)
c *= np.clip(1 + (h - blur(h, 7)) * .05, .5, 1.25)[..., None]; save("litter", c, blur(h, .6), .5)
# bark: furrows run up the trunk (image y)
W, H = 512, 1024
n1, n2, n3 = noise(W, H, 1.2, 3, 1, 7), noise(W, H, .8, 12, 1, 5), noise(W, H, 1.7, 1)
fur = np.exp(-np.abs(n1 + n2 * .35) * 3.2); h = -fur * 5 + n2 * .8 + noise(W, H, .4, 50) * .4
c = mix(np.ones((H, W, 3)) * (124, 108, 93), (92, 74, 60), ss(-.6, 1.2, n3)); c = mix(c, (158, 148, 132), ss(.7, 2, -n3 + n2 * .3) * .8); c = mix(c, (40, 30, 25), fur * .85)
c = mix(c, (88, 98, 58), ss(.9, 2.1, noise(W, H, 1.3, 2)) * .55); c *= (1 + n2 * .06)[..., None]; save("bark", c, blur(h, .7), .5)
# tree-fern trunk fibre
n1, n2 = noise(W, H, .7, 10, 1, 3), noise(W, H, 1.2, 4)
c = mix(np.ones((H, W, 3)) * (70, 48, 34), (24, 17, 14), ss(-.3, 1, n1)); c = mix(c, (112, 80, 52), ss(1, 2, -n1) * .7); save("fibre", c, n1 * 2 + n2, .5)
# rock
a, b, f = noise(S // 2, S // 2, 1.6, 2), noise(S // 2, S // 2, .9, 10), noise(S // 2, S // 2, .3, 60)
c = mix(np.ones((S // 2, S // 2, 3)) * (134, 126, 116), (92, 86, 80), ss(-.6, 1.2, a)); c = mix(c, (112, 114, 78), ss(.8, 1.9, b) * .5); c *= (1 + f * .07)[..., None]; save("rock", c, a * 2 + b * 1.6 + f * .6, .4)
# sawn planks (grain runs along image x)
g, k = noise(512, 512, 1.1, 5, 14, 1), noise(512, 512, 1.6, 1)
c = mix(np.ones((512, 512, 3)) * (170, 132, 90), (122, 88, 58), ss(-.5, 1.4, g)); c = mix(c, (146, 126, 104), ss(0, 1.5, k) * .6); save("wood", c, g * 1.4, .4)

# fern frond, stem at the bottom
W, H = 1024, 2048; im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im); FG = [(72, 92, 44), (58, 80, 38), (92, 106, 52), (104, 100, 54)]
N = 38
for i in range(N):
    t = i / (N - 1); y = H - 60 - t * (H - 120); L = 490 * min(1, .3 + t * 4) * (1 - t ** 2.4) + 14
    for s in (-1, 1):
        a = -math.pi / 2 + s * (1.28 - .35 * t); n = max(4, int(L / 17))
        for j in range(n):
            u = j / n; px = W / 2 + math.cos(a) * L * u; py = y + math.sin(a) * L * u + 26 * u * u
            for q in (-1, 1): leaf_poly(d, px, py, a + q * 1.05, (44 * (1 - u) + 13) * (.55 + .45 * (1 - t)), 8.5, g(FG))
        d.line([(W / 2, y), (W / 2 + math.cos(a) * L, y + math.sin(a) * L + 26)], fill=(92, 104, 48, 255), width=5)
d.line([(W / 2, H), (W / 2, 60)], fill=(112, 92, 52, 255), width=12); alpha_save(im, "frond", (512, 1024))
# leafy spray, stem at the bottom centre
W = 1536; im = Image.new("RGBA", (W, W), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
def twig(x, y, a, L, dep, back):
    n = int(L / 26); pts = [(x, y)]
    for i in range(n):
        a += R.uniform(-.13, .13); x += math.cos(a) * 26; y += math.sin(a) * 26; pts.append((x, y))
        if dep and i > 1 and R.random() < .42: twig(x, y, a + R.choice([-1, 1]) * R.uniform(.5, 1.05), L * R.uniform(.4, .62) * (1 - i / n * .5), dep - 1, back)
        if dep < 2 or i > n * .4:
            for _ in range(R.integers(0, 3)): leaf_poly(d, x, y, a + R.uniform(-1.35, 1.35), R.uniform(40, 78), R.uniform(7, 11), g([(46, 66, 34), (40, 58, 32)] if back else [(84, 98, 54), (68, 86, 46), (108, 116, 70), (60, 74, 42)]))
    d.line(pts, fill=(70, 56, 42, 255), width=3 + dep * 3)
for back in (True, False):
    for q in (-.42, 0, .42): twig(W / 2, W - 20, -math.pi / 2 + q + R.uniform(-.08, .08), 1010 - abs(q) * 420, 2, back)
alpha_save(im, "spray", (1024, 1024))
print("TEXTURES DONE")
