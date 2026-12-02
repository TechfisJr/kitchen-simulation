"""Procedural, seamlessly tiling textures for the sculpture demo (sculpture.html).

Outputs to public/assets/sculpture/:
  marble-white-{color,orm}.jpg  white Calacatta-like marble, grey veins, gold kintsugi cracks
  marble-dark-{color,orm}.jpg   black/brown marble with gold veins (plinth)
  floor-{color,orm}.jpg         pale polished grey marble (floor)
  plaster-color.jpg             warm limewash wall
ORM packs R=occlusion (1), G=roughness, B=metalness, as three.js expects.
Every field is built on a torus (FFT noise, wrapped distances) so it tiles in both directions.
Run: python scripts/build-sculpture-textures.py
"""
import os
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets', 'sculpture')
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(1492)


def fbm(n, beta, lo=1.0):
    """Tileable fractal noise: white noise shaped by a 1/f^beta spectrum. Zero mean, unit std."""
    f = np.fft.fftfreq(n)[:, None] ** 2 + np.fft.rfftfreq(n)[None, :] ** 2
    f = np.sqrt(f) * n
    amp = np.where(f < lo, 0, 1 / np.maximum(f, lo) ** (beta / 2))
    spec = (rng.standard_normal(f.shape) + 1j * rng.standard_normal(f.shape)) * amp
    x = np.fft.irfft2(spec, s=(n, n)).astype(np.float32)
    return (x - x.mean()) / (x.std() + 1e-8)


def sample(field, u, v):
    """Bilinear lookup with wrap; u, v in texture units [0,1)."""
    n = field.shape[0]
    x = (u % 1.0) * n
    y = (v % 1.0) * n
    x0 = np.floor(x).astype(np.int32)
    y0 = np.floor(y).astype(np.int32)
    fx = x - x0
    fy = y - y0
    x0 %= n
    y0 %= n
    x1 = (x0 + 1) % n
    y1 = (y0 + 1) % n
    a = field[y0, x0] * (1 - fx) + field[y0, x1] * fx
    b = field[y1, x0] * (1 - fx) + field[y1, x1] * fx
    return a * (1 - fy) + b * fy


def voronoi_edge(u, v, count):
    """F2 - F1 on the unit torus (0 on cell borders)."""
    pts = rng.random((count, 2)).astype(np.float32)
    f1 = np.full(u.shape, 9, np.float32)
    f2 = np.full(u.shape, 9, np.float32)
    for px, py in pts:
        dx = np.abs(u - px)
        dx = np.minimum(dx, 1 - dx)
        dy = np.abs(v - py)
        dy = np.minimum(dy, 1 - dy)
        d = np.sqrt(dx * dx + dy * dy)
        f2 = np.where(d < f1, f1, np.minimum(f2, d))
        f1 = np.minimum(f1, d)
    return f2 - f1


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def ridged(field, sharp):
    return np.power(np.clip(1 - np.abs(field), 0, 1), sharp)


def mix(a, b, t):
    return a * (1 - t[..., None]) + np.asarray(b, np.float32) * t[..., None]


def save(name, rgb):
    img = Image.fromarray((np.clip(rgb, 0, 1) * 255 + 0.5).astype(np.uint8))
    img.save(os.path.join(OUT, name), quality=93, subsampling=0)
    print('wrote', name)


def grid(n):
    c = (np.arange(n, dtype=np.float32) + 0.5) / n
    return np.meshgrid(c, c)


