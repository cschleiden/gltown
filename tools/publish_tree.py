"""Build the plesk-live tree and print its id.

usage: publish_tree.py WEB_DIR SOURCE LANDING [PREVIOUS]

WEB_DIR is the checked-out web/ of the commit SOURCE; landing/ comes from LANDING. The tree holds
web/ with hashed copies of its files (the same git blobs) and the stamped index.html and
release.json. Hashed files of releases up to a week before PREVIOUS (the last plesk-live commit)
stay too, so pages still open from those releases keep loading.
"""

import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parent))
from stamp_web import referenced, stamp  # noqa: E402

KEEP_RELEASES, KEEP_DAYS = 10, 7


def git(*args, data=None, env=None):
    return subprocess.run(["git", *args], input=data, env=env, capture_output=True, check=True).stdout


def files(treeish):
    """{path: (mode, blob)} for the files below treeish."""
    out = {}
    for line in git("ls-tree", "-r", "-z", treeish).split(b"\0"):
        if line:
            meta, path = line.split(b"\t", 1)
            mode, _, blob = meta.decode().split()
            out[path.decode()] = (mode, blob)
    return out


def blob(data):
    return git("hash-object", "-w", "--stdin", data=data).decode().strip()


def tree(web_dir, source, landing, previous=None):
    page, release, copies = stamp(Path(web_dir))
    web = files(f"{source}:web")
    entries = {f"web/{p}": e for p, e in web.items()}
    entries.update((f"landing/{p}", e) for p, e in files(f"{landing}:landing").items())
    paths = sorted(copies.values())
    on_disk = git("hash-object", "--stdin-paths", data="".join(f"{web_dir}/{p}\n" for p in paths).encode())
    if on_disk.decode().split() != [web[p][1] for p in paths]:
        raise ValueError(f"{web_dir} differs from {source}:web")
    for hashed, path in copies.items():
        entries[f"web/{hashed}"] = web[path]
    entries["web/index.html"] = ("100644", blob(page.encode()))
    entries["web/release.json"] = ("100644", blob(f'{{"release": "{release}"}}'.encode()))

    if previous:
        previous = git("rev-parse", previous).decode().strip()
        older = git("rev-list", "--first-parent", f"--max-count={KEEP_RELEASES}",
                    f"--since={KEEP_DAYS}.days", previous).decode().split()
        for commit in [previous] + [c for c in older if c != previous]:
            try:
                old_page = git("show", f"{commit}:web/index.html").decode()
            except subprocess.CalledProcessError:
                continue
            want = referenced(old_page)
            if want - {p[4:] for p in entries}:
                for path, entry in files(f"{commit}:web").items():
                    if path in want:
                        entries.setdefault(f"web/{path}", entry)

    with TemporaryDirectory() as tmp:
        env = {**os.environ, "GIT_INDEX_FILE": os.path.join(tmp, "index")}
        info = "".join(f"{mode} {sha}\t{path}\n" for path, (mode, sha) in sorted(entries.items()))
        git("update-index", "--add", "--index-info", data=info.encode(), env=env)
        return git("write-tree", env=env).decode().strip()


if __name__ == "__main__":
    print(tree(*sys.argv[1:]))
