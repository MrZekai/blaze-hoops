"""Emit an ES module folder. No node bundler, server call or global assets."""
import json,re,sys,base64,shutil
from pathlib import Path
src=Path(__file__).parent.resolve()
dest=Path(sys.argv[1]) if len(sys.argv)>1 else Path('blaze-environment')
dest.mkdir(parents=True,exist_ok=True)
vendor={'three':'three.module.min.js','core':'three.core.min.js','skin':'SkeletonUtils.js',
        'loader':'GLTFLoader.js','geometry':'BufferGeometryUtils.js'}
sources={'world','physics','net'}
files={k:src/'vendor'/s for k,s in vendor.items()}
files.update({k:src.parent/'g1r'/(k+'.mjs') for k in sources})
files.update({p.stem:p for p in src.glob('*.mjs') if p.stem!='main'})
def encoded(p):
    return base64.b64encode(p.read_bytes()).decode('ascii')
data={p.stem:'data:image/webp;base64,'+encoded(p) for p in (src/'art').glob('*.webp')}
data.update({'forge':encoded(src.parent/'brooklyn/art/forge.glb'),'courtside':encoded(src/'art/courtside.glb'),'model':encoded(src.parent/'assets/P01.glb')})
(dest/'assets.mjs').write_text('export default '+json.dumps(data),encoding='utf-8')
for name,p in files.items():
    text=p.read_text(encoding='utf-8').replace('./three.core.min.js','core').replace('../utils/BufferGeometryUtils.js','geometry')
    def rewrite(m):
        k=m.group(2)
        return 'from '+m.group(1)+'./'+k+'.mjs'+m.group(1) if k in files else m[0]
    text=re.sub(r'\bfrom\s*([\x22\x27])([^\x22\x27]+)\1',rewrite,text)
    if 'window.ASSETS' in text:
        text="import resources from './assets.mjs'\n"+text.replace('window.ASSETS','resources')
    (dest/(name+'.mjs')).write_text(text,encoding='utf-8')
shutil.copyfile(src/'vendor/LICENSE',dest/'THREE-LICENSE.txt')
print('Staged',len(files),'modules at',dest)

