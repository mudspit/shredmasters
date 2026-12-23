"""Draws the splash poster's art into public/splash. Usage: python tools/splash_art.py rider.png
rider.png is a transparent render of the game's own rider and bike."""
import sys, math, random
from PIL import Image, ImageFilter
out = 'public/splash/'
INK = (8, 28, 34)

# rider: crop, ink outline, then a cream sticker edge
im = Image.open(sys.argv[1]).convert('RGBA'); im = im.crop(im.getchannel('A').point(lambda a: 255 if a > 20 else 0).getbbox())
k = 1100 / max(im.size); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
pad = 26; big = Image.new('RGBA', (im.width + pad * 2, im.height + pad * 2)); big.paste(im, (pad, pad)); a = big.getchannel('A')
def grow(r): return a.filter(ImageFilter.GaussianBlur(r / 2)).point(lambda v: max(0, min(255, int((v - 14) * 9))))
res = Image.new('RGBA', big.size, (0, 0, 0, 0))
for r, c in ((17, (250, 242, 220)), (7, INK)):
    res.alpha_composite(Image.merge('RGBA', [*Image.new('RGB', big.size, c).split(), grow(r)]))
res.alpha_composite(big); res.save(out + 'rider.webp', quality=88, method=6); print('rider', res.size)

R = random.Random(11)
f = lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')
def save(name, w, h, body, extra='', x0=0): open(out + name, 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0} 0 {w} {h}" {extra}>{body}</svg>')

# sun: a chainring, with halftone deepening towards the horizon
T = 36; pts = []
for i in range(T):
    for o, r in ((-.32, 462), (-.13, 496), (.13, 496), (.32, 462)): t = (i + o) / T * math.tau; pts.append(f'{f(500 + r * math.cos(t))} {f(500 + r * math.sin(t))}')
save('ring.svg', 1000, 1000, f'<path fill="#ffc53a" d="M{"L".join(pts)}z"/>')
dots = ''; row = 0; y = 420
while y < 935:
    for c in range(-24, 25):
        x = 500 + (c + (row % 2) / 2) * 22; q = min(1, (y - 420) / 430)
        if math.hypot(x - 500, y - 500) < 438: dots += f'M{f(x - 13.5 * q ** .8)} {f(y)}a{f(13.5 * q ** .8)} {f(13.5 * q ** .8)} 0 1 0 {f(27 * q ** .8)} 0a{f(13.5 * q ** .8)} {f(13.5 * q ** .8)} 0 1 0 {f(-27 * q ** .8)} 0'
    y += 19; row += 1
save('sun.svg', 1000, 1000, f'<circle cx="500" cy="500" r="448" fill="#ffd75e"/><path fill="#ff8a2b" d="{dots}"/>')

# hills
W, H = 2400, 760
def ridge(base, amp, seed, step=60):
    p = [R.uniform(0, 6.28) for _ in range(4)]
    return lambda x: base + amp * (math.sin(x / 410 + p[0]) * .55 + math.sin(x / 187 + p[1]) * .3 + math.sin(x / 83 + p[2]) * .15)
def pines(top, col, lo, hi, gap):
    d = f'M0 {H}V{f(top(0))}'; x = 0
    while x < W:
        x += R.uniform(*gap); h = R.uniform(lo, hi); w = h * R.uniform(.17, .23); y = top(x) + 6; n = 4
        d += f'L{f(x - w)} {f(y)}'
        for s in (-1, 1):
            for i in range(n):
                j = i if s < 0 else n - 1 - i; t0, t1 = j / n, (j + 1) / n; a_, b_ = w * (1 - t0) , w * (1 - t1) * .55
                seg = [(x + s * a_, y - h * t0 * .96 - h * .06), (x + s * b_, y - h * t1 * .96 - h * .06 + h * .05)]
                for px, py in (seg if s < 0 else seg[::-1]): d += f'L{f(px)} {f(py)}'
            if s < 0: d += f'L{f(x)} {f(y - h * 1.06)}'
        d += f'L{f(x + w)} {f(y)}'
    return f'<path fill="{col}" d="{d}L{W} {H}z"/>'
g = ''
peaks = [(-60, 330), (190, 170), (430, 300), (640, 120), (900, 290), (1130, 190), (1380, 330), (1640, 150), (1860, 270), (2090, 90), (2330, 260), (2520, 200)]
g += '<path fill="#1f8fa1" d="M-200 760' + ''.join(f'L{x} {y}L{x + 125 + R.randint(-20, 20)} {y + 175 + R.randint(-20, 30)}' for x, y in peaks) + 'L2600 760z"/>'
for x, y in peaks: # shaded face and snow
    if y > 280: continue
    g += f'<path fill="#177888" d="M{x} {y}L{x + 125} {y + 175}L{x + 210} {y + 420}L{x - 30} {y + 420}L{x + 24} {y + 210}L{x - 12} {y + 110}z"/>'
    g += f'<path fill="#fbf2dc" d="M{x} {y}L{x + 72} {y + 98}L{x + 44} {y + 84}L{x + 28} {y + 122}L{x + 2} {y + 82}L{x - 26} {y + 128}L{x - 40} {y + 86}L{x - 74} {y + 108}z"/><path fill="#b9dcd6" d="M{x} {y}L{x + 72} {y + 98}L{x + 44} {y + 84}L{x + 28} {y + 122}L{x + 2} {y + 82}L{x + 10} {y + 50}z"/>'
g += pines(ridge(470, 46, 1), '#0f6474', 38, 74, (13, 30)) + pines(ridge(560, 50, 2), '#0a4854', 66, 124, (24, 58)) + pines(ridge(668, 34, 3), '#062a32', 90, 190, (44, 130))
save('hills.svg', W, H, g, 'preserveAspectRatio="xMidYMax slice"')

# dirt thrown off the back wheel, along an arc that ends at the tyre (top right)
g = ''
def blob(x, y, r, col):
    n = 9; p = [(x + math.cos(i / n * math.tau) * r * R.uniform(.72, 1.12), y + math.sin(i / n * math.tau) * r * R.uniform(.72, 1.12)) for i in range(n)]
    return f'<path fill="{col}" d="M{"L".join(f(a) + " " + f(b) for a, b in p)}z"/>'
arc = lambda t: (900 * t, 560 - 520 * t ** 1.7)
for col, spread, size, dy in (('#a9561d', 62, 104, 34), ('#d9823a', 56, 82, 4), ('#f3ad5c', 48, 50, -26)):
    for i in range(34):
        t = i / 33; x, y = arc(t); s = (1 - t) ** 1.1 * .95 + .1; g += blob(x + R.uniform(-1, 1) * spread * s, y + dy * s + R.uniform(-1, 1) * spread * s, size * s, col)
for i in range(70):
    t = R.random() ** .8; x, y = arc(t); s = R.uniform(3, 15); g += blob(x + R.uniform(-70, 60), y - R.uniform(-90, 150) * (1.1 - t * .5), s, R.choice(['#5a2c12', '#7a3f1a', '#c9702a']))
save('dirt.svg', 1120, 800, g, x0=-160)
