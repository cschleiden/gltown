"""Stamp the production index.html with content-hashed asset names; leave web/ untouched.

Every file except HTML gets a copy named like `main.0123456789abcdef.js`, so one URL only ever
holds one set of bytes and can be cached as immutable. The unhashed originals stay published.
"""

import hashlib
import json
from pathlib import Path
import re
import sys

HASHED = re.compile(r"\.[0-9a-f]{16}\.[A-Za-z0-9]+$")  # nginx matches the same pattern
IMPORT_MAP = re.compile(r'(<script type="importmap">)(.*?)(</script>)', re.S)
MANIFEST = re.compile(r'(<script type="application/json" id="asset-versions">)(.*?)(</script>)', re.S)


def hashed_name(path, data):
    stem, dot, suffix = path.rpartition(".")
    if not dot or "/" in suffix:
        raise ValueError(f"{path} needs a file extension")
    return f"{stem}.{hashlib.sha256(data).hexdigest()[:16]}.{suffix}"


def stamp(web):
    """Return the stamped page, its release id and {hashed path: original path}, relative to web."""
    page = (web / "index.html").read_text(encoding="utf-8")
    urls, copies = {}, {}
    for file in sorted(web.rglob("*")):
        if file.is_file() and file.suffix != ".html":
            path = file.relative_to(web).as_posix()
            if HASHED.search(path):
                raise ValueError(f"{path} already looks content-hashed")
            copies[hashed_name(path, file.read_bytes())] = path
    urls = {"./" + path: "./" + hashed for hashed, path in copies.items()}

    # Both import-map keys and relative imports resolve to the unhashed URLs before lookup,
    # because the hashed modules sit next to their originals.
    def import_map(match):
        imports = json.loads(match[2])["imports"]
        imports = {name: urls[path] for name, path in imports.items()}
        imports.update((path, url) for path, url in urls.items() if path.endswith(".js"))
        return match[1] + json.dumps({"imports": imports}).replace("<", "\\u003c") + match[3]

    def manifest(match):
        if match[2] != "{}":
            raise ValueError("Expected an empty asset manifest")
        assets = {path: url for path, url in urls.items() if not path.endswith(".js")}
        return match[1] + json.dumps(assets).replace("<", "\\u003c") + match[3]

    # Stamp direct HTML/CSS references before inserting the generated maps.
    page = re.sub(r"""((?:src=|href=|url\()(["']))(\./[^"'\s]+)\2""",
                  lambda m: m[1] + urls.get(m[3], m[3]) + m[2], page)
    page, maps = IMPORT_MAP.subn(import_map, page)
    page, manifests = MANIFEST.subn(manifest, page)
    if maps != 1 or manifests != 1 or page.count('<script data-release="">') != 1:
        raise ValueError("Expected one import map, one asset manifest and one release check")
    # Every hashed name is in the page, so its hash names the release.
    release = hashlib.sha256(page.encode()).hexdigest()[:24]
    return page.replace('<script data-release="">', f'<script data-release="{release}">'), release, copies


def referenced(page):
    """Hashed paths, relative to web, that a stamped page can request."""
    urls = []
    if m := IMPORT_MAP.search(page):
        urls += json.loads(m[2])["imports"].values()
    if m := MANIFEST.search(page):
        urls += json.loads(m[2]).values()
    return {url[2:] for url in urls if url.startswith("./") and HASHED.search(url)}


if __name__ == "__main__":
    page, release, copies = stamp(Path(sys.argv[1]))
    out = Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    (out / "index.html").write_text(page, encoding="utf-8")
    (out / "release.json").write_text(json.dumps({"release": release}), encoding="utf-8")
    (out / "copies.json").write_text(json.dumps(copies), encoding="utf-8")
