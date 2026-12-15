# Manga Pro 16.4 — quota, recovery and reading studio

## Upgrade on Windows

1. In 16.3, export a cache backup from Storage & privacy. Keep a backup of your existing project folder. Stop translation and close the extension's settings/reader tabs before reloading. Do not uninstall it: keep the same extension ID and directory.
2. Extract the update ZIP into `D:\Project-Git\Manga-Pro-15` (the directory containing `manifest.json`). Overwrite the supplied files. The update intentionally excludes your icons, `dist/manga_core.wasm`, `dist/wasm-config.js`, credentials and existing data.
3. Run `npm install`, `npm run build`, `npm test`. The Rust source/ABI is unchanged from 16.3. If you have not built the 16.3 Rust core, run `npm run build:rust` before `npm run build`.
4. Reload the existing extension at chrome://extensions and refresh your chapter. The database gains a resume store (v3 -> v4); old cache key identity is unchanged. Do not erase the cache to test this upgrade.
5. Open Control Center -> Credentials; reimport keys.txt if your previously saved list is incomplete. Encrypted vault users must unlock it (or enter its passphrase for replacement). The temporary key is now a fallback only when there are no saved keys.

## Credentials and quota

- Saved keys are deduplicated (maximum 1,000). Import reports format-valid keys, duplicate tokens, rejected tokens and over-limit keys. Format validity is not proof of access.
- Test imported keys makes sequential model-list requests (four per bounded message); active cooldown groups are skipped. It reports access verified, invalid/denied, or unknown. It does not generate translated content or prove remaining generation quota.
- Keys default to one conservative unassigned project group. In Credentials, assign the **actual Google Cloud project ID** for each key, and select that project. IDs are user-supplied, not automatically verified by Gemini. Automatic mode distributes work among eligible credentials within the selected group, health-weighted round-robin; invalid/denied credentials are excluded. A bounded retry can replace an invalid credential within that group. No automatic cross-project switching to defeat quota limits.
- Rate-limit gates are scoped to the selected project, persisted across service-worker restarts. Existing legacy hard cooldowns are conservatively respected until they expire. An active group cooldown cannot be reset by reassigning a key. A 429 stops generation in that group; cache restore remains available. Google applies quotas per project and model, not independently per key. See https://ai.google.dev/gemini-api/docs/rate-limits and AI Studio for official limits.
- Diagnostic counters are locally observed generation requests, HTTP successes, failures, quota responses and average latency, not official usage across other clients or actual remaining allowance. A key test can pass while generation quota is exhausted. Existing v16 metrics are retained; the new HTTP success rate starts from v16.4 observations.
- Existing AES-GCM vault remains compatible. Only trusted extension options can access detailed key management. Key IDs for persisted diagnostics are SHA-256 fingerprints, not raw credentials. A master passphrase cannot be recovered.

## Resume and chapter state

- The chapter HUD now shows saved key count, eligible/ready count, status and original chapter progress. Start during a known hard quota stop automatically runs cache-only restoration, not generation.
- Open Chapter checkpoints for status cards (up to 500 discovered panels). Partial results get priority when context mode is off. Pick a card or enter a panel number to resume from that position. Original order is preserved for context mode. Successful slices continue to be saved and reused from IndexedDB. Cards are advisory: actual cache hits still require matching image content and translation settings.
- The Resume & checkpoints tab exports a whole resume backup or one chapter's cached panels/slices plus metadata. Import merges rather than overwriting existing records. Backup JSON is bounded and includes no keys or automatic upload permissions. Large global backups may exceed 24 MiB; use individual chapters.
- Optional refresh policy (off by default): Restore cache only, or Restore and resume translation. Grant optional site access in Control Center first, then explicitly opt in for an exact chapter URL in the HUD. Automatic resume disables ordered context mode, uses the recorded language/model/slicing/detail settings, and still respects quota. Chrome registers an origin-level content script, which checks the exact chapter URL before acting. Disable the policy in HUD or Control Center; revoking website access also disables policies. Max 50 opted-in chapters. Not a background task when the browser is closed. Dynamic readers may discover different panels after refresh.
- Clear cache is destructive and now requires confirmation; do not clear it just to resume. Recent chapters and scrolling metadata are saved locally; jump to the saved position through Chapter checkpoints. Bookmarks and glossary favorites are maintained in Control Center.

## Appearance and reading

- All 16 themes and six dashboard layouts are retained; 12 SVG icon style presets (shared semantic shapes with distinct stroke/decorative styles), six toolbar styles (Elegant, Compact, Anime, Chibi, Floating dock, Minimal), eight system-font stacks, SFX size scale and theme-aware widgets. No new third-party font files or copyrighted character assets are bundled.
- Tighter dialogue fitting, smaller SFX, independent opacity/soft/no-cover/exact/caption choices and per-bubble mode controls retained. New boundary masks for flat sampled regions are saved with cache records and applied to cover layers and exports. Masks use the existing Rust/TypeScript heuristic kernel; they are not neural inpainting or full semantic contours. Older records lack boundary masks until reprocessed; no automatic paid API retranslation is triggered for that reason.
- Reading library includes recent chapters and explicit bookmarks, history/edit/undo, favorite glossary terms, local images/CBZ/ZIP reader and prior exports. Offline translation/PDF import are not added.

## Build and verification

- Fresh TypeScript build, 43 Node tests, browser UI fixture (mocked extension messaging/API, no page errors), production runtime packaging without WASM all pass in this environment.
- Existing Rust source unchanged. Local Rust/WASM binary not compiled here. Actual Chrome installation, live Gemini calls, full dynamic content-script injection, and installed-profile IndexedDB migration still need testing. A real browser IndexedDB migration attempt was blocked by administrator policy; no assertion of successful migration in a real profile. `tests/db_migration.py` is supplied for local execution in a permitted Chromium environment. Close old extension tabs and export a backup before upgrading.
- Use `npm run package` after a local Rust build for the Web Store runtime ZIP. The supplied prebuilt runtime uses the TypeScript fallback; it is not an approved Web Store release. Keep the previous vault, cache and privacy settings; update your published privacy policy before submitting.
