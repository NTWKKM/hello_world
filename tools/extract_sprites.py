# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=2", "pillow>=11", "scipy>=1.14"]
# ///
"""Turn the source videos into sprite sheets. Run once, locally:

    uv run tools/extract_sprites.py

Outputs, per profile (hd | native | compact), under assets/sprites/<profile>/:
    <set>.png / <set>.json   sprite sheet + frame rects, clips, fps
    <set>_n.png              matching normal map for dynamic lights
    manifest.json            set -> sheet map (byte-identical videos share one)
and for review under qa/: report.txt, contact_<profile>.png
"""

import base64
import hashlib
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from scipy.spatial import ConvexHull

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT, QA = ROOT / "assets/source", ROOT / "assets/sprites", ROOT / "qa"
SRC_FPS = 30
BG_TOL = 12  # flood-fill tolerance: max channel <= this counts as background
DUP_MAE = 0.5  # consecutive frames closer than this are the same drawing
OUTLINE = (12, 14, 30)

# scale = source pixels per output pixel (None = fit the cell).
PROFILES = {
    "hd": {
        "top_down": ((48, 64), 2),
        "chibi": ((48, 64), 2),
        "side": ((96, 96), 2),
    },
    "native": {
        "top_down": ((48, 64), 2),
        "chibi": ((48, 64), 2),
        "side": ((64, 64), 3),
    },
    "compact": {
        "top_down": ((32, 32), None),
        "chibi": ((32, 32), None),
        "side": ((48, 48), None),
    },
}

# Loop clips are detected; `clips` names each detected loop by a source frame inside it.
# `manual` clips are non-periodic (source frame numbers). `replace` swaps a generator
# glitch (wrong facing) for a neighbouring good drawing, keeping the timing.
SETS = {
    "side": {
        "videos": ["game_side_scrolling", "game_cyberpunk", "game_fantasy"],
        "close": 3, "fringe": 1, "colors": 40, "smooth": 1.0, "holes": 3, "head": 0, "shared": True,
        "clips": {"idle_side": 25, "run_side": 70, "run_reach_side": 178},
        "manual": {
            "jump_side": [97, 99, 101, 103],
            "fall_side": [105],
            "land_side": [107, 110],
        },
    },
    "top_down": {
        "videos": ["game_top_down"],
        "close": 5, "fringe": 2, "colors": 4, "smooth": 1.0, "holes": 0, "head": 34,
        "clips": {
            "idle_front": 30,
            "idle_side": 80,
            "idle_back": 125,
            "walk_front": 170,
            "walk_side": 215,
            "walk_back": 265,
        },
        "replace": {"walk_back": {246: 244}},  # front-facing frame inside the back walk
    },
    "chibi": {
        "videos": ["game_pacman"],
        "close": 3, "fringe": 1, "colors": 40, "smooth": 2.0, "holes": 0, "head": 0, "shared": True,
        "clips": {"idle_front": 50,
            "idle_side": 140,
            "walk_front": 50,
            "walk_side": 320,
        },
        # src 172-291 has no legs, so the front walk reuses the bob loop; idle plays it slowly
        "slow": {"idle_front": 0.4, "idle_side": 0.4},
        "derive_back": {"idle_back": "idle_front", "walk_back": "walk_front"},
        "replace": {"walk_side": {292: 298}},  # front-facing frame inside the side walk
    },
}


def load_video(path):
    with tempfile.TemporaryDirectory() as d:
        subprocess.run(
            ["ffmpeg", "-v", "error", "-i", str(path), f"{d}/%04d.png"], check=True
        )
        return np.stack(
            [
                np.array(Image.open(p).convert("RGB"))
                for p in sorted(Path(d).glob("*.png"))
            ]
        )


def mae(a, b):
    return float(np.abs(a.astype(np.int16) - b.astype(np.int16)).mean())


def signature(frame, box):
    """Perceptual signature: small grey thumbnail of the sprite area."""
    x0, y0, x1, y1 = box
    im = Image.fromarray(frame[y0:y1, x0:x1]).convert("L").resize((40, 40), Image.BOX)
    return np.array(im)


def drawings(frames):
    """Collapse held duplicates -> [(first_frame, hold)]."""
    starts = [0] + [
        i for i in range(1, len(frames)) if mae(frames[i], frames[i - 1]) > DUP_MAE
    ]
    return [(s, e - s) for s, e in zip(starts, starts[1:] + [len(frames)])]


