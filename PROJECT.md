# Manga Pro project map

[Getting started](README.md) · [Downloads](release/README.md) · [ARC results](docs/results/ARC3.md)

Regenerate with **python scripts/catalog.py**. Verify preserved releases with **python scripts/catalog.py --verify**.

The project root is the unpacked extension. Keep entry pages and generated runtime paths aligned with the manifest. Hidden files, including local credentials, are excluded.

## By task

| Task | Start here |
| --- | --- |
| Diagnose throttling | [Response classification](src/arc/requests.js) · [Queue recovery](src/arc/queue.js) · [47-panel test](tests/arc.cjs) |
| Debug comic translations | [ARC pipeline](src/arc/panels.js) · [Shared vision](src/v18/vision.js) |
| Adjust speech and speaker matching | [ARC audio](src/arc/audio.js) · [Caption relay](src/arc/captions.js) · [Voice matching](src/v18/voice-match.js) |
| Change UI or routing | [Popup](popup.js) · [Ink](src/ink/hud.js) · [Version launcher](src/v18/tri.js) |
| Manage local data | [Storage controls](src/ink/storage-view.js) · [Private mode](src/ink/policy.js) · [Rust codec](src/ink/storage.rs) |
| Run live comparisons | [Paid integration tests](tests/real18.cjs) · [Sample documentation](docs/results/DIALOGUE_TESTS.md) |
| Build and distribute | [Build](scripts/build.mjs) · [Package](scripts/package.mjs) · [Split models](scripts/split-models.py) · [Verify](scripts/verify18.py) |

## Install and distribute

### [release](release/)

Distribution guide and inventory

[original-files.sha256](release/original-files.sha256) · [README.md](release/README.md)

### [release/latest](release/latest/)

Current full extension, Lite, model pack and checksums

[Manga-Pro-Lite.zip](release/latest/Manga-Pro-Lite.zip) · [Manga-Pro-store.zip](release/latest/Manga-Pro-store.zip) · [Manga-Pro-Whisper-Small.zip](release/latest/Manga-Pro-Whisper-Small.zip) · [SHA256SUMS.txt](release/latest/SHA256SUMS.txt)

### [release/history](release/history/)

Versioned releases and test fingerprints

[Manga-Pro-16.8.0.zip](release/history/Manga-Pro-16.8.0.zip) · [Manga-Pro-17.0.0.zip](release/history/Manga-Pro-17.0.0.zip) · [Manga-Pro-17.1.0.zip](release/history/Manga-Pro-17.1.0.zip) · [Manga-Pro-18.0.0.zip](release/history/Manga-Pro-18.0.0.zip) · [Manga-Pro-18.1.0.zip](release/history/Manga-Pro-18.1.0.zip) · [Manga-Pro-18.2.0.zip](release/history/Manga-Pro-18.2.0.zip) · [Manga-Pro-18.2.1.zip](release/history/Manga-Pro-18.2.1.zip) · [Manga-Pro-18.2.2.zip](release/history/Manga-Pro-18.2.2.zip) · [SHA256SUMS-16.8.0.txt](release/history/SHA256SUMS-16.8.0.txt) · [SHA256SUMS-17.0.0.txt](release/history/SHA256SUMS-17.0.0.txt) · [SHA256SUMS-17.1.0.txt](release/history/SHA256SUMS-17.1.0.txt) · [SHA256SUMS-18.0.0.txt](release/history/SHA256SUMS-18.0.0.txt) · [SHA256SUMS-18.1.0.txt](release/history/SHA256SUMS-18.1.0.txt) · [SHA256SUMS-18.2.0.txt](release/history/SHA256SUMS-18.2.0.txt) · [SHA256SUMS-18.2.1.txt](release/history/SHA256SUMS-18.2.1.txt) · [SHA256SUMS-18.2.2.txt](release/history/SHA256SUMS-18.2.2.txt)

### [release/backups/before-reader-shields](release/backups/before-reader-shields/)

Verified build before live reader overlay and multi-host fixes

