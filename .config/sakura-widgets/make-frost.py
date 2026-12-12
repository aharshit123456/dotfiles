"""Draw the frost texture for the frost.jsx desktop widget (run once; re-run for a new pattern).

Ice crystals grow in from the screen edges (heaviest along the top), with frosty grain,
fading to clear towards the middle. Output: Übersicht widgets/sakura/assets/frost.png (RGBA).
    python3 make-frost.py [seed]
"""
import math, os, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H = 2880, 1800                      # 1440x900 screen at 2x
OUT = os.path.expanduser("~/Library/Application Support/Übersicht/widgets/sakura/assets/frost.png")
rng = random.Random(int(sys.argv[1]) if len(sys.argv) > 1 else 7)
np_rng = np.random.default_rng(rng.randint(0, 10**6))


def edge_weight():
    """0..1: how frozen each pixel is. Strong at edges, top edge reaches furthest down."""
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    dl, dr, db = x / (W * 0.16), (W - x) / (W * 0.16), (H - y) / (H * 0.17)
    dt = y / (H * 0.36)                                   # top: frost "falls" further in
    d = np.minimum.reduce([dl, dr, dt, db])
    wobble = Image.fromarray((np_rng.random((H // 60, W // 60)) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)
    d = d * (0.75 + 0.5 * np.asarray(wobble, np.float32) / 255)   # ragged, not a clean vignette
    return np.clip(1.0 - d, 0, 1) ** 1.6


def crystal(draw, x, y, ang, length, width, depth):
    """A branching ice needle (recursive), like frost ferns on a window."""
    if depth == 0 or length < 6:
        return
    ex, ey = x + math.cos(ang) * length, y + math.sin(ang) * length
    draw.line((x, y, ex, ey), fill=255, width=max(1, int(width)))
    n = rng.randint(3, 6)
    for i in range(1, n + 1):
        t = i / (n + 1)
        bx, by = x + (ex - x) * t, y + (ey - y) * t
        for side in (-1, 1):
            if rng.random() < 0.8:
                crystal(draw, bx, by, ang + side * rng.uniform(0.85, 1.15), length * rng.uniform(0.28, 0.42) * (1 - t * 0.5),
                        width * 0.6, depth - 1)
    if rng.random() < 0.5:
        crystal(draw, ex, ey, ang + rng.uniform(-0.4, 0.4), length * 0.55, width * 0.8, depth - 1)


def seeds(n, weight):
    """Crystal starting points, mostly where the frost weight is high, pointing inwards."""
    out = []
    while len(out) < n:
        x, y = rng.uniform(0, W), rng.uniform(0, H)
        if rng.random() < weight[int(y), int(x)] ** 0.7:
            ang = math.atan2(H * 0.45 - y, W / 2 - x) + rng.uniform(-1.1, 1.1)
            out.append((x, y, ang))
    return out


def main():
    weight = edge_weight()
    lines = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(lines)
    for x, y, ang in seeds(260, weight):
        crystal(d, x, y, ang, rng.uniform(50, 170), rng.uniform(1.6, 2.8), 4)
    fine = Image.new("L", (W, H), 0)
    d2 = ImageDraw.Draw(fine)
    for x, y, ang in seeds(5200, weight):
        crystal(d2, x, y, ang, rng.uniform(8, 34), 1.4, 3)

    a_lines = np.asarray(lines.filter(ImageFilter.GaussianBlur(1.1)), np.float32) / 255
    glow = np.asarray(lines.filter(ImageFilter.GaussianBlur(9)), np.float32) / 255
    a_fine = np.asarray(fine.filter(ImageFilter.GaussianBlur(0.7)), np.float32) / 255
    grain = np.asarray(Image.fromarray((np_rng.random((H, W)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.4)), np.float32) / 255
    haze = np.asarray(Image.fromarray((weight * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(40)), np.float32) / 255

    # frosted haze at the very edge + crystals + glow + grain, all scaled by the edge weight
    speck = np.clip((grain - 0.55) * 4, 0, 1)
    alpha = (0.62 * haze ** 1.15 + 0.42 * a_lines + 0.30 * glow + 0.40 * a_fine + 0.22 * speck * haze) * (0.2 + 0.8 * weight)
    alpha = np.clip(alpha, 0, 0.9)
    rgb = np.zeros((H, W, 3), np.float32)
    rgb[..., 0], rgb[..., 1], rgb[..., 2] = 222 + 20 * a_lines, 238 + 12 * a_lines, 255  # icy white-blue
    img = np.dstack([rgb, alpha * 255]).astype(np.uint8)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    Image.fromarray(img, "RGBA").save(OUT, optimize=True)
    print(OUT, f"{os.path.getsize(OUT) / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
