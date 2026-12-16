# Manga Pro 18.0.0 verification

Tested on 15 December 2026 in Windows and headless Microsoft Edge. The [release](../../release/history/Manga-Pro-18.0.0.zip) contains 72 verified files, including the local models. Its size is 150,062,357 bytes and its SHA-256 is `e74a4e8f4227feb8ace2a7aed4edaecccbf0e2559774a376aaac789d1b1ff01f`.

## What the measurements show

For typical tall manhwa, start with automatic concurrency, slicing enabled and deep scan off. For video, try Timed captions first. A matching existing track preserves the site's text and timing. Local Whisper is optional and can lag on slower hardware. Cloud services and a target-language caption track remain independent of the local speech model.

### Manhwa benchmark

Six runs per layout and version alternated between two tabs in a single isolated browser. Each run used three new 600 × 12,000 canvases, a simulated 300 ms Gemini response with eight boxes per call, six synthetic keys and the real browser queue, image preparation, validation and overlay renderer. All runs peaked at six simultaneous requests. Time is measured from Start to completion of all three panels.

| Layout | v17.1 median | v18 median | Requests per run | Interpretation |
| --- | ---: | ---: | ---: | --- |
| Continuous artwork | 2,054.5 ms | 1,896 ms | 18 → 15 | 7.7% less elapsed time and 16.7% fewer requests |
| Wide solid gutters | 1,520 ms | 1,515.5 ms | 15 → 15 | Essentially tied |

The continuous case ranged from 1,634 to 3,269 ms on v17.1 and from 1,582 to 3,098 ms on v18. Timing variation is substantial. Test assertions check row coverage, overlap, tile size, corners, existing gutters and geometry. The fixed eight-box response tests processing cost. It cannot establish how many real speech bubbles Gemini would find. Tests used the same model delay regardless of response length. Model reasoning time, network throughput, rate limits and real comic translation quality were outside this benchmark.

### Subtitles and language quality

- The packaged matching-track test reached ready in 32 ms, exported unchanged text and timestamps, and made zero Gemini calls. The fixture had two preloaded captions. Network-loaded subtitle files can take longer.
- The simulated cloud look-ahead test used a tone followed by a pause. V18 sent 3.4 seconds of source material compared with 3.6 seconds on v17.1. Ready times in the packaged run were 1,016 ms and 992 ms respectively. This test showed no wall-clock speedup. Reducing the opening batch can add requests.
- A deliberately wrong quantity in a Korean comic and one in a Japanese timed track were corrected in separate tests using simulated responses. Checks covered the corrected reading, unchanged neighboring text and unchanged cue times. A failed or lower-quality retry keeps the first reading. These tests measure correction logic, not general translation accuracy.
- Whisper Base recognized the generated English sentence exactly when tested directly, through local 2× look-ahead with SRT export, and through a generated audio stream with a simulated capture grant. Silent PCM produced zero cues. The direct 3.48-second fixture took 4.41 seconds cold and 3.32 seconds warm. Live processing must also collect speech and may lag or drop older windows. No microphone or real user tab audio was used.

### Local speech model selection

The comparison used five Japanese and five Korean recordings from the [Google FLEURS test split](https://huggingface.co/datasets/google/fleurs) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The first five eligible 3–10 second recordings in each archive were converted to 16 kHz mono PCM. The model received the language. No transcripts were used as prompts. The runs used a single CPU WebAssembly thread. The metric sums character insertions, deletions and substitutions divided by the number of reference characters after NFKC normalization, lowercasing and removing punctuation, spaces and symbols. It can reach or exceed 100% with repetitive output. It also counts many differences between numbers written as words and digits.

| Quantized Whisper | Japanese errors / 155 characters | Korean errors / 170 characters | Total inference for 82.86 s audio |
| --- | ---: | ---: | ---: |
| Tiny | 155 (100%) | 120 (70.6%) | 23.83 s |
| **Base, included** | **38 (24.5%)** | **39 (22.9%)** | **39.93 s** |
| Small | 27 (17.4%) | 18 (10.6%) | 124.26 s |

Base processed these recordings in about half their duration. Small had fewer errors but could not keep up in this CPU test. These are model-selection measurements before the final repeated-token guard. The recordings are read speech, not a representative test of anime, overlapping voices, music, translation, or subtitle synchronization. The small sample does not establish a population error rate. FLEURS files and alternate models are excluded from the release.

### Local image models

In the CPU test PaddleOCR returned no regions on an unlettered gradient and one region covering the known lettering after text was drawn. Detection took 821 ms on first load and 166 ms on the next image. LaMa reduced mean absolute channel error against the known background from 13.02 to 0.76. Repair took 14.2 seconds on this run and about 52 seconds on an earlier run. It runs only on request. These simple fixtures do not measure recognition of dense vertical Japanese or restoration of detailed artwork. Hardware WebGPU performance remains unmeasured.

## Compatibility and release checks

- 115 JavaScript tests passed. Both Rust suites passed, with 11 tests in total.
- The release test extracted the ZIP to an isolated temporary profile, restricted host permissions to the local fixture, injected only synthetic audio for the capture test, and mocked Gemini responses. It exercised switching among all three versions, separate data stores, six simultaneous keys, series memory and character profiles, actual local detection, manual repair and Undo, compact responses, selective correction, subtitle export, cache replay and PNG/CBZ imports. The original browser suite also passed its Russian, timing, seek and audio checks.
- The older Python browser fixtures were exercised through an equivalent local JavaScript Playwright harness because Python Playwright was unavailable. The database upgrade preserved bookmarks, panel cache and checkpoints. Appearance, mask rendering, cache-only restoration, minimizing and local import checks passed.
- Cancellation coverage includes a late speech reply after seeking and an unrelated image job that must survive speech cancellation. The local audio path sends text only when translation is requested and stops on a recognition failure.
- All original runtime files match [v16.8](../../release/history/Manga-Pro-16.8.0.zip) and [v17.1](../../release/history/Manga-Pro-17.1.0.zip). Only the shared manifest and three popup files changed among the files in the v17.1 archive. The v18 worker, reader, controls, local models and version router are additional files. Host and extension permissions are unchanged.
- No real Gemini key, paid competitor, real tab permission prompt, production video site, DRM stream, independent translation reviewer or hardware GPU benchmark was used. Industry leadership and universal quality improvements have not been demonstrated.

## Repeating the tests

Run `npm test`, `npm run package` and `python scripts/verify18.py` at the project root. For Edge tests, provide `playwright-core`, set `CHROMIUM_PATH` to the browser executable and set `MANGA_EXTENSION_TEST=1`. Run `node tests/browser-live.cjs` with the following environment options in separate sessions.

| Options | Test |
| --- | --- |
| `MANGA_RELEASE=1`, `MANGA_PAINT=1`, `MANGA_FAKE_LIVE=1` | Packaged extension with optional full repair and generated tab stream |
| `MANGA_BENCH=compare` | Alternating v17.1 and v18 manhwa runs |
| `MANGA_MODELS=1` | Direct CPU model fixtures |
| `MANGA_SPEECH=1` | Run `python tests/fleurs18.py` first to fetch public test samples, then evaluate the bundled speech model |

Other speech models can be tested by setting `MANGA_ASR_COMPARE` to `tiny` or `small` with the corresponding local Transformers.js model files under `node_modules/mp18runtime/<size>`. This changes the temporary test copy only. Model source details appear in the [third-party notices](../../vendor/ai18/NOTICE.md).