[Manga-Pro-Lite.zip](release/backups/before-reader-shields/Manga-Pro-Lite.zip) · [Manga-Pro-store.zip](release/backups/before-reader-shields/Manga-Pro-store.zip) · [Manga-Pro-Whisper-Small.zip](release/backups/before-reader-shields/Manga-Pro-Whisper-Small.zip) · [SHA256SUMS.txt](release/backups/before-reader-shields/SHA256SUMS.txt)

### [release/backups/before-image-access](release/backups/before-image-access/)

Verified build before image download and panel click fixes

[Manga-Pro-Lite.zip](release/backups/before-image-access/Manga-Pro-Lite.zip) · [Manga-Pro-store.zip](release/backups/before-image-access/Manga-Pro-store.zip) · [Manga-Pro-Whisper-Small.zip](release/backups/before-image-access/Manga-Pro-Whisper-Small.zip) · [SHA256SUMS.txt](release/backups/before-image-access/SHA256SUMS.txt)

### [release/backups/ink-tour](release/backups/ink-tour/)

Release before scenes and adaptive Ink controls

[Manga-Pro-Lite.zip](release/backups/ink-tour/Manga-Pro-Lite.zip) · [Manga-Pro-store.zip](release/backups/ink-tour/Manga-Pro-store.zip) · [Manga-Pro-Whisper-Small.zip](release/backups/ink-tour/Manga-Pro-Whisper-Small.zip) · [SHA256SUMS.txt](release/backups/ink-tour/SHA256SUMS.txt)

### [release/backups/ink-details](release/backups/ink-details/)

Release before the first-install tour and Ink motion settings

[Manga-Pro-Lite.zip](release/backups/ink-details/Manga-Pro-Lite.zip) · [Manga-Pro-store.zip](release/backups/ink-details/Manga-Pro-store.zip) · [Manga-Pro-Whisper-Small.zip](release/backups/ink-details/Manga-Pro-Whisper-Small.zip) · [SHA256SUMS.txt](release/backups/ink-details/SHA256SUMS.txt)

### [release/backups/ink-refresh](release/backups/ink-refresh/)

Release before session-only Experimentation and menu polish

[Manga-Pro-Lite.zip](release/backups/ink-refresh/Manga-Pro-Lite.zip) · [Manga-Pro-store.zip](release/backups/ink-refresh/Manga-Pro-store.zip) · [Manga-Pro-Whisper-Small.zip](release/backups/ink-refresh/Manga-Pro-Whisper-Small.zip) · [SHA256SUMS.txt](release/backups/ink-refresh/SHA256SUMS.txt)

### [release/backups/arc3](release/backups/arc3/)

Previous ARC 3.0 set before the timing and Ink updates

[Manga-Pro-Lite.zip](release/backups/arc3/Manga-Pro-Lite.zip) · [Manga-Pro-store.zip](release/backups/arc3/Manga-Pro-store.zip) · [Manga-Pro-Whisper-Small.zip](release/backups/arc3/Manga-Pro-Whisper-Small.zip) · [SHA256SUMS.txt](release/backups/arc3/SHA256SUMS.txt)

### [release/backups/arc2](release/backups/arc2/)

Full release set immediately before ARC 3.0

[Manga-Pro-Lite.zip](release/backups/arc2/Manga-Pro-Lite.zip) · [Manga-Pro-store.zip](release/backups/arc2/Manga-Pro-store.zip) · [Manga-Pro-Whisper-Small.zip](release/backups/arc2/Manga-Pro-Whisper-Small.zip) · [SHA256SUMS.txt](release/backups/arc2/SHA256SUMS.txt)

### [release/backups/arc1](release/backups/arc1/)

Full release set immediately before ARC 2.0

[Manga-Pro-Lite.zip](release/backups/arc1/Manga-Pro-Lite.zip) · [Manga-Pro-store.zip](release/backups/arc1/Manga-Pro-store.zip) · [Manga-Pro-Whisper-Small.zip](release/backups/arc1/Manga-Pro-Whisper-Small.zip) · [SHA256SUMS.txt](release/backups/arc1/SHA256SUMS.txt)

### [release/backups/legacy](release/backups/legacy/)

Ink, storage and pre-ARC rollback builds

