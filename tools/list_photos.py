"""Lists the photos Wikimedia Commons has of houses, street by street, as a starting point for facades/*.json. Downloads no pictures.
usage: python tools/list_photos.py CACHE "Streets in Stadtmitte (Bergisch Gladbach)" ["Cultural heritage monuments in ..." ...]
Reads the public category pages, one every 5 seconds (Commons turns faster readers away), and keeps them in CACHE, so a run that breaks off can go on."""
import html, re, subprocess, sys, time, urllib.parse
from pathlib import Path

AGENT = "house-photo-list/0.1 (non-commercial)"
SKIP = re.compile(r"Category:(Uses_of|Pages_with|Quality_images|CC-|Category_navig|People_of)")
names = lambda kind, text: [html.unescape(urllib.parse.unquote(n)) for n in dict.fromkeys(re.findall(rf'href="/wiki/{kind}:([^"#?]+)"', text))]


def page(cache, name):
    path = cache / (urllib.parse.quote(name, safe="")[:200] + ".html")
    if not path.exists():
        time.sleep(5)
        got = subprocess.run(["curl", "-sf", "-A", AGENT, "https://commons.wikimedia.org/wiki/Category:" + urllib.parse.quote(name)], capture_output=True, text=True)
        if got.returncode:
            print("not answered, run again later:", name, file=sys.stderr)
            return ""
        path.write_text(got.stdout)
    return path.read_text().split('id="mw-content-text"')[-1].split('id="catlinks"')[0]


def main(cache, *start):
    cache = Path(cache); cache.mkdir(parents=True, exist_ok=True)
    todo, seen = [(n.replace(" ", "_"), 0) for n in start], set()
    while todo:
        name, depth = todo.pop(0)
        if name in seen:
            continue
        seen.add(name); text = page(cache, name); below, _, media = text.partition('id="mw-category-media"')
        print(f"\n{name.replace('_', ' ')}" + ("  (more on further pages)" if "filefrom=" in text else ""))
        for f in names("File", media):
            print("  https://commons.wikimedia.org/wiki/File:" + urllib.parse.quote(f))
        if depth < 4:
            todo += [(n, depth + 1) for n in names("Category", below.partition('id="mw-subcategories"')[2]) if not SKIP.match("Category:" + n)]


main(*sys.argv[1:])
