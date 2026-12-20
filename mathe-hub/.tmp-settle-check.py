import json, base64, io, math
from PIL import Image, ImageDraw

p = r"C:\Users\frede\.cursor\browser-logs\cdp-response-Runtime.evaluate-2026-12-20T11-25-53-792Z.json"
data = json.loads(open(p, encoding="utf-8").read())

def walk(obj):
    if isinstance(obj, dict):
        if "png" in obj:
            return obj
        for v in obj.values():
            found = walk(v)
            if found:
                return found
    if isinstance(obj, list):
        for v in obj:
            found = walk(v)
            if found:
                return found
    return None

found = walk(data)
print({k: found.get(k) for k in found if k != "png"})
img = Image.open(io.BytesIO(base64.b64decode(found["png"].split(",", 1)[1]))).convert("RGB")
img.save(r"c:\Users\frede\Documents\mathe-hub\mathe-hub\.tmp-restore.png")
pix = img.load()
w, h = img.size
cx = cy = w / 2.0
u = (w * 0.98) / 3.09
pts = []
for y in range(h):
    for x in range(w):
        r, g, b = pix[x, y]
        rad = math.hypot(x - cx, cy - y) / u
        if 0.48 <= rad <= 0.62 and r > 225 and g > 225 and b > 215:
            pts.append((x, y))
print("pocket whites", len(pts))
if pts:
    bx = sum(p[0] for p in pts) / len(pts)
    by = sum(p[1] for p in pts) / len(pts)
    print("ball", round(bx, 1), round(by, 1), "r", round(math.hypot(bx - cx, by - cy) / u, 3))
    draw = ImageDraw.Draw(img)
    ang = math.atan2(-(by - cy), bx - cx)
    x1 = cx + math.cos(ang) * 0.78 * u
    y1 = cy - math.sin(ang) * 0.78 * u
    draw.line((bx, by, x1, y1), fill=(255, 0, 255), width=2)
    img.crop((int(bx - 150), int(by - 150), int(bx + 150), int(by + 150))).resize((600, 600), Image.Resampling.NEAREST).save(
        r"c:\Users\frede\Documents\mathe-hub\mathe-hub\.tmp-restore-zoom.png"
    )