[Manga-Pro-before-ARC.zip](release/backups/legacy/Manga-Pro-before-ARC.zip) · [Manga-Pro-before-storage2.zip](release/backups/legacy/Manga-Pro-before-storage2.zip) · [Manga-Pro-Ink-before-storage.zip](release/backups/legacy/Manga-Pro-Ink-before-storage.zip) · [Manga-Pro-Ink-light.zip](release/backups/legacy/Manga-Pro-Ink-light.zip)

### [release/launchers](release/launchers/)

Optional Windows GPU preferences

[Brave-RTX.cmd](release/launchers/Brave-RTX.cmd) · [Chrome-RTX.cmd](release/launchers/Chrome-RTX.cmd)

### [release/previews](release/previews/)

Interface screenshots

[Ink-control-center-dark.png](release/previews/Ink-control-center-dark.png) · [Ink-control-center.png](release/previews/Ink-control-center.png) · [Ink-dark.png](release/previews/Ink-dark.png) · [Ink-preview.png](release/previews/Ink-preview.png) · [Ink-storage.png](release/previews/Ink-storage.png) · [Ink-storage2.png](release/previews/Ink-storage2.png)

### [release/previews/ink-scenes](release/previews/ink-scenes/)

Seasonal welcome, dashboard, commands and Focus view

[scene-adaptive-subs.png](release/previews/ink-scenes/scene-adaptive-subs.png) · [scene-adaptive.png](release/previews/ink-scenes/scene-adaptive.png) · [scene-appearance.png](release/previews/ink-scenes/scene-appearance.png) · [scene-midnight.png](release/previews/ink-scenes/scene-midnight.png) · [scene-palette.png](release/previews/ink-scenes/scene-palette.png) · [scene-popup.png](release/previews/ink-scenes/scene-popup.png) · [scene-reading.png](release/previews/ink-scenes/scene-reading.png) · [scene-tip.png](release/previews/ink-scenes/scene-tip.png) · [season-autumn.png](release/previews/ink-scenes/season-autumn.png) · [season-nightfall.png](release/previews/ink-scenes/season-nightfall.png) · [season-spring.png](release/previews/ink-scenes/season-spring.png) · [season-summer.png](release/previews/ink-scenes/season-summer.png) · [season-winter.png](release/previews/ink-scenes/season-winter.png)

### [release/previews/ink-tour](release/previews/ink-tour/)

Welcome scenes, animated tour controls and compact layouts

[launcher.png](release/previews/ink-tour/launcher.png) · [options18-dark.png](release/previews/ink-tour/options18-dark.png) · [tour-390-0.png](release/previews/ink-tour/tour-390-0.png) · [tour-390-2.png](release/previews/ink-tour/tour-390-2.png) · [tour-comic.png](release/previews/ink-tour/tour-comic.png) · [tour-day.png](release/previews/ink-tour/tour-day.png) · [tour-night.png](release/previews/ink-tour/tour-night.png) · [tour-setup.png](release/previews/ink-tour/tour-setup.png) · [tour-subs.png](release/previews/ink-tour/tour-subs.png)

### [release/previews/ink-details](release/previews/ink-details/)

Ink menus, cursors, compact layouts and session fallback

[appearance-compact.png](release/previews/ink-details/appearance-compact.png) · [appearance-dark.png](release/previews/ink-details/appearance-dark.png) · [appearance-popup.png](release/previews/ink-details/appearance-popup.png) · [arc-dark.png](release/previews/ink-details/arc-dark.png) · [arc-light.png](release/previews/ink-details/arc-light.png) · [checkpoints-dark.png](release/previews/ink-details/checkpoints-dark.png) · [experimentation.png](release/previews/ink-details/experimentation.png) · [finder.png](release/previews/ink-details/finder.png) · [hud-compact.png](release/previews/ink-details/hud-compact.png) · [ink-cursors.png](release/previews/ink-details/ink-cursors.png) · [Ink-dark.png](release/previews/ink-details/Ink-dark.png) · [Ink-preview.png](release/previews/ink-details/Ink-preview.png) · [language-menu.png](release/previews/ink-details/language-menu.png) · [options18-dark.png](release/previews/ink-details/options18-dark.png) · [options18.png](release/previews/ink-details/options18.png) · [queue-dark.png](release/previews/ink-details/queue-dark.png) · [reader18-dark.png](release/previews/ink-details/reader18-dark.png) · [storage-dark.png](release/previews/ink-details/storage-dark.png) · [storage2-index.png](release/previews/ink-details/storage2-index.png) · [subtitles-dark.png](release/previews/ink-details/subtitles-dark.png)

