"""Reproduce the full article as vector pages for magnification. Requires PyMuPDF 1.26.6."""
from pathlib import Path
import hashlib
import json
import fitz

root = Path(__file__).resolve().parents[1] / 'publication'
manifest = root / 'source.json'
info = json.loads(manifest.read_text(encoding="utf-8"))
article = root / info['pdf']['file']
assert hashlib.sha256(article.read_bytes()).hexdigest() == info['pdf']['sha256']
(root / 'vector').mkdir(exist_ok=True)
with fitz.open(article) as pdf:
    assert len(pdf) == len(info['pages'])
    for page, data in zip(pdf, info['pages']):
        name = f"vector/{page.number+1:02}.svg"
        raw = page.get_svg_image(text_as_path=1).encode('utf-8')
        (root / name).write_bytes(raw)
        data["vector"] = {"file":name,"bytes":len(raw),"sha256":hashlib.sha256(raw).hexdigest()}
manifest.write_text(json.dumps(info,ensure_ascii=False,indent=2)+'\n', encoding='utf-8')
