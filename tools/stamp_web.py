"""Write the production index.html and release.json with content-versioned URLs into OUT; leave web/ untouched."""

import hashlib
import json
from pathlib import Path
import re
import sys


def stamp(web):
    page = (web / "index.html").read_text(encoding="utf-8")
    urls = {}
    for file in sorted(web.rglob("*")):
        if file.is_file() and file.suffix != ".html":
            path = "./" + file.relative_to(web).as_posix()
            digest = hashlib.sha256(file.read_bytes()).hexdigest()[:24]
            urls[path] = f"{path}?v={digest}"

    # Both import-map keys and relative imports resolve to unversioned URLs
    # before lookup, even when the importing module itself has a query string.
    def import_map(match):
        imports = json.loads(match[2])["imports"]
        imports = {name: urls[path] for name, path in imports.items()}
        imports.update((path, url) for path, url in urls.items() if path.endswith(".js"))
        return match[1] + json.dumps({"imports": imports}).replace("<", "\\u003c") + match[3]

    # Stamp direct HTML/CSS references before inserting the generated maps.
    page = re.sub(r"""((?:src=|href=|url\()(["']))(\./[^"'\s]+)\2""",
                  lambda m: m[1] + urls.get(m[3], m[3]) + m[2], page)
    page, count = re.subn(r'(<script type="importmap">)(.*?)(</script>)',
                          import_map, page, flags=re.S)
    manifest = '<script type="application/json" id="asset-versions">'
    if count != 1 or page.count(manifest + '{}') != 1:
        raise ValueError("Expected one import map and one empty asset manifest")
    assets = {path: url for path, url in urls.items() if not path.endswith(".js")}
    page = page.replace(manifest + '{}', manifest + json.dumps(assets).replace("<", "\\u003c"))
    # Every asset fingerprint is in the page, so its hash names the release.
    release = hashlib.sha256(page.encode()).hexdigest()[:24]
    if page.count('<script data-release="">') != 1:
        raise ValueError("Expected one release check")
    return page.replace('<script data-release="">', f'<script data-release="{release}">'), release


if __name__ == "__main__":
    page, release = stamp(Path(sys.argv[1]))
    out = Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    (out / "index.html").write_text(page, encoding="utf-8")
    (out / "release.json").write_text(json.dumps({"release": release}), encoding="utf-8")
