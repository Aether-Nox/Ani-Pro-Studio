# ARC and MANA

## Launch and recovery

Extract a release into the same extension directory you have been using. Keep your extension installed and reload it from the extensions page after saving work. Refresh previously opened comic and video tabs. Avoid uninstalling, which can remove the extension's local records. The Lite archive contains ARC. The optional Whisper Small overlay is only needed for the larger GPU model.

Open the toolbar, choose **ARC 3.0**, then **Open ARC 3.0**. Choose **ARC 2.0** to use the previous version and its results. To switch back, choose **MANA**, then the version you used before. The family preference persists locally. The switch takes effect on a web page when you launch an engine. Changing engines reloads the tab and stops active work. A local v18 reader takes the family preference when the reader opens. Automatic chapter resume records the chosen engine when you save the rule. Existing rules retain their previous choice.

Panel and timed video cache identities include ARC's profile. A chapter translated with MANA may incur new API calls when translated with ARC. Cache-only restore makes no translation requests. Use the original engine for old cached output. ARC and v18 share the vault, glossary, user preferences, bookmarks, series memory, chapter progress and storage controls. Private mode and deletion operate through the same storage layer. ARC does not migrate or delete old records on installation.

## ARC 3.0

The [measurements and limitations](../results/ARC3.md) separate live translation delay, buffered timing, cached results and provider failures.

- **Sync** favors local timed captions. Leave the spoken language on Auto and enable the matching caption option. An explicit source language requests that source. When available, translation of a source caption track sends text with timing retained locally. If neither path fits, Sync needs a seekable file with readable audio. It never switches to tab capture automatically.
- **Audio preparation** allows two different cloud requests to overlap. The extension processes replies in playback order and discards both on seek or stop. It checks quiet frames at the start of a clip to refine timing. Playback may pause for a slow response. A hold ends after 45 seconds and the player attempts to resume. Select Live for continuous playback or if the site restricts access to media.
- **Comics** shares exact duplicate in-flight work only within a single run and document. Independent missing bubbles can be repaired in pairs within the existing request pool. After repeated timeouts or HTTP 503 on the same model, the next lease can try the alternate model first. A model that returns an unusable crop is skipped for that crop during the current request. When a fallback is unavailable the partial panel remains retryable. The previous HTTP 429 recovery remains in effect for rate-limited panels.
- **Storage** distinguishes ARC 2.0, ARC 3.0 and MANA caches. New entries use the same overall retention policy. Save important edits and exports. Return to the earlier engine to restore earlier translations. Clearing shared data and cache eviction can affect all versions.

## What runs where

- The new code in **src/arc** owns Gemini request dispatch, comic scheduling, caption session handling and the cloud audio socket. The build binds this code into the existing worker so the keys, cancellation, API and decoded memory limits stay coordinated across tabs. ARC reuses the v18 editor, local Whisper adapter, image processing, validation, voice matching, Rust/WASM helpers and storage. MANA retains the existing version bundles. Choose MANA for experimental multi-image batching or v18.gpu.
- Image workers pick up the next slice when a slot opens. Checkpoint commits overlap processing. Results merge in page order. A cold request can use the model alias immediately. Model incompatibility, bad responses and refused keys have bounded fallbacks. Provider safety blocks stop retries. No key quotas or reset timers are stored.
- The comic prompt asks for exact source text, distinct bubbles, preserved figures and Japanese or Korean reading context. The worker checks geometry and performs targeted review for suspect lines. These checks cannot resolve all OCR, pronoun or speaker ambiguities. Confirmed empty regions and unverified output have distinct completion states.
- Live cloud capture uses an extension audio document. The worker issues a single-use Gemini grant through a session-bound port. The browser audio worklet produces 20 ms PCM frames. Sending them directly from that document removes approximately 50 worker messages per second during continuous audio. Audio still goes to Gemini when cloud capture is confirmed. Pending audio is bounded to 60 frames, and frames older than 1.2 seconds are discarded. A slow connection can cause gaps. A seek invalidates the old socket, grant and queue. Voice matching remains optional and local.
- Timed caption text uses a single request at a time. ARC 2.0 also processes Look ahead sequentially. ARC 3.0 can overlap two cloud audio clips. A matching native track avoids translation calls. Text translation keeps source cue IDs. The timed translator can ask for a short correction when a number or name looks wrong. A separate request may cost more. For video with an accurate timed track, prefer that track for consistent synchronization.
- The website gets no saved credentials, Gemini grant or direct API access from ARC. No new browser permissions, external proxy, kernel driver, power plan or OS changes are required. A person with control of the browser profile or extension runtime is outside this separation. Translated overlays are visible on the page.

## ARC 2.0 recovery

Rate limiting and authentication failures take different paths. A throttled run reduces parallelism, lets active work drain and defers affected panels. ARC considers a provider delay in Retry-After or structured retry metadata, waiting up to two minutes within the active run. Without a hint it allows a short 1.5 second pause. It never assigns projects or persists a key quota or reset. A daily limit or a longer requested wait leaves progress available for Start. Stop cancels the wait. If the same panel fails twice, ARC can check an independent pending panel when ordered context is off. This avoids an endless retry loop. Actual provider failures, sensitive content or ambiguous text can still leave work incomplete.

The activity log separates primary generations, recovery crops, quality reviews, empty checks, compatibility retries and other fallback attempts. HTTP 429 counts overlap those categories. A fallback after a 503 or timeout has a shorter request deadline. The first image attempt can still take 45 seconds. A timed-out request may still incur provider usage. In Live, ARC waits for audio capture and the socket before showing Listening. Additional speaker clusters beyond two require corroboration. Uncertain speakers can remain anonymous or unlabeled.

[ARC 2.0 live tests and limitations](../results/ARC2.md)

## Earlier ARC 1 packaged Lite measurements

The Chrome and Brave tests each alternated MANA v18 and ARC on 12 paired synthetic Korean strips per engine. Each strip was 420 × 23,700 pixels and produced 15 slices. Each run used six simulated keys and exactly 15 generation calls. Responses were delayed by 170 ms for the first call and 25 ms for the others. The timer covers the request from the isolated script through the response, including browser messaging, image processing and cache work. It excludes fixture drawing, canvas export and final overlay painting.

| Browser | MANA median (range) | ARC median (range) | Median reduction |
| --- | ---: | ---: | ---: |
| Chrome | 305.5 ms (293–319) | 289 ms (279–330) | 5.4% |
| Brave | 288.5 ms (277–301) | 281 ms (274–315) | 2.6% |

The ranges overlap. The slowest ARC runs took longer. Network overhead, actual speech-to-caption latency, translation quality and GPU throughput were outside this benchmark. The Live fixture used a browser audio graph and worklet with a generated tone, simulated capture permission and a fake WebSocket. It checks routing and stale responses. It cannot measure recognition quality. No account credentials or paid API calls were used.

## Reproduction

Run **npm test** for the unit suite. Build the archives with **npm run package** and **python scripts/split-models.py**. Verify the archived versions, release file list and permissions using **python scripts/verify18.py**.

With playwright-core on the Node module path and CHROMIUM_PATH pointing at Chrome or Brave, run **node tests/ink.cjs** with MP_ARC_TEST=1, MP_LITE_TEST=1 and MP_ARC_BENCH=1. Add MP_ARC3_TEST=1 for ARC 3.0. The test uses a disposable profile, loopback host permissions and mock credentials. Run **node tests/browser-live.cjs** in Brave with MANGA_EXTENSION_TEST=1, MANGA_RELEASE=1 and MANGA_FAKE_LIVE=1 for the full MANA regression suite.
