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
    "grass": ramp("132622", "1d382b", "2a4e33", "3f6a3f", "5a854d", "7ea362"),
    "leaf": ramp("0d1e20", "16332c", "224b35", "356840", "51864d", "7aa563"),
    "autumn": ramp("28121a", "4a1e26", "73302b", "9c4c30", "be723e", "daa15c"),
    "pine": ramp("0a1620", "112731", "1b3d40", "295651", "417463", "6a9b80"),
    "dirt": ramp("1f141c", "342126", "4f322f", "6e4a3d", "8f674e", "b28a66"),
    "stone": ramp("181a24", "282c3a", "3f4558", "5e667a", "848c9c", "b2b7b8"),
    "plaza": ramp("26222c", "3c3640", "574e54", "766a68", "97897e", "bab09e"),
    "wood": ramp("1a1016", "2e1b1f", "472a26", "653e31", "855a41", "a87c58"),
    "plaster": ramp("3c3338", "5c4f4c", "7f6e62", "a3917c", "c1b196", "dcd1b8"),
    "red": ramp("260f1a", "441824", "66242c", "8a3836", "ab5545", "c97e5e"),
    "blue": ramp("11162c", "1b2646", "283d62", "3c5a7d", "5b7f98", "88aab4"),
    "purple": ramp("18112b", "2a1d48", "412c68", "604288", "8463a8", "b090c8"),
    "gb": ramp("10131a", "262928", "3c413a", "565c52", "7e8577", "b4bbb0"),
    "steel": ramp("0b0d1a", "14182c", "222942", "35405c", "50607c", "7a8ea6"),
    "maze": ramp("0a0c1c", "131630", "1e244a", "2e386a", "46548e", "6c7eb8"),
    "moss": ramp("0d1e1a", "163326", "234b30", "38683a", "588848", "86af62"),
    "soil": ramp("120d18", "1e1622", "30222c", "463237", "624942", "826550"),
    "wick": ramp("141322", "222038", "343252", "4e4b73", "706c96", "9a96ba"),
    "archive": ramp("0d1c2e", "16304a", "234a6b", "35698f", "528cb0", "82b8d4"),
    "brass": ramp("2b1818", "4d2922", "75412b", "a36138", "cf8948", "f2ba68"),
    "ash": ramp("171012", "2b1b1c", "472a28", "6b3e34", "9c5941", "d67e4d"),
    "bone": ramp("222028", "3c3942", "5e5a60", "847f7e", "ada69e", "d8d1c2"),
    "gold": ramp("2c1c12", "54361c", "825626", "b57e36", "dfa952", "f7d888"),
}
WARM, CYAN, PINK, GREEN, VIOLET = (
    (255, 192, 108),
    (112, 212, 238),
    (218, 104, 152),
    (138, 224, 168),
    (168, 128, 232),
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
    grain = noise(T, T, 1.1)
    z = np.clip(gap, 0, 3)
    v = np.where(gap < 0.85, 0.16, 0.42 + 0.18 * tone + 0.08 * z + 0.08 * grain)
    rgb = shade(r, v.clip(0, 1))
    # Subtle moss/wear in recessed mortar cracks
    moss_m = (gap < 0.7) & (rng.random((T, T)) < 0.14)
    rgb[moss_m] = R["moss"][1]
    return rgb, z * 1.5


def t_brick(r, bw=8, bh=8, base=0.45):
    yy, xx = np.mgrid[:T, :T]
    row = yy // bh
    u, v_ = (xx + (row % 2) * bw // 2) % bw, yy % bh
    edge = (u == 0) | (v_ == 0)
    hi = (u == 1) | (v_ == 1)
    sh = (u == bw - 1) | (v_ == bh - 1)
    tone = rng.random((T, T))[row, ((xx + (row % 2) * bw // 2) // bw) % T]
    wear = noise(T, T, 1.2)
    v = np.where(
        edge,
        0.10,
        base + 0.22 * tone + 0.14 * hi - 0.10 * sh + 0.09 * wear,
    )
    # Occasional hairline fracture across ashlar stone
    crack = (wear < 0.07) & (~edge)
    v = np.where(crack, 0.14, v)
    return shade(r, v.clip(0, 1)), np.where(edge | crack, 0.0, 2.2)


def t_top(grass, soil):
    """Platform cap: weathered mossy/stone lip on top of the cliff fill."""
    rgb, z = t_fill(soil)
    for x in range(T):
        d = 5 + int(1.5 * np.sin(x * 1.1) + rng.integers(0, 2))
        for y in range(d):
            v = 0.92 - y * 0.13 + (0.06 if (x + y) % 3 == 0 else -0.04)
            rgb[y, x] = shade(grass, np.array([[v]]).clip(0, 1))[0, 0]
            z[y, x] = 4.2 - y * 0.45
        rgb[d, x] = soil[0]
        if d + 1 < T and rng.random() < 0.35:
            rgb[d + 1, x] = grass[1]
    return rgb, z


def t_fill(r):
    v = 0.20 + 0.32 * noise(T, T, 2.0)
    z = v * 4
    # Stratified rock ledges and fissures
    for y in (4, 10):
        v[y, :] -= 0.12
        z[y, :] -= 0.8
    for _ in range(3):
        x, y = rng.integers(1, 13), rng.integers(1, 13)
        v[y : y + 2, x : x + 3] += 0.20
        v[y + 2, x : x + 3] -= 0.12
        z[y : y + 2, x : x + 3] += 1.6
    return shade(r, v.clip(0, 1)), z


def t_panel(r, accent=None, top=False):
    """Carved storm-iron & stone flagstone with subtle alchemical rune inlay."""
    v = 0.36 + 0.12 * noise(T, T, 1.3)
    z = np.full((T, T), 2.2)
    v[0], v[:, 0], v[-1], v[:, -1] = 0.68, 0.56, 0.12, 0.18
    z[0] = z[-1] = z[:, 0] = z[:, -1] = 0
    # Carved inner bevel & corner iron studs
    v[2, 2:-2] -= 0.12
    v[-3, 2:-2] += 0.10
    for x, y in ((2, 2), (13, 2), (2, 13), (13, 13)):
        v[y, x] = 0.82
        z[y, x] = 3.2
    rgb = shade(r, v.clip(0, 1))
    if top and accent is not None:
        rgb[0] = np.array(accent) * 0.72 + np.array(r[-1]) * 0.28
        rgb[1] = np.array(accent) * 0.55
        rgb[2] = r[1]
    elif accent is not None:
        # Subtle etched alchemical glyph bar
        rgb[7:9, 5:11] = np.array(accent) * 0.45 + np.array(r[2]) * 0.55
    return rgb.clip(0, 255), z


def t_maze_wall(face):
    """Carved ossuary catacomb masonry (face = front wall, else flat vault top)."""
    yy, xx = np.mgrid[:T, :T]
    v = 0.46 + 0.12 * noise(T, T, 1.1)
    z = np.full((T, T), 3.0)
    if face:
        v -= np.linspace(0.0, 0.32, T)[:, None]
        mortar = (yy % 6 == 0) | (((xx + (yy // 6) * 4) % 8) == 0)
        v = np.where(mortar, 0.12, v)
        z = np.where(mortar, 0.5, 3.0)
        rgb = shade(R["maze"], v.clip(0, 1))
        # Subtle carved cornice trim at top of catacomb wall
        rgb[0] = R["bone"][4] * 0.65 + np.array((90, 115, 175)) * 0.35
        rgb[1] = R["maze"][4]
        rgb[2] = R["maze"][1]
    else:
        border = (xx == 0) | (xx == T - 1)
        rgb = shade(R["maze"], (v + 0.16).clip(0, 1))
        rgb[border] = R["maze"][4]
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
    """Weathered gothic stone-and-timber townhouse with arched lancet windows."""
    a = Art(w, h)
    ry = 50
    wallm = a.box(8, ry, w - 8, h - 2)
    yy, xx = np.mgrid[:h, :w]
    mortar = (yy >= ry) & ((yy % 7 == 0) | (((xx + (yy // 7) * 5) % 10) == 0))
    v = 0.64 - 0.24 * (yy < ry + 8) + 0.16 * noise(h, w, 1.6) - 0.16 * mortar - 0.12
    a.paint(wallm, shade(wall, v.clip(0, 1)), np.where(mortar, 2.5, 4.2))
    # Dark weathered timber framing & cross-braces
    for x in (8, 30, w - 34, w - 12):
        a.paint(
            a.box(x, ry, x + 4, h - 2),
            shade(R[timber], 0.30 + 0.28 * noise(h, w, 1)),
            5.5,
        )
    a.paint(
        a.box(8, ry + 20, w - 8, ry + 24),
        shade(R[timber], 0.35 + 0.2 * noise(h, w, 1)),
        5.5,
    )
    # Mossy ashlar stone plinth
    a.paint(
        a.box(6, h - 9, w - 6, h - 1),
        shade(R["stone"], 0.26 + 0.36 * noise(h, w, 1.1)),
        6,
    )
    a.paint(
        a.box(6, h - 10, w - 6, h - 9),
        shade(R["moss"], 0.35 + 0.3 * noise(h, w, 1)),
        6.2,
    )
    # Pointed gothic arched windows (candlelit amber glow + dark iron mullions)
    for x in (16, w - 28):
        arch_top = a.disc(x + 6, ry + 31, 6.5, 6) & (yy <= ry + 31)
        win_outer = a.box(x - 1, ry + 31, x + 13, ry + 44) | arch_top
        win_inner = a.box(x + 1, ry + 31, x + 11, ry + 42) | (
            a.disc(x + 6, ry + 31, 4.8, 4.5) & (yy <= ry + 31)
        )
        a.paint(win_outer, R["stone"][1], 6)
        a.paint(win_inner, np.array(lit, float) * 0.85, 3)
        a.paint(a.box(x + 5, ry + 27, x + 7, ry + 42), R["steel"][1], 6)
        a.paint(a.box(x + 1, ry + 35, x + 11, ry + 37), R["steel"][1], 6)
        a.paint(a.box(x - 2, ry + 43, x + 14, ry + 46), R["stone"][3], 7)
    # Heavy arched oak doorway with iron studs
    door_arch = a.disc(w / 2, ry + 31, 9, 7) & (yy <= ry + 31)
    a.paint(a.box(w / 2 - 9, ry + 31, w / 2 + 9, h - 2) | door_arch, R["stone"][1], 5)
    a.paint(
        a.box(w / 2 - 7, ry + 31, w / 2 + 7, h - 2)
        | (a.disc(w / 2, ry + 31, 7, 5) & (yy <= ry + 31)),
        shade(
            R[timber],
            0.38 + 0.25 * ((np.arange(w)[None] % 4 == 0) * -1.0).repeat(h, 0),
        ),
        3,
    )
    a.paint(a.disc(w / 2 + 4, ry + 40, 1.5), R["gold"][4], 6)
    # Steep gothic slate roof with weathered shingles & ridge finial
    for y in range(4, ry + 8):
        t = (y - 4) / (ry + 4)
        x0, x1 = int(w * 0.27 * (1 - t)), int(w - w * 0.27 * (1 - t))
        row, k = y // 6, y % 6
        u = (np.arange(w) + (row % 2) * 4) % 8
        v_r = (
            0.78
            - 0.44 * t
            + 0.10 * (k < 2)
            - 0.34 * (k == 5)
            - 0.20 * (u == 0)
            + 0.12 * rng.random(w)
        )
        m = np.zeros((h, w), bool)
        m[y, x0:x1] = True
        a.paint(
            m,
            shade(roof, np.tile(v_r, (h, 1)).clip(0, 1)),
            14 - 9 * t + (5 - k) * 0.4,
        )
    # Iron roof spirelet & weathered stone chimney
    a.paint(a.box(w // 2 - 1, 0, w // 2 + 1, 7), R["steel"][2], 12)
    a.paint(
        a.box(w - 30, 2, w - 20, 18),
        shade(R["stone"], 0.30 + 0.38 * noise(h, w, 1)),
        10,
    )
    a.paint(a.box(w - 31, 1, w - 19, 4), R["stone"][3], 11)
    return a.outline()


def lamp():
    """Ornate wrought-iron gothic streetlamp with warm amber flame."""
    a = Art(20, 56)
    a.paint(
        a.box(9, 15, 12, 54),
        shade(R["steel"], np.tile(np.linspace(0.9, 0.25, 20), (56, 1))),
        2,
    )
    a.paint(a.box(6, 51, 15, 55), R["steel"][2], 3)
    a.paint(a.box(7, 46, 14, 51), R["steel"][3], 3)
    # Lantern cage with pointed finial
    a.paint(a.box(5, 5, 16, 16), R["steel"][1], 3)
    a.paint(a.box(6, 7, 15, 14), np.array((255, 214, 132.0)), 4)
    a.paint(a.disc(10.5, 10.5, 2.5), np.array((255, 248, 210.0)), 5)
    a.paint(a.box(4, 4, 17, 6), R["steel"][3], 4)
    a.paint(a.box(8, 2, 13, 4), R["steel"][2], 4)
    a.paint(a.box(10, 0, 11, 2), R["steel"][4], 4)
    return a.outline()


def fountain():
    """Cracked Monarch's Basin: weathered tiered stone fountain with broken finial."""
    w, h = 72, 64
    a = Art(w, h)
    a.paint(
        a.disc(36, 47, 34, 15),
        shade(R["stone"], 0.42 + 0.28 * noise(h, w, 1.4)),
        4,
    )
    a.paint(
        a.disc(36, 44, 29, 11),
        shade(R["blue"], 0.32 + 0.35 * noise(h, w, 1.5)),
        2,
    )
    # Cracked central pedestal & moss patches
    a.paint(
        a.box(31, 16, 41, 45),
        shade(R["stone"], 0.35 + 0.3 * noise(h, w, 1.1)),
        5,
    )
    a.paint(a.disc(36, 22, 15, 5), shade(R["stone"], 0.55 + 0.2 * noise(h, w, 1)), 6)
    a.paint(a.disc(36, 20, 11, 3), shade(R["blue"], np.full((h, w), 0.65)), 5)
    # Weathered statue bust on top + creeping moss
    a.blob(36, 12, 6, R["bone"], squash=1.15)
    a.paint(a.box(33, 6, 39, 9), R["gold"][3], 7)  # tarnished crown
    a.blob(14, 49, 4.5, R["moss"], base=0.1)
    a.blob(58, 45, 3.8, R["moss"], base=0.1)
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
    """Weathered pointed gothic gateway arch with keystone & warm sconce."""
    w, h = 44, 112
    a = Art(w, h)
    yy, xx = np.mgrid[:h, :w]
    v = 0.36 + 0.24 * noise(h, w, 1.2)
    for y in range(0, h, 8):
        v[y] -= 0.28
    # Left & right stone piers + overhead arch span
    left_pier = a.box(4, 10, 14, h - 1)
    right_pier = a.box(w - 14, 10, w - 4, h - 1)
    lintel = a.box(2, 4, w - 2, 26)
    opening = (yy >= 24) & (xx >= 14) & (xx < w - 14)
    arch_cut = a.disc(w / 2, 26, 10, 14) & (yy <= 26)
    stone_m = (left_pier | right_pier | lintel) & ~(opening | arch_cut)
    a.paint(stone_m, shade(r, v.clip(0, 1)), 5)
    # Stepped cornice & plinth caps
    a.paint(a.box(0, 0, w, 6), shade(r, 0.72 + 0.15 * noise(h, w, 1)), 7)
    a.paint(
        a.box(2, h - 7, 16, h - 1) | a.box(w - 16, h - 7, w - 2, h - 1),
        shade(r, np.full((h, w), 0.45)),
        7,
    )
    # Carved keystone & hanging warm rune-sconce
    a.paint(
        a.box(w // 2 - 3, 7, w // 2 + 3, 14), shade(R["gold"], np.full((h, w), 0.55)), 8
    )
    a.paint(a.disc(w / 2, 18, 3.2), np.array(WARM, float), 8)
    return a.outline()


def sign_neon(col, kind, w=40, h=64):
    """Stormglass Obelisk: alchemical iron-and-glass spire cradling bound starlight."""
    a = Art(w, h)
    yy, xx = np.mgrid[:h, :w]
    c = np.array(col, float)
    # Stepped dark iron & stone plinth
    a.paint(
        a.box(10, h - 8, w - 10, h - 1),
        shade(R["stone"], 0.35 + 0.2 * noise(h, w, 1)),
        4,
    )
    a.paint(
        a.box(14, h - 16, w - 14, h - 8),
        shade(R["steel"], 0.4 + 0.2 * noise(h, w, 1)),
        4,
    )
    # Tall wrought-iron cradle spire
    a.paint(
        a.box(17, 18, 23, h - 14), shade(R["steel"], 0.45 + 0.2 * noise(h, w, 1)), 3
    )
    # Ornate iron cage rings framing the stormglass crystal
    a.paint(a.box(10, 10, 13, 38) | a.box(27, 10, 30, 38), R["steel"][2], 5)
    a.paint(a.box(9, 8, 31, 11) | a.box(9, 37, 31, 40), R["steel"][4], 6)
    # Glowing faceted stormglass prism inside the iron cage
    prism = (
        (np.abs(xx - 20) <= np.clip(9 - np.abs(yy - 24) * 0.55, 0, 9))
        & (yy >= 11)
        & (yy <= 37)
    )
    glow_v = 0.45 + 0.55 * (1 - np.abs(xx - 19) / 10.0)
    a.paint(prism, (c[None, None] * glow_v[..., None]).clip(0, 255), 6)
    a.paint(a.disc(20, 23, 3.5), np.clip(c * 0.5 + 140, 0, 255), 7)
    # Spire finial tip (varies slightly by kind)
    a.paint(a.box(19, 1, 21, 9), R["steel"][4], 5)
    if kind == 1:
        a.paint(a.disc(20, 6, 4.5) & ~a.disc(20, 6, 2.5), R["gold"][4], 6)
    elif kind == 2:
        a.paint(a.box(13, 4, 27, 6), R["steel"][3], 5)
    return a.outline()


def cabinet(col):
    """Ossuary Reliquary Alcove: carved stone niche holding a glowing memory-urn."""
    a = Art(28, 48)
    yy, xx = np.mgrid[:48, :28]
    # Stepped carved stone monument frame
    a.paint(a.box(2, 6, 26, 46), shade(R["stone"], 0.34 + 0.24 * noise(48, 28, 1.2)), 4)
    a.paint(a.box(0, 42, 28, 47), shade(R["stone"], np.full((48, 28), 0.48)), 5)
    a.paint(a.box(4, 2, 24, 7), shade(R["stone"], np.full((48, 28), 0.62)), 5)
    # Recessed pointed niche
    niche = a.box(6, 14, 22, 34) | (a.disc(14, 14, 8, 7) & (yy <= 14))
    a.paint(niche, R["maze"][0], 1)
    # Glowing urn / vessel inside niche
    c = np.array(col, float)
    a.paint(a.disc(14, 26, 5.2, 6.5), np.clip(c * 0.72, 0, 255), 3)
    a.paint(a.disc(14, 24, 2.8, 3.5), np.clip(c * 0.4 + 150, 0, 255), 4)
    a.paint(a.box(11, 18, 17, 20), R["gold"][3], 4)
    # Tiny votive candle on ledge
    a.paint(a.box(8, 35, 10, 39), R["bone"][5], 5)
    a.paint(a.disc(9, 34, 1.4), np.array(WARM, float), 6)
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
    if kind == "coin":  # Tallow Coin (tarnished stamped kingdom coin)
        a.paint(a.disc(8, 8, 5.5), R["gold"][3], 3)
        a.paint(a.disc(8, 8, 3.8), R["gold"][5], 4)
        a.paint(a.box(7, 5, 9, 11), R["gold"][2], 4)
    elif kind == "chip":  # Stormglass Shard (faceted glowing crystal)
        yy, xx = np.mgrid[:16, :16]
        shard = (np.abs(xx - 8) + np.abs(yy - 8) * 0.75) <= 5.5
        a.paint(shard, np.array(CYAN, float) * 0.78, 3)
        a.paint(
            shard & (xx <= 8), np.clip(np.array(CYAN, float) * 0.6 + 110, 0, 255), 5
        )
        a.paint(a.disc(7, 7, 1.8), (240, 252, 255), 6)
    elif kind == "seed":  # Pale Seed
        a.blob(
            8,
            9,
            5.2,
            np.array(
                [(30, 110, 90), (60, 180, 140), (150, 235, 185), (240, 255, 230)], float
            ),
            squash=1.1,
            base=0.15,
        )
        a.paint(a.box(7, 1, 9, 4), np.array((120, 195, 110.0)), 2)
    else:  # Sealed Stone Tablet (replaces cartridge)
        a.paint(a.box(3, 1, 13, 15), R["bone"][3], 3)
        a.paint(a.box(4, 2, 12, 14), R["bone"][4], 4)
        a.paint(
            a.box(5, 4, 11, 5) | a.box(5, 7, 10, 8) | a.box(5, 10, 11, 11),
            R["bone"][1],
            2,
        )
        a.paint(a.disc(8, 13, 1.3), R["gold"][4], 5)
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


def fallen_statue():
    """Weathered kneeling stone knight/monarch statue with resting greatsword."""
    w, h = 56, 68
    a = Art(w, h)
    yy, xx = np.mgrid[:h, :w]
    v = 0.42 + 0.25 * noise(h, w, 1.4)
    # Cracked stepped stone plinth
    a.paint(a.box(4, 56, 52, 67), shade(R["stone"], v.clip(0, 1)), 4)
    a.paint(a.box(8, 52, 48, 57), shade(R["stone"], (v + 0.1).clip(0, 1)), 5)
    # Draped stone cloak & kneeling torso
    cloak = (yy >= 24) & (yy < 54) & (np.abs(xx - 28) <= 8 + (yy - 24) * 0.42)
    a.paint(cloak, shade(R["bone"], (v - 0.08 * ((xx - 28) / 16.0)).clip(0, 1)), 6)
    # Bowed armored helm & pauldrons
    a.blob(28, 19, 7.5, R["bone"], squash=1.1)
    a.paint(a.box(24, 18, 32, 20), R["stone"][0], 7)  # visor slit
    a.paint(a.box(25, 10, 31, 13), R["gold"][3], 7)  # weathered crown
    a.blob(19, 28, 6.5, R["bone"])
    a.blob(37, 28, 6.5, R["bone"])
    # Greatsword planted vertically in front of the kneeling figure
    a.paint(a.box(26, 26, 30, 55), shade(R["steel"], 0.45 + 0.25 * noise(h, w, 1)), 8)
    a.paint(a.box(20, 29, 36, 32), R["steel"][4], 9)
    a.paint(a.disc(28, 25, 2.2), R["gold"][4], 9)
    # Creeping moss on shoulder & plinth
    a.blob(18, 25, 3.8, R["moss"], base=0.1)
    a.blob(12, 57, 4.2, R["moss"], base=0.1)
    a.blob(44, 58, 3.5, R["moss"], base=0.1)
    return a.outline()


def titan_blade():
    """Colossal ancient greatsword embedded in mossy stone with tattered cloth."""
    w, h = 44, 92
    a = Art(w, h)
    yy, xx = np.mgrid[:h, :w]
    # Mossy rock mound at base
    a.blob(22, 82, 16, R["stone"], squash=0.55)
    a.blob(15, 80, 9, R["moss"], squash=0.6)
    a.blob(30, 81, 8, R["moss"], squash=0.6)
    # Broad weathered steel blade slightly tilted
    cx = 22.0 + (yy - 50) * 0.08
    blade = (
        (yy >= 24)
        & (yy <= 80)
        & (np.abs(xx - cx) <= np.clip(5.2 - (yy - 24) * 0.03, 2.5, 5.2))
    )
    side_shade = np.where(xx < cx, 0.72, 0.36) + 0.14 * noise(h, w, 1.3)
    a.paint(blade, shade(R["steel"], side_shade.clip(0, 1)), 6)
    # Central fuller groove
    a.paint((yy >= 28) & (yy <= 70) & (np.abs(xx - cx) < 1.0), R["steel"][1], 5)
    # Heavy crossguard & leather-wrapped hilt + pommel
    a.paint(a.box(9, 22, 35, 26), shade(R["steel"], 0.52 + 0.2 * noise(h, w, 1)), 8)
    a.paint(a.box(19, 8, 24, 22), shade(R["wood"], 0.4 + 0.2 * noise(h, w, 1)), 7)
    a.paint(a.disc(21.5, 6, 3.8), R["gold"][4], 8)
    # Tattered crimson pilgrim cloth fluttering from crossguard
    cloth = (
        (yy >= 26)
        & (yy <= 48)
        & (xx >= 26)
        & (xx <= 38 + np.sin(yy * 0.25) * 3)
        & (xx - 26 <= 11 - (yy - 26) * 0.35)
    )
    a.paint(cloth, shade(R["red"], 0.48 + 0.2 * noise(h, w, 1)), 7)
    return a.outline()


def pilgrim_campfire():
    """Smoldering pilgrim's campfire ringed by stones, warm embers, and traveler's pack."""
    w, h = 44, 32
    a = Art(w, h)
    # Stone hearth ring
    for sx, sy in ((11, 25), (17, 27), (24, 27), (30, 25), (14, 22), (27, 22)):
        a.blob(sx, sy, 3.6, R["stone"], squash=0.75)
    # Crossed charred logs
    a.paint(a.box(14, 21, 27, 25), R["wood"][1], 4)
    a.paint(a.box(16, 19, 25, 23), R["wood"][2], 5)
    # Glowing ember heart & flickering flame tongue
    a.paint(a.disc(20.5, 22, 5, 3), np.array((235, 112, 44.0)), 6)
    a.paint(a.disc(20.5, 19, 3.6, 4.5), np.array(WARM, float), 7)
    a.paint(a.disc(20.5, 18, 1.8, 2.5), np.array((255, 250, 215.0)), 8)
    # Weathered leather pack & small bedroll resting beside the fire
    a.blob(36, 23, 5.5, R["wood"], squash=0.85)
    a.paint(a.box(32, 22, 40, 24), R["gold"][3], 6)
    a.paint(a.box(5, 22, 10, 27), R["red"][2], 4)
    return a.outline()


def chapel_ruin():
    """Collapsed gothic wayside chapel with shattered pointed arch, broken lancet & ivy."""
    w, h = 96, 112
    a = Art(w, h)
    yy, xx = np.mgrid[:h, :w]
    v = 0.38 + 0.24 * noise(h, w, 1.5)
    mortar = (yy % 8 == 0) | (((xx + (yy // 8) * 5) % 10) == 0)
    v = np.where(mortar, 0.14, v)
    # Jagged ruined silhouette (higher on left gable, crumbled on right)
    ruin_top = np.where(
        xx < 52,
        18 + np.abs(xx - 30) * 0.9,
        42 + (xx - 52) * 0.65 + np.sin(xx * 0.35) * 6,
    )
    wall = (xx >= 8) & (xx <= 88) & (yy >= ruin_top) & (yy < 108)
    # Pointed doorway opening in center-left
    door = (xx >= 24) & (xx <= 44) & (yy >= 68) & (yy < 108)
    door_arch = a.disc(34, 68, 10, 14) & (yy <= 68)
    # Shattered lancet window on right
    win = (xx >= 58) & (xx <= 70) & (yy >= 66) & (yy <= 88)
    a.paint(
        wall & ~(door | door_arch | win),
        shade(R["stone"], v.clip(0, 1)),
        np.where(mortar, 2, 5),
    )
    # Dark interior shadow & faint stained-glass shard in lancet
    a.paint(door | door_arch, R["wick"][0], 1)
    a.paint(win, R["blue"][2], 2)
    a.paint(win & (yy > 76), R["gold"][3] * 0.8, 2)
    # Fallen rubble & mossy plinth
    a.paint(a.box(6, 104, 90, 110), shade(R["stone"], 0.32 + 0.25 * noise(h, w, 1)), 6)
    for rx, ry, rr in ((16, 105, 6), (78, 104, 7), (84, 106, 5), (50, 106, 4.5)):
        a.blob(rx, ry, rr, R["stone"], squash=0.65)
    # Hanging ivy & moss along broken gable
    for ix, iy, ir in ((14, 48, 6), (18, 62, 5), (48, 42, 6), (72, 64, 5), (62, 98, 5)):
        a.blob(ix, iy, ir, R["moss"], base=0.1)
    return a.outline()


def broken_aqueduct():
    """Weathered limestone aqueduct span with one intact arch and a crumbled edge."""
    w, h = 88, 108
    a = Art(w, h)
    yy, xx = np.mgrid[:h, :w]
    v = 0.44 + 0.22 * noise(h, w, 1.4)
    mortar = (yy % 8 == 0) | (((xx + (yy // 8) * 6) % 12) == 0)
    v = np.where(mortar, 0.14, v)
    # Upper aqueduct channel (broken off at right side x > 74)
    top_edge = np.where(xx < 68, 14, 14 + (xx - 68) * 1.4)
    body = (xx >= 4) & (xx <= 82) & (yy >= top_edge) & (yy < 106)
    # Large semicircular aqueduct archway opening
    arch_open = ((xx >= 22) & (xx <= 58) & (yy >= 48)) | (
        a.disc(40, 48, 18, 18) & (yy <= 48)
    )
    # Right side collapsed beyond pier
    right_cut = (xx > 72) & (yy > 34)
    m = body & ~arch_open & ~right_cut
    a.paint(m, shade(R["plaza"], v.clip(0, 1)), np.where(mortar, 2, 5))
    # Cornice molding along top channel
    a.paint(
        (xx >= 2) & (xx <= 68) & (yy >= 12) & (yy <= 17),
        shade(R["plaza"], np.full((h, w), 0.72)),
        7,
    )
    # Creeping moss draping from the arch crown
    for mx, my, mr in (
        (26, 20, 5),
        (40, 28, 4.5),
        (56, 24, 5),
        (14, 96, 5),
        (66, 98, 5),
    ):
        a.blob(mx, my, mr, R["moss"], base=0.1)
    return a.outline()


def gravestone():
    """Cluster of tilted weathered gravestones and a mossy stone cross."""
    w, h = 34, 36
    a = Art(w, h)
    yy, xx = np.mgrid[:h, :w]
    v = 0.42 + 0.25 * noise(h, w, 1.2)
    # Main rounded headstone (slightly tilted)
    tilt = (yy - 34) * 0.12
    stone1 = ((yy >= 12) & (yy < 34) & (np.abs(xx - (13 + tilt)) <= 6)) | a.disc(
        11, 13, 6
    )
    a.paint(stone1, shade(R["stone"], v.clip(0, 1)), 5)
    # Weathered stone cross behind/right
    a.paint(
        a.box(22, 7, 26, 34) | a.box(17, 13, 31, 17), shade(R["bone"], v.clip(0, 1)), 4
    )
    # Mossy turf & tiny pale grave-flower at base
    a.blob(17, 33, 12, R["moss"], squash=0.35)
    a.paint(a.disc(8, 30, 1.6), (220, 242, 248), 7)
    return a.outline()


def iron_brazier():
    """Wrought-iron tripod brazier burning with warm amber embers."""
    w, h = 28, 44
    a = Art(w, h)
    # Iron tripod legs & ring
    a.paint(a.box(12, 18, 16, 42), R["steel"][2], 4)
    a.paint(a.box(7, 34, 11, 43) | a.box(17, 34, 21, 43), R["steel"][1], 3)
    # Flared iron bowl
    a.paint(a.box(5, 13, 23, 21), shade(R["steel"], 0.35 + 0.25 * noise(h, w, 1)), 6)
    a.paint(a.box(3, 12, 25, 15), R["steel"][4], 7)
    # Glowing coal bed & fire tongue
    a.paint(a.disc(14, 12, 7, 3.5), np.array((230, 96, 40.0)), 6)
    a.paint(a.disc(14, 9, 4.5, 5.2), np.array(WARM, float), 7)
    a.paint(a.disc(14, 8, 2.2, 3), np.array((255, 250, 215.0)), 8)
    return a.outline()


def waystone():
    """Moss-covered carved directional milestone with faint chiseled runes."""
    w, h = 26, 50
    a = Art(w, h)
    yy, xx = np.mgrid[:h, :w]
    v = 0.44 + 0.24 * noise(h, w, 1.3)
    m = (yy >= 8) & (yy < 48) & (np.abs(xx - 13) <= np.clip(5 + (yy - 8) * 0.14, 5, 9))
    a.paint(m, shade(R["stone"], v.clip(0, 1)), 5)
    # Chiseled rune lines
    for y in (18, 24, 30):
        a.paint(a.box(10, y, 16, y + 1), R["stone"][1], 3)
    a.paint(a.disc(13, 13, 2.2), R["gold"][4], 6)
    a.blob(9, 44, 4.5, R["moss"], base=0.1)
    return a.outline()


def tattered_banner():
    """Weathered crimson kingdom standard on a crooked iron spear-pole."""
    w, h = 26, 64
    a = Art(w, h)
    yy, xx = np.mgrid[:h, :w]
    # Iron pole & finial
    a.paint(a.box(12, 2, 14, 62), R["steel"][3], 4)
    a.paint(a.box(4, 10, 22, 12), R["steel"][4], 5)
    a.paint(a.disc(13, 3, 2.2), R["gold"][4], 6)
    # Ragged hanging banner cloth
    hem = 50 - np.abs(xx - 13) * 0.9 + np.sin(xx * 0.9) * 3
    cloth = (xx >= 6) & (xx <= 20) & (yy >= 12) & (yy <= hem)
    a.paint(cloth, shade(R["red"], 0.42 + 0.2 * noise(h, w, 1.2)), 5)
    # Tarnished gold flame emblem
    a.paint(a.disc(13, 25, 3, 5), R["gold"][4], 6)
    return a.outline()


def dead_tree():
    """Twisted, leafless ash-gray dead oak with gnarled branches."""
    w, h = 64, 84
    a = Art(w, h)
    yy, xx = np.mgrid[:h, :w]
    # Crooked trunk
    cx = 32 + np.sin(yy * 0.08) * 3.5
    trunk = (yy >= 34) & (yy < 82) & (np.abs(xx - cx) <= 3.2 + (yy - 34) * 0.1)
    a.paint(trunk, shade(R["gb"], 0.25 + 0.25 * noise(h, w, 1.2)), 4)
    # Gnarled bare limbs radiating upward
    branches = [
        (32, 42, 12, 18, 2.5),
        (32, 46, 52, 20, 2.5),
        (31, 36, 22, 8, 2.0),
        (33, 38, 44, 10, 2.0),
        (20, 28, 8, 26, 1.5),
        (44, 30, 58, 28, 1.5),
    ]
    for x0, y0, x1, y1, rad in branches:
        for t in np.linspace(0, 1, 28):
            bx = x0 + (x1 - x0) * t + np.sin(t * 5) * 1.5
            by = y0 + (y1 - y0) * t
            a.paint(a.disc(bx, by, max(1.0, rad * (1 - t * 0.55))), R["gb"][2], 4)
    return a.outline()


def cypress():
    """Tall wind-bent dark gothic cypress tree."""
    w, h = 36, 96
    a = Art(w, h)
    a.paint(a.box(16, 76, 20, 94), shade(R["wood"], 0.3 + 0.2 * noise(h, w, 1)), 2)
    for i in range(14):
        t = i / 13.0
        cy = 10 + t * 68
        sway = (1 - t) * 3.5
        rad = 3.5 + np.sin(t * np.pi) * 8.5
        a.blob(18 + sway, cy, rad, R["pine"], squash=0.85)
    return a.outline()


def lore_stele(lit=False):
    """Interactive inscribed lore monolith (dormant or awakened glow)."""
    w, h = 32, 60
    a = Art(w, h)
    yy, xx = np.mgrid[:h, :w]
    v = 0.34 + 0.22 * noise(h, w, 1.3)
    # Stepped altar base
    a.paint(a.box(3, 52, 29, 59), shade(R["stone"], v.clip(0, 1)), 4)
    a.paint(a.box(6, 47, 26, 53), shade(R["stone"], (v + 0.1).clip(0, 1)), 5)
    # Tapered carved obsidian/slate stele
    half = np.clip(5 + (yy - 6) * 0.12, 4, 9.5)
    stele = (yy >= 6) & (yy < 48) & (np.abs(xx - 16) <= half)
    a.paint(stele, shade(R["wick"], v.clip(0, 1)), 6)
    # Pointed cap & gold trim
    a.paint((yy >= 3) & (yy < 9) & (np.abs(xx - 16) <= (yy - 2)), R["wick"][4], 7)
    # Etched vertical rune script (pale dormant vs warm golden awakened)
    rune_col = np.array((255, 224, 146.0)) if lit else np.array((155, 170, 198.0))
    a.paint(a.disc(16, 15, 3.0), rune_col, 8)
    for y in (22, 27, 32, 37, 41):
        span = 4 if y % 2 == 0 else 3
        a.paint(
            a.box(16 - span, y, 16 + span, y + 2), rune_col * (1.0 if lit else 0.72), 7
        )
    if lit:
        a.paint(a.disc(16, 15, 1.5), (255, 252, 232), 9)
    return a.outline()


def mural_tablet():
    """Carved stone relief mural depicting the waning sun and kneeling pilgrims."""
    w, h = 52, 48
    a = Art(w, h)
    yy, xx = np.mgrid[:h, :w]
    v = 0.40 + 0.22 * noise(h, w, 1.3)
    # Framed stone relief slab
    a.paint(a.box(2, 4, 50, 46), shade(R["plaza"], v.clip(0, 1)), 5)
    a.paint(a.box(6, 8, 46, 42), shade(R["stone"], (v - 0.12).clip(0, 1)), 3)
    # Carved waning sun & rays
    a.paint(a.disc(26, 19, 6), R["gold"][4], 5)
    a.paint(a.disc(28, 18, 4), R["stone"][1], 4)
    # Two carved kneeling figures below
    for fx in (16, 36):
        a.paint(a.disc(fx, 30, 2.5), R["bone"][4], 5)
        a.paint(a.box(fx - 3, 33, fx + 3, 40), R["bone"][3], 5)
    a.blob(8, 42, 4, R["moss"], base=0.1)
    return a.outline()


def build_props():
    P = {
        "tree1": tree(R["leaf"]),
        "tree2": tree(R["autumn"], 60, 80),
        "tree3": tree(R["leaf"], 72, 96, 42),
        "treegb": tree(R["gb"], 56, 76),
        "pine": pine(),
        "cypress": cypress(),
        "dead_tree": dead_tree(),
        "bush": bush(R["leaf"]),
        "bushgb": bush(R["gb"]),
        "bigtree": tree(R["moss"], 104, 150, 170),
        "rock": rock(),
        "rockmoss": rock(R["moss"]),
        "house1": house(R["red"], R["plaster"]),
        "house2": house(R["blue"], R["plaster"], 112, 104),
        "house3": house(R["purple"], R["plaster"]),
        "housegb": house(R["gb"][:5], R["gb"], timber="gb", lit=(210, 218, 200)),
        "chapel_ruin": chapel_ruin(),
        "broken_aqueduct": broken_aqueduct(),
        "fallen_statue": fallen_statue(),
        "titan_blade": titan_blade(),
        "pilgrim_campfire": pilgrim_campfire(),
        "gravestone": gravestone(),
        "iron_brazier": iron_brazier(),
        "waystone": waystone(),
        "tattered_banner": tattered_banner(),
        "mural_tablet": mural_tablet(),
        "lore_stele0": lore_stele(False),
        "lore_stele1": lore_stele(True),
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
        "mush2": mushroom((205, 118, 195)),
        "crystal1": crystal(VIOLET),
        "crystal2": crystal(CYAN),
        "neon1": sign_neon(PINK, 0),
        "neon2": sign_neon(CYAN, 1),
        "neon3": sign_neon(VIOLET, 2),
        "wisp0": wisp((235, 128, 128)),
        "wisp1": wisp((120, 212, 238)),
        "wisp2": wisp((175, 228, 145)),
        "wisp0b": wisp((235, 128, 128), True),
        "wisp1b": wisp((120, 212, 238), True),
        "wisp2b": wisp((175, 228, 145), True),
        **{k: pickup(k) for k in ("dot", "coin", "chip", "seed", "cart")},
        "p_hub": portal(WARM),
        "p_retro": portal((170, 200, 150)),
        "p_maze": portal((110, 120, 255)),
        "p_side": portal((120, 220, 120)),
        "p_neon": portal(PINK),
        "p_fantasy": portal((90, 230, 200)),
    }
    W = 768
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


def aqueduct_bg(base, r, seed, span=76, floor=512):
    """Distant weathered stone aqueduct arches & ruined watchtowers."""
    im = np.zeros((512, 512, 4))
    g = np.random.default_rng(seed)
    yy, xx = np.mgrid[:512, :512]
    # Broken spans: some sections crumble lower
    for x0 in range(0, 512, span):
        broken = g.random() < 0.28
        top = base + (int(g.integers(24, 58)) if broken else 0)
        arch_r = span // 2 - 9
        cx = x0 + span // 2
        arch_y = base + 56
        in_span = (xx >= x0) & (xx < min(512, x0 + span)) & (yy >= top) & (yy < floor)
        opening = (
            (xx >= cx - arch_r) & (xx <= cx + arch_r) & (yy >= arch_y) & (yy < floor)
        ) | ((np.hypot(xx - cx, yy - arch_y) <= arch_r) & (yy <= arch_y))
        m = in_span & ~opening
        col = shade(
            r,
            (
                0.28
                + 0.16 * (yy - top) / max(1, floor - top)
                + 0.08 * noise(512, 512, 2.0)
            ).clip(0, 1),
        )
        im[m, :3] = col[m]
        im[m, 3] = 255
        if not broken:
            # Subtle cornice rim
            rim = (xx >= x0) & (xx < min(512, x0 + span)) & (yy >= top) & (yy < top + 4)
            im[rim, :3] = r[3]
            im[rim, 3] = 255
    return im


def gothic_city(base, r, seed, windows, hmin, hmax, wmin, wmax):
    """Gothic cathedral spires, bell-towers & lancet stained-glass silhouettes."""
    im = np.zeros((512, 512, 4))
    g = np.random.default_rng(seed)
    x = 0
    while x < 512:
        w = min(int(g.integers(wmin, wmax)), 512 - x)
        h = int(g.integers(hmin, hmax))
        y0 = max(24, base - h)
        col = r[int(g.integers(1, 3))]
        im[y0:base, x : x + w, :3] = col
        im[y0:base, x : x + w, 3] = 255
        im[y0:base, x : x + 2, :3] = r[3]
        # Pointed gothic spire or stepped gable roof
        spire_h = int(g.integers(18, 44))
        cx = x + w // 2
        for dy in range(spire_h):
            yy = y0 - dy
            if yy < 0:
                break
            half = max(1, int((w * 0.45) * (1 - dy / spire_h)))
            im[yy, max(0, cx - half) : min(512, cx + half), :3] = col
            im[yy, max(0, cx - half) : min(512, cx + half), 3] = 255
        # Glowing gothic lancet windows
        for wy in range(y0 + 14, base - 16, 22):
            for wx in range(x + 6, x + w - 7, 11):
                if g.random() < 0.48:
                    wc = windows[int(g.integers(len(windows)))]
                    im[wy : wy + 9, wx : wx + 3, :3] = wc
                    im[wy - 1, wx + 1, :3] = wc
        x += w + int(g.integers(2, 10))
    return im


def build_backgrounds():
    sets = {
        "side": [
            sky(
                [(140, (24, 30, 52)), (320, (74, 68, 86)), (475, (186, 146, 116))],
                stars=35,
                orb=(380, 265, 24, (238, 212, 168)),
            ),
            clouds(((64, 60, 78), (154, 132, 118)), 7, 3),
            ridge(395, 44, R["wick"] * 0.72 + 24, 5),
            aqueduct_bg(340, R["stone"] * 0.65 + 10, 11),
        ],
        "neon": [
            sky(
                [(130, (8, 10, 26)), (340, (22, 26, 56)), (485, (58, 48, 86))],
                95,
                (140, 260, 28, (198, 218, 245)),
            ),
            gothic_city(
                504,
                R["wick"] * 0.52,
                3,
                [(130, 165, 220), (175, 130, 215)],
                125,
                235,
                22,
                48,
            ),
            gothic_city(
                508, R["steel"] * 0.82, 8, [CYAN, WARM, VIOLET], 75, 190, 26, 58
            ),
            gothic_city(
                512, R["steel"] * 0.48, 14, [WARM, CYAN, PINK], 35, 100, 32, 68
            ),
        ],
        "fantasy": [
            sky(
                [(140, (10, 20, 36)), (340, (22, 56, 68)), (490, (98, 132, 108))],
                65,
                (300, 250, 26, (205, 238, 220)),
            ),
            ridge(370, 32, R["blue"] * 0.46 + 18, 2, 70),
            trunks(R["pine"] * 0.58 + 8, 4, 9, 14, 24),
            trunks(R["moss"] * 0.46, 11, 5, 26, 44),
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
    props, lights, lamps, foes, relics = [], [], [], [], []
    pick = lambda *ids: int(rng.choice(ids))

    def add_relic(rid, zone, title, lines, tx, ty):
        relics.append(
            {
                "id": rid,
                "z": zone,
                "title": title,
                "lines": lines,
                "x": int(tx * T),
                "y": int(ty * T),
            }
        )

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
    prop("pilgrim_campfire", 96, 71, None, (WARM, 155, 16, 1.5))
    prop("iron_brazier", 95, 62, (1, 1), (WARM, 145, 32, 1.4))
    prop("iron_brazier", 109, 62, (1, 1), (WARM, 145, 32, 1.4))
    prop("tattered_banner", 98, 56)
    prop("tattered_banner", 106, 56)
    prop("fallen_statue", 112, 54, (2, 1))
    prop("mural_tablet", 92, 54, (2, 1))
    prop("broken_aqueduct", 126, 56, (3, 1))
    prop("waystone", 128, 67)
    prop("cypress", 76, 54, (1, 1))
    prop("cypress", 127, 54, (1, 1))
    prop("flower_pale", 95.5, 72)
    prop("flower_pale", 108.5, 72)
    add_lamp("hub", 102, 74)
    add_relic(
        "hub",
        "hub",
        "Charter of the First Flame",
        [
            "Here Highgate held the dusk at bay with tallow, iron, and vow.",
            "When the Monarch's basin ran dry, the road eastward stayed open for those who still carry a spark.",
        ],
        106,
        70,
    )

    # --- garden (Whispering Orchard, south of hub: overgrown royal sanctuary)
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
        (120, gy0 + 12, "mush2", (205, 118, 195)),
        (84, gy0 + 28, "crystal1", VIOLET),
        (120, gy0 + 28, "crystal2", CYAN),
        (94, gy0 + 22, "mush2", (205, 118, 195)),
        (110, gy0 + 22, "mush1", (90, 230, 220)),
    ):
        prop(k, x, y, (1, 1), (col, 130, 20, 1.6))
    for fx, fy in (
        (97, gy0 + 16),
        (107, gy0 + 16),
        (89, gy0 + 24),
        (115, gy0 + 24),
        (91, gy0 + 13),
        (95, gy0 + 13),
    ):
        prop("flower_pale", fx, fy, None, ((180, 245, 255), 85, 10, 0.9))
    prop("bench", 99.5, gy0 + 19, None, (WARM, 110, 16, 1.0))
    prop("chapel_ruin", 82, gy0 + 14, (4, 2))
    prop("titan_blade", 93, gy0 + 14, (1, 1))
    prop("fallen_statue", 116, gy0 + 15, (2, 1))
    prop("waystone", 106, gy0 + 11)
    prop("gravestone", 122, gy0 + 22)
    prop("spire", 80, gy0 + 24, (2, 1))
    prop("spire", 124, gy0 + 24, (2, 1))
    add_lamp("garden", 102, gy0 + 19)
    add_relic(
        "garden",
        "garden",
        "The Orchard's Root",
        [
            "The royal wardens planted their blades where the pale blooms first broke the flagstones.",
            "Roots remember every oath the stone has already forgotten.",
        ],
        106,
        gy0 + 21,
    )
    for fx, fy, fk in (
        (86, gy0 + 18, "soot"),
        (118, gy0 + 18, "soot"),
        (92, gy0 + 31, "tome"),
        (112, gy0 + 31, "tome"),
    ):
        add_foe("garden", fk, fx, fy)

    # --- retro (Pale Meadow) & pocket (Ashen Cloister)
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
        ("chapel_ruin", 24, 78),
    ):
        prop(k, x, y, (6, 3) if k == "housegb" else (4, 2))
    # Storytelling grave clusters, dead oaks, and weathered statues
    for gx, gy in (
        (19, 53),
        (21, 54),
        (29, 53),
        (19, 72),
        (31, 72),
        (42, 71),
        (59, 71),
    ):
        prop("gravestone", gx, gy)
    for dx, dy in ((18, 49), (33, 49), (41, 49), (65, 49), (33, 81), (58, 81)):
        prop("dead_tree", dx, dy, (1, 1))
    prop("fallen_statue", 50, 52, (2, 1))
    prop("waystone", 66, 61)
    prop("waystone", 36, 61)
    add_relic(
        "retro",
        "retro",
        "The Boundary Cairns",
        [
            "Beyond these pale barrows, colour drains from the world like heat from a dead hearth.",
            "Every cairn marks a courier who walked west into the fog and did not return.",
        ],
        57,
        61,
    )
    add_relic(
        "pocket",
        "pocket",
        "Vow of the First Watch",
        [
            "In the Ashen Cloister, the earliest keepers traded speech for stillness.",
            "They believed that if no voice disturbed the mist, the First Flame would never gutter.",
        ],
        28,
        66,
    )
    for _ in range(18):
        x, y = (
            rng.integers(17, 68),
            int(rng.choice([rng.integers(47, 53), rng.integers(70, 83)])),
        )
        if not solid[y - 2 : y + 1, x - 2 : x + 3].any() and not 51 <= x <= 57:
            prop(rng.choice(["treegb", "bushgb", "gravestone"]), x, y, (1, 1))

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
    add_relic(
        "maze",
        "maze",
        "The Sealed Names",
        [
            "Beneath Highgate lie the alcoves where the kingdom's dead surrendered their memories to glass urns.",
            "The lantern-wisps still patrol these vaults so no name drifts out into the fog.",
        ],
        x0 + 30.5,
        y0 + 33.5,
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
            ("iron_brazier", None),
            ("tattered_banner", None),
            ("gravestone", None),
            ("waystone", None),
            ("flower_pale", None),
        ],
        "roots": [
            ("fern", "rprops"),
            ("vine", "rprops"),
            ("vine2", "rprops"),
            ("mush1", None),
            ("mush2", None),
            ("fallen_statue", None),
            ("titan_blade", None),
            ("flower_pale", None),
            ("spire", None),
        ],
        "archive": [
            ("col_archive", "rprops"),
            ("shelf", "rprops"),
            ("candles", "rprops"),
            ("statue", "rprops"),
            ("window0", "rprops"),
            ("mural_tablet", None),
            ("broken_aqueduct", None),
            ("spire", None),
        ],
        "keep": [
            ("col_keep", "rprops"),
            ("gear", "rprops"),
            ("gear2", "rprops"),
            ("banner", "rprops"),
            ("window1", "rprops"),
            ("iron_brazier", None),
            ("tattered_banner", None),
            ("fallen_statue", None),
            ("spire", None),
        ],
        "ash": [
            ("col_ash", "rprops"),
            ("fern_ash", "rprops"),
            ("candles", "rprops"),
            ("statue", "rprops"),
            ("dead_tree", None),
            ("gravestone", None),
            ("titan_blade", None),
            ("iron_brazier", None),
            ("spire", None),
        ],
    }
    WORLD_DECO = {
        "side": [
            "cypress",
            "tree1",
            "broken_aqueduct",
            "chapel_ruin",
            "fallen_statue",
            "waystone",
            "gravestone",
            "tattered_banner",
            "rock",
            "flower_pale",
            "spire",
        ],
        "neon": [
            "neon1",
            "neon2",
            "neon3",
            "lamp",
            "iron_brazier",
            "chapel_ruin",
            "fallen_statue",
            "tattered_banner",
            "spire",
        ],
        "fantasy": [
            "bigtree",
            "titan_blade",
            "fallen_statue",
            "mural_tablet",
            "mush1",
            "mush2",
            "crystal1",
            "crystal2",
            "rockmoss",
            "flower_pale",
            "spire",
        ],
    }
    SIDE_LORE = {
        "side": (
            "Edict of the High Span",
            [
                "Seven arches carried springwater from the eastern crags into Highgate's cisterns.",
                "When the watchtowers fell silent, travelers built fires beneath the broken spans and waited for dawn.",
            ],
            "broken_aqueduct",
            "pilgrim_campfire",
        ),
        "neon": (
            "Ledger of Bound Starlight",
            [
                "The artificers raised stormglass obelisks to trap lightning and sell it as eternal noon.",
                "The rain never stopped after the third spire cracked; the glass still hums with borrowed sky.",
            ],
            "neon2",
            "iron_brazier",
        ),
        "fantasy": (
            "Before the Crown",
            [
                "Older than the stone roads, the Mirewood drank the first embers that fell from the summit.",
                "Here giant blades rust upright where ancient knights knelt to the canopy.",
            ],
            "titan_blade",
            "mural_tablet",
        ),
        "wick": (
            "The Lamplighter's Oath",
            [
                "Keep one wick dry, one bell hung, and one bench swept for whoever walks out of the mist.",
                "Wickhaven never asked a pilgrim's name—only whether their flame still held.",
            ],
            "pilgrim_campfire",
            "tattered_banner",
        ),
        "roots": (
            "What Sleeps Beneath",
            [
                "The kingdom's foundations were laid over living roots that refused to die.",
                "Every stone shrine sunk into this cavern now blooms with pale spores in the dark.",
            ],
            "fallen_statue",
            "mural_tablet",
        ),
        "archive": (
            "The Last Catalogue",
            [
                "When the aqueducts burst, the scholars chained the doors so the ink would stay in one tomb.",
                "Even drowned, the shelves remember the exact hour the sun ceased to rise.",
            ],
            "mural_tablet",
            "fallen_statue",
        ),
        "keep": (
            "The Brass Sun",
            [
                "Unable to mend the First Flame, the engineers forged a great clockwork sun of brass and oil.",
                "Its gears still turn in the dark, measuring days no living soul counts.",
            ],
            "iron_brazier",
            "tattered_banner",
        ),
        "ash": (
            "The Waning Flame",
            [
                "At the eastern end of the world, the kiln cooled to cinders and a single quiet bench.",
                "Yet every lamp you lit behind you now forms a bridge of warmth across the fog.",
            ],
            "titan_blade",
            "chapel_ruin",
        ),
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
        "iron_brazier": (WARM, 145, 32, 1.5),
        "pilgrim_campfire": (WARM, 160, 16, 1.6),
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

        # Entrance sanctuary: checkpoint lamp + Hollow Knight bench + delicate flowers + border arch + lore vignette
        add_lamp(name, x0 + 9, GROUND)
        prop("bench", x0 + 12.5, GROUND, None, (WARM, 110, 14, 1.0), dy=1)
        prop("flower_pale", x0 + 6.5, GROUND, None, glow["flower_pale"], dy=1)
        prop(
            "lantern_hang", x0 + 11, GROUND - 12, None, glow["lantern_hang"], hang=True
        )
        prop(border_arch, x0 + 0.5, GROUND, dy=1)
        # Curated narrative landmark vignette & inspectable Lore Stele for this biome
        rtitle, rlines, set_a, set_b = SIDE_LORE[name]
        prop(
            set_a,
            x0 + 4.5,
            GROUND,
            None,
            glow.get(set_a),
            dy=1,
            back=set_a in ("broken_aqueduct", "chapel_ruin"),
        )
        prop(set_b, x0 + 15.8, GROUND, None, glow.get(set_b), dy=1)
        add_relic(name, name, rtitle, rlines, x0 + 14.2, GROUND)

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
    prop("chapel_ruin", end_x - 11, GROUND, None, None, dy=1, back=True)
    prop("pilgrim_campfire", end_x - 9.5, GROUND, None, glow["pilgrim_campfire"], dy=1)
    prop("bench", end_x - 6, GROUND, None, (WARM, 130, 14, 1.2), dy=1)
    prop("titan_blade", end_x - 3.2, GROUND, None, None, dy=1)
    prop("flower_pale", end_x - 7.8, GROUND, None, glow["flower_pale"], dy=1)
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
        "relics": relics,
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
