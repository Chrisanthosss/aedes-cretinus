"""Generate crawlable GitHub Pages and a self-contained offline reader.
Python 3.10+ standard library only. Keep the content/*.html fragments as the source.
"""

import argparse, base64, gzip, hashlib, html, json, os, re, shutil, tempfile
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
from xml.sax.saxutils import escape as xml

ROOT = Path(__file__).resolve().parent


def read(file):
    return (ROOT / file).read_text(encoding="utf-8")


def save(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8", newline="\n")


def compact(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("<", r"\u003c")


def attr(value):
    return html.escape(str(value), quote=True)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def data_url(src, prefix):
    return prefix + "," + base64.b64encode((ROOT / src).read_bytes()).decode("ascii")


def once(text, old, new):
    if text.count(old) != 1:
        raise ValueError(f"Expected exactly one occurrence of {old[:70]}")
    return text.replace(old, new)


def plain(text):
    return " ".join(html.unescape(re.sub(r"<[^>]*>", " ", text)).split())


def page_map(chapters):
    mapping = {}
    for key, body in chapters.items():
        for anchor in re.findall(r'\sid="([^"]+)"', body):
            if anchor in mapping:
                raise ValueError(f"Duplicate article id {anchor}")
            mapping[anchor] = key
    return mapping


def index_entries(chapters):
    """Section-level search, with direct destinations for bibliography and year rows."""
    records = []
    pattern = r'<h[123]\b[^>]*>.*?</h[123]>|<tr\b[^>]*\sid="record-[^"]+"[^>]*>.*?</tr>|<p\b(?=[^>]*class="ref\b)(?=[^>]* id=")[^>]*>.*?</p>'
    for key, body in chapters.items():
        # Welcome lists the eight chapters. Their linked titles are not
        # additional sections of Welcome and must not outrank the chapters.
        if key == "preface":
            body = re.sub(r'<section class="list">.*?</section>', "", body, flags=re.S)
        parts = list(re.finditer(pattern, body, re.S))
        for i, m in enumerate(parts):
            line = m[0]
            tag = line.split(">")[0]
            aid = re.search(r'\bid="([^"]+)"', tag)
            sid = aid[1] if aid else key
            heading = plain(line)
            text = body[m.end() : parts[i + 1].start() if i + 1 < len(parts) else len(body)]
            text = re.sub(
                r"<(?:form|footer|script)\b.*?</(?:form|footer|script)>", "", text, flags=re.S
            )
            if line.startswith("<p"):
                text = line + " " + text
                heading = "References · " + heading[:65].split("(")[0].strip()
            elif line.startswith("<tr"):
                cells = re.findall(r"<t[hd].*?>(.*?)</t[hd]>", line, re.S)
                heading = " · ".join(map(plain, cells[:2]))
                text = plain(line) + " " + text
            records.append(dict(id=sid, heading=heading, text=plain(text)))
    return records


def canonical_url(base, page):
    """Use the same address for links, metadata and the sitemap."""
    key, filename, _, _ = page
    return base if key == "preface" else base + filename


def structured_data(config, base, current, page, pages, cover):
    """Describe the ebook, its eight chapters and its supporting resources."""
    key, _, title, description = page
    canonical = canonical_url(base, page)
    book = {"@type": "Book", "@id": base + "#book", "name": config["book"], "url": base}
    author = {
        "@type": "Person",
        "@id": base + "contact.html#author",
        "name": config["author"],
        "url": base + "contact.html",
    }
    details = {"inLanguage": "en", "description": description, "author": author}
    if key == "preface":
        chapters = [
            {
                "@type": "Chapter",
                "@id": canonical_url(base, row) + "#section",
                "name": plain(TITLES[row[0]]),
                "url": canonical_url(base, row),
                "position": position,
            }
            for position, row in enumerate(pages[1:9], start=1)
        ]
        graph = [
            {
                **book,
                **details,
                "bookFormat": "https://schema.org/EBook",
                "bookEdition": config["version"],
                "image": cover,
                "hasPart": chapters,
            }
        ]
        # A GitHub project path is a subdirectory. A site name applies only at the root.
        if urlsplit(base).path == "/":
            graph.append(
                {
                    "@type": "WebSite",
                    "@id": base + "#website",
                    "name": config["book"],
                    "url": base,
                    "inLanguage": "en",
                }
            )
    else:
        section = {
            **details,
            "@type": "Chapter" if 1 <= current <= 8 else "WebPage",
            "@id": canonical + "#section",
            "name": plain(TITLES[key]),
            "headline": title,
            "url": canonical,
            "isPartOf": book,
        }
        if section["@type"] == "Chapter":
            section["position"] = current
        trail = {
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": book["name"], "item": base},
                {"@type": "ListItem", "position": 2, "name": section["name"], "item": canonical},
            ],
        }
        graph = [section, trail]
    return {"@context": "https://schema.org", "@graph": graph}


def metadata(config, base, current, page, pages):
    """Render search and sharing metadata from the same editorial title and summary."""
    key, _, title, description = page
    canonical = canonical_url(base, page)
    cover = base + "assets/cover-preview.jpg"
    credit = "Aedes cretinus resting on wood. Photograph © Marios Philippou, JSHU."
    graph = structured_data(config, base, current, page, pages, cover)
    fields = {
        "theme-color": "#122d50",
        "description": description,
        "robots": "index,follow,max-image-preview:large",
        "twitter:card": "summary_large_image",
        "twitter:title": title,
        "twitter:description": description,
        "twitter:image": cover,
        "twitter:image:alt": credit,
    }
    revision = os.getenv("PAGES_COMMIT", "")
    if revision:
        if not re.fullmatch("[0-9a-f]{40}", revision):
            raise ValueError("PAGES_COMMIT must be a full Git commit SHA")
        fields["book-commit"] = revision
    if key == "preface" and config.get("google_verification"):
        fields["google-site-verification"] = config["google_verification"]
    og = {
        "type": "book" if key == "preface" else "article",
        "site_name": config["book"],
        "title": title,
        "description": description,
        "url": canonical,
        "locale": "en_GB",
        "image": cover,
        "image:type": "image/jpeg",
        "image:width": "960",
        "image:height": "720",
        "image:alt": credit,
    }
    version = attr(config["version"])
    tags = [
        f"<title>{attr(title)}</title>",
        f'<link rel="canonical" href="{attr(canonical)}">',
        f'<link rel="icon" href="favicon.ico?v={version}-F12" sizes="16x16 32x32 48x48" type="image/x-icon">',
        f'<link rel="icon" href="favicon.png?v={version}-F12" sizes="96x96" type="image/png">',
        f'<link rel="icon" href="favicon.svg?v={version}-F12" sizes="any" type="image/svg+xml">',
        f'<link rel="apple-touch-icon" href="apple-touch-icon.png?v={version}-F12">',
    ]
    tags.extend(f'<meta name="{name}" content="{attr(value)}">' for name, value in fields.items())
    tags.extend(
        f'<meta property="og:{name}" content="{attr(value)}">' for name, value in og.items()
    )
    tags.append('<script type="application/ld+json">' + compact(graph) + "</script>")
    return "\n".join(tags)


def sitemap(base, pages, chapters, assets):
    """List each public page and the full-size illustrations embedded in its text."""
    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'
        ' xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ]
    # Omit the acknowledgments photograph and facsimiles of thesis pages.
    excluded = {"crete-thanks", "G144", "G147", "K315"}
    pattern = re.compile(r'<(?:img|image)\b[^>]*?\bdata-src="([\w-]+)"')
    for page in pages:
        body = chapters[page[0]]
        lines.append("  <url>")
        lines.append(f"    <loc>{xml(canonical_url(base, page))}</loc>")
        # The same image often occurs in a slide, a thumbnail and a magnified view.
        for key in dict.fromkeys(pattern.findall(body)):
            if key in excluded or key not in assets:
                continue
            url = xml(base + assets[key])
            lines.append(f"    <image:image><image:loc>{url}</image:loc></image:image>")
        lines.append("  </url>")
    lines.append("</urlset>")
    return "\n".join(lines) + "\n"


def mark_links(markup, chapter, mapping, paths):
    def link(m):
        anchor = m[1]
        if anchor == "book-main":
            return m[0]
        if anchor not in mapping:
            raise ValueError(f"Broken anchor {anchor}")
        dest = mapping[anchor]
        if dest == chapter:
            return m[0]
        file = "./" if dest == "preface" else paths[dest]
        if dest == anchor:
            return 'href="' + file + '" data-anchor="' + attr(anchor) + '"'
        return 'href="' + file + "#" + attr(anchor) + '"'

    return re.sub(r'href="#([^"]+)"', link, markup)


def encode_photos(markup, key, assets, variants):
    """Responsive displays, small thumbnails, full originals in the lightbox."""

    def img(m):
        tag = m[0]
        k = m[1]
        item = variants[k]
        path = assets[k]
        if tag.startswith("<image "):
            return tag.replace("data-src=", f'href="{path}" data-src=', 1)
        thumb = 'alt=""' in tag
        primary = key == "preface" and 'loading="eager"' in tag and not thumb
        options = item["variants"]
        if thumb:
            path = options[0][1] if options else path
            responsive = ""
        else:
            sizes = "(max-width: 800px) 94vw, 740px"
            if primary:
                sizes = "min(100vw, 320px)"
            elif key == "archive":
                sizes = "(max-width: 580px) 92vw, 366px"
            candidates = [(w, p) for w, p in options if w >= 300]
            candidates.append((item["width"], path))
            paths = ", ".join(f"{url} {width}w" for width, url in candidates)
            responsive = f' srcset="{paths}" sizes="{sizes}"' if len(candidates) > 1 else ""
            path = next((url for width, url in candidates if width >= 720), candidates[-1][1])
        tag = re.sub(r' (?:loading|fetchpriority|decoding|src|srcset|sizes)="[^"]*"', "", tag)
        loading = (
            'loading="eager" fetchpriority="high"'
            if primary
            else 'loading="lazy"' + (' fetchpriority="low"' if thumb else "")
        )
        return tag.replace(
            "data-src=", f'src="{path}"{responsive} {loading} decoding="async" data-src=', 1
        )

    return re.sub(r'<(?:img|image)\b[^>]*?data-src="([\w-]+)"[^>]*>', img, markup)


class ArchiveLabels(HTMLParser):
    """Reuse the archive captions without fetching unrelated images on page load."""

    def __init__(self, source):
        super().__init__()
        self.entries = {}
        self.current = None
        self.feed(source)
        self.close()

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "button" and "data-image" in values:
            self.current = values["data-image"]
            self.entries[self.current] = [values["data-legend"], values.get("data-alt", "")]
        elif tag == "img" and self.current:
            self.entries[self.current][1] = values.get("alt", "")

    def handle_endtag(self, tag):
        if tag == "button":
            self.current = None

    def template_for(self, body):
        keys = re.findall(r'data-image="([^"]+)"', body)
        if len(keys) != 1 or keys[0] not in self.entries:
            return ""
        entries = "".join(
            f'<figure><button class="view" type="button" data-image="{attr(key)}" '
            f'data-legend="{attr(legend)}" data-alt="{attr(alt)}"></button></figure>'
            for key, (legend, alt) in self.entries.items()
        )
        return '<template id="related-photos">' + entries + "</template>"


def fallback_table(data):
    headers = "".join('<th scope="col">' + attr(x) + "</th>" for x in data["modes"])
    rows = ""
    for i, name in enumerate(data["labels"]):
        cells = []
        for j, unit in enumerate(data["units"]):
            if "values" in data:
                v = str(data["values"][j][i])
            else:
                v = " to ".join(map(str, data["ranges"][j][i]))
            cells.append("<td>" + attr(v + (" " if unit == "days" else "") + unit) + "</td>")
        rows += '<tr><th scope="row">' + attr(name) + "</th>" + "".join(cells) + "</tr>"
    return (
        '<noscript><div class="scroll"><table><thead><tr><th scope="col">Group</th>'
        + headers
        + "</tr></thead><tbody>"
        + rows
        + "</tbody></table></div></noscript>"
    )


def nojs_charts(markup, charts):
    def render(m):
        return m[1] + fallback_table(charts[m[2]]) + "</figure>"

    return re.sub(
        r'(<figure class="chart" data-chart="([^"]+)"[^>]*>.*?)(?:</figure>)',
        render,
        markup,
        flags=re.S,
    )


def shell_for(template, chapters, keys):
    def insert(m):
        path = m[1]
        id = Path(path).stem
        if id == "navigation":
            return read(path)
        if path.startswith("content/") and id in chapters:
            return chapters[id] if id in keys else ""
        return read(path)

    return re.sub(r"@@FILE\(([^)]+)\)@@", insert, template)


def navbar(markup, key, keys):
    if key in keys[1:9]:
        group = keys.index(key)
        markup = once(markup, f'id="group-{group}" hidden="hidden"', f'id="group-{group}"')
    if key == "archive":
        markup = once(markup, 'id="archive-sections" hidden', 'id="archive-sections"')
        markup = once(
            markup,
            'aria-controls="archive-sections" aria-expanded="false"',
            'aria-controls="archive-sections" aria-expanded="true"',
        )
    return markup


def check_base(s):
    url = urlsplit(s)
    if (
        url.scheme != "https"
        or not url.netloc
        or url.query
        or url.fragment
        or not re.fullmatch(r"https://[a-zA-Z0-9._~-]+(?:/[a-zA-Z0-9._~/-]*)?", s)
    ):
        raise SystemExit("Expected an HTTPS Pages URL with no query or fragment.")
    return s.rstrip("/") + "/"


def hashed(folder, name, data):
    if isinstance(data, str):
        data = data.encode("utf-8")
    fn = Path(name)
    rel = f"assets/{fn.stem}.{digest(data)[:12]}{fn.suffix}"
    (folder / rel).write_bytes(data)
    return rel


def visits_asset(folder, config):
    """Include the optional visits service in the hosted edition only."""
    address = (os.environ.get("COUNTER_URL") or config.get("counter_url", "")).strip().rstrip("/")
    if not address:
        return None
    if not re.fullmatch(
        r"https://[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.workers\.dev",
        address,
    ):
        raise SystemExit("Set COUNTER_URL to the HTTPS workers.dev address without a path.")
    client = read("visitor-counter/client.js")
    for marker, value in {
        "__COUNTER_ORIGIN__": address,
        "__COUNTER_STYLE__": read("visitor-counter/counter.css"),
        "__COUNTER_BADGE__": read("visitor-counter/badge.html").strip(),
    }.items():
        client = once(client, marker, json.dumps(value, ensure_ascii=False))
    return hashed(folder, "visits-08.js", client)


def prep_images(folder):
    manifest = json.loads(read("images.json"))
    sizes = json.loads(read("responsive/renditions.json"))
    assets = {}
    inline = {}
    for key, record in manifest.items():
        source = ROOT / "images" / record["file"]
        raw = source.read_bytes()
        assets[key] = hashed(folder, source.name, raw)
        inline[key] = data_url(source, record["prefix"])
        info = sizes[key]
        if info["source"] != digest(raw):
            raise ValueError(f"Run tools/prepare_assets.py after changing {source.name}")
        info["variants"] = [
            (w, hashed(folder, name, (ROOT / "responsive" / name).read_bytes()))
            for w, name in info["variants"]
        ]
    shutil.copyfile(ROOT / "responsive/cover-preview.jpg", folder / "assets/cover-preview.jpg")
    for filename in ("F12-16.png", "F12-32.png", "apple-touch-icon.png",
                     "favicon.ico", "favicon.png", "favicon.svg"):
        icon = ROOT / "branding" / filename
        shutil.copyfile(icon, folder / icon.name)
    return assets, inline, sizes


def css_styles(folder):
    css = "\n".join(read("styles/" + name + ".css") for name in ("book", "release", "reader"))
    local = css
    fonts = {}
    for font in sorted((ROOT / "fonts").glob("*.woff")):
        rel = hashed(folder, font.name, font.read_bytes())
        fonts[font.name] = rel
        local = local.replace("../fonts/" + font.name, data_url(font, "data:font/woff;base64"))
        css = css.replace("../fonts/" + font.name, Path(rel).name)
    # The original typeface licenses remain intact.
    css = re.sub(r"/\*(?! Copyright).*?\*/", "", css, flags=re.S)
    css = "\n".join(line.strip() for line in css.splitlines() if line.strip())
    return local, hashed(folder, "book.css", css), fonts


def article_assets(folder=None):
    """Check all facsimiles. Embed data offline, or fingerprint the assets for the site."""
    source = json.loads(read("publication/source.json"))

    def publish(record, mime):
        path = ROOT / "publication" / record["file"]
        raw = path.read_bytes()
        if digest(raw) != record["sha256"]:
            raise ValueError(f"Article asset changed: {path.name}")
        if folder is not None:
            return hashed(folder, "paper-" + path.name, raw)
        return "data:" + mime + ";base64," + base64.b64encode(raw).decode("ascii")

    pages = []
    for page in source["pages"]:
        item = {"url": publish(page["image"], "image/webp"), "label": page["label"]}
        vector = page["vector"]
        if folder is not None:
            item["vector"] = publish(vector, "image/svg+xml")
        else:
            # Inflate only the open page. The bitmap remains a fallback on older browsers.
            raw = (ROOT / "publication" / vector["file"]).read_bytes()
            if digest(raw) != vector["sha256"]:
                raise ValueError(f"Article vector changed: {vector['file']}")
            item["compressed"] = base64.b64encode(gzip.compress(raw, 6, mtime=0)).decode("ascii")
        pages.append(item)
    data = compact({"pdf": publish(source["pdf"], "application/pdf"), "pages": pages})
    return '<script id="paper-assets" type="application/json">' + data + "</script>"


def offline(template, chapters, localcss, inline, config):
    shell = shell_for(template, chapters, set(chapters))
    shell = re.sub(
        r"<style>.*?</style>",
        lambda m: "<style>" + localcss + "</style>",
        shell,
        count=1,
        flags=re.S,
    )
    shell = once(shell, "@@MEDIA@@", compact(inline))
    shell = once(shell, "@@ARTICLE@@", article_assets())
    badge = data_url("branding/favicon.png", "data:image/png;base64")
    small = data_url("branding/F12-16.png", "data:image/png;base64")
    medium = data_url("branding/F12-32.png", "data:image/png;base64")
    touch = data_url("branding/apple-touch-icon.png", "data:image/png;base64")
    shell = shell.replace(
        "</head>",
        f'<meta name="robots" content="noindex"><link rel="icon" href="{badge}" type="image/png" sizes="96x96"><link rel="icon" href="{medium}" type="image/png" sizes="32x32"><link rel="icon" href="{small}" type="image/png" sizes="16x16"><link rel="apple-touch-icon" href="{touch}" sizes="180x180"></head>',
    )
    return shell


def error_page(base, files, version):
    return f"""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Page not found | Aedes cretinus in Greece</title>
<link rel="icon" href="{base}favicon.ico?v={version}-F12" sizes="16x16 32x32 48x48" type="image/x-icon">
<link rel="icon" href="{base}favicon.png?v={version}-F12" sizes="96x96" type="image/png">
<link rel="icon" href="{base}favicon.svg?v={version}-F12" sizes="any" type="image/svg+xml">
<link rel="apple-touch-icon" href="{base}apple-touch-icon.png?v={version}-F12"><meta name="robots" content="noindex">
<style>body{{max-width:39rem;margin:14vh auto;padding:1.6rem;color:#171c22;font:18px/1.6 system-ui}}h1{{font:normal 2.2rem Georgia}}a{{color:#184790}}</style>
<p><i>Aedes cretinus</i> in Greece</p><h1>Page not found</h1>
<p>Find the section you need in the <a href="{base}{files['references']}#subject-index">subject index</a> or return to the <a href="{base}">book cover</a>.</p></html>"""


TITLES = {}


def generate(folder, base, config):
    pages = config["chapters"]
    files = {r[0]: r[1] for r in pages}
    keys = list(files)
    if len(set(files.values())) != len(pages) or any(
        not re.fullmatch("[a-z0-9-]+[.]html", name) for name in files.values()
    ):
        raise ValueError("Each page needs a distinct, lowercase HTML filename")
    chapters = {k: read("content/" + k + ".html") for k in keys}
    owners = page_map(chapters)
    for k, v in chapters.items():
        TITLES[k] = re.search(r"<h1>(.*?)</h1>", v, re.S)[1]
    (folder / "assets").mkdir(parents=True, exist_ok=True)
    assets, inline, sizes = prep_images(folder)
    localcss, css, fonts = css_styles(folder)
    if not re.fullmatch(r"[0-9]+(?:[.][0-9]+){1,2}", config["version"]):
        raise ValueError("Invalid book version in site.json")
    template = once(read("layout.html"), "@@VERSION@@", config["version"])
    if re.findall(r"@@FILE\(content/([^.)]+)\.html\)@@", template)[1:] != keys:
        raise ValueError("Page order must match layout.html")
    standalone = offline(template, chapters, localcss, inline, config)
    routes = {k: files[owner] for k, owner in owners.items()}
    search = hashed(folder, "search-index.json", compact(index_entries(chapters)))
    settings = hashed(
        folder,
        "routes.js",
        "window.bookRoutes="
        + compact(routes)
        + ";\nwindow.bookIndexURL="
        + compact(search)
        + ";\n",
    )
    bundle = hashed(
        folder,
        "reader.js",
        "\n;\n".join(
            read("scripts/" + n + ".js")
            for n in ("navigation", "search", "zoom", "photographs", "periods", "initialise")
        ),
    )
    charts = hashed(folder, "charts.js", read("scripts/charts.js"))
    feedback = hashed(folder, "feedback.js", read("scripts/feedback.js"))
    nums = json.loads(read("content/chart-values.json"))
    visits = visits_asset(folder, config)
    archive_labels = ArchiveLabels(chapters["archive"])
    # Build online pages directly from the manuscript. Each works without client-side routing.
    template = template[: template.index('<script id="media"')]
    template = re.sub(r'<meta name="description".*?</style>', "@@HEAD@@", template, flags=re.S)
    for n, page in enumerate(pages):
        k, file, _, _ = page
        body = shell_for(template, chapters, {k})
        body = navbar(body, k, keys)
        body = body.replace(
            f'<article id="{k}" tabindex="-1" hidden>', f'<article id="{k}" tabindex="-1">'
        )
        if k == "my-hypotheses" or not re.search(r"<h2\b|<h3\b[^>]*\bid=", chapters[k]):
            body = once(body, '<aside class="margin">', '<aside class="margin" hidden>')
        body = mark_links(body, k, owners, files)
        body = encode_photos(body, k, assets, sizes)
        body = nojs_charts(body, nums)
        # Keep names and contact details visible, excluding boilerplate from result descriptions.
        for marker in (
            '<div class="booktop"',
            '<div class="author"',
            '<div class="rights35"',
            '<div class="slide-control"',
        ):
            body = body.replace(marker, marker.replace("<div ", "<div data-nosnippet ", 1))
        if k == "contact":
            body = body.replace('<p class="bio">', '<div data-nosnippet><p class="bio">').replace(
                '<h2 id="feedback">', '</div><h2 id="feedback">'
            )
            body = body.replace(
                '<form id="feedback-form"', '<div data-nosnippet><form id="feedback-form"'
            ).replace("</form>", "</form></div>")
        head = metadata(config, base, n, page, pages) + "\n"
        head += f'<link rel="stylesheet" href="{css}">\n'
        for face in ["lora-400.woff", "lato-400.woff"]:
            head += f'<link rel="preload" href="{fonts[face]}" as="font" type="font/woff" crossorigin>\n'
        head += """<noscript><style>
          #sidebar-toggle,#menu,.slide-control,.thumbs,.annotation-switch,.phone-outline,.margin{display:none!important}
          @media screen and (min-width:1101px) {
            .shell main{grid-column:2 / -1;margin-inline:0}
            .shell main article{max-width:836px;margin-inline:0 auto}
          }
          main article .slides .slide[hidden]{display:block!important}
          main article .slides{display:block;height:auto;overflow:visible}
          main .view{cursor:default}
          @media(max-width:800px){header{display:none!important}aside.book{display:block!important;position:static;width:auto;max-height:none;height:auto;padding:0 6px}aside.book #index{max-height:12rem;overflow:auto}}
        </style></noscript>"""
        body = once(body, "@@HEAD@@", head)
        # A single gallery figure may also open the archive. Keep the thank-you photo separate.
        body += archive_labels.template_for(body)
        # Only viewer originals used in this page are referenced by the script.
        used = set(re.findall(r'data-(?:image|src)="([\w-]+)"', body))
        body += (
            '<script id="media" type="application/json">'
            + compact({i: assets[i] for i in sorted(used)})
            + "</script>\n"
        )
        srcs = [settings, bundle]
        if k == "winter-survival":
            body += article_assets(folder)
            srcs.append(hashed(folder, "publication.js", read("scripts/publication.js")))
        chart_ids = re.findall('data-chart="([^"]+)"', body)
        if chart_ids:
            body += (
                '<script id="numbers" type="application/json">'
                + compact({i: nums[i] for i in chart_ids})
                + "</script>\n"
            )
            srcs.append(charts)
        if k == "contact":
            srcs.append(feedback)
        if visits:
            srcs.append(visits)
        body += (
            "\n".join(f'<script defer src="{url}"></script>' for url in srcs)
            + "\n</body>\n</html>\n"
        )
        if "@@" in body or "base64," in body:
            raise ValueError(f"Bad substitution in {file}")
        save(folder / file, body)
    save(folder / "sitemap.xml", sitemap(base, pages, chapters, assets))
    if urlsplit(base).path == "/":
        save(folder / "robots.txt", "User-agent: *\nAllow: /\nSitemap: " + base + "sitemap.xml\n")
    save(folder / "404.html", error_page(base, files, config["version"]))
    save(folder / ".nojekyll", "")
    return standalone


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", help="Public Pages base URL, including any project path")
    parser.add_argument("--web-only", action="store_true", help="Only write web files")
    args = parser.parse_args()
    settings = json.loads(read("site.json"))
    base = check_base(args.base_url or os.environ.get("PAGES_BASE_URL") or settings["base_url"])
    # Build in a temporary directory. Remove only files listed by our previous build.
    dest = ROOT / "docs"
    dest.mkdir(exist_ok=True)
    stamp = ROOT / "generated-files.json"
    with tempfile.TemporaryDirectory(dir=ROOT) as temp:
        staging = Path(temp)
        book = generate(staging, base, settings)
        names = sorted(p.relative_to(staging).as_posix() for p in staging.rglob("*") if p.is_file())
        for name in names:
            (dest / name).parent.mkdir(exist_ok=True, parents=True)
            (staging / name).replace(dest / name)
        for old in (json.loads(stamp.read_text()) if stamp.exists() else []):
            path = (dest / old).resolve()
            if old not in names and path.is_relative_to(dest.resolve()) and path.is_file():
                path.unlink()
        save(stamp, json.dumps(names, indent=2) + "\n")
    if not args.web_only:
        save(ROOT / f"offline/Aedes-cretinus-V{settings['version']}-Solid-LTR.html", book)
    print("Built", len(settings["chapters"]), "pages for", base)
    print("Welcome counter:", "configured" if any(dest.glob("assets/visits-08.*.js")) else "off")
