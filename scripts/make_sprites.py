"""Pack thumbnails into sprite sheets.

The artifact sandbox blocks every external image host, so the tiles have to
be served from the artifact's own origin. 4,951 separate files would blow
the per-publish file cap, so they go into 16x16 sheets addressed with CSS
background-position. Index i lives in sheet i//256 at (row, col).
"""

import json
import os

from PIL import Image

THUMBS = "/home/claude/build/thumbs"
OUT = "/home/claude/mjref/sprites"
DATA = "/home/claude/mjref/data/index.json"

TILE = 96
GRID = 16
PER = GRID * GRID
BG = (18, 18, 18)


def main():
    with open(DATA, encoding="utf-8") as fh:
        rows = json.load(fh)["rows"]
    n = len(rows)
    # Thumbnails were downloaded under the previous row order. Sorting changed
    # after the entity fix, so map each row to its thumbnail by image path.
    with open("/home/claude/build/pathmap.json", encoding="utf-8") as fh:
        pathmap = json.load(fh)

    os.makedirs(OUT, exist_ok=True)
    for stale in os.listdir(OUT):
        if stale.endswith(".webp"):
            os.remove(os.path.join(OUT, stale))

    sheets = (n + PER - 1) // PER
    missing = 0
    total = 0

    for s in range(sheets):
        sheet = Image.new("RGB", (TILE * GRID, TILE * GRID), BG)
        for p in range(PER):
            i = s * PER + p
            if i >= n:
                break
            src = os.path.join(THUMBS, "%04d.webp" % pathmap.get(rows[i][2], -1))
            if not os.path.exists(src):
                missing += 1
                continue
            try:
                with Image.open(src) as im:
                    sheet.paste(im.convert("RGB"), ((p % GRID) * TILE, (p // GRID) * TILE))
            except Exception:
                missing += 1
        path = os.path.join(OUT, "s%02d.webp" % s)
        sheet.save(path, "WEBP", quality=72, method=5)
        total += os.path.getsize(path)

    print("tiles      : %d" % n)
    print("sheets     : %d  (%dx%d of %dpx)" % (sheets, GRID, GRID, TILE))
    print("missing    : %d" % missing)
    print("total size : %.1f MB" % (total / 1048576))
    print("avg sheet  : %.0f KB" % (total / sheets / 1024))


if __name__ == "__main__":
    main()
