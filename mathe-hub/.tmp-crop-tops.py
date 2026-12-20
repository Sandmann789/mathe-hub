from PIL import Image

for i in range(5):
    img = Image.open(rf"c:\Users\frede\Documents\mathe-hub\mathe-hub\.tmp-frame-{i}.png")
    w, h = img.size
    # save four quadrants enlarged so the ball can be located
    img.crop((0, 0, w // 2 + 40, h // 2 + 40)).resize((420, 420)).save(
        rf"c:\Users\frede\Documents\mathe-hub\mathe-hub\.tmp-q-{i}-tl.png"
    )
    img.crop((w // 2 - 40, 0, w, h // 2 + 40)).resize((420, 420)).save(
        rf"c:\Users\frede\Documents\mathe-hub\mathe-hub\.tmp-q-{i}-tr.png"
    )
    img.crop((0, h // 2 - 40, w // 2 + 40, h)).resize((420, 420)).save(
        rf"c:\Users\frede\Documents\mathe-hub\mathe-hub\.tmp-q-{i}-bl.png"
    )
    img.crop((w // 2 - 40, h // 2 - 40, w, h)).resize((420, 420)).save(
        rf"c:\Users\frede\Documents\mathe-hub\mathe-hub\.tmp-q-{i}-br.png"
    )
print("ok")
