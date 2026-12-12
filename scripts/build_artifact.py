"""Build a self-contained static bundle for hosts that block external images.

Run: python3 scripts/build_artifact.py
Requires Pillow. Generated renders stay in ignored tmp/ and dist/ directories.
"""

from pathlib import Path
import json
import shutil
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "dist" / "artifact"
ZIP = ROOT / "dist" / "mj-reference-artifact.zip"


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    subprocess.run([sys.executable, str(ROOT / "scripts" / "fetch_thumbs.py")], check=True)
    subprocess.run([sys.executable, str(ROOT / "scripts" / "make_sprites.py")], check=True)

    for name in ("index.html", "app.css", "app.js", "sw.js", "manifest.webmanifest"):
        shutil.copy2(ROOT / name, OUT / name)
    (OUT / "data").mkdir(exist_ok=True)
    for name in ("index.json", "params.json"):
        shutil.copy2(ROOT / "data" / name, OUT / "data" / name)
    shutil.copytree(ROOT / "icons", OUT / "icons", dirs_exist_ok=True)
    # The first run of older checkouts had no cache map. Once present, the
    # fetcher maintains it and leaves failed or stale thumbnails out.
    cache_map = ROOT / "tmp" / "thumb-paths.json"
    if not cache_map.exists():
        rows = json.loads((ROOT / "data" / "index.json").read_text(encoding="utf-8"))["rows"]
        cache_map.write_text(
            json.dumps({str(i): row[2] for i, row in enumerate(rows)}), encoding="utf-8"
        )
    (OUT / "config.js").write_text(
        "window.MJREF_IMAGE_MODE = 'sprites';\n", encoding="utf-8"
    )

    with zipfile.ZipFile(ZIP, "w", zipfile.ZIP_DEFLATED) as archive:
        for path in sorted(OUT.rglob("*")):
            if path.is_file():
                archive.write(path, path.relative_to(OUT))
    print("artifact:", OUT)
    print("archive:", ZIP, "(%.1f MB)" % (ZIP.stat().st_size / 1048576))


if __name__ == "__main__":
    main()
