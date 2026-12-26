#!/usr/bin/env python3
"""
Builds Hello World's cohesive 16-bit flat sprite atlas sheets and sprites.json.

Supports automatic drop-in Nano Banana overrides:
  Place any generated image (.png/.jpg/.jpeg/.webp) at:
    hello_world/art/nanobanana/<asset_id>.<ext>
  Re-run:
    python3 hello_world/tools/make_assets.py

- Backdrops are cover-cropped and horizontally seam-blended so 2D parallax scrolls seamlessly.
- Cutout sprites on magenta (#FF00FF) backgrounds are flood-fill keyed, despilled, trimmed,
  aspect-fit onto the bottom pivot, and alpha-thresholded for crisp Susuki rendering.
- Original bit.studio `ren` and `ren-side` sheets are preserved untouched.
"""

from __future__ import annotations

import json
import math
import random
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
SPRITES_DIR = ROOT / "hello_world" / "assets" / "sprites"
OVERRIDE_DIR = ROOT / "hello_world" / "art" / "nanobanana"

OUTLINE = (40, 30, 26, 255)
OUTLINE_SOFT = (62, 46, 38, 255)


def clamp(v: float) -> int:
    return max(0, min(255, int(round(v))))


def shade(col: tuple[int, int, int], d: int) -> tuple[int, int, int, int]:
    return (clamp(col[0] + d), clamp(col[1] + d), clamp(col[2] + d), 255)


def mix(
    a: tuple[int, int, int], b: tuple[int, int, int], t: float
) -> tuple[int, int, int, int]:
    return (
        clamp(a[0] + (b[0] - a[0]) * t),
        clamp(a[1] + (b[1] - a[1]) * t),
        clamp(a[2] + (b[2] - a[2]) * t),
        255,
    )


def add_outline(
    img: Image.Image, col: tuple[int, int, int, int] = OUTLINE
) -> Image.Image:
    w, h = img.size
    src = img.load()
    out = img.copy()
    dst = out.load()
    for y in range(h):
        for x in range(w):
            if src[x, y][3] >= 128:
                continue
            hit = False
            for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h and src[nx, ny][3] >= 128:
                    hit = True
                    break
            if hit:
                dst[x, y] = col
    return out


def find_override(asset_id: str) -> Path | None:
    for ext in (".png", ".jpg", ".jpeg", ".webp"):
        p = OVERRIDE_DIR / f"{asset_id}{ext}"
        if p.is_file():
            return p
    return None


def make_seamless_x(img: Image.Image) -> Image.Image:
    """Creates an exact zero-ghost mirror-seamless horizontal loop (width doubled, e.g. 480->960)."""
    w, h = img.size
    mirrored = img.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    out = Image.new("RGBA", (w * 2, h))
    out.paste(img, (0, 0))
    out.paste(mirrored, (w, 0))
    return out


def load_backdrop_override(path: Path, size: tuple[int, int]) -> Image.Image:
    im = Image.open(path).convert("RGBA")
    tw, th = size
    sw, sh = im.size
    scale = max(tw / sw, th / sh)
    nw, nh = max(tw, int(round(sw * scale))), max(th, int(round(sh * scale)))
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    ox = (nw - tw) // 2
    oy = (nh - th) // 2
    im = im.crop((ox, oy, ox + tw, oy + th))
    q = im.convert("RGB").quantize(
        colors=96, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE
    )
    im = q.convert("RGBA")
    return make_seamless_x(im)


def is_magenta_bg(r: int, g: int, b: int) -> bool:
    return r >= 135 and b >= 135 and g <= 125 and (r - g) >= 50 and (b - g) >= 50


