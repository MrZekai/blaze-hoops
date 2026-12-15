"""Build the single-file mobile demo. Python stdlib only. No server at runtime."""
from pathlib import Path
import base64, hashlib, json, os, sys, urllib.request, re
here = Path(__file__).parent.resolve()
r = here.parent
vendor = here/'vendor'
vendor.mkdir(exist_ok=True)
def b64(b):
    return base64.b64encode(b).decode('ascii')
def module(s):
    return 'data:text/javascript;base64,' + b64(s.encode())
def source(p):
    return p.read_text(encoding='utf-8')
def vendorfile(p):
    f = vendor / p.split('/')[-1]
    if not f.exists():
        url = 'https://raw.githubusercontent.com/mrdoob/three.js/r180/'+p
        f.write_bytes(urllib.request.urlopen(url,timeout=60).read())
    return source(f)
def image(n):
    return 'data:image/'+('webp' if n.endswith('webp') else 'jpeg')+';base64,'+b64((here/'art'/n).read_bytes())
imports = {}
for k,n in [('core','build/three.core.min.js'),('three','build/three.module.min.js'),('geometry','examples/jsm/utils/BufferGeometryUtils.js'),('skin','examples/jsm/utils/SkeletonUtils.js'),('loader','examples/jsm/loaders/GLTFLoader.js')]:
    s=vendorfile(n).replace('./three.core.min.js','core').replace('../utils/BufferGeometryUtils.js','geometry')
    imports[k]=module(s)
for n in ('world','physics','net'):
    imports[n]=module(source(r/'g1r'/(n+'.mjs')).replace('./world.mjs','world'))
assets = {'courtside':b64((here/'art/courtside.glb').read_bytes()),'model':b64((r/'assets/P01.glb').read_bytes()),'forge':b64((r/'brooklyn/art/forge.glb').read_bytes())}
for n in sorted((here/'art').glob('*')):
    if n.suffix in ('.jpg','.webp') and not n.name.endswith('_1k.jpg'):
        assets[n.stem]=image(n.name)
for f in here.glob('*.mjs'):
    if f.stem not in ('main','binding'):
        imports[f.stem]=module(source(f))
out = Path(sys.argv[1] if len(sys.argv)>1 else 'Blaze_Hoops_Worlds.html')
out.write_text(source(here/'index.html').replace('@@LICENSE@@',vendorfile('LICENSE')).replace('@@MAP@@',json.dumps({'imports':imports})).replace('@@DATA@@',json.dumps(assets)).replace('@@JS@@',source(here/'main.mjs')),encoding='utf8')
print(out, out.stat().st_size, hashlib.sha256(out.read_bytes()).hexdigest())


