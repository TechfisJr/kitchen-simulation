"""Download CC0 PBR texture sets from Poly Haven into public/assets/pbr/<id>/ and write
public/assets/pbr/manifest.json with each set's real-world size (metres) and mean albedo.

The runtime (src/world/pbr.ts) tints each photo texture towards a theme colour by
multiplying with colour / mean, so grain and relief stay photographic while every
theme keeps its own palette.  Also generates the brushed stainless steel set, which
Poly Haven does not offer.

Run: python scripts/fetch-pbr-textures.py
"""
import io
import json
import os
import urllib.request

import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets', 'pbr')
API = 'https://api.polyhaven.com'
UA = {'User-Agent': 'kitchen-sim-texture-fetch'}

# id -> resolution. Floors and large surfaces at 2k, small furniture at 1k.
SETS = {
    'american_walnut_veneer': '1k',   # joinery and furniture timber
    'ash_veneer': '1k',               # pale timber
    'black_oak_veneer': '1k',         # dark plinths, pedestals
    'oak_wood_planks': '2k',          # timber floors (tinted oak / walnut)
    'anti_skid_tiles': '2k',          # kitchen floor
    'interior_tiles': '1k',           # washroom floor
    'terrazzo_tiles': '2k',           # terrazzo floor
    'velour_velvet': '1k',            # sofas, booths
    'rough_linen': '1k',              # linen upholstery
    'poly_wool_herringbone': '1k',    # cushions
    'marble_01': '2k',                # stone tops, cladding
    'beige_wall_001': '1k',           # plaster walls and ceilings
    'leather_white': '1k',            # chair seats, bar stools
    'herringbone_parquet': '2k',      # Lumière dining floor
    'wool_boucle': '1k',              # Lumière lounge upholstery
    'brown_leather': '1k',            # Lumière cognac leather chairs
    'painted_concrete_02': '2k',      # basement: sealed / epoxy-painted concrete floor
    'long_white_tiles': '1k',         # basement prep kitchen: white subway tile walls
}
MAPS = {'Diffuse': 'diff', 'nor_gl': 'nor', 'Rough': 'rough'}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
        return r.read()


def mean_linear(img):
    a = np.asarray(img.convert('RGB'), np.float32) / 255
    lin = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
    return [round(float(v), 4) for v in lin.reshape(-1, 3).mean(0)]


def to_gray_detail(path):
    """Replace diff.jpg with a grey detail map (diffg.jpg); returns its mean linear value."""
    a = np.asarray(Image.open(path).convert('RGB'), np.float32) / 255
    lin = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
    y = lin @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    srgb = np.where(y <= 0.0031308, y * 12.92, 1.055 * np.power(y, 1 / 2.4) - 0.055)
    Image.fromarray((np.clip(srgb, 0, 1) * 255 + 0.5).astype(np.uint8), 'L').save(path.replace('diff.jpg', 'diffg.jpg'), quality=92)
    os.remove(path)
    return round(float(y.mean()), 4)


def brushed_steel(n=1024):
    """Tileable brushed stainless: long streaks along u (normal + roughness)."""
    rng = np.random.default_rng(7)
    f = np.fft.fftfreq(n)
    fy, fx = np.meshgrid(f, np.fft.rfftfreq(n), indexing='ij')
    # Strongly anisotropic spectrum: fine in v, very long in u.
    amp = 1 / (1e-3 + np.sqrt((fx * n / 40) ** 2 + (fy * n) ** 2)) ** 1.2
    amp[0, 0] = 0
    spec = (rng.standard_normal(amp.shape) + 1j * rng.standard_normal(amp.shape)) * amp
    h = np.fft.irfft2(spec, s=(n, n))
    h = (h - h.mean()) / h.std()
    gy, gx = np.gradient(h)
    k = 0.35
    nx, ny, nz = -gx * k, -gy * k, np.ones_like(h)
    l = np.sqrt(nx * nx + ny * ny + nz * nz)
    nor = np.stack([nx / l, ny / l, nz / l], -1) * 0.5 + 0.5
    rough = np.clip(0.3 + 0.06 * h, 0.15, 0.5)
    rough = np.repeat(rough[..., None], 3, -1)
    out = os.path.join(ROOT, 'brushed_steel')
    os.makedirs(out, exist_ok=True)
    Image.fromarray((nor * 255).astype(np.uint8)).save(os.path.join(out, 'nor.jpg'), quality=94)
    Image.fromarray((rough * 255).astype(np.uint8)).save(os.path.join(out, 'rough.jpg'), quality=94)
    return {'size': [0.5, 0.5], 'mean': [1, 1, 1], 'maps': ['nor', 'rough'], 'author': 'procedural (this repo)'}


def main():
    """python scripts/fetch-pbr-textures.py [id ...]  (ids: fetch only those, keep the rest of the manifest)"""
    import sys
    os.makedirs(ROOT, exist_ok=True)
    only = sys.argv[1:]
    path = os.path.join(ROOT, 'manifest.json')
    manifest = json.load(open(path, encoding='utf-8')) if only and os.path.exists(path) else {}
    for tid, res in SETS.items():
        if only and tid not in only:
            continue
        info = json.loads(get(f'{API}/info/{tid}'))
        files = json.loads(get(f'{API}/files/{tid}'))
        out = os.path.join(ROOT, tid)
        os.makedirs(out, exist_ok=True)
        entry = {'size': [d / 1000 for d in info.get('dimensions', [1000, 1000])],
                 'author': ', '.join(info.get('authors', {}).keys()), 'maps': []}
        for key, short in MAPS.items():
            data = get(files[key][res]['jpg']['url'])
            path = os.path.join(out, short + '.jpg')
            with open(path, 'wb') as fh:
                fh.write(data)
            entry['maps'].append(short)
            if short == 'diff':
                entry['mean'] = mean_linear(Image.open(io.BytesIO(data)))
                entry['gray'] = to_gray_detail(path)
                entry['maps'][-1] = 'diffg'
        manifest[tid] = entry
        print('ok', tid, res, entry['size'], entry['mean'])
    if not only or 'brushed_steel' in only:
        manifest['brushed_steel'] = brushed_steel()
    for tid, e in manifest.items():
        r = np.asarray(Image.open(os.path.join(ROOT, tid, 'rough.jpg')).convert('L'), np.float32) / 255
        e['roughMean'] = round(float(r.mean()), 4)
    # The runtime imports the manifest as a module (public/ files cannot be imported).
    with open(os.path.join(os.path.dirname(__file__), '..', 'src', 'data', 'pbrManifest.json'), 'w', encoding='utf-8') as fh:
        json.dump(manifest, fh, indent=1)
    with open(os.path.join(ROOT, 'manifest.json'), 'w', encoding='utf-8') as fh:
        json.dump(manifest, fh, indent=1)
    with open(os.path.join(ROOT, 'CREDITS.txt'), 'w', encoding='utf-8') as fh:
        fh.write('PBR textures from Poly Haven (https://polyhaven.com), licensed CC0.\n')
        for tid, e in manifest.items():
            fh.write(f'{tid}: {e["author"]}\n')


if __name__ == '__main__':
    main()
