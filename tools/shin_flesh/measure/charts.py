import sys
import numpy as np
from PIL import Image, ImageDraw
import paths
from geo import slice_mesh
from legskel import Leg
from mean import average
from radii import T, ANG, NT, NA

COLS = [(220, 60, 40), (40, 120, 220), (40, 160, 60), (200, 140, 0), (150, 60, 200), (0, 160, 170)]

def chart(sex, fn):
    keys, stack, smooth = average(sex)
    W, H = 1500, 900
    img = Image.new('RGB', (W, H), 'white')
    d = ImageDraw.Draw(img)
    pw = W // 4
    for p, (name, a) in enumerate([('front', 0), ('inner side', NA // 4), ('back', NA // 2), ('outer side', 3 * NA // 4)]):
        x0 = p * pw
        X = lambda r: x0 + 20 + r * 1000 / 110 * (pw - 40)
        Y = lambda t: H - 30 - (t + 0.1) / 1.2 * (H - 60)
        d.text((x0 + 8, 4), f'{sex}, {name}: mm from the shin line against height (ankle 0, knee 1)', fill=(0, 0, 0))
        for r in range(0, 111, 10):
            d.line([X(r / 1000), Y(-0.1), X(r / 1000), Y(1.1)], fill=(225, 225, 225))
            d.text((X(r / 1000) - 6, H - 24), str(r), fill=(90, 90, 90))
        for t in np.arange(0, 1.11, 0.1):
            d.line([X(0), Y(t), X(0.11), Y(t)], fill=(225, 225, 225))
            d.text((x0 + 2, Y(t) - 5), '%.1f' % t, fill=(90, 90, 90))
        for k, key in enumerate(keys):
            d.line([(X(stack[k][i, a]), Y(T[i])) for i in range(NT) if not np.isnan(stack[k][i, a]) and stack[k][i, a] < 0.11], fill=COLS[k % len(COLS)], width=1)
            d.text((x0 + pw - 70, 20 + 12 * k), key, fill=COLS[k % len(COLS)])
        d.line([(X(min(smooth[i, a], 0.11)), Y(T[i])) for i in range(NT)], fill=(0, 0, 0), width=3)
    img.save(fn)
    print(fn)

def sections(sex, fn, fracs=(0.0, 0.06, 0.12, 0.25, 0.4, 0.55, 0.68, 0.85, 0.95, 1.02), scale=2600, size=380, cols=5):
    keys, stack, smooth = average(sex)
    leg = Leg(sex)
    out = Image.new('RGB', (size * cols, size * ((len(fracs) + cols - 1) // cols)), 'white')
    for j, fr in enumerate(fracs):
        i = int(np.argmin(np.abs(T - fr)))
        img = Image.new('RGB', (size, size), 'white')
        d = ImageDraw.Draw(img)
        P = lambda r, a: (size / 2 - np.sin(a) * r * scale, size / 2 - np.cos(a) * r * scale)
        for bone, col in [('Tibia', (90, 90, 90)), ('Fibula', (40, 90, 200))]:
            bv, bf = leg.bones[bone]
            P0, P1, _ = slice_mesh(leg.frame(bv), bf, fr * leg.L, 1)
            for a, b in zip(P0, P1):
                d.line([size / 2 - a[0] * scale, size / 2 - a[2] * scale, size / 2 - b[0] * scale, size / 2 - b[2] * scale], fill=col, width=1)
        for k in range(len(keys)):
            d.point([P(stack[k][i, a], ANG[a]) for a in range(NA) if not np.isnan(stack[k][i, a])], fill=COLS[k % len(COLS)])
        pts = [P(smooth[i, a], ANG[a]) for a in range(NA)]
        d.line(pts + [pts[0]], fill=(0, 0, 0), width=2)
        d.text((6, 4), '%s, %.0f %% up: front at the top, inner side left' % (sex, fr * 100), fill=(0, 0, 0))
        out.paste(img, ((j % cols) * size, (j // cols) * size))
    out.save(fn)
    print(fn)

if __name__ == '__main__':
    for sex in sys.argv[1:] or ['male', 'female']:
        chart(sex, paths.out(f'chart_{sex}.png'))
        sections(sex, paths.out(f'sections_{sex}.png'))
