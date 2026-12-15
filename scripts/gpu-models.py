"""Fetch fixed local ONNX weights and model configuration for v18.gpu."""
import hashlib
import json
import pathlib
import time
import runpy
import urllib.request

TARGET = pathlib.Path("vendor/gpu18")
MODELS = [
    ("Xenova/whisper-small","2d67713f236afa48a18992566e7647f6ca848e13","whisper-small",
     ["onnx/encoder_model.onnx", "onnx/decoder_model_merged.onnx",
      "added_tokens.json", "config.json", "generation_config.json", "normalizer.json",
      "preprocessor_config.json", "special_tokens_map.json", "tokenizer.json", "tokenizer_config.json"]),
    ("onnx-community/wespeaker-voxceleb-resnet34-LM","6a61a1833ff2583aabeba044f5c8221f00b67ceb","speaker",["onnx/model.onnx"]),
]
def get(url):
    for n in range(3):
        try:
            with urllib.request.urlopen(url, timeout=120) as stream:
                return stream.read()
        except Exception:
            if n == 2: raise
            time.sleep(2)

for repo, revision, dest, files in MODELS:
    meta=json.loads(get(f"https://huggingface.co/api/models/{repo}/revision/{revision}?blobs=true"))
    assert meta["sha"] == revision
    entries={item["rfilename"]:item for item in meta["siblings"]}
    for name in files:
        where=pathlib.Path('node_modules/mp18runtime/fp32') if dest=='whisper-small' and name.endswith('.onnx') else TARGET
        output=where/dest/name
        entry=entries[name]
        data=output.read_bytes() if output.exists() else get(f"https://huggingface.co/{repo}/resolve/{revision}/{name}")
        digest=hashlib.sha256(data).hexdigest()
        if "lfs" in entry:
            if digest!=entry["lfs"]["sha256"]: raise ValueError(name)
        elif hashlib.sha1(b"blob %d\0"%len(data)+data).hexdigest()!=entry["blobId"]: raise ValueError(name)
        output.parent.mkdir(parents=True,exist_ok=True)
        if not output.exists(): output.write_bytes(data)
        print(dest, name, digest,flush=True)

runpy.run_path('scripts/trim-onnx.py',run_name='__main__')