def find_loops(sigs):
    """Greedy split of the drawing sequence into periodic runs: (first, end, period)."""
    n, k, loops = len(sigs), 0, []
    step = [mae(sigs[i], sigs[i + 1]) for i in range(n - 1)]
    while k < n - 3:
        best = None
        for p in range(2, 13):
            e = k + p
            while e < n and mae(sigs[e], sigs[e - p]) < 0.4 * np.median(
                step[k : k + p]
            ):
                e += 1
            if e - k >= 2 * p and (best is None or e > best[1]):
                best = (k, e, p)
        if best:
            loops.append(best)
            k = best[1]
        else:
            k += 1
    return loops


def cutout(frame, cfg):
    """Boolean sprite mask. Background = pixels reachable from the image border.

    The outline in the videos is as black as the background, separated from it only by
    a broken grey fringe, so gaps in that fringe are bridged before flooding.
    """
    close, v = cfg["close"], frame.max(2)
    bright = v > BG_TOL + 12
    # drop codec specks: bright blobs that are small and far from the character
    lab, n = ndi.label(ndi.binary_dilation(bright, iterations=8))
    if n > 1:
        bright &= lab == 1 + np.argmax(ndi.sum_labels(bright, lab, range(1, n + 1)))
    pad = close + 2
    yy, xx = np.mgrid[-close:close + 1, -close:close + 1]
    disk = yy**2 + xx**2 <= close**2 + 1
    barrier = ndi.binary_closing(np.pad(bright, pad), structure=disk)[pad:-pad, pad:-pad]
    walls = barrier | ((v > BG_TOL) & ndi.binary_dilation(barrier, iterations=2))
    solid = largest(ndi.binary_fill_holes(walls))      # == complement of the border flood
    head = head_hull(bright, cfg["head"]) if cfg["head"] else np.zeros_like(solid)
    solid = peel_fringe(frame, solid, cfg["fringe"]) | head
    if cfg["holes"]:                                   # see-through gaps the flood cannot reach
        r = cfg["holes"]
        gap = ndi.binary_opening(solid & (v <= 4), structure=np.ones((2 * r + 1,) * 2))
        gap = ndi.binary_propagation(gap, mask=solid & (v <= 4))
        solid &= ~ndi.binary_opening(gap, structure=np.ones((3, 3)))
    return largest(ndi.gaussian_filter(solid.astype(float), cfg["smooth"]) > 0.5)


def largest(mask):
    lab, n = ndi.label(mask)
    return mask if n < 2 else lab == 1 + np.argmax(ndi.sum_labels(mask, lab, range(1, n + 1)))


def head_hull(bright, height):
    """Solid head for art whose hair is pure black: hull of the fringe around the head."""
    top = np.where(bright.any(1))[0][0]
    pts = bright.copy()
    pts[top + height:] = False
    ys, xs = np.where(pts)
    hull = ConvexHull(np.c_[xs, ys])
    im = Image.new("1", bright.shape[::-1])
    ImageDraw.Draw(im).polygon([(int(xs[i]), int(ys[i])) for i in hull.vertices], fill=1)
    return ndi.binary_erosion(np.array(im))


def peel_fringe(frame, solid, width):
    """Remove the thin grey fringe: boundary pixels that have black just inside them."""
    v = frame.max(2)
    depth = ndi.distance_transform_cdt(solid, metric="chessboard")
    dark_near = ndi.binary_dilation((v <= BG_TOL + 12) & (depth > 1), iterations=width + 1)
    sat = frame.max(2).astype(int) - frame.min(2)
    fringe = (depth >= 1) & (depth <= width) & dark_near & (v < 110) & (sat < 45)
    return ndi.binary_opening(solid & ~fringe, iterations=1)


def to_cell(frame, mask, origin, cell, scale):
    """Nearest-neighbour sample. origin = source coords of the cell's top-left."""
    w, h = cell
    xs = np.floor(origin[0] + (np.arange(w) + 0.5) * scale).astype(int)
    ys = np.floor(origin[1] + (np.arange(h) + 0.5) * scale).astype(int)
    ok = np.outer((ys >= 0) & (ys < frame.shape[0]), (xs >= 0) & (xs < frame.shape[1]))
    xs, ys = xs.clip(0, frame.shape[1] - 1), ys.clip(0, frame.shape[0] - 1)
    return frame[np.ix_(ys, xs)].copy(), mask[np.ix_(ys, xs)] & ok


