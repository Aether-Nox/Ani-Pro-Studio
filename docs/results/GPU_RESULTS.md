# Manga Pro 18.1.0 · v18.gpu

Tested on Windows with a Core i5-13500H, 16 GB RAM and an NVIDIA RTX 4050 Laptop GPU with 6 GB VRAM. Chrome and Brave were tested in disposable profiles. See [installation and settings](../../README.md#using-v18gpu) and the [v18.0 results](../../docs/results/V18_RESULTS.md). The original readers remain selectable. No extension permissions were added.

## Speech recognition

The test used the same ten [Google FLEURS](https://huggingface.co/datasets/google/fleurs) recordings as the v18 comparison, five Japanese and five Korean. The input language was specified and the models received no reference text. The metric is the total number of character insertions, deletions and substitutions divided by the total reference characters after NFKC normalization, lowercasing and removal of spaces, punctuation and symbols. Lower is better. Digit and spelling variations can count as errors.

| Speech model | Japanese, 155 characters | Korean, 170 characters | Worker time for 82.86 seconds of speech |
| --- | ---: | ---: | ---: |
| Standard v18 Whisper Base, quantized CPU, previous Edge run | 38 errors (24.5%) | 39 errors (22.9%) | 39.93 s |
| Whisper Small, Brave on RTX | 25 errors (16.1%) | 15 errors (8.8%) | 16.71 s |
| Whisper Small, Chrome on RTX | 25 errors (16.1%) | 15 errors (8.8%) | 19.85 s |
| Whisper Small, Chrome on integrated Intel graphics | 25 errors (16.1%) | 15 errors (8.8%) | 42.57 s |

Each GPU row is a separate sequential run including model loading. The CPU baseline used a different browser and model. This compares the two configurations as tested. For NVIDIA, loading took 4.72 s in Brave and 6.05 s in Chrome. The first clip took another 2.02 and 2.48 s respectively. Median worker time over the remaining nine clips was 1.16 s in Brave and 1.24 s in Chrome. Intel took 3.42 s per warm clip. Other GPU workloads, laptop power settings and model eviction can change these numbers. The **GPU settings** test uses a different short English sentence and reports the first and second passes on your browser.

These samples are read speech. They do not establish accuracy for anime, noisy streams, mixed languages, songs or dialogue over music. Recognition precedes translation. Real video latency includes buffering, recognition, translation when requested and display. Local Live groups 2.4–5 seconds of sound per window. Look ahead uses silent 2× playback and can pause briefly on startup or after a seek. Timed captions use existing cue times where available. The tests cannot establish zero latency or rank translation quality against paid products.

### Model choices

- [Whisper Small](https://huggingface.co/Xenova/whisper-small) runs locally in full precision through WebGPU. Half precision returned empty transcriptions in testing. The export drops unused attention outputs, saving about 1.3 GB of encoder output per clip. Weights and segment timing remain intact. There is no word-level alignment. If the GPU fails, the recognizer switches to local Whisper Base for that session.
- [WeSpeaker](https://huggingface.co/onnx-community/wespeaker-voxceleb-resnet34-LM) runs in a separate CPU worker alongside Whisper. It assigns up to eight anonymous numbers per session. Voice analysis gets up to 60 ms after recognition to finish. Late, short or ambiguous samples can go unlabeled. The checks cover normalized vectors from recorded speech, matching and rejection rules, a synthetic single voice and exported labels. There was no labeled multi-speaker accuracy benchmark.
- The settings test uses a bundled sample and warms both models. Opening v18.gpu on a video can start loading the selected models. No user audio is needed for warm-up. GPU speech weights expire after five minutes idle. Actual speaker data is discarded when a session ends.
- Gemini still reads and translates comic images and translates speech transcripts when required. This leaves the local GPU available for recognition and vision. There is no additional local Gemma or GPT-OSS language model. See [model credits](../../vendor/gpu18/NOTICE.md).

## Manhwa

In Brave, three continuous 600 × 12,000 strips completed in a median **1,578.5 ms** in v18.gpu versus **1,865.5 ms** in v18, a **15.4%** reduction. The continuous layout took 12 requests instead of 15. Six runs per version alternated order. The fixture used six synthetic keys, a simulated 300 ms service delay and eight translated boxes per request. The browser ran real preparation, scheduling, validation and overlay drawing. This is a synthetic throughput test. There were no paid requests, human translation ratings or guarantees of the same gains on a real chapter.

The savings come from taller slices and reuse of identical requests, independent of the graphics adapter. The optimizer only changes eligible 480–1,000 pixel wide strips when it can remove a slice, retain overlap and preserve image width. It keeps verified blank gutters and disables the larger layout for High detail. Larger inputs can still affect the provider's response quality. Compare difficult pages with High detail. Browser canvas variation can prevent blank detection and reuse. Brave returned 256 changed bytes from a solid white canvas in a v17.1 test. The strict older code therefore sent it for confirmation. No privacy settings were changed.

An integration test sent three identical panels with matching settings and got one generation request. The character check validated the visual profile prompt and the tooltip from a simulated speaker selection. Recognition depends on the supplied descriptions, the panel and Gemini. It can be wrong. No automatic identity matching relates comic characters to real voices.

## Final extension checks

The packaged GPU reader passed in Chrome and Brave on NVIDIA. These checks used a fresh isolated test profile, the bundled synthetic English recording, simulated Gemini replies and the actual WebGPU and voice workers. The SRT contained the recognized sentence and [Voice 1] in both browsers. The earlier cold voice model sometimes missed its first label. The settings test now warms both models. The reader can still omit late labels to prioritize speech.

| Browser | Settings test, first pass | Settings test, warm pass | Local Look ahead recognition |
| --- | ---: | ---: | ---: |
| Chrome on RTX | 7,592 ms | 716 ms | 1,064 ms |
| Brave on RTX | 7,733 ms | 789 ms | 1,074 ms |

Both browsers also passed profile hint rendering, one-request reuse for three identical panels and switching back to v18. The full automated suite passed 122 JavaScript tests and 11 Rust tests. The Brave regression suite confirmed that two separate simulated models agreed on a blank panel when the browser altered its pixels. The 12,500-pixel strip retained full coverage with six overlapping slices when blank gutters could not be verified. The tests used synthetic credentials and simulated Gemini responses.

## Release integrity

The [GPU ZIP](../../release/history/Manga-Pro-18.1.0.zip) contains 90 runtime files (1,145,585,150 bytes). Its SHA-256 is `9484c0804582a1dda7dc668ea8f90cc91cecddd0a557ba261082323af7899631`. Verification also matched the v16.8 and v17.1 engines to their archived bytes. The manifest and shared version picker changed. Standard v18 shares parts of its runtime with the GPU option. The [standalone v18.0.0 build](../../release/history/Manga-Pro-18.0.0.zip) retains its original checksum.

## Reproduction

- Run `npm test` and `npm run package` from the project directory. `python scripts/verify18.py` checks ZIP contents and hashes against the working files, model lists, permissions and archived v16.8, v17.1 and v18.0 builds. The two Rust test projects are `rust-core` and `rust-v17`.
- Browser checks require `playwright-core` and a compatible browser. Run `python tests/fleurs18.py` to prepare the optional test recordings, then `node tests/gpu-browser.cjs brave chrome` for the speech worker benchmark. Set `GPU_HIGH=1` to request high-performance graphics or `GPU_VOICES=1` to inspect speaker embeddings. The recordings stay outside the ZIP.
- For extension checks use `node tests/browser-live.cjs` with `CHROMIUM_PATH` pointing to the executable, `MANGA_EXTENSION_TEST=1` and `MANGA_RELEASE=1`. Chrome also needs `MANGA_CHROME_TEST=1` for the temporary test profile. Use `MANGA_GPU_ONLY=1` for the GPU smoke test or `MANGA_BENCH=gpu` for the strip comparison. Leave both unset and set `MANGA_FAKE_LIVE=1` for the older reader and local audio checks. These tests restrict the test copy to a local fixture and use simulated Gemini credentials and responses.
- The bundled model files are ready to use. For maintainers, `scripts/gpu-models.py` fetches pinned weights and invokes `scripts/trim-onnx.py`. The release build checks the results against `scripts/gpu18-files.json`.
