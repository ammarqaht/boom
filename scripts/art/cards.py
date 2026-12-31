from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).parent
SRC = HERE / 'src'
DEST = HERE.parent.parent / 'client' / 'public' / 'art' / 'cards'
FONT = HERE.parent.parent / 'client' / 'public' / 'fonts' / 'thmanyahsans-Black.otf'
SIZE = 256

RAMPS = {
    'green': [(4, 26, 16), (10, 84, 45), (34, 170, 88), (94, 234, 145), (240, 255, 245)],
    'cyan': [(5, 18, 27), (11, 60, 85), (22, 143, 189), (74, 213, 255), (236, 251, 255)],
    'red': [(38, 6, 8), (120, 18, 20), (222, 42, 36), (255, 110, 98), (255, 240, 236)],
    'gold': [(40, 26, 4), (122, 82, 16), (206, 158, 50), (245, 208, 104), (255, 250, 230)],
    'ice': [(14, 34, 66), (36, 92, 160), (96, 170, 240), (180, 222, 255), (255, 255, 255)],
    'orange': [(42, 16, 2), (134, 56, 8), (236, 116, 32), (255, 172, 96), (255, 246, 234)],
    'silver': [(20, 30, 40), (72, 90, 106), (146, 168, 184), (208, 224, 234), (255, 255, 255)],
}
AT = [0.0, 0.28, 0.55, 0.78, 1.0]


def ramp(name, x):
    stops = RAMPS[name]
    for i in range(4):
        if x <= AT[i + 1]:
            t = (x - AT[i]) / (AT[i + 1] - AT[i])
            return [round(a + (b - a) * t) for a, b in zip(stops[i], stops[i + 1])]
    return list(stops[-1])


def tint(file, name, low=0.06, high=0.98):
    image = Image.open(SRC / f'{file}.png').convert('RGBA')
    *rgb, alpha = image.split()
    light = Image.merge('RGB', rgb).convert('L')
    seen = sorted(v for v, a in zip(light.tobytes(), alpha.tobytes()) if a > 40)
    lo, hi = seen[int(len(seen) * 0.02)], seen[int(len(seen) * 0.98)]
    span = max(1, hi - lo)
    table = [ramp(name, low + (high - low) * min(1, max(0, (v - lo) / span))) for v in range(256)]
    return Image.merge('RGBA', (*(light.point([c[k] for c in table]) for k in range(3)), alpha))


def fade(image, amount):
    out = image.copy()
    out.putalpha(image.getchannel('A').point(lambda v: round(v * amount)))
    return out


def put(base, image, scale, x, y, turn=0):
    side = round(SIZE * scale)
    part = image.resize((side, side), Image.LANCZOS).rotate(turn, Image.BICUBIC, expand=True)
    layer = Image.new('RGBA', base.size)
    layer.paste(part, (round(x - part.width / 2), round(y - part.height / 2)))
    base.alpha_composite(layer)


def blank():
    return Image.new('RGBA', (SIZE, SIZE))


def time():
    return tint('stopwatch', 'green', 0.24, 0.98)


def shield():
    return tint('shield', 'cyan', 0.24, 0.98)


def revive():
    out = blank()
    put(out, tint('red_heart', 'red', 0.2, 0.86), 1, 128, 128)
    put(out, tint('high_voltage', 'gold', 0.72, 1), 0.66, 130, 130)
    return out


def double():
    coin = tint('coin', 'gold', 0.18, 0.9)
    face = ImageDraw.Draw(coin)
    face.ellipse((46, 46, 210, 210), fill=(196, 146, 42, 255))
    font = ImageFont.truetype(str(FONT), 112)
    face.text((128, 128), '×٢', font=font, fill=(255, 248, 222, 255), anchor='mm')
    out = blank()
    back = tint('coin', 'gold', 0.1, 0.62)
    ImageDraw.Draw(back).ellipse((46, 46, 210, 210), fill=(122, 86, 22, 255))
    put(out, back, 0.7, 170, 94)
    put(out, coin, 0.78, 104, 152)
    return out


def freeze():
    out = tint('ice', 'ice', 0.2, 0.66)
    put(out, tint('red_heart', 'red', 0.4, 0.9), 0.6, 128, 142)
    put(out, fade(tint('ice', 'ice', 0.4, 1), 0.52), 1, 128, 128)
    return out


def steal():
    out = blank()
    put(out, tint('magnet', 'orange', 0.46, 1), 0.86, 128, 104)
    put(out, tint('red_heart', 'red', 0.3, 0.9), 0.36, 128, 206)
    return out


def duel():
    warm, cold = tint('crossed_swords', 'red', 0.1, 0.94), tint('crossed_swords', 'cyan', 0.1, 0.94)
    warm.paste(cold.crop((0, 0, 128, SIZE)), (0, 0))
    return warm


def mirror():
    out = tint('mirror', 'silver', 0.16, 0.9)
    glass = tint('mirror', 'cyan', 0.3, 1.0)
    hole = Image.new('L', out.size)
    ImageDraw.Draw(hole).ellipse((84, 40, 172, 216), fill=255)
    out.paste(glass, (0, 0), hole)
    return out


DEST.mkdir(parents=True, exist_ok=True)
for make in (time, shield, revive, double, freeze, steal, duel, mirror):
    make().save(DEST / f'{make.__name__}.png', optimize=True)
print(f'{len(list(DEST.glob("*.png")))} -> {DEST}')
