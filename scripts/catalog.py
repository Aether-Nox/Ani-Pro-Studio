"""Index safe project paths. Use --verify to check the preserved releases."""
import hashlib
import sys
import re
from pathlib import Path

root=Path(__file__).resolve().parents[1]
if '--verify' in sys.argv:
    rows=(root/'release/original-files.sha256').read_text(encoding='utf-8-sig').splitlines()
    errors=[]
    for row in rows:
        digest,name=row.split('  ',1)
        path=(root/name).resolve()
        if not path.is_relative_to(root/'release') or not path.is_file():
            errors.append(name)
            continue
        h=hashlib.sha256()
        with path.open('rb') as f:
            for data in iter(lambda:f.read(2**20),b''):
                h.update(data)
        if h.hexdigest().lower()!=digest.lower():
            errors.append(name)
    if errors or len(rows)!=34:
        raise SystemExit('Check original release inventory and these paths\n'+'\n'.join(errors))
    print('Verified all 34 original files')
    raise SystemExit()

entries="""
# Install and distribute
release Distribution guide and inventory
release/latest Current full extension, Lite, model pack and checksums
release/history Versioned releases and test fingerprints
release/backups/before-reader-shields Verified build before live reader overlay and multi-host fixes
release/backups/before-image-access Verified build before image download and panel click fixes
release/backups/ink-tour Release before scenes and adaptive Ink controls
release/backups/ink-details Release before the first-install tour and Ink motion settings
release/backups/ink-refresh Release before session-only Experimentation and menu polish
release/backups/arc3 Previous ARC 3.0 set before the timing and Ink updates
release/backups/arc2 Full release set immediately before ARC 3.0
release/backups/arc1 Full release set immediately before ARC 2.0
release/backups/legacy Ink, storage and pre-ARC rollback builds
release/launchers Optional Windows GPU preferences
release/previews Interface screenshots
release/previews/ink-scenes Seasonal welcome, dashboard, commands and Focus view
release/previews/ink-tour Welcome scenes, animated tour controls and compact layouts
release/previews/ink-details Ink menus, cursors, compact layouts and session fallback
release/previews/ink-refresh Earlier Ink screenshots
release/benchmarks Benchmark data
# Read and troubleshoot
docs/guides Engine design and storage
docs/results Field reports and test conditions
docs/security Privacy draft and security review
docs/previews Original UI screenshots
docs/archive Historical build notes, updates and test logs
# Edit the extension
. Manifest, extension entry pages, picker and build configuration
src Base reader, v16 and shared services
src/arc ARC dispatch, panel pipeline, recovery queue, captions and Live audio
src/ink Ink interface, storage controls, Rust codec and archives
src/v17 Series memory and v17 translation logic
src/v18 Version routing, shared media adapters, MANA v18 and GPU
rust-core Rust core manifest
rust-core/src Image and geometry kernels
rust-v17 Strip scanner manifest
rust-v17/src Strip scanner source
icons Extension artwork
# Build and test
scripts Build, packaging, validation and model preparation
tests Unit suites, browser integrations and benchmarks
fixtures Local HTML, images and audio
vendor Third-party libraries and licenses
vendor/ai18 Shared offline models and inference runtime
vendor/gpu18 Voice and optional Whisper Small models
dist Generated runtime bundles. Rebuild from source.
node_modules Development dependencies and disposable test media
rust-core/target Generated Cargo output
"""
lines=['# Manga Pro project map','','[Getting started](README.md) · [Downloads](release/README.md) · [ARC results](docs/results/ARC3.md)','',
       'Regenerate with **python scripts/catalog.py**. Verify preserved releases with **python scripts/catalog.py --verify**.',
       '', 'The project root is the unpacked extension. Keep entry pages and generated runtime paths aligned with the manifest. Hidden files, including local credentials, are excluded.']
lines+=['','## By task','',
        '| Task | Start here |',
        '| --- | --- |',
        '| Diagnose throttling | [Response classification](src/arc/requests.js) · [Queue recovery](src/arc/queue.js) · [47-panel test](tests/arc.cjs) |',
        '| Debug comic translations | [ARC pipeline](src/arc/panels.js) · [Shared vision](src/v18/vision.js) |',
        '| Adjust speech and speaker matching | [ARC audio](src/arc/audio.js) · [Caption relay](src/arc/captions.js) · [Voice matching](src/v18/voice-match.js) |',
        '| Change UI or routing | [Popup](popup.js) · [Ink](src/ink/hud.js) · [Version launcher](src/v18/tri.js) |',
        '| Manage local data | [Storage controls](src/ink/storage-view.js) · [Private mode](src/ink/policy.js) · [Rust codec](src/ink/storage.rs) |',
        '| Run live comparisons | [Paid integration tests](tests/real18.cjs) · [Sample documentation](docs/results/DIALOGUE_TESTS.md) |',
        '| Build and distribute | [Build](scripts/build.mjs) · [Package](scripts/package.mjs) · [Split models](scripts/split-models.py) · [Verify](scripts/verify18.py) |']
groups={
    'tests': [('Offline unit tests',r'\.test\.cjs$'),('Performance','^bench'),('Live provider checks','^real18'),
              ('Fixture preparation and speech','fixture|speech|prepare|fleurs|models'),('Browser and integration','.*')],
    'scripts':[('Build','^build'),('Packaging and integrity','package|verify|catalog|split'),('Model assets','.*')],
    'docs/archive':[('Test logs','^TEST_RESULTS'),('Changelogs','^UPDATE'),('Historical notes','.*')],
    'src/v18':[('GPU and inference','gpu|ai|inference|vision|strip'),('Subtitles','voice|caption|speech|subtitle'),('Routing and tools','.*')],
    'src/ink':[('Storage','storage|index-worker|portable|policy|engine|codec'),('Layout and assets','.*')],
    '.':[('Browser surfaces','html$|css$|js$'),('Configuration and guides','.*')]
}
for entry in entries.strip().splitlines():
    folder,description=entry.split(' ',1)
    if folder=='#':
        lines+=['','## '+description,'']
        continue
    lines+=['### ['+folder+']('+folder+'/)','',description,'']
    path=root/folder
    if not path.is_dir() or folder in ('dist','node_modules','rust-core/target','vendor/ai18','vendor/gpu18'):
        continue
    files=sorted(p for p in path.iterdir() if p.is_file() and not p.name.startswith('.') and p.name!='PROJECT.md')
    for title,pattern in groups.get(folder,[('', '.*')]):
        matching=[p for p in files if re.search(pattern,p.name)]
        if not matching:
            continue
        if title:
            lines+=['**'+title+'**','']
        lines+=[' · '.join(f'[{p.name}]({p.relative_to(root).as_posix()})' for p in matching),'']
        files=[p for p in files if p not in matching]
(root/'PROJECT.md').write_text('\n'.join(lines).rstrip()+'\n',encoding='utf8')

