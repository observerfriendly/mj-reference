# MJ Reference

Static Midjourney keyword and parameter reference.

Run locally with `python3 -m http.server 3000 --bind 0.0.0.0` from this directory.
The normal site uses responsive remote images. Remote hosts must be allowed by
the hosting surface for those images to render.

Build an artifact-host bundle with one command:

```sh
python3 scripts/build_artifact.py
```

This creates `dist/mj-reference-artifact.zip` and `dist/artifact/`. It downloads
and resizes the source renders on the first run, then reuses the ignored
`tmp/thumbs/` cache. Pillow is required. The bundle uses local sprites because
artifact hosts may block external image requests. Generated images remain out
of Git; the source image repository does not provide a license.

For a single HTML file on a host that allows external images, run
`python3 scripts/build_single.py`. That file uses remote images.