### [release/previews/ink-refresh](release/previews/ink-refresh/)

Earlier Ink screenshots

[arc-dark.png](release/previews/ink-refresh/arc-dark.png) · [arc-light.png](release/previews/ink-refresh/arc-light.png) · [checkpoints-dark.png](release/previews/ink-refresh/checkpoints-dark.png) · [finder.png](release/previews/ink-refresh/finder.png) · [Ink-dark.png](release/previews/ink-refresh/Ink-dark.png) · [Ink-preview.png](release/previews/ink-refresh/Ink-preview.png) · [options18-dark.png](release/previews/ink-refresh/options18-dark.png) · [options18.png](release/previews/ink-refresh/options18.png) · [queue-dark.png](release/previews/ink-refresh/queue-dark.png) · [reader18-dark.png](release/previews/ink-refresh/reader18-dark.png) · [storage-dark.png](release/previews/ink-refresh/storage-dark.png) · [storage2-index.png](release/previews/ink-refresh/storage2-index.png)

### [release/benchmarks](release/benchmarks/)

Benchmark data

[storage-benchmark-brave.json](release/benchmarks/storage-benchmark-brave.json) · [storage-benchmark-chrome.json](release/benchmarks/storage-benchmark-chrome.json)


## Read and troubleshoot

### [docs/guides](docs/guides/)

Engine design and storage

[ARC.md](docs/guides/ARC.md) · [STORAGE2.md](docs/guides/STORAGE2.md)

### [docs/results](docs/results/)

Field reports and test conditions

[ARC2.md](docs/results/ARC2.md) · [ARC3.md](docs/results/ARC3.md) · [DIALOGUE_TESTS.md](docs/results/DIALOGUE_TESTS.md) · [GEMINI_RESULTS.md](docs/results/GEMINI_RESULTS.md) · [GPU_RESULTS.md](docs/results/GPU_RESULTS.md) · [READER-SITES.md](docs/results/READER-SITES.md) · [REAL_GEMINI_RESULTS.md](docs/results/REAL_GEMINI_RESULTS.md) · [V18_RESULTS.md](docs/results/V18_RESULTS.md)

### [docs/security](docs/security/)

Privacy draft and security review

[PRIVACY_DRAFT.md](docs/security/PRIVACY_DRAFT.md) · [SECURITY_REVIEW.md](docs/security/SECURITY_REVIEW.md)

### [docs/previews](docs/previews/)

Original UI screenshots

[dashboard-preview.png](docs/previews/dashboard-preview.png) · [hud-preview.png](docs/previews/hud-preview.png)

### [docs/archive](docs/archive/)

Historical build notes, updates and test logs

**Test logs**

[TEST_RESULTS.txt](docs/archive/TEST_RESULTS.txt) · [TEST_RESULTS_15.1.txt](docs/archive/TEST_RESULTS_15.1.txt) · [TEST_RESULTS_15.2.txt](docs/archive/TEST_RESULTS_15.2.txt) · [TEST_RESULTS_15.3.txt](docs/archive/TEST_RESULTS_15.3.txt) · [TEST_RESULTS_15.4.txt](docs/archive/TEST_RESULTS_15.4.txt) · [TEST_RESULTS_16.4.1.txt](docs/archive/TEST_RESULTS_16.4.1.txt) · [TEST_RESULTS_16.4.2.txt](docs/archive/TEST_RESULTS_16.4.2.txt) · [TEST_RESULTS_16.4.3.txt](docs/archive/TEST_RESULTS_16.4.3.txt) · [TEST_RESULTS_16.4.4.txt](docs/archive/TEST_RESULTS_16.4.4.txt) · [TEST_RESULTS_16.4.5.txt](docs/archive/TEST_RESULTS_16.4.5.txt) · [TEST_RESULTS_16.4.6.txt](docs/archive/TEST_RESULTS_16.4.6.txt) · [TEST_RESULTS_16.4.7.txt](docs/archive/TEST_RESULTS_16.4.7.txt) · [TEST_RESULTS_16.4.8.txt](docs/archive/TEST_RESULTS_16.4.8.txt) · [TEST_RESULTS_16.4.txt](docs/archive/TEST_RESULTS_16.4.txt) · [TEST_RESULTS_16.txt](docs/archive/TEST_RESULTS_16.txt)

