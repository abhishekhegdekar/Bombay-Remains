"""Makes the Mac's icon sizes from the square one: rounded, with the room and soft shadow Mac icons have.

    python3 tools/apple/mac-icons.py
"""
from math import cos, sin
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

AT = Path(__file__).parents[2] / 'apple/App/Assets.xcassets/AppIcon.appiconset'
BIG, BODY = 2048, 1648  # Apple's grid: 824 of 1024 dots.

square = Image.open(AT / 'icon-1024.png').convert('RGB')
square.save(AT / 'icon-1024.png')  # The App Store turns down icons with an alpha channel.
square = square.resize((BODY, BODY), Image.LANCZOS)
mask = Image.new('L', (BODY, BODY), 0)
# The corner is a superellipse, as Apple's is, not a quarter circle.
half, n = BODY / 2, 5
ImageDraw.Draw(mask).polygon([
    (half + half * (1 if c >= 0 else -1) * abs(c) ** (2 / n), half + half * (1 if s >= 0 else -1) * abs(s) ** (2 / n))
    for c, s in ((cos(k / 720 * 6.283185307), sin(k / 720 * 6.283185307)) for k in range(720))
], fill=255)
edge = (BIG - BODY) // 2
shape = Image.new('L', (BIG, BIG), 0)
shape.paste(mask, (edge, edge))
shadow = ImageChops.offset(shape, 0, 20).filter(ImageFilter.GaussianBlur(20)).point(lambda v: v * 0.35)
icon = Image.new('RGBA', (BIG, BIG), (0, 0, 0, 0))
icon.putalpha(shadow)
body = Image.new('RGBA', (BIG, BIG), (0, 0, 0, 0))
body.paste(square, (edge, edge))
body.putalpha(shape)
icon = Image.alpha_composite(icon, body)
for size in (16, 32, 64, 128, 256, 512, 1024):
    icon.resize((size, size), Image.LANCZOS).save(AT / f'mac-{size}.png')
