# Makes every photo in players/ a JPEG 300 wide (at most 450 tall, keeping the top), small enough to keep offline.
# Run after tools/players.mjs: python tools/shrink-players.py
import os, sys
from PIL import Image
folder = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "players")
total = 0
for name in sorted(os.listdir(folder)):
    p = os.path.join(folder, name)
    im = Image.open(p).convert("RGB")
    w, h = im.size
    if w != 300:
        im = im.resize((300, round(h * 300 / w)), Image.LANCZOS)
    if im.size[1] > 450:
        im = im.crop((0, 0, 300, 450))
    im.save(p, "JPEG", quality=74, optimize=True, progressive=True)
    total += os.path.getsize(p)
print(len(os.listdir(folder)), "photos,", round(total / 1024), "KB")