def build_palette(pixels, n):
    """k-means on sprite pixels (deterministic farthest-point seeding)."""
    # near-black always snaps to OUTLINE, so it must not claim a second slot
    pixels = pixels[pixels.max(1) > BG_TOL + 8]
    px = np.unique(pixels.reshape(-1, 3), axis=0, return_counts=True)
    pts, wt = px[0].astype(float), px[1].astype(float)
    cen = [np.array(OUTLINE, float)]
    for _ in range(n - 1):
        d = np.min([((pts - c) ** 2).sum(1) for c in cen], axis=0)
        cen.append(pts[np.argmax(d * np.sqrt(wt))])
    cen = np.array(cen)
    for _ in range(20):
        lab = ((pts[:, None] - cen) ** 2).sum(2).argmin(1)
        for c in range(1, n):
            if (lab == c).any():
                cen[c] = np.average(pts[lab == c], axis=0, weights=wt[lab == c])
    return np.rint(cen).astype(np.uint8)


def snap(rgb, pal):
    d = ((rgb[:, :, None].astype(int) - pal.astype(int)) ** 2).sum(3)
    out = pal[d.argmin(2)]
    out[rgb.max(2) <= BG_TOL + 8] = pal[0]
    return out


def repair_outline(rgb, mask, color):
    """Make every silhouette pixel outline-coloured without eating the art:
    light edge pixels get an outline pixel added outside; dark/fringe edges are recoloured."""
    edge = mask & ~ndi.binary_erosion(mask)
    lum = rgb.astype(int) @ [299, 587, 114] // 1000
    light = edge & (lum >= 80)
    add = ndi.binary_dilation(light) & ~mask
    rgb, mask = rgb.copy(), mask | add
    rgb[mask & ~ndi.binary_erosion(mask)] = color
    return rgb, mask


def clip_drawings(draws, loops, sigs, at):
    """Pick the last full cycle of the loop containing source frame `at`."""
    for a, b, p in loops:
        if draws[a][0] <= at < draws[b - 1][0] + draws[b - 1][1]:
            start = max(a, b - p - 1)  # leave one drawing to prove the wrap
            cyc = list(range(start, start + p))
            wrap = (
                mae(sigs[start], sigs[start + p])
                if start + p < len(sigs)
                else float("nan")
            )
            inner = float(np.median([mae(sigs[i], sigs[i + 1]) for i in cyc[:-1]]))
            frames_per_cycle = (draws[b - p][0] - draws[a][0]) / (b - p - a) * p
            holds = np.array(
                [
                    np.mean(
                        [draws[i][1] for i in range(a + (c - a) % p, b - 1, p)]
                        or [draws[c][1]]
                    )
                    for c in cyc
                ]
            )
            short = holds[holds < 1.6 * holds.min()].mean()
            slots = np.maximum(1, np.rint(holds / short)).astype(int)
            return cyc, slots, (a, b, p, wrap, inner, frames_per_cycle)
    sys.exit(f"no loop detected around source frame {at}")


