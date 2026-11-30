# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=2", "pillow>=11", "scipy>=1.14"]
# ///
"""Generate the side-scrolling main world: art and map, all original and procedural.

    uv run tools/make_realm.py && node tools/check_realm.mjs

assets/realm/tiles.png, tiles_n.png     auto-tiled terrain, two rows per biome
assets/realm/props.png, _n.png, .json   lamps, shrines, foes, boss, decoration
assets/realm/bg_<biome>_<n>.png         0: backdrop, 1-3: parallax layers tileable on both axes
maps/realm.json                         terrain, rooms and everything placed in them
"""

import json

import make_world as mw
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from make_world import BAYER, ROOT, Art, noise, normals, ramp, shade

mw.rng = rng = np.random.default_rng(23)
OUT = ROOT / "assets/realm"
T, CW, CH = 16, 40, 23  # tile px, room cell in tiles
W, H = CW * 6, CH * 4
AIR, SOLID, ONEWAY, SPIKE = range(4)

BIOMES = ["wick", "roots", "archive", "keep", "ash"]
ROCK = {
    "wick": ramp("0b0a16", "15142a", "24233f", "3a3858", "5a5674", "8b8496"),
    "roots": ramp("06100f", "0c1c1a", "163029", "254a3c", "3d6b50", "6d9a6a"),
    "archive": ramp("070c18", "0e172b", "182743", "283f61", "41608a", "7397b8"),
    "keep": ramp("0d0812", "1a1020", "2d1b31", "472c45", "6b4559", "a0707a"),
    "ash": ramp("0b0809", "181112", "2a1c1b", "422b28", "63433b", "9a6c58"),
}
CAP = {
    "wick": ramp("2b2740", "474261", "6f6880", "9b94a3", "c6bfc2", "ece4da"),
    "roots": ramp("123524", "1e5535", "348047", "5fae57", "9bd06a", "d8f08c"),
    "archive": ramp("1b3455", "2b5378", "45799d", "6ea6c0", "a5d3de", "e0f4f2"),
    "keep": ramp("3d1f36", "64304a", "93495a", "bf706a", "dea189", "f6d9b6"),
    "ash": ramp("3a1c18", "652a1e", "9c4023", "d3652c", "f29a45", "ffd68a"),
}
BRASS = ramp("24150f", "4a2c18", "7c4f22", "b07d34", "dcb45c", "fbe9a8")
IRON = ramp("0a0b12", "171a26", "282d3c", "434a5c", "6a7384", "a5adb8")
WAX = ramp("4a3a3c", "776058", "ab9078", "d6be9c", "f0e0c0", "fffaea")
SOOT = ramp("050509", "0c0c14", "171722", "252533", "3a3a4a", "5c5c6c")
PAPER = ramp("3b2d2a", "6b5444", "a08462", "cdb488", "ead9b2", "fbf3dc")
FLAME = [(255, 120, 40), (255, 190, 80), (255, 244, 200)]


# ---------------------------------------------------------------- tiles
def t_rock(b, mask, deep=False):
    """mask bits: exposed N=1 E=2 S=4 W=8."""
    r, cap = ROCK[b], CAP[b]
    if deep:
        v = 0.04 + 0.07 * noise(T, T, 1.6)
        return shade(r, v), v * 2
    v = 0.16 + 0.22 * noise(T, T, 1.4)
    z = v * 4
    if b in ("wick", "keep", "archive"):  # dressed stone
        for y in (0, 8):
            v[y] -= 0.14
            z[y] -= 1
        v[:8, 5] -= 0.14
        v[8:, 12] -= 0.14
        v[1] += 0.05
        v[9] += 0.05
    else:
        for _ in range(3):
            x, y = rng.integers(1, 12, 2)
            v[y : y + 3, x : x + 4] += 0.13
            v[y + 3, x : x + 4] -= 0.1
            z[y : y + 3, x : x + 4] += 1.4
    if mask & 2:
        v[:, -2:] += 0.22
        z[:, -1] -= 2
    if mask & 8:
        v[:, :2] += 0.22
        z[:, 0] -= 2
    if mask & 4:
        v[-1] += 0.1
        z[-1] -= 2
    rgb = shade(r, v.clip(0, 1))
    if mask & 1:
        for x in range(T):
            d = 4 + (int(rng.integers(0, 4)) if b in ("roots", "ash") else int(x % 8 in (0, 7)))
            for y in range(d):
                rgb[y, x] = shade(cap, np.array([[0.92 - y * 0.16]]))[0, 0]
                z[y, x] = 4 - y * 0.5
            rgb[d, x] = r[0]
    return rgb, z


