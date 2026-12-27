#!/usr/bin/env bash
# Builds the Marketplace zip: `fdk pack`, then removes what the Marketplace
# review asks to keep out of the package.
#
# fdk pack (10.1.x) always adds tests/, vitest.config.js, package.json and
# .usage.json. It also turns <script src="{{{appclient}}}"> into the address of
# the Freshworks client in every page. That address must stay in the package:
# Freshworks serves the page as it was uploaded, so a page with the placeholder
# never gets its client (seen on 2026-12-27). This script
# rewrites the zip:
#   - drops tests/, vitest.config.js, package.json and .usage.json
#   - drops Finder and editor litter (.DS_Store, __MACOSX/, ._*), which
#     the review refuses
#   - removes `scripts` from the packed manifest.json: `fdk pack` needs
#     scripts.fdk-unit-test to run the tests, but the vitest it names is not in
#     the package, so the review calls it dangling. digest.md5 covers app/ only,
#     so the manifest can change after it is computed.
#   - puts back the files of app/, config/ and server/ exactly as they are in
#     the repository, except the pages (.html), which keep the client address
#   - fails if anything it should have removed is still there, if a page does
#     not load the client, or if the README names a file the package does not
#     carry.
#
# Usage: scripts/pack.sh [extra fdk pack flags, e.g. -s]
set -euo pipefail

cd "$(dirname "$0")/.."
ZIP="dist/$(basename "$PWD").zip"

fdk pack "$@"

python3 -I - "$ZIP" <<'PY'
import json, os, re, sys, zipfile

zip_path = sys.argv[1]
DROP_DIRS = ('./tests/',)
DROP_FILES = {'./vitest.config.js', './package.json', './.usage.json'}
RAW_DIRS = ('./app/', './config/', './server/')


def is_litter(name):
    base = name.rstrip('/').rsplit('/', 1)[-1]
    return base == '.DS_Store' or base.startswith('._') or '__MACOSX/' in name


def without_scripts(data):
    manifest = json.loads(data.decode('utf8'))
    manifest.pop('scripts', None)
    return (json.dumps(manifest, indent=2) + '\n').encode('utf8')

with zipfile.ZipFile(zip_path) as source:
    entries = [(info, source.read(info)) for info in source.infolist()]

kept = []
for info, data in entries:
    name = info.filename
    if name.startswith(DROP_DIRS) or name in DROP_FILES or is_litter(name):
        continue
    if name.startswith(RAW_DIRS) and not name.endswith(('/', '.html')):
        with open(name[2:], 'rb') as raw:
            data = raw.read()
    if name == './manifest.json':
        data = without_scripts(data)
    kept.append((info, data))

tmp = zip_path + '.tmp'
with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as target:
    for info, data in kept:
        target.writestr(info, data, zipfile.ZIP_DEFLATED)
os.replace(tmp, zip_path)

problems = []
with zipfile.ZipFile(zip_path) as packed:
    names = packed.namelist()
    for name in names:
        if name.startswith(DROP_DIRS) or name in DROP_FILES:
            problems.append(f'still packed: {name}')
        if is_litter(name):
            problems.append(f'litter packed: {name}')
        lowered = name.lower()
        if 'mock' in lowered or '/demo/' in lowered:
            problems.append(f'demo file packed: {name}')
        if name.endswith(('.html', '.js')):
            text = packed.read(name).decode('utf8', 'replace')
            if '{{{appclient}}}' in text:
                problems.append(f'{name} still has the app client placeholder')
    if 'scripts' in json.loads(packed.read('./manifest.json')):
        problems.append('manifest.json still declares scripts')
    readme = packed.read('./README.md').decode('utf8')
    for path in sorted(set(re.findall(r'`([A-Za-z][A-Za-z0-9_.-]*(?:/[A-Za-z0-9_.*{}-]+)+/?)`', readme))):
        prefix = './' + path.split('*')[0].split('{')[0]
        if not any(entry.startswith(prefix) for entry in names):
            problems.append(f'README.md names {path}, which is not in the package')
    pages = [name for name in names if name.startswith('./app/') and name.endswith('.html')]
    for page in pages:
        if '<script src="https://cdn.freshdev.io/assets/app-client@' not in packed.read(page).decode('utf8'):
            problems.append(f'{page} does not load the Freshworks client')

if problems:
    sys.exit('\n'.join(problems))
print(f'{zip_path}: {len(names)} entries, no tests, build files or demo data, every page loads the Freshworks client')
PY
