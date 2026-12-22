"""Keep widgets + Zed readable on whatever wallpaper is up.

Run by wall.sh after every wallpaper change:  python3 theme-sync.py /path/to/wallpaper.jpg
1. Renders the wallpaper the way macOS shows it (fill + centre crop) at screen size.
2. Per widget area: how bright is it behind the widget (after the widget's own backdrop blur)?
   -> backdrop alpha so text keeps >= 4.5:1 contrast (WCAG AA).
3. Behind Zed (whole screen, no blur): -> Sakura Window opacity so code stays readable.
4. Picks a vivid accent from the wallpaper, lifted to a light pastel so it reads on dark glass.
Writes ~/.cache/sakura-widgets/wall-theme.json, regenerates ~/.config/zed/themes/sakura.json
(Zed hot-reloads it), asks Übersicht to refresh, and sets the Starship prompt accent.
"""
import colorsys, json, os, re, subprocess, sys
import numpy as np
from PIL import Image, ImageFilter

HOME = os.path.expanduser("~")
OUT = os.path.join(HOME, ".cache/sakura-widgets/wall-theme.json")
ZED_GEN = os.path.join(HOME, ".config/zed/theme-src/make_sakura.py")
ZED_THEME = os.path.join(HOME, ".config/zed/themes/sakura.json")

# Default widget areas in screen points (x0, y0, x1, y1), generous so small drags stay covered.
REGIONS = {}  # filled in main() from the screen size; keep in sync with the widgets' CSS positions
TEXT_L = 0.79          # relative luminance of the widgets' text colour (#eadcff)
SCRIM_L = 0.006        # luminance of the backdrop tint (#120a1c)
MIN_ALPHA = {"lyrics": 0.15, "spotify": 0.1, "clock": 0.0, "system": 0.12, "manga": 0.12, "claude": 0.16, "anime": 0.0, "work": 0.16, "papers": 0.16}


def screen_size():
    try:
        out = subprocess.run(["osascript", "-e", 'tell application "Finder" to get bounds of window of desktop'],
                             capture_output=True, text=True, timeout=5).stdout
        x0, y0, x1, y1 = [int(v) for v in out.split(",")]
        return x1 - x0, y1 - y0
    except Exception:
        return 1440, 900


def as_shown(path, sw, sh):
    im = Image.open(path).convert("RGB")
    scale = max(sw / im.width, sh / im.height)
    im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
    x, y = (im.width - sw) // 2, (im.height - sh) // 2
    return im.crop((x, y, x + sw, y + sh))


def luminance(im):
    a = np.asarray(im, dtype=np.float32) / 255.0
    lin = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
    return lin @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)


def needed_alpha(bg_l, max_bg_l):
    """Alpha of a dark tint over bg_l so that the result is <= max_bg_l."""
    if bg_l <= max_bg_l:
        return 0.0
    # text carries its own outline/glow now, so the backdrop only needs to help, never black out the art
    return min(0.45, 0.6 * (bg_l - max_bg_l) / (bg_l - SCRIM_L))


def accent_from(im):
    small = im.resize((160, 90))
    q = small.quantize(colors=12, method=Image.Quantize.MEDIANCUT)
    pal = q.getpalette()[:36]
    counts = sorted(q.getcolors(), reverse=True)
    best, best_score = None, -1
    for count, idx in counts:
        r, g, b = [c / 255 for c in pal[idx * 3: idx * 3 + 3]]
        h, l, s = colorsys.rgb_to_hls(r, g, b)
        if l < 0.12 or l > 0.92:
            continue
        score = s * (count ** 0.5)
        if score > best_score:
            best, best_score = (h, l, s), score
    if not best or best[2] < 0.15:
        return "#ff8fc7"                       # greyish wallpaper: keep sakura pink
    h, _, s = best
    r, g, b = colorsys.hls_to_rgb(h, 0.76, max(0.65, min(1.0, s)))
    return "#%02x%02x%02x" % (round(r * 255), round(g * 255), round(b * 255))


