# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=2", "pillow>=11", "scipy>=1.14"]
# ///
"""Generate all environment art (original, procedural) and the world map.

    uv run tools/make_world.py

assets/world/tiles.png, tiles_n.png     16x16 tileset + normals
assets/world/props.png, _n.png, .json   prop atlas + normals
assets/world/bg_<zone>_<n>.png          512x512 parallax layers
maps/world.json                         tile layers, zones, props, lights, portals
"""

import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parent.parent
OUT, MAPS = ROOT / "assets/world", ROOT / "maps"
T = 16
rng = np.random.default_rng(7)
BAYER = (
    np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16 - 0.5
)


def ramp(*cols):
    return np.array([[int(c[i : i + 2], 16) for i in (0, 2, 4)] for c in cols], float)


R = {
    "grass": ramp("1d3b34", "27533a", "37703f", "53904a", "7fb35a", "a9cf72"),
    "leaf": ramp("12302f", "1b4a38", "2a6a40", "459049", "76b455", "b2d873"),
    "autumn": ramp("3a1626", "6a2430", "a04032", "cf6b36", "eb9d4a", "f9cf75"),
    "pine": ramp("0d1f2c", "143540", "1f5250", "32755c", "58a06d", "94cc8a"),
    "dirt": ramp("2b1b26", "45292f", "673f39", "8d5d48", "b5845c", "d6ab78"),
    "stone": ramp("22232f", "353847", "50556a", "737a8c", "9ca3ac", "c9cdc9"),
    "plaza": ramp("3b3440", "584d55", "7a6b6c", "9d8b82", "bfae9b", "dccfb6"),
    "wood": ramp("21131a", "3c2226", "5c3630", "80503d", "a6744f", "c99d6c"),
    "plaster": ramp("5b4a4c", "8a7465", "b39b7e", "d4bf9a", "e9dbb9", "f7efd6"),
    "red": ramp("351223", "5c1b2c", "8a2b34", "b4453c", "d56c4d", "eb9c6c"),
    "blue": ramp("161a38", "22305a", "31507d", "4a779d", "74a5bb", "abd1d4"),
    "purple": ramp("1d1235", "33205a", "523282", "7a4ca8", "a876c9", "d5aee4"),
    "gb": ramp("10141c", "30332e", "454a41", "5c6258", "8b9283", "bfc6b9"),
    "steel": ramp("0d0f1f", "171b33", "252c4c", "394468", "566688", "8296ad"),
    "maze": ramp("0a0a1e", "141338", "201e58", "32307f", "4a4ab0", "6f76dc"),
    "moss": ramp("10261f", "1a3d2c", "2a5a35", "45803f", "72a850", "abd070"),
    "soil": ramp("140f1d", "221927", "372733", "50393e", "6f5249", "937257"),
    "wick": ramp("141322", "222038", "343252", "4e4b73", "706c96", "9a96ba"),
    "archive": ramp("0d1c2e", "16304a", "234a6b", "35698f", "528cb0", "82b8d4"),
    "brass": ramp("2b1818", "4d2922", "75412b", "a36138", "cf8948", "f2ba68"),
    "ash": ramp("171012", "2b1b1c", "472a28", "6b3e34", "9c5941", "d67e4d"),
}
WARM, CYAN, PINK, GREEN, VIOLET = (
    (255, 196, 110),
    (80, 230, 255),
    (255, 80, 190),
    (150, 255, 170),
    (180, 120, 255),
)


