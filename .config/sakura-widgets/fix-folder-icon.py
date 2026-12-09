"""Make AI-generated folder icons consistent, then optionally apply one to a folder.

  fix-folder-icon.py in.png out.png                 -> clean + normalise
  fix-folder-icon.py in.png out.png ~/Desktop/dir   -> ...and set it as that folder's icon

1. Removes a fake "transparency" checkerboard / white backdrop (flood fill from the edges, so whites
   inside the outlined folder are kept).
2. Trims to the folder and centres it on a 1024x1024 canvas at the same size every time
   (fits inside 940x940), so all icons line up regardless of the size the generator produced.
"""
import os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

S, FIT = 1024, 940


def clean(path):
    im = Image.open(path).convert("RGBA")
    a = np.asarray(im).astype(np.int16)
    rgb = a[..., :3]
    sat = rgb.max(-1) - rgb.min(-1)
    # backdrop-like: light and colourless (checkerboard greys/whites) or already transparent
    bgish = ((rgb.min(-1) >= 200) & (sat <= 14)) | (a[..., 3] < 10)
    mask = Image.fromarray(np.where(bgish, 255, 0).astype(np.uint8), "L").copy()   # copy: fromarray memory is read-only
    w, h = mask.size
    seeds = [(x, y) for x in range(0, w, 24) for y in (0, h - 1)] + [(x, y) for y in range(0, h, 24) for x in (0, w - 1)]
    for s in seeds:
        if mask.getpixel(s) == 255:
            ImageDraw.floodfill(mask, s, 128, thresh=0)
    bg = np.asarray(mask) == 128
    alpha = np.where(bg, 0, 255).astype(np.uint8)
    # soften the cut edge by a pixel so it doesn't look jagged
    alpha = np.asarray(Image.fromarray(alpha, "L").filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8)))
    out = np.asarray(im).copy(); out[..., 3] = np.minimum(out[..., 3], alpha)
    return Image.fromarray(out, "RGBA")


def normalise(im):
    bb = im.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()
    im = im.crop(bb)
    k = FIT / max(im.width, im.height)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    canvas = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    canvas.alpha_composite(im, ((S - im.width) // 2, (S - im.height) // 2))
    return canvas


def apply(png, folder):
    js = ('ObjC.import("AppKit"); ObjC.import("stdlib");'
          '$.NSWorkspace.sharedWorkspace.setIconForFileOptions($.NSImage.alloc.initWithContentsOfFile($.getenv("ICON")), $.getenv("DIR"), 0)')
    r = subprocess.run(["osascript", "-l", "JavaScript", "-e", js], env={**os.environ, "ICON": png, "DIR": folder},
                       capture_output=True, text=True)
    return r.stdout.strip() == "true"


if __name__ == "__main__":
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    src, dst = sys.argv[1], sys.argv[2]
    out = normalise(clean(src))
    out.save(dst)
    print(f"{os.path.basename(dst)}: {out.size}, folder fills {out.getchannel('A').getbbox()}")
    if len(sys.argv) > 3:
        folder = os.path.expanduser(sys.argv[3])
        print("icon set on", folder if apply(os.path.abspath(dst), folder) else "FAILED " + folder)
