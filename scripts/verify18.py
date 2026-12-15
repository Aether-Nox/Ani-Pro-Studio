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
    path = RELEASE / ('Manga-Pro-' + (tag or 'store') + '.zip')
    fingerprint = sha(path.read_bytes())
    if expected_hash:
        assert fingerprint == expected_hash, path
    listing = RELEASE / ('SHA256SUMS' + ('-' + tag if tag else '') + '.txt')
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
                            assert target in expected, target
        manifest = json.loads(z.read('manifest.json'))
        assert manifest['version'] == (tag or '18.2.2')
        print(manifest['version'], len(members), 'files verified', fingerprint)
    return expected, manifest


original, first = verify('16.8.0', '64153eb244cff3453db66c7b575ce436fadbdda5ee87188e8054fccdec610d9a')
prior, second = verify('17.1.0', 'aece08acccbf5d3cb335470bb298e542d39bf0e2f71038d30456a4b6ca6db36f')
stable, _ = verify('18.0.0','e74a4e8f4227feb8ace2a7aed4edaecccbf0e2559774a376aaac789d1b1ff01f')
prev_gpu, _ = verify('18.1.0','9484c0804582a1dda7dc668ea8f90cc91cecddd0a557ba261082323af7899631')
previous, _ = verify('18.2.0','1f1e502ae9a3c7d344bd6c8e4a67bb8865bdd629df63b47e73e320da510076de')
verify('18.2.1','1b0fe8d6e77cce3ec2cc0c90addec9a2c7a6a90ceccd2f83a61210be09548c3a')
files, current = verify('')
assert {n for n in original if original[n] != files[n]} == {'manifest.json'}
assert {n for n in prior if prior[n] != files[n]} == {'manifest.json', 'popup.js', 'popup.css', 'popup.html'}
assert current['background']['service_worker'] == 'dist/tri.js'
for field in ('permissions', 'host_permissions', 'optional_host_permissions'):
    assert first[field] == second[field] == current[field], field
models = json.loads((ROOT / 'scripts/ai18-files.json').read_text(encoding='utf8'))
assert {key: files[key] for key in files if key.startswith('vendor/ai18/')} == models
gpu = json.loads((ROOT / 'scripts/gpu18-files.json').read_text(encoding='utf8'))
assert {key: files[key] for key in files if key.startswith('vendor/gpu18/')} == gpu
assert set(files) - set(prior) == set(models) | set(gpu) | {
    'dist/live18-pcm.js','gpu.html','gpu.css','dist/gpu-settings.js','dist/gpu18.mjs','dist/voices18.mjs',
    'dist/tri.js', 'dist/core18.js', 'dist/v18-worker.js', 'dist/v18-content.js',
    'dist/options18.js', 'dist/studio-options18.js', 'dist/memory-options18.js',
    'dist/reader18.js', 'dist/inference18.js', 'dist/ai18.mjs', 'inference18.html',
    'options18.html', 'reader18.html'
}
print('Older engines match the archives. Permissions and release allowlist verified.')
