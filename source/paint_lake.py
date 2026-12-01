"""Paint the Sayram Lake base map from the project's shoreline and Terrarium tiles.

Requires NumPy, Pillow and SciPy. Use the same DEM cache as prepare_atlas.py.
"""

import argparse
from math import radians
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter

from prepare_atlas import SOURCE, load_json, mercator, read_elevation


def rgb(hexadecimal):
    return np.array(tuple(bytes.fromhex(hexadecimal)), dtype=np.float32)


def blend(base, tint, amount):
    return base + (tint - base) * amount[..., None]


def ease(value, low, high):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def noise(rng, short_side, size):
    width, height = size
    rows = rng.normal(size=(short_side, round(short_side * width / height))).astype(np.float32)
    return np.asarray(Image.fromarray(rows).resize(size, Image.Resampling.BICUBIC))


def shoreline_mask(outline, size):
    width, height = size
    mask = np.zeros((height, width), dtype=bool)
    for polygon in outline:
        for ring in polygon:
            layer = Image.new('1', size)
            ImageDraw.Draw(layer).polygon([(x * width, y * height) for x, y in ring], fill=1)
            mask ^= np.asarray(layer)
    return mask


def paint_land(elevation, wash, tooth):
    fine = gaussian_filter(elevation, 1.35)
    mid = gaussian_filter(elevation, 4.7)
    broad = gaussian_filter(elevation, 17)
    south, east = np.gradient(.63 * fine + .29 * mid + .08 * broad)
    slope = np.hypot(east, south)
    ridges = np.clip((fine - broad) / 16, -1, 1)

    # Low meadows, darker slopes and exposed rock use the guide's sage and slate inks.
    levels = [2060, 2185, 2390, 2650, 2910, 3200, 3530, 3970]
    colors = np.array([rgb(c) for c in (
        'e0d9b0', 'cacfaa', 'b6c39a', 'a0b08d', '9dad95', 'adb7ab', 'c8c8bd', 'e1dbcc',
    )])
    base = np.stack([np.interp(mid, levels, channel) for channel in colors.T], axis=-1)
    exposed = ease(fine, 2340, 2960) * ease(slope, 4.6, 13)
    base = blend(base, rgb('c6bda8'), .4 * exposed)

    # Light falls from the north-west, with a softer second tint in the valleys.
    light = np.tanh((.73 * east + .68 * south) / 5.9)
    shadows = np.clip(-.72 * light - .23 * ridges, 0, 1)
    highlights = np.clip(.68 * light + .18 * ridges, 0, 1)
    base = blend(base, rgb('4c6765'), shadows * (.43 + exposed * .17))
    base = blend(base, rgb('f5e9cf'), highlights * .51)
    return base + (5.2 * wash + 2.4 * tooth)[..., None]


def paint_water(mask, wash, tooth):
    height, width = mask.shape
    y, x = np.ogrid[:height, :width]
    x, y = x / width, y / height
    along_basin = ease(.4 * x + .60 * y + .023 * wash, .19, .79)
    open_water = blend(rgb('43849b'), rgb('285774'), along_basin)

    # The narrow shore tint is illustrative. It uses the shoreline distance, never a depth scale.
    distance = distance_transform_edt(mask) / height
    rim = .012 + .004 * np.sin((x + y) * 17) + .0016 * wash
    shelf = np.exp(-distance / rim)
    washout = .37 + .31 * ease(x, .16, .83) + .12 * ease(-y, -.70, -.24)
    water = blend(open_water, rgb('80b8ac'), shelf * washout)
    water = blend(water, rgb('b8cbb1'), np.exp(-distance / .0016) * .47)
    return water + (3.3 * wash + 1.1 * tooth)[..., None]


def paint(cache, frame, size, zoom):
    elevation = read_elevation(cache, frame['bounds'], zoom, size)
    rng = np.random.default_rng(836)
    wash = .62 * noise(rng, 18, size) + .27 * noise(rng, 61, size) + .11 * noise(rng, 187, size)
    tooth = .68 * noise(rng, 436, size) + .32 * noise(rng, 920, size)
    mask = shoreline_mask(frame['outline'], size)
    land = paint_land(elevation, wash, tooth)
    water = paint_water(mask, wash, tooth)
    artwork = blend(land, water, gaussian_filter(mask.astype(np.float32), .58))
    return Image.fromarray(np.clip(artwork, 0, 255).astype(np.uint8))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=Path, required=True)
    parser.add_argument('--zoom', choices=[11, 12], type=int, default=12)
    parser.add_argument('--output', type=Path, default=SOURCE / 'art' / 'atlas-lake.webp')
    args = parser.parse_args()
    frame = load_json(SOURCE / 'maps.json')['lake']
    west, south, east, north = frame['bounds']
    ratio = radians(east - west) / (mercator(north) - mercator(south))
    width = 2560
    size = (width, round(width / ratio))
    paint(args.cache, frame, size, args.zoom).save(args.output, quality=92, method=6)


if __name__ == '__main__':
    main()
