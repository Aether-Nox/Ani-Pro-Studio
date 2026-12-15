"""Drop unused attention graph outputs without changing weights or actual speech outputs.

Whisper's 12 attention maps by themselves would copy 1,296,000,000 bytes to
the CPU for every clip. We use segment timestamps, never word alignment.
This filters only top-level GraphProto.output entries. Originals are retained
locally outside the release in case the test needs the upstream layout.
"""
from pathlib import Path
import hashlib
import shutil
import mmap


def varint(buf, i):
    v = shift = 0
    while True:
        byte = buf[i]
        i += 1
        v |= (byte & 127) << shift
        if byte < 128:
            return v, i
        shift += 7


def encode(v):
    out = bytearray()
    while v >= 128:
        out.append((v & 127) | 128)
        v >>= 7
    out.append(v)
    return out


def fields(buf):
    i = 0
    while i < len(buf):
        start = i
        key, i = varint(buf, i)
        t = key & 7
        if t == 0:
            value, i = varint(buf, i)
        else:
            if t == 2:
                n, i = varint(buf, i)
            elif t == 1:
                n = 8
            elif t == 5:
                n = 4
            else:
                raise ValueError(t)
            value = buf[i:i+n]
            i += n
        yield key >> 3, value, start, i


def prune(src, dest):
    with src.open("rb") as f:
        b = memoryview(mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ))
        _, graph, first, last = next(row for row in fields(b) if row[0] == 7)
        omit, names = [], []
        for tag, value, start, end in fields(graph):
            if tag != 12:
                continue
            name = bytes(next(v for k,v,*_ in fields(value) if k==1)).decode()
            if 'attentions' in name:
                omit.append((start, end))
            else:
                names.append(name)
        if not names or names[0] not in ('last_hidden_state','logits'):
            raise ValueError(names)
        print(src.name, 'retained',len(names),'removed',len(omit))
        with dest.open("wb") as out:
            out.write(b[:first])
            out.write(encode(7*8+2))
            out.write(encode(len(graph)-sum(end-start for start,end in omit)))
            at = 0
            for start,end in omit:
                out.write(graph[at:start])
                at = end
            out.write(graph[at:])
            out.write(b[last:])


if __name__ == '__main__':
    expected={'encoder_model.onnx':'31a05a14d514440e43746fdaaa8d4e8102c9543e53c5ae1111910af142041406',
              'decoder_model_merged.onnx':'16c197b4c4702c51c767d1931a5673a10fa528bd1e79963891c97d69e0258584'}
    for name,digest in expected.items():
        path=Path('whisper-small/onnx')/name
        src=Path('node_modules/mp18runtime/fp32')/path
        if hashlib.sha256(src.read_bytes()).hexdigest()!=digest:
            raise ValueError(src)
        dest=Path('vendor/gpu18')/path
        dest.parent.mkdir(parents=True,exist_ok=True)
        prune(src,dest)
