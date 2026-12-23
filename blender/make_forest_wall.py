"""Distant forest backdrop strip (tiles sideways). Uses public/tex/spray.png."""
import os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
T = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "tex")
R = np.random.default_rng(9); W, H = 2048, 1024
spray = Image.open(f"{T}/spray.png").convert("RGBA")
im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
def tint(s, k, haze):
    a = np.asarray(s).astype(float); a[..., :3] = a[..., :3] * k * (1 - haze) + np.array([138, 148, 128]) * haze
    return Image.fromarray(np.clip(a, 0, 255).astype("uint8"))
def paste(s, x, y):
    for o in (-W, 0, W):
        if -s.width < x + o < W: im.alpha_composite(s, (max(0, x + o), max(0, y)), (max(0, -(x + o)), max(0, -y)))
for layer, (n, haze, k) in enumerate([(70, .55, .8), (46, .32, .7), (26, .12, .6)]):
    d = ImageDraw.Draw(im)
    for _ in range(n):
        x, w, lean = R.uniform(0, W), R.uniform(5, 10) * (1 + layer * .7), R.normal(0, 26)
        c = np.array([104, 92, 80]) * R.uniform(.6, 1.15) * k * (1 - haze) + np.array([138, 148, 128]) * haze
        for o in (-W, 0, W):
            q = [(x + o - w / 2, H), (x + o + lean - w * .3, 0), (x + o + lean + w * .3, 0), (x + o + w / 2, H)]
            d.polygon(q, fill=tuple(int(v) for v in c) + (255,)); d.polygon([q[0], q[1], (x + o + lean - w * .08, 0), (x + o - w * .1, H)], fill=tuple(int(v * .72) for v in c) + (255,))
    small = [tint(spray.resize((s, s), Image.LANCZOS).rotate(r, expand=True), k * b, haze) for s in (130, 190, 260) for r in (-35, 15, 70, 180) for b in (.6, .95)]
    for _ in range(150): # canopy, then undergrowth
        s = small[R.integers(len(small))]; paste(s, int(R.uniform(0, W)), int(abs(R.normal(0, 150)) - 110))
    for _ in range(130):
        s = small[R.integers(len(small))]; paste(s, int(R.uniform(0, W)), int(H - s.height * .55 - abs(R.normal(0, 85 + 30 * (2 - layer)))))
a = np.asarray(im.filter(ImageFilter.GaussianBlur(.6))).copy()
# ragged crowns instead of a straight top edge
x = np.arange(W) / W * 2 * math.pi; line = sum(A * np.sin(k * x + p) for k, A, p in [(5, 34, 1), (11, 30, 2), (23, 26, 4), (47, 20, .5), (101, 12, 3), (211, 8, 5)]) + 135
yy = np.arange(H)[:, None] + R.normal(0, 7, (H, W)); a[..., 3] = np.where(yy < line[None, :], 0, a[..., 3])
bg = np.array([70, 80, 58]); m = a[..., 3:] / 255.
a[..., :3] = a[..., :3] * m + bg * (1 - m)
Image.fromarray(a).save(f"{T}/wall.png"); print("WALL DONE")
