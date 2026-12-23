"""Shared texture helpers. Needs numpy + Pillow."""
import os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "tex"); os.makedirs(OUT, exist_ok=True)
R = np.random.default_rng(4)

def noise(w, h, beta, lo=0, sx=1, sy=1, seed=None):
    r = np.random.default_rng(seed) if seed is not None else R
    f = np.fft.fft2(r.standard_normal((h, w)))
    fy, fx = np.meshgrid(np.fft.fftfreq(h) * h * sy, np.fft.fftfreq(w) * w * sx, indexing="ij")
    k = np.hypot(fx, fy); k[0, 0] = 1
    a = k ** -beta; a[k < lo] = 0; a[0, 0] = 0
    n = np.fft.ifft2(f * a).real
    return n / n.std()
def blur(a, r):
    h, w = a.shape; fy, fx = np.meshgrid(np.fft.fftfreq(h), np.fft.fftfreq(w), indexing="ij")
    return np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (math.pi * r) ** 2 * (fx * fx + fy * fy))).real
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (np.asarray(b, float) - a) * t[..., None]
def save(name, c, h, k):
    Image.fromarray(np.clip(c, 0, 255).astype("uint8")).save(f"{OUT}/{name}.jpg", quality=90)
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    z = 1 / np.sqrt(dx * dx + dy * dy + 1)
    Image.fromarray(np.stack([(-dx * z * .5 + .5) * 255, (dy * z * .5 + .5) * 255, (z * .5 + .5) * 255], -1).astype("uint8")).save(f"{OUT}/{name}_n.jpg", quality=92)

def leaves(c, h, n, lo, hi, cols, S):
    for i in range(n):
        L = R.uniform(lo, hi); W = L * R.uniform(.13, .24); a = R.uniform(0, 2 * math.pi); m = int(L * .62) + 4
        cx, cy = R.integers(0, S, 2); yy, xx = np.mgrid[-m:m + 1, -m:m + 1]
        def mask(ox, oy):
            x, y = xx - ox, yy - oy; u = (x * math.cos(a) + y * math.sin(a)) / (L / 2); v = -x * math.sin(a) + y * math.cos(a) - bend * (u * u) * W
            w = W * np.clip(1 - np.abs(u) ** 2.2, 0, 1) * (1 - .25 * u); return u, v, np.clip(w - np.abs(v) + .5, 0, 1) * (np.abs(u) < 1)
        bend = R.uniform(-1.4, 1.4)
        iy, ix = (cy + yy) % S, (cx + xx) % S
        _, _, sh = mask(3, 4); c[iy, ix] *= 1 - .5 * sh[..., None]
        u, v, k = mask(0, 0)
        col = np.array(cols[R.integers(len(cols))], float) * R.uniform(.72, 1.2)
        shade = 1 + (v / W) * R.uniform(-.35, .35) + u * R.uniform(-.15, .15) - .2 * (np.abs(v) < .8) + R.standard_normal(v.shape) * .04
        c[iy, ix] = c[iy, ix] * (1 - k[..., None]) + col * shade[..., None] * k[..., None]
        h[iy, ix] = np.where(k > .5, h[iy, ix] * .5 + 2.2 + (v / W) ** 2 * 1.4, h[iy, ix])

def pebbles(c, h, n, lo, hi, S):
    for _ in range(n):
        r = lo + (hi - lo) * R.random() ** 3; m = int(r * 1.5) + 4; cx, cy = R.integers(0, S, 2); yy, xx = np.mgrid[-m:m + 1, -m:m + 1]
        a, q = R.uniform(0, 6.3), R.uniform(.6, .95); th = np.arctan2(yy, xx)
        rr = r * (1 + .12 * np.sin(3 * th + a) + .07 * np.sin(5 * th + 2 * a))
        d = np.hypot(xx * math.cos(a) + yy * math.sin(a), (-xx * math.sin(a) + yy * math.cos(a)) / q) / rr
        iy, ix = (cy + yy) % S, (cx + xx) % S; k = np.clip((1 - d) * r * .8, 0, 1); ring = np.exp(-((d - 1.12) / .16) ** 2)
        c[iy, ix] *= (1 - .32 * ring)[..., None]
        g = np.array([[150, 135, 118], [122, 112, 102], [172, 148, 118], [104, 88, 74]][R.integers(4)], float) * R.uniform(.8, 1.12)
        c[iy, ix] = c[iy, ix] * (1 - k[..., None]) + (g * (1.06 - .25 * d[..., None])) * k[..., None]
        h[iy, ix] += np.sqrt(np.clip(1 - d * d, 0, 1)) * r * .42

def alpha_save(im, name, size):
    im = im.resize(size, Image.LANCZOS); arr = np.asarray(im).astype(float); al = arr[..., 3:]; pre = arr[..., :3] * al / 255
    acc, wt = pre.copy(), al / 255  # bleed leaf colour outwards so edges never go dark
    for r in (2, 6, 20, 60):
        for ch in range(3): acc[..., ch] += blur(pre[..., ch], r) * .02
        wt = wt + blur(al[..., 0] / 255, r)[..., None] * .02
    rgb = np.clip(acc / np.maximum(wt, 1e-4), 0, 255); Image.fromarray(np.concatenate([rgb, al], -1).astype("uint8")).save(f"{OUT}/{name}.png")

def leaf_poly(d, x, y, a, L, w, col):
    ca, sa = math.cos(a), math.sin(a); up, dn = [], []
    for i in range(9):
        t = i / 8; q = w * math.sin(math.pi * t ** .8) ; up.append((x + ca * L * t - sa * q, y + sa * L * t + ca * q)); dn.append((x + ca * L * t + sa * q, y + sa * L * t - ca * q))
    mid = [(x + ca * L * i / 8, y + sa * L * i / 8) for i in range(9)]
    d.polygon(up + mid[::-1], fill=col + (255,)); d.polygon(dn + mid[::-1], fill=tuple(int(v * .82) for v in col) + (255,))
def g(cols, lo=.75, hi=1.2): k = R.uniform(lo, hi); return tuple(int(min(255, v * k)) for v in cols[R.integers(len(cols))])
