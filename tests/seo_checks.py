"""Verify page and image URLs and ebook metadata in a fresh build of the site."""

import json
import os
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urlsplit

root = Path(__file__).resolve().parents[1]
folder = root / "docs"
settings = json.loads((root / "site.json").read_text(encoding="utf-8"))
base = (
    os.getenv("PAGES_BASE_URL") or (sys.argv[1] if len(sys.argv) > 1 else settings["base_url"])
).rstrip("/") + "/"
site_ns = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
image_ns = "{http://www.google.com/schemas/sitemap-image/1.1}"
urls = ET.parse(folder / "sitemap.xml").getroot().findall(site_ns + "url")
assert len(urls) == len(settings["chapters"])
all_images = set()
titles = set()
descriptions = set()
total = 0
for position, (node, row) in enumerate(zip(urls, settings["chapters"])):
    key, name, title, description = row
    canonical = base if key == "preface" else base + name
    assert node.findtext(site_ns + "loc") == canonical
    raw = (folder / name).read_text(encoding="utf-8")
    data = json.loads(
        re.search(r'<script type="application/ld\+json">(.*?)</script>', raw, re.S)[1]
    )
    graph = data["@graph"]
    main = graph[0]
    assert main["url"] == canonical and main["author"]["name"] == settings["author"]
    assert (
        main["description"] == description
        and title not in titles
        and description not in descriptions
    )
    titles.add(title)
    descriptions.add(description)
    if not position:
        assert main["@type"] == "Book" and main["bookEdition"] == settings["version"]
        assert main["bookFormat"].endswith("/EBook")
        assert [p["url"] for p in main["hasPart"]] == [
            base + v[1] for v in settings["chapters"][1:9]
        ]
        assert any(p["@type"] == "WebSite" for p in graph) == (urlsplit(base).path == "/")
    else:
        assert main["headline"] == title and main["isPartOf"]["url"] == base
        assert graph[1]["itemListElement"][-1]["item"] == canonical
        if position <= 8:
            assert main["@type"] == "Chapter" and main["position"] == position
    images = [z.text for z in node.iter(image_ns + "loc")]
    assert len(images) == len(set(images)), name
    if key == "thanks":
        assert not images
    for url in images:
        assert url.startswith(base + "assets/")
        file = url.removeprefix(base)
        assert (folder / file).is_file() and file in raw
        assert not file.startswith(
            ("assets/crete-thanks.", "assets/G144.", "assets/G147.", "assets/K315.")
        )
    all_images.update(images)
    total += len(images)
assert all_images
print(
    f"Verified {len(urls)} page URLs, {len(all_images)} unique image URLs, {total} page-image associations and the ebook graph."
)
