"""Package the Brooklyn integration as an offline HTML file (stdlib only).

Usage: python Arcade2/gameplay-integration/build.py OUTPUT [--motion-assets DIR] [--temp-dir DIR]
The optional motion assets directory must contain AI.glb.
"""
from __future__ import annotations

import base64
import json
import posixpath
import re
import subprocess
import sys
import tempfile
from pathlib import Path


HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
ASSET_KEYS = {'brick', 'paint', 'wild', 'river', 'diff', 'nor_gl', 'botany',
              'forge', 'courtside', 'model', 'athlete', 'african', 'caucasian',
              'keyBrooklyn', 'keyBeach', 'keyRooftop', 'keyNeon'}
KEY_ART = {'keyBrooklyn': 'blazehoops_keyart_brooklyn.webp', 'keyBeach': 'blazehoops_keyart_beach.webp',
           'keyRooftop': 'blazehoops_keyart_rooftop.webp', 'keyNeon': 'blazehoops_keyart_neon.webp'}
# Includes compact `from'./module.mjs'`, side-effect imports and literal dynamic imports.
IMPORT = re.compile(
    r'''(?P<prefix>\bfrom\s*|\bimport\s*(?:\(\s*)?)(?P<quote>["'])(?P<spec>[^"'\r\n]+)(?P=quote)'''
)


def module_url(source: str) -> str:
    return 'data:text/javascript;base64,' + base64.b64encode(source.encode('utf-8')).decode('ascii')


def rewrite(source: str, name: str, names: set[str]) -> str:
    def replace(match: re.Match[str]) -> str:
        spec = match['spec']
        target = spec
        if spec.startswith('.'):
            if spec.startswith('../gameplay-systems/'):
                target = 'v2/' + spec[len('../gameplay-systems/'):]
            elif spec in {'../g1r/world.mjs', '../g1r/physics.mjs', '../g1r/net.mjs'}:
                target = 'runtime/' + spec.rsplit('/', 1)[1]
            else:
                target = posixpath.normpath(posixpath.join(posixpath.dirname(name), spec))
        elif 'runtime/' + spec + '.mjs' in names:
            target = 'runtime/' + spec + '.mjs'
        if target.startswith(('runtime/', 'v2/', 'game/')) and target not in names:
            raise ValueError(f'{name}: missing module {target!r} (from {spec!r})')
        if spec.startswith('.') and target not in names:
            raise ValueError(f'{name}: unresolved relative import {spec!r}')
        return match['prefix'] + match['quote'] + target + match['quote']
    return IMPORT.sub(replace, source)


def build(output: Path, motion_assets: Path | None = None, temp_dir: Path | None = None) -> None:
    template = (HERE / 'index.html').read_text(encoding='utf-8')
    for token in ('@@MAP@@', '@@LICENSE@@'):
        if token not in template:
            raise ValueError(f'index.html is missing {token}')
    with tempfile.TemporaryDirectory(prefix='blaze-brooklyn-', dir=temp_dir) as folder:
        staged = Path(folder)
        subprocess.run([sys.executable, str(ROOT / 'environment' / 'stage.py'), str(staged)],
                       check=True, stdout=subprocess.PIPE, text=True)
        modules = {'runtime/' + p.name: p.read_text(encoding='utf-8')
                   for p in sorted(staged.glob('*.mjs'))}
        assets = json.loads(modules['runtime/assets.mjs'].removeprefix('export default ').strip().rstrip(';'))
        assets['athlete'] = base64.b64encode((ROOT / 'athletes-v5' / 'Brooklyn.glb').read_bytes()).decode('ascii')
        for style in ('african', 'caucasian'):
            assets[style] = 'data:image/webp;base64,' + base64.b64encode((ROOT / 'athletes-v5' / (style + '.webp')).read_bytes()).decode('ascii')
        # Key art (illustrations only): WebP data URLs, decoded lazily by the dialogs that show them.
        for key, name in KEY_ART.items():
            assets[key] = 'data:image/webp;base64,' + base64.b64encode((HERE / 'art' / name).read_bytes()).decode('ascii')
        asset_keys = set(ASSET_KEYS)
        if motion_assets is not None:
            assets['aiMotions'] = base64.b64encode((motion_assets / 'AI.glb').read_bytes()).decode('ascii')
            asset_keys.add('aiMotions')
        missing = asset_keys - assets.keys()
        if missing:
            raise ValueError(f'Staged assets missing: {sorted(missing)}')
        # Preserve the original image/model bytes: no resizing or transcoding.
        modules['runtime/assets.mjs'] = 'export default ' + json.dumps(
            {key: assets[key] for key in sorted(asset_keys)}, separators=(',', ':'))
        for p in sorted((ROOT / 'gameplay-systems').glob('*.mjs')):
            if p.stem not in {'tests', 'simulation', 'run-tests'} and not p.name.endswith('.test.mjs'):
                modules['v2/' + p.name] = p.read_text(encoding='utf-8')
        for p in sorted(HERE.glob('*.mjs')):
            if not p.name.endswith('.test.mjs') and not p.name.startswith('qa') and p.stem not in {'motion52','motion-ui','v3-bots','v3-benchmark','v3-adaptation','v3-economy-report','v4-bots','v4-benchmark'}:
                modules['game/' + p.name] = p.read_text(encoding='utf-8')
        if 'game/main.mjs' not in modules:
            raise ValueError('Missing integration main.mjs')
        names = set(modules)
        imports = {name: module_url(rewrite(source, name, names))
                   for name, source in sorted(modules.items())}
        license_text = (staged / 'THREE-LICENSE.txt').read_text(encoding='utf-8')
        license_text += '\nAthletes: MPFB core assets (CC0). CMU BVH conversion by Bruce Hahne.\n' + json.loads((ROOT / 'athletes-v5' / 'bake.json').read_text(encoding='utf-8'))['credit']
        html = template.replace('@@MAP@@', json.dumps({'imports': imports}, separators=(',', ':')))
        html = html.replace('@@LICENSE@@', license_text.replace('-->', '-- >'))
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(html, encoding='utf-8')
    print(f'{output} ({output.stat().st_size:,} bytes; {len(imports)} modules)')


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--motion-assets', type=Path, help='directory containing AI.glb')
    parser.add_argument('--temp-dir', type=Path, help='directory for temporary staging')
    args = parser.parse_args()
    if args.temp_dir is not None:
        args.temp_dir.mkdir(parents=True, exist_ok=True)
    build(args.output, args.motion_assets, args.temp_dir)