def shade(rmp, v):
    """Quantise 0..1 luminance onto a ramp with slight ordered dithering."""
    h, w = v.shape
    d = np.tile(BAYER, (h // 4 + 1, w // 4 + 1))[:h, :w] * 0.9
    return rmp[
        np.clip(np.rint(v * (len(rmp) - 1) + d * 0.55), 0, len(rmp) - 1).astype(int)
    ]


def noise(h, w, s, wrap=True):
    n = ndi.gaussian_filter(rng.random((h, w)), s, mode="wrap" if wrap else "reflect")
    return (n - n.min()) / (np.ptp(n) + 1e-9)


def normals(height, strength=1.0):
    gy, gx = np.gradient(height * strength)
    n = np.dstack([-gx, gy, np.ones_like(gx)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return (n * 0.5 + 0.5) * 255


class Art:
    """RGBA canvas plus a height field, so every picture gets a matching normal map."""

    def __init__(self, w, h):
        self.rgb, self.a, self.z = (
            np.zeros((h, w, 3)),
            np.zeros((h, w), bool),
            np.zeros((h, w)),
        )
        self.w, self.h = w, h

    def paint(self, mask, rgb, z=None):
        self.rgb[mask] = (
            rgb[mask] if isinstance(rgb, np.ndarray) and rgb.ndim == 3 else rgb
        )
        self.a |= mask
        if z is not None:
            self.z[mask] = z[mask] if isinstance(z, np.ndarray) else z
        return self

    def box(self, x0, y0, x1, y1):
        m = np.zeros((self.h, self.w), bool)
        m[max(0, int(y0)) : int(y1), max(0, int(x0)) : int(x1)] = True
        return m

    def disc(self, cx, cy, rx, ry=None):
        yy, xx = np.mgrid[: self.h, : self.w] + 0.5
        return ((xx - cx) / rx) ** 2 + ((yy - cy) / (ry or rx)) ** 2 <= 1

    def blob(self, cx, cy, r, rmp, gain=1.0, squash=1.0, base=0.0):
        yy, xx = np.mgrid[: self.h, : self.w] + 0.5
        u, v = (xx - cx) / r, (yy - cy) / (r * squash)
        q = 1 - u * u - v * v
        m = q > 0
        z = np.sqrt(np.clip(q, 0, 1))
        lum = (
            (0.42 * z - 0.34 * u - 0.5 * v + 0.28) * gain
            + (rng.random(m.shape) - 0.5) * 0.16
            + base
        )
        return self.paint(m, shade(rmp, lum.clip(0, 1)), z * r * 0.6)

    def outline(self, color=(16, 14, 28)):
        edge = ndi.binary_dilation(self.a) & ~self.a
        self.rgb[edge] = color
        self.a |= edge
        return self

    def images(self):
        al = (self.a * 255).astype(np.uint8)
        n = normals(ndi.gaussian_filter(self.z, 0.7))
        return (
            Image.fromarray(np.dstack([self.rgb.clip(0, 255).astype(np.uint8), al])),
            Image.fromarray(np.dstack([n.astype(np.uint8), al])),
        )


# ---------------------------------------------------------------- tiles
def t_ground(r, blades=True, lo=0.42, hi=0.66):
    v = lo + (hi - lo) * noise(T, T, 1.6)
    z = v * 3
    if blades:
        for _ in range(7):
            x, y = rng.integers(0, T), rng.integers(2, T - 1)
            v[y, x] = hi + 0.18
            v[y - 1, x] = hi + 0.26
            v[(y + 1) % T, x] = lo - 0.16
            z[y, x] += 1.5
    return shade(r, v.clip(0, 1)), z


def t_flower(r, col):
    rgb, z = t_ground(r)
    for x, y in ((4, 5), (11, 10), (6, 12)):
        for dx, dy in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)):
            rgb[y + dy, x + dx] = np.array(col) * (1 if dx or dy else 0.7) + (
                0 if dx or dy else 60
            )
        z[y, x] = 4
    return rgb.clip(0, 255), z


def t_cobble(r, n=9):
    pts = rng.random((n, 2)) * T
    yy, xx = np.mgrid[:T, :T] + 0.5
    d = np.stack(
        [np.hypot((xx - px + 8) % T - 8, (yy - py + 8) % T - 8) for px, py in pts]
    )
    s = np.sort(d, 0)
    gap, idx = s[1] - s[0], d.argmin(0)
    tone = rng.random(n)[idx]
    z = np.clip(gap, 0, 3)
    v = np.where(gap < 0.7, 0.3, 0.5 + 0.1 * tone + 0.05 * z)
    return shade(r, v), z * 1.4


def t_brick(r, bw=8, bh=8, base=0.45):
    yy, xx = np.mgrid[:T, :T]
    row = yy // bh
    u, v_ = (xx + (row % 2) * bw // 2) % bw, yy % bh
    edge = (u == 0) | (v_ == 0)
    hi = (u == 1) | (v_ == 1)
    tone = rng.random((T, T))[row, ((xx + (row % 2) * bw // 2) // bw) % T]
    v = np.where(edge, 0.12, base + 0.2 * tone + 0.14 * hi + 0.06 * rng.random((T, T)))
    return shade(r, v.clip(0, 1)), np.where(edge, 0, 2.0)


def t_top(grass, soil):
    """Platform cap: lip on top of the fill."""
    rgb, z = t_fill(soil)
    for x in range(T):
        d = 5 + int(1.5 * np.sin(x * 1.1) + rng.integers(0, 2))
        for y in range(d):
            v = 0.95 - y * 0.12
            rgb[y, x] = shade(grass, np.array([[v]]).clip(0, 1))[0, 0]
            z[y, x] = 4 - y * 0.4
        rgb[d, x] = soil[0]
    return rgb, z


def t_fill(r):
    v = 0.22 + 0.3 * noise(T, T, 2.0)
    z = v * 4
    for _ in range(3):
        x, y = rng.integers(1, 13), rng.integers(1, 13)
        v[y : y + 2, x : x + 3] += 0.22
        v[y + 2, x : x + 3] -= 0.1
        z[y : y + 2, x : x + 3] += 1.5
    return shade(r, v.clip(0, 1)), z


def t_panel(r, accent=None, top=False):
    v = np.full((T, T), 0.42) + 0.05 * rng.random((T, T))
    z = np.full((T, T), 2.0)
    v[0], v[:, 0], v[-1], v[:, -1] = 0.75, 0.6, 0.12, 0.2
    z[0] = z[-1] = z[:, 0] = z[:, -1] = 0
    for x, y in ((2, 2), (13, 2), (2, 13), (13, 13)):
        v[y, x] = 0.85
    rgb = shade(r, v)
    if top:
        rgb[0:2] = accent
        rgb[2] = np.array(accent) * 0.45
    elif accent is not None:
        rgb[7:9, 4:12] = np.array(accent) * 0.6
    return rgb, z


def t_maze_wall(face):
    """face: the lit front of a wall (floor below it); otherwise the wall's flat top."""
    v = np.full((T, T), 0.55) + 0.08 * noise(T, T, 1.0)
    z = np.full((T, T), 3.0)
    if face:
        v -= np.linspace(0.0, 0.3, T)[:, None]
        v[:, ::8] -= 0.15
        rgb = shade(R["maze"], v.clip(0, 1))
        rgb[0:2] = (150, 170, 255)
        rgb[2] = (80, 92, 220)
    else:
        rgb = shade(R["maze"], (v + 0.22).clip(0, 1))
        rgb[:, 0] = rgb[:, -1] = (150, 170, 255)
    return rgb.clip(0, 255), z


TILES = {}


def build_tiles():
    sheet, ns = np.zeros((128, 256, 3)), np.zeros((128, 256, 3))
    ns[:] = (128, 128, 255)

    def put(i, t):
        rgb, z = t
        y, x = divmod(i, 16)
        sheet[y * T : y * T + T, x * T : x * T + T] = rgb
        zz = np.pad(z, 2, mode="wrap")
        ns[y * T : y * T + T, x * T : x * T + T] = normals(zz, 0.2)[2:-2, 2:-2]

    for k in range(4):
        put(k, t_ground(R["grass"]))
        put(6 + k, t_cobble(R["dirt"]))
        put(12 + k, t_cobble(R["plaza"], 7))
        put(16 + k, t_ground(R["gb"], False, 0.66, 0.74))
        put(22 + k, t_cobble(R["gb"], 6))
        put(32 + k, t_panel(R["maze"] * 0.75))
    put(4, t_flower(R["grass"], (240, 120, 150)))
    put(5, t_flower(R["grass"], (250, 215, 110)))
    put(10, t_fill(R["pine"]))
    put(11, t_ground(R["blue"], False, 0.35, 0.75))
    put(20, t_flower(R["gb"], (210, 218, 200)))
    put(26, t_brick(R["gb"]))
    put(27, t_ground(R["gb"], True, 0.2, 0.5))
    put(36, t_maze_wall(False))
    put(37, t_maze_wall(True))
    for k in range(3):
        put(48 + k, t_top(R["grass"], R["dirt"]))
        put(51 + k, t_fill(R["dirt"]))
        put(64 + k, t_panel(R["steel"], CYAN, True))
        put(67 + k, t_panel(R["steel"], (40, 60, 110) if k == 1 else None))
        put(80 + k, t_top(R["moss"], R["soil"]))
        put(83 + k, t_fill(R["soil"]))
    put(54, t_brick(R["red"], 8, 8))
    put(70, t_panel(R["steel"], PINK, True))
    put(86, t_top(R["leaf"], R["wood"]))
    # New seamless zones: garden (88..94) + wick/roots/archive/keep/ash (96..125)
    for k in range(4):
        put(88 + k, t_ground(R["moss"], True, 0.35, 0.62))
    for k in range(2):
        put(92 + k, t_cobble(R["purple"], 7))
    put(94, t_flower(R["moss"], (124, 240, 208)))
    for k in range(3):
        put(96 + k, t_top(R["wick"], R["stone"]))
        put(102 + k, t_top(R["moss"], R["soil"]))
        put(108 + k, t_top(R["archive"], R["blue"]))
        put(114 + k, t_top(R["brass"], R["red"]))
        put(120 + k, t_top(R["ash"], R["soil"]))
    for k in range(2):
        put(99 + k, t_brick(R["wick"], 8, 8, 0.38))
        put(105 + k, t_fill(R["soil"]))
        put(111 + k, t_brick(R["archive"], 8, 8, 0.4))
        put(117 + k, t_brick(R["brass"], 8, 8, 0.42))
        put(123 + k, t_fill(R["ash"]))
    put(101, t_brick(R["wick"], 8, 8, 0.55))
    put(107, t_top(R["moss"], R["wood"]))
    put(113, t_panel(R["archive"], CYAN, True))
    put(119, t_panel(R["brass"], WARM, True))
    put(125, t_brick(R["ash"], 8, 8, 0.52))
    Image.fromarray(sheet.clip(0, 255).astype(np.uint8)).save(OUT / "tiles.png")
    Image.fromarray(ns.astype(np.uint8)).save(OUT / "tiles_n.png")


# ---------------------------------------------------------------- props
def tree(r, w=64, h=88, n=34):
    a = Art(w, h)
    v = np.linspace(0.75, 0.2, w)[None].repeat(h, 0) + noise(h, w, 1) * 0.3
    y0 = int(h * 0.4)
    for y in range(y0, h):
        half = 3 + w / 40 + 3 * ((y - y0) / (h - y0)) ** 3
        a.paint(
            a.box(w / 2 - half, y, w / 2 + half, y + 1),
            shade(R["wood"], v.clip(0, 1)),
            3,
        )
    pts = []
    for _ in range(n):
        t, q = rng.random() * 6.28, np.sqrt(rng.random())
        pts.append(
            (w / 2 + np.cos(t) * q * w * 0.33, h * 0.36 + np.sin(t) * q * h * 0.24)
        )
    for x, y in sorted(pts, key=lambda p: p[1], reverse=True):
        hgt = 1 - (y / (h * 0.65))
        a.blob(x, y, rng.uniform(7, 11), r, 0.85, base=0.24 * hgt - 0.06)
    return a.outline()


def pine(w=48, h=96):
    a = Art(w, h)
    a.paint(
        a.box(w / 2 - 3, h - 18, w / 2 + 3, h),
        shade(R["wood"], np.full((h, w), 0.4)),
        2,
    )
    for k in range(5, -1, -1):
        cy, rad = 16 + k * 13, 8 + k * 2.6
        for x in np.linspace(-rad, rad, 5 + k):
            a.blob(
                w / 2 + x, cy + abs(x) * 0.28, 5.6, R["pine"], 0.9, base=-x / rad * 0.14
            )
    a.blob(w / 2, 7, 5, R["pine"])
    return a.outline()


def bush(r, w=32, h=24):
    a = Art(w, h)
    for x, y in ((9, 15), (23, 15), (16, 11), (12, 17), (20, 17)):
        a.blob(x, y, 7, r)
    return a.outline()


def rock(r=None, w=26, h=20):
    a = Art(w, h)
    a.blob(11, 12, 9, R["stone"] if r is None else r, squash=0.8)
    a.blob(18, 14, 6, R["stone"] if r is None else r, squash=0.8)
    return a.outline()


def house(roof, wall, w=96, h=104, timber="wood", lit=WARM):
    a = Art(w, h)
    ry = 50
    wallm = a.box(8, ry, w - 8, h - 2)
    v = 0.72 - 0.25 * (np.arange(h)[:, None] < ry + 8) + 0.12 * noise(h, w, 1.5) - 0.12
    a.paint(wallm, shade(wall, v.clip(0, 1)), 4)
    for x in (8, 30, w - 34, w - 12):
        a.paint(
            a.box(x, ry, x + 4, h - 2),
            shade(R[timber], 0.35 + 0.3 * noise(h, w, 1)),
            5.5,
        )
    a.paint(
        a.box(8, ry + 22, w - 8, ry + 25), shade(R[timber], np.full((h, w), 0.5)), 5.5
    )
    a.paint(
        a.box(6, h - 7, w - 6, h - 1), shade(R["stone"], 0.3 + 0.4 * noise(h, w, 1)), 6
    )
    for x in (16, w - 28):
        a.paint(a.box(x - 1, ry + 29, x + 13, ry + 43), R[timber][1], 6)
        a.paint(a.box(x, ry + 30, x + 12, ry + 42), np.array(lit, float), 3)
        a.paint(a.box(x + 5, ry + 30, x + 7, ry + 42), R[timber][1], 6)
        a.paint(a.box(x, ry + 35, x + 12, ry + 37), R[timber][1], 6)
        a.paint(a.box(x - 2, ry + 43, x + 14, ry + 46), R[timber][4], 7)
    a.paint(a.box(w / 2 - 9, ry + 27, w / 2 + 9, h - 2), R[timber][1], 5)
    a.paint(
        a.box(w / 2 - 7, ry + 29, w / 2 + 7, h - 2),
        shade(
            R[timber], 0.45 + 0.3 * ((np.arange(w)[None] % 4 == 0) * -1.0).repeat(h, 0)
        ),
        3,
    )
    a.paint(a.disc(w / 2 + 4, ry + 40, 1.6), np.array(WARM, float))
    for y in range(4, ry + 8):
        t = (y - 4) / (ry + 4)
        x0, x1 = int(w * 0.24 * (1 - t)), int(w - w * 0.24 * (1 - t))
        row, k = y // 6, y % 6
        xx = np.arange(w)
        u = (xx + (row % 2) * 4) % 8
        v = (
            0.82
            - 0.45 * t
            + 0.10 * (k < 2)
            - 0.32 * (k == 5)
            - 0.18 * (u == 0)
            + 0.1 * rng.random(w)
        )
        m = np.zeros((h, w), bool)
        m[y, x0:x1] = True
        a.paint(
            m, shade(roof, np.tile(v, (h, 1)).clip(0, 1)), 14 - 9 * t + (5 - k) * 0.4
        )
    a.paint(
        a.box(w - 30, 0, w - 20, 16), shade(R["stone"], 0.35 + 0.4 * noise(h, w, 1)), 10
    )
    return a.outline()


def lamp():
    a = Art(20, 56)
    a.paint(
        a.box(9, 14, 12, 54),
        shade(R["steel"], np.tile(np.linspace(1, 0.3, 20), (56, 1))),
        2,
    )
    a.paint(a.box(6, 51, 15, 55), R["steel"][2], 3)
    a.paint(a.box(5, 3, 16, 15), R["steel"][1], 3)
    a.paint(a.box(6, 5, 15, 13), np.array((255, 226, 150.0)), 4)
    a.paint(a.box(4, 2, 17, 4), R["steel"][3], 4)
    return a.outline()


def fountain():
    w, h = 72, 64
    a = Art(w, h)
    a.paint(
        a.disc(36, 46, 34, 16),
        shade(R["stone"], np.tile(np.linspace(0.8, 0.3, w), (h, 1))),
        4,
    )
    a.paint(a.disc(36, 43, 30, 12), shade(R["blue"], 0.5 + 0.4 * noise(h, w, 1.5)), 2)
    a.paint(
        a.box(32, 16, 40, 44),
        shade(R["stone"], np.tile(np.linspace(0.2, 1, 8).repeat(9)[::-1], (h, 1))),
        5,
    )
    a.paint(a.disc(36, 20, 14, 5), shade(R["stone"], np.full((h, w), 0.75)), 6)
    a.paint(a.disc(36, 18, 11, 3.2), shade(R["blue"], np.full((h, w), 0.8)), 5)
    a.blob(36, 10, 5, R["stone"])
    return a.outline()


def portal(col):
    a = Art(48, 64)
    outer, inner = a.disc(24, 34, 22, 30), a.disc(24, 35, 15, 23)
    yy, xx = np.mgrid[:64, :48]
    ang = np.arctan2(yy - 34, xx - 24)
    seg = np.abs(np.sin(ang * 7)) < 0.18
    a.paint(
        outer,
        shade(R["stone"], np.where(seg, 0.12, 0.6 - 0.3 * np.sin(ang)).clip(0, 1)),
        np.where(seg, 2, 5.0),
    )
    sw = 0.5 + 0.5 * np.sin(np.hypot(xx - 24, yy - 35) * 0.55 + ang * 2)
    a.paint(inner, np.array(col)[None, None] * (0.35 + 0.65 * sw[..., None]), 1)
    a.paint(a.box(0, 58, 48, 63), shade(R["stone"], 0.4 + 0.4 * noise(64, 48, 1)), 4)
    return a.outline()


def arch(r):
    w, h = 40, 112
    a = Art(w, h)
    v = 0.4 + 0.25 * noise(h, w, 1.2)
    for y in range(0, h, 8):
        v[y] -= 0.3
    a.paint(a.box(8, 4, 32, h - 1), shade(r, v.clip(0, 1)), 5)
    a.paint(a.box(4, 0, 36, 8), shade(r, np.full((h, w), 0.85)), 7)
    a.paint(a.box(4, h - 8, 36, h - 1), shade(r, np.full((h, w), 0.5)), 7)
    a.paint(a.disc(20, 22, 5), np.array(WARM, float), 8)
    return a.outline()


def sign_neon(col, kind, w=40, h=64):
    a = Art(w, h)
    a.paint(a.box(18, 34, 22, h - 1), R["steel"][2], 2)
    a.paint(a.box(1, 3, w - 1, 36), R["steel"][0], 4)
    c = np.array(col, float)
    for m in (
        a.box(3, 5, w - 3, 7),
        a.box(3, 32, w - 3, 34),
        a.box(3, 5, 5, 34),
        a.box(w - 5, 5, w - 3, 34),
    ):
        a.paint(m, c, 5)
    if kind == 0:
        for k in range(4):
            a.paint(
                a.box(10, 11 + k * 5, 30 - (k % 2) * 8, 13 + k * 5), c * 0.4 + 150, 5
            )
    elif kind == 1:
        a.paint(a.disc(20, 19, 9) & ~a.disc(20, 19, 6), c * 0.4 + 150, 5)
        a.paint(a.box(18, 13, 22, 26), c, 5)
    else:
        for k in range(8):
            a.paint(
                a.box(12 + k, 11 + k, 14 + k, 13 + k)
                | a.box(27 - k, 11 + k, 29 - k, 13 + k),
                c * 0.4 + 150,
                5,
            )
    return a.outline()


def cabinet(col):
    a = Art(28, 48)
    a.paint(
        a.box(2, 2, 26, 46),
        shade(R["purple"], np.tile(np.linspace(0.7, 0.2, 28), (48, 1))),
        4,
    )
    a.paint(a.box(5, 4, 23, 9), np.array(col, float), 5)
    a.paint(a.box(5, 12, 23, 26), (8, 10, 24), 2)
    a.paint(a.box(7, 14, 21, 24), np.array((60, 220, 200.0)) * 0.7, 2)
    for k in range(3):
        a.paint(
            a.box(8 + k * 5, 17 + k % 2 * 3, 10 + k * 5, 20 + k % 2 * 3),
            (255, 240, 180),
            2,
        )
    a.paint(a.box(3, 28, 25, 33), R["steel"][3], 7)
    a.paint(a.disc(9, 30, 1.8), (255, 70, 80), 8)
    a.paint(a.disc(18, 30, 1.5), (255, 220, 80), 8)
    return a.outline()


def mushroom(col=(90, 230, 220)):
    a = Art(28, 30)
    a.paint(
        a.box(11, 14, 17, 29),
        shade(R["plaster"], np.tile(np.linspace(0.9, 0.3, 28), (30, 1))),
        2,
    )
    c = np.array(col, float)
    a.blob(
        14,
        12,
        11,
        np.array([c * k for k in (0.2, 0.35, 0.55, 0.8, 1.0)] + [c * 0.5 + 120]),
        squash=0.8,
    )
    for x, y in ((9, 8), (15, 6), (19, 11)):
        a.paint(a.disc(x, y, 1.7), (240, 255, 250), 8)
    return a.outline()


def crystal(col):
    a = Art(30, 40)
    c = np.array(col, float)
    for x, w, top in ((9, 5, 16), (15, 6, 3), (22, 5, 20)):
        for y in range(top, 38):
            half = min(w, (y - top) * 0.8 + 0.5)
            a.paint(a.box(x - half, y, x, y + 1), c * 0.9 + 25, 4)
            a.paint(a.box(x, y, x + half, y + 1), c * 0.5, 2)
    return a.outline()


def wisp(col, blink=False):
    """Maze enemy: a one-eyed lantern spirit with a trailing flame."""
    a = Art(26, 34)
    c = np.array(col, float)
    r = np.array([c * k for k in (0.3, 0.5, 0.75, 1.0)] + [c * 0.5 + 125])
    for x, y, q in ((13, 29, 3), (9, 26, 4), (16, 24, 5), (13, 18, 8)):
        a.blob(x, y, q, r, base=0.12)
    a.paint(a.box(6, 5, 20, 8), R["steel"][3], 5)
    a.paint(a.box(10, 1, 16, 5), R["steel"][2], 5)
    if blink:
        a.paint(a.box(8, 17, 18, 19), (20, 18, 40), 6)
    else:
        a.paint(a.disc(13, 17.5, 5, 4.5), (250, 250, 235), 6)
        a.paint(a.disc(13.5, 18, 2.2, 3), (20, 18, 40), 6)
    return a.outline()


def pickup(kind):
    a = Art(16, 16)
    if kind == "dot":
        a.blob(
            8,
            8,
            3.2,
            np.array(
                [(150, 120, 60), (230, 190, 90), (255, 236, 160), (255, 252, 225)],
                float,
            ),
            base=0.2,
        )
        return a
    if kind == "coin":
        a.paint(a.disc(8, 8, 6), np.array((240, 178, 60.0)), 3)
        a.paint(a.disc(8, 8, 4), np.array((255, 226, 120.0)), 4)
        a.paint(a.box(7, 5, 9, 11), np.array((214, 140, 44.0)), 4)
    elif kind == "chip":
        a.paint(a.box(3, 3, 13, 13), np.array((34, 60, 96.0)), 3)
        a.paint(a.box(5, 5, 11, 11), np.array(CYAN, float), 4)
        for k in (4, 7, 10):
            a.paint(a.box(1, k, 3, k + 2) | a.box(13, k, 15, k + 2), R["steel"][5], 2)
    elif kind == "seed":
        a.blob(
            8,
            9,
            5.5,
            np.array(
                [(30, 110, 90), (60, 190, 140), (150, 245, 180), (240, 255, 220)], float
            ),
            squash=1.1,
            base=0.15,
        )
        a.paint(a.box(7, 1, 9, 4), np.array((120, 210, 90.0)), 2)
    else:  # cartridge
        a.paint(a.box(2, 1, 14, 15), R["gb"][4], 3)
        a.paint(a.box(4, 3, 12, 9), R["gb"][5], 4)
        a.paint(a.box(4, 12, 12, 14), R["gb"][1], 2)
    return a.outline()


def crate():
    a = Art(24, 24)
    a.paint(a.box(1, 1, 23, 23), shade(R["wood"], 0.45 + 0.25 * noise(24, 24, 1)), 3)
    for m in (
        a.box(1, 1, 23, 4),
        a.box(1, 20, 23, 23),
        a.box(1, 1, 4, 23),
        a.box(20, 1, 23, 23),
    ):
        a.paint(m, R["wood"][4], 5)
    return a.outline()


def bench():
    """Hollow Knight wrought-iron rest bench."""
    a = Art(44, 24)
    iron = R["steel"]
    a.paint(a.box(5, 13, 39, 17), iron[3], 4)
    a.paint(a.box(6, 12, 38, 14), iron[5], 5)
    a.paint(a.box(7, 4, 37, 7), iron[3], 4)
    a.paint(a.box(8, 3, 36, 5), iron[5], 5)
    for x in (8, 15, 22, 29, 35):
        a.paint(a.box(x, 6, x + 2, 13), iron[2], 3)
    for x in (6, 36):
        a.paint(a.box(x, 16, x + 2, 23), iron[2], 4)
        a.paint(a.disc(x + 1, 10, 3.2), iron[4], 5)
    return a.outline()


def bell():
    """Silksong hanging citadel brass bell."""
    a = Art(28, 56)
    a.paint(a.box(13, 0, 15, 22), R["plaster"][3], 3)
    yy, xx = np.mgrid[:56, :28]
    u = (xx - 14.0) / np.clip(5 + (yy - 22) * 0.38, 4, 12)
    m = (yy >= 22) & (yy < 46) & (np.abs(u) <= 1.0)
    lum = (0.55 - 0.35 * u + 0.15 * np.sin((yy - 22) * 0.3)).clip(0, 1)
    a.paint(m, shade(R["brass"], lum), 6)
    a.paint(a.box(4, 44, 24, 48), R["brass"][4], 7)
    a.paint(a.disc(14, 49, 3.5), R["brass"][5], 8)
    return a.outline()


def silkweb():
    """Delicate pale hanging silk threads / tapestry."""
    a = Art(48, 52)
    yy, xx = np.mgrid[:52, :48]
    for cx, rx, ry in ((14, 14, 24), (34, 14, 22), (24, 22, 34)):
        d = np.abs(np.hypot((xx - cx) / rx, yy / ry) - 1.0)
        a.paint((yy < 44) & (d < 0.08), (225, 230, 245), 2)
    for x in (4, 14, 24, 34, 44):
        a.paint(a.box(x, 0, x + 1, 30 + (x % 15)), (215, 222, 240), 2)
    return a


def lantern_hang():
    """Hanging gothic iron street lantern with warm flame."""
    a = Art(20, 56)
    a.paint(a.box(9, 0, 11, 28), R["steel"][2], 3)
    a.paint(a.box(5, 28, 15, 31), R["steel"][3], 5)
    a.paint(a.box(6, 31, 14, 43), R["steel"][1], 3)
    a.paint(a.box(7, 32, 13, 42), WARM, 6)
    a.paint(a.disc(10, 37, 2.5), (255, 250, 225), 8)
    a.paint(a.box(5, 43, 15, 46), R["steel"][3], 5)
    a.paint(a.box(9, 46, 11, 51), R["steel"][2], 4)
    return a.outline()


def spire():
    """Tall carved gothic monolith / ruined spire."""
    a = Art(36, 128)
    yy, xx = np.mgrid[:128, :36]
    half = np.clip(2 + yy * 0.14, 2, 14)
    m = (yy >= 8) & (np.abs(xx - 18) <= half)
    v = (0.42 + 0.25 * noise(128, 36, 1.8) - 0.18 * (xx - 18) / (half + 1)).clip(0, 1)
    a.paint(m, shade(R["wick"], v), 5)
    for y in (28, 56, 84, 112):
        a.paint(m & (np.abs(yy - y) <= 1), R["wick"][4], 7)
    a.paint(a.box(15, 44, 21, 74), R["wick"][0], 2)
    a.paint(a.disc(18, 44, 3), R["wick"][0], 2)
    return a.outline()


def flower_pale():
    """Delicate glowing pale-white flower cluster."""
    a = Art(24, 22)
    for x, h in ((7, 11), (12, 15), (17, 10)):
        a.paint(a.box(x, 22 - h, x + 1, 22), R["moss"][3], 2)
        a.paint(a.disc(x + 0.5, 22 - h, 3.2), (242, 248, 255), 5)
        a.paint(a.disc(x + 0.5, 22 - h, 1.3), (200, 245, 255), 6)
    return a.outline()


def build_props():
    P = {
        "tree1": tree(R["leaf"]),
        "tree2": tree(R["autumn"], 60, 80),
        "tree3": tree(R["leaf"], 72, 96, 42),
        "treegb": tree(R["gb"], 56, 76),
        "pine": pine(),
        "bush": bush(R["leaf"]),
        "bushgb": bush(R["gb"]),
        "bigtree": tree(R["moss"], 104, 150, 170),
        "rock": rock(),
        "rockmoss": rock(R["moss"]),
        "house1": house(R["red"], R["plaster"]),
        "house2": house(R["blue"], R["plaster"], 112, 104),
        "house3": house(R["purple"], R["plaster"]),
        "housegb": house(R["gb"][:5], R["gb"], timber="gb", lit=(224, 230, 214)),
        "lamp": lamp(),
        "fountain": fountain(),
        "arch": arch(R["stone"]),
        "archneon": arch(R["steel"]),
        "archmoss": arch(R["moss"]),
        "crate": crate(),
        "bench": bench(),
        "bell": bell(),
        "silkweb": silkweb(),
        "lantern_hang": lantern_hang(),
        "spire": spire(),
        "flower_pale": flower_pale(),
        "cab1": cabinet(PINK),
        "cab2": cabinet(CYAN),
        "mush1": mushroom(),
        "mush2": mushroom((230, 110, 210)),
        "crystal1": crystal(VIOLET),
        "crystal2": crystal(CYAN),
        "neon1": sign_neon(PINK, 0),
        "neon2": sign_neon(CYAN, 1),
        "neon3": sign_neon(VIOLET, 2),
        "wisp0": wisp((255, 110, 120)),
        "wisp1": wisp((110, 230, 255)),
        "wisp2": wisp((190, 255, 130)),
        "wisp0b": wisp((255, 110, 120), True),
        "wisp1b": wisp((110, 230, 255), True),
        "wisp2b": wisp((190, 255, 130), True),
        **{k: pickup(k) for k in ("dot", "coin", "chip", "seed", "cart")},
        "p_hub": portal(WARM),
        "p_retro": portal((170, 200, 150)),
        "p_maze": portal((110, 120, 255)),
        "p_side": portal((120, 220, 120)),
        "p_neon": portal(PINK),
        "p_fantasy": portal((90, 230, 200)),
    }
    W = 512
    x = y = rowh = 0
    pos = {}
    for k, art in sorted(P.items(), key=lambda kv: -kv[1].h):
        if x + art.w + 2 > W:
            x, y, rowh = 0, y + rowh + 2, 0
        pos[k] = (x, y, art.w, art.h)
        x, rowh = x + art.w + 2, max(rowh, art.h)
    H = y + rowh
    im, nm = Image.new("RGBA", (W, H)), Image.new("RGBA", (W, H), (128, 128, 255, 0))
    for k, art in P.items():
        c, n = art.images()
        im.paste(c, pos[k][:2])
        nm.paste(n, pos[k][:2])
    im.save(OUT / "props.png")
    nm.save(OUT / "props_n.png")
    frames = {
        k: {
            "frame": dict(zip("xywh", p)),
            "rotated": False,
            "trimmed": False,
            "sourceSize": {"w": p[2], "h": p[3]},
            "spriteSourceSize": {"x": 0, "y": 0, "w": p[2], "h": p[3]},
        }
        for k, p in pos.items()
    }
    (OUT / "props.json").write_text(
        json.dumps(
            {"frames": frames, "meta": {"image": "props.png", "size": {"w": W, "h": H}}}
        )
    )
    return pos


# ---------------------------------------------------------------- parallax (512x512, ground line at the bottom)
def lerp(a, b, t):
    return np.array(a, float) * (1 - t) + np.array(b, float) * t


def sky(stops, stars=0, orb=None, w=1024):
    """Twice the view width, so the sun or moon never shows up twice."""
    im = np.zeros((512, w, 4))
    im[..., 3] = 255
    ys = [v[0] for v in stops]
    for c in range(3):
        col = np.interp(np.arange(512), ys, [v[1][c] for v in stops])
        im[..., c] = np.rint((col[:, None] + np.tile(BAYER, (128, w // 4)) * 7) / 5) * 5
    for _ in range(stars * 2):
        y, x = rng.integers(150, 400), rng.integers(0, w)
        im[y, x, :3] = 255 * rng.uniform(0.5, 1)
    if orb:
        yy, xx = np.mgrid[:512, :w]
        d = np.hypot(xx - orb[0], yy - orb[1])
        g = np.clip(1 - d / (orb[2] * 3.2), 0, 1)[..., None] ** 2
        im[..., :3] += np.array(orb[3]) * g * 0.55
        im[d < orb[2], :3] = orb[3]
    return im


def ridge(base, amp, r, seed, tree_h=0, floor=512):
    """Tileable silhouette with rim light; optional tree line."""
    im = np.zeros((512, 512, 4))
    x = np.arange(512)
    rr = np.random.default_rng(seed)
    y = base + sum(
        amp / (k + 1) * np.sin(2 * np.pi * (k + 1) * x / 512 + rr.random() * 6.28)
        for k in range(5)
    )
    if tree_h:
        for cx in range(0, 512, 9):
            hh, ww = rr.uniform(0.5, 1) * tree_h, rr.uniform(5, 9)
            for dx in range(-int(ww), int(ww) + 1):
                i = (cx + dx) % 512
                y[i] = min(y[i], base - hh * (1 - abs(dx) / ww) + rr.integers(0, 3))
    tex = noise(512, 512, 3)
    for i in range(512):
        t = int(y[i])
        n = floor - t
        v = np.clip(0.75 - np.arange(n) / 110, 0.12, 1) + 0.22 * (tex[t:floor, i] - 0.5)
        v[:2] += 0.25
        im[t:floor, i, :3] = shade(r, v.clip(0, 1)[:, None])[:, 0]
        im[t:floor, i, 3] = 255
    return im


def clouds(col, n=7, seed=1):
    a = Art(512, 512)
    rr = np.random.default_rng(seed)
    rmp = np.array([lerp(col[0], col[1], t) for t in np.linspace(0, 1, 6)])
    for _ in range(n):
        cx, cy = rr.integers(60, 450), rr.integers(190, 330)
        for k in range(9):
            a.blob(
                cx + rr.uniform(-38, 38),
                cy + rr.uniform(-5, 7),
                rr.uniform(7, 17),
                rmp,
                squash=0.7,
            )
    return np.dstack([a.rgb, a.a * 225.0])


def city(base, r, seed, windows, hmin, hmax, wmin, wmax):
    im = np.zeros((512, 512, 4))
    rr = np.random.default_rng(seed)
    x = 0
    while x < 512:
        w = min(int(rr.integers(wmin, wmax)), 512 - x)
        top = base - int(rr.integers(hmin, hmax))
        v = np.tile(np.linspace(0.62, 0.25, 512 - top)[:, None], (1, w))
        v[:, 0] += 0.2
        v[:2] += 0.25
        im[top:512, x : x + w, :3] = shade(r, v.clip(0, 1))
        im[top:512, x : x + w, 3] = 255
        pal = windows[rr.integers(0, len(windows))]
        for wy in range(top + 6, 500, 7):
            for wx in range(x + 4, x + w - 5, 6):
                if rr.random() < 0.34:
                    im[wy : wy + 3, wx : wx + 3, :3] = np.array(pal) * rr.uniform(
                        0.35, 1
                    )
        if w > 26 and rr.random() < 0.6:
            c, sy = (
                windows[rr.integers(0, len(windows))],
                top + int(rr.integers(14, 40)),
            )
            im[sy : sy + 34, x + w - 9 : x + w - 3, :3] = (12, 12, 26)
            for k in range(5):
                im[sy + 3 + k * 6 : sy + 6 + k * 6, x + w - 8 : x + w - 4, :3] = (
                    np.array(c)
                )
        if rr.random() < 0.4 and w > 6:
            im[top - 22 : top, x + w // 2, :3] = r[1]
            im[top - 22 : top, x + w // 2, 3] = 255
            im[top - 22, x + w // 2, :3] = (255, 70, 80)
        x += w
    return im


def trunks(r, seed, n, wmin, wmax):
    im = np.zeros((512, 512, 4))
    rr = np.random.default_rng(seed)
    tex = noise(512, 512, 1.5)
    for k in range(n):
        cx, w = int((k + rr.uniform(0.2, 0.8)) * 512 / n), int(rr.integers(wmin, wmax))
        for y in range(120, 512):
            ww = w + max(0, (y - 470) // 5)
            sway = int(4 * np.sin(y / 60 + k))
            xs = np.arange(cx - ww // 2, cx + ww // 2) + sway
            v = np.linspace(0.75, 0.08, len(xs)) + 0.35 * (tex[y, xs % 512] - 0.5)
            im[y, xs % 512, :3] = shade(r, np.clip(v, 0, 1)[None])[0]
            im[y, xs % 512, 3] = 255
    a = Art(512, 512)
    for _ in range(150):
        a.blob(rr.uniform(0, 512), rr.uniform(140, 225), rr.uniform(9, 20), r, 0.8)
    im[a.a, :3] = a.rgb[a.a]
    im[a.a, 3] = 255
    return im


def build_backgrounds():
    sets = {
        "side": [
            sky(
                [(150, (70, 120, 190)), (330, (150, 200, 220)), (470, (255, 226, 180))],
                orb=(380, 270, 26, (255, 240, 200)),
            ),
            clouds(((150, 170, 205), (255, 246, 226)), 8, 3),
            ridge(400, 40, R["blue"] * 0.75 + 55, 5),
            ridge(445, 22, R["pine"] * 0.9 + 22, 9, 44),
        ],
        "neon": [
            sky(
                [(150, (10, 8, 32)), (350, (46, 20, 84)), (480, (170, 50, 120))],
                90,
                (130, 300, 34, (255, 130, 180)),
            ),
            city(
                500,
                R["purple"] * 0.55,
                3,
                [(160, 80, 200), (90, 90, 210)],
                120,
                230,
                18,
                44,
            ),
            city(505, R["steel"] * 0.85, 8, [CYAN, PINK, WARM], 70, 185, 26, 60),
            city(512, R["steel"] * 0.5, 14, [PINK, CYAN, VIOLET], 30, 95, 34, 74),
        ],
        "fantasy": [
            sky(
                [(150, (14, 26, 52)), (340, (30, 84, 96)), (490, (150, 190, 140))],
                60,
                (300, 260, 30, (225, 255, 225)),
            ),
            ridge(370, 30, R["blue"] * 0.5 + 24, 2, 70),
            trunks(R["pine"] * 0.62 + 10, 4, 9, 12, 22),
            trunks(R["moss"] * 0.5, 11, 5, 24, 40),
        ],
    }
    for z, layers in sets.items():
        for i, im in enumerate(layers):
            Image.fromarray(im.clip(0, 255).astype(np.uint8), "RGBA").save(
                OUT / f"bg_{z}_{i}.png", optimize=True
            )


# ---------------------------------------------------------------- map
W, H, GROUND = 1320, 124, 66  # GROUND: first solid row of the side-view zones
ZONES = {  # id: x, y, w, h (tiles), mode
    "pocket": (14, 44, 24, 40, "top"),
    "retro": (38, 44, 32, 40, "top"),
    "hub": (70, 44, 64, 40, "top"),
    "maze": (70, 8, 64, 36, "top"),
    "garden": (70, 84, 64, 38, "top"),
    "side": (134, 26, 148, 58, "side"),
    "neon": (282, 26, 148, 58, "side"),
    "fantasy": (430, 26, 148, 58, "side"),
    "wick": (578, 26, 148, 58, "side"),
    "roots": (726, 26, 148, 58, "side"),
    "archive": (874, 26, 148, 58, "side"),
    "keep": (1022, 26, 148, 58, "side"),
    "ash": (1170, 26, 148, 58, "side"),
}


def build_map(pos):
    g = np.full((H, W), -1)
    solid = np.zeros((H, W), int)
    props, lights, lamps, foes = [], [], [], []
    pick = lambda *ids: int(rng.choice(ids))

    def area(x, y, w, h):
        return ((yy, xx) for yy in range(y, y + h) for xx in range(x, x + w))

    def prop(
        k, tx, ty, block=None, light=None, dy=0, atlas=None, hang=False, back=False
    ):
        """tx, ty: tile of the base centre. block: (w, h) solid tiles around the base."""
        entry = {"k": k, "x": int(tx * T), "y": int(ty * T + dy)}
        if atlas:
            entry["a"] = atlas
        if hang:
            entry["hang"] = 1
        if back:
            entry["back"] = 1
        props.append(entry)
        if block:
            bw, bh = block
            x0, y0 = int(round(tx - bw / 2)), int(ty - bh)
            solid[y0 : y0 + bh, x0 : x0 + bw] = 1
        if light:
            col, r, up, inten = light
            lights.append(
                {
                    "x": int(tx * T),
                    "y": int(ty * T - up),
                    "c": "%02x%02x%02x" % tuple(col),
                    "r": r,
                    "i": inten,
                }
            )

    def add_lamp(zone_id, tx, ty):
        lamps.append({"id": zone_id, "z": zone_id, "x": int(tx * T), "y": int(ty * T)})

    def add_foe(zone_id, kind, tx, ty):
        foes.append({"z": zone_id, "k": kind, "x": int(tx * T), "y": int(ty * T)})

    # --- hub
    x0, y0, w, h, _ = ZONES["hub"]
    for y, x in area(x0, y0, w, h):
        g[y, x] = pick(0, 1, 2, 3) if rng.random() > 0.06 else pick(4, 5)
    for y, x in area(x0, 62, w, 4):
        g[y, x] = pick(6, 7, 8, 9)
    for y, x in area(100, y0, 4, h):
        g[y, x] = pick(6, 7, 8, 9)
    for y, x in area(92, 56, 20, 16):
        if ((x - 101.5) / 10) ** 2 + ((y - 63.5) / 8) ** 2 <= 1:
            g[y, x] = pick(12, 13, 14, 15)
    solid[y0, x0 : x0 + w] = solid[y0 + h - 1, x0 : x0 + w] = 1
    solid[y0 : y0 + h, x0] = solid[y0 : y0 + h, x0 + w - 1] = 1
    solid[62:66, x0] = solid[62:66, x0 + w - 1] = 0
    solid[y0, 100:104] = 0
    solid[y0 + h - 1, 100:104] = 0
    for x in list(range(72, 99, 4)) + list(range(106, 133, 4)):
        prop(
            rng.choice(["tree1", "tree3", "pine"]),
            x + rng.random(),
            47 + rng.random() * 1.4,
            (2, 1),
        )
    for x in list(range(72, 99, 4)) + list(range(106, 133, 4)):
        prop(rng.choice(["tree1", "tree2", "tree3"]), x + rng.random(), 83, (2, 1))
    for y in list(range(50, 61, 4)) + list(range(70, 82, 4)):
        prop("pine", 72.5, y, (1, 1))
        prop("tree2", 131, y, (1, 1))
    for k, x, y in (
        ("house1", 84, 59),
        ("house2", 118, 59),
        ("house3", 84, 78),
        ("house1", 120, 78),
    ):
        prop(k, x, y, (6, 3), (WARM, 110, 26, 1.1))
    prop("fountain", 102, 65, (4, 2), ((150, 210, 255), 110, 20, 0.8))
    for x, y in (
        (92, 61),
        (112, 61),
        (92, 68),
        (112, 68),
        (99, 52),
        (105, 52),
        (78, 61),
        (126, 61),
    ):
        prop("lamp", x, y, (1, 1), (WARM, 150, 44, 1.5))
    for x, y in ((80, 69), (96, 74), (110, 75), (90, 50), (114, 51), (124, 70)):
        prop("bush", x, y, (2, 1))
    prop("cab1", 97.5, 47.5, (2, 1), (PINK, 90, 30, 1.2))
    prop("cab2", 106.5, 47.5, (2, 1), (CYAN, 90, 30, 1.2))
    for yy in (62, 67.2):
        prop("arch", x0 + w - 0.5, yy)
        prop("arch", x0 + 0.5, yy)
    prop("archmoss", 102, y0 + h - 0.5)
    prop("bench", 99.5, 74, None, (WARM, 120, 18, 1.1))
    prop("flower_pale", 95.5, 72)
    prop("flower_pale", 108.5, 72)
    prop("spire", 76, 54, (2, 1))
    prop("spire", 127, 54, (2, 1))
    add_lamp("hub", 102, 74)

    # --- garden (Storybook Grove, south of hub: top-down twilight glade)
    gx0, gy0, gw, gh, _ = ZONES["garden"]
    for y, x in area(gx0, gy0, gw, gh):
        g[y, x] = pick(88, 89, 90, 91) if rng.random() > 0.08 else 94
    for y, x in area(100, gy0, 4, gh - 4):
        g[y, x] = pick(92, 93)
    for y, x in area(gx0 + 10, gy0 + 17, gw - 20, 4):
        g[y, x] = pick(92, 93)
    solid[gy0, gx0 : gx0 + gw] = solid[gy0 + gh - 1, gx0 : gx0 + gw] = 1
    solid[gy0 : gy0 + gh, gx0] = solid[gy0 : gy0 + gh, gx0 + gw - 1] = 1
    solid[gy0, 100:104] = 0
    for x in list(range(gx0 + 3, 99, 5)) + list(range(106, gx0 + gw - 3, 5)):
        prop("bigtree", x + rng.random(), gy0 + 4, (2, 1))
        prop("bigtree", x + rng.random(), gy0 + gh - 2, (2, 1))
    for y in range(gy0 + 8, gy0 + gh - 5, 6):
        prop("bigtree", gx0 + 3, y, (2, 1))
        prop("bigtree", gx0 + gw - 4, y, (2, 1))
    for x, y, k, col in (
        (84, gy0 + 12, "mush1", (90, 230, 220)),
        (120, gy0 + 12, "mush2", (230, 110, 210)),
        (84, gy0 + 28, "crystal1", VIOLET),
        (120, gy0 + 28, "crystal2", CYAN),
        (94, gy0 + 22, "mush2", (230, 110, 210)),
        (110, gy0 + 22, "mush1", (90, 230, 220)),
    ):
        prop(k, x, y, (1, 1), (col, 130, 20, 1.6))
    for fx, fy in ((97, gy0 + 16), (107, gy0 + 16), (89, gy0 + 24), (115, gy0 + 24)):
        prop("flower_pale", fx, fy, None, ((180, 245, 255), 85, 10, 0.9))
    prop("bench", 99.5, gy0 + 19, None, (WARM, 110, 16, 1.0))
    prop("spire", 80, gy0 + 18, (2, 1))
    prop("spire", 124, gy0 + 18, (2, 1))
    add_lamp("garden", 102, gy0 + 19)
    for fx, fy, fk in (
        (86, gy0 + 18, "soot"),
        (118, gy0 + 18, "soot"),
        (92, gy0 + 31, "tome"),
        (112, gy0 + 31, "tome"),
    ):
        add_foe("garden", fk, fx, fy)

    # --- retro (two districts: HD forms and Pocket forms)
    for name in ("retro", "pocket"):
        x0, y0, w, h, _ = ZONES[name]
        for y, x in area(x0, y0, w, h):
            g[y, x] = pick(16, 17, 18, 19) if rng.random() > 0.04 else 20
        for y, x in area(x0, 62, w, 4):
            g[y, x] = pick(22, 23, 24, 25)
        for yy in (y0, y0 + h - 1):
            solid[yy, x0 : x0 + w] = 1
            g[yy, x0 : x0 + w] = 26
    solid[44:84, 14] = 1
    g[44:84, 14] = 26
    for y, x in area(52, 45, 4, 38):
        g[y, x] = pick(22, 23, 24, 25)
    for k, x, y in (
        ("housegb", 46, 58),
        ("housegb", 62, 58),
        ("housegb", 46, 78),
        ("housegb", 62, 78),
        ("housegb", 24, 58),
        ("housegb", 24, 78),
    ):
        prop(k, x, y, (6, 3))
    for _ in range(26):
        x, y = (
            rng.integers(17, 68),
            int(rng.choice([rng.integers(47, 53), rng.integers(70, 83)])),
        )
        if not solid[y - 2 : y + 1, x - 2 : x + 3].any() and not 51 <= x <= 57:
            prop(rng.choice(["treegb", "bushgb"]), x, y, (1, 1))

    # --- maze: recursive backtracker, pitch 4 (3-wide corridors), plus extra loops
    x0, y0, w, h, _ = ZONES["maze"]
    cw, ch = 15, 8
    grid = np.ones((h, w), bool)
    seen = np.zeros((ch, cw), bool)

    def carve(cx, cy):
        grid[2 + cy * 4 : 5 + cy * 4, 2 + cx * 4 : 5 + cx * 4] = False

    def link(cx, cy, dx, dy):
        ya, yb = sorted((cy, cy + dy))
        xa, xb = sorted((cx, cx + dx))
        grid[2 + ya * 4 : 5 + yb * 4, 2 + xa * 4 : 5 + xb * 4] = False

    stack = [(7, 7)]
    seen[7, 7] = True
    carve(7, 7)
    while stack:
        cx, cy = stack[-1]
        nb = [
            (dx, dy)
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
            if 0 <= cx + dx < cw and 0 <= cy + dy < ch and not seen[cy + dy, cx + dx]
        ]
        if not nb:
            stack.pop()
            continue
        dx, dy = nb[rng.integers(len(nb))]
        seen[cy + dy, cx + dx] = True
        link(cx, cy, dx, dy)
        stack.append((cx + dx, cy + dy))
    for _ in range(34):
        cx, cy = rng.integers(0, cw - 1), rng.integers(0, ch - 1)
        link(cx, cy, *((1, 0) if rng.random() < 0.5 else (0, 1)))
    grid[32:36, 30:34] = False  # south gate, aligned with the hub avenue
    edges = []  # cell graph for the wisps: pairs of cell ids (cy * cw + cx)
    for cy in range(ch):
        for cx in range(cw):
            if cx + 1 < cw and not grid[3 + cy * 4, 5 + cx * 4]:
                edges.append([cy * cw + cx, cy * cw + cx + 1])
            if cy + 1 < ch and not grid[5 + cy * 4, 3 + cx * 4]:
                edges.append([cy * cw + cx, (cy + 1) * cw + cx])
    maze = {
        "cw": cw,
        "ch": ch,
        "x": x0 * T + 56,
        "y": y0 * T + 56,
        "pitch": 4 * T,
        "edges": edges,
    }
    pickups = []

    def pick_at(zone, k, px, py):
        pickups.append({"z": zone, "k": k, "x": int(px), "y": int(py)})

    for c in range(cw * ch):
        if c != 7 * cw + 7:  # not on the entrance
            pick_at("maze", "dot", maze["x"] + c % cw * 64, maze["y"] + c // cw * 64)
    for p, q in edges:
        pick_at(
            "maze",
            "dot",
            maze["x"] + (p % cw + q % cw) * 32,
            maze["y"] + (p // cw + q // cw) * 32,
        )
    spots = [
        (zz, x, y)
        for zz, xs, ys in (
            ("retro", range(40, 69), range(47, 82)),
            ("pocket", range(17, 36), range(47, 82)),
        )
        for x in xs
        for y in ys
        if not solid[y - 1 : y + 2, x - 1 : x + 2].any()
    ]
    for zz, n in (("retro", 5), ("pocket", 3)):
        own = [v for v in spots if v[0] == zz]
        for i in rng.choice(len(own), n, replace=False):
            pick_at(zz, "cart", own[i][1] * T + 8, own[i][2] * T + 8)
    # Garden collectibles (seeds) + Retro/Pocket lamp & foes
    gspots = [
        (x, y)
        for x in range(gx0 + 6, gx0 + gw - 6)
        for y in range(gy0 + 6, gy0 + gh - 6)
        if not solid[y - 1 : y + 2, x - 1 : x + 2].any()
    ]
    for i in rng.choice(len(gspots), 12, replace=False):
        pick_at("garden", "seed", gspots[i][0] * T + 8, gspots[i][1] * T + 8)
    add_lamp("retro", 54, 62)
    add_foe("retro", "soot", 46, 66)
    add_foe("retro", "tome", 60, 68)
    add_foe("pocket", "soot", 26, 66)

    for y, x in area(x0, y0, w, h):
        wall = grid[y - y0, x - x0]
        below = y - y0 + 1 < h and grid[y - y0 + 1, x - x0]
        g[y, x] = (36 if below else 37) if wall else pick(32, 33, 34, 35)
        solid[y, x] = int(wall)
    for cx, cy, c in (
        (1, 1, CYAN),
        (7, 3, PINK),
        (13, 1, VIOLET),
        (3, 6, PINK),
        (11, 6, CYAN),
    ):
        prop(
            "crystal1" if c == VIOLET else "crystal2" if c == CYAN else "cab1",
            x0 + 3.5 + cx * 4,
            y0 + 4 + cy * 4,
            None,
            (c, 130, 16, 1.6),
        )

    # --- side-view zones (8 seamless connected biomes)
    SIDE_SPEC = (
        ("side", 48, 51, 3, 54, "coin", "arch"),
        ("neon", 64, 67, 3, 70, "chip", "archneon"),
        ("fantasy", 80, 83, 3, 86, "seed", "archmoss"),
        ("wick", 96, 99, 2, 101, "ember", "arch"),
        ("roots", 102, 105, 2, 107, "ember", "archmoss"),
        ("archive", 108, 111, 2, 113, "ember", "archneon"),
        ("keep", 114, 117, 2, 119, "ember", "arch"),
        ("ash", 120, 123, 2, 125, "ember", "arch"),
    )
    RPROPS_DECO = {
        "wick": [
            ("col_wick", "rprops"),
            ("window0", "rprops"),
            ("window1", "rprops"),
            ("candles", "rprops"),
            ("statue", "rprops"),
            ("banner", "rprops"),
            ("spire", None),
            ("flower_pale", None),
        ],
        "roots": [
            ("fern", "rprops"),
            ("vine", "rprops"),
            ("vine2", "rprops"),
            ("mush1", None),
            ("mush2", None),
            ("flower_pale", None),
            ("spire", None),
        ],
        "archive": [
            ("col_archive", "rprops"),
            ("shelf", "rprops"),
            ("candles", "rprops"),
            ("statue", "rprops"),
            ("window0", "rprops"),
            ("spire", None),
        ],
        "keep": [
            ("col_keep", "rprops"),
            ("gear", "rprops"),
            ("gear2", "rprops"),
            ("banner", "rprops"),
            ("window1", "rprops"),
            ("spire", None),
        ],
        "ash": [
            ("col_ash", "rprops"),
            ("fern_ash", "rprops"),
            ("candles", "rprops"),
            ("statue", "rprops"),
            ("spire", None),
        ],
    }
    WORLD_DECO = {
        "side": [
            "tree1",
            "tree3",
            "bush",
            "rock",
            "crate",
            "tree2",
            "flower_pale",
            "spire",
        ],
        "neon": ["neon1", "neon2", "neon3", "lamp", "crate", "spire"],
        "fantasy": [
            "bigtree",
            "mush1",
            "mush2",
            "crystal1",
            "crystal2",
            "rockmoss",
            "bush",
            "flower_pale",
            "spire",
        ],
    }
    HANG_DECO = {
        "side": [("lantern_hang", None), ("silkweb", None), ("bell", None)],
        "neon": [("lantern_hang", None), ("chain", "rprops"), ("silkweb", None)],
        "fantasy": [("silkweb", None), ("vine", "rprops"), ("lantern_hang", None)],
        "wick": [
            ("bell", None),
            ("lantern_hang", None),
            ("silkweb", None),
            ("chain", "rprops"),
        ],
        "roots": [("vine", "rprops"), ("vine2", "rprops"), ("silkweb", None)],
        "archive": [("chain", "rprops"), ("lantern_hang", None), ("silkweb", None)],
        "keep": [("bell", None), ("chain", "rprops"), ("lantern_hang", None)],
        "ash": [("chain", "rprops"), ("bell", None), ("silkweb", None)],
    }
    BACK_PILLAR = {
        "side": ("spire", None),
        "neon": ("col_archive", "rprops"),
        "fantasy": ("spire", None),
        "wick": ("col_wick", "rprops"),
        "roots": ("col_wick", "rprops"),
        "archive": ("col_archive", "rprops"),
        "keep": ("col_keep", "rprops"),
        "ash": ("col_ash", "rprops"),
    }
    FOE_POOL = {
        "side": ["soot", "soot", "tome"],
        "neon": ["tome", "sentry", "soot"],
        "fantasy": ["spitter", "tome", "soot"],
        "wick": ["soot", "sentry", "tome"],
        "roots": ["spitter", "soot", "tome"],
        "archive": ["tome", "tome", "spitter"],
        "keep": ["sentry", "spitter", "tome"],
        "ash": ["sentry", "spitter", "tome"],
    }
    glow = {
        "neon1": (PINK, 150, 44, 1.9),
        "neon2": (CYAN, 150, 44, 1.9),
        "neon3": (VIOLET, 150, 44, 1.9),
        "lamp": (WARM, 130, 46, 1.4),
        "lantern_hang": (WARM, 135, -36, 1.5),
        "bell": (WARM, 110, -40, 1.1),
        "flower_pale": ((200, 245, 255), 85, 10, 1.0),
        "mush1": ((90, 230, 220), 115, 18, 1.7),
        "mush2": ((230, 110, 210), 115, 18, 1.7),
        "crystal1": (VIOLET, 125, 20, 1.6),
        "crystal2": (CYAN, 125, 20, 1.6),
        "candles": (WARM, 115, 16, 1.5),
        "window1": (WARM, 130, 36, 1.3),
    }

    for name, top, fill, fill_n, block, kind, border_arch in SIDE_SPEC:
        x0, y0, w, h, _ = ZONES[name]
        for x in range(x0, x0 + w):
            g[GROUND, x] = top + rng.integers(3)
            g[GROUND + 1 : y0 + h, x] = fill + rng.integers(
                0, fill_n, y0 + h - GROUND - 1
            )
            solid[GROUND : y0 + h, x] = 1
        solid[y0, x0 : x0 + w] = 1

        # Entrance sanctuary: checkpoint lamp + Hollow Knight bench + delicate flowers + border arch
        add_lamp(name, x0 + 9, GROUND)
        prop("bench", x0 + 12.5, GROUND, None, (WARM, 110, 14, 1.0), dy=1)
        prop("flower_pale", x0 + 6.5, GROUND, None, glow["flower_pale"], dy=1)
        prop(
            "lantern_hang", x0 + 11, GROUND - 12, None, glow["lantern_hang"], hang=True
        )
        prop(border_arch, x0 + 0.5, GROUND, dy=1)

        # Midground cathedral columns / spires spanning the biome for rich Hollow Knight depth
        pk, patl = BACK_PILLAR[name]
        for cx in range(x0 + 18, x0 + w - 10, 22):
            prop(pk, cx + 0.5, GROUND, None, None, dy=1, atlas=patl, back=True)
            if (cx // 22) % 2 == 0:
                prop(
                    "window1" if name in ("wick", "keep", "ash") else "window0",
                    cx + 11,
                    GROUND - 3,
                    None,
                    glow.get("window1") if name in ("wick", "keep", "ash") else None,
                    atlas="rprops",
                    back=True,
                )

        # Multi-tiered platforms, wall-jump pillars, and upper cathedral skywalks
        x = x0 + 18
        pits = []
        foe_xs = []
        skywalks = []
        while x < x0 + w - 16:
            n, up = int(rng.integers(5, 9)), int(rng.choice([4, 5, 7]))
            roll = rng.random()
            if roll < 0.28:  # raised stone ruin
                for yy in range(GROUND - 2, GROUND):
                    g[yy, x : x + n] = (
                        top + rng.integers(3) if yy == GROUND - 2 else fill
                    )
                    solid[yy, x : x + n] = 1
            elif roll < 0.44 and n >= 6:  # wall-jumpable pillar + upper balcony
                px = x + 1
                for yy in range(GROUND - 6, GROUND):
                    g[yy, px : px + 2] = fill
                    solid[yy, px : px + 2] = 1
                g[GROUND - 6, px : px + 2] = top
                # High balcony beside pillar
                g[GROUND - 9, px + 4 : px + 10] = block
                solid[GROUND - 9, px + 4 : px + 10] = 1
                skywalks.append((px + 4, 6, GROUND - 9))
            else:
                g[GROUND - up, x : x + n] = block
                solid[GROUND - up, x : x + n] = 1
                if up == 7:
                    g[GROUND - 4, x - 5 : x - 2] = block
                    solid[GROUND - 4, x - 5 : x - 2] = 1
                # Chance to spawn an upper cathedral skywalk (GROUND - 12) reachable by double-jump/wall-jump
                if up >= 5 and rng.random() < 0.45 and x + n + 8 < x0 + w - 16:
                    sw_len = int(rng.integers(8, 13))
                    sw_x = x + 2
                    g[GROUND - 12, sw_x : sw_x + sw_len] = block
                    solid[GROUND - 12, sw_x : sw_x + sw_len] = 1
                    skywalks.append((sw_x, sw_len, GROUND - 12))
            lift = GROUND - 2 if solid[GROUND - 2, x] else GROUND - up
            for k in range(n):
                pick_at(name, kind, (x + k) * T + 8, lift * T - 12)
            foe_xs.append((x + n // 2, lift if solid[GROUND - 2, x] else GROUND))
            gap = int(rng.integers(7, 15))
            if gap >= 8 and x + n + gap < x0 + w - 14:
                pits.append(x + n + gap // 2 - 1)
            x += n + gap

        # Decorate upper skywalks with bells, silkwebs, lanterns, candles & high-tier collectibles + flyers
        hpool = HANG_DECO[name]
        for idx, (sx, slen, sy) in enumerate(skywalks):
            for k in range(1, slen - 1, 2):
                pick_at(name, kind, (sx + k) * T + 8, sy * T - 14)
            hk, hatl = hpool[idx % len(hpool)]
            prop(hk, sx + slen / 2, sy + 1, None, glow.get(hk), atlas=hatl, hang=True)
            prop("candles", sx + 1.5, sy, None, glow["candles"], dy=1, atlas="rprops")
            if idx % 2 == 0:
                prop(
                    "bell" if name in ("wick", "keep", "ash") else "silkweb",
                    sx + slen - 2,
                    sy + 1,
                    None,
                    glow.get("bell") if name in ("wick", "keep", "ash") else None,
                    hang=True,
                )
            if idx % 2 == 1:
                add_foe(name, "tome", sx + slen / 2, sy)

        # High overhead hanging atmosphere (bells, silk webs, chains, vines) across the ceiling
        for hx in range(x0 + 14, x0 + w - 10, 16):
            hk, hatl = hpool[int(rng.integers(len(hpool)))]
            hy = GROUND - int(rng.integers(14, 19))
            prop(
                hk, hx + rng.random() * 2, hy, None, glow.get(hk), atlas=hatl, hang=True
            )

        for a in pits:  # dug last, and only where a full jump has head-room
            if solid[GROUND - 8 : GROUND, a - 5 : a + 8].any():
                continue
            g[GROUND : y0 + h, a : a + 3] = -1
            solid[GROUND : y0 + h, a : a + 3] = 0
            for k, dy in enumerate((34, 50, 50, 34)):
                pick_at(name, kind, (a + k) * T, GROUND * T - dy)

        # Place 7-8 enemies per biome on solid ground
        pool = FOE_POOL[name]
        for idx, (fx, fy) in enumerate(foe_xs[:8]):
            if solid[fy, fx - 1 : fx + 2].all() and not solid[fy - 2 : fy, fx].any():
                add_foe(name, pool[idx % len(pool)], fx + 0.5, fy)

        # Dense ground storytelling props
        for x in range(x0 + 5, x0 + w - 4, 5):
            xx = x + int(rng.integers(0, 3))
            if (
                solid[GROUND - 2 : GROUND, xx - 1 : xx + 2].any()
                or not solid[GROUND, xx - 2 : xx + 3].all()
            ):
                continue
            if abs(xx - (x0 + 9)) < 5:
                continue
            if name in RPROPS_DECO:
                k, atl = RPROPS_DECO[name][int(rng.integers(len(RPROPS_DECO[name])))]
                prop(k, xx + 0.5, GROUND, None, glow.get(k), dy=1, atlas=atl)
            else:
                k = str(rng.choice(WORLD_DECO[name]))
                prop(k, xx + 0.5, GROUND, None, glow.get(k), dy=1)

    end_x = 1170 + 148 - 1
    prop("bench", end_x - 6, GROUND, None, (WARM, 130, 14, 1.2), dy=1)
    prop("flower_pale", end_x - 9, GROUND, None, glow["flower_pale"], dy=1)
    prop("arch", end_x - 1, GROUND, dy=1)
    solid[26:84, end_x] = 1

    # No warp portals — every zone is reached by walking seamlessly!
    portals = []

    pickups = [p for p in pickups if not solid[p["y"] // T, p["x"] // T]]
    world = {
        "tile": T,
        "w": W,
        "h": H,
        "groundRow": GROUND,
        "ground": g.ravel().tolist(),
        "solid": solid.ravel().tolist(),
        "zones": [
            {
                "id": k,
                "x": v[0] * T,
                "y": v[1] * T,
                "w": v[2] * T,
                "h": v[3] * T,
                "mode": v[4],
            }
            for k, v in ZONES.items()
        ],
        "props": props,
        "lights": lights,
        "lamps": lamps,
        "foes": foes,
        "portals": portals,
        "pickups": pickups,
        "maze": maze,
        "spawn": [102 * T, 70 * T],
    }
    MAPS.mkdir(exist_ok=True)
    (MAPS / "world.json").write_text(json.dumps(world, separators=(",", ":")))
    return world


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    build_tiles()
    pos = build_props()
    build_backgrounds()
    w = build_map(pos)
    print(
        f"{len(pos)} props in atlas, {len(w['props'])} placed, {len(w['lights'])} lights, {len(w['portals'])} portals"
    )
    g = np.array(w["ground"]).reshape(H, W)  # every walkable tile must be drawn
    s = np.array(w["solid"]).reshape(H, W)
    top = [z for z in w["zones"] if z["mode"] == "top"]
    for z in top:
        a = np.s_[
            z["y"] // T : (z["y"] + z["h"]) // T, z["x"] // T : (z["x"] + z["w"]) // T
        ]
        print(
            f"  {z['id']}: void walkable tiles {int(((g[a] < 0) & (s[a] == 0)).sum())}"
        )
    # reachability on foot across all top-down zones from the spawn
    walk = np.zeros((H, W), bool)
    for z in top:
        walk[
            z["y"] // T : (z["y"] + z["h"]) // T, z["x"] // T : (z["x"] + z["w"]) // T
        ] = True
    lab, _ = ndi.label(walk & (s == 0))
    home = lab[w["spawn"][1] // T, w["spawn"][0] // T]
    for z in top:
        a = np.s_[
            z["y"] // T : (z["y"] + z["h"]) // T, z["x"] // T : (z["x"] + z["w"]) // T
        ]
        print(
            f"  {z['id']}: {(lab[a] == home).sum()}/{(s[a] == 0).sum()} walkable tiles reachable from spawn"
        )


if __name__ == "__main__":
    main()
