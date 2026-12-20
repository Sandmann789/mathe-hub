import math
from PIL import Image, ImageDraw

def ball_center(img):
    pix = img.load()
    w, h = img.size
    cx = cy = w / 2.0
    u = (w * 0.98) / 3.09
    pts = []
    for y in range(h):
        for x in range(w):
            r, g, b = pix[x, y]
            dx = x - cx
            dy = cy - y
            rad = math.hypot(dx, dy) / u
            # white ball, not gold hub
            if 0.48 < rad < 1.35 and r > 220 and g > 220 and b > 210 and abs(r - g) < 18:
                pts.append((x, y, rad))
    if not pts:
        return None
    bx = sum(p[0] for p in pts) / len(pts)
    by = sum(p[1] for p in pts) / len(pts)
    rad = math.hypot(bx - cx, by - cy) / u
    return bx, by, rad, cx, cy, u

for i in range(5):
    path = rf"c:\Users\frede\Documents\mathe-hub\mathe-hub\.tmp-frame-{i}.png"
    img = Image.open(path).convert("RGB")
    found = ball_center(img)
    print("frame", i, found[2] if found else None)
    if not found:
        continue
    bx, by, rad, cx, cy, u = found
    draw = ImageDraw.Draw(img)
    ang = math.atan2(-(by - cy), bx - cx)
    x0 = cx + math.cos(ang) * max(0.42, rad - 0.08) * u
    y0 = cy - math.sin(ang) * max(0.42, rad - 0.08) * u
    x1 = cx + math.cos(ang) * min(1.25, rad + 0.22) * u
    y1 = cy - math.sin(ang) * min(1.25, rad + 0.22) * u
    draw.line((x0, y0, x1, y1), fill=(255, 0, 255), width=2)
    img.crop((int(bx - 140), int(by - 140), int(bx + 140), int(by + 140))).resize((420, 420), Image.Resampling.NEAREST).save(
        rf"c:\Users\frede\Documents\mathe-hub\mathe-hub\.tmp-frame-{i}-zoom.png"
    )
