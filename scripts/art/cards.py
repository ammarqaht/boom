from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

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


def accent(image, file, name, pick, low=0.45, high=1.0):
    source = Image.open(SRC / f'{file}.png').convert('RGBA')
    colored = tint(file, name, low, high)
    red, green, blue, _ = source.split()
    mask = Image.new('L', source.size)
    mask.putdata([255 if pick(*rgb) else 0 for rgb in zip(red.tobytes(), green.tobytes(), blue.tobytes())])
    out = image.copy()
    out.paste(colored, (0, 0), mask.filter(ImageFilter.GaussianBlur(1)))
    out.putalpha(image.getchannel('A'))
    return out


def disc(file, box, name, low, high):
    face = ImageDraw.Draw(file)
    face.ellipse(box, fill=(*ramp(name, low), 255))
    face.ellipse(tuple(v + (6 if k < 2 else -6) for k, v in enumerate(box)), fill=(*ramp(name, high), 255))
    return file


def time():
    return accent(
        tint('stopwatch', 'cyan', 0.12, 0.98), 'stopwatch', 'green', lambda r, g, b: r > 150 and g < 110 and r > b * 1.25, 0.5, 0.86
    )


def shield():
    return tint('shield', 'cyan', 0.2, 0.98)


def revive():
    out = tint('red_heart', 'cyan', 0.12, 0.82)
    put(out, tint('high_voltage', 'red', 0.66, 0.96), 0.66, 130, 130)
    return out


def double():
    font = ImageFont.truetype(str(FONT), 116)
    coin = disc(tint('coin', 'cyan', 0.24, 0.94), (44, 44, 212, 212), 'cyan', 0.2, 0.3)
    ImageDraw.Draw(coin).text((128, 128), '×٢', font=font, fill=(*ramp('gold', 0.8), 255), anchor='mm')
    out = blank()
    put(out, disc(tint('coin', 'cyan', 0.16, 0.66), (44, 44, 212, 212), 'cyan', 0.12, 0.2), 0.7, 170, 94)
    put(out, coin, 0.78, 104, 152)
    return out


def freeze():
    out = tint('ice', 'ice', 0.3, 0.8)
    put(out, tint('red_heart', 'cyan', 0.1, 0.62), 0.58, 128, 142)
    put(out, fade(tint('ice', 'ice', 0.5, 1), 0.5), 1, 128, 128)
    return out


def steal():
    out = blank()
    put(out, tint('magnet', 'cyan', 0.34, 1), 0.86, 128, 104)
    put(out, tint('red_heart', 'orange', 0.42, 0.86), 0.36, 128, 206)
    return out


def duel():
    warm, cold = tint('crossed_swords', 'red', 0.16, 0.94), tint('crossed_swords', 'cyan', 0.16, 0.94)
    warm.paste(cold.crop((0, 0, 128, SIZE)), (0, 0))
    return warm


def mirror():
    return accent(tint('mirror', 'cyan', 0.1, 0.78), 'mirror', 'silver', lambda r, g, b: b > 170 and g > 170, 0.36, 1)


DEST.mkdir(parents=True, exist_ok=True)
for make in (time, shield, revive, double, freeze, steal, duel, mirror):
    make().save(DEST / f'{make.__name__}.png', optimize=True)
print(f'{len(list(DEST.glob("*.png")))} -> {DEST}')
