"""Rebuild Sip's embedded PNG artwork with the Python standard library."""
from math import ceil, hypot
from pathlib import Path
from struct import pack
from zlib import compress, crc32

HERE = Path(__file__).parent


def bezier(start, *curves):
    points = [start]
    for a, b, end in curves:
        for i in range(1, 49):
            t = i / 48
            u = 1 - t
            points.append(tuple(u**3 * start[k] + 3*u*u*t*a[k] +
                                3*u*t*t*b[k] + t**3*end[k] for k in (0, 1)))
        start = end
    return points


drop = bezier((49, 5), ((45, 18), (15, 44), (15, 62)),
              ((15, 81), (30, 95), (50, 95)), ((70, 95), (85, 81), (85, 62)),
              ((85, 44), (58, 15), (52, 5)), ((51, 3), (50, 3), (49, 5)))
glint = bezier((29, 61), ((34, 74), (46, 78), (59, 75)),
               ((51, 86), (30, 82), (27, 65)), ((26, 61), (27, 58), (29, 61)))


def mask(n, scale):
    pixels = bytearray(n*n)
    for path, value in ((drop, 255), (glint, 0)):
        edges = [tuple((a-50)*scale*n/100 + n/2 for a in point) for point in path]
        for y in range(n):
            line = y + 0.5
            hits = sorted(x + (line-y1)*(x2-x)/(y2-y1)
                          for (x, y1), (x2, y2) in zip(edges, edges[1:])
                          if min(y1, y2) <= line < max(y1, y2))
            for left, right in zip(hits[::2], hits[1::2]):
                lo, hi = ceil(left-0.5), ceil(right-0.5)
                pixels[y*n+lo:y*n+hi] = bytes([value]) * (hi-lo)
    return pixels


def chunk(tag, data):
    return pack(">I", len(data)) + tag + data + pack(">I", crc32(tag+data) & 0xffffffff)


def make(name, size, app=False, mono=False):
    aa = 2 if app else 4
    n = size * aa
    ink = mask(n, 0.62 if app else 1)
    rows = bytearray()
    for y in range(size):
        rows.append(0)
        for x in range(size):
            opacity = sum(sum(ink[(y*aa+j)*n+x*aa:(y*aa+j)*n+x*aa+aa]) for j in range(aa)) / (aa*aa*255)
            t = (x + y) / (2*size)
            sky = (int(58-26*t), int(159-76*t), int(249-19*t))
            if app:
                dx = max(abs(x+.5-size/2) - size*.245, 0)
                dy = max(abs(y+.5-size/2) - size*.245, 0)
                edge = min(1, max(0, size*.215 - hypot(dx, dy) + .5))
                rows.extend([*(round(c + (255-c)*opacity) for c in sky), round(255*edge)])
            else:
                rows.extend([*((0, 0, 0) if mono else sky), round(255*opacity)])
    data = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
    (HERE / name).write_bytes(data + chunk(b'IDAT', compress(rows, 9)) + chunk(b'IEND', b''))


if __name__ == "__main__":
    make("tray-mac.png", 32, mono=True)
    make("tray-win.png", 64)
    make("app.png", 1024, app=True)
