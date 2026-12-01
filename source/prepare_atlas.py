"""Prepare resolution-independent contour paths from cached Terrarium DEM tiles."""

import argparse
from collections import defaultdict
import json
from math import asinh, ceil, floor, pi, radians, tan
from pathlib import Path

import numpy as np
from PIL import Image


SOURCE = Path(__file__).parent
FRAMES = {
    'ili': (9, 245, 1200, 550, 275),
    'lake': (11, 270, 2100, 275, 110),
    'yining': (11, 210, 610, 85, 35),
    'huocheng': (11, 245, 740, 340, 120),
    'tekes': (11, 245, 1340, 330, 135),
}
SHORE_WAYS = frozenset({80398275, 538823765, 971679678, 1095623395, 1417532064, 986795555})


def load_json(path):
    return json.loads(path.read_text())


def mercator(latitude):
    return asinh(tan(radians(latitude)))


def world(lon, lat, zoom):
    size = 256 * 2 ** zoom
    return (lon + 180) / 360 * size, (1 - mercator(lat) / pi) * size / 2


def read_elevation(cache, bounds, zoom, size):
    west, south, east, north = bounds
    x0, y0 = world(west, north, zoom)
    x1, y1 = world(east, south, zoom)
    col, row = floor(x0 / 256), floor(y0 / 256)
    cols, rows = ceil(x1 / 256) - col, ceil(y1 / 256) - row
    heights = np.empty((rows * 256, cols * 256), dtype=np.float32)
    for y in range(rows):
        for x in range(cols):
            with Image.open(cache / f'dem-{zoom}-{x + col}-{y + row}.png') as source:
                rgb = np.asarray(source.convert('RGB'), dtype=np.float32)
            heights[y*256:(y+1)*256, x*256:(x+1)*256] = rgb[...,0]*256 + rgb[...,1] + rgb[...,2]/256 - 32768
    sample = Image.fromarray(heights).transform(
        size, Image.Transform.EXTENT,
        (x0-col*256, y0-row*256, x1-col*256, y1-row*256),
        resample=Image.Resampling.BILINEAR,
    )
    # Apply a light positional smooth while keeping the original elevation in metres.
    array = np.asarray(sample)
    padded = np.pad(array, 1, mode='edge')
    return (4*array + padded[:-2,1:-1] + padded[2:,1:-1] + padded[1:-1,:-2] + padded[1:-1,2:]) / 8


def simplify(points, threshold):
    """Keep sharp changes, then store coordinates as integers in ten-thousandths."""
    if len(points) < 3:
        return points
    span = points[-1] - points[0]
    offset = points - points[0]
    scale = float((span**2).sum())
    if scale:
        offset = offset - np.clip((offset*span).sum(axis=1) / scale, 0, 1)[:, None] * span
    distances = (offset**2).sum(axis=1)
    index = int(distances.argmax())
    if distances[index] <= threshold ** 2:
        return points[[0,-1]]
    return np.vstack((simplify(points[:index+1], threshold)[:-1], simplify(points[index:], threshold)))


def encode(points, threshold):
    return np.rint(10000*simplify(points, threshold)).astype(int).ravel().tolist()


def contours(elevation, first_band, band_step, contour_step):
    import contourpy

    axis = np.linspace(0, 1, elevation.shape[0])
    generator = contourpy.contour_generator(x=axis, y=axis, z=elevation, fill_type='OuterOffset')
    lowest, highest = float(elevation.min()), float(elevation.max())
    bands = []
    for i in range(5):
        level = first_band + band_step * i
        if level >= highest:
            break
        band, offsets = generator.filled(level, highest + 1)
        rings = []
        for polygon, breaks in zip(band, offsets):
            for start, end in zip(breaks, breaks[1:]):
                ring = encode(polygon[start:end], .00058)
                if len(ring) >= 8:
                    rings.append(ring)
        bands.append(rings)
    lines = defaultdict(list)
    for level in range(ceil(lowest/contour_step)*contour_step, int(highest), contour_step):
        key = 'major' if (level//contour_step) % 4 == 0 else 'minor'
        paths = generator.lines(level)
        lines[key].extend(encode(line, .00046) for line in paths if len(line)>=7)
    return {'bands': bands, 'major': lines['major'], 'minor': lines['minor']}


def shore_paths(cache, bounds):
    west, south, east, north = bounds
    source = load_json(cache / 'lake-vector.json')
    paths = []
    for way in source['elements']:
        if way['id'] not in SHORE_WAYS:
            continue
        points = np.asarray([
            ((node['lon']-west)/(east-west),
             (mercator(north)-mercator(node['lat']))/(mercator(north)-mercator(south)))
            for node in way['geometry']
        ])
        paths.append(encode(points, .00028))
    if len(paths) != len(SHORE_WAYS):
        raise ValueError('The shoreline reference ways are incomplete')
    return paths


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=Path, required=True)
    args = parser.parse_args()
    frames = load_json(SOURCE/'maps.json') | load_json(SOURCE/'neighborhoods.json')
    atlas = {}
    for name, (zoom, size, first, band, interval) in FRAMES.items():
        bounds = frames[name]['bounds']
        elevation = read_elevation(args.cache, bounds, zoom, (size, size))
        atlas[name] = contours(elevation, first, band, interval)
        if name in ('ili', 'lake'):
            atlas[name]['shore'] = shore_paths(args.cache, bounds)
    (SOURCE/'map-contours.json').write_text(json.dumps(atlas, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    main()
