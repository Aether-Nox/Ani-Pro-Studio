"""Produce a smaller unpacked installation and an optional, data-only overlay."""
from pathlib import Path
from hashlib import sha256
import json
import zipfile

root=Path(__file__).resolve().parents[1]
release=root/'release'/'latest'
parts=['Manga-Pro-Lite','Manga-Pro-Whisper-Small']
prefix='vendor/gpu18/whisper-small/'
hashes={name:checksum for checksum,name in (row.split('  ',1) for row in (release/'SHA256SUMS.txt').read_text().splitlines())}
for pack,name in enumerate(parts):
    target=release/(name+'.zip')
    partial=target.with_suffix('.partial')
    expected={}
    with zipfile.ZipFile(partial,'w') as out:
        for file,digest in hashes.items():
            if file.startswith(prefix)!=bool(pack):
                continue
            raw=(root/file).read_bytes()
            if sha256(raw).hexdigest()!=digest:
                raise ValueError('Changed package input '+file)
            if file=='manifest.json':
                manifest=json.loads(raw)
                manifest['version_name']=manifest['version']+' Lite'
                raw=(json.dumps(manifest,indent=2,ensure_ascii=False)+'\n').encode()
                digest=sha256(raw).hexdigest()
            expected[file]=digest
            info=zipfile.ZipInfo(file,(2020,1,1,0,0,0))
            if not file.endswith('.onnx'):
                info.compress_type=zipfile.ZIP_DEFLATED
            out.writestr(info,raw)
    with zipfile.ZipFile(partial) as z:
        assert set(z.namelist())==set(expected)
        for file,digest in expected.items():
            assert sha256(z.read(file)).hexdigest()==digest
    partial.replace(target)
    print(name,len(expected),target.stat().st_size,'bytes')
with zipfile.ZipFile(release/(parts[0]+'.zip')) as lite, zipfile.ZipFile(release/(parts[1]+'.zip')) as pack:
    assert set(lite.namelist()).isdisjoint(pack.namelist())
    assert set(lite.namelist()+pack.namelist())==set(hashes)
    manifest=json.loads(lite.read('manifest.json'))
    del manifest['version_name']
    assert manifest==json.loads((root/'manifest.json').read_text())
    assert sum(f.file_size for f in pack.infolist())>900*1024**2
    print('Whisper Small pack verified. Extract over the unpacked Lite folder to activate.')