def marble_white(n=2048):
    u, v = grid(n)
    wu = u + 0.04 * fbm(n, 4.0) + 0.004 * fbm(n, 3.0)
    wv = v + 0.04 * fbm(n, 4.0) + 0.004 * fbm(n, 3.0)
    # Cracks: warped Voronoi borders, gated to patches, varying width, partly broken.
    edge = voronoi_edge(wu % 1, wv % 1, 70)
    width = 0.0016 + 0.0016 * smooth(-1, 1.5, fbm(n, 2.6))
    gate = smooth(-0.35, 0.25, fbm(n, 3.4)) * smooth(-0.9, -0.2, fbm(n, 2.4))
    crack = smooth(width, width * 0.25, edge) * gate
    halo = smooth(width * 5, width, edge) * gate
    # Long flowing grey veins (ridged, warped noise) plus a faint second network.
    veinA = ridged(0.5 * fbm(n, 4.2) + 0.5 * sample(fbm(n, 4.0), wu, wv), 60)
    veinB = ridged(sample(fbm(n, 3.8), wu * 1.0, wv), 140) * 0.55
    veins = np.clip(veinA * 0.85 + veinB, 0, 1) * smooth(-1.2, 0.6, fbm(n, 3.8))
    gold_vein = smooth(0.55, 0.85, veinA) * smooth(0.6, 1.2, fbm(n, 3.8))  # a few veins turn to gold
    cloud = smooth(-2, 2, fbm(n, 3.6))
    base = mix(np.full((n, n, 3), [0.95, 0.945, 0.935], np.float32), [0.86, 0.86, 0.865], cloud * 0.45)
    col = mix(base, [0.48, 0.48, 0.51], veins * 0.8)
    col = mix(col, [0.62, 0.62, 0.64], halo * 0.4)
    gold = np.clip(crack + gold_vein, 0, 1)
    col = mix(col, [0.88, 0.66, 0.27], gold)
    rough = 0.07 + 0.04 * cloud + 0.08 * gold
    orm = np.stack([np.ones_like(rough), rough, gold], -1)
    save('marble-white-color.jpg', col)
    save('marble-white-orm.jpg', orm)


def marble_dark(n=2048):
    u, v = grid(n)
    wu = u + 0.05 * fbm(n, 4.0) + 0.004 * fbm(n, 3.0)
    wv = v + 0.05 * fbm(n, 4.0) + 0.004 * fbm(n, 3.0)
    edge = voronoi_edge(wu % 1, wv % 1, 34)
    width = 0.0012 + 0.002 * smooth(-1, 1.5, fbm(n, 2.6))
    gate = smooth(-0.1, 0.5, fbm(n, 3.2))
    crack = smooth(width, width * 0.3, edge) * gate
    lightning = smooth(0.6, 0.9, ridged(sample(fbm(n, 4.0), wu, wv), 90)) * smooth(0.0, 0.8, fbm(n, 3.6))
    gold = np.clip(crack + lightning * 0.95, 0, 1)
    cloud = smooth(-2, 2, fbm(n, 3.4))
    mott = smooth(-2.5, 2.5, fbm(n, 2.2))
    base = mix(np.full((n, n, 3), [0.05, 0.045, 0.042], np.float32), [0.22, 0.18, 0.14], cloud * 0.6 + mott * 0.2)
    grey = ridged(sample(fbm(n, 3.8), wu, wv), 70)
    col = mix(base, [0.42, 0.4, 0.38], grey * 0.5)
    col = mix(col, [0.86, 0.63, 0.24], gold)
    rough = 0.06 + 0.04 * mott + 0.1 * gold
    save('marble-dark-color.jpg', col)
    save('marble-dark-orm.jpg', np.stack([np.ones_like(rough), rough, gold], -1))


def floor(n=2048):
    u, v = grid(n)
    wu, wv = u + 0.06 * fbm(n, 4.0), v + 0.06 * fbm(n, 4.0)
    veins = ridged(sample(fbm(n, 4.0), wu, wv), 40) * 0.7 + ridged(fbm(n, 3.6), 90) * 0.3
    cloud = smooth(-2, 2, fbm(n, 3.5))
    base = mix(np.full((n, n, 3), [0.74, 0.735, 0.73], np.float32), [0.64, 0.635, 0.64], cloud * 0.6)
    col = mix(base, [0.5, 0.5, 0.52], np.clip(veins, 0, 1) * 0.55)
    rough = 0.05 + 0.05 * smooth(-1.5, 1.5, fbm(n, 2.0))
    save('floor-color.jpg', col)
    save('floor-orm.jpg', np.stack([np.ones_like(rough), rough, np.zeros_like(rough)], -1))


def plaster(n=1024):
    low = smooth(-2.5, 2.5, fbm(n, 3.6))
    mid = smooth(-3, 3, fbm(n, 2.2))
    col = mix(np.full((n, n, 3), [0.83, 0.78, 0.72], np.float32), [0.9, 0.86, 0.8], low * 0.7 + mid * 0.15)
    save('plaster-color.jpg', col)


if __name__ == '__main__':
    marble_white()
    marble_dark()
    floor()
    plaster()
