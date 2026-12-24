"""Save an enlarged crop with a pixel grid.  crop.py NAME x0 y0 x1 y1 scale step out.png"""
import sys
from PIL import Image, ImageDraw
from common import OUT, path

name = sys.argv[1]
x0, y0, x1, y1, k, step = map(int, sys.argv[2:8])
im = Image.open(path(name)).convert("RGB").crop((x0, y0, x1, y1)).resize(((x1-x0)*k, (y1-y0)*k), Image.LANCZOS)
d = ImageDraw.Draw(im)
if step:
    for x in range(-(-x0 // step) * step, x1, step):
        d.line([((x-x0)*k, 0), ((x-x0)*k, im.height)], fill=(255, 0, 255), width=1)
        d.text(((x-x0)*k+2, 1), str(x), fill=(0, 0, 255))
    for y in range(-(-y0 // step) * step, y1, step):
        d.line([(0, (y-y0)*k), (im.width, (y-y0)*k)], fill=(255, 0, 255), width=1)
        d.text((2, (y-y0)*k+1), str(y), fill=(0, 0, 255))
OUT.mkdir(parents=True, exist_ok=True)
im.save(OUT / sys.argv[8])
