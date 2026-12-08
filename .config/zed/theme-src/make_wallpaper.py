"""Doki-style wallpaper for the 'Sakura Window' Zed theme.

Zed can't draw images itself, so the trick is: see-through theme + this wallpaper behind it +
Zed in "simple" fullscreen. The character shows faintly behind the code like a watermark.

Usage:
  python3 make_wallpaper.py                                   # original manga night scene
  python3 make_wallpaper.py --character art.png               # + big faded character
  python3 make_wallpaper.py --character art.png --sticker chibi.png   # + corner sticker
Options:
  --tint      tint the character lavender (watermark look, default) | --no-tint for full colour
  --strength  0-1, how strong the character is (default 0.9; the theme dims it further)
  --out       output path (default ~/Pictures/zed-anime/wallpaper.png)
  --text      optional vertical text on the left (off by default)
Transparent PNGs (cut-out characters) look best.
"""
import argparse, math, os, random
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps, ImageChops

W, H = 2560, 1600
TOP, MID, BOT = (18, 10, 28), (38, 18, 64), (62, 24, 74)
PINK, LAVENDER = (255, 143, 199), (195, 166, 255)
JP_FONT = "/System/Library/Fonts/ヒラギノ明朝 ProN.ttc"


def gradient():
    img = Image.new("RGB", (W, H))
    px = img.load()
    for y in range(H):
        t = y / (H - 1)
        c0, c1, u = (TOP, MID, t / 0.6) if t < 0.6 else (MID, BOT, (t - 0.6) / 0.4)
        row = tuple(int(c0[i] + (c1[i] - c0[i]) * u) for i in range(3))
        for x in range(W):
            px[x, y] = row
    return img.convert("RGBA")


def screentone_moon(base, cx, cy, r):
    """Manga-style moon: halftone dots that grow toward the lit edge, plus a soft glow."""
    glow = Image.new("RGBA", base.size, (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([cx - r * 1.5, cy - r * 1.5, cx + r * 1.5, cy + r * 1.5], fill=(255, 200, 235, 60))
    base.alpha_composite(glow.filter(ImageFilter.GaussianBlur(90)))
    layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    step = 14
    for y in range(cy - r, cy + r, step):
        for x in range(cx - r, cx + r, step):
            dist = math.hypot(x - cx, y - cy)
            if dist > r:
                continue
            light = 1 - (math.hypot(x - (cx - r * 0.35), y - (cy - r * 0.35)) / (r * 1.7))
            rad = max(1.2, step * 0.52 * min(1, max(0.15, light)))
            d.ellipse([x - rad, y - rad, x + rad, y + rad], fill=(255, 236, 246, 235))
    base.alpha_composite(layer)


def speed_lines(base, cx, cy):
    layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    rnd = random.Random(7)
    for _ in range(140):
        ang = rnd.uniform(0, 2 * math.pi)
        r0 = rnd.uniform(520, 700)
        r1 = r0 + rnd.uniform(500, 1500)
        w = rnd.choice([1, 1, 2, 3])
        d.line([cx + r0 * math.cos(ang), cy + r0 * math.sin(ang),
                cx + r1 * math.cos(ang), cy + r1 * math.sin(ang)], fill=(255, 255, 255, rnd.randint(10, 28)), width=w)
    base.alpha_composite(layer)


def petal(size, color, alpha):
    s = size * 4
    p = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(p)
    d.ellipse([s * 0.2, s * 0.05, s * 0.8, s * 0.95], fill=color + (alpha,))
    d.polygon([(s * 0.5, s * 0.02), (s * 0.42, s * 0.18), (s * 0.58, s * 0.18)], fill=(0, 0, 0, 0))  # notch
    return p.resize((size, size), Image.LANCZOS)


def petals(base, n=170):
    rnd = random.Random(42)
    for _ in range(n):
        size = rnd.randint(10, 34)
        col = rnd.choice([PINK, (255, 182, 220), (255, 214, 236)])
        p = petal(size, col, rnd.randint(70, 190)).rotate(rnd.uniform(0, 360), expand=True, resample=Image.BICUBIC)
        if rnd.random() < 0.35:
            p = p.filter(ImageFilter.GaussianBlur(rnd.uniform(1, 3)))  # depth of field
        base.alpha_composite(p, (rnd.randint(0, W - 40), rnd.randint(0, H - 40)))


def vertical_text(base, text, x, y, size, fill):
    try:
        font = ImageFont.truetype(JP_FONT, size)
    except OSError:
        return
    layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for i, ch in enumerate(text):
        d.text((x, y + i * size * 1.05), ch, font=font, fill=fill)
    base.alpha_composite(layer)


def fit(img, max_w, max_h):
    img = img.convert("RGBA")
    scale = min(max_w / img.width, max_h / img.height)
    return img.resize((max(1, int(img.width * scale)), max(1, int(img.height * scale))), Image.LANCZOS)


def add_character(base, path, tint, strength):
    ch = fit(Image.open(path), W * 0.55, H * 0.95)
    if tint:
        gray = ImageOps.grayscale(ch.convert("RGB"))
        col = ImageOps.colorize(gray, black=(40, 20, 70), white=LAVENDER).convert("RGBA")
        col.putalpha(ch.getchannel("A"))
        ch = col
    if ch.getchannel("A").getextrema() == (255, 255):  # no transparency: fade the edges
        mask = Image.new("L", ch.size, 0)
        ImageDraw.Draw(mask).rounded_rectangle([40, 40, ch.width - 40, ch.height - 40], radius=120, fill=255)
        ch.putalpha(mask.filter(ImageFilter.GaussianBlur(60)))
    a = ch.getchannel("A").point(lambda v: int(v * strength))
    ch.putalpha(a)
    base.alpha_composite(ch, (int(W * 0.56 - ch.width / 2 + W * 0.1), H - ch.height))


def add_sticker(base, path):
    st = fit(Image.open(path), W * 0.17, H * 0.32)
    # white sticker outline
    a = st.getchannel("A")
    outline = Image.new("RGBA", st.size, (255, 255, 255, 0))
    outline.putalpha(a.filter(ImageFilter.MaxFilter(9)))
    pad = Image.new("RGBA", (st.width + 20, st.height + 20), (0, 0, 0, 0))
    pad.alpha_composite(outline, (10, 10))
    pad.alpha_composite(st, (10, 10))
    base.alpha_composite(pad, (W - pad.width - 70, H - pad.height - 60))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--character")
    ap.add_argument("--sticker")
    ap.add_argument("--no-tint", action="store_true")
    ap.add_argument("--strength", type=float, default=0.9)
    ap.add_argument("--out", default=os.path.expanduser("~/Pictures/zed-anime/wallpaper.png"))
    ap.add_argument("--text", default="", help="optional vertical text on the left, e.g. 夜桜 (off by default)")
    args = ap.parse_args()

    base = gradient()
    mx, my, mr = 1880, 470, 330
    speed_lines(base, mx, my)
    screentone_moon(base, mx, my, mr)
    if args.text:
        vertical_text(base, args.text, 150, 220, 150, (255, 143, 199, 70))
    petals(base)
    if args.character:
        add_character(base, args.character, not args.no_tint, args.strength)
    if args.sticker:
        add_sticker(base, args.sticker)

    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    base.convert("RGB").save(args.out, quality=95)
    print("wrote", args.out)


if __name__ == "__main__":
    main()