def load_sprite_override(
    path: Path, size: tuple[int, int], margin: int = 2
) -> Image.Image:
    """Chroma-keys a Nano Banana sprite on solid magenta (#FF00FF), trims, fits bottom-centered."""
    raw = Image.open(path).convert("RGBA")
    # Work at manageable intermediate res so flood-fill is instant
    max_dim = 640
    if max(raw.size) > max_dim:
        s = max_dim / max(raw.size)
        raw = raw.resize(
            (int(raw.width * s), int(raw.height * s)), Image.Resampling.BILINEAR
        )
    w, h = raw.size
    px = raw.load()

    # Sample corner average as secondary bg match
    corners = [px[2, 2], px[w - 3, 2], px[2, h - 3], px[w - 3, h - 3]]
    bg_r = sum(c[0] for c in corners) / 4
    bg_g = sum(c[1] for c in corners) / 4
    bg_b = sum(c[2] for c in corners) / 4

    def is_bg(x: int, y: int) -> bool:
        r, g, b, a = px[x, y]
        if a < 100:
            return True
        if is_magenta_bg(r, g, b):
            return True
        # Match sampled corner color closely (handles slightly shifted magenta JPEG)
        if (
            abs(r - bg_r) + abs(g - bg_g) + abs(b - bg_b) < 75
            and bg_r > 130
            and bg_b > 130
            and bg_g < 130
        ):
            return True
        return False

    visited = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_bg(x, y):
                q.append((x, y))
                visited[y * w + x] = 1
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y * w + x] and is_bg(x, y):
                q.append((x, y))
                visited[y * w + x] = 1

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < w and 0 <= ny < h and not visited[ny * w + nx]:
                if is_bg(nx, ny):
                    visited[ny * w + nx] = 1
                    q.append((nx, ny))

    # Also remove trapped magenta holes (e.g., inside archways/wheels/handles)
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a > 0 and is_magenta_bg(r, g, b):
                px[x, y] = (0, 0, 0, 0)

    # Despill magenta fringes next to transparent pixels
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            near_trans = any(
                0 <= x + dx < w and 0 <= y + dy < h and px[x + dx, y + dy][3] == 0
                for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1))
            )
            if near_trans and r > g + 25 and b > g + 25:
                # Drop obvious JPEG magenta rim halo
                if (r - g) + (b - g) > 95:
                    px[x, y] = (0, 0, 0, 0)
                else:
                    ng = g
                    px[x, y] = (min(r, ng + 18), ng, min(b, ng + 18), a)

    bbox = raw.getbbox()
    tw, th = size
    canvas = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    if not bbox:
        return canvas
    cropped = raw.crop(bbox)
    cw, ch = cropped.size
    avail_w = max(4, tw - margin * 2)
    avail_h = max(4, th - margin * 2)
    scale = min(avail_w / cw, avail_h / ch)
    nw = max(2, int(round(cw * scale)))
    nh = max(2, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    # Clean crisp alpha threshold that preserves thin wrought-iron poles & chair legs
    rp = resized.load()
    for y in range(nh):
        for x in range(nw):
            r, g, b, a = rp[x, y]
            if a < 85 or is_magenta_bg(r, g, b):
                rp[x, y] = (0, 0, 0, 0)
            else:
                rp[x, y] = (r, g, b, 255)
    # Quantize slightly to crisp pixel-art clusters
    ox = (tw - nw) // 2
    oy = th - 1 - nh
    canvas.paste(resized, (ox, max(0, oy)), resized)
    return canvas


# ---------------------------------------------------------------------------
# Procedural high-craft 16-bit pixel art fallbacks (used when no override exists)
# ---------------------------------------------------------------------------


def draw_valley_sky(w: int = 480, h: int = 240) -> Image.Image:
    im = Image.new("RGBA", (w, h), (0, 0, 0, 255))
    px = im.load()
    top = (86, 146, 206)
    mid = (146, 194, 224)
    low = (242, 202, 146)
    warm = (248, 178, 122)
    for y in range(h):
        t = y / (h - 1)
        if t < 0.45:
            c = mix(top, mid, t / 0.45)
        elif t < 0.8:
            c = mix(mid, low, (t - 0.45) / 0.35)
        else:
            c = mix(low, warm, (t - 0.8) / 0.2)
        for x in range(w):
            bayer = ((x & 1) ^ (y & 1)) * 2 - 1
            px[x, y] = (
                clamp(c[0] + bayer * 2),
                clamp(c[1] + bayer * 2),
                clamp(c[2] + bayer * 2),
                255,
            )
    # Soft warm golden sun glow in the east-mid sky
    sx, sy = 365, 132
    for y in range(max(0, sy - 58), min(h, sy + 58)):
        for x in range(max(0, sx - 58), min(w, sx + 58)):
            d = math.hypot(x - sx, y - sy)
            if d < 14:
                px[x, y] = (255, 248, 214, 255)
            elif d < 28:
                r, g, b, _ = px[x, y]
                t = (1 - (d - 14) / 14) * 0.45
                px[x, y] = mix((r, g, b), (255, 232, 176), t)
            elif d < 54:
                r, g, b, _ = px[x, y]
                t = (1 - (d - 28) / 26) * 0.16
                px[x, y] = mix((r, g, b), (252, 206, 150), t)
    # Soft painted pixel-art cumulus clouds (wrapped seamlessly!)
    dr = ImageDraw.Draw(im)
    clouds = [
        (56, 56, 36, 13),
        (186, 40, 44, 15),
        (308, 70, 32, 11),
        (420, 48, 38, 13),
        (118, 96, 28, 9),
        (254, 108, 26, 8),
    ]
    for cx, cy, rx, ry in clouds:
        for ox in (-w, 0, w):
            x = cx + ox
            for px0, py0, r0, r1 in [
                (x - rx * 0.45, cy + 2, rx * 0.52, ry * 0.72),
                (x, cy - 2, rx * 0.58, ry * 0.95),
                (x + rx * 0.5, cy + 3, rx * 0.45, ry * 0.65),
            ]:
                dr.ellipse(
                    (px0 - r0, py0 - r1 + 3, px0 + r0, py0 + r1 + 3),
                    fill=(224, 208, 202, 255),
                )
                dr.ellipse(
                    (px0 - r0, py0 - r1, px0 + r0, py0 + r1), fill=(252, 244, 230, 255)
                )
    return im


def draw_valley_far(w: int = 480, h: int = 120) -> Image.Image:
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = im.load()
    for x in range(w):
        th = x / w * math.tau
        ridge = (
            50
            + math.sin(th * 2 + 0.5) * 20
            + math.sin(th * 5 + 1.4) * 9
            + math.cos(th * 9) * 3
        )
        top_y = int(round(ridge))
        for y in range(max(0, top_y), h):
            depth = (y - top_y) / max(1, h - top_y)
            c = mix((148, 166, 198), (112, 134, 168), min(1.0, depth * 1.1))
            if y == top_y:
                c = (182, 196, 218, 255)
            elif y - top_y < 6 and math.sin(th * 4 + 0.2) > 0.25:
                c = mix((178, 186, 206), c[:3], (y - top_y) / 6)
            px[x, y] = c
    return im


def draw_valley_mid(w: int = 480, h: int = 140) -> Image.Image:
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = im.load()
    rng = random.Random(42)
    # Back olive-gold rolling hill band
    for x in range(w):
        th = x / w * math.tau
        ridge = (
            48
            + math.sin(th * 2 + 2.1) * 16
            + math.cos(th * 4 + 0.6) * 8
            + math.sin(th * 7) * 2
        )
        ty = int(round(ridge))
        for y in range(max(0, ty), h):
            slope = math.cos(th * 2 + 2.1)
            sun = 14 if slope < 0 else -10
            base = mix((134, 152, 88), (88, 114, 70), min(1.0, (y - ty) / 70))
            if y % 6 == 0 and ((x + y) % 5 == 0):
                sun += 6
            px[x, y] = shade(base[:3], sun)
    # Foreground sunlit ridge with terraced stripes
    for x in range(w):
        th = x / w * math.tau
        ridge = 84 + math.sin(th * 3 + 0.4) * 13 + math.cos(th * 6 + 1.8) * 5
        ty = int(round(ridge))
        for y in range(max(0, ty), h):
            base = mix((150, 166, 94), (104, 128, 72), min(1.0, (y - ty) / 56))
            if y == ty:
                base = (178, 192, 112, 255)
            elif (y - ty) % 10 == 4 and (x // 6) % 2 == 0:
                base = shade(base[:3], -10)
            px[x, y] = base
    dr = ImageDraw.Draw(im)
    # Tiny distant Tuscan villas and cypress rows on the crests
    for vx, vy in ((92, 42), (264, 52), (402, 46)):
        dr.rectangle((vx, vy, vx + 16, vy + 9), fill=(214, 186, 138, 255))
        dr.polygon(
            [(vx - 2, vy), (vx + 8, vy - 5), (vx + 18, vy)], fill=(176, 92, 62, 255)
        )
        dr.rectangle((vx + 18, vy - 9, vx + 22, vy + 9), fill=(198, 170, 124, 255))
        dr.polygon(
            [(vx + 17, vy - 9), (vx + 20, vy - 12), (vx + 23, vy - 9)],
            fill=(166, 84, 56, 255),
        )
    for cx in (68, 74, 80, 116, 122, 244, 250, 290, 296, 384, 390, 430):
        th = cx / w * math.tau
        cy = int(round(48 + math.sin(th * 2 + 2.1) * 16 + math.cos(th * 4 + 0.6) * 8))
        ch = rng.randint(10, 16)
        dr.ellipse((cx - 2, cy - ch, cx + 2, cy + 2), fill=(54, 78, 48, 255))
    for cx in range(18, w, 34):
        th = cx / w * math.tau
        cy = int(round(84 + math.sin(th * 3 + 0.4) * 13 + math.cos(th * 6 + 1.8) * 5))
        dr.ellipse((cx - 2, cy - 13, cx + 2, cy + 2), fill=(48, 72, 44, 255))
        if cx % 68 == 18:
            dr.ellipse((cx + 5, cy - 10, cx + 9, cy + 2), fill=(58, 84, 48, 255))
    return im


def draw_cellar_bg(w: int = 480, h: int = 240) -> Image.Image:
    im = Image.new("RGBA", (w, h), (38, 26, 24, 255))
    dr = ImageDraw.Draw(im)
    px = im.load()
    # Warm earthy terracotta brick texture across whole vault backing
    for y in range(h):
        row = y // 8
        for x in range(w):
            bx = (x + (row & 1) * 8) % 16
            by = y % 8
            dark = 18 if y < 60 else int((y - 60) * 0.08)
            if bx == 0 or by == 0:
                px[x, y] = (
                    clamp(44 - dark * 0.5),
                    clamp(26 - dark * 0.4),
                    clamp(22 - dark * 0.4),
                    255,
                )
            else:
                v = ((row * 17 + (x // 16) * 31) % 13) - 6
                px[x, y] = (
                    clamp(96 - dark + v),
                    clamp(54 - dark * 0.7 + v * 0.6),
                    clamp(40 - dark * 0.5 + v * 0.4),
                    255,
                )
    # Four repeating grand vaulted Roman brick arches
    span = w // 4
    for i in range(4):
        x0 = i * span
        cx = x0 + span // 2
        # Dark recessed vault alcove
        dr.rectangle((x0 + 18, 96, x0 + span - 18, h), fill=(30, 20, 18, 255))
        dr.pieslice(
            (x0 + 18, 42, x0 + span - 18, 150), 180, 360, fill=(30, 20, 18, 255)
        )
        # Subtle inner distant wine-rack shelves inside alcove
        for sy in range(118, h - 18, 20):
            dr.rectangle((x0 + 26, sy, x0 + span - 26, sy + 3), fill=(62, 38, 28, 255))
            for bx in range(x0 + 30, x0 + span - 30, 7):
                dr.rectangle((bx, sy - 6, bx + 4, sy - 1), fill=(72, 28, 30, 255))
        # Carved travertine arch ring & keystone
        for r_off, col in (
            (0, (148, 118, 92, 255)),
            (5, (118, 86, 66, 255)),
            (9, (68, 44, 34, 255)),
        ):
            dr.arc(
                (x0 + 18 - r_off, 42 - r_off, x0 + span - 18 + r_off, 150 + r_off),
                180,
                360,
                fill=col,
                width=3,
            )
        dr.rectangle(
            (cx - 7, 30, cx + 7, 46), fill=(166, 146, 120, 255), outline=OUTLINE
        )
        # Massive stone pillars between arches
        dr.rectangle((x0, 92, x0 + 16, h), fill=(108, 88, 72, 255))
        dr.rectangle((x0 + span - 16, 92, x0 + span - 1, h), fill=(92, 74, 60, 255))
        dr.rectangle((x0 - 2, 86, x0 + 20, 96), fill=(154, 134, 110, 255))
        # Faint warm light shaft descending from high cellar vent grate
        if i % 2 == 1:
            dr.polygon(
                [(cx - 12, 0), (cx + 12, 0), (cx + 34, h), (cx - 26, h)],
                fill=(238, 198, 128, 22),
            )
    return im


def draw_lamp(lit: bool) -> Image.Image:
    im = Image.new("RGBA", (24, 60), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    # Stone plinth & base
    dr.rectangle((7, 52, 16, 58), fill=(138, 128, 116, 255))
    dr.rectangle((8, 46, 15, 52), fill=(62, 60, 64, 255))
    # Sturdy iron pole (never breaks into dots!)
    dr.rectangle((10, 16, 13, 46), fill=(52, 50, 56, 255))
    dr.line((10, 16, 10, 46), fill=(90, 88, 96, 255))
    # Decorative scroll bracket
    dr.rectangle((6, 15, 17, 17), fill=(52, 50, 56, 255))
    # Lantern glass housing
    glass = (255, 220, 122, 255) if lit else (142, 172, 184, 255)
    core = (255, 248, 206, 255) if lit else (188, 212, 220, 255)
    dr.rectangle((7, 6, 16, 15), fill=glass)
    dr.rectangle((9, 8, 14, 13), fill=core)
    dr.line((7, 6, 7, 15), fill=(48, 44, 48, 255))
    dr.line((16, 6, 16, 15), fill=(48, 44, 48, 255))
    # Iron cupola roof & finial
    dr.polygon([(5, 6), (12, 1), (18, 6)], fill=(54, 52, 58, 255))
    dr.point((12, 0), fill=(186, 154, 88, 255))
    return add_outline(im)


def draw_sconce(lit: bool) -> Image.Image:
    im = Image.new("RGBA", (20, 32), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    dr.rectangle((8, 14, 11, 27), fill=(64, 58, 56, 255))
    dr.rectangle((6, 12, 13, 15), fill=(86, 74, 64, 255))
    if lit:
        dr.polygon([(6, 12), (10, 2), (14, 12)], fill=(248, 148, 56, 255))
        dr.polygon([(8, 12), (10, 5), (12, 12)], fill=(255, 236, 150, 255))
    else:
        dr.rectangle((8, 8, 11, 12), fill=(116, 112, 110, 255))
    return add_outline(im)


def draw_cypress() -> Image.Image:
    im = Image.new("RGBA", (32, 88), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    # Sturdy trunk
    dr.rectangle((14, 70, 17, 86), fill=(104, 72, 48, 255))
    dr.line((14, 70, 14, 86), fill=(134, 96, 66, 255))
    # Layered sunlit Italian cypress silhouette
    layers = [
        (16, 66, 10, 10),
        (16, 56, 9, 12),
        (16, 44, 8, 12),
        (16, 32, 6, 11),
        (16, 20, 4, 10),
        (16, 10, 2, 7),
    ]
    for cx, cy, rx, ry in layers:
        dr.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=(42, 74, 44, 255))
        dr.ellipse((cx - rx, cy - ry, cx + rx - 2, cy + ry - 2), fill=(58, 98, 54, 255))
        dr.ellipse((cx - rx + 1, cy - ry + 1, cx + 1, cy), fill=(82, 124, 64, 255))
    return add_outline(im)


def draw_olive() -> Image.Image:
    im = Image.new("RGBA", (56, 64), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    # Gnarled trunk & branches
    dr.polygon([(24, 62), (26, 42), (32, 42), (34, 62)], fill=(116, 88, 64, 255))
    dr.line((26, 44, 16, 32), fill=(106, 80, 58, 255), width=4)
    dr.line((31, 44, 40, 32), fill=(106, 80, 58, 255), width=4)
    # Layered silvery-green Mediterranean olive canopy
    blobs = [
        (16, 28, 12, 10),
        (38, 28, 12, 10),
        (28, 18, 15, 11),
        (22, 22, 11, 9),
        (34, 22, 11, 9),
    ]
    for cx, cy, rx, ry in blobs:
        dr.ellipse(
            (cx - rx, cy - ry + 3, cx + rx, cy + ry + 3), fill=(88, 108, 72, 255)
        )
    for cx, cy, rx, ry in blobs:
        dr.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=(124, 146, 98, 255))
    for cx, cy, rx, ry in blobs:
        dr.ellipse((cx - rx + 2, cy - ry + 1, cx + 2, cy), fill=(166, 186, 134, 255))
    return add_outline(im)


def draw_arch(sea: bool = False) -> Image.Image:
    w, h = (76, 80) if sea else (72, 76)
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    stone = (206, 198, 182, 255) if sea else (212, 192, 160, 255)
    stone_sh = (158, 148, 134, 255) if sea else (164, 144, 116, 255)
    roof = (176, 96, 68, 255)
    # Main facade with open arch cutout
    dr.rectangle((6, 12, w - 7, h - 2), fill=stone)
    dr.rectangle((w - 14, 12, w - 7, h - 2), fill=stone_sh)
    # Terracotta coping roof
    dr.rectangle((2, 6, w - 3, 13), fill=roof)
    dr.line((2, 6, w - 3, 6), fill=(214, 134, 96, 255))
    # Cutout arched opening (real alpha transparency!)
    ax0, ax1 = 20, w - 21
    dr.rectangle((ax0, 38, ax1, h - 1), fill=(0, 0, 0, 0))
    dr.pieslice((ax0, 18, ax1, 58), 180, 360, fill=(0, 0, 0, 0))
    # Stone voussoir border & keystone
    dr.arc((ax0 - 4, 14, ax1 + 4, 62), 180, 360, fill=stone_sh, width=4)
    dr.rectangle((w // 2 - 4, 12, w // 2 + 4, 21), fill=(232, 218, 192, 255))
    # Mortar block lines
    for y in range(20, h - 4, 10):
        dr.line((6, y, ax0 - 1, y), fill=stone_sh)
        dr.line((ax1 + 1, y, w - 7, y), fill=stone_sh)
    if sea:
        # Open iron gate accent bars at top & ivy
        for gx in range(ax0 + 6, ax1, 8):
            dr.line((gx, 24, gx, 38), fill=(58, 60, 66, 255))
    else:
        # Cascading Tuscan ivy leaves
        for ix, iy in ((12, 16), (15, 22), (10, 28), (w - 16, 18), (w - 13, 25)):
            dr.ellipse((ix - 3, iy - 2, ix + 3, iy + 2), fill=(76, 118, 56, 255))
    return add_outline(im)


def draw_villa_side() -> Image.Image:
    w, h = 140, 112
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    # Main golden-ochre stucco facade
    dr.rectangle((10, 34, w - 11, h - 2), fill=(228, 186, 118, 255))
    dr.rectangle((10, 34, w - 11, 42), fill=(198, 152, 92, 255))
    dr.rectangle((w - 22, 34, w - 11, h - 2), fill=(198, 152, 92, 255))
    # Stone plinth base
    dr.rectangle((8, h - 14, w - 9, h - 2), fill=(176, 160, 138, 255))
    # Terracotta barrel-tile roof
    dr.polygon([(4, 34), (70, 6), (w - 5, 34)], fill=(184, 92, 58, 255))
    for rx in range(12, w - 12, 8):
        top_y = int(34 - (1 - abs(rx - 70) / 66) * 26)
        dr.line((rx, top_y, rx, 34), fill=(138, 66, 42, 255))
    dr.line((6, 33, w - 7, 33), fill=(116, 54, 36, 255))
    # Arched timber doorway
    dr.rectangle((58, 72, 82, h - 2), fill=(112, 70, 44, 255))
    dr.pieslice((58, 60, 82, 84), 180, 360, fill=(112, 70, 44, 255))
    dr.arc((55, 57, 85, 87), 180, 360, fill=(188, 174, 150, 255), width=3)
    # Sage shuttered windows + geranium flower boxes
    for wx, wy in ((24, 52), (96, 52), (24, 78), (96, 78)):
        dr.rectangle((wx, wy, wx + 20, wy + 20), fill=(62, 82, 94, 255))
        dr.rectangle((wx + 2, wy + 2, wx + 8, wy + 18), fill=(122, 164, 184, 255))
        dr.rectangle((wx + 12, wy + 2, wx + 18, wy + 18), fill=(102, 142, 162, 255))
        dr.rectangle((wx - 7, wy, wx - 1, wy + 20), fill=(96, 128, 92, 255))
        dr.rectangle((wx + 21, wy, wx + 27, wy + 20), fill=(82, 110, 78, 255))
        dr.rectangle((wx - 2, wy + 20, wx + 22, wy + 24), fill=(166, 94, 62, 255))
        for fx in (wx + 2, wx + 8, wx + 14, wx + 18):
            dr.ellipse((fx - 2, wy + 16, fx + 2, wy + 20), fill=(216, 68, 58, 255))
    # Upper center wrought-iron balcony window
    dr.rectangle((62, 42, 78, 58), fill=(62, 82, 94, 255))
    dr.rectangle((56, 56, 84, 62), fill=(52, 48, 52, 255))
    return add_outline(im)


def draw_bench() -> Image.Image:
    im = Image.new("RGBA", (42, 24), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    dr.rectangle((4, 10, 37, 15), fill=(216, 198, 170, 255))
    dr.line((4, 10, 37, 10), fill=(242, 228, 204, 255))
    dr.rectangle((7, 15, 12, 22), fill=(162, 146, 122, 255))
    dr.rectangle((29, 15, 34, 22), fill=(162, 146, 122, 255))
    return add_outline(im)


def draw_pot() -> Image.Image:
    im = Image.new("RGBA", (20, 24), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    dr.polygon([(5, 13), (14, 13), (13, 22), (6, 22)], fill=(192, 102, 66, 255))
    dr.rectangle((4, 11, 15, 13), fill=(216, 126, 86, 255))
    dr.ellipse((4, 4, 15, 12), fill=(68, 112, 54, 255))
    for fx, fy in ((7, 6), (11, 5), (9, 9), (13, 8)):
        dr.ellipse((fx - 1, fy - 1, fx + 1, fy + 1), fill=(224, 72, 64, 255))
    return add_outline(im)


def draw_well() -> Image.Image:
    im = Image.new("RGBA", (44, 54), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    # Stone ring base
    dr.rectangle((8, 34, 35, 52), fill=(192, 176, 152, 255))
    dr.rectangle((6, 32, 37, 36), fill=(224, 210, 188, 255))
    dr.ellipse((10, 30, 33, 35), fill=(48, 86, 104, 255))
    # Timber posts
    dr.rectangle((10, 14, 13, 33), fill=(122, 82, 52, 255))
    dr.rectangle((30, 14, 33, 33), fill=(104, 68, 42, 255))
    dr.line((21, 18, 21, 32), fill=(204, 184, 138, 255))
    # Clay pitched roof
    dr.polygon([(3, 18), (22, 3), (40, 18)], fill=(184, 92, 58, 255))
    for rx in range(8, 36, 6):
        dr.line((rx, 10, rx, 18), fill=(138, 66, 42, 255))
    return add_outline(im)


def draw_vine() -> Image.Image:
    im = Image.new("RGBA", (60, 44), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    # Wooden trellis posts & crossbeams
    for px0 in (6, 29, 52):
        dr.rectangle((px0, 10, px0 + 3, 42), fill=(122, 84, 52, 255))
    dr.rectangle((4, 12, 56, 15), fill=(142, 98, 62, 255))
    dr.rectangle((4, 26, 56, 28), fill=(122, 84, 52, 255))
    # Leafy green vine canopy + purple Chianti grape clusters
    for vx in range(8, 54, 7):
        dr.ellipse((vx - 6, 8, vx + 6, 24), fill=(68, 108, 54, 255))
        dr.ellipse((vx - 4, 8, vx + 4, 18), fill=(98, 142, 66, 255))
    for gx in (15, 25, 38, 46):
        for dx, dy in ((0, 0), (3, 0), (1, 3), (2, 6)):
            dr.ellipse(
                (gx + dx - 1, 21 + dy - 1, gx + dx + 1, 21 + dy + 1),
                fill=(116, 48, 104, 255),
            )
    return add_outline(im)


def draw_barrel_stack() -> Image.Image:
    im = Image.new("RGBA", (44, 36), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    for bx, by in ((4, 17), (22, 17), (13, 3)):
        dr.ellipse((bx, by, bx + 17, by + 18), fill=(138, 90, 52, 255))
        dr.rectangle((bx, by + 5, bx + 17, by + 13), fill=(154, 104, 62, 255))
        dr.line((bx + 2, by + 5, bx + 15, by + 5), fill=(62, 58, 62, 255), width=2)
        dr.line((bx + 2, by + 13, bx + 15, by + 13), fill=(62, 58, 62, 255), width=2)
    return add_outline(im)


def draw_ledge_stone() -> Image.Image:
    w, h = 88, 20
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    dr.rectangle((2, 2, w - 3, 10), fill=(214, 198, 170, 255))
    dr.line((2, 2, w - 3, 2), fill=(242, 230, 204, 255))
    dr.rectangle((2, 10, w - 3, 15), fill=(148, 134, 112, 255))
    for cx in (8, 30, 54, 74):
        dr.rectangle((cx, 13, cx + 8, 18), fill=(122, 108, 90, 255))
    for bx in range(14, w - 6, 16):
        dr.line((bx, 2, bx, 10), fill=(148, 134, 112, 255))
    # Moss tufts
    for mx in (12, 42, 68):
        dr.ellipse((mx - 4, 1, mx + 4, 5), fill=(104, 138, 72, 255))
    return add_outline(im)


def draw_catwalk() -> Image.Image:
    w, h = 96, 18
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    dr.rectangle((2, 2, w - 3, 8), fill=(148, 104, 64, 255))
    dr.line((2, 2, w - 3, 2), fill=(182, 136, 86, 255))
    for bx in range(8, w - 4, 12):
        dr.line((bx, 2, bx, 8), fill=(86, 56, 36, 255))
    dr.rectangle((2, 8, w - 3, 11), fill=(76, 50, 34, 255))
    for px0 in (10, 44, 78):
        dr.rectangle((px0, 11, px0 + 6, 16), fill=(62, 58, 58, 255))
    return add_outline(im)


def draw_aqueduct_arch() -> Image.Image:
    w, h = 112, 108
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    # Stone top bridge deck + brick body
    dr.rectangle((2, 4, w - 3, 106), fill=(148, 86, 62, 255))
    dr.rectangle((0, 0, w - 1, 10), fill=(196, 180, 154, 255))
    dr.line((0, 0, w - 1, 0), fill=(228, 214, 188, 255))
    # Huge open Roman arch cutout
    dr.rectangle((22, 46, w - 23, 107), fill=(0, 0, 0, 0))
    dr.pieslice((22, 20, w - 23, 72), 180, 360, fill=(0, 0, 0, 0))
    dr.arc((18, 16, w - 19, 76), 180, 360, fill=(194, 174, 146, 255), width=4)
    # Keystone
    dr.rectangle((w // 2 - 5, 13, w // 2 + 5, 22), fill=(214, 198, 172, 255))
    for y in range(20, 104, 12):
        dr.line((4, y, 20, y), fill=(96, 54, 40, 255))
        dr.line((w - 20, y, w - 4, y), fill=(96, 54, 40, 255))
    return add_outline(im)


def draw_signpost() -> Image.Image:
    im = Image.new("RGBA", (32, 42), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    dr.rectangle((14, 10, 17, 40), fill=(116, 80, 50, 255))
    dr.polygon(
        [(4, 6), (25, 6), (30, 11), (25, 16), (4, 16)], fill=(196, 158, 106, 255)
    )
    dr.line((6, 8, 24, 8), fill=(228, 196, 142, 255))
    dr.line((8, 11, 22, 11), fill=(92, 62, 40, 255))
    dr.polygon(
        [(27, 20), (8, 20), (3, 25), (8, 30), (27, 30)], fill=(182, 142, 94, 255)
    )
    dr.line((10, 25, 23, 25), fill=(86, 58, 38, 255))
    return add_outline(im)


def draw_wildflowers() -> Image.Image:
    """Two-frame gently swaying meadow wildflowers (replaces spiky voxel grass!)."""
    sheet = Image.new("RGBA", (48, 18), (0, 0, 0, 0))
    for frame in range(2):
        sway = frame
        dr = ImageDraw.Draw(sheet)
        ox = frame * 24
        # Soft grass blades
        for bx, bh in ((5, 6), (8, 8), (11, 6), (15, 7), (18, 6)):
            dr.line((ox + bx, 16, ox + bx + sway, 16 - bh), fill=(96, 134, 62, 255))
        # Poppies & chamomile & lavender specks
        flowers = [
            (ox + 6 + sway, 9, (226, 86, 68, 255)),
            (ox + 12 + sway, 7, (248, 226, 128, 255)),
            (ox + 17 + sway, 9, (158, 126, 202, 255)),
        ]
        for fx, fy, col in flowers:
            dr.ellipse((fx - 1, fy - 1, fx + 1, fy + 1), fill=col)
    return sheet


def draw_cafe_table() -> Image.Image:
    im = Image.new("RGBA", (38, 42), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    # Chairs & table base
    dr.rectangle((4, 28, 10, 39), fill=(58, 52, 52, 255))
    dr.rectangle((28, 28, 34, 39), fill=(58, 52, 52, 255))
    dr.rectangle((18, 12, 20, 39), fill=(72, 66, 62, 255))
    dr.ellipse((11, 25, 27, 31), fill=(238, 228, 208, 255))
    dr.rectangle((15, 24, 17, 26), fill=(255, 255, 255, 255))
    dr.rectangle((21, 24, 23, 26), fill=(255, 255, 255, 255))
    # Striped cream & terracotta umbrella
    dr.pieslice((2, 3, 36, 24), 180, 360, fill=(244, 232, 206, 255))
    for i in (0, 2, 4):
        x0 = 4 + i * 5
        dr.polygon([(19, 3), (x0, 14), (x0 + 5, 14)], fill=(192, 82, 58, 255))
    dr.line((2, 14, 36, 14), fill=(154, 62, 44, 255), width=2)
    return add_outline(im)


def draw_flower_cart() -> Image.Image:
    im = Image.new("RGBA", (48, 38), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    # Cart bed & awning handles
    dr.rectangle((6, 16, 40, 28), fill=(158, 108, 66, 255))
    dr.line((40, 22, 46, 18), fill=(122, 80, 48, 255), width=2)
    # Wheels
    for wx in (14, 32):
        dr.ellipse((wx - 6, 24, wx + 6, 36), fill=(104, 70, 44, 255))
        dr.ellipse((wx - 3, 27, wx + 3, 33), fill=(212, 186, 148, 255))
    # Sunflowers, lavender, red geraniums
    dr.rectangle((7, 10, 39, 17), fill=(68, 112, 52, 255))
    for fx, col in (
        (11, (246, 206, 56, 255)),
        (17, (246, 206, 56, 255)),
        (24, (152, 118, 202, 255)),
        (30, (226, 78, 66, 255)),
        (36, (226, 78, 66, 255)),
    ):
        dr.ellipse((fx - 3, 6, fx + 3, 13), fill=col)
    return add_outline(im)


def draw_boat() -> Image.Image:
    """Two-frame gently bobbing Mediterranean fishing boat."""
    sheet = Image.new("RGBA", (128, 38), (0, 0, 0, 0))
    for frame in range(2):
        dy = frame
        part = Image.new("RGBA", (64, 38), (0, 0, 0, 0))
        dr = ImageDraw.Draw(part)
        # Mast & folded sail
        dr.rectangle((30, 4 + dy, 32, 24 + dy), fill=(128, 90, 56, 255))
        dr.polygon(
            [(33, 6 + dy), (48, 20 + dy), (33, 20 + dy)], fill=(248, 238, 218, 255)
        )
        # White & cobalt hull with terracotta stripe
        dr.polygon(
            [(4, 22 + dy), (58, 22 + dy), (50, 34 + dy), (12, 34 + dy)],
            fill=(242, 236, 224, 255),
        )
        dr.line((8, 26 + dy, 54, 26 + dy), fill=(48, 108, 166, 255), width=3)
        dr.line((10, 30 + dy, 52, 30 + dy), fill=(192, 82, 58, 255), width=2)
        part = add_outline(part)
        sheet.paste(part, (frame * 64, 0))
    return sheet


def draw_lighthouse() -> Image.Image:
    im = Image.new("RGBA", (52, 96), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    # Tapered stone tower
    dr.polygon([(12, 93), (17, 26), (35, 26), (40, 93)], fill=(238, 228, 208, 255))
    dr.polygon([(28, 26), (35, 26), (40, 93), (30, 93)], fill=(198, 186, 168, 255))
    # Coastal terracotta stripes
    dr.polygon([(15, 58), (16, 44), (36, 44), (37, 58)], fill=(188, 86, 58, 255))
    # Arched timber door
    dr.rectangle((22, 78, 30, 93), fill=(96, 62, 42, 255))
    dr.pieslice((22, 73, 30, 82), 180, 360, fill=(96, 62, 42, 255))
    # Gallery railing & lantern room
    dr.rectangle((14, 22, 38, 26), fill=(64, 62, 66, 255))
    dr.rectangle((18, 11, 34, 22), fill=(255, 232, 148, 255))
    dr.rectangle((21, 13, 31, 20), fill=(255, 250, 218, 255))
    # Terracotta dome cupola
    dr.pieslice((15, 2, 37, 19), 180, 360, fill=(184, 82, 56, 255))
    dr.line((26, 0, 26, 3), fill=(64, 62, 66, 255))
    return add_outline(im)


def draw_crates() -> Image.Image:
    im = Image.new("RGBA", (34, 26), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    dr.rectangle((3, 10, 19, 24), fill=(166, 122, 74, 255))
    dr.line((3, 10, 19, 24), fill=(112, 78, 46, 255))
    dr.line((19, 10, 3, 24), fill=(112, 78, 46, 255))
    # Terracotta amphora beside crate
    dr.ellipse((21, 11, 31, 24), fill=(192, 104, 68, 255))
    dr.rectangle((24, 6, 28, 12), fill=(214, 126, 86, 255))
    return add_outline(im)


def draw_npc(
    hair: tuple[int, int, int],
    skin: tuple[int, int, int],
    top: tuple[int, int, int],
    bottom: tuple[int, int, int],
    accent: tuple[int, int, int],
    hat: tuple[int, int, int] | None = None,
    prop: str = "",
) -> Image.Image:
    """Two-frame cozy 16-bit flat NPC matching Ren's warm outlined proportions."""
    sheet = Image.new("RGBA", (64, 48), (0, 0, 0, 0))
    for frame in range(2):
        bob = frame
        part = Image.new("RGBA", (32, 48), (0, 0, 0, 0))
        dr = ImageDraw.Draw(part)
        # Shoes & legs
        dr.rectangle((11, 41, 14, 45), fill=(72, 52, 38, 255))
        dr.rectangle((17, 41, 20, 45), fill=(72, 52, 38, 255))
        dr.rectangle((11, 32 + bob, 15, 41), fill=bottom)
        dr.rectangle((16, 32 + bob, 20, 41), fill=shade(bottom, -14))
        # Torso & accent sash/apron
        dr.rectangle((10, 22 + bob, 21, 33 + bob), fill=top)
        dr.rectangle((11, 24 + bob, 20, 32 + bob), fill=accent)
        # Arms & hands
        dr.rectangle((7, 23 + bob, 10, 31 + bob), fill=shade(top, -10))
        dr.rectangle((21, 23 + bob, 24, 31 + bob), fill=shade(top, -10))
        dr.rectangle((7, 30 + bob, 10, 33 + bob), fill=skin)
        dr.rectangle((21, 30 + bob, 24, 33 + bob), fill=skin)
        # Head & expressive pixel eyes
        dr.ellipse((9, 8 + bob, 22, 22 + bob), fill=skin)
        dr.rectangle((9, 7 + bob, 22, 13 + bob), fill=hair)
        dr.rectangle((8, 9 + bob, 10, 16 + bob), fill=hair)
        dr.rectangle((21, 9 + bob, 23, 16 + bob), fill=hair)
        dr.rectangle((12, 15 + bob, 13, 17 + bob), fill=OUTLINE)
        dr.rectangle((18, 15 + bob, 19, 17 + bob), fill=OUTLINE)
        # Optional hat
        if hat is not None:
            dr.rectangle((6, 9 + bob, 25, 11 + bob), fill=hat)
            dr.rectangle((9, 5 + bob, 22, 9 + bob), fill=shade(hat, 10))
        # Signature tiny prop
        if prop == "brush":
            dr.line((23, 28 + bob, 27, 20 + bob), fill=(122, 82, 48, 255), width=2)
            dr.ellipse((26, 17 + bob, 29, 20 + bob), fill=(214, 72, 62, 255))
        elif prop == "bread":
            dr.ellipse((21, 27 + bob, 29, 34 + bob), fill=(214, 156, 86, 255))
        elif prop == "lute":
            dr.ellipse((19, 26 + bob, 27, 34 + bob), fill=(176, 112, 60, 255))
            dr.line((25, 26 + bob, 28, 18 + bob), fill=(104, 68, 40, 255), width=2)
        elif prop == "book":
            dr.rectangle((21, 27 + bob, 28, 34 + bob), fill=(238, 226, 200, 255))
        elif prop == "candle":
            dr.rectangle((23, 24 + bob, 26, 31 + bob), fill=(246, 232, 194, 255))
            dr.ellipse((23, 20 + bob, 26, 24 + bob), fill=(255, 212, 96, 255))
        part = add_outline(part)
        sheet.paste(part, (frame * 32, 0))
    return sheet


def draw_fx_halo() -> Image.Image:
    size = 64
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    px = im.load()
    c = (size - 1) * 0.5
    for y in range(size):
        for x in range(size):
            d = math.hypot(x - c, y - c) / c
            if d < 1.0:
                a = int(((1.0 - d) ** 2.1) * 165)
                px[x, y] = (255, 208, 116, a)
    return im


def draw_fx_firefly() -> Image.Image:
    im = Image.new("RGBA", (8, 8), (0, 0, 0, 0))
    px = im.load()
    for y in range(8):
        for x in range(8):
            d = math.hypot(x - 3.5, y - 3.5) / 3.5
            if d < 1.0:
                px[x, y] = (255, 238, 134, int(((1.0 - d) ** 1.6) * 255))
    return im


def draw_fx_leaf() -> Image.Image:
    sheet = Image.new("RGBA", (20, 10), (0, 0, 0, 0))
    dr = ImageDraw.Draw(sheet)
    dr.polygon([(2, 5), (5, 2), (8, 5), (5, 7)], fill=(166, 186, 104, 255))
    dr.polygon([(12, 3), (17, 4), (15, 8), (11, 6)], fill=(214, 178, 92, 255))
    return sheet


def draw_fx_gull() -> Image.Image:
    sheet = Image.new("RGBA", (48, 14), (0, 0, 0, 0))
    dr = ImageDraw.Draw(sheet)
    # Frame 0: wings up
    dr.line((3, 4, 12, 9), fill=(246, 244, 236, 255), width=2)
    dr.line((12, 9, 21, 4), fill=(246, 244, 236, 255), width=2)
    dr.point((12, 9), fill=(72, 74, 82, 255))
    # Frame 1: wings glide flat/down
    dr.line((27, 9, 36, 6), fill=(246, 244, 236, 255), width=2)
    dr.line((36, 6, 45, 9), fill=(246, 244, 236, 255), width=2)
    dr.point((36, 6), fill=(72, 74, 82, 255))
    return sheet


def draw_fx_ripple() -> Image.Image:
    im = Image.new("RGBA", (20, 8), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    dr.line((2, 3, 17, 3), fill=(224, 248, 255, 190), width=1)
    dr.line((5, 5, 14, 5), fill=(172, 232, 244, 140), width=1)
    return im


def build_all() -> None:
    SPRITES_DIR.mkdir(parents=True, exist_ok=True)
    sprites_json_path = SPRITES_DIR / "sprites.json"
    existing = json.loads(sprites_json_path.read_text(encoding="utf-8"))
    # Preserve original bit.studio sheets untouched!
    sheets: list[dict] = [
        s for s in existing["sheets"] if s["id"] in ("ren", "ren-side")
    ]

    overridden: list[str] = []
    generated: list[str] = []

    def add_sheet(
        asset_id: str,
        img: Image.Image,
        frame_w: int,
        frame_h: int,
        pivot: list[float],
        height: float,
        shadow: float,
        anims: dict,
        additive: bool = False,
        glow: bool = False,
    ) -> None:
        out = SPRITES_DIR / f"{asset_id}.png"
        img.save(out, "PNG")
        sheets.append(
            {
                "id": asset_id,
                "file": f"sprites/{asset_id}.png",
                "frameW": frame_w,
                "frameH": frame_h,
                "pivot": pivot,
                "height": height,
                "additive": additive,
                "glow": glow,
                "shadow": shadow,
                "anims": anims,
            }
        )

    def static_anim(fps: float = 1.0) -> dict:
        return {"idle": {"row": 0, "dirs": 1, "frames": 1, "fps": fps, "loop": True}}

    def get_img(
        asset_id: str, size: tuple[int, int], opaque: bool, fallback_fn
    ) -> Image.Image:
        ov = find_override(asset_id)
        if ov is not None:
            overridden.append(f"{asset_id} <- {ov.name}")
            return (
                load_backdrop_override(ov, size)
                if opaque
                else load_sprite_override(ov, size)
            )
        generated.append(asset_id)
        return fallback_fn()

    # Parallax Backdrops (seamless horizontal scroll, top-anchored pivot [w/2, 0])
    for bid, size, fn in (
        ("valley-sky", (480, 240), lambda: draw_valley_sky(480, 240)),
        ("cellar-bg", (480, 240), lambda: draw_cellar_bg(480, 240)),
    ):
        im = get_img(bid, size, True, fn)
        fw, fh = im.size
        add_sheet(bid, im, fw, fh, [fw / 2, 0], 180, 0.0, static_anim())

    for bid, size, fn in (
        ("valley-far", (480, 120), lambda: draw_valley_far(480, 120)),
        ("valley-mid", (480, 140), lambda: draw_valley_mid(480, 140)),
    ):
        add_sheet(
            bid,
            get_img(bid, size, False, fn),
            size[0],
            size[1],
            [size[0] / 2, 0],
            180,
            0.0,
            static_anim(),
        )

    # 2D & 2.5D Props (crisp upright flat sprites, zero broken 10° voxels!)
    props = [
        ("prop-lamp-off", (24, 60), [12, 58], 56, 4.0, lambda: draw_lamp(False)),
        ("prop-lamp-lit", (24, 60), [12, 58], 56, 4.0, lambda: draw_lamp(True)),
        ("prop-sconce-off", (20, 32), [10, 28], 30, 0.0, lambda: draw_sconce(False)),
        ("prop-sconce-lit", (20, 32), [10, 28], 30, 0.0, lambda: draw_sconce(True)),
        ("prop-cypress", (32, 88), [16, 86], 82, 8.0, draw_cypress),
        ("prop-olive", (56, 64), [28, 62], 58, 12.0, draw_olive),
        ("prop-arch", (72, 76), [36, 74], 72, 0.0, lambda: draw_arch(False)),
        ("prop-sea-arch", (76, 80), [38, 78], 76, 0.0, lambda: draw_arch(True)),
        ("prop-villa-side", (140, 112), [70, 110], 106, 0.0, draw_villa_side),
        ("prop-bench", (42, 24), [21, 22], 22, 6.0, draw_bench),
        ("prop-pot", (20, 24), [10, 22], 20, 4.0, draw_pot),
        ("prop-well", (44, 54), [22, 52], 48, 8.0, draw_well),
        ("prop-vine", (60, 44), [30, 42], 38, 6.0, draw_vine),
        ("prop-barrel-stack", (44, 36), [22, 34], 32, 8.0, draw_barrel_stack),
        ("prop-ledge-stone", (88, 20), [44, 18], 18, 0.0, draw_ledge_stone),
        ("prop-catwalk", (96, 18), [48, 16], 16, 0.0, draw_catwalk),
        ("prop-aqueduct-arch", (112, 108), [56, 106], 100, 0.0, draw_aqueduct_arch),
        ("prop-signpost", (32, 42), [16, 40], 38, 4.0, draw_signpost),
        ("prop-cafe-table", (52, 56), [26, 53], 52, 13.0, draw_cafe_table),
        ("prop-flower-cart", (60, 48), [30, 45], 44, 13.0, draw_flower_cart),
        ("prop-lighthouse", (60, 108), [30, 105], 104, 15.0, draw_lighthouse),
        ("prop-crates", (34, 26), [17, 24], 24, 8.0, draw_crates),
    ]
    for pid, size, pivot, height, shadow, fn in props:
        add_sheet(
            pid,
            get_img(pid, size, False, fn),
            size[0],
            size[1],
            pivot,
            height,
            shadow,
            static_anim(),
        )

    # Animated 2-frame props
    add_sheet(
        "prop-wildflowers",
        draw_wildflowers(),
        24,
        18,
        [12, 16],
        14,
        0.0,
        {"idle": {"row": 0, "dirs": 1, "frames": 2, "fps": 2.2, "loop": True}},
    )
    add_sheet(
        "prop-boat",
        draw_boat(),
        64,
        38,
        [32, 34],
        28,
        10.0,
        {"idle": {"row": 0, "dirs": 1, "frames": 2, "fps": 1.6, "loop": True}},
    )

    # 9 Expressive flat 16-bit NPCs matching Ren's outlined chibi proportions
    npcs = [
        (
            "npc-marco",
            (68, 48, 36),
            (228, 186, 152),
            (196, 148, 86),
            (62, 68, 82),
            (224, 208, 178),
            (218, 184, 118),
            "brush",
        ),
        (
            "npc-lucia",
            (86, 52, 36),
            (232, 192, 158),
            (186, 86, 72),
            (76, 88, 102),
            (242, 232, 212),
            (224, 104, 86),
            "bread",
        ),
        (
            "npc-matteo",
            (52, 42, 34),
            (218, 176, 140),
            (112, 134, 78),
            (78, 62, 48),
            (146, 56, 62),
            (208, 178, 122),
            "",
        ),
        (
            "npc-sofia",
            (74, 48, 34),
            (234, 194, 162),
            (72, 122, 164),
            (72, 74, 86),
            (228, 184, 116),
            None,
            "book",
        ),
        (
            "npc-lorenzo",
            (44, 36, 32),
            (224, 180, 144),
            (238, 224, 198),
            (78, 62, 54),
            (174, 54, 54),
            (172, 54, 58),
            "lute",
        ),
        (
            "npc-chiara",
            (48, 38, 38),
            (236, 198, 166),
            (48, 76, 122),
            (56, 64, 78),
            (216, 74, 72),
            None,
            "book",
        ),
        (
            "npc-bruno",
            (96, 88, 82),
            (208, 166, 132),
            (56, 118, 122),
            (62, 68, 78),
            (196, 164, 116),
            (52, 82, 106),
            "",
        ),
        (
            "npc-elena",
            (64, 42, 36),
            (228, 188, 156),
            (132, 54, 62),
            (58, 52, 52),
            (234, 218, 188),
            None,
            "candle",
        ),
        (
            "npc-gino",
            (128, 124, 118),
            (222, 182, 148),
            (114, 96, 74),
            (66, 62, 58),
            (188, 162, 124),
            (82, 68, 56),
            "book",
        ),
    ]
    for nid, hair, skin, top, bottom, accent, hat, prop in npcs:
        add_sheet(
            nid,
            draw_npc(hair, skin, top, bottom, accent, hat, prop),
            32,
            48,
            [16, 45],
            44,
            8.0,
            {"idle": {"row": 0, "dirs": 1, "frames": 2, "fps": 2.4, "loop": True}},
        )

    # FX / Glow Sprites
    add_sheet(
        "fx-halo",
        draw_fx_halo(),
        64,
        64,
        [32, 32],
        1,
        0.0,
        static_anim(),
        additive=True,
        glow=True,
    )
    add_sheet(
        "fx-firefly",
        draw_fx_firefly(),
        8,
        8,
        [4, 4],
        1,
        0.0,
        static_anim(),
        additive=True,
        glow=True,
    )
    add_sheet(
        "fx-leaf",
        draw_fx_leaf(),
        10,
        10,
        [5, 5],
        1,
        0.0,
        {"idle": {"row": 0, "dirs": 1, "frames": 2, "fps": 3.0, "loop": True}},
    )
    add_sheet(
        "fx-gull",
        draw_fx_gull(),
        24,
        14,
        [12, 7],
        1,
        0.0,
        {"idle": {"row": 0, "dirs": 1, "frames": 2, "fps": 3.2, "loop": True}},
    )
    add_sheet(
        "fx-ripple",
        draw_fx_ripple(),
        20,
        8,
        [10, 4],
        1,
        0.0,
        static_anim(),
        additive=True,
        glow=False,
    )

    sprites_json_path.write_text(
        json.dumps({"sheets": sheets}, indent=2) + "\n", encoding="utf-8"
    )
    print(
        f"wrote sprites.json with {len(sheets)} sheets ({len(overridden)} Nano Banana overrides, {len(generated)} procedural)"
    )
    for item in overridden:
        print(f"  [OVERRIDE] {item}")


if __name__ == "__main__":
    build_all()
