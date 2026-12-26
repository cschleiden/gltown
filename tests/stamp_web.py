import json
import os
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory

TOOLS = Path(__file__).resolve().parents[1] / "tools"
sys.path.insert(0, str(TOOLS))
from stamp_web import HASHED, referenced  # noqa: E402


def stamp(web):
    with TemporaryDirectory() as out:
        subprocess.check_call([sys.executable, TOOLS / "stamp_web.py", web, out])
        page = (Path(out) / "index.html").read_text()
        release = json.loads((Path(out) / "release.json").read_text())["release"]
        copies = json.loads((Path(out) / "copies.json").read_text())
    assert f'<script data-release="{release}">' in page
    return page, release, copies


def script_json(page, attributes):
    return json.loads(re.search(f"<script {attributes}>(.*?)</script>", page)[1])


def git(repo, *args, **extra):
    env = {**os.environ, **extra, "GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@t", "GIT_COMMITTER_NAME": "t",
           "GIT_COMMITTER_EMAIL": "t@t"}
    return subprocess.check_output(["git", "-C", repo, *args], text=True, env=env).strip()


def publish(repo, previous=None):
    """Commit the work tree, build the release like the deploy workflow and return the new release commit."""
    git(repo, "add", "-A")
    git(repo, "commit", "-qm", "change", "--allow-empty")
    tree = subprocess.check_output([sys.executable, TOOLS / "publish_tree.py", "web", "HEAD", "HEAD"]
                                   + ([previous] if previous else []), cwd=repo, text=True).strip()
    return git(repo, "commit-tree", tree, *(["-p", previous] if previous else []), "-m", "publish")


with TemporaryDirectory() as repo:
    root = Path(repo)
    web = root / "web"
    git(repo, "init", "-q")
    (root / "landing").mkdir()
    (root / "landing/index.html").write_text("soon")
    (web / "index.html").parent.mkdir()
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

    first, first_release, copies = stamp(web)
    assert stamp(web)[1] == first_release
    imports = script_json(first, 'type="importmap"')["imports"]
    assets = script_json(first, 'type="application/json" id="asset-versions"')
    assert imports["three"] == imports["./vendor/three.module.js"]
    assert re.fullmatch(r"\./vendor/three\.module\.[0-9a-f]{16}\.js", imports["three"])
    assert f'src="{imports["./src/main.js"]}"' in first
    assert f"url('{assets['./splash/logo.webp']}')" in first
    assert all(HASHED.search(p) for p in copies) and set(copies.values()) == {
        "src/main.js", "src/child.js", "vendor/three.module.js", "data/tiles/0_0.json", "data/tiles/0_1.json",
        "splash/logo.webp"}
    assert referenced(first) == set(copies)

    one = publish(repo)
    released = git(repo, "ls-tree", "-r", "--name-only", one).split()
    assert {f"web/{p}" for p in [*copies, *copies.values(), "index.html", "release.json"]} | {
        "landing/index.html"} == set(released)
    for hashed, path in copies.items():
        assert git(repo, "rev-parse", f"{one}:web/{hashed}") == git(repo, "rev-parse", f"HEAD:web/{path}")
    assert git(repo, "show", f"{one}:web/index.html") == first.strip()

    (web / "src/child.js").write_text("import 'three'; // changed")
    (web / "data/tiles/0_0.json").write_text('{"updated": true}')
    second, second_release, new_copies = stamp(web)
    assert second_release != first_release
    new_imports = script_json(second, 'type="importmap"')["imports"]
    new_assets = script_json(second, 'type="application/json" id="asset-versions"')
    assert {path for path in imports if imports[path] != new_imports[path]} == {"./src/child.js"}
    assert {path for path in assets if assets[path] != new_assets[path]} == {"./data/tiles/0_0.json"}

    # The next release keeps the first release's hashed files for pages still open.
    two = publish(repo, one)
    released = set(git(repo, "ls-tree", "-r", "--name-only", two).split())
    gone = set(copies) - set(new_copies)
    assert len(gone) == 2 and {f"web/{p}" for p in [*copies, *new_copies]} <= released
    assert git(repo, "show", f"{two}:web/{imports['./src/child.js'][2:]}") == "import 'three';"

    # A web/ that differs from the published commit would mislabel blobs.
    (web / "src/main.js").write_text("// uncommitted")
    out = subprocess.run([sys.executable, TOOLS / "publish_tree.py", "web", "HEAD", "HEAD"], cwd=repo,
                         capture_output=True, text=True)
    assert out.returncode != 0 and "differs" in out.stderr
    (web / "src/main.js").write_text("import './child.js';")

    # Files only a release from over a week ago uses are dropped; the previous release's always stay.
    old = git(repo, "commit-tree", f"{one}^{{tree}}", "-m", "old", GIT_COMMITTER_DATE="1 Jan 2020 00:00:00 +0000")
    two = publish(repo, old)
    assert {f"web/{p}" for p in gone} <= set(git(repo, "ls-tree", "-r", "--name-only", two).split())
    (web / "data/tiles/0_1.json").write_text('{"third": true}')
    three = publish(repo, two)
    released = set(git(repo, "ls-tree", "-r", "--name-only", three).split())
    assert not {f"web/{p}" for p in gone} & released
    assert {f"web/{p}" for p in new_copies} <= released
