"""Release safeguards specific to this book. Run after build.py, without -O."""

import html
import json
import os
import re
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://chrisanthosss.github.io/aedes-cretinus/"
GOOGLE = "6fslnq3X3tmiqSH2RJz-Kr_5F5KucXUKGgGksCnNjj4"
DOCS = ROOT / "docs"


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


def require(ok, message):
    if not ok:
        raise SystemExit(message)


def check_files(settings):
    # The upload action can dereference links. Refuse them before packaging.
    require(not DOCS.is_symlink(), "docs must be a real directory")
    actual = set()
    for path in DOCS.rglob("*"):
        require(not path.is_symlink(), f"Unexpected link in docs: {path}")
        if path.is_file():
            actual.add(path.relative_to(DOCS).as_posix())
    expected = set(json.loads(read("generated-files.json")))
    require(actual == expected, f"Unexpected or missing Pages files: {sorted(actual ^ expected)}")
    allowed = {r[1] for r in settings["chapters"]} | {
        "404.html", "sitemap.xml", ".nojekyll", "apple-touch-icon.png", "F12-16.png",
        "F12-32.png", "favicon.ico", "favicon.svg", "favicon.png", "assets/cover-preview.jpg"
    }
    for key in actual - allowed:
        require(re.fullmatch(r"assets/[\w.-]+\.[a-f0-9]{12}\.(?:js|json|css|woff|webp|png|jpe?g|svg|pdf)", key),
                f"Unapproved file type or path: {key}")
        if key.endswith(".pdf"):
            require(key.startswith("assets/paper-Giatropoulos-et-al-2025."), "Unexpected PDF")
    for pattern in ("counter", "checks", "tables", "print", "previous-notes",
                    "Counter-08-Setup.html", "START-HERE.md", "Aedes-cretinus-V*", "*.zip",
                    ".env", ".dev.vars", "*.sqlite*", "*.sql", "*.key", "*.pem"):
        require(not list(ROOT.glob(pattern)), f"Keep private files outside the repository: {pattern}")
    for path in (ROOT / "branding").iterdir():
        require(path.name in allowed and path.read_bytes() == (DOCS / path.name).read_bytes(),
                f"Unrecognised or changed branding output: {path.name}")


def check_book(config):
    version = config["version"]
    require(f"**{version} Solid · Long-Term Release**" in read("README.md"), "README edition mismatch")
    require(config["base_url"] == SITE, "Check the project URL in site.json")
    require((os.getenv("PAGES_BASE_URL") or SITE).rstrip("/") + "/" == SITE, "Unexpected Pages URL")
    require(config.get("google_verification") == GOOGLE, "Restore Google verification in site.json")
    require(not config.get("counter_url"), "Keep the endpoint in the COUNTER_URL repository variable")
    offline = read(f"offline/Aedes-cretinus-V{version}-Solid-LTR.html")
    require(f'data-version="{version}"' in offline and "__acVisits08" not in offline, "Offline edition mismatch")
    commit = os.getenv("PAGES_COMMIT")
    for _, filename, title, description in config["chapters"]:
        page = read(DOCS / filename)
        require(title.strip() and description.strip(), f"Empty search metadata in {filename}")
        require(f'data-version="{version}"' in page, f"Wrong version in {filename}")
        if commit:
            require(f'<meta name="book-commit" content="{commit}">' in page, f"Missing revision in {filename}")
        tokens = re.findall(r'<meta name="google-site-verification" content="([^"]*)"', page)
        require(tokens == ([GOOGLE] if filename == "index.html" else []), f"Invalid Google tag in {filename}")
    error = read(DOCS / "404.html")
    for link in (SITE, SITE + "references.html#subject-index"):
        require(f'href="{link}"' in error, "404 recovery link missing")
    routes = json.loads(read(next((DOCS / "assets").glob("routes.*.js"))).split("=", 1)[1].split(";\n")[0])
    old = json.loads(read("tests/bookmarks-8.2.json"))
    for page, anchors in old.items():
        for anchor in anchors:
            require(routes.get(anchor) == page, f"Bookmark changed: {page}#{anchor}")
    print("Release version, Google verification, legacy bookmarks, recovery links and Pages files passed.")


