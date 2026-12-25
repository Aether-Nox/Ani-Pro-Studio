"""Check the installed release, runtime references and archival compatibility."""
import hashlib
import json
from pathlib import Path
import re
import zipfile

ROOT = Path(__file__).resolve().parent.parent
RELEASE = ROOT / 'release'


def sha(data):
    return hashlib.sha256(data).hexdigest()


def verify(tag, expected_hash=None):
    folder = RELEASE / ('history' if tag else 'latest')
    path = folder / ('Manga-Pro-' + (tag or 'store') + '.zip')
    fingerprint = sha(path.read_bytes())
    if expected_hash:
        assert fingerprint == expected_hash, path
    listing = folder / ('SHA256SUMS' + ('-' + tag if tag else '') + '.txt')
    expected = {}
    for row in listing.read_text(encoding='utf8').splitlines():
        checksum, name = row.split('  ', 1)
        assert name not in expected
        expected[name] = checksum
    with zipfile.ZipFile(path) as z:
        members = [entry.filename for entry in z.infolist() if not entry.is_dir()]
        assert len(members) == len(set(members)) and set(members) == set(expected)
        for name in members:
            assert '..' not in name and not name.startswith(('/', '\\'))
            payload = z.read(name)
            assert sha(payload) == expected[name], name
            if not tag:
                assert (ROOT / name).read_bytes() == payload, name
                if name.endswith('.html'):
                    for target in re.findall(r'(?:src|href)="([^"]+)"', payload.decode('utf8')):
                        if not target.startswith(('https:', '#')):
                            from pathlib import PurePosixPath
                            assert str(PurePosixPath(name).parent / target) in expected, target
        manifest = json.loads(z.read('manifest.json'))
        assert manifest['version'] == (tag or '18.2.6')
        print(manifest['version'], len(members), 'files verified', fingerprint)
    return expected, manifest


original, first = verify('16.8.0', '64153eb244cff3453db66c7b575ce436fadbdda5ee87188e8054fccdec610d9a')
prior, second = verify('17.1.0', 'aece08acccbf5d3cb335470bb298e542d39bf0e2f71038d30456a4b6ca6db36f')
stable, _ = verify('18.0.0','e74a4e8f4227feb8ace2a7aed4edaecccbf0e2559774a376aaac789d1b1ff01f')
prev_gpu, _ = verify('18.1.0','9484c0804582a1dda7dc668ea8f90cc91cecddd0a557ba261082323af7899631')
previous, _ = verify('18.2.0','1f1e502ae9a3c7d344bd6c8e4a67bb8865bdd629df63b47e73e320da510076de')
verify('18.2.1','1b0fe8d6e77cce3ec2cc0c90addec9a2c7a6a90ceccd2f83a61210be09548c3a')
base, baseline = verify('18.2.2','5001217c2d29b527734b0cad46589c7a9e39e90b6df8475488153589fecc5863')
files, current = verify('')
# Only these six versioned bundles carry the shared image transport and HUD fix.
image_fix = json.loads((ROOT / 'scripts/image-access-hashes.json').read_text())
assert set(image_fix) == {'dist/'+n+'.js' for n in ('background','content','v17-worker','v17-content','v18-worker','v18-content')}
assert all(files[n] == digest for n,digest in image_fix.items())
assert set(current['permissions']) == set(baseline['permissions']) | {'webNavigation', 'tabs', 'declarativeNetRequestWithHostAccess'}
assert current['optional_permissions'] == ['browsingData']
assert current['incognito'] == 'split'
assert 'content_scripts' not in current
# Strip only the single optional presentation hook before checking page bytes.
pages = {prefix + tag + '.html' for prefix in ('reader','options') for tag in ('','17','18')} | {'gpu.html'}
loader = b'<script defer blocking="render" src="dist/ink-pages.js"></script>'
for n in pages:
    raw = (ROOT / n).read_bytes()
    assert raw.count(loader) == 1 and sha(raw.replace(loader,b'')) == base[n], n
audio = (ROOT / 'inference18.html').read_bytes()
arc_loader = b'<script src="dist/arc-audio.js"></script>'
assert audio.count(arc_loader)==1 and sha(audio.replace(arc_loader,b''))==base['inference18.html']
assert {n for n in base if files[n] != base[n]} == pages | set(image_fix) | {'inference18.html','manifest.json','popup.js','popup.css','popup.html','dist/tri.js'}
assert {k:v for k,v in dict(baseline, optional_permissions=['browsingData'], incognito='split').items() if k not in ('icons','action','permissions','version','description','declarative_net_request','web_accessible_resources')} == {k:v for k,v in current.items() if k not in ('icons','action','permissions','version','description','declarative_net_request','web_accessible_resources')}
assert len(current['declarative_net_request']['rule_resources']) == 4
assert all(not row['enabled'] and row['path'] in files for row in current['declarative_net_request']['rule_resources'])
assert current['web_accessible_resources'][0]['resources'] == ['shield/stubs/vast.xml','shield/stubs/noop.js','shield/stubs/ima3.js']
assert current['web_accessible_resources'][1]['resources'] == ['dist/pcm.js','dist/v17-pcm.js','shield/noop.js','shield/pro/redirects/*']
for icon in current['icons'].values():
    assert icon in files
