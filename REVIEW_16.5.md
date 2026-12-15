# Manga Pro 16.5 review

## What caused the false quota message

In 16.4.8 a saved rate limit could prevent a real translation call. The code grouped unrelated keys under the same default project. It also restored a legacy pause on worker startup. A model-list failure, a preflight probe, a manually selected key or an old invalid-key record could exclude working credentials. The retry loop tried at most three credential selections, and each slice had a separate six-request ceiling. A job running short of time could even generate a local HTTP 429 error without receiving one from Google.

## Changes in this release

- The worker drops old selection, grouping and cooldown records on startup. It preserves imported keys, encrypted vault data, checkpoints and the translation cache. Existing aggregate statistics can still include past HTTP 429 responses.
- An uncached translation tries distinct imported Gemini keys in order, then the session key if different. Each operation starts fresh. Model-list tests are optional. Metadata errors allow a direct generation attempt. Network timeouts still end a stalled request.
- The extension reports the number of failed keys and grouped causes. Stop, navigation and explicit provider safety blocks interrupt the request. Cache-only recovery does not call Gemini.
- Key imports over 1,000 unique credentials are rejected before replacing the list. The old importer silently kept the first 1,000. Plaintext imports now update worker memory after storage readback.
- Batches, individual pages, slices, crops, screenshots and the local reader share the translation path. The local reader displays partial failure warnings. The settings UI no longer exposes project assignment, cooldowns or resets.
- The new live subtitle control sends tab audio to Gemini only after confirmation. It renders translation fragments, ignores synthesized output, disconnects on Stop or navigation and rejects stale socket messages after seeking. It uses the same key order for connection failures.
- The manifest, npm metadata, runtime bundles, package and usage notes now agree on version 16.5.0. Earlier changelogs, test logs and preview images remain historical.

## Remaining issues and suggestions

| Priority | Edge case | Suggested next step |
| --- | --- | --- |
| High | A real provider may reject every key. Keys sharing a Google account or project can fail together. One panel can also require several calls for model compatibility or slices. A long failing list multiplies cost and wait time across concurrent panels. | Keep working keys near the top, remove obsolete keys and set panel workers to one when diagnosing. Consider showing live attempt progress by key number. |
| High | A paused video can still have ads or other audio in the same tab. The stream stays active until stopped. | Use a dedicated tab and stop when finished. Test real source languages and verify the browser capture indicator disappears before general release. |
| Medium | Live text arrives after the provider processes speech. Reconnects and seeks can lose words. A silent but connected API may produce no text. | Measure latency on permitted sample clips. Consider an optional playback delay for prerecorded video and an audio-level indicator to distinguish silence from pending translation. |
| Medium | The overlay follows the largest playing video in the top page. Cross-origin players, multiple videos, native fullscreen, picture-in-picture and protected playback can hide captions or prevent capture. | Add manual positioning and a standalone transcript view for difficult players. |
| Medium | Existing manga overlays are marked complete by image. Changing the target language does not invalidate every visible overlay. | Use Reset Rendered Canvas before translating to another language. Track the rendered language per panel in a future update. |
| Medium | Backups include source URLs and dialogue. Clearing studio data also clears chapter progress, while offline pages, cache and automatic refresh policies have separate controls. | Review those controls before sharing a profile. Keep private backups and use the vault for imported keys. |
| Maintenance | The repository tracks 199 Cargo outputs under rust-core/target. Native builds can produce a large unrelated diff. | In a separate cleanup, ignore that directory and remove generated objects from version control. Preserve the runtime WASM in dist. |

## Verification boundary

Reviewed the application sources, settings, reader, scripts, fixtures, tests and documentation. Checked generated runtime files against the packaged ZIP. Third-party code and native build artifacts were inventoried, without an independent dependency or binary audit.

65 Node tests and 9 Rust tests passed. Edge loaded the unpacked service worker, settings and offscreen document in a fresh profile. A separate Edge smoke test used synthetic Web Audio and mocked ports. Tests covered ten-key fallback, immediate retries, mixed failures, cancellation, batching, storage migration, stream teardown and late messages. The ZIP contains 23 runtime files matching the project checksums.

No real API keys, user audio or paid requests were used. Real tab capture through a user gesture, Gemini Live access, speech accuracy, delays and protected video remain unverified. The older Python browser fixtures were not run. See the README for instructions.
