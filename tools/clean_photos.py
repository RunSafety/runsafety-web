"""Put every shoe photo on the exact same background (#ECEEF2, the page colour), same size and position.

How: estimate each photo's uneven backdrop (a smooth surface fitted to the clear background), divide it out so
the backdrop becomes flat, keep the shoe and its own shadow, and set everything else to exactly #ECEEF2.
Low-ankle twins that face the other way are mirrored (with the RUN badge turned back so it still reads right).
Originals in ../studio-photos are never changed; results go to ../studio-photos/clean/.

Run:  python tools/clean_photos.py   then   python build.py --images
"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "..", "studio-photos")
OUT = os.path.join(SRC, "clean")
TARGET = np.array([236, 238, 242], dtype=np.float32)   # #ECEEF2 = --sweep in run.css (survives WebP exactly)

# name: (mirror?, badge fix (cx, cy, w, h, angle_deg of text baseline, counter-clockwise +) or None, framing)
JOBS = {
    "SSR23-hero": (False, None, "shoe"), "SSR22-hero": (False, None, "shoe"),
    "SGR34-hero": (False, None, "shoe"), "SMB48-hero": (True, (1143, 1098, 150, 80, 26.6), "shoe"),
    "SRF666-hero": (False, None, "shoe"), "SRF692-hero": (True, (935, 1195, 150, 72, -9.0), "shoe"),
    "SBF-hero": (False, None, "shoe"), "SGB-hero": (False, None, "shoe"), "SMB-hero": (False, None, "shoe"),
    "SGR79-hero": (False, None, "boot"),
    "SGR34-side": (False, None, "shoe"), "SGR34-sole": (False, None, "tall"), "SRF666-sole": (False, None, "tall"),
    # welding gloves: studio shots (Nano Banana Pro) made from the real photos in OneDrive/Documents/RUN 101, pairs laid flat
    "GLOVES-red": (False, None, "flat"), "GLOVES-yellow": (False, None, "flat"), "GLOVES-plain": (False, None, "flat"),
}
# fit box per framing: (max width, max height, ground line) as fractions of the square canvas
FRAME = {"shoe": (0.80, 0.62, 0.80), "boot": (0.62, 0.74, 0.86), "tall": (0.56, 0.80, 0.90),
         "flat": (0.84, 0.84, None)}   # flat lay of a pair: keep every piece, centre it (None = centred, no ground line)


def fix_badge(im, badge):
    """After mirroring, put the original (readable) badge back, rotated to sit on the mirrored panel."""
    cx, cy, bw, bh, ang = badge
    W = im.width
    orig = im.transpose(Image.FLIP_LEFT_RIGHT)          # im is already mirrored; this is the original again
    r = int(max(bw, bh) * 1.2)
    patch = orig.crop((cx - r, cy - r, cx + r, cy + r)).rotate(-2 * ang, resample=Image.BICUBIC)
    mask = Image.new("L", (2 * r, 2 * r), 0)
    ImageDraw.Draw(mask).rounded_rectangle((r - bw // 2, r - bh // 2, r + bw // 2, r + bh // 2), radius=8, fill=255)
    mask = mask.rotate(-ang, resample=Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.5))
    mx = W - 1 - cx
    im.paste(patch, (mx - r, cy - r), mask)
    return im


def backdrop(a):
    """Smooth estimate of the backdrop colour at every pixel (quadratic surface, robust fit on bright pixels)."""
    s = 128
    small = np.asarray(Image.fromarray(a.astype(np.uint8)).resize((s, s), Image.BILINEAR), dtype=np.float32)
    yy, xx = np.mgrid[0:s, 0:s] / (s - 1.0)
    A = np.stack([np.ones_like(xx), xx, yy, xx * xx, yy * yy, xx * yy], -1).reshape(-1, 6)
    lum = small.mean(-1).reshape(-1)
    sat = (small.max(-1) - small.min(-1)).reshape(-1)
    keep = (lum > np.percentile(lum, 45)) & (sat < 30)
    for _ in range(4):
        coef, *_ = np.linalg.lstsq(A[keep], small.reshape(-1, 3)[keep], rcond=None)
        res = np.abs(small.reshape(-1, 3) - A @ coef).max(-1)
        keep = keep & (res < 9)
    H, Wd = a.shape[:2]
    yy, xx = np.mgrid[0:H, 0:Wd].astype(np.float32)
    xx /= (Wd - 1); yy /= (H - 1)
    B = np.stack([np.ones_like(xx), xx, yy, xx * xx, yy * yy, xx * yy], -1)
    return np.clip(B @ coef, 60, 255)


def clean(name, mirror, badge, framing):
    im = Image.open(os.path.join(SRC, name + ".png")).convert("RGB")
    if mirror:
        im = im.transpose(Image.FLIP_LEFT_RIGHT)
        if badge: im = fix_badge(im, badge)
    a = np.asarray(im, dtype=np.float32)
    norm = np.clip(a * (TARGET / backdrop(a)), 0, 255)

    # what is NOT backdrop: shoe + its shadow (works on a 512 px copy, then scaled up)
    s = 512
    nsmall = np.asarray(Image.fromarray(norm.astype(np.uint8)).resize((s, s), Image.BILINEAR), dtype=np.float32)
    diff = np.abs(nsmall - TARGET).max(-1)
    m = Image.fromarray(((diff > 15) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))
    # keep only the region connected to the darkest point near the middle (the shoe); drops backdrop seams
    lum = nsmall.mean(-1)
    c = lum[s // 5: 4 * s // 5, s // 5: 4 * s // 5]
    sy, sx = np.unravel_index(np.argmin(c), c.shape)
    if FRAME[framing][2] is None:
        # flat lay: several separate pieces (two gloves), so keep every real region; drop only specks
        core = np.asarray(m.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5))) > 0
    else:
        ImageDraw.floodfill(m, (int(sx + s // 5), int(sy + s // 5)), 128)
        core = (np.asarray(m) == 128)
    ys, xs = np.nonzero(core)
    # solid shoe (very dark / clearly different) for sizing, so a long shadow doesn't shrink the shoe
    solid = core & (diff > 45)
    sys_, sxs = np.nonzero(solid) if solid.any() else (ys, xs)
    alpha = Image.fromarray((core * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(4))
    alpha = np.asarray(alpha.resize(im.size, Image.BICUBIC), dtype=np.float32)[..., None] / 255.0
    comp = TARGET * (1 - alpha) + norm * alpha

    # same size and position for every shoe
    k = im.width / s
    x0, x1, y0, y1 = sxs.min() * k, sxs.max() * k, sys_.min() * k, sys_.max() * k
    fw, fh, ground = FRAME[framing]
    N = im.width
    scale = min(fw * N / (x1 - x0), fh * N / (y1 - y0))
    canvas = np.empty((N, N, 3), np.float32); canvas[:] = TARGET
    big = Image.fromarray(np.clip(comp, 0, 255).astype(np.uint8))
    nw, nh = int(round(im.width * scale)), int(round(im.height * scale))
    big = big.resize((nw, nh), Image.LANCZOS)
    ox = int(round(N * 0.5 - (x0 + x1) / 2 * scale))
    oy = int(round(N * 0.5 - (y0 + y1) / 2 * scale)) if ground is None else int(round(N * ground - y1 * scale))
    out = Image.fromarray(canvas.astype(np.uint8))
    # paste only the part of the scaled photo that lands on the canvas
    src_box = (max(0, -ox), max(0, -oy), min(nw, N - ox), min(nh, N - oy))
    out.paste(big.crop(src_box), (max(0, ox), max(0, oy)))
    # anything that is (almost) backdrop becomes exactly #ECEEF2
    o = np.asarray(out, dtype=np.int16)
    flat = np.abs(o - TARGET.astype(np.int16)).max(-1) <= 2
    o[flat] = TARGET.astype(np.int16)
    Image.fromarray(o.astype(np.uint8)).save(os.path.join(OUT, name + ".png"))
    return round(scale, 3)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    only = sys.argv[1:]
    for name, (mirror, badge, framing) in JOBS.items():
        if only and name not in only: continue
        print(name, "scale", clean(name, mirror, badge, framing))
