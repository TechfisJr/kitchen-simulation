"""Download CC0 natural-stone sets from ambientCG (https://ambientcg.com) into public/assets/stone/<id>/
and write src/data/stoneManifest.json. Unlike the Poly Haven sets these keep their full colour: the
stone itself (vein colour, onyx banding) is the design, so it is never retinted.

Each set: diff.jpg (sRGB colour), nor.jpg (OpenGL normal), rough.jpg. `size` is the metres one
repeat covers on a wall or floor, chosen so the veining reads at slab scale.

Run: python scripts/fetch-stone-textures.py [ids...]   (ids: only download these sets; the manifest keeps all)
"""
import io
import sys
import json
import os
import urllib.request
import zipfile

from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets', 'stone')
UA = {'User-Agent': 'kitchen-sim-texture-fetch'}

# id -> (repeat size in metres, what it is used for)
SETS = {
    'Marble012': (1.6, 'Calacatta-type white marble with grey veins: table and counter tops, lobby floor'),
    'Onyx013': (1.4, 'black onyx with gold and white banding: column cladding'),
    'Onyx007': (1.2, 'honey onyx: the backlit bar front'),
    'Marble016': (1.8, 'Nero Marquina-type black marble with white veins: Truc theme floor and tops'),
}
MAPS = {'Color': 'diff', 'NormalGL': 'nor', 'Roughness': 'rough'}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r:
        return r.read()


def main():
    os.makedirs(ROOT, exist_ok=True)
    manifest = {}
    only = set(sys.argv[1:])
    for sid, (size, note) in SETS.items():
        if only and sid not in only:
            manifest[sid] = {'size': [size, size], 'note': note}
            continue
        z = zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={sid}_2K-JPG.zip')))
        out = os.path.join(ROOT, sid)
        os.makedirs(out, exist_ok=True)
        for name in z.namelist():
            for key, short in MAPS.items():
                if name.endswith(f'_{key}.jpg'):
                    im = Image.open(io.BytesIO(z.read(name)))
                    im.convert('RGB').save(os.path.join(out, short + '.jpg'), quality=90)
        manifest[sid] = {'size': [size, size], 'note': note}
        print('ok', sid)
    with open(os.path.join(os.path.dirname(__file__), '..', 'src', 'data', 'stoneManifest.json'), 'w', encoding='utf-8') as fh:
        json.dump(manifest, fh, indent=1)
    with open(os.path.join(ROOT, 'CREDITS.txt'), 'w', encoding='utf-8') as fh:
        fh.write('Stone textures from ambientCG (https://ambientcg.com), licensed CC0.\n')
        for sid in manifest:
            fh.write(f'{sid}: https://ambientcg.com/view?id={sid}\n')


if __name__ == '__main__':
    main()
