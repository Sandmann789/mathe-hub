"""Preview candidate outer ball radii on the assembled wheel."""
from PIL import Image, ImageDraw
import math
import os

ROOT = r"c:\Users\frede\Documents\mathe-hub\mathe-hub"
ASSETS = os.path.join(ROOT, r"public\casino\roulette\assets\wheel\unity")
BALL = os.path.join(ROOT, r"public\casino\roulette\assets\ball\unity_ball.png")
S = 1400
u = (S * 0.98) / 3.09
cx = cy = S / 2.0

bowl = Image.open(os.path.join(ASSETS, "bowl.png")).convert("RGBA")
nums = Image.open(os.path.join(ASSETS, "numbers.png")).convert("RGBA")
ball = Image.open(BALL).convert("RGBA")

canvas = Image.new("RGBA", (S, S), (16, 28, 22, 255))
bw, bh = 3.09 * u, 3.01 * u
canvas.alpha_composite(
    bowl.resize((round(bw), round(bh)), Image.Resampling.LANCZOS),
    (round(cx - 0.48537374 * bw), round(cy - (1 - 0.49499497) * bh)),
)
nw, nh = 2.52 * u * 1.2, 2.50 * u * 1.2
canvas.alpha_composite(
    nums.resize((round(nw), round(nh)), Image.Resampling.LANCZOS),
    (round(cx - nw / 2), round(cy - nh / 2)),
)

# ball sprite size in world units
ball_w = 9.0 * 0.0114 * u
ball_h = 8.79 * 0.0114 * u
ball_img = ball.resize((max(1, round(ball_w)), max(1, round(ball_h))), Image.Resampling.LANCZOS)

radii = [1.042, 1.08, 1.12, 1.16, 1.20, 1.26]
draw = ImageDraw.Draw(canvas)
for i, rad in enumerate(radii):
    ang = math.pi / 2 - i * 0.55
    x = cx + math.cos(ang) * rad * u
    y = cy - math.sin(ang) * rad * u
    canvas.alpha_composite(ball_img, (round(x - ball_img.width / 2), round(y - ball_img.height / 2)))
    draw.text((x + 8, y - 8), f"{rad:.3f}", fill=(255, 240, 80, 255))

# radial color scan straight up, for the written log
pix = canvas.load()
print("ray up")
for i in range(90, 150):
    rad = i / 100
    x = int(round(cx))
    y = int(round(cy - rad * u))
    print(rad, pix[x, y])

canvas.save(os.path.join(ROOT, ".tmp-outer-radii.png"))
print("saved")