def build_set(name, cfg, log):
    path = SRC / f"{cfg['videos'][0]}.mp4"
    frames = load_video(path)
    fg = (frames.max(3) > 40).any(0)
    ys, xs = np.where(fg.any(1))[0], np.where(fg.any(0))[0]
    box = (xs[0], ys[0], xs[-1] + 1, ys[-1] + 1)
    draws = drawings(frames)
    sigs = [signature(frames[s], box) for s, _ in draws]
    loops = find_loops(sigs)
    log(
        f"\n== {name}  ({path.name}: {len(frames)} frames @ {SRC_FPS} fps, {len(draws)} drawings)"
    )
    log("  detected loops (cuts between frame groups):")
    for a, b, p in loops:
        named = [
            c
            for c, at in cfg["clips"].items()
            if draws[a][0] <= at < draws[b - 1][0] + draws[b - 1][1]
        ]
        log(
            f"    src {draws[a][0]:3d}-{draws[b - 1][0] + draws[b - 1][1] - 1:3d}  period {p:2d} drawings, "
            f"{(b - a) / p:.1f} cycles  -> {', '.join(named) or '(unused)'}"
        )
    gaps, prev = [], 0
    for a, b, _ in loops + [(len(draws), len(draws), 0)]:
        if a > prev:
            end = draws[a][0] - 1 if a < len(draws) else len(frames) - 1
            gaps.append(f"{draws[prev][0]}-{end}")
        prev = b
    log(f"  non-periodic source ranges: {', '.join(gaps) or 'none'}")

    first = {s: s for s, _ in draws}
    clips = {}
    for cname, at in cfg["clips"].items():
        cyc, slots, (a, b, p, wrap, inner, fpc) = clip_drawings(draws, loops, sigs, at)
        src = []
        for c in cyc:
            s = draws[c][0]
            for bad, good in cfg.get("replace", {}).get(cname, {}).items():
                bi = next(i for i, d in enumerate(draws) if d[0] == bad)
                if mae(sigs[c], sigs[bi]) < 0.5 * inner:
                    s = good
            src.append(s)
        seq = [s for s, k in zip(src, slots) for _ in range(k)]
        fps = round(len(seq) * SRC_FPS / fpc, 1)
        fps = round(fps * cfg.get("slow", {}).get(cname, 1), 1)
        clips[cname] = {"src": seq, "fps": fps, "loop": True}
        log(
            f"  {cname:16s} {len(seq):2d} steps / {len(set(src)):2d} unique @ {fps:4.1f} fps  "
            f"wrap error {wrap:.2f} vs step {inner:.2f}  src {seq}"
        )
    for cname, src in cfg.get("manual", {}).items():
        clips[cname] = {
            "src": [max(s for s in first if s <= f) for f in src],
            "fps": 14.0,
            "loop": False,
        }
        log(
            f"  {cname:16s} {len(src):2d} steps, one-shot (manual)  src {clips[cname]['src']}"
        )
    for cname, r in cfg.get("replace", {}).items():
        for bad, good in r.items():
            log(f"  ! {cname}: source frame {bad} faces the wrong way, replaced by {good}")

    used = sorted({s for c in clips.values() for s in c["src"]})
    frames, counts = denoise(frames, used, draws, sigs, loops)
    log(f"  temporal median: {min(counts)}-{max(counts)} source frames per drawing")
    if cfg["colors"] > 4:
        frames = vibrance(frames, 1.25)
    masks = {s: cutout(frames[s], cfg) for s in used}
    return frames, masks, clips


def denoise(frames, used, draws, sigs, loops):
    """Median over every repeat of the same drawing: removes codec noise using real data only."""
    out, counts, start = frames.copy(), [], {d[0]: i for i, d in enumerate(draws)}
    for s in used:
        c, group = start[s], [start[s]]
        for a, b, p in loops:
            if a <= c < b:
                step = np.median([mae(sigs[i], sigs[i + 1]) for i in range(a, b - 1)])
                group = [j for j in range(a, b) if (j - c) % p == 0 and mae(sigs[j], sigs[c]) < 0.3 * step]
        stack = np.concatenate([frames[draws[j][0]:draws[j][0] + draws[j][1]] for j in group])
        out[s] = np.median(stack, axis=0).astype(np.uint8)
        counts.append(len(stack))
    return out, counts


def vibrance(rgb, k):
    """Undo the chroma loss of 4:2:0 video, leaving near-black and the luma untouched."""
    f = rgb.astype(np.float32)
    lum = (f @ np.array([0.299, 0.587, 0.114], np.float32))[..., None]
    return np.where(rgb.max(-1, keepdims=True) > 40, lum + (f - lum) * k, f).clip(0, 255).astype(np.uint8)


def despeckle(rgb, mask):
    """Replace isolated pixels by the neighbour colour when the contrast is low (keeps eyes, frames)."""
    out, h, w = rgb.copy(), *mask.shape
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            if not mask[y - 1:y + 2, x - 1:x + 2].all():
                continue
            near = [tuple(rgb[y + dy, x + dx]) for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1))]
            me = tuple(rgb[y, x])
            best = max(set(near), key=near.count)
            if me not in near and near.count(best) >= 3 and abs(sum(map(int, me)) - sum(map(int, best))) < 150:
                out[y, x] = best
    return out


def normal_map(rgb, mask):
    """Rounded volume from the silhouette plus a little relief from the art."""
    d = ndi.distance_transform_edt(np.pad(mask, 1))[1:-1, 1:-1]
    r = max(4.0, d.max())
    height = np.sqrt(np.clip(1 - (1 - np.minimum(d, r) / r) ** 2, 0, 1)) * r
    lum = rgb.astype(float) @ [0.299, 0.587, 0.114] / 255
    height = ndi.gaussian_filter(height, 1.0) + 0.9 * lum
    gy, gx = np.gradient(height)
    n = np.dstack([-gx, gy, np.full_like(gx, 0.9)])     # +Y up, as Phaser's light shader expects
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return np.dstack([((n * 0.5 + 0.5) * 255).astype(np.uint8), mask.astype(np.uint8) * 255])


