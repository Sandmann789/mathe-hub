import json, base64, io
from PIL import Image

p = r"C:\Users\frede\.cursor\browser-logs\cdp-response-Runtime.evaluate-2026-12-20T11-22-18-455Z.json"
data = json.loads(open(p, encoding="utf-8").read())

def walk(obj):
    if isinstance(obj, dict):
        if "frames" in obj:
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
print("started", found.get("started"), "n", len(found.get("frames") or []))
for i, frame in enumerate(found.get("frames") or []):
    print(i, frame.get("label"), frame.get("t"), frame.get("href"), frame.get("banner"))
    png = frame.get("png")
    if not png:
        continue
    img = Image.open(io.BytesIO(base64.b64decode(png.split(",", 1)[1]))).convert("RGB")
    img.save(rf"c:\Users\frede\Documents\mathe-hub\mathe-hub\.tmp-frame-{i}.png")
