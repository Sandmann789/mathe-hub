import json, base64, io, math, sys
from PIL import Image

p = sys.argv[1]
out = sys.argv[2]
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
img.save(out)
pix = img.load()
w, h = img.size
cx = cy = w / 2.0
u = (w * 0.98) / 3.09
pts = []
for y in range(h):
    for x in range(w):
        r, g, b = pix[x, y]
        if r > 215 and g > 215 and b > 205:
            dx = x - cx
            dy = cy - y
            rad = math.hypot(dx, dy) / u
            if 0.4 < rad < 1.4:
                pts.append((x, y, rad))
print("bright", len(pts), "size", w, "u", round(u, 2))
if pts:
    bx = sum(p[0] for p in pts) / len(pts)
    by = sum(p[1] for p in pts) / len(pts)
    rad = math.hypot(bx - cx, by - cy) / u
    print("ball", round(bx, 1), round(by, 1), "radius", round(rad, 3))
    img.crop((int(bx - 130), int(by - 130), int(bx + 130), int(by + 130))).resize((390, 390)).save(out.replace(".png", "-zoom.png"))
