# Security review and publishing checklist (developer review, not independent audit)

## Implemented controls
- MV3 on-demand injection, confirmed tab-only audio capture, optional broad host permission; activeTab/scripting/storage/tabCapture/offscreen and fixed Gemini host. Trusted-context storage access, options-only credential and analytics messages, runtime sender ID validation. Browser extension pages are the trust boundary; content scripts still interact with untrusted site DOM.
- Vault uses native Web Crypto, AES-GCM authentication, random salt and nonce and bounded KDF inputs. Plaintext local imported list replaced on explicit successful encryption. Browser-session plaintext is necessary while unlocked. Do not compile secrets into WASM.
- Batches use the same credential, owner, model and language. The worker can retry with another configured key. Image text treated as untrusted instructions; model output validated and displayed using textContent or Canvas.
- Image limits, pixel reservations, bounded local archive extraction, no extraction to disk, cache import checks, bounded search results. Heuristic image header checks and CSS/UI isolation are not comprehensive decoder or adversarial website defenses. JSZip's metadata can be malformed; actual extracted byte counts also limited. 
- No runtime remote executable code. External custom fonts are existing opt-in data loads; default third-party font import removed. Build allowlist excludes source/test/toolchain/keys/local cache. SHA-256 manifest verifies file integrity only, not authenticity; use store signing and independently signed releases where needed.

## Residual risks
- Client code and WASM can be inspected/decompiled. A private backend is required for genuine proprietary algorithm secrecy; none is deployed here. No post-quantum custom cryptography.
- Local history/cache/backups and saved images are not encrypted. Vault protects imported API credentials only; session keys are exposed to compromised trusted runtime or system malware. No secure erase guarantee. Users must manage backup privacy.
- Arbitrary web image acquisition is permission-gated, credentials omitted and redirects restricted. Hostname validation does not guarantee DNS rebinding protection. Full SSRF threat modeling and cross-frame authorization testing required before publication.
- Browser extension must remain transparent to review, with a single well-described purpose; verify current Chrome Web Store requirements, third-party licenses, privacy disclosures, API terms, dependency CVEs and full integration testing before submission. No independent audit, no live provider test, no actual store submission.

## Video subtitles and credential handling
A top-frame port owns the session. Capture requires an active web tab and user confirmation. Timed modes use the visible player's clock and send either existing track text or clips from a separate browser-readable media source to the worker. They use a bounded amount of previous translation context. These modes do not capture the tab. Only the v16 and v17 PCM worklets are web-accessible. The picker selects which reader is injected. The three versions share the credential vault and use separate translation databases. Optional v17 and v18 timed subtitles and series terms are stored unencrypted. For cloud live tab capture, only the worker requests Gemini single-use tokens. The offscreen document streams audio over a separate port. The extension discards late responses from replaced sockets. Verify real browser capture, permissions, teardown, tab navigation, vault locking, billing exposure and provider processing before publishing. On-page controls can be obscured by websites.

Detailed credential management is restricted to the extension options origin; public HUD status exposes counts and state, not raw keys. The optional dynamic-script resume feature is default-off, checks the exact document URL and requires prior host permission and explicit user choice to upload on refresh. Unpacked extension tests use an isolated profile and simulated provider responses. Real credential validity, profile migration and an independent security audit remain unverified. Cached data includes text and URLs, not secrets.

## Local inference in v18

The offscreen extension page checks the extension sender and rejects requests from tabs. Only the service worker forwards inference jobs to it. The model workers get pixels or speech samples, never credentials. Local speech uses a separate capture port with a per-session ID. Stopping the session drops pending work. V18 never retries local transcription failures using the cloud audio path. Native matching track playback skips credential access. Cloud live capture requires the one offscreen document and can interrupt local image services. Model work can consume substantial RAM and CPU. Packaged models and the runtime are checked against the release allowlist. No new host permissions are required.


## v18.gpu

The GPU option shares v18 settings, storage and series memory. It adds no manifest permissions. Local model loading uses packaged files with build-time hash checks. Production speech recognition has no remote model fallback. The synthetic speech test runs from the extension GPU settings page. Local transcription can still send recognized text to Gemini for translation. Confirmed cloud audio processing remains a separate choice.

Preload can consume GPU memory before audio capture begins. Optional WeSpeaker vectors and cluster centers are session data. Exported or cached labels can persist. Profile appearance descriptions count as prompt data. Gemini's proposed speaker index is restricted to the selected list. Uncertain matches should be treated as suggestions. In-memory request reuse is limited to the same run, tab, frame and request context. Optional browser launchers are external to the extension and set a process-wide GPU preference for the browser session.

## v18.2 audio

The shared v18 offscreen document now hosts either a local tab capture or a confirmed cloud capture. The service worker rejects audio from tabs, unrelated sessions and stale seek epochs. The 40 ms cloud worklet runs inside the extension and is not exposed to websites. An unsent queue is limited to 30 frames. The model lookup time budget and the last working subtitle key order are transient session behavior. They create no stored key restrictions.
