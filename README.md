# Manga Pro 15 — manga-only source release

This is a complete **source tree with prebuilt JavaScript fallback bundles** based on the uploaded Manga Pro files. It is not a patch: load this folder as a separate unpacked extension. It removes the old anime/audio code and the AssemblyScript Caesar-cipher key obfuscation. It does not require any missing icon assets or jsPDF files. The vendored JSZip library is included with its license. No API keys are included.

## Quick installation (Chrome or Edge)

1. Extract the ZIP. Disable the original Manga Pro extension to prevent duplicate overlays.
2. Open `chrome://extensions` (Edge: `edge://extensions`), enable Developer mode, and choose **Load unpacked**. Select the `Manga-Pro-15` directory containing `manifest.json`.
3. Open the extension's options (right-click the extension button > Options). Enter a temporary Gemini API key or import a text file with a `[gemini]` section and your key. The first imported key is used; a session key overrides it. Session keys are temporary; imported keys are stored locally, not encrypted. Existing installation data is not automatically migrated.
4. Open a manga page, click the extension icon, select your target language, then press **Start Translation**. Confirm the upload notice. Keys are never entered into the manga site's DOM.
5. For CDN images from other origins, open Options and grant optional website access if needed. This is a broad optional permission; only grant it if comfortable. Revoke it at any time. For a restricted or unusual reader, use **Advanced Tools > Translate visible region (any rendering)**, drag a selection, then confirm. Use the main frame for screenshot capture.
6. Turn on **High detail** for dense large pages (more API calls), **Context** for previous-panel dialogue continuity (previous dialogue is sent to Gemini), and **Auto-Scroll** for lazy-loaded panels. **Slice Tall Panels** defaults on. For accessible embedded frames, use **Open embedded reader frames**; those frames have independent HUDs. Crop Area translates a selected part of an HTML image; use visible-region mode for other sources.

The checked-in `dist/` bundles work with the TypeScript/JavaScript fallback without npm or Rust. Full extension runtime was not verified in this environment: Chromium's extension manager returned `ERR_BLOCKED_BY_ADMINISTRATOR` and the extension service worker could not be obtained by the test harness. Treat this as a development release, not a production-verified release.

## Build from source

Install Node.js (20 or newer recommended) and npm. In PowerShell, run:

```powershell
npm install
npm run build
npm test
```

Only TypeScript is required as a dev dependency. The `build` script compiles `src/core.ts` and packages the retained and upgraded JavaScript browser integration. There is no Webpack or obfuscator requirement. The TypeScript source is the typed core, not a complete rewrite of every legacy JS file.

### Enable the Rust/WebAssembly core

Install the Rust toolchain from https://rustup.rs (Windows may need the Microsoft C++ build tools for native tests). Then:

```powershell
rustup target add wasm32-unknown-unknown
cargo test --manifest-path rust-core/Cargo.toml
npm run build:rust
npm run build
npm test
```

`build:rust` compiles `rust-core/src/lib.rs` with Cargo and copies the output into `dist/manga_core.wasm`; a generated config enables it. Reload the extension. The WASM loader falls back to TypeScript if the binary is absent or cannot instantiate. The Rust ABI exports `memory`, `buffer_ptr`, `buffer_capacity`, `best_row` and `overlap_min`. It uses a bounded 512 KiB scratch buffer for gutter scoring and a checked rectangle overlap calculation. Rust compiler and registry downloads were unavailable here, so the ZIP does **not** contain a compiled Rust binary and the Rust unit tests have **not** been run. The included old AssemblyScript binaries are intentionally omitted. This small kernel is not a Rust OCR model or a Rust-only browser extension. Browser decoding, rendering, hashing, queues and networking remain JS/TS; Rust acceleration may not be faster due to interop and copying. Benchmark before claiming RAM or latency improvements.

## Implemented behavior

