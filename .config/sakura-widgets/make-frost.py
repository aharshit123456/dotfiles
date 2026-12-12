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
Other elements:
  rain       water: drops of every size on the glass (dark rim, bright refracted belly), a few running trails
  embers     fire: hot glow rising from the bottom edge with curly gold spark trails
  ivy        earth: ivy vines climbing in from the corners and along the sides, layered green leaves
  petals     air: sakura petals blown in from the top corners on soft wind streaks
  lightning  storm: violet-white electric arcs crackling along the edges
"""
import math, os, random, shutil, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H = 2880, 1800                      # 1440x900 screen at 2x
ASSETS = os.path.expanduser("~/Library/Application Support/Übersicht/widgets/sakura/assets")
STYLES = ["fern", "hoar", "rime", "fog", "cracked", "snowdrift", "rain", "embers", "ivy", "petals", "lightning"]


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

    # ---------- other elements (own colours per pixel) ----------
    def compose(self, rgb, a):
        return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), np.clip(a, 0, 0.95) * 255]).astype(np.uint8), "RGBA")

    def style_rain(self):
        w = np.clip(self.edges(left=0.30, right=0.30, top=0.42, bottom=0.30, ragged=0.9, power=0.9) * 1.1 + 0.08, 0, 1)
        rim, body, belly, glint = (Image.new("L", (W, H)) for _ in range(4))
        dr, db, dbe, dg = (ImageDraw.Draw(i) for i in (rim, body, belly, glint))
        trails = Image.new("L", (W, H)); dt = ImageDraw.Draw(trails)
        for x, y, _ in self.seeds(5200, w):
            r = self.r.choice([2, 3, 3, 4, 5, 6, 8, 11, 15]) * (0.6 + 0.6 * w[int(y), int(x)])
            rx, ry = r * 0.92, r * 1.08
            box = (x - rx, y - ry, x + rx, y + ry)
            dr.ellipse(box, fill=255)
            db.ellipse((x - rx * 0.78, y - ry * 0.78, x + rx * 0.78, y + ry * 0.78), fill=255)
            dbe.ellipse((x - rx * 0.6, y + ry * 0.05, x + rx * 0.6, y + ry * 0.7), fill=255)      # refracted light, low
            dg.ellipse((x - rx * 0.55, y - ry * 0.62, x - rx * 0.15, y - ry * 0.3), fill=255)     # glint, top-left
            if r > 9 and self.r.random() < 0.25:                                                  # it ran down
                L = self.r.uniform(60, 300); pts = [(x, y)]
                for _ in range(16):
                    pts.append((pts[-1][0] + self.r.uniform(-2.5, 2.5), pts[-1][1] + L / 16))
                dt.line(pts, fill=255, width=int(r * 0.7), joint="curve")
        R, B, BE, G, T = (self.blur(i, b) for i, b in ((rim, 0.8), (body, 1.0), (belly, 1.6), (glint, 0.6), (trails, 1.5)))
        ring = np.clip(R - B, 0, 1)
        rgb = np.zeros((H, W, 3), np.float32)
        light = np.clip(BE * 0.8 + G, 0, 1)
        for c, (dark, lit) in enumerate(((22, 245), (30, 250), (44, 255))):
            rgb[..., c] = dark * (1 - light) + lit * light
        a = 0.55 * ring + 0.10 * B + 0.55 * BE + 0.85 * G + 0.18 * T
        return self.compose(rgb, a)

    def style_embers(self):
        y, x = np.mgrid[0:H, 0:W].astype(np.float32)
        # flame tongues: noise stretched upward, strongest at the bottom edge and corners
        tongues = np.asarray(Image.fromarray((self.n.random((10, 60)) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC), np.float32) / 255
        height = (0.10 + 0.16 * tongues) * H
        corner = np.clip(1 - np.minimum(x, W - x) / (W * 0.10), 0, 1) * 0.12 * H
        heat = np.clip(1 - (H - y) / (height + corner), 0, 1) ** 1.8
        heat = np.maximum(heat, 0.35 * np.clip(1 - np.minimum(x, W - x) / (W * 0.05), 0, 1) * np.clip((y - H * 0.5) / (H * 0.5), 0, 1))
        flick = self.noise(12, 3)
        heat = heat * (0.75 + 0.35 * flick)
        sparks = Image.new("L", (W, H)); d = ImageDraw.Draw(sparks)
        for _ in range(520):
            sx = self.r.uniform(0, W); sy = H - self.r.uniform(0, H * 0.22) ** 1.0
            L = self.r.uniform(60, 520) * (1 - (H - sy) / H)
            ang = -math.pi / 2 + self.r.uniform(-0.8, 0.8); curl = self.r.uniform(-0.16, 0.16)
            pts = [(sx, sy)]
            for i in range(28):
                ang += curl + self.r.uniform(-0.12, 0.12); curl *= -1 if self.r.random() < 0.12 else 1
                pts.append((pts[-1][0] + math.cos(ang) * L / 28, pts[-1][1] + math.sin(ang) * L / 28))
            d.line(pts, fill=int(self.r.uniform(170, 255)), width=self.r.choice([2, 2, 3]), joint="curve")
        sp, glow = self.blur(sparks, 0.6), self.blur(sparks, 5)
        rgb = np.zeros((H, W, 3), np.float32)
        hot = np.clip(heat * 1.3, 0, 1)
        rgb[..., 0] = 255
        rgb[..., 1] = 45 + 120 * hot ** 1.5 + 150 * sp
        rgb[..., 2] = 12 + 40 * hot ** 4 + 110 * sp
        a = 0.82 * heat + 1.0 * sp + 0.55 * glow
        return self.compose(rgb, a)

    def ivy_leaf(self, size, shade, rot):
        """One ivy leaf (5 points, heart base) with a darker vein, as an RGBA patch."""
        S = int(size * 2.4); im = Image.new("RGBA", (S, S)); d = ImageDraw.Draw(im)
        c = S / 2
        pts = []
        for ang, rad in ((-90, 1.0), (-35, 0.55), (-10, 0.72), (30, 0.45), (75, 0.5), (90, 0.18),
                         (105, 0.5), (150, 0.45), (190, 0.72), (215, 0.55)):
            a = math.radians(ang); rr = rad * size * self.r.uniform(0.9, 1.1)
            pts.append((c + math.cos(a) * rr, c + math.sin(a) * rr))
        g = [int(v * shade) for v in (70, 140, 60)]
        d.polygon(pts, fill=(*g, 245))
        dark = tuple(int(v * 0.6) for v in g)
        for ang in (-90, -10, 190):
            a = math.radians(ang)
            d.line((c, c + size * 0.12, c + math.cos(a) * size * 0.7, c + math.sin(a) * size * 0.7), fill=(*dark, 255), width=max(1, int(size / 14)))
        hl = tuple(min(255, int(v * 1.35)) for v in g)
        d.polygon([(c, c), pts[0], pts[1], pts[2]], fill=(*hl, 120))
        return im.rotate(rot, resample=Image.BICUBIC)

    def style_ivy(self):
        canvas = Image.new("RGBA", (W, H))
        stems = ImageDraw.Draw(canvas)
        starts = [(0, H, -70), (W, H, -110), (0, H * 0.12, 20), (W, H * 0.15, 160), (0, H * 0.55, -40), (W, H * 0.6, -140)]
        leaves = []
        for sx, sy, base in starts:
            for _ in range(3):
                x, y, ang = sx, sy, math.radians(base + self.r.uniform(-25, 25))
                length = self.r.uniform(500, 1400); pts = [(x, y)]
                for i in range(int(length / 12)):
                    ang += self.r.uniform(-0.12, 0.12)
                    # keep vines hugging the edges
                    # steer back towards the nearest side edge once the vine strays inward
                    if 0.10 * W < x < 0.90 * W:
                        target = math.pi if x < W / 2 else 0.0
                        diff = (target - ang + math.pi) % (2 * math.pi) - math.pi
                        ang += 0.18 * diff
                    if y < 0.04 * H or y > 0.98 * H:
                        ang = -ang
                    x += math.cos(ang) * 12; y += math.sin(ang) * 12
                    pts.append((x, y))
                    if i % 3 == 0 and self.r.random() < 0.85:
                        leaves.append((x, y, self.r.uniform(30, 64) * (1 - 0.6 * i / (length / 12)) + 14))
                stems.line(pts, fill=(78, 92, 52, 230), width=4, joint="curve")
        for x, y, sz in sorted(leaves, key=lambda l: -l[2]):                    # big leaves underneath
            leaf = self.ivy_leaf(sz, self.r.uniform(0.6, 1.25), self.r.uniform(0, 360))
            canvas.alpha_composite(leaf, (int(x - leaf.width / 2), int(y - leaf.height / 2)))
        shadow = canvas.split()[3].filter(ImageFilter.GaussianBlur(10)).point(lambda v: int(v * 0.35))
        out = Image.new("RGBA", (W, H)); out.putalpha(shadow)
        out.alpha_composite(canvas)
        return out.filter(ImageFilter.GaussianBlur(0.5))

    def petal(self, size, rot):
        S = int(size * 2.2); im = Image.new("RGBA", (S, S)); d = ImageDraw.Draw(im)
        c = S / 2
        d.ellipse((c - size * 0.45, c - size, c + size * 0.45, c + size * 0.6), fill=(255, 176, 200, 235))
        d.ellipse((c - size * 0.25, c - size * 0.85, c + size * 0.25, c + size * 0.1), fill=(255, 214, 228, 200))
        d.polygon([(c - size * 0.18, c - size * 1.02), (c, c - size * 0.72), (c + size * 0.18, c - size * 1.02)], fill=(0, 0, 0, 0))
        im = im.filter(ImageFilter.GaussianBlur(size / 18))
        return im.rotate(rot, resample=Image.BICUBIC)

    def style_petals(self):
        canvas = Image.new("RGBA", (W, H))
        streaks = Image.new("L", (W, H)); ds = ImageDraw.Draw(streaks)
        for _ in range(40):                                                    # soft wind lines
            x, y = self.r.uniform(-200, W * 0.6), self.r.uniform(0, H * 0.5)
            pts = [(x, y)]; ang = self.r.uniform(0.05, 0.35)
            for _ in range(30):
                ang += self.r.uniform(-0.03, 0.04); pts.append((pts[-1][0] + 40 * math.cos(ang), pts[-1][1] + 40 * math.sin(ang)))
            ds.line(pts, fill=int(self.r.uniform(60, 140)), width=2, joint="curve")
        st = self.blur(streaks, 2.5)
        y, x = np.mgrid[0:H, 0:W].astype(np.float32)
        fade = np.clip(1 - y / (H * 0.65), 0, 1) * np.clip(np.minimum(x, W - x) / (W * 0.04), 0, 1) ** 0
        wa = (st * fade * 0.35 * 255).astype(np.uint8)
        wind = Image.fromarray(np.dstack([np.full((H, W), 255, np.uint8)] * 3 + [wa]), "RGBA")
        canvas.alpha_composite(wind)
        w = self.edges(left=0.25, right=0.25, top=0.45, bottom=0.10, ragged=0.9, power=1.0)
        for x0, y0, _ in self.seeds(340, w):
            p = self.petal(self.r.uniform(9, 24), self.r.uniform(0, 360))
            canvas.alpha_composite(p, (int(x0 - p.width / 2), int(y0 - p.height / 2)))
        return canvas

    def bolt(self, d, x1, y1, x2, y2, disp, width, depth):
        if depth == 0:
            d.line((x1, y1, x2, y2), fill=255, width=width); return
        mx, my = (x1 + x2) / 2 + self.r.uniform(-disp, disp), (y1 + y2) / 2 + self.r.uniform(-disp, disp)
        self.bolt(d, x1, y1, mx, my, disp / 2, width, depth - 1)
        self.bolt(d, mx, my, x2, y2, disp / 2, width, depth - 1)
        if depth > 3 and self.r.random() < 0.3:                                # side branch
            ang = math.atan2(y2 - y1, x2 - x1) + self.r.uniform(-0.9, 0.9); L = math.hypot(x2 - x1, y2 - y1) * 0.5
            self.bolt(d, mx, my, mx + math.cos(ang) * L, my + math.sin(ang) * L, disp / 2, max(1, width - 1), depth - 2)

    def style_lightning(self):
        core = Image.new("L", (W, H)); d = ImageDraw.Draw(core)
        w = self.edges(left=0.08, right=0.08, top=0.10, bottom=0.08, ragged=0.6, power=2.0)
        for x, y, ang in self.seeds(26, w, spread=0.8):
            L = self.r.uniform(160, 520)
            self.bolt(d, x, y, x + math.cos(ang) * L, y + math.sin(ang) * L, L / 3, self.r.choice([2, 3]), 7)
        c, g1, g2 = self.blur(core, 0.7), self.blur(core, 6), self.blur(core, 28)
        edge = self.blur(Image.fromarray((w * 255).astype(np.uint8)), 30)
        rgb = np.zeros((H, W, 3), np.float32)
        rgb[..., 0] = 170 + 85 * c; rgb[..., 1] = 140 + 115 * c; rgb[..., 2] = 255
        a = 0.95 * c + 0.55 * g1 + 0.35 * g2 + 0.22 * edge
        return self.compose(rgb, a)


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
