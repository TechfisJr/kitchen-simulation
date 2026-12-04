"""Extract real finishes from the theme reference photos (assets/sample_assets/...).

Each asset is cut from a photo with a perspective (homography) rectification, evened
out for lighting, and written to public/assets/photo/:
  royal_carpet      navy botanical Axminster carpet with gold vines, flowers and birds
                    (03 Royal Indochine Gold, bedroom 01); tiles both ways; + nor.jpg
  pine_gold         gold-leaf pine mural behind the King bed (03, bedroom 01)
  pine_ink          ink-wash pine mural (01 Dark Oriental Zen, King bedroom 03)
  portoro           black marble with gold and white veining (01, suite bathroom 03); tiles
  landscape         Vietnamese limestone valley and rice fields, lacquer-oil (04, gallery)
  vase_*            unrolled vase glazes: Kutani peacock jar, Satsuma peony vase, verdigris bronze (04)
  grasscloth        cream woven grasscloth wall panel (03, bedroom 01); tiles; + nor.jpg
manifest.json records each asset's real size in metres (period of one tile).

Run: python scripts/extract-photo-assets.py
"""
import json
import os

import cv2
import numpy as np

HERE = os.path.dirname(__file__)
SRC = os.path.join(HERE, '..', 'assets', 'sample_assets', 'WhatsApp Unknown 2026-12-01 at 12.47.26 PM')
OUT = os.path.join(HERE, '..', 'public', 'assets', 'photo')
MAPS = os.path.join(HERE, '..', 'assets', 'sample_assets', 'MAP THẢM', 'MAP THẢM')


def load_map(name):
    """A pattern sheet from the MAP THẢM folder (cv2.imread cannot open non-ASCII paths on Windows)."""
    im = cv2.imdecode(np.fromfile(os.path.join(MAPS, name), np.uint8), cv2.IMREAD_COLOR)
    if im is None:
        raise FileNotFoundError(name)
    return im.astype(np.float32) / 255


def load(rel):
    im = cv2.imread(os.path.join(SRC, rel), cv2.IMREAD_COLOR)
    if im is None:
        raise FileNotFoundError(rel)
    return im.astype(np.float32) / 255


def warp(im, quad, size):
    """Map quad (TL, TR, BR, BL image points) onto a size=(w, h) rectangle."""
    w, h = size
    M = cv2.getPerspectiveTransform(np.float32(quad), np.float32([[0, 0], [w, 0], [w, h], [0, h]]))
    return cv2.warpPerspective(im, M, (w, h), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT)


def flatten(im, sigma):
    """Remove large-scale light falloff: divide by blurred luminance, keep the mean."""
    lum = im.mean(2)
    low = cv2.GaussianBlur(lum, (0, 0), sigma)
    return np.clip(im / np.maximum(low, 1e-3)[..., None] * lum.mean(), 0, 1)


