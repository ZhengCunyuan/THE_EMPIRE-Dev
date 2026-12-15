#!/usr/bin/env python3
# Reference-integrity checker (no mutation, read-only).
# Verifies ES module import specifiers and known runtime asset URLs resolve
# to files that exist on disk, relative to the importing file.
import os, re, sys, json

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FRONTEND = os.path.join(ROOT, 'frontend')

def rel(p):
    return os.path.relpath(p, ROOT).replace('\\', '/')

def resolve(base_dir, spec):
    # strip query/hash
    spec = spec.split('?')[0].split('#')[0]
    if spec.startswith('three') or spec.startswith('@'):
        return None  # bare specifiers resolved via importmap, skip
    p = os.path.normpath(os.path.join(base_dir, spec))
    return p

results = []
# 1. ES module imports in first-party JS
for dirpath, dirs, files in os.walk(FRONTEND):
    if 'vendor' in dirpath.split(os.sep):
        continue
    for fn in files:
        if not fn.endswith('.js'):
            continue
        fp = os.path.join(dirpath, fn)
        with open(fp, encoding='utf-8') as f:
            src = f.read()
        for m in re.finditer(r'(?:import\s+[^;\'"]*?from\s*|import\s*)([\'"][^"\']+[\'"])', src):
            spec = m.group(1)[1:-1]
            target = resolve(os.path.dirname(fp), spec)
            if target is None:
                continue
            results.append({'file': rel(fp), 'ref': spec, 'exists': os.path.exists(target),
                            'target': rel(target) if target else None})

# 2. Known runtime asset URLs in first-party JS (load/loadAsync/TextureLoader/url)
asset_pattern = re.compile(r"(?:loadAsync?|load|TextureLoader|AudioLoader)\(\s*(?:new URL\(\s*)?[`'\"]([^`'\"]+)[`'\"]")
for fn in ['sfx.js', 'shipyard.js', 'transit.js', 'firmament.js']:
    fp = os.path.join(FRONTEND, fn)
    if not os.path.exists(fp):
        results.append({'file': 'frontend/' + fn, 'ref': '<file>', 'exists': False, 'target': None})
        continue
    with open(fp, encoding='utf-8') as f:
        src = f.read()
    for m in asset_pattern.finditer(src):
        spec = m.group(1)
        target = resolve(os.path.dirname(fp), spec)
        results.append({'file': rel(fp), 'ref': spec, 'exists': os.path.exists(target),
                        'target': rel(target) if target else None})

# 3. index.html script/link/importmap targets
html = os.path.join(FRONTEND, 'index.html')
if os.path.exists(html):
    with open(html, encoding='utf-8') as f:
        src = f.read()
    for m in re.finditer(r'(?:src|href)=["\']([^"\']+)["\']', src):
        spec = m.group(1)
        if spec.startswith(('http', 'data:', '#')):
            continue
        target = resolve(FRONTEND, spec)
        results.append({'file': rel(html), 'ref': spec, 'exists': os.path.exists(target),
                        'target': rel(target) if target else None})

missing = [r for r in results if not r['exists']]
payload = {'checked': len(results), 'missing': len(missing),
           'missing_refs': missing, 'all': results}
text = json.dumps(payload, indent=2, ensure_ascii=False)
if '--out' in sys.argv:
    out = sys.argv[sys.argv.index('--out') + 1]
    with open(out, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)
else:
    print(text)
