import json, base64, io, math
from PIL import Image, ImageDraw

p = r"C:\Users\frede\.cursor\browser-logs\cdp-response-Runtime.evaluate-2026-12-20T11-27-48-207Z.json"
data = json.loads(open(p, encoding="utf-8").read())

def walk(obj):
    if isinstance(obj, dict):
        if "pose" in obj or "started" in obj:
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
print("started", found.get("started"), "banner", found.get("banner"))
print("pose", json.dumps(found.get("pose")))
print("pocket19", found.get("pocket19"))
for s in found.get("samples") or []:
    print(s)
png = found.get("png")
if png:
    img = Image.open(io.BytesIO(base64.b64decode(png.split(",", 1)[1]))).convert("RGB")
    img.save(r"c:\Users\frede\Documents\mathe-hub\mathe-hub\.tmp-spin-end.png")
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
    print("whites", len(pts))
    if pts:
        bx = sum(q[0] for q in pts) / len(pts)
        by = sum(q[1] for q in pts) / len(pts)
        ang = math.atan2(-(by - cy), bx - cx)
        draw = ImageDraw.Draw(img)
        draw.line((bx, by, cx + math.cos(ang) * 0.78 * u, cy - math.sin(ang) * 0.78 * u), fill=(255, 0, 255), width=2)
        img.crop((int(bx - 150), int(by - 150), int(bx + 150), int(by + 150))).resize((600, 600), Image.Resampling.NEAREST).save(
            r"c:\Users\frede\Documents\mathe-hub\mathe-hub\.tmp-spin-end-zoom.png"
        )