def paint_back(im, pal):
    """Back view derived from a front cell (the source has none): hair over the face, mirrored body."""
    im = im[:, ::-1].copy()
    m = im[..., 3] > 0
    ys = np.where(m.any(1))[0]
    top, h = ys[0], ys[-1] - ys[0] + 1
    inner = ndi.binary_erosion(m)
    lum = pal.astype(int).sum(1)
    cool = np.where((pal[:, 2].astype(int) >= pal[:, 0].astype(int)) & (lum < 190))[0]
    ramp = pal[cool[np.argsort(lum[cool])]]
    chin = top + round(h * 0.63)
    for y in range(top, chin):
        xs = np.where(inner[y])[0]
        if not len(xs):
            continue
        t = (y - top) / (chin - top)
        # ears stay, the nape narrows
        keep = 2 if 0.5 < t < 0.8 else 0
        for x in xs[keep:len(xs) - keep] if keep else xs:
            u = abs(x - xs.mean()) / (len(xs) / 2)
            band = 0.14 < t - 0.10 * (1 - u * u) < 0.24 and u < 0.75 and (x + y) % 5 < 3
            shade = 3 if band else 2 if t < 0.35 and u < 0.8 else 1
            im[y, x, :3] = ramp[min(shade, len(ramp) - 1)]
        if t > 0.9:
            im[y, xs, :3] = pal[0]
    return im


def bounds(masks, ids):
    u = np.any([masks[i] for i in ids], axis=0)
    ys, xs = np.where(u.any(1))[0], np.where(u.any(0))[0]
    return xs[0], ys[0], xs[-1] + 1, ys[-1] + 1