**Changelogs**

[UPDATE_15.1.md](docs/archive/UPDATE_15.1.md) · [UPDATE_15.2.md](docs/archive/UPDATE_15.2.md) · [UPDATE_15.3.md](docs/archive/UPDATE_15.3.md) · [UPDATE_15.4.md](docs/archive/UPDATE_15.4.md) · [UPDATE_16.4.md](docs/archive/UPDATE_16.4.md) · [UPDATE_16.md](docs/archive/UPDATE_16.md)

**Historical notes**

[AQ_KEY_FIX_16.4.2.md](docs/archive/AQ_KEY_FIX_16.4.2.md) · [BUILD_FIX_README.txt](docs/archive/BUILD_FIX_README.txt) · [CACHE_RECOVERY_16.4.1.md](docs/archive/CACHE_RECOVERY_16.4.1.md) · [KEY_COUNT_FIX_16.4.3.md](docs/archive/KEY_COUNT_FIX_16.4.3.md) · [PREFLIGHT_16.4.6.md](docs/archive/PREFLIGHT_16.4.6.md) · [PROJECT_TREE.md](docs/archive/PROJECT_TREE.md) · [QUEUE_FIX_16.4.8.md](docs/archive/QUEUE_FIX_16.4.8.md) · [QUOTA_DIAGNOSTICS_16.4.7.md](docs/archive/QUOTA_DIAGNOSTICS_16.4.7.md) · [QUOTA_RESET_16.4.5.md](docs/archive/QUOTA_RESET_16.4.5.md) · [REVIEW_16.5.md](docs/archive/REVIEW_16.5.md) · [START_MODE_FIX_16.4.4.md](docs/archive/START_MODE_FIX_16.4.4.md)


## Edit the extension

### [.](./)

Manifest, extension entry pages, picker and build configuration

**Browser surfaces**

[capture.html](capture.html) · [gpu.css](gpu.css) · [gpu.html](gpu.html) · [inference18.html](inference18.html) · [options.html](options.html) · [options.js](options.js) · [options17.html](options17.html) · [options18.html](options18.html) · [popup.css](popup.css) · [popup.html](popup.html) · [popup.js](popup.js) · [reader.css](reader.css) · [reader.html](reader.html) · [reader.js](reader.js) · [reader17.html](reader17.html) · [reader18.html](reader18.html) · [studio-options.js](studio-options.js) · [studio.css](studio.css) · [welcome.css](welcome.css) · [welcome.html](welcome.html) · [welcome.js](welcome.js)

**Configuration and guides**

[manifest.json](manifest.json) · [package-lock.json](package-lock.json) · [package.json](package.json) · [README.md](README.md) · [tsconfig.json](tsconfig.json)

### [src](src/)

Base reader, v16 and shared services

[advanced_renderer.js](src/advanced_renderer.js) · [background.js](src/background.js) · [caption-worker.js](src/caption-worker.js) · [capture.js](src/capture.js) · [content.js](src/content.js) · [core.ts](src/core.ts) · [pcm.js](src/pcm.js) · [studio.ts](src/studio.ts) · [subtitles-ui.js](src/subtitles-ui.js) · [subtitles.js](src/subtitles.js) · [timed-captions.js](src/timed-captions.js)

### [src/arc](src/arc/)

ARC dispatch, panel pipeline, recovery queue, captions and Live audio

[audio.js](src/arc/audio.js) · [captions.js](src/arc/captions.js) · [panels.js](src/arc/panels.js) · [queue.js](src/arc/queue.js) · [requests.js](src/arc/requests.js) · [v3.js](src/arc/v3.js)