assert current['icons'] == current['action']['default_icon']
assert current['action']['default_popup'] == baseline['action']['default_popup']
assert {n for n in original if original[n] != files[n]} == {'manifest.json','options.html','reader.html'} | (set(image_fix) & set(original))
assert {n for n in prior if prior[n] != files[n]} == {'manifest.json', 'popup.js', 'popup.css', 'popup.html'} | ((pages | set(image_fix)) & set(prior))
assert current['background']['service_worker'] == 'dist/tri.js'
assert first['permissions'] == second['permissions'] == baseline['permissions']
for field in ('host_permissions', 'optional_host_permissions'):
    assert first[field] == second[field] == current[field], field
models = json.loads((ROOT / 'scripts/ai18-files.json').read_text(encoding='utf8'))
assert {key: files[key] for key in files if key.startswith('vendor/ai18/')} == models
gpu = json.loads((ROOT / 'scripts/gpu18-files.json').read_text(encoding='utf8'))
assert {key: files[key] for key in files if key.startswith('vendor/gpu18/')} == gpu
redirects = {p.relative_to(ROOT).as_posix() for p in (ROOT / 'shield/pro/redirects').iterdir() if p.is_file()}
assert all(re.fullmatch(r'shield/pro/redirects/[a-z0-9.-]+', p) for p in redirects)
assert set(files) - set(prior) == set(models) | set(gpu) | redirects | {
    'browser.html','browser.js','ink2.css',
    *{f'icons/type/{font}{ext}' for font in ('comicneue','ibmplexmono','inter','newsreader','nunito')
      for ext in ('.ttf','-license.txt')},
    'shield/player-bridge.js','shield/player-shield.js','shield/stubs/vast.xml','shield/stubs/noop.js','shield/stubs/ima3.js',
    'shield/defuse.js','shield/noop.js','shield/pro/hosts.json','shield/pro/cosmetic-runner.js',
    'shield/pro/meta.json','shield/pro/cosmetics.json','shield/pro/procedural.json','shield/pro/scriptlets.js',
    'shield/pro/rulesets/easylist.json','shield/pro/rulesets/easyprivacy.json','shield/pro/rulesets/ublock.json','shield/pro/rulesets/annoyances_mobile.json',
    *{f'shield/idx/{i}.dat' for i in range(64)},
    *{'shield/'+n for n in ['policy.js','center.js','center.css','control.html','indexed.js','runtime.js','regional.js','index.wasm','fortress31.js','navigation.js']},
    'shield/sites.js','shield/fortress.js','shield/brave.json','shield/BRAVE-LICENSE.txt','shield/worker.js','shield/page.js','shield/menu.js','shield/domains.json','shield/NOTICE.txt',
    'dist/arc3-content.js','dist/arc-content.js','dist/arc-audio.js','dist/live18-pcm.js','gpu.html','gpu.css','dist/gpu-settings.js','dist/gpu18.mjs','dist/voices18.mjs',
    'dist/tri.js', 'dist/core18.js', 'dist/v18-worker.js', 'dist/v18-content.js',
    'dist/options18.js', 'dist/studio-options18.js', 'dist/memory-options18.js',
    'dist/reader18.js', 'dist/inference18.js', 'dist/ai18.mjs', 'inference18.html',
    'options18.html', 'reader18.html',
    'dist/storage.wasm','dist/storage-policy.js','dist/storage-worker.js','dist/storage17.js','dist/storage18.js',
    'welcome.html','welcome.css','welcome.js','icons/ink-day.webp','icons/ink-night.webp','icons/ink-spring.webp','icons/ink-winter.webp',
    'dist/ink-hud.js','dist/ink-icons.js','dist/ink-pages.js','dist/ink-pages.css',
    'icons/ink16.png','icons/ink32.png','icons/ink48.png','icons/ink128.png','icons/skyline.jpg'
}
print('Archives, pinned image fixes, permissions and release allowlist verified.')

for v in (17,18):
    hook=f"inkPolicy.install(MangaCore,'manga-pro-v{v}');\n".encode()
    if v==18:
        hook+=b';(()=>{\n'+b'\n'.join((ROOT/f'src/arc/{name}.js').read_bytes() for name in ('requests','panels','captions','v3'))+b'\n})();\n'
    runtime=(ROOT/f'dist/storage{v}.js').read_bytes()
    if v==18:
        marker=b'policies[url]={mode,...(request.arc===true?{arc:request.arc3===true?3:true}:{}),gpu:'
        assert runtime.count(marker)==1
        runtime=runtime.replace(marker,b'policies[url]={mode,gpu:')
        frame=b"request.arc3?'arc3':request.arc?'arc':request.gpu?'18.gpu':18,frame.frameId"
        assert runtime.count(frame)==1
        runtime=runtime.replace(frame,b"request.gpu?'18.gpu':18,frame.frameId")
    assert runtime.count(hook)==1 and sha(runtime.replace(hook,b''))==files[f'dist/v{v}-worker.js']