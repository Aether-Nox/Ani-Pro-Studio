"""Optional local ASR evaluation. Fetch only the beginning of each FLEURS
archive. Never extract member paths or put any sample in the extension.
Google FLEURS, CC BY 4.0, https://huggingface.co/datasets/google/fleurs
"""
import base64
import csv
import io
import json
import pathlib
import struct
import tarfile
import urllib.request
import wave

BASE = "https://huggingface.co/datasets/google/fleurs/resolve/d7c758a6dceecd54a98cac43404d3d576e721f07/data/"
CAP = 16 * 1024 * 1024
destination = pathlib.Path("node_modules/mp18runtime/fleurs.json")
destination.parent.mkdir(exist_ok=True, parents=True)


def get(path, limit):
    req = urllib.request.Request(BASE + path, headers={"Range": "bytes=0-%d" % (limit-1)})
    with urllib.request.urlopen(req, timeout=30) as response:
        return response.read(limit)


def sample(blob):
    if not (blob.startswith(b"RIFF") and blob[8:12] == b"WAVE"):
        return
    pos = 12
    fmt = None
    while pos+8 <= len(blob):
        tag, size = struct.unpack_from("<4sI", blob, pos)
        payload = blob[pos+8:pos+8+size]
        if tag == b"fmt ":
            fmt, channels, rate, _, _, bits = struct.unpack_from("<HHIIHH", payload)
            if channels != 1 or rate != 16000:
                return
        if tag == b"data":
            if (fmt, bits) == (3, 32):
                payload = b"".join(struct.pack("<h", round(max(-1, min(1, n))*32767))
                                   for (n,) in struct.iter_unpack("<f", payload))
            elif (fmt, bits) != (1, 16):
                return
            if not 3*32000 <= len(payload) <= 10*32000:
                return
            buffer = io.BytesIO()
            with wave.open(buffer, "wb") as wav:
                wav.setparams((1, 2, 16000, 0, "NONE", ""))
                wav.writeframes(payload)
            return base64.b64encode(buffer.getvalue()).decode("ascii")
        pos += size+8+(size%2)


results = []
for code, language in [("ja_jp", "Japanese"), ("ko_kr", "Korean")]:
    tsv = get(code+"/test.tsv", 2*1024*1024).decode("utf8")
    refs = {row[1]: row[2] for row in csv.reader(io.StringIO(tsv), delimiter="\t") if len(row) >= 3}
    prefix = get(code+"/audio/test.tar.gz", CAP)
    count = 0
    with tarfile.open(mode="r|gz", fileobj=io.BytesIO(prefix)) as stream:
        for file in stream:
            name = pathlib.PurePosixPath(file.name).name
            if not file.isfile() or name not in refs or file.size > 1300000:
                continue
            audio = sample(stream.extractfile(file).read())
            if audio:
                results.append(dict(language=language, wav=audio, reference=refs[name], file=name))
                count += 1
                if count == 5:
                    break
    print(language, count)
destination.write_text(json.dumps(results), encoding="utf8")