def render(name, cfg, data, cell, scale, log):
    frames, masks, clips = data
    W, H = cell
    boxes = {c: bounds(masks, v["src"]) for c, v in clips.items()}
    if scale is None:  # widest / tallest clip must fit, with room for the outline
        scale = max(
            max((b[2] - b[0]) / (W - 4), (b[3] - b[1]) / (H - 4))
            for b in boxes.values()
        )
    cells, order = {}, []
    for cname, v in clips.items():
        x0, y0, x1, y1 = boxes[cname]
        # one origin per clip: keeps bob inside a clip, plants every clip on the same ground line
        origin = ((x0 + x1) / 2 - W * scale / 2, y1 - (H - 2) * scale)
        if float(scale).is_integer():
            origin = (
                round(origin[0] / scale) * scale,
                round(origin[1] / scale) * scale,
            )
        for s in v["src"]:
            if (cname, s) not in cells:
                cells[cname, s] = to_cell(frames[s], masks[s], origin, cell, scale)
                order.append((cname, s))
    pal = cfg.get("palette")
    if pal is None:
        pal = build_palette(np.concatenate([r[m] for r, m in cells.values()]), cfg["colors"])
    final = {}
    for key, (rgb, m) in cells.items():
        lab, n = ndi.label(m, structure=np.ones((3, 3)))
        if n > 1:
            m = lab == 1 + np.argmax(ndi.sum_labels(m, lab, range(1, n + 1)))
        rgb, m = repair_outline(despeckle(snap(rgb, pal), m), m, pal[0])
        if m[0].any() or m[:, 0].any() or m[:, -1].any():
            log(f"  ! {name} {key}: touches cell edge ({W}x{H})")
        final[key] = np.dstack([np.where(m[..., None], rgb, 0), m * 255]).astype(
            np.uint8
        )
    clips = dict(clips)
    for back, front in cfg.get("derive_back", {}).items():
        clips[back] = clips[front] | {"derived": True}
        for s in dict.fromkeys(clips[front]["src"]):
            final[back, s] = paint_back(final[front, s], pal)
            order.append((back, s))
    cols = 8
    normals = Image.new("RGBA", (cols * W, -(-len(order) // cols) * H), (128, 128, 255, 0))
    sheet = Image.new("RGBA", (cols * W, -(-len(order) // cols) * H))
    rects = []
    for i, key in enumerate(order):
        x, y = (i % cols) * W, (i // cols) * H
        sheet.paste(Image.fromarray(final[key]), (x, y))
        normals.paste(Image.fromarray(normal_map(final[key][..., :3], final[key][..., 3] > 0)), (x, y))
        rects.append({"x": x, "y": y, "w": W, "h": H})
    meta = {
        "image": f"{name}.png",
        "normal": f"{name}_n.png",
        "cell": [W, H],
        "anchor": [0.5, 1.0],
        "frames": rects,
        "palette": ["#%02x%02x%02x" % tuple(int(v) for v in p) for p in pal],
        "clips": {
            c: {
                "frames": [order.index((c, s)) for s in v["src"]],
                "fps": v["fps"],
                "loop": v["loop"],
                "derived": v.get("derived", False),
                "flipForLeft": c.endswith("side"),
            }
            for c, v in clips.items()
        },
    }
    imgs = {c: [final[c, s] for s in v["src"]] for c, v in clips.items()}
    return sheet, normals, meta, imgs, scale


def verify(name, meta, imgs, data, log):
    """Checks against the source pixels and on the final output."""
    frames, masks, _ = data
    worst = 1.0
    for i, m in masks.items():
        art = largest(frames[i].max(2) > 120)           # real art, above the fringe brightness
        worst = min(worst, (art & m).sum() / art.sum())
    pal0 = np.array([int(meta["palette"][0][i:i + 2], 16) for i in (1, 3, 5)])
    semi, pieces, open_edge = 0, 0, 0
    for seq in imgs.values():
        for im in seq:
            m = im[..., 3] > 0
            semi += ((im[..., 3] > 0) & (im[..., 3] < 255)).sum()
            pieces += ndi.label(m, structure=np.ones((3, 3)))[1] - 1
            exposed = ndi.binary_dilation(~m) & m
            open_edge += (exposed & (im[..., :3] != pal0).any(2)).sum()
    log(f"  verify {name}: worst-frame source art kept {worst:.1%}, light px touching "
        f"transparency {open_edge}, semi-transparent px {semi}, stray fragments {pieces}")


def base_sprite():
    im = np.array(Image.open(SRC / "base.png"))
    solid = im[..., 3] > 200
    lab, n = ndi.label(solid)
    solid = lab == 1 + np.argmax(
        ndi.sum_labels(solid, lab, range(1, n + 1))
    )  # drops the side text
    ys, xs = np.where(solid.any(1))[0], np.where(solid.any(0))[0]
    s = 10.2  # measured art-pixel pitch of base.png
    w, h = round((xs[-1] - xs[0]) / s) + 2, round((ys[-1] - ys[0]) / s) + 2
    rgb, m = to_cell(im[..., :3], solid, (xs[0] - s, ys[0] - s), (w, h), s)
    rgb = snap(rgb, build_palette(rgb[m], 24))
    return Image.fromarray(
        np.dstack([np.where(m[..., None], rgb, 0), m * 255]).astype(np.uint8)
    )


def contact(results, base, zoom, path):
    """Every clip on checker, magenta and white so halos / holes are visible."""
    bgs = [(255, 0, 255), (255, 255, 255), (70, 150, 90)]
    rows, width = [], 0
    for name, meta, imgs, scale in results:
        for cname, seq in imgs.items():
            W, H = meta["cell"]
            row = Image.new(
                "RGB", (150 + len(seq) * W * zoom, H * zoom + 4), (30, 30, 36)
            )
            d = ImageDraw.Draw(row)
            c = meta["clips"][cname]
            d.text(
                (6, 6),
                f"{name}\n{cname}\n{len(seq)} steps @ {c['fps']} fps\n{'loop' if c['loop'] else 'one-shot'}"
                f"\ncell {W}x{H}\nsrc/px {scale:.2f}",
                fill=(230, 230, 230),
            )
            for i, im in enumerate(seq):
                tile = Image.new("RGB", (W, H), bgs[i % 3])
                tile.paste(Image.fromarray(im), (0, 0), Image.fromarray(im))
                row.paste(
                    tile.resize((W * zoom, H * zoom), Image.NEAREST),
                    (150 + i * W * zoom, 2),
                )
            rows.append(row)
            width = max(width, row.width)
    b = base.resize((base.width * zoom, base.height * zoom), Image.NEAREST)
    row = Image.new("RGB", (150 + b.width, b.height + 4), (70, 150, 90))
    row.paste(b, (150, 2), b)
    ImageDraw.Draw(row).text(
        (6, 6), f"base.png\n{base.width}x{base.height}", fill=(255, 255, 255)
    )
    rows.append(row)
    im = Image.new(
        "RGB", (max(width, row.width), sum(r.height for r in rows)), (30, 30, 36)
    )
    y = 0
    for r in rows:
        im.paste(r, (0, y))
        y += r.height
    im.save(path)


PREVIEW = """<!doctype html><meta charset=utf-8><title>Clip preview</title>
<style>body{background:#469658;color:#fff;font:12px monospace;margin:12px}div{display:inline-block;margin:6px;vertical-align:bottom}
canvas{image-rendering:pixelated;display:block}</style><body><script>
const DATA=__DATA__;
for(const [prof,sets] of Object.entries(DATA)){document.body.append(Object.assign(document.createElement('h2'),{textContent:prof}));
 for(const {name,img,meta} of sets){const im=new Image();im.src=img;
  for(const [cn,c] of Object.entries(meta.clips)){const [W,H]=meta.cell,k=prof=='compact'?4:2,d=document.createElement('div'),
   v=Object.assign(document.createElement('canvas'),{width:W,height:H});v.style.width=W*k+'px';
   d.append(v,name+' '+cn+' '+c.fps+'fps');document.body.append(d);const g=v.getContext('2d');
   const draw=t=>{const f=meta.frames[c.frames[Math.floor(t/1000*c.fps)%c.frames.length]];
    g.clearRect(0,0,W,H);g.drawImage(im,f.x,f.y,W,H,0,0,W,H);requestAnimationFrame(draw)};im.decode().then(()=>requestAnimationFrame(draw))}}}
</script>"""


def data_uri(path):
    return "data:image/png;base64," + base64.b64encode(path.read_bytes()).decode()


def main():
    lines = []

    def log(s):
        print(s)
        lines.append(s)

    QA.mkdir(exist_ok=True)
    hashes = {
        v: hashlib.sha256((SRC / f"{v}.mp4").read_bytes()).hexdigest()
        for c in SETS.values()
        for v in c["videos"]
    }
    for c in SETS.values():
        for v in c["videos"][1:]:
            if hashes[v] != hashes[c["videos"][0]]:
                sys.exit(
                    f"{v}.mp4 is no longer identical to {c['videos'][0]}.mp4: give it its own SETS entry"
                )
            log(
                f"! {v}.mp4 is byte-identical to {c['videos'][0]}.mp4 -> shares its sheet"
            )
    data = {n: build_set(n, c, log) for n, c in SETS.items()}
    base, preview = base_sprite(), {}
    b = np.array(base)                                 # one palette for every colour form
    pool = [b[b[..., 3] > 0][:, :3]] * 6
    for n, cfg in SETS.items():
        if cfg.get("shared"):
            pool += [data[n][0][s][m][::4] for s, m in data[n][1].items()]
    shared = build_palette(np.concatenate(pool), 40)
    for cfg in SETS.values():
        if cfg.get("shared"):
            cfg["palette"] = shared
    for prof, spec in PROFILES.items():
        out = OUT / prof
        out.mkdir(parents=True, exist_ok=True)
        log(f"\n== profile {prof}")
        results, manifest, preview[prof] = [], {}, []
        for n, cfg in SETS.items():
            cell, scale = spec[n]
            sheet, normals, meta, imgs, scale = render(n, cfg, data[n], cell, scale, log)
            sheet.save(out / f"{n}.png")
            normals.save(out / f"{n}_n.png")
            (out / f"{n}.json").write_text(json.dumps(meta, indent=1))
            verify(n, meta, imgs, data[n], log)
            results.append((n, meta, imgs, scale))
            preview[prof].append({"name": n, "img": data_uri(out / f"{n}.png"), "meta": meta})
            manifest |= {v: {"sheet": f"{n}.json"} for v in cfg["videos"]}
        base.save(out / "base.png")
        (out / "manifest.json").write_text(json.dumps(manifest, indent=1))
        contact(results, base, 3 if prof == "compact" else 2, QA / f"contact_{prof}.png")
    (QA / "preview.html").write_text(PREVIEW.replace("__DATA__", json.dumps(preview)))
    (QA / "report.txt").write_text("\n".join(lines) + "\n")


if __name__ == "__main__":
    main()