def t_oneway(b):
    rgb, z, cap = np.zeros((T, T, 3)), np.zeros((T, T)), CAP[b]
    v = np.linspace(0.85, 0.2, 5)[:, None] + 0.15 * (rng.random((5, T)) - 0.5)
    rgb[:5] = shade(cap, v.clip(0, 1))
    rgb[5] = ROCK[b][0]
    rgb[:5, ::8] = cap[0]
    a = np.zeros((T, T), bool)
    a[:6] = True
    for k in range(4):  # bracket
        rgb[6 + k, 7 - k // 2 : 9 + k // 2] = ROCK[b][3]
        a[6 + k, 7 - k // 2 : 9 + k // 2] = True
    z[:5] = 3
    return rgb, z, a


def t_spike(b):
    rgb, z, a = np.zeros((T, T, 3)), np.zeros((T, T)), np.zeros((T, T), bool)
    for cx, top in ((2, 5), (6, 1), (10, 4), (14, 2)):
        for y in range(top, T):
            hw = (y - top) / (T - top) * 2.6
            for x in range(T):
                if abs(x + 0.5 - cx) <= hw + 0.4:
                    rgb[y, x] = shade(CAP[b] * 0.8 + 18, np.array([[0.95 - 0.5 * (y - top) / 12 - 0.1 * (x > cx)]]).clip(0, 1))[0, 0]
                    a[y, x] = True
                    z[y, x] = 3 - abs(x - cx)
    return rgb, z, a


def t_door():
    v = np.full((T, T), 0.35) + 0.08 * rng.random((T, T))
    v[:, 3::6] = 0.8
    v[:, 4::6] = 0.15
    v[7:9] = 0.6
    return shade(BRASS, v.clip(0, 1)), v * 4


def build_tiles():
    sheet, ns = np.zeros((32 * 5, 256, 4)), np.zeros((32 * 5, 256, 4))
    ns[:] = (128, 128, 255, 255)

    def put(i, t):
        rgb, z, a = t if len(t) == 3 else (*t, np.ones((T, T), bool))
        y, x = divmod(i, 16)
        s = np.s_[y * T : y * T + T, x * T : x * T + T]
        sheet[s] = np.dstack([rgb, a * 255.0])
        ns[s][..., :3] = normals(np.pad(z, 2, mode="edge"), 0.3)[2:-2, 2:-2]

    for k, b in enumerate(BIOMES):
        for m in range(16):
            put(k * 32 + m, t_rock(b, m))
        for j in range(3):
            put(k * 32 + 16 + j, t_rock(b, 0, True))
        put(k * 32 + 20, t_oneway(b))
        put(k * 32 + 21, t_spike(b))
        put(k * 32 + 22, t_door())
        put(k * 32 + 23, t_rock(b, 0))
        put(k * 32 + 24, t_rock(b, 1))
    Image.fromarray(sheet.clip(0, 255).astype(np.uint8)).save(OUT / "tiles.png")
    Image.fromarray(ns.clip(0, 255).astype(np.uint8)).save(OUT / "tiles_n.png")


# ---------------------------------------------------------------- props
def flame(a, cx, cy, s=1.0):
    for k, c in enumerate(FLAME):
        q = s * (1 - k * 0.28)
        a.paint(a.disc(cx, cy + k * s * 0.8, 3.2 * q, 5.2 * q), c, 3)
    return a


def bar(a, x0, y0, x1, y1, rmp, horizontal=False):
    """Cylinder-shaded box."""
    m = a.box(x0, y0, x1, y1)
    yy, xx = np.mgrid[: a.h, : a.w]
    u = (yy - y0) / max(1, y1 - y0 - 1) if horizontal else (xx - x0) / max(1, x1 - x0 - 1)
    u = np.clip(u, 0, 1)
    return a.paint(m, shade(rmp, (0.85 - 0.75 * u + 0.1 * (rng.random(m.shape) - 0.5)).clip(0, 1)), 4 * np.sqrt(np.clip(u * (1 - u), 0, 1)))


def lamp(on):
    a = Art(28, 76)
    bar(a, 12, 26, 16, 72, IRON)
    bar(a, 8, 70, 20, 75, IRON, True)
    bar(a, 10, 44, 18, 47, BRASS, True)
    bar(a, 6, 24, 22, 27, BRASS, True)
    bar(a, 7, 6, 21, 8, BRASS, True)
    for k in range(5):
        bar(a, 9 + k, 5 - k, 19 - k, 6 - k, BRASS, True)
    a.paint(a.box(8, 8, 20, 24), (255, 214, 130) if on else (22, 24, 38), 2)
    for x in (7, 13, 20):
        bar(a, x, 8, x + 1, 24, BRASS)
    if on:
        flame(a, 14, 16, 1.1)
    return a.outline()


def shrine():
    a = Art(56, 60)
    for k, (w, y) in enumerate(((50, 54), (40, 49), (30, 44))):
        bar(a, 28 - w // 2, y, 28 + w // 2, y + 5, IRON, True)
    bar(a, 25, 28, 31, 44, BRASS)
    yy, xx = np.mgrid[:60, :56] + 0.5
    d = np.hypot(xx - 28, yy - 18)
    a.paint((d < 15) & (d > 11.5), shade(BRASS, (0.9 - yy / 50).clip(0, 1)), 3)
    a.paint(d < 5, (255, 244, 210), 4)
    return a.outline()


def forge():
    a = Art(48, 34)
    bar(a, 8, 6, 42, 13, IRON, True)
    bar(a, 2, 7, 10, 10, IRON, True)
    bar(a, 18, 13, 32, 22, IRON)
    bar(a, 12, 22, 38, 33, ramp("21131a", "3c2226", "5c3630", "80503d", "a6744f", "c99d6c"))
    a.paint(a.box(22, 4, 30, 6), FLAME[0], 1)
    return a.outline()


def lever(on):
    a = Art(24, 30)
    bar(a, 5, 24, 19, 29, IRON, True)
    for k in range(18):
        x = 12 + (k if on else -k) * 0.42
        a.paint(a.box(x - 1.5, 24 - k, x + 1.5, 25 - k), tuple(BRASS[3]), 2)
    a.blob(12 + (7.5 if on else -7.5), 6, 4, ramp("1a3040", "2c5a66", "3f8a88", "6fc0a8", "a8e6c0", "e8fff0") if on else BRASS)
    return a.outline()


def vessel():
    a = Art(22, 28)
    a.blob(11, 16, 9, ramp("3a1830", "6a2444", "a83a50", "e0685a", "ffa877", "ffe6c0"))
    bar(a, 8, 2, 14, 7, BRASS, True)
    flame(a, 11, 15, 0.9)
    return a.outline()


def ember():
    a = Art(10, 10)
    a.paint(a.disc(5, 5, 3.6), FLAME[0], 2)
    a.paint(a.disc(5, 5, 2.4), FLAME[1], 3)
    a.paint(a.disc(4.5, 4.5, 1.2), FLAME[2], 3)
    return a


def pole():
    a = Art(52, 12)
    bar(a, 2, 5, 42, 7, BRASS, True)
    bar(a, 10, 4, 13, 8, IRON, True)
    bar(a, 36, 4, 42, 8, IRON, True)
    a.paint(a.disc(46, 6, 4, 3), FLAME[1], 3)
    a.paint(a.disc(45, 6, 2, 1.6), FLAME[2], 3)
    return a.outline()


def eyes(a, pts, col=(255, 190, 90)):
    for x, y in pts:
        a.paint(a.disc(x, y, 1.7, 2.2), col, 3)
    return a


def soot(f):
    a = Art(30, 24)
    for k in range(7):
        a.blob(6 + k * 3, 17 - 3 * np.sin(k * 0.5), 5, SOOT)
    a.blob(15, 13 + f, 9.5, SOOT, squash=0.95)
    for x in (9, 15, 21):
        a.paint(a.box(x - 1.5 + (f if x == 15 else -f), 20, x + 1.5, 23), tuple(SOOT[1]), 1)
    eyes(a, ((12, 12 + f), (18, 12 + f)))
    return a.outline((2, 2, 6))


def tome(f):
    a = Art(38, 30)
    for s in (-1, 1):
        for k in range(15):
            x, lift = 19 + s * (k + 1), k * (0.62 if f == 0 else -0.35)
            a.paint(a.box(x, 14 - lift, x + 1, 22 - lift), tuple(PAPER[5 - k // 5]), 2)
            a.paint(a.box(x, 22 - lift, x + 1, 24 - lift), (96, 40, 62), 2)
    bar(a, 18, 12, 20, 25, BRASS)
    eyes(a, ((14, 16 - (2 if f == 0 else -1)), (24, 16 - (2 if f == 0 else -1))), (60, 20, 60))
    return a.outline()


def sentry(f):
    """A candle in plate: wax body, iron shell, flame for a head."""
    a = Art(40, 58)
    s = 2 if f else 0
    bar(a, 12 - s, 44, 18 - s, 57, IRON)
    bar(a, 22 + s, 44, 28 + s, 57, IRON)
    bar(a, 11, 20, 29, 45, IRON)
    a.paint(a.box(14, 24, 26, 26), tuple(BRASS[4]), 5)
    a.paint(a.box(19, 26, 21, 42), tuple(BRASS[3]), 5)
    a.blob(9, 24, 6, IRON)
    a.blob(31, 24, 6, IRON)
    bar(a, 15, 11, 25, 21, WAX)
    a.paint(a.box(17, 15, 19, 17), (30, 16, 20), 3)
    a.paint(a.box(22, 15, 24, 17), (30, 16, 20), 3)
    flame(a, 20, 7, 1.0)
    bar(a, 33, 8 + s, 35, 52 + s, BRASS)
    a.paint(a.disc(34, 6 + s, 2.2, 5), tuple(IRON[5]), 3)
    return a.outline()


def spitter(f):
    a = Art(34, 32)
    a.blob(17, 22, 11, ramp("0d1a18", "163330", "24564c", "3a7a63", "62a583", "a6d8a8"), squash=0.8)
    bar(a, 9, 10 - f, 25, 15 - f, BRASS, True)
    a.paint(a.disc(17, 11 - f, 5.5, 2.5), (14, 6, 18) if not f else FLAME[0], 1)
    eyes(a, ((13, 21), (21, 21)))
    for x in (6, 28):
        a.paint(a.box(x - 1, 26, x + 2, 31), (22, 54, 48), 1)
    return a.outline()


def shot():
    a = Art(12, 12)
    a.blob(6, 6, 4.6, ramp("3a1410", "7a2c18", "c25424", "f28a3c", "ffc470", "fff0c8"))
    return a.outline()


def boss(f):
    """The Snuffer: a huge iron cone that swallows flames, worn by a body of smoke."""
    a = Art(128, 136)
    for k in range(34):
        t = k / 33
        a.blob(64 + 30 * np.sin(k * 2.4) * (0.4 + t), 78 + 50 * t, 13 + 5 * np.sin(k), SOOT)
    for s in (-1, 1):
        for k in range(9):
            a.blob(64 + s * (30 + k * 3.2), 78 + k * 3.4 - (10 - k if f else 0), 8 - k * 0.45, SOOT)
        for j in range(3):
            a.blob(64 + s * (56 + j * 3), 108 + j * 5 - (4 if f else 0), 3.6, IRON)
    lift = 5 if f else 0
    for y in range(8, 74):
        t = (y - 8) / 66
        hw = 5 + 35 * t**1.25
        m = a.box(64 - hw, y - lift, 64 + hw, y + 1 - lift)
        xx = np.mgrid[:136, :128][1]
        u = np.clip((xx - 64 + hw) / (2 * hw), 0, 1)
        v = 0.8 - 0.75 * u + 0.12 * (int(y) % 13 == 0) - 0.15 * (int(y) % 13 == 1)
        a.paint(m, shade(IRON, v.clip(0, 1)), 16 * np.sqrt(np.clip(u * (1 - u), 0, 1)))
    bar(a, 22, 70 - lift, 106, 76 - lift, BRASS, True)
    a.paint(a.disc(64, 80, 30, 7 if f else 4), (6, 4, 10), 0)
    for x in (50, 64, 78):
        a.paint(a.disc(x, 80, 3, 3.6 if f else 2.2), FLAME[1 if not f else 2], 4)
    yy, xx = np.mgrid[:136, :128] + 0.5
    d = np.hypot(xx - 64, yy - 8 + lift)
    a.paint((d < 8) & (d > 4.5), tuple(BRASS[4]), 3)
    return a.outline((2, 2, 6))


def window(cols):
    a = Art(52, 112)
    yy, xx = np.mgrid[:112, :52] + 0.5

    def arch(p):
        u = np.abs(xx - 26)
        return (u < 24 - p) & (yy < 108 - p) & ((yy > 44) | (np.hypot(u + 10, yy - 44) < 34 - p))

    a.paint(arch(0), shade(IRON, 0.55 - yy / 320), 2)
    inner = arch(4)
    pane = (np.floor((xx + yy * 0.6) / 9) + np.floor((yy - xx * 0.4) / 13)).astype(int) % len(cols)
    glass = np.array(cols, float)[pane] * (0.65 + 0.45 * noise(112, 52, 3))[..., None]
    a.paint(inner, glass, 1)
    lead = inner & ((np.abs(xx - 26) < 1) | (yy % 18 < 1.2) | (((xx + yy * 0.6) % 9) < 1))
    a.paint(lead, tuple(IRON[1]), 3)
    return a


def column(b, h=176):
    a = Art(36, h)
    bar(a, 8, 10, 28, h - 12, ROCK[b] * 0.8 + 6)
    for x in (12, 18, 24):
        bar(a, x, 14, x + 1, h - 14, ROCK[b][:4])
    for y in (0, h - 12):
        bar(a, 2, y, 34, y + 6, ROCK[b], True)
        bar(a, 5, y + 6 if y == 0 else y - 4, 31, y + 12 if y == 0 else y + 2, ROCK[b], True)
    return a.outline((4, 4, 8))


def chain(n=10):
    a = Art(12, n * 10)
    for k in range(n):
        yy, xx = np.mgrid[: a.h, :12] + 0.5
        d = np.hypot((xx - 6) * (1.2 if k % 2 else 2.2), (yy - 5 - k * 10) * 0.75)
        a.paint((d < 5) & (d > 2.6), tuple(IRON[3 + k % 2]), 2)
    return a


def banner():
    a = Art(28, 70)
    bar(a, 1, 2, 27, 5, BRASS, True)
    for y in range(5, 66):
        x1 = 24 if y < 52 else 24 - (y - 52) * 0.75
        x0 = 4 if y < 52 else 4 + (y - 52) * 0.75
        v = 0.5 + 0.2 * np.sin(np.arange(a.w) * 0.6 + y * 0.05) - y * 0.003
        a.paint(a.box(x0, y, x1, y + 1), np.tile(shade(ramp("2a0a1c", "4a1028", "7a1c34", "a82e3c", "cf5a4c"), v[None]), (a.h, 1, 1)), 2)
    flame(a, 14, 28, 1.6)
    return a.outline((6, 4, 8))


def candles():
    a = Art(34, 26)
    for x, y in ((6, 14), (14, 8), (22, 12), (29, 17)):
        bar(a, x - 2, y, x + 3, 25, WAX)
        flame(a, x + 0.5, y - 3, 0.6)
    return a


def shelf():
    a = Art(72, 80)
    bar(a, 0, 0, 72, 80, ramp("0d0a12", "1a1218", "2a1c20", "3c2a2a", "523a34", "6e5040"))
    for y in (5, 30, 55):
        a.paint(a.box(4, y, 68, y + 20), (7, 8, 16), 0)
        x = 5
        while x < 64:
            w, h = int(rng.integers(3, 6)), int(rng.integers(12, 19))
            col = [(84, 40, 52), (40, 66, 96), (96, 82, 50), (50, 84, 78), (70, 50, 96)][rng.integers(5)]
            bar(a, x, y + 20 - h, x + w, y + 20, np.array([np.array(col) * q for q in (0.35, 0.6, 0.8, 1, 1.2)]))
            x += w + (rng.random() < 0.15) * 4
    return a


def gear(n=12, r=30):
    s = r * 2 + 10
    a = Art(s, s)
    yy, xx = np.mgrid[:s, :s] + 0.5 - s / 2
    d, th = np.hypot(xx, yy), np.arctan2(yy, xx)
    rim = r + 4 * (np.cos(th * n) > 0.1)
    m = (d < rim) & (d > r * 0.62) | (d < r * 0.22) | ((d < r * 0.7) & (np.abs(np.sin(th * 2)) * d < 3))
    return a.paint(m, shade(BRASS[:5] * 0.75, (0.6 - (xx + yy) / (4 * r)).clip(0, 1)), 3).outline((6, 4, 8))


def vine(n=90, glow=False):
    a = Art(26, n)
    g = ramp("08140f", "10281c", "1c4430", "30684a", "5a9a66", "a0d88a")
    for y in range(n):
        x = 13 + 4 * np.sin(y * 0.09 + n)
        a.paint(a.box(x - 1.5, y, x + 1.5, y + 1), tuple(g[2]), 1)
        if y % 9 == 4:
            a.blob(x + (6 if y % 18 == 4 else -6), y, 4.2, g, squash=0.6)
    if glow:
        a.blob(13 + 4 * np.sin(n * 1.09), n - 6, 5, ramp("2a5a50", "4aa088", "7ae0b8", "baffd8", "f0fff4"))
    return a


def fern(r=None):
    a = Art(40, 26)
    g = r if r is not None else ramp("081810", "103020", "1c5034", "357a48", "66ab5c", "b0de80")
    for s in np.linspace(-1, 1, 9):
        for k in range(22):
            t = k / 21
            x, y = 20 + s * 18 * t, 25 - (22 - 8 * abs(s)) * t + 9 * abs(s) * t * t
            a.paint(a.disc(x, y, 2.0 - 1.2 * t), tuple(g[1 + int(4 * t * (1 - abs(s) * 0.4))]), 2 * t)
    return a


def statue():
    """A hooded lamplighter holding a dead lantern."""
    a = Art(44, 84)
    g = ROCK["wick"] + 12
    bar(a, 6, 70, 38, 83, g, True)
    for y in range(22, 70):
        hw = 7 + (y - 22) * 0.16
        bar(a, 22 - hw, y, 22 + hw, y + 1, g)
    a.blob(22, 16, 10, g)
    a.paint(a.disc(23, 18, 5, 6), (6, 6, 12), 0)
    bar(a, 33, 10, 35, 70, g)
    a.blob(34, 8, 5, g)
    return a.outline((4, 4, 8))


def build_props():
    items = {
        "lamp0": lamp(0), "lamp1": lamp(1), "shrine": shrine(), "forge": forge(), "lever0": lever(0), "lever1": lever(1),
        "vessel": vessel(), "ember": ember(), "pole": pole(), "shot": shot(),
        "window0": window([(70, 90, 190), (120, 60, 160), (220, 120, 90), (50, 130, 160)]),
        "window1": window([(190, 60, 60), (230, 150, 70), (120, 30, 80), (80, 40, 120)]),
        "col_keep": column("keep"), "col_archive": column("archive"), "col_wick": column("wick"), "col_ash": column("ash"),
        "chain": chain(), "banner": banner(), "candles": candles(), "shelf": shelf(), "gear": gear(), "gear2": gear(9, 18),
        "vine": vine(), "vine2": vine(64, True), "fern": fern(), "fern_ash": fern(ROCK["ash"] + 8), "statue": statue(),
    }
    for n, f in (("soot", soot), ("tome", tome), ("sentry", sentry), ("spitter", spitter), ("boss", boss)):
        items[f"{n}0"], items[f"{n}1"] = f(0), f(1)
    order = sorted(items, key=lambda k: -items[k].h)
    x = y = row = 0
    pos = {}
    for k in order:
        a = items[k]
        if x + a.w > 512:
            x, y, row = 0, y + row + 2, 0
        pos[k] = (x, y)
        x, row = x + a.w + 2, max(row, a.h)
    size = (512, y + row)
    sheet, ns = Image.new("RGBA", size), Image.new("RGBA", size, (128, 128, 255, 0))
    frames = {}
    for k, (px, py) in pos.items():
        im, nm = items[k].images()
        sheet.paste(im, (px, py))
        ns.paste(nm, (px, py))
        w, h = im.size
        frames[k] = {"frame": {"x": px, "y": py, "w": w, "h": h}, "rotated": False, "trimmed": False, "sourceSize": {"w": w, "h": h}, "spriteSourceSize": {"x": 0, "y": 0, "w": w, "h": h}}
    sheet.save(OUT / "props.png", optimize=True)
    ns.save(OUT / "props_n.png", optimize=True)
    (OUT / "props.json").write_text(json.dumps({"frames": frames, "meta": {"image": "props.png", "size": {"w": size[0], "h": size[1]}, "scale": "1"}}, separators=(",", ":")))
    return frames


# ---------------------------------------------------------------- backdrops
# Deep fog first, then layers that get darker towards the viewer.
FOG = {
    "wick": ((26, 24, 58), (92, 74, 120), (230, 160, 130)),
    "roots": ((8, 28, 32), (34, 84, 76), (150, 200, 140)),
    "archive": ((8, 18, 42), (32, 74, 116), (130, 190, 210)),
    "keep": ((24, 10, 30), (92, 36, 62), (236, 130, 96)),
    "ash": ((16, 8, 10), (92, 34, 22), (255, 140, 60)),
}


def base(b):
    lo, mid, hi = (np.array(c, float) for c in FOG[b])
    yy, xx = np.mgrid[:512, :640]
    t = np.clip(1 - np.hypot((xx - 320) / 460, (yy - 250) / 330), 0, 1)[..., None]
    im = lo + (mid - lo) * t**0.8 + (hi - mid) * (t**4) * 0.8
    n = noise(512, 640, 34)[..., None] - 0.5
    im = im * (1 + 0.5 * n) + np.tile(BAYER, (128, 160))[..., None] * 8
    return np.dstack([np.rint(im / 6) * 6, np.full((512, 640), 255.0)])


def paint_layer(mask, col, light):
    """Silhouette with a lit upper-left rim and some internal grain."""
    im = np.zeros((512, 512, 4))
    g = noise(512, 512, 2.2)
    rim = mask & ~np.roll(mask, (1, 1), (0, 1))
    c = np.array(col, float) * (0.82 + 0.36 * g)[..., None]
    c[rim] = np.array(light)
    im[..., :3], im[..., 3] = np.rint(c / 5) * 5, mask * 255
    return im


def arcade(span, cw, seed, rib=False):
    """Gothic arcade: pointed arches between columns, one storey per 256 px."""
    yy, xx = np.mgrid[:512, :512]
    m = np.zeros((512, 512), bool)
    u = np.abs((xx % span) - span / 2)
    inner = span / 2 - cw / 2
    for top in (0, 256):
        y = yy - top
        r = inner * 1.5
        spring = 58 + inner * 0.9
        hole = (u < inner) & (y >= 0) & (y < 256) & ((y > spring) | (np.hypot(u + r - inner, y - spring) < r))
        m |= (y >= 0) & (y < 256) & ~hole
        if rib:
            m |= (u < inner) & (np.abs(y - 236) < 3) & (y > 0)
            m |= (u < inner) & (y > 236) & (y < 256) & (xx % 10 < 2)
    return m


def tangle(n, wmin, wmax, seed):
    rr = np.random.default_rng(seed)
    m = np.zeros((512, 512), bool)
    y = np.arange(512)
    for _ in range(n):
        x0, w = rr.uniform(0, 512), rr.uniform(wmin, wmax)
        c = x0 + sum(rr.uniform(8, 34) / k * np.sin(2 * np.pi * k * y / 512 + rr.uniform(0, 6.28)) for k in (1, 2, 3))
        for yy in range(512):
            ww = w * (1 + 0.25 * np.sin(yy / 512 * 6.28 * 2 + x0))
            m[yy, np.arange(int(c[yy] - ww), int(c[yy] + ww)) % 512] = True
    return m


def stacks(span, gap, seed):
    rr = np.random.default_rng(seed)
    m = np.zeros((512, 512), bool)
    for x in range(0, 512, span):
        m[:, x : x + span - gap] = True
        for y in range(0, 512, 64):
            m[y + 8 : y + 60, x + 6 : x + span - gap - 6] = False
            bx = x + 8
            while bx < x + span - gap - 12:
                w, h = int(rr.integers(3, 9)), int(rr.integers(26, 50))
                if rr.random() < 0.86:
                    m[y + 60 - h : y + 60, bx : bx + w] = True
                bx += w + 1
    return m


def town_roofs(seed, lo, hi):
    rr = np.random.default_rng(seed)
    m = np.zeros((512, 512), bool)
    for x in range(0, 512, 64):
        w, top = 64, int(rr.integers(lo, hi))
        for dx in range(w):
            m[min(511, top + int(abs(dx - w / 2) * 1.5)) :, x + dx] = True
        m[top - 34 : top + 40, x + 44 : x + 52] = True
    return m


def build_backgrounds():
    def tint(b, t):
        lo, mid, _ = (np.array(c, float) for c in FOG[b])
        return mid * (1 - t) + lo * t

    layers = {
        "wick": [town_roofs(3, 290, 350), town_roofs(8, 350, 420), arcade(256, 60, 1)],
        "roots": [tangle(16, 4, 9, 2), tangle(10, 8, 15, 5), tangle(6, 14, 26, 9)],
        "archive": [stacks(64, 14, 4), arcade(128, 26, 2, True), arcade(256, 44, 3)],
        "keep": [arcade(64, 18, 5), arcade(128, 30, 6, True), arcade(256, 62, 7)],
        "ash": [tangle(12, 3, 8, 12), arcade(128, 40, 8), tangle(5, 12, 24, 14)],
    }
    for b in BIOMES:
        Image.fromarray(base(b).clip(0, 255).astype(np.uint8)).save(OUT / f"bg_{b}_0.png", optimize=True)
        for i, m in enumerate(layers[b]):
            c = tint(b, 0.25 + 0.3 * i) * (1.0 - 0.22 * i)
            im = paint_layer(m, c, c * 1.35 + 8)
            if b == "wick" and i < 2:  # a few windows still hold a light
                for y in range(330, 500, 22):
                    for x in range(6, 506, 16):
                        if rng.random() < 0.13 and m[y, x] and m[y + 8, x + 5] and m[y, x + 5]:
                            im[y : y + 8, x : x + 5, :3] = np.array(FLAME[1]) * (0.85 - 0.2 * i)
            Image.fromarray(im.clip(0, 255).astype(np.uint8)).save(OUT / f"bg_{b}_{i + 1}.png", optimize=True)


# ---------------------------------------------------------------- map
ROOMS = [  # id, name, biome, column, row, width, height (cells)
    ("town", "Wickhaven", "wick", 1, 1, 2, 1),
    ("roots1", "Rootgardens", "roots", 0, 1, 1, 2),
    ("roots2", "Rootgardens", "roots", 1, 2, 2, 1),
    ("sump", "The Sump", "roots", 0, 3, 3, 1),
    ("bridge", "Broken Causeway", "wick", 3, 1, 1, 1),
    ("arch1", "Drowned Archive", "archive", 4, 1, 1, 2),
    ("arch2", "Drowned Archive", "archive", 3, 2, 1, 1),
    ("arch3", "Lower Stacks", "archive", 3, 3, 2, 1),
    ("keep", "Clockwork Keep", "keep", 2, 0, 2, 1),
    ("chapel", "Gear Chapel", "keep", 4, 0, 1, 1),
    ("reach", "Cinder Reach", "ash", 5, 0, 1, 1),
    ("well", "Cinder Well", "ash", 5, 1, 1, 3),
    ("arena", "The Dark Lantern", "ash", 0, 0, 2, 1),
]
F0, F1, F2, F3 = 20, 43, 66, 89  # floor row (first solid) of each map row


def build_map(frames):
    s = np.full((H, W), SOLID)
    rooms = []
    for rid, name, b, c, r, w, h in ROOMS:
        x, y, ww, hh = c * CW, r * CH, w * CW, h * CH
        s[y + 2 : y + hh - 3, x + 2 : x + ww - 2] = AIR
        rooms.append({"id": rid, "name": name, "biome": b, "x": x, "y": y, "w": ww, "h": hh})
    boxed = lambda v, x0, x1, y0, y1=None: s.__setitem__((slice(y0, (y1 or y0) + 1), slice(x0, x1 + 1)), v)
    rock = lambda *a: boxed(SOLID, *a)
    air = lambda *a: boxed(AIR, *a)
    plank = lambda x0, x1, y: boxed(ONEWAY, x0, x1, y)

    def pit(x0, x1, floor):
        air(x0, x1, floor)
        boxed(SPIKE, x0, x1, floor + 1)

    def side_door(x, floor):
        air(x - 2, x + 1, floor - 5, floor - 1)

    out = {k: [] for k in ("lamps", "shrines", "levers", "doors", "vessels", "embers", "foes", "gates", "deco", "lights")}
    at = lambda tx, row: {"x": int(tx * T + T // 2), "y": int(row * T)}

    def door(did, x0, x1, y0, y1):
        out["doors"].append({"id": did, "x": x0, "y": y0, "w": x1 - x0 + 1, "h": y1 - y0 + 1})
        rock(x0, x1, y0, y1)

    def foe(kind, tx, row):
        out["foes"].append({"k": kind, **at(tx, row)})

    def deco(k, tx, row, back=True, hang=False, flip=False):
        out["deco"].append({"k": k, **at(tx, row), "back": back, "hang": hang, "flip": flip})

    def light(tx, row, col, r, i):
        out["lights"].append({**at(tx, row), "c": col, "r": r, "i": i})

    def embers(x0, x1, row):
        for tx in range(x0, x1 + 1, 2):
            e = at(tx, row)
            out["embers"].append({"x": e["x"], "y": e["y"] - 14})

    # --- openings between rooms
    side_door(40, F1)   # roots1 | town
    side_door(120, F1)  # town | bridge
    side_door(160, F1)  # bridge | arch1
    side_door(40, F2)   # roots1 | roots2
    side_door(160, F2)  # arch2 | arch1
    side_door(120, F3)  # sump | arch3
    side_door(200, F3)  # arch3 | well
    side_door(200, F2)  # arch1 | well (shortcut)
    side_door(80, F0)   # arena | keep
    side_door(160, F0)  # keep | chapel
    side_door(200, F0)  # chapel | reach

    # --- Wickhaven: safe, home of the gates and the first lamp
    out["lamps"].append({"id": "town", **at(76, F1)})
    for k, (to, tx) in enumerate((("hub", 48), ("retro", 52), ("maze", 56), ("side", 60), ("neon", 64), ("fantasy", 68))):
        out["gates"].append({"to": to, **at(tx, F1)})
    out["forge"] = at(98, F1)
    plank(50, 55, 39)
    plank(58, 64, 36)
    embers(51, 55, 39)
    embers(59, 63, 36)
    deco("statue", 84, F1)
    for tx in (45, 72, 88, 104):
        deco("col_wick", tx, F1)
    for tx in (58, 80, 101):
        deco("chain", tx, 25, hang=True)
    deco("banner", 72, 30, hang=True)
    deco("banner", 88, 30, hang=True)
    # chimney to the keep: its walls start above a plain jump, so it needs Grip
    rock(108, 109, 25, 36)
    rock(114, 115, 25, 36)
    air(110, 113, F0, 24)
    plank(110, 113, F0)
    # floor hatch from the Rootgardens
    air(90, 93, F1, 47)
    plank(90, 93, F1)
    door("hatch", 90, 93, F1 + 1, F1 + 2)

    # --- Rootgardens
    rock(28, 37, F1, F1 + 1)
    for x0, x1, y in ((14, 22, 39), (4, 10, 35), (14, 20, 31)):
        plank(x0, x1, y)
    out["vessels"].append({"id": "roots", **at(17, 31)})
    for x0, x1, y in ((18, 25, 47), (6, 14, 51), (18, 26, 54), (27, 34, 58), (12, 22, 62)):
        rock(x0, x1, y) if y in (51, 58) else plank(x0, x1, y)
    embers(8, 13, 51)
    embers(28, 33, 58)
    foe("soot", 10, 51)
    foe("soot", 30, 58)
    foe("soot", 20, F2)
    foe("tome", 22, 34)
    out["lamps"].append({"id": "roots", **at(46, F2)})
    pit(52, 57, F2)
    pit(66, 72, F2)
    plank(68, 70, 63)
    rock(76, 84, F2 - 3, F2 - 1)
    embers(52, 57, 63)
    embers(77, 83, F2 - 3)
    foe("soot", 80, F2 - 3)
    foe("spitter", 101, 62)
    foe("soot", 64, F2)
    foe("soot", 88, F2)
    for x0, x1, y in ((88, 95, 62), (88, 95, 58), (88, 95, 54), (88, 95, 50), (90, 93, 47)):
        plank(x0, x1, y)
    rock(100, 103, 62, 65)
    rock(106, 117, 58, 65)
    out["shrines"].append({"id": "dash", **at(112, 58)})
    out["levers"].append({"id": "hatch", **at(97, F2)})
    for tx, row in ((6, 25), (12, 25), (26, 25), (34, 25), (44, 48), (58, 48), (74, 48), (100, 48), (110, 48), (30, 71), (70, 71), (100, 71)):
        deco("vine" if tx % 4 else "vine2", tx, row, back=tx % 3 != 0, hang=True)
    for tx in (5, 11, 25, 33, 48, 62, 75, 98, 116):
        deco("fern", tx, F2, back=tx % 2 == 0)
    light(112, 54, "8ff0c8", 150, 0.8)
    light(10, 48, "6fe0a0", 150, 0.7)
    light(30, 55, "6fe0a0", 130, 0.6)
    light(62, 60, "6fe0a0", 150, 0.6)
    light(12, 64, "8ff0c8", 140, 0.6)

    # --- The Sump: below, through a plank that has to be dropped through
    air(60, 62, F2, 70)
    plank(60, 62, F2)
    for y in (70, 74, 78, 82, 86):
        plank(59, 63, y)
    pit(28, 41, F3)
    out["vessels"].append({"id": "sump", **at(8, F3)})
    embers(6, 20, F3)
    rock(48, 52, F3 - 2, F3 - 1)
    for x0, x1 in ((72, 77), (90, 96)):
        pit(x0, x1, F3)
    foe("spitter", 50, F3 - 2)
    foe("soot", 84, F3)
    foe("soot", 104, F3)
    foe("tome", 80, 80)
    foe("soot", 18, F3)
    embers(98, 112, F3)
    door("sump", 120, 121, F3 - 5, F3 - 1)
    light(8, 85, "ffb070", 150, 0.8)
    light(60, 84, "6fe0a0", 160, 0.6)
    light(100, 85, "6fe0a0", 160, 0.6)
    for tx in (14, 24, 46, 68, 86, 108, 114):
        deco("fern", tx, F3, back=tx % 4 == 0)

    # --- Broken Causeway: a 14-tile gap, wider than any plain jump
    pit(131, 144, F1)
    for tx in (126, 149):
        deco("col_wick", tx, F1)
        deco("chain", tx + 4, 25, hang=True)
    light(138, 38, "8a90ff", 170, 0.7)
    embers(146, 154, F1)

    # --- Drowned Archive
    rock(162, 170, F1, F1 + 1)
    for x0, x1, y in ((174, 182, 46), (163, 170, 50), (175, 184, 54), (164, 172, 58), (178, 187, 62)):
        plank(x0, x1, y) if y in (46, 54) else rock(x0, x1, y)
    out["lamps"].append({"id": "archive", **at(192, F2)})
    foe("tome", 180, 40)
    foe("tome", 186, 51)
    foe("soot", 166, 58)
    foe("spitter", 182, 62)
    embers(176, 182, 54)
    embers(164, 169, 50)
    rock(140, 144, 62, 65)
    plank(146, 152, 58)
    plank(132, 137, 59)
    embers(133, 137, 59)
    embers(147, 151, 58)
    foe("spitter", 142, 62)
    foe("tome", 150, 53)
    foe("soot", 134, F2)
    air(126, 129, F2, 70)
    plank(126, 129, F2)
    rock(124, 125, 71, 82)
    rock(130, 131, 71, 82)
    out["levers"].append({"id": "sump", **at(123, F3)})
    pit(140, 145, F3)
    rock(150, 154, F3 - 3, F3 - 1)
    pit(160, 167, F3)
    plank(162, 165, F3 - 4)
    foe("sentry", 135, F3)
    foe("tome", 156, 80)
    foe("sentry", 175, F3)
    rock(184, 194, F3 - 4, F3 - 1)
    out["shrines"].append({"id": "grip", **at(189, F3 - 4)})
    embers(161, 166, F3 - 4)
    for tx, row in ((166, F1), (190, F2), (172, F2), (150, F2), (156, F2), (138, F2), (136, F3), (148, F3), (172, F3), (179, F3), (197, F3)):
        deco("shelf", tx, row)
    for tx, row in ((184, F2), (146, F2), (170, F3), (182, F3)):
        deco("candles", tx, row)
        light(tx, row - 2, "ffc46e", 120, 0.7)
    for tx in (154, 176):
        deco("window0", tx, 79)
        light(tx, 76, "7aa0ff", 160, 0.7)
    deco("window0", 190, 36)
    light(190, 33, "7aa0ff", 180, 0.8)
    for tx in (124, 148):
        deco("col_archive", tx, F2)
    light(189, 81, "a8d8ff", 160, 0.9)
    light(166, 47, "7ab8ff", 150, 0.6)
    light(134, 55, "7ab8ff", 150, 0.6)
    light(128, 85, "7ab8ff", 140, 0.6)

    # --- Clockwork Keep
    out["lamps"].append({"id": "keep", **at(119, F0)})
    rock(128, 130, 11, 19)
    plank(138, 144, 16)
    plank(146, 152, 12)
    embers(139, 144, 16)
    embers(147, 152, 12)
    plank(92, 98, 16)
    plank(100, 106, 12)
    embers(93, 98, 16)
    embers(101, 106, 12)
    foe("sentry", 138, F0)
    foe("sentry", 150, F0)
    foe("sentry", 96, F0)
    foe("tome", 144, 8)
    foe("tome", 100, 7)
    door("dark", 80, 81, F0 - 5, F0 - 1)
    rock(172, 174, 10, 19)
    rock(180, 182, 13, 19)
    foe("sentry", 166, F0)
    foe("tome", 177, 6)
    out["shrines"].append({"id": "updraft", **at(191, F0)})
    for tx in (88, 104, 124, 142, 156, 164, 186, 196):
        deco("col_keep", tx, F0)
    for tx, row in ((96, 17), (112, 11), (134, 17), (150, 17), (168, 15), (191, 15)):
        deco("window1", tx, row)
        light(tx, row - 3, "ff9a5c", 170, 0.8)
    for tx in (92, 108, 138, 154, 187, 195):
        deco("banner", tx, 5, hang=True)
    for tx, row in ((101, 8), (146, 7), (177, 10), (160, 9)):
        deco("gear" if tx % 2 else "gear2", tx, row)
    for tx in (98, 120, 148, 189):
        deco("candles", tx, F0)
    for tx in (117, 140):
        deco("chain", tx, 2, hang=True)

    # --- Cinder Reach: 23 tiles of spikes, jump + dash + updraft
    rock(202, 237, 2, 10)  # low ceiling: no gliding across from a climb up the wall
    pit(209, 231, F0)
    out["lamps"].append({"id": "reach", **at(235, F0)})
    light(220, 17, "ff6a30", 220, 1.0)
    deco("col_ash", 205, F0)
    deco("col_ash", 236, F0)
    for tx in (206, 234, 237):
        deco("fern_ash", tx, F0)

    # --- Cinder Well: a climb from the Lower Stacks, with a shortcut to the Archive
    rock(206, 208, 72, 84)
    rock(216, 218, 60, 78)
    rock(206, 208, 46, 62)
    rock(219, 237, 56, 57)
    rock(202, 205, F2, F2 + 1)
    out["levers"].append({"id": "well", **at(204, F2)})
    door("well", 200, 201, F2 - 5, F2 - 1)
    rock(222, 230, 34, 35)
    plank(212, 216, 38)
    plank(210, 214, 42)
    plank(212, 216, 46)
    plank(212, 216, 50)
    out["vessels"].append({"id": "well", **at(226, 34)})
    foe("sentry", 228, 56)
    foe("sentry", 230, F3)
    foe("tome", 222, 42)
    for tx, row in ((212, 86), (226, 86), (226, 52), (226, 30), (204, 62)):
        light(tx, row, "ff7a3c", 180, 0.8)
    for tx, row in ((214, F3), (224, F3), (234, F3), (232, 56)):
        deco("fern_ash", tx, row)
    for tx in (210, 220, 232):
        deco("chain", tx, 25, hang=True)

    # --- The Dark Lantern: boss
    out["boss"] = at(38, F0)
    for tx in (10, 24, 52, 66):
        deco("col_ash", tx, F0)
        deco("chain", tx + 6, 2, hang=True)
    for tx in (16, 38, 60):
        deco("gear", tx, 9)
        light(tx, 14, "ff7a3c", 220, 0.9)
    out["spawn"] = at(72, F1)

    # --- terrain art
    yy, xx = np.mgrid[:H, :W]
    biome = np.zeros((H, W), int)
    for r in rooms:
        biome[r["y"] : r["y"] + r["h"], r["x"] : r["x"] + r["w"]] = BIOMES.index(r["biome"])
    solid = s == SOLID
    doors = np.zeros((H, W), bool)
    for d in out["doors"]:
        doors[d["y"] : d["y"] + d["h"], d["x"] : d["x"] + d["w"]] = True
    wall = np.pad(solid & ~doors, 1, constant_values=True)
    n = ~wall[:-2, 1:-1] * 1 + ~wall[1:-1, 2:] * 2 + ~wall[2:, 1:-1] * 4 + ~wall[1:-1, :-2] * 8
    depth = ndi.distance_transform_cdt(wall, "chessboard")[1:-1, 1:-1]
    g = np.full((H, W), -1)
    g[solid] = (biome * 32 + n)[solid]
    inner = solid & (depth > 2)
    g[inner] = (biome * 32 + 16 + rng.integers(0, 3, (H, W)))[inner]
    plain = solid & (n == 0) & ~inner & (rng.random((H, W)) < 0.5)
    g[plain] = (biome * 32 + 23)[plain]
    for v, k in ((ONEWAY, 20), (SPIKE, 21)):
        g[s == v] = (biome * 32 + k)[s == v]
    g[doors] = (biome * 32 + 22)[doors]

    for kind in ("lamps", "shrines", "levers", "vessels", "gates", "embers", "foes"):
        for o in out[kind]:
            ty, tx = (o["y"] - 1) // T, o["x"] // T
            assert s[ty, tx] not in (SOLID, SPIKE), (kind, o, "is inside terrain")
    world = {"tile": T, "w": W, "h": H, "ground": g.ravel().tolist(), "solid": s.ravel().tolist(), "biomes": BIOMES, "rooms": rooms, **out}
    assert all(d["k"] in frames for d in out["deco"])
    (ROOT / "maps/realm.json").write_text(json.dumps(world, separators=(",", ":")))
    return world


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    build_tiles()
    frames = build_props()
    build_backgrounds()
    w = build_map(frames)
    print(f"{len(frames)} props, {len(w['rooms'])} rooms, {len(w['foes'])} foes, {len(w['lamps'])} lamps, {len(w['embers'])} embers")


if __name__ == "__main__":
    main()
