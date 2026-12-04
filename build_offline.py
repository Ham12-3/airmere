"""Build a copy of Airmere that can be opened directly from disk."""

import base64
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
IMAGES = {
    path.stem: "data:image/webp;base64," + base64.b64encode(path.read_bytes()).decode("ascii")
    for path in (ROOT / "assets").glob("*.webp")
}


def embed_images(source):
    return re.sub(r"assets/([\w-]+)\.webp", lambda m: IMAGES[m[1]], source)


def build():
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    html = re.sub(r'\s*<link rel="preload"[^>]*>', "", html)
    html = re.sub(
        r'<link rel="stylesheet" href="([\w.-]+)">',
        lambda m: "<style>\n" + (ROOT / m[1]).read_text(encoding="utf-8") + "\n</style>",
        html,
    )
    html = embed_images(html)
    scripts = re.findall(r'<script defer src="([\w.-]+)"></script>', html)
    html = re.sub(r'\s*<script defer src="[\w.-]+"></script>', "", html)
    instruments = {name: IMAGES[name] for name in ("pressure", "wind", "cloud")}
    inline = ['<script type="application/json" id="instrument-images">' +
              json.dumps(instruments) + "</script>"]
    for script in scripts:
        inline.append("<script>\n" + (ROOT / script).read_text(encoding="utf-8") + "\n</script>")
    output = ROOT / "Airmere.html"
    output.write_text(html.replace("</body>", "\n".join(inline) + "\n</body>"), encoding="utf-8")
    print(f"Created {output.name} ({output.stat().st_size:,} bytes)")


if __name__ == "__main__":
    build()
