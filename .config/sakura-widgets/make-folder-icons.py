"""Anime folder icons: macOS's own folder shape, tinted, with a round anime badge."""
import os, sys
from PIL import Image, ImageDraw, ImageFilter, ImageOps, ImageEnhance

W = os.path.expanduser("~/Pictures/zed-anime/wallhaven/")
OUT = os.path.expanduser("~/Pictures/zed-anime/folder-icons/")
FOLDER = "/System/Library/CoreServices/CoreTypes.bundle/Contents/Resources/GenericFolderIcon.icns"
S = 1024
ICONS = {  # name: (wallpaper, crop box as fractions (x0, y0, x1, y1), tint)
    "famcare":  ("04-chibi-sky-w5x2yq.png",      (0.33, 0.0, 0.69, 0.62), (255, 143, 199)),   # sakura pink
    "studies":  ("06-sakura-street-zp95go.jpg",  (0.36, 0.075, 0.48, 0.295), (143, 220, 240)),   # mint-cyan
    "github.io": ("03-starry-city-w5w136.png",   (0.36, 0.22, 0.72, 0.58), (190, 160, 255)),   # lilac
}

def folder(tint):
    base = Image.open(FOLDER); base.size = max(base.info.get("sizes", [(512, 512, 2)]))[:2] if hasattr(base, "info") else base.size
    try:
        base.size = (512, 512); base.load(scale=2)
    except Exception:
        base.load()
    f = base.convert("RGBA").resize((S, S), Image.LANCZOS)
    gray = ImageOps.grayscale(f)
    # map luminance onto the tint (keep the folder's shading)
    lo = tuple(int(c * 0.55) for c in tint); hi = tuple(min(255, int(c * 1.08 + 20)) for c in tint)
    col = ImageOps.colorize(gray, black=lo, white=hi).convert("RGBA")
    col.putalpha(f.getchannel("A"))
    return col

def badge(src, box, d):
    im = Image.open(W + src).convert("RGB")
    x0, y0, x1, y1 = [int(v * s) for v, s in zip(box, (im.width, im.height, im.width, im.height))]
    side = min(x1 - x0, y1 - y0); cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
    crop = im.crop((cx - side // 2, cy - side // 2, cx + side // 2, cy + side // 2)).resize((d, d), Image.LANCZOS)
    crop = ImageEnhance.Color(crop).enhance(1.12)
    mask = Image.new("L", (d * 4, d * 4), 0); ImageDraw.Draw(mask).ellipse((0, 0, d * 4 - 1, d * 4 - 1), fill=255)
    mask = mask.resize((d, d), Image.LANCZOS)
    out = Image.new("RGBA", (d, d)); out.paste(crop, (0, 0), mask)
    return out, mask

for name, (src, box, tint) in ICONS.items():
    ic = folder(tint)
    d = 470
    b, mask = badge(src, box, d)
    cx, cy = S // 2, int(S * 0.56)
    # soft shadow + white ring + tint ring
    sh = Image.new("RGBA", (S, S)); ImageDraw.Draw(sh).ellipse((cx - d // 2 - 18, cy - d // 2 - 6, cx + d // 2 + 18, cy + d // 2 + 30), fill=(30, 10, 40, 120))
    ic = Image.alpha_composite(ic, sh.filter(ImageFilter.GaussianBlur(22)))
    ring = Image.new("RGBA", (S, S)); r = ImageDraw.Draw(ring)
    r.ellipse((cx - d // 2 - 16, cy - d // 2 - 16, cx + d // 2 + 16, cy + d // 2 + 16), fill=(255, 255, 255, 255))
    r.ellipse((cx - d // 2 - 6, cy - d // 2 - 6, cx + d // 2 + 6, cy + d // 2 + 6), fill=tint + (255,))
    ic = Image.alpha_composite(ic, ring)
    ic.alpha_composite(b, (cx - d // 2, cy - d // 2))
    ic.save(OUT + f"{name}.png")
    print("made", name)

prev = Image.new("RGBA", (3 * 300, 300), (40, 30, 60, 255))
for i, n in enumerate(ICONS):
    prev.alpha_composite(Image.open(OUT + f"{n}.png").resize((280, 280), Image.LANCZOS), (i * 300 + 10, 10))
prev.convert("RGB").save("icons-preview.png")
