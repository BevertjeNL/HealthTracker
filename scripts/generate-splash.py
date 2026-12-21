#!/usr/bin/env python3
"""Generates the iOS launch images (public/splash) for the home-screen app: the Pulse mark centred on the page colour,
light and dark, portrait only. Run `python3 scripts/generate-splash.py` after changing the logo or page colours;
keep SPLASH_DEVICES in src/lib/splash-screens.ts in sync with DEVICES below."""
import math
from PIL import Image, ImageDraw

DEVICES = [  # css width, css height, device pixel ratio
    (440, 956, 3), (402, 874, 3), (430, 932, 3), (428, 926, 3), (393, 852, 3), (390, 844, 3), (375, 812, 3),
    (414, 896, 3), (414, 896, 2), (414, 736, 3), (375, 667, 2),
    (820, 1180, 2), (834, 1194, 2), (834, 1112, 2), (810, 1080, 2), (1024, 1366, 2), (1032, 1376, 2), (744, 1133, 2), (768, 1024, 2),
]
THEMES = {"light": ((245, 244, 239), (20, 64, 47)), "dark": ((15, 20, 18), (23, 78, 57))}
SS = 4  # supersampling
RING, BEAT, RUNNER = (208, 237, 119), (245, 244, 239), (238, 115, 80)


def mark(size, tile):
    """Returns the app mark (progress ring, heartbeat, coral runner dot) on a transparent canvas 1.4x its size, so the tilt does not clip the corners.
    Same geometry as scripts/generate-icons.mjs (512 x 512 design space)."""
    big = size * SS
    pad = int(big * 0.2)
    img = Image.new("RGBA", (big + 2 * pad, big + 2 * pad), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((pad, pad, pad + big - 1, pad + big - 1), radius=int(big * 0.22), fill=tile + (255,))
    k = big / 512
    ox = oy = pad

    def pt(x, y):
        return (ox + x * k, oy + y * k)

    # Ring: 280 degree arc from -80 to 200 degrees (clockwise in screen coordinates), round caps.
    cx, cy = pt(256, 256)
    r, w = 150 * k, 44 * k
    ro = r + w / 2  # Pillow draws the stroke inwards from the bounding circle
    d.arc((cx - ro, cy - ro, cx + ro, cy + ro), start=-80, end=200, fill=RING + (255,), width=int(w))
    for angle in (-80, 200):
        x, y = cx + r * math.cos(math.radians(angle)), cy + r * math.sin(math.radians(angle))
        d.ellipse((x - w / 2, y - w / 2, x + w / 2, y + w / 2), fill=RING + (255,))
    beat = [pt(x, y) for x, y in [(66, 272), (186, 272), (220, 196), (262, 348), (298, 246), (324, 272), (446, 272)]]
    d.line(beat, fill=BEAT + (255,), width=int(30 * k), joint="curve")
    for x, y in (beat[0], beat[-1]):
        rr = 15 * k
        d.ellipse((x - rr, y - rr, x + rr, y + rr), fill=BEAT + (255,))
    hx, hy = pt(115, 204.7)
    d.ellipse((hx - 43 * k, hy - 43 * k, hx + 43 * k, hy + 43 * k), fill=tile + (255,))
    d.ellipse((hx - 33 * k, hy - 33 * k, hx + 33 * k, hy + 33 * k), fill=RUNNER + (255,))
    img = img.rotate(4, resample=Image.BICUBIC, expand=False)
    return img.resize((img.width // SS, img.height // SS), Image.LANCZOS)


for name, (bg, tile) in THEMES.items():
    for w, h, dpr in DEVICES:
        pw, ph = w * dpr, h * dpr
        canvas = Image.new("RGB", (pw, ph), bg)
        size = int(min(pw, ph) * 0.24)
        m = mark(size, tile)
        canvas.paste(m, ((pw - m.width) // 2, (ph - m.height) // 2), m)
        canvas.save(f"public/splash/{name}-{pw}x{ph}.png", optimize=True)
print("done")