def main(path):
    sw, sh = screen_size()
    shown = as_shown(path, sw, sh)
    lum_sharp = luminance(shown)
    lum_blur = luminance(shown.filter(ImageFilter.GaussianBlur(18)))   # widgets blur their backdrop

    # Widget areas in screen points (x0, y0, x1, y1), a little generous so small drags stay covered.
    regions = {
        "clock":  (40, 50, 430, 205),
        "system": (45, 200, 330, 250),
        "manga":  (40, 255, 380, 410),   # reading / today card (top: 262px)
        "claude": (40, 405, 420, 520),   # Claude sessions card (top: 412px)
        "spotify": (sw // 2 - 200, sh - 285, sw // 2 + 200, sh - 175),
        "lyrics": (sw // 2 - 300, sh - 200, sw // 2 + 300, sh - 70),
        "anime":  (40, sh - 290, 480, sh - 70),
        "papers": (sw - 400, 38, sw - 15, 352),
        "work":   (sw - 400, sh - 270, sw - 15, sh - 60),
    }

    # 4.5:1 for the widget text colour -> background luminance must stay below this
    max_bg = (TEXT_L + 0.05) / 4.5 - 0.05
    scrim = {}
    for name, (x0, y0, x1, y1) in regions.items():
        patch = lum_blur[max(0, y0):min(sh, y1), max(0, x0):min(sw, x1)]
        bg = float(np.percentile(patch, 90)) if patch.size else 0.0
        scrim[name] = round(max(MIN_ALPHA[name], needed_alpha(bg, max_bg)), 3)

    # Zed: no blur, so look at the sharp image; 80th percentile of everything below the menu bar.
    # Comments (#8a72a6, L~0.2) need ~3:1 against the editor -> editor luminance <= ~0.03.
    bg_zed = float(np.percentile(lum_sharp[30:, :], 80))
    zed_opacity = round(max(0.62, min(0.97, (bg_zed - 0.03) / (bg_zed - 0.006) if bg_zed > 0.03 else 0.62)), 3)

    accent = accent_from(shown)
    # a mode can pin the accent (FamCare mode writes its brand teal here)
    override = os.path.join(os.path.dirname(OUT), "accent-override")
    if os.path.exists(override):
        o = open(override).read().strip()
        if re.fullmatch(r"#[0-9a-fA-F]{6}", o): accent = o
    theme = {"image": path, "accent": accent, "scrim": scrim, "zed_opacity": zed_opacity,
             "brightness": round(float(lum_sharp.mean()), 3), "screen": [sw, sh]}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(theme, open(OUT, "w"))
    print(json.dumps(theme))

    subprocess.run([sys.executable, "-I", ZED_GEN, ZED_THEME, "--window-opacity", str(zed_opacity), "--accent", accent],
                   capture_output=True, timeout=30)
    subprocess.run(["osascript", "-e", 'tell application id "tracesOf.Uebersicht" to refresh'], capture_output=True, timeout=10)

    # Starship prompt accent (read fresh on every prompt)
    star = os.path.join(HOME, ".config/starship.toml")
    if os.path.exists(star):
        s = open(star).read()
        s2 = re.sub(r'(?m)^accent = "#[0-9a-fA-F]{6}"', f'accent = "{accent}"', s, count=1)
        if s2 != s:
            open(star, "w").write(s2)

    # VisiData accent (read when vd starts): ~/.visidatarc line  A = '211'  # accent
    vdrc = os.path.join(HOME, ".visidatarc")
    if os.path.exists(vdrc):
        s = open(vdrc).read()
        s2 = re.sub(r"(?m)^A = '\d+'", f"A = '{xterm256(accent)}'", s, count=1)
        if s2 != s:
            open(vdrc, "w").write(s2)

    # btop, cava, fastfetch, glow, JankyBorders (loaded by path: wall.sh runs us with -I)
    import importlib.util
    spec = importlib.util.spec_from_file_location("sakura_apps", os.path.join(os.path.dirname(__file__), "sakura_apps.py"))
    apps = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(apps)
    apps.apply(accent, path)


def xterm256(hexc):
    """Nearest xterm-256 colour index (6x6x6 cube or grey ramp) for a #rrggbb colour."""
    r, g, b = (int(hexc[i:i + 2], 16) for i in (1, 3, 5))
    steps = [0, 95, 135, 175, 215, 255]
    cands = [(16 + 36 * i + 6 * j + k, (steps[i], steps[j], steps[k]))
             for i in range(6) for j in range(6) for k in range(6)]
    cands += [(232 + n, (8 + 10 * n,) * 3) for n in range(24)]
    return min(cands, key=lambda c: (c[1][0] - r) ** 2 + (c[1][1] - g) ** 2 + (c[1][2] - b) ** 2)[0]


if __name__ == "__main__":
    main(os.path.abspath(sys.argv[1]))