def check_media():
    originals = json.loads(read("images.json"))
    sizes = json.loads(read("responsive/renditions.json"))
    require(sizes.keys() == originals.keys(), "Images and renditions disagree")
    names = {x["file"] for x in originals.values()}
    require(names == {p.name for p in (ROOT / "images").iterdir()}, "Check unused or missing originals")
    derived = {"cover-preview.jpg", "renditions.json"}
    for key, meta in sizes.items():
        widths = []
        for width, filename in meta["variants"]:
            require(filename == f"{key}-{width}.webp" and 0 < width < meta["width"], f"Check sizes of {key}")
            widths.append(width)
            derived.add(filename)
        require(widths == sorted(set(widths)), f"Invalid srcset: {key}")
    require(derived == {p.name for p in (ROOT / "responsive").iterdir()}, "Check unused or missing renditions")
    print(f"Checked the manifests for {len(names)} originals and {len(derived)-2} responsive files.")


def table_rows():
    # The source has three simple, non-nested tables. Preserve space around line breaks.
    tables = re.findall(r"<tbody[^>]*>(.*?)</tbody>", read("content/long-surveys.html"), re.S)
    def clean(cell):
        text = re.sub(r"<[^>]*>", " ", cell)
        return " ".join(html.unescape(text).split())
    return [[[clean(cell) for cell in re.findall(r"<t[dh]\b[^>]*>(.*?)</t[dh]>", row, re.S)]
             for row in re.findall(r"<tr\b[^>]*>(.*?)</tr>", body, re.S)] for body in tables]


def pct(n, d, places=2):
    return str((Decimal(100) * n / d).quantize(Decimal(1).scaleb(-places), rounding=ROUND_HALF_UP)) + "%"


def check_data():
    s1, s2, s3 = table_rows()
    require([len(t) for t in (s1, s2, s3)] == [13, 9, 4], "S1–S3 row counts changed")
    charts = json.loads(read("content/chart-values.json"))
    for key, data in charts.items():
        require(len(data["units"]) == len(data["modes"]) == len(data.get("values", data.get("ranges"))),
                f"Chart units or series missing: {key}")
        for values in data.get("values", data.get("ranges")):
            require(len(values) == len(data["labels"]), f"Chart labels disagree: {key}")
    for i, (n, d) in enumerate([(489,4542), (484,4529), (34,6500), (5372,9728), (193,27591),
                               (193,4078), (65,3868), (310,4070), (12,69), (18,7992)]):
        require(s1[i][4] == f"{pct(n,d)} {n:,} / {d:,}", f"Review Table S1, record {i+1}")
    require(charts["egg"]["units"] == [" μm", " μm", " μm", ""] and
            charts["winter"]["units"] == [" d"] * 3 and
            charts["eastweeks"]["units"] == ["%", "%"] and
            charts["season"]["units"] == ["%", ""], "Check length, count, day and percentage units")
    require(charts["eastweeks"]["values"] == [[20,20,40], [30,20,40]], "Check thesis and mixed series")
    require(charts["season"]["totals"][2] == 3868 and sum([charts["season"]["other"][2],
            charts["season"]["values"][1][2]]) == 3858, "Preserve the documented East 2011 discrepancy")
    month = charts["belekmonths"]
    adults, shares = month["values"]
    require(month["units"] == ["", "%"] and len(adults) == len(month["totals"]) == 8,
            "Check S2 units and month count")
    for i, (n, d) in enumerate(zip(adults, month["totals"])):
        label = month["labels"][i] + (" (peak)" if n == max(adults) else "")
        expected = [label, f"{n:,}", f"{d-n:,}", f"{d:,}", pct(n,d,1), pct(n,sum(adults),1)]
        require(s2[i] == expected and f"{shares[i]:.1f}%" == expected[4], f"Table S2 vs chart: {label}")
    require((sum(adults), sum(month["totals"])) == (484,4529) and
            s2[-1] == ["Total","484","4,045","4,529",pct(484,4529),"100%"], "Check S2 totals")
    annual = charts["atticayears"]
    eggs, rates = annual["values"]
    require(annual["units"] == ["", "%"] and len(eggs) == len(annual["positive"]) ==
            len(annual["totals"]) == len(annual["intervals"]) == 3, "Check S3 units and years")
    for i, (count, n, d) in enumerate(zip(eggs, annual["positive"], annual["totals"])):
        expected = [annual["labels"][i], *annual["intervals"][i], f"{count:,}", f"{n:,}", f"{d:,}", pct(n,d)]
        require(s3[i] == expected and f"{rates[i]:.2f}%" == expected[-1], f"Table S3 vs chart: {i+2000}")
    require((sum(eggs),sum(annual["positive"]),sum(annual["totals"])) == (289607,5372,9728)
            and s3[-1] == ["Total","—","—","289,607","5,372","9,728",pct(5372,9728)], "Check S3 totals")
    print("Survey shares, counts, denominators, intervals, totals and chart dimensions passed.")


if __name__ == "__main__":
    settings = json.loads(read("site.json"))
    check_files(settings)
    check_book(settings)
    check_media()
    check_data()