### [src/ink](src/ink/)

Ink interface, storage controls, Rust codec and archives

**Storage**

[codec.js](src/ink/codec.js) · [engine-view.js](src/ink/engine-view.js) · [index-worker.js](src/ink/index-worker.js) · [policy.js](src/ink/policy.js) · [portable.js](src/ink/portable.js) · [storage-view.js](src/ink/storage-view.js) · [storage.css](src/ink/storage.css) · [storage.js](src/ink/storage.js) · [storage.rs](src/ink/storage.rs)

**Layout and assets**

[dashboard.js](src/ink/dashboard.js) · [extras.css](src/ink/extras.css) · [extras.js](src/ink/extras.js) · [finish.css](src/ink/finish.css) · [finish.js](src/ink/finish.js) · [hud.css](src/ink/hud.css) · [hud.js](src/ink/hud.js) · [icons.js](src/ink/icons.js) · [mark.svg](src/ink/mark.svg) · [pages.css](src/ink/pages.css) · [pages.js](src/ink/pages.js)

### [src/v17](src/v17/)

Series memory and v17 translation logic

[auto.js](src/v17/auto.js) · [caption-worker.js](src/v17/caption-worker.js) · [data-message.js](src/v17/data-message.js) · [dual.js](src/v17/dual.js) · [features.js](src/v17/features.js) · [fit.js](src/v17/fit.js) · [library.js](src/v17/library.js) · [memory-options.js](src/v17/memory-options.js) · [memory.js](src/v17/memory.js) · [panels.js](src/v17/panels.js) · [pcm.js](src/v17/pcm.js) · [scan.js](src/v17/scan.js) · [subtitles-ui.js](src/v17/subtitles-ui.js) · [subtitles.js](src/v17/subtitles.js) · [timed-captions.js](src/v17/timed-captions.js) · [transfer.js](src/v17/transfer.js) · [translate-message.js](src/v17/translate-message.js) · [vision.js](src/v17/vision.js)

### [src/v18](src/v18/)

Version routing, shared media adapters, MANA v18 and GPU

**GPU and inference**

[ai.mjs](src/v18/ai.mjs) · [gpu-control.js](src/v18/gpu-control.js) · [gpu-settings.js](src/v18/gpu-settings.js) · [gpu-ui.js](src/v18/gpu-ui.js) · [gpu.mjs](src/v18/gpu.mjs) · [inference.js](src/v18/inference.js) · [strip.js](src/v18/strip.js) · [vision.js](src/v18/vision.js)

**Subtitles**

[caption-worker.js](src/v18/caption-worker.js) · [speech.js](src/v18/speech.js) · [subtitles.js](src/v18/subtitles.js) · [voice-match.js](src/v18/voice-match.js) · [voices.mjs](src/v18/voices.mjs)

**Routing and tools**

[bridge.js](src/v18/bridge.js) · [tools.js](src/v18/tools.js) · [tri.js](src/v18/tri.js)

### [rust-core](rust-core/)

Rust core manifest

[Cargo.lock](rust-core/Cargo.lock) · [Cargo.toml](rust-core/Cargo.toml)

### [rust-core/src](rust-core/src/)

Image and geometry kernels

[lib.rs](rust-core/src/lib.rs)

### [rust-v17](rust-v17/)

Strip scanner manifest

[Cargo.lock](rust-v17/Cargo.lock) · [Cargo.toml](rust-v17/Cargo.toml)

### [rust-v17/src](rust-v17/src/)

Strip scanner source

[lib.rs](rust-v17/src/lib.rs)

### [icons](icons/)

Extension artwork

[icon128.png](icons/icon128.png) · [icon16.png](icons/icon16.png) · [icon32.png](icons/icon32.png) · [icon48.png](icons/icon48.png) · [ink-day.webp](icons/ink-day.webp) · [ink-night.webp](icons/ink-night.webp) · [ink-spring.webp](icons/ink-spring.webp) · [ink-winter.webp](icons/ink-winter.webp) · [ink128.png](icons/ink128.png) · [ink16.png](icons/ink16.png) · [ink32.png](icons/ink32.png) · [ink48.png](icons/ink48.png) · [skyline.jpg](icons/skyline.jpg)


