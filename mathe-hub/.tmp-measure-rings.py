"""Measure bowl and number-wheel radii in wheel units."""
from PIL import Image
import os

ROOT = r"c:\Users\frede\Documents\mathe-hub\mathe-hub"
ASSETS = os.path.join(ROOT, r"public\casino\roulette\assets\wheel\unity")

bowl = Image.open(os.path.join(ASSETS, "bowl.png")).convert("RGBA")
nums = Image.open(os.path.join(ASSETS, "numbers.png")).convert("RGBA")
bw, bh = bowl.size
nw, nh = nums.size
print("bowl", bw, bh, "nums", nw, nh)

# Bowl draw: width 3.09 units, pivot
b_units_w = 3.09
b_units_h = 3.01
pivot_x = 0.48537374
pivot_y = 0.49499497
# pixel of wheel center
bcx = pivot_x * bw
bcy = (1 - pivot_y) * bh
print("bowl center px", round(bcx, 1), round(bcy, 1))

def bowl_rad(px, py):
    # x units = (px - bcx) / bw * b_units_w
    dx = (px - bcx) / bw * b_units_w
    dy = (bcy - py) / bh * b_units_h
    return (dx * dx + dy * dy) ** 0.5

bp = bowl.load()
print("\nBOWL ray right from center")
prev = None
for i in range(0, int(bw - bcx)):
    x = int(round(bcx + i))
    y = int(round(bcy))
    if x >= bw:
        break
    r, g, b, a = bp[x, y]
    rad = bowl_rad(x, y)
    key = (a < 20, r > 180 and g > 140, r > 90 and g < 80)
    if prev is None or abs(rad - prev) >= 0.02:
        print(f"{rad:.3f} rgba={r,g,b,a}")
        prev = rad

# Number wheel: drawn width 2.52 * 1.2 = 3.024, centered
n_units = 2.52 * 1.2
ncx = nw / 2
ncy = nh / 2
npix = nums.load()
print("\nNUMBERS ray up, world radius = dist_px / nw * n_units")
prev = None
for i in range(0, nw // 2):
    x = int(ncx)
    y = int(ncy - i)
    if y < 0:
        break
    r, g, b, a = npix[x, y]
    rad = i / nw * n_units
    if prev is None or rad - prev >= 0.015:
        print(f"{rad:.3f} rgba={r,g,b,a}")
        prev = rad
