"""Write the production index with content-versioned URLs; leave web/ untouched."""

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
    return page.replace(manifest + '{}', manifest + json.dumps(assets).replace("<", "\\u003c"))


if __name__ == "__main__":
    sys.stdout.write(stamp(Path(sys.argv[1])))