def seamless(im, band=0.18):
    """Make a tile repeat: near each edge, cross-fade into the copy rolled by half,
    whose content is continuous across the original border."""
    h, w = im.shape[:2]
    out = im.copy()
    for axis, n in ((1, w), (0, h)):
        rolled = np.roll(out, n // 2, axis=axis)
        t = np.abs(np.arange(n) / (n - 1) - 0.5) * 2           # 0 at centre, 1 at edges
        m = np.clip((t - (1 - 2 * band)) / (2 * band), 0, 1)
        m = m * m * (3 - 2 * m)
        m = m[None, :, None] if axis == 1 else m[:, None, None]
        out = out * (1 - m) + rolled * m
    return out


def sharpen(im, amount=0.6, sigma=1.2):
    return np.clip(im + (im - cv2.GaussianBlur(im, (0, 0), sigma)) * amount, 0, 1)


def normal_from(im, strength):
    """Tangent-space normal map (OpenGL) from luminance treated as height."""
    hgt = cv2.GaussianBlur(im.mean(2).astype(np.float32), (0, 0), 1.0)
    # Central differences with wrap-around, so the normal map tiles like the colour map.
    gx = (np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)) * 2
    gy = (np.roll(hgt, -1, 0) - np.roll(hgt, 1, 0)) * 2
    n = np.dstack([-gx * strength, gy * strength, np.ones_like(hgt)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    rgb = (n * 0.5 + 0.5)[..., ::-1]                         # to BGR for cv2
    return rgb


def unwrap(im, cx, rows, size=(512, 512), arc=48):
    """Unroll the front of a turned vessel: rows = [(y, half_width), ...] down its silhouette.
    Each output column is an angle in [-arc, arc] degrees; x = cx + r * sin(angle). Shading across
    the curve is divided out so the skin can repeat around the full turn (mirrored)."""
    w, h = size
    ys = np.array([r[0] for r in rows], np.float32)
    hw = np.array([r[1] for r in rows], np.float32)
    v = np.linspace(ys[0], ys[-1], h, dtype=np.float32)
    r = np.interp(v, ys, hw).astype(np.float32)
    th = np.radians(np.linspace(-arc, arc, w, dtype=np.float32))
    mx = (cx + r[:, None] * np.sin(th)[None, :]).astype(np.float32)
    my = np.repeat(v[:, None], w, 1).astype(np.float32)
    out = cv2.remap(im, mx, my, cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT)
    col = cv2.GaussianBlur(out.mean(2).mean(0)[None, :], (0, 0), w / 10)[0]
    out = np.clip(out / col[None, :, None] * col.mean(), 0, 1)
    return out          # top row = rim (v = 1 once loaded with flipY)


def save(name, im, quality=90):
    os.makedirs(os.path.join(OUT, name.split('/')[0]), exist_ok=True)
    cv2.imwrite(os.path.join(OUT, name), np.clip(im * 255 + 0.5, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, quality])


def main():
    manifest = {}
    royal = '03_Theme_Royal_Indochine_Gold/01_King_Deluxe/Bedroom/royal_king_bedroom_01.jpeg'

    # Carpet: floor strip in front of the bed, rectified (top edge is farther, so it spreads wider).
    im = load(royal)
    W, H, k = 1336, 620, 0.22
    M = cv2.getPerspectiveTransform(np.float32([[0, 1245], [1336, 1245], [1336, 1600], [0, 1600]]),
                                    np.float32([[-k * W, 0], [(1 + k) * W, 0], [W, H], [0, H]]))
    rect = cv2.warpPerspective(im, M, (W, H), flags=cv2.INTER_LANCZOS4)[232:612, 0:1300]
    rect = flatten(rect, 90)
    tile = seamless(rect, 0.12)
    tile = sharpen(cv2.resize(tile, (2048, 600), interpolation=cv2.INTER_LANCZOS4), 0.5)
    save('royal_carpet/diff.jpg', tile)
    save('royal_carpet/nor.jpg', normal_from(tile, 6))
    manifest['royal_carpet'] = {'size': [1.3, 0.38], 'maps': ['diff', 'nor']}

    # Gold-leaf pine mural (the headboard crest hides its lower edge, so stop just above it).
    pine = warp(im, [[379, 546], [758, 598], [758, 742], [379, 740]], (400, 190))
    pine = sharpen(cv2.resize(pine, (1680, 800), interpolation=cv2.INTER_LANCZOS4), 0.7, 2)
    save('pine_gold/diff.jpg', pine, 92)
    manifest['pine_gold'] = {'size': [2.1, 1.0], 'maps': ['diff']}

    # Grasscloth: the MAP THẢM close-up (flat, even light, real slub scale), made to tile.
    gc = load_map('ca5a14710701a39933155c289118e2fb.jpg')
    gc = seamless(flatten(gc, 120), 0.1)
    gc = sharpen(cv2.resize(gc, (1024, 1462), interpolation=cv2.INTER_AREA), 0.3)
    save('grasscloth/diff.jpg', gc)
    save('grasscloth/nor.jpg', normal_from(gc, 12))
    manifest['grasscloth'] = {'size': [0.7, 1.0], 'maps': ['diff', 'nor']}

    # Ink-wash pine mural (Zen King bedroom); right side recedes, so its height is smaller.
    zen = load('01_Theme_Dark_Oriental_Zen/02_King_Deluxe/Bedroom/dark_king_bedroom_03.jpeg')
    ink = warp(zen, [[206, 533], [984, 572], [984, 838], [206, 848]], (2400, 900))
    ink = sharpen(flatten(ink, 300), 0.4, 2)
    save('pine_ink/diff.jpg', ink, 92)
    manifest['pine_ink'] = {'size': [2.67, 1.0], 'maps': ['diff']}

    # Portoro marble: left shower wall (receding to the right, so stretch it out).
    bath = load('01_Theme_Dark_Oriental_Zen/01_Corner_Suite/Bathroom/dark_suite_bathroom_03.jpeg')
    mb = warp(bath, [[0, 300], [330, 330], [330, 1180], [0, 1200]], (600, 900))
    mb = seamless(flatten(mb, 120), 0.1)
    mb = sharpen(cv2.resize(mb, (1024, 1536), interpolation=cv2.INTER_LANCZOS4), 0.4)
    save('portoro/diff.jpg', mb)
    manifest['portoro'] = {'size': [0.8, 1.2], 'maps': ['diff']}

    # Vietnamese limestone-valley painting (04 Heritage Gallery, feature artwork): canvas inside the frame.
    art = load('04_Real_References_Heritage_Gallery/Feature_Artwork/gallery_landscape_painting_01.jpg')
    ls = warp(art, [[82, 430], [2414, 272], [2360, 1588], [204, 1553]], (2400, 1320))
    ls = sharpen(flatten(ls, 500), 0.3, 1.5)
    save('landscape/diff.jpg', ls, 92)
    manifest['landscape'] = {'size': [2.0, 1.1], 'maps': ['diff']}

    # Vase skins (04 gallery, curio close-up): unrolled glaze for the turned ceramics on the display island.
    cur = load('04_Real_References_Heritage_Gallery/Display_Cabinets_Ceramics/gallery_curio_artifacts_closeup_03.jpg')
    skins = {
        'vase_kutani': (1350, [(1384, 92), (1410, 108), (1440, 116), (1480, 117), (1520, 106), (1550, 90), (1572, 72)]),
        'vase_satsuma': (990, [(1345, 30), (1370, 36), (1400, 44), (1440, 50), (1500, 50), (1560, 43), (1592, 36)]),
        'vase_bronze': (1120, [(900, 50), (940, 78), (980, 98), (1020, 104), (1050, 96), (1075, 72)]),
    }
    for name, (cx, rows) in skins.items():
        sk = sharpen(unwrap(cur, cx, rows), 0.4)
        save(name + '/diff.jpg', sk, 92)
        manifest[name] = {'size': [1, 1], 'maps': ['diff']}

    # Chinoiserie silk for the Indochine columns (MAP THẢM, hand-painted repeat on gold grasscloth):
    # lifted towards the pale gold of the heritage-suite columns, made to tile.
    silk = load_map('leg_429999798_f62c55c260ea479ea3bb67d6c873e229_master.jpg')
    silk = seamless(flatten(silk, 160), 0.1)
    lum = silk.mean(2, keepdims=True)
    silk = np.clip(silk * 0.72 + 0.28 * np.float32([0.62, 0.8, 0.9]) * (0.6 + lum), 0, 1)   # BGR pale gold
    silk = sharpen(cv2.resize(silk, (1220, 1600), interpolation=cv2.INTER_LANCZOS4), 0.5, 1.4)
    save('silk_chino/diff.jpg', silk, 92)
    save('silk_chino/nor.jpg', normal_from(silk, 3))
    manifest['silk_chino'] = {'size': [0.7, 0.92], 'maps': ['diff', 'nor']}

    # Navy-and-gold bird carpet (MAP THẢM): the rug face inside its own edge, made to tile for the Royal rugs.
    rug = load_map('Thảm hoa chim vàng trên nền chàm.png')[34:-34, 34:-34]
    rug = seamless(flatten(rug, 220), 0.12)
    rug = sharpen(cv2.resize(rug, (1366, 2048), interpolation=cv2.INTER_LANCZOS4), 0.35)
    save('rug_birds/diff.jpg', rug, 92)
    save('rug_birds/nor.jpg', normal_from(rug, 8))
    manifest['rug_birds'] = {'size': [1.6, 2.4], 'maps': ['diff', 'nor']}

    # Second rug: blue hand-knotted pile with raised gold branches (round rug at the round table).
    rb = load_map('1796105268090_1577407166341004338_3791953250818942537_ee0cdf06b58628289d9f0575dedbdd2b.jpg')
    rb = seamless(flatten(rb, 200), 0.12)
    rb = sharpen(cv2.resize(rb, (1108, 2000), interpolation=cv2.INTER_LANCZOS4), 0.3)
    save('rug_blue/diff.jpg', rb, 92)
    save('rug_blue/nor.jpg', normal_from(rb, 10))
    manifest['rug_blue'] = {'size': [1.1, 2.0], 'maps': ['diff', 'nor']}

    # Navy blossom cotton for the Indochine scatter cushions.
    fb = load_map('e02455568bcaab83f983d8daf5527d2f.jpg')
    fb = seamless(flatten(fb, 150), 0.1)
    save('fabric_blossom/diff.jpg', fb, 92)
    save('fabric_blossom/nor.jpg', normal_from(fb, 4))
    manifest['fabric_blossom'] = {'size': [0.36, 0.64], 'maps': ['diff', 'nor']}

    # Teal chinoiserie silk (same repeat as silk_chino on a teal ground) for the lounge feature panel.
    st = load_map('leg_429999594_cf667a5eb82144309a36d234b6ee3ab7_master.jpg')
    st = seamless(flatten(st, 160), 0.1)
    st = sharpen(cv2.resize(st, (1220, 1600), interpolation=cv2.INTER_LANCZOS4), 0.5, 1.4)
    save('silk_teal/diff.jpg', st, 92)
    save('silk_teal/nor.jpg', normal_from(st, 3))
    manifest['silk_teal'] = {'size': [0.7, 0.92], 'maps': ['diff', 'nor']}

    # Lumière: gold-ground pine painting (MAP THẢM), the landscape band through the trees and clouds.
    art = load_map('2d62c4343f69bcb4634863ed93629de4.jpg')[560:1460, :]
    art = sharpen(cv2.resize(art, (2160, 1800), interpolation=cv2.INTER_LANCZOS4), 0.25, 1.5)
    save('art_pine/diff.jpg', art, 92)
    manifest['art_pine'] = {'size': [1.2, 1.0], 'maps': ['diff']}

    # Mean linear albedo of each colour map: the runtime can retint a finish to an exact colour.
    for name, e in manifest.items():
        a = cv2.imread(os.path.join(OUT, name, 'diff.jpg'))[..., ::-1].astype(np.float32) / 255
        lin = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
        e['mean'] = [round(float(v), 4) for v in lin.reshape(-1, 3).mean(0)]
    # The runtime imports the manifest as a module (public/ files cannot be imported).
    for path in (os.path.join(OUT, 'manifest.json'), os.path.join(HERE, '..', 'src', 'data', 'photoManifest.json')):
        with open(path, 'w', encoding='utf-8') as fh:
            json.dump(manifest, fh, indent=1)
    with open(os.path.join(OUT, 'SOURCES.txt'), 'w', encoding='utf-8') as fh:
        fh.write('Cut and rectified from the project theme reference photos in assets/sample_assets/ '
                 'by scripts/extract-photo-assets.py.\n')
    print('ok', list(manifest))


if __name__ == '__main__':
    main()
