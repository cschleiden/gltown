import json
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory


def stamp(web):
    script = Path(__file__).resolve().parents[1] / "tools" / "stamp_web.py"
    with TemporaryDirectory() as out:
        subprocess.check_call([sys.executable, script, web, out])
        page = (Path(out) / "index.html").read_text()
        release = json.loads((Path(out) / "release.json").read_text())["release"]
    assert f'<script data-release="{release}">' in page
    return page, release


def script_json(page, attributes):
    return json.loads(re.search(f"<script {attributes}>(.*?)</script>", page)[1])


with TemporaryDirectory() as root:
    web = Path(root)
    (web / "index.html").write_text('''
<script data-release="">/* check */</script>
<style>body { background: url('./splash/logo.webp') }</style>
<script type="importmap">{"imports":{"three":"./vendor/three.module.js"}}</script>
<script type="application/json" id="asset-versions">{}</script>
<script type="module" src="./src/main.js"></script>
''')
    for name, content in {
        "src/main.js": "import './child.js';",
        "src/child.js": "import 'three';",
        "vendor/three.module.js": "export const version = 1;",
        "data/tiles/0_0.json": "{}",
        "data/tiles/0_1.json": "{}",
        "splash/logo.webp": "logo",
    }.items():
        file = web / name
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(content)

    first, first_release = stamp(web)
    assert stamp(web)[1] == first_release
    imports = script_json(first, 'type="importmap"')["imports"]
    assets = script_json(first, 'type="application/json" id="asset-versions"')
    assert imports["three"] == imports["./vendor/three.module.js"]
    assert f'src="{imports["./src/main.js"]}"' in first
    assert f"url('{assets['./splash/logo.webp']}')" in first

    (web / "src/child.js").write_text("import 'three'; // changed")
    (web / "data/tiles/0_0.json").write_text('{"updated": true}')
    second, second_release = stamp(web)
    assert second_release != first_release
    new_imports = script_json(second, 'type="importmap"')["imports"]
    new_assets = script_json(second, 'type="application/json" id="asset-versions"')
    assert {path for path in imports if imports[path] != new_imports[path]} == {"./src/child.js"}
    assert {path for path in assets if assets[path] != new_assets[path]} == {"./data/tiles/0_0.json"}