- On-demand injection; no always-on all-site content scripts, audio permissions or WebSockets.
- Normal HTML images, responsive and lazy image URLs, readable Canvas 2D, open shadow roots; simple single CSS backgrounds rendered `100% 100%` without repetition. Explicit iframe injection where permission allows. Screenshot region fallback for rendered WebGL, SVG, complex CSS and inaccessible DOM when browser capture is permitted. Static screenshot overlays are not attached to scrolling content inside a nested reader and may drift when that reader changes; reset and recapture.
- Adaptive horizontal gutter detection, overlapping vertical or horizontal strip slicing, optional high-detail 2-D overlapping grid, normalized coordinate mapping and text-aware duplicate checks. Maximum 32 tiles and 120 accepted boxes per image; large/complex pages may require regions. Higher resolution retry for ordinary model errors.
- Gemini model discovery using the configured key and live `models` endpoint; preference for flash or lite, fallback between eligible discovered models. Direct structured JSON OCR + translation; checks for untranslated output, invalid boxes, truncated responses and partial failures. Context mode retains up to 12 recent translations per document/target language (in worker memory), included in the cache key. No guarantee of perfect OCR, language detection or model compatibility.
- One image-processing job at a time, bounded total and per-document queue, cancellation by document/tab, per-job deadline, retry budgets, cooldown/backoff, cancellation-aware fetch and delays. Already-sent provider requests may still incur charges; decoding and synchronous processing cannot be preempted. Chrome may terminate the worker, so incomplete work can be retried manually; completed translations persist in IndexedDB. No persistent resumable in-progress job checkpointing.
- SHA-256 of acquired image bytes + settings + page + optional context, IndexedDB with 350-record LRU, scoped chapter clearing, no automatic migration of legacy URL cache. Partial and empty results are not cached. Manual edits are persisted for full-image records with a valid cache key; crop-only edits without a cache record are session-local.
- 18 MiB network download ceiling, approx. 16.5 MiB base64 input ceiling, 32 MP decoded-image ceiling, 24,000 pixel dimension ceiling, pre-decode header checks for PNG/JPEG/GIF/WebP, single-image queue, smaller tile canvases and event-driven overlay updates. AVIF and uncommon image headers use visible-region fallback. Full bitmap decoding, Base64 messages and archive assembly still use RAM. `createImageBitmap` may allocate more memory than estimated. Exports compress and release each canvas, retaining compressed page data; a 128 MiB compressed export budget is enforced per accumulation (individual over-budget pages are skipped with error logs). Large pages may be rejected by design.
- Original editable bubble HUD, drag/resize/font controls and SFX styling; JSON, PDF, ZIP and CBZ export. PDF uses a small image-only writer; ZIP/CBZ use bundled JSZip. Export is limited to translated pages currently present in the DOM. No AI image inpainting or independent local OCR model in this release.
- API keys restricted to trusted extension storage and extension options, no URL query keys, consent on start, optional cross-origin host permission, anonymous image downloads, redirects rejected, selected private literal hosts blocked, bounded HTTP bodies, validated manual cache writes, no provider safety override. Browser extension code is not a secure vault; persistent keys are unencrypted, website DOM can still interfere with the HUD/overlays, and URL checks do not solve DNS rebinding. Browser permissions, provider policy and protected content restrictions still apply.

## Verification / manual test checklist

- `npm run build`: passed using installed TypeScript compiler.
- `npm test`: nine automated tests passed (geometry, input validation, content hash, gutter scoring, tile coverage, manifest, worker registration with mocked Chrome APIs, unauthorized key writes, PDF structure).
- JS syntax checks: passed. Real Chrome extension integration could not be tested because of environment policy. No live Gemini calls were made; no API key was available. Rust compilation and real website tests were not performed. No benchmark claims are made.
- On your own Chrome, first load the extension, check the service worker console for errors, and try a normal manga page. Test image translation, Stop during a request, Start again, change language after Reset, close and reopen the HUD, inspect cache hits, edit/resize a bubble, export each format, and test unusual reader layouts. For a synthetic local reader, run `python -m http.server 8000` from the project and open `http://localhost:8000/fixtures/index.html`. The privileged fetcher deliberately rejects localhost/private image URLs, so the fixture's Canvas and normal same-origin readable images can be tested directly; use screenshot selection for the CSS background if the fetcher rejects its URL. Choose a non-English target if testing the English sample. Use real sites only with permission to access the content.

## Important limitations

No browser extension can support literally every site: browser system pages, extension stores, DRM, permission-restricted frames, protected surfaces, extreme image sizes, hostile styles and custom reader behavior can prevent translation. No implementation is error-proof. This package is a substantial source upgrade with a working build, not a guarantee of every website or perfect translation. It does not contain a separate neural OCR detector, semantic polygon segmentation, generative inpainting, offline translation, permanent job resumption, or a full all-TypeScript rewrite. These are potential next steps after validating the existing workflow with live providers and actual manga readers.
