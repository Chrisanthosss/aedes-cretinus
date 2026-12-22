"""Offline release checks. No external requests or form submissions."""

import base64, collections, hashlib, html, os, json, re, subprocess, sys, xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit, unquote

root = Path(__file__).resolve().parents[1]
folder = root / "docs"
read = lambda f: f.read_text(encoding="utf-8")
conf = json.loads(read(root / "site.json"))
base = (
    os.getenv("PAGES_BASE_URL") or (sys.argv[1] if len(sys.argv) > 1 else conf["base_url"])
).rstrip("/") + "/"


dimensions = json.loads(read(root / "responsive/renditions.json"))


class Scan(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.thumbnail = False
        self.files = []
        self.ids = set()
        self.tags = collections.defaultdict(list)
        self.urls = []
        self.aria = []
        self.path = path
        self.feed(read(path))
        self.close()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if "id" in a:
            assert a["id"] not in self.ids, (self.path, a["id"])
            self.ids.add(a["id"])
        if "aria-controls" in a:
            self.aria += a["aria-controls"].split()
        self.tags[tag].append(a)
        if tag == "a":
            self.urls.append(a["href"])
        if tag in ("script", "img") and a.get("src"):
            self.files.append(a["src"])
        if tag == "image" and a.get("href"):
            self.files.append(a["href"])
        if tag == "link" and a.get("rel") in ("stylesheet", "preload", "icon", "apple-touch-icon"):
            self.files.append(a["href"])
        if tag == "button":
            self.thumbnail = a.get("aria-label", "").startswith("View ")
            if a.get("data-image"):
                assert a.get("data-legend", "").strip(), (self.path, a["data-image"], "missing legend")
        if tag == "img" and "data-src" in a:
            key = a["data-src"]
            size = dimensions[key]
            assert a.get("alt", "").strip() or self.thumbnail, (self.path, key, "missing alt")
            assert (int(a["width"]), int(a["height"])) == (size["width"], size["height"]), (self.path, key)
            assert "alt" in a and min(int(a["width"]), int(a["height"])) > 0
            if "srcset" in a:
                self.files.extend(t.strip().split()[0] for t in a["srcset"].split(","))


    def handle_endtag(self, tag):
        if tag == "button":
            self.thumbnail = False


scans = {f: Scan(folder / f) for _, f, *_ in conf["chapters"]}
metas = set()
titles = set()
external = set()
checked = 0
figs = set()
links = {}
chart_ids = []
total_tables = 0
for key, f, label, desc in conf["chapters"]:
    scan = scans[f]
    raw = read(folder / f)
    url = base if key == "preface" else base + f
    assert (
        len(scan.tags["article"]) == len(scan.tags["h1"]) == 1
        and "hidden" not in scan.tags["article"][0]
    )
    assert scan.tags["article"][0]["id"] == key
    assert not set(scan.aria) - scan.ids, (f, set(scan.aria) - scan.ids)
    assert "base64," not in raw and "linkedin.com/" not in raw.lower()
    assert "<title>" + html.escape(label) + "</title>" in raw
    assert [a["href"] for a in scan.tags["link"] if a["rel"] == "canonical"] == [url]
    meta = {a.get("name", a.get("property", "")): a.get("content") for a in scan.tags["meta"]}
    assert meta["description"] == meta["og:description"] == desc and meta["og:url"] == url
    assert meta["og:title"] == meta["twitter:title"] == label and meta["robots"].startswith(
        "index,follow"
    )
    assert (folder / meta["og:image"].removeprefix(base)).exists()
    assert label not in titles and desc not in metas
    titles.add(label)
    metas.add(desc)
    obj = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', raw, re.S)[1])
    assert obj["@graph"][0]["url"] == url
    if key != "preface":
        assert obj["@graph"][1]["itemListElement"][1]["item"] == url
    for link in scan.urls:
        u = urlsplit(link)
        if u.scheme:
            assert u.scheme in ["https", "mailto"], (f, link)
            external.add(link)
            continue
        target = "index.html" if u.path == "./" else (u.path or f)
        assert target in scans and (not u.fragment or unquote(u.fragment) in scans[target].ids), (
            f,
            link,
        )
        checked += 1
    for name in scan.files:
        name = urlsplit(name).path
        assert (folder / name).is_file() and (folder / name).stat().st_size > 0, (f, name)
    ids = [a["data-src"] for t in ("img", "image") for a in scan.tags[t] if "data-src" in a]
    figs.update(ids)
    data = json.loads(re.search(r'<script id="media".*?>(.*?)</script>', raw, re.S)[1])
    assert {btn["data-image"] for btn in scan.tags["button"] if "data-image" in btn} <= set(data)
    assert not re.search(r'<h3[^>]*><span class="num">\d+\.\d+\.\d+', raw)
    if key == "winter-survival":
        assert not {"winter-credits", "first-authors", "curves-2", "eq-4.1"}.intersection(scan.ids)
        paper = json.loads(re.search(r'<script id="paper-assets".*?>(.*?)</script>', raw, re.S)[1])
        assert len(paper["pages"]) == 10 and (folder / paper["pdf"]).suffix == ".pdf"
        assert (folder / paper["pdf"]).read_bytes() == (
            root / "publication/Giatropoulos-et-al-2025.pdf"
        ).read_bytes()
        for i, page in enumerate(paper["pages"], 1):
            assert (folder / page["vector"]).read_bytes() == (
                root / "publication/vector" / f"{i:02}.svg"
            ).read_bytes()
            assert (folder / page["url"]).read_bytes() == (
                root / "publication/pages" / f"{i:02}.webp"
            ).read_bytes()
        assert 'id="related-photos"' in raw and "crete-thanks" not in data and len(data) == 48
    if key == "thanks":
        assert 'id="related-photos"' not in raw
    for img in scan.tags["img"]:
        if "data-src" in img:
            assert int(img["width"]) > 0 and int(img["height"]) > 0 and "alt" in img
    for key2 in set(ids):
        src = root / "images" / json.loads(read(root / "images.json"))[key2]["file"]
        assert src.read_bytes() == (folder / data[key2]).read_bytes(), (f, key2)
    if key == "archive":
        assert len(set(ids)) == 48 and "crete-thanks" not in ids
    if key == "thanks":
        assert ids == ["crete-thanks"]
    menu = raw.split('<nav id="index"')[1].split("</nav>")[0]
    assert 'id="search-open"' not in raw and 'id="find-journal"' not in raw
    assert "<strong>Image archive</strong>" in menu and "<details" not in menu
    assert menu.count(">Seasonality in long surveys</a>") == 1
    assert menu.count("Unofficial photographic records") == 2
    if key in ("photographic-evidence", "archive"):
        assert "six photographs in Figures 7.7–7.9" in raw
        assert "They document five observations." in raw
        assert "The photographs alone do not confirm the species." in raw
    assert 'id="sidebar-toggle"' in raw
    favicons = {
        urlsplit(item["href"]).path
        for item in scan.tags["link"]
        if item["rel"] in ("icon", "apple-touch-icon")
    }
    assert favicons == {"favicon.png", "favicon.svg", "favicon.ico", "apple-touch-icon.png"}
    assert (
        "Open research questions" not in raw
        and "Photographic evidence and open questions" not in raw
    )
    assert "<strong>Images</strong>" in menu and "#questions" not in menu
    assert all(
        item["href"].endswith(f"?v={conf['version']}-F12")
        for item in scan.tags["link"]
        if item["rel"] in ("icon", "apple-touch-icon")
    )
    if key == "photographic-evidence":
        assert (
            "<strong>Images</strong></h1>" in raw
            and '<h2 id="refs-5">References</h2>' in raw
            and 'id="literature"' not in raw
        )
        assert not any(i.startswith("questions") for i in scan.ids)
    if key == "my-hypotheses":
        assert "long-term-surveys.html#evidence-studies" in raw
        assert raw.count('class="eco-graph"') == 2 and raw.count('class="hypothesis-heading"') == 4
        assert "8.1.1</span>" not in raw and "8.2.2</span>" not in raw
        assert "Table 8.1" not in raw and "<table" not in raw
        assert all("Hypothesis " + str(n) + " " in raw for n in range(1, 5))
        assert 'class="phone-outline"' not in raw and "I hypothesise" in raw
    assert "Photographs and figure credits" not in raw
    if key != "contributors":
        assert "Original text © 2025–2026" in raw
    if key == "history-distribution":
        assert "12 adults in Adler and 42 in Sochi" in raw and "southern Ukraine" in raw
    if key == "seasonal-ecology":
        assert "First record of <i>Aedes albopictus</i> in Attica" in raw
    if key == "long-surveys":
        assert "ecological-hypotheses.html#special-patterns" in raw
        peaks = re.findall(r'<span class="peak(?: unreported)?">\(peak: ([^)]+)\)</span>', raw)
        assert len(peaks) == 13 and peaks.count("n.m.") == 7 and peaks[0:2] == ["June", "June"]
        assert peaks[5:8] == ["July", "May, June", "June"]
        assert "not mentioned" in raw
        assert re.findall('data-chart="([^"]+)"', raw) == [
            "eastweeks",
            "belekmonths",
            "atticayears",
        ]
        assert raw.count("<caption><strong>Table S") == 3
    assert 'class="arc a3"' in raw and 'id="archive-sections"' in raw
    if key == "references":
        assert raw.count('class="subindex-list"') == 12
        assert (
            raw.split('id="topic-directory"')[1].split('<h2 id="documents">')[0].count("<a href=")
            == 36
        )
    if key == "contact":
        assert len(scan.tags["form"]) == 1 and scan.tags["form"][0]["data-words"] == "300"
        assert scan.tags["form"][0]["action"].startswith("https://formspree.io/")
    else:
        assert not scan.tags["form"]
    assert 'href="#feedback"' not in raw.split('<nav id="index"')[1].split("</nav>")[0]
    total_tables += len(re.findall(r"<caption><strong>Table ", raw))
    chart_ids += re.findall(r'data-chart="(\w+)"', raw)
    assert len(scan.tags["img"]) == len([a for a in scan.tags["img"] if "src" in a]) + 1
    links[f] = url
assert len(figs) == 49 and len(chart_ids) == 9 and total_tables == 15
assert set(chart_ids) == set(json.loads(read(root / "content/chart-values.json")))
smap = [
    z.text
    for z in ET.parse(folder / "sitemap.xml").iter(
        "{http://www.sitemaps.org/schemas/sitemap/0.9}loc"
    )
]
assert smap == list(links.values())
assert (folder / "robots.txt").exists() == (urlsplit(base).path == "/")
assert "noindex" in read(folder / "404.html")
site = read(folder / "index.html")
assert (
    site.count('fetchpriority="high"') == 1
    and 'loading="eager" fetchpriority="high" decoding="async" data-src="crete-thanks"' in site
)
# The opening is a single, full-frame portrait with the original credit.
opening = site.split('<div class="opening">', 1)[1].split('<h2 id="abstract">', 1)[0]
assert re.findall(r'data-image="([^"]+)"', opening) == ["crete-thanks"]
assert opening.count("<img ") == 1 and 'class="slide-control"' not in opening
def portrait_credit(markup):
    return re.search(r'data-image="crete-thanks" data-legend="([^"]+)"[^>]*>.*?<figcaption>(.*?)</figcaption>', markup, re.S).groups()
credit = portrait_credit(opening)
assert credit == portrait_credit(read(folder / "acknowledgments.html"))
assert "© Daniel Vontz" in credit[1] and "Kleintiergalerie.de" in credit[1]
assert not any("search-index" in f for f in scans["index.html"].files)
assets = folder / "assets"
for source in assets.glob("*.css"):
    for path in re.findall(r"url\(([^)]+)\)", read(source)):
        assert (assets / path).is_file(), path
for file in assets.iterdir():
    if file.name == "cover-preview.jpg":
        continue
    assert file.name.split(".")[-2] == hashlib.sha256(file.read_bytes()).hexdigest()[:12], file
for source in assets.glob("*.js"):
    subprocess.run(["node", "--check", str(source)], check=True)
routes = json.loads(read(next(assets.glob("routes.*.js"))).split("=", 1)[1].split(";\n")[0])
for id, file in routes.items():
    assert id in scans[file].ids
idx = json.loads(read(next(assets.glob("search-index.*.json"))))
assert all(e["id"] in routes for e in idx)
assert len(idx) == len({e["id"] for e in idx}), "Duplicate search destinations"
assert any("Stiles" in e["text"] and "0.06%" in e["text"] for e in idx)
assert not any("formspree.io" in e["text"] for e in idx)
assert len(idx) > 140
offline = root / f"offline/Aedes-cretinus-V{conf['version']}-Solid-LTR.html"
if offline.exists():
    reader = Scan(offline)
    text = read(offline)
    assert len(reader.tags["article"]) == len(scans) and all(
        a[1:] in reader.ids for a in reader.urls if a.startswith("#")
    )
    m = json.loads(re.search(r'<script id="media".*?>(.*?)</script>', text, re.S)[1])
    assert set(m) == figs and "noindex" in text
    for k, item in json.loads(read(root / "images.json")).items():
        assert base64.b64decode(m[k].split(",")[1]) == (root / "images" / item["file"]).read_bytes()
    assert not any(a.get("src") for a in reader.tags["script"])
    for js in re.findall("<script>(.*?)</script>", text, re.S):
        subprocess.run(["node", "--check"], input=js, text=True, check=True)
print(
    "Verified",
    len(scans),
    "static pages,",
    checked,
    "internal links (including navigation),",
    len(routes),
    "destinations,",
    len(idx),
    "search entries.",
)
print(
    "Verified 49 original images, 15 table captions, 9 datasets, 36 subtopics, structured metadata, relative assets and sitemap."
)
print("Proposed base:", base, "| External URLs checked for structure only:", len(external))


# Check both page credits and captions used only by the enlarged image viewer.
def check_credits(text):
    assert "personal archive" not in text.lower()
    assert "A third colour version" not in text
    assert "https://creativecommons.org/licenses/by-nc/4.0/" in text
    assert text.count("Pablo Tapia Ossa") >= 7
    for image in ("leaf", "leaf2"):
        tags = re.findall(r'<button [^>]*data-image="' + image + '"[^>]*>', text)
        assert tags and all("Pablo Tapia Ossa" in tag and "CC BY-NC 4.0" in tag for tag in tags)
    for name in ("colour-credits", "fig-5-2", "fig-2-1"):
        fragment = text.split('id="' + name + '"', 1)[1].split(
            "</figure>" if name != "colour-credits" else "</p>", 1
        )[0]
        assert (
            "Pablo Tapia Ossa" in fragment and "creativecommons.org/licenses/by-nc/4.0/" in fragment
        )


check_credits("".join(read(file) for file in (root / "docs").glob("*.html")))
if offline.exists():
    check_credits(read(offline))
print(
    "Checked the photographer, licence and enlarged captions in Figures 2.1 and 7.2, the archive and references."
)


# Counter 08 must never leak to the portable reader or a recovery page.
counters = list(assets.glob("visits-08.*.js"))
expected = (os.getenv("COUNTER_URL") or conf.get("counter_url", "")).strip().rstrip("/")
assert len(counters) == int(bool(expected))
for name in scans:
    references = [url for url in scans[name].files if url.startswith("assets/visits-08.")]
    assert references == [f"assets/{path.name}" for path in counters]
if counters:
    code = read(counters[0])
    assert expected in code and "__COUNTER_" not in code
    assert "1,248" not in code and "HISTORY_PASSWORD" not in code
if offline.exists():
    assert "__acVisits08" not in read(offline)
assert "visits-08." not in read(folder / "404.html")
print("Checked counter placement hooks and separation of online and offline editions.")
