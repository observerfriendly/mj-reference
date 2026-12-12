"""Download renders and shrink them to thumbnails.

Full-size originals are ~480 KB each and we need ~96px tiles, so each file
is fetched, resized in memory, written as a small webp, and the original
discarded. Resumable: anything already on disk is skipped.
"""

import io
import json
import os
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "index.json"
OUT = ROOT / "tmp" / "thumbs"
CACHE_MAP = ROOT / "tmp" / "thumb-paths.json"
TILE = 96
WORKERS = 6
RETRY = 2

with open(DATA, encoding="utf-8") as fh:
    DB = json.load(fh)
ROWS = DB["rows"]
PREFIX = DB["prefix"]

os.makedirs(OUT, exist_ok=True)
try:
    old_paths = json.loads(CACHE_MAP.read_text(encoding="utf-8"))
except (FileNotFoundError, ValueError):
    old_paths = {}

limit = int(sys.argv[1]) if len(sys.argv) > 1 else len(ROWS)
start = int(sys.argv[2]) if len(sys.argv) > 2 else 0
todo = list(range(start, min(start + limit, len(ROWS))))

ok = 0
fail = 0
skip = 0
bytes_in = 0
t0 = time.time()
valid_indices = set()


def grab(i):
    global ok, fail, skip, bytes_in
    dest = os.path.join(OUT, "%04d.webp" % i)
    if os.path.exists(dest) and old_paths.get(str(i)) == ROWS[i][2]:
        skip += 1
        valid_indices.add(i)
        return
    url = PREFIX + ROWS[i][2]
    for attempt in range(RETRY + 1):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "mjref-thumbs/1"})
            with urllib.request.urlopen(req, timeout=40) as r:
                raw = r.read()
            bytes_in += len(raw)
            im = Image.open(io.BytesIO(raw)).convert("RGB")
            im.thumbnail((TILE, TILE), Image.LANCZOS)
            canvas = Image.new("RGB", (TILE, TILE), (18, 18, 18))
            canvas.paste(im, ((TILE - im.width) // 2, (TILE - im.height) // 2))
            temp = str(dest) + ".tmp"
            canvas.save(temp, "WEBP", quality=70, method=4, format="WEBP")
            os.replace(temp, dest)
            ok += 1
            valid_indices.add(i)
            return
        except Exception:
            if attempt == RETRY:
                fail += 1
                return
            time.sleep(1.5 * (attempt + 1))


with ThreadPoolExecutor(max_workers=WORKERS) as ex:
    list(ex.map(grab, todo))

el = time.time() - t0
done = len([f for f in os.listdir(OUT) if f.endswith(".webp")])
print("attempted : %d" % len(todo))
print("ok        : %d   skipped: %d   failed: %d" % (ok, skip, fail))
print("elapsed   : %.1fs  (%.1f img/s)" % (el, (ok / el) if el else 0))
print("downloaded: %.0f MB" % (bytes_in / 1048576))
print("on disk   : %d / %d  (%.0f KB avg)" % (
    done, len(ROWS),
    sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)) / max(done, 1) / 1024))
if ok:
    remain = len(ROWS) - done
    print("eta rest  : %.1f min" % (remain / (ok / el) / 60))
valid = {str(i): ROWS[i][2] for i in valid_indices}
CACHE_MAP.write_text(json.dumps(valid), encoding="utf-8")
