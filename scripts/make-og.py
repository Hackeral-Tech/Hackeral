"""Build the per-event OG cards used at /og/<code>.jpg.
Run from the project root: python scripts/make-og.py
The events mirror lib/events.ts; the database will replace this later.
"""

import os
from datetime import datetime, timezone
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = os.path.join(ROOT, "assets", "fonts", "FamiljenGrotesk.ttf")
LOGO = os.path.join(ROOT, "public", "hackeral-logo.png")
OUT = os.path.join(ROOT, "public", "og")

W, H = 1200, 630
BG = (11, 11, 11)
INK = (255, 255, 255)
MUTED = (143, 143, 143)
LIME = (218, 250, 156)

EVENTS = [
    ("402917", "Lagos Build Weekend", "Lagos", "12–14 Feb 2027", "22 Jan 2027", "2027-01-22"),
    ("581204", "Kano Agri Code", "Kano", "20–21 Feb 2027", "29 Jan 2027", "2027-01-29"),
    ("736450", "Abuja Health Hack", "Abuja", "26–28 Feb 2027", "05 Feb 2027", "2027-02-05"),
    ("629183", "Energy Sprint", "Port Harcourt", "05–07 Mar 2027", "12 Feb 2027", "2027-02-12"),
    ("318775", "Open Source Sprint", "Remote", "12–19 Mar 2027", "26 Feb 2027", "2027-02-26"),
]


def font(size, weight=400):
    f = ImageFont.truetype(FONT, size)
    try:
        f.set_variation_by_axes([weight])
    except Exception:
        pass
    return f


def tracked_width(text, f, tracking):
    if not text:
        return 0
    return sum(f.getlength(c) for c in text) + tracking * (len(text) - 1)


def draw_tracked(draw, xy, text, f, fill, tracking=0):
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=f, fill=fill)
        x += f.getlength(ch) + tracking
    return x


def wrap(draw, text, f, maxw, tracking):
    words = text.split()
    lines, line = [], ""
    for w in words:
        trial = (line + " " + w).strip()
        if tracked_width(trial, f, tracking) <= maxw or not line:
            line = trial
        else:
            lines.append(line)
            line = w
    if line:
        lines.append(line)
    return lines


def chip(draw, right, top, label, f):
    tw = f.getlength(label)
    pad = 18
    dot = 7
    w = pad * 2 + tw + dot + 9
    x = right - w
    draw.rounded_rectangle((x, top, right, top + 38), radius=19, fill=(30, 38, 14), outline=(86, 104, 36), width=1)
    draw.ellipse((x + pad, top + 16, x + pad + dot, top + 16 + dot), fill=LIME)
    draw.text((x + pad + dot + 9, top + 9), label, font=f, fill=LIME)
    return w


def status_for(deadline):
    try:
        d = datetime.strptime(deadline, "%Y-%m-%d").replace(hour=23, minute=59, tzinfo=timezone.utc)
    except Exception:
        return "Applications open"
    days = (d - datetime.now(timezone.utc)).days
    if days < 0:
        return "Applications closed"
    if days <= 14:
        return f"Closing in {days} days"
    return "Applications open"


def build(code, title, city, dates, closes, deadline):
    img = Image.new("RGB", (W, H), BG)

    # the brand's light: one lime glow low on the right
    glow = Image.new("L", (W, H), 0)
    gd = ImageDraw.Draw(glow)
    gd.ellipse((620, 300, 1480, 900), fill=255)
    glow = glow.filter(ImageFilter.GaussianBlur(150)).point(lambda v: int(v * 0.16))
    lime = Image.new("RGB", (W, H), LIME)
    img = Image.composite(lime, img, glow)

    draw = ImageDraw.Draw(img)
    f_brand = font(30, 500)
    f_chip = font(18, 500)
    f_meta = font(26, 400)
    f_small = font(19, 400)
    f_label = font(18, 500)

    # lockup
    logo = Image.open(LOGO).convert("RGBA").resize((52, 52), Image.LANCZOS)
    img.paste(logo, (64, 56), logo)
    draw_tracked(draw, (132, 67), "Hackeral", f_brand, INK, -0.6)

    # status
    chip(draw, W - 64, 60, status_for(deadline), f_chip)

    # title, on up to two lines
    maxw = 1010
    size = 80
    tracking = -2.6
    f_title = font(size, 400)
    lines = wrap(draw, title, f_title, maxw, tracking)
    while len(lines) > 2 and size > 56:
        size -= 6
        f_title = font(size, 400)
        lines = wrap(draw, title, f_title, maxw, tracking)
    line_h = int(size * 1.04)
    y = 210
    for line in lines:
        draw_tracked(draw, (64, y), line, f_title, INK, tracking)
        y += line_h

    # city and dates
    meta = f"{city}  ·  {dates}"
    draw_tracked(draw, (66, y + 18), meta, f_meta, (206, 210, 201), -0.4)

    # foot
    draw.line((64, 520, W - 64, 520), fill=(38, 38, 38), width=1)
    draw.text((64, 548), f"hackeral.tech/event/{code}", font=f_small, fill=MUTED)
    close_label = f"Closes {closes}"
    draw.text((W - 64 - f_small.getlength(close_label), 548), close_label, font=f_small, fill=(206, 210, 201))

    # a small index mark, top right under the chip
    draw.text((W - 64 - 58, 120), f"/{code}", font=f_label, fill=(70, 72, 66))

    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f"{code}.jpg")
    img.save(path, quality=92, optimize=True, progressive=True)
    print("saved", path, img.size)


if __name__ == "__main__":
    for e in EVENTS:
        build(*e)
