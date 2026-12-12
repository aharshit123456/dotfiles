"""Draw frost textures for the desktop widget (frost.jsx) and the whole-screen overlay (frost-overlay).

    python3 make-frost.py [style] [seed]        style: fern hoar rime fog cracked snowdrift  (default fern)
    python3 make-frost.py all [seed]            draw every style

Writes assets/frost-<style>.png and makes it the active assets/frost.png.
Styles (after real frost types):
  fern       window frost: branching feather crystals growing in from the edges, heaviest at the top
  hoar       hoar frost: short spiky needle clusters standing up from every edge, evenly spread
  rime       rime: thick granular white crust built up on the wind side (top-left), fading out
  fog        steamed glass: milky condensation, beads of water, a few clear drip trails
  cracked    ice sheet: frosted rim broken into Voronoi plates with bright crack lines
  snowdrift  snow piled along the bottom and in the corners, light frost along the top
"""
import math, os, random, shutil, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H = 2880, 1800                      # 1440x900 screen at 2x
ASSETS = os.path.expanduser("~/Library/Application Support/Übersicht/widgets/sakura/assets")
STYLES = ["fern", "hoar", "rime", "fog", "cracked", "snowdrift"]


class Gen:
    def __init__(self, seed):
        self.r = random.Random(seed)
        self.n = np.random.default_rng(seed)

    # ---------- shared pieces ----------
    def noise(self, cell, blur=0):
        """Smooth value noise: random grid of size W/cell x H/cell, upscaled bicubic."""
        g = (self.n.random((max(2, H // cell), max(2, W // cell))) * 255).astype(np.uint8)
        im = Image.fromarray(g).resize((W, H), Image.BICUBIC)
        if blur:
            im = im.filter(ImageFilter.GaussianBlur(blur))
        return np.asarray(im, np.float32) / 255

    def edges(self, left=0.16, right=0.16, top=0.30, bottom=0.17, ragged=0.5, power=1.6):
        """0..1 frozen-ness: 1 at the edges, 0 in the middle, with a ragged boundary."""
        y, x = np.mgrid[0:H, 0:W].astype(np.float32)
        d = np.minimum.reduce([x / (W * left), (W - x) / (W * right), y / (H * top), (H - y) / (H * bottom)])
        d = d * (1 - ragged / 2 + ragged * self.noise(60))
        return np.clip(1 - d, 0, 1) ** power

    def seeds(self, n, weight, aim=(0.5, 0.45), spread=1.1):
        out = []
        while len(out) < n:
            x, y = self.r.uniform(0, W), self.r.uniform(0, H)
            if self.r.random() < weight[int(y), int(x)] ** 0.7:
                ang = math.atan2(H * aim[1] - y, W * aim[0] - x) + self.r.uniform(-spread, spread)
                out.append((x, y, ang))
        return out

    def fern(self, d, x, y, ang, length, width, depth, branch=1.0):
        """Recursive feather crystal."""
        if depth == 0 or length < 5:
            return
        ex, ey = x + math.cos(ang) * length, y + math.sin(ang) * length
        d.line((x, y, ex, ey), fill=255, width=max(1, int(width)))
        k = self.r.randint(3, 6)
        for i in range(1, k + 1):
            t = i / (k + 1)
            bx, by = x + (ex - x) * t, y + (ey - y) * t
            for side in (-1, 1):
                if self.r.random() < 0.8:
                    self.fern(d, bx, by, ang + side * self.r.uniform(0.85, 1.15) * branch,
                              length * self.r.uniform(0.28, 0.42) * (1 - t * 0.5), width * 0.6, depth - 1, branch)
        if self.r.random() < 0.5:
            self.fern(d, ex, ey, ang + self.r.uniform(-0.4, 0.4), length * 0.55, width * 0.8, depth - 1, branch)

    def blur(self, layer, r):
        return np.asarray(layer.filter(ImageFilter.GaussianBlur(r)), np.float32) / 255

    def rgba(self, alpha, sparkle=None, tint=(222, 238, 255)):
        alpha = np.clip(alpha, 0, 0.92)
        s = sparkle if sparkle is not None else np.zeros_like(alpha)
        rgb = np.zeros((H, W, 3), np.float32)
        rgb[..., 0] = tint[0] + (255 - tint[0]) * s
        rgb[..., 1] = tint[1] + (255 - tint[1]) * s
        rgb[..., 2] = tint[2] + (255 - tint[2]) * s
        return Image.fromarray(np.dstack([rgb, alpha * 255]).astype(np.uint8), "RGBA")

    # ---------- styles ----------
    def style_fern(self):
        w = self.edges(top=0.36)
        big, fine = Image.new("L", (W, H)), Image.new("L", (W, H))
        d, d2 = ImageDraw.Draw(big), ImageDraw.Draw(fine)
        for x, y, a in self.seeds(260, w):
            self.fern(d, x, y, a, self.r.uniform(50, 170), self.r.uniform(1.6, 2.8), 4)
        for x, y, a in self.seeds(5200, w):
            self.fern(d2, x, y, a, self.r.uniform(8, 34), 1.4, 3)
        lines, glow, fin = self.blur(big, 1.1), self.blur(big, 9), self.blur(fine, 0.7)
        haze = self.blur(Image.fromarray((w * 255).astype(np.uint8)), 40)
        speck = np.clip((self.noise(1, 1.4) - 0.55) * 4, 0, 1)
        a = (0.62 * haze ** 1.15 + 0.42 * lines + 0.30 * glow + 0.40 * fin + 0.22 * speck * haze) * (0.2 + 0.8 * w)
        return self.rgba(a, lines)

    def style_hoar(self):
        """Spiky needles standing up from the edges: thin, straight, 60-degree side spikes, evenly spread."""
        w = self.edges(left=0.11, right=0.11, top=0.16, bottom=0.12, ragged=0.35, power=1.2)
        layer = Image.new("L", (W, H))
        d = ImageDraw.Draw(layer)
        for x, y, a in self.seeds(9000, w, spread=0.5):
            L = self.r.uniform(10, 46) * (0.5 + w[int(y), int(x)])
            ex, ey = x + math.cos(a) * L, y + math.sin(a) * L
            d.line((x, y, ex, ey), fill=255, width=1)
            for t in (0.35, 0.6, 0.8):                     # short side spikes at 60 degrees
                bx, by = x + (ex - x) * t, y + (ey - y) * t
                for side in (-1, 1):
                    if self.r.random() < 0.6:
                        sl = L * 0.22 * (1 - t)
                        b = a + side * math.pi / 3
                        d.line((bx, by, bx + math.cos(b) * sl, by + math.sin(b) * sl), fill=200, width=1)
        needles, glow = self.blur(layer, 0.6), self.blur(layer, 6)
        base = self.blur(Image.fromarray((w ** 2.2 * 255).astype(np.uint8)), 12)   # dense mat right at the edge
        a = 0.55 * needles + 0.25 * glow + 0.55 * base
        return self.rgba(a * (0.3 + 0.7 * w), needles)

    def style_rime(self):
        """Granular crust on the wind side (top-left), clumpy and bright, feathering out."""
        y, x = np.mgrid[0:H, 0:W].astype(np.float32)
        side = np.clip(1 - (x / W * 0.55 + y / H * 0.75), 0, 1)                  # wind from top-left
        w = np.maximum(self.edges(left=0.12, right=0.06, top=0.22, bottom=0.05, ragged=0.8, power=1.4), side ** 3)
        clumps = self.noise(9) * 0.6 + self.noise(3) * 0.4
        grain = self.noise(1)
        crust = np.clip((w * 1.35 - (1 - clumps) * 0.9), 0, 1)
        sparkle = np.clip((grain - 0.82) * 6, 0, 1) * crust
        rough = np.clip((grain - 0.45) * 2.2, 0, 1)
        a = crust * (0.55 + 0.35 * rough) + 0.18 * w * rough
        im = self.rgba(a, sparkle * 0.9 + crust * 0.35, tint=(232, 240, 250))
        return im.filter(ImageFilter.GaussianBlur(0.6))

    def style_fog(self):
        """Steamed glass: milky condensation, water beads, a few clear drip trails."""
        w = self.edges(left=0.24, right=0.24, top=0.34, bottom=0.30, ragged=0.9, power=1.1)
        mist = 0.55 * w * (0.75 + 0.25 * self.noise(20, 8))
        beads = Image.new("L", (W, H)); db = ImageDraw.Draw(beads)
        hi = Image.new("L", (W, H)); dh = ImageDraw.Draw(hi)
        for x, y, _ in self.seeds(2600, w):
            r = self.r.uniform(2, 9) * (0.6 + w[int(y), int(x)])
            db.ellipse((x - r, y - r, x + r, y + r), fill=255)
            dh.ellipse((x - r * 0.55, y - r * 0.75, x - r * 0.05, y - r * 0.25), fill=255)   # top-left highlight
        trails = Image.new("L", (W, H)); dt = ImageDraw.Draw(trails)
        for x, y, _ in self.seeds(28, np.clip(w * 1.2, 0, 1)):
            L = self.r.uniform(80, 420)
            pts, cx, cy = [], x, y
            for _ in range(24):
                pts.append((cx, cy)); cx += self.r.uniform(-4, 4); cy += L / 24
            dt.line(pts, fill=255, width=int(self.r.uniform(6, 14)), joint="curve")
        bead, high, trail = self.blur(beads, 1.2), self.blur(hi, 0.8), self.blur(trails, 2.5)
        a = np.clip(mist * (1 - 0.9 * trail) - 0.25 * bead + 0.25 * high + 0.12 * bead * w, 0, 1)
        return self.rgba(a, high, tint=(228, 236, 246))

    def style_cracked(self):
        """Frosted ice rim broken into plates: Voronoi cracks with bright edges."""
        w = self.edges(left=0.20, right=0.20, top=0.30, bottom=0.22, ragged=0.6, power=1.3)
        sw, sh = W // 4, H // 4
        pts = np.array(self.seeds(240, w, spread=3.14))[:, :2] / 4
        yy, xx = np.mgrid[0:sh, 0:sw].astype(np.float32)
        d1 = np.full((sh, sw), 1e9, np.float32); d2 = d1.copy()
        for px, py in pts:
            dist = np.hypot(xx - px, yy - py)
            closer = dist < d1
            d2 = np.where(closer, d1, np.minimum(d2, dist)); d1 = np.where(closer, dist, d1)
        edge = np.clip(1 - (d2 - d1) / 2.2, 0, 1)
        edge = np.asarray(Image.fromarray((edge * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC), np.float32) / 255
        edge = edge ** 2
        plate = 0.38 + 0.12 * self.noise(14)
        a = (plate * w + 0.55 * edge * w + 0.15 * self.blur(Image.fromarray((edge * 255).astype(np.uint8)), 6) * w)
        speck = np.clip((self.noise(1, 1) - 0.7) * 3, 0, 1) * w
        return self.rgba(a + 0.12 * speck, np.clip(edge * 1.2, 0, 1), tint=(214, 232, 252))

    def style_snowdrift(self):
        """Snow piled on the bottom edge and corners (like a window sill), light frost up top."""
        y, x = np.mgrid[0:H, 0:W].astype(np.float32)
        # drift height along the bottom: lumpy, deeper in the corners
        prof = (0.07 + 0.05 * np.interp(np.arange(W), np.linspace(0, W, 24), [self.r.random() for _ in range(24)])
                + 0.10 * (np.abs(np.arange(W) - W / 2) / (W / 2)) ** 3) * H
        prof = np.convolve(prof, np.ones(121) / 121, mode="same")
        snow = np.clip((y - (H - prof[None, :])) / 10, 0, 1)
        side = np.clip(1 - np.minimum(x, W - x) / (W * 0.04), 0, 1) * np.clip((y - H * 0.55) / (H * 0.45), 0, 1)
        snow = np.maximum(snow, side ** 1.5)
        body = self.blur(Image.fromarray((snow * 255).astype(np.uint8)), 3)
        shade = np.clip((y - (H - prof[None, :])) / np.maximum(prof[None, :], 1), 0, 1)          # deeper = brighter
        sparkle = np.clip((self.noise(1) - 0.86) * 8, 0, 1) * body
        top = self.edges(left=0.06, right=0.06, top=0.12, bottom=0.001, ragged=0.6, power=1.8)
        top_frost = 0.35 * self.blur(Image.fromarray((top * 255).astype(np.uint8)), 18) * (0.7 + 0.3 * self.noise(4))
        a = np.maximum(body * (0.8 + 0.12 * shade), top_frost)
        return self.rgba(a, np.clip(sparkle + 0.3 * shade * body, 0, 1), tint=(236, 242, 252))


def draw(style, seed):
    im = getattr(Gen(seed), f"style_{style}")()
    os.makedirs(ASSETS, exist_ok=True)
    out = os.path.join(ASSETS, f"frost-{style}.png")
    im.save(out, optimize=True)
    return out


def main():
    a = sys.argv[1:]
    style = a[0] if a and a[0] in STYLES + ["all"] else "fern"
    nums = [x for x in a if x.isdigit()]
    seed = int(nums[0]) if nums else 7
    for s in (STYLES if style == "all" else [style]):
        out = draw(s, seed)
        print(out, f"{os.path.getsize(out) / 1e6:.1f} MB")
    active = "fern" if style == "all" else style
    shutil.copyfile(os.path.join(ASSETS, f"frost-{active}.png"), os.path.join(ASSETS, "frost.png"))


if __name__ == "__main__":
    main()
