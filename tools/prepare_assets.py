"""One-time, local responsive image encoding. Originals are never overwritten.
Requires ImageMagick 7 only if a source changes. The resulting derivatives
are committed with the source so normal rebuilds use Python alone.
"""
from pathlib import Path
import base64, json, hashlib, subprocess as sp, re, os, shutil
root=Path(__file__).resolve().parents[1]
def sha(data): return hashlib.sha256(data).hexdigest()
cache=root/'responsive';cache.mkdir(exist_ok=True)
manifest=cache/'renditions.json'
info=json.loads(manifest.read_text()) if manifest.exists() else {}
assets=json.loads((root/'images.json').read_text())
for key,entry in assets.items():
 src=root/'images'/entry['file']
 digest=sha(src.read_bytes())
 if info.get(key,{}).get('source')==digest and all((cache/x[1]).exists() for x in info[key]['variants']):continue
 def mag(*args):
  return sp.check_output(['magick','-limit','thread','2',str(src),*args],text=True)
 w,h=map(int,mag('-format','%w %h','info:').split())
 files=[]
 for size in (144,480,800,1200):
  if size >= w or (size!=144 and w<size*1.10): continue
  fn=f'{key}-{size}.webp'
  mag('-resize',str(size)+'x','-strip','-quality',str(80 if size==144 else 88),str(cache/fn))
  if (cache/fn).stat().st_size>=src.stat().st_size:
   (cache/fn).unlink(); continue
  files.append([size,fn])
 if key=='cover':
  mag('-strip','-quality','94',str(cache/'cover-preview.jpg'))
 info[key]=dict(source=digest,width=w,height=h,variants=files)
 manifest.write_text(json.dumps(info,indent=2)+'\n')
print(len(assets),'unchanged originals,',sum(len(e['variants']) for e in info.values()),'web sizes')