## Build and test

### [scripts](scripts/)

Build, packaging, validation and model preparation

**Build**

[build-rust.mjs](scripts/build-rust.mjs) · [build-rust17.mjs](scripts/build-rust17.mjs) · [build-storage.mjs](scripts/build-storage.mjs) · [build.mjs](scripts/build.mjs) · [build17.mjs](scripts/build17.mjs) · [build18.mjs](scripts/build18.mjs)

**Packaging and integrity**

[catalog.py](scripts/catalog.py) · [package.mjs](scripts/package.mjs) · [split-models.py](scripts/split-models.py) · [verify18.py](scripts/verify18.py)

**Model assets**

[ai18-files.json](scripts/ai18-files.json) · [arc3.mjs](scripts/arc3.mjs) · [gpu-models.py](scripts/gpu-models.py) · [gpu18-files.json](scripts/gpu18-files.json) · [image-access-hashes.json](scripts/image-access-hashes.json) · [trim-onnx.py](scripts/trim-onnx.py)

### [tests](tests/)

Unit suites, browser integrations and benchmarks

**Offline unit tests**

[arc.test.cjs](tests/arc.test.cjs) · [arc3.test.cjs](tests/arc3.test.cjs) · [core.test.cjs](tests/core.test.cjs) · [fast18.test.cjs](tests/fast18.test.cjs) · [gpu18.test.cjs](tests/gpu18.test.cjs) · [image-access.test.cjs](tests/image-access.test.cjs) · [start-mode.test.cjs](tests/start-mode.test.cjs) · [studio.test.cjs](tests/studio.test.cjs) · [v17.test.cjs](tests/v17.test.cjs) · [v18.test.cjs](tests/v18.test.cjs)

**Performance**

[bench-scan.cjs](tests/bench-scan.cjs) · [bench-storage.cjs](tests/bench-storage.cjs) · [bench17.cjs](tests/bench17.cjs)

**Live provider checks**

[real18.cjs](tests/real18.cjs)

**Fixture preparation and speech**

[browser_fixture.py](tests/browser_fixture.py) · [fleurs18.py](tests/fleurs18.py) · [live-fixture18.js](tests/live-fixture18.js) · [models18.cjs](tests/models18.cjs) · [prepare-conversations.py](tests/prepare-conversations.py) · [speech18.cjs](tests/speech18.cjs)

**Browser and integration**

[arc.cjs](tests/arc.cjs) · [arc3-opening.cjs](tests/arc3-opening.cjs) · [browser-live.cjs](tests/browser-live.cjs) · [db_migration.py](tests/db_migration.py) · [dual-smoke.cjs](tests/dual-smoke.cjs) · [gpu-browser.cjs](tests/gpu-browser.cjs) · [gpu-smoke.cjs](tests/gpu-smoke.cjs) · [image-reader.cjs](tests/image-reader.cjs) · [ink-scenes.cjs](tests/ink-scenes.cjs) · [ink.cjs](tests/ink.cjs) · [reader-sites.cjs](tests/reader-sites.cjs) · [smoke18.cjs](tests/smoke18.cjs) · [storage-ink.cjs](tests/storage-ink.cjs) · [storage2.cjs](tests/storage2.cjs) · [tour.cjs](tests/tour.cjs)

### [fixtures](fixtures/)

Local HTML, images and audio

[frame.html](fixtures/frame.html) · [index.html](fixtures/index.html) · [panel.png](fixtures/panel.png) · [speech18.wav](fixtures/speech18.wav)

### [vendor](vendor/)

Third-party libraries and licenses

[JSZip-LICENSE.md](vendor/JSZip-LICENSE.md) · [jszip.min.js](vendor/jszip.min.js)

### [vendor/ai18](vendor/ai18/)

Shared offline models and inference runtime

### [vendor/gpu18](vendor/gpu18/)

Voice and optional Whisper Small models

### [dist](dist/)

Generated runtime bundles. Rebuild from source.

### [node_modules](node_modules/)

Development dependencies and disposable test media

### [rust-core/target](rust-core/target/)

Generated Cargo output
