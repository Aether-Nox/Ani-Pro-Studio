# Storage Engine 2.0

Open **Ink → Control center → Storage**. The default is **Compatible**. Opening the panel reads counts and 25-row pages without converting your library. The existing databases and their schemas stay in place. [See the indexed view](../../release/previews/Ink-storage2.png).

## Installation and rollback

- [Full extension](../../release/latest/Manga-Pro-store.zip) includes the GPU model. [Lite](../../release/latest/Manga-Pro-Lite.zip) omits the Whisper Small folder and retains the shared local AI runtime and speaker assets. Lite can open the Gemini reader without the GPU pack.
- Extract [Whisper Small](../../release/latest/Manga-Pro-Whisper-Small.zip) over the **same unpacked Lite folder** if you want v18.gpu. Check that `vendor/gpu18/whisper-small/config.json` is present beside the other vendor folders, then reload the extension. The pack contains data files only. It cannot be loaded by itself.
- For an existing install, keep the same profile, extension ID and unpacked directory. Save work and copy the existing application folder elsewhere before updating its contents. Loading a different directory can create a separate extension ID and an apparently empty library. Do not uninstall the existing extension. A Lite ZIP extracted over Full leaves previously installed models on disk. For the smaller footprint use a clean Lite installation folder at the original path and keep the old folder as a backup.
- Select Compatible to stop using the new write policies. Restore any protected records you want to use with older versions first. Keep an encrypted portable backup, the passphrases and [the previous build](../../release/backups/legacy/Manga-Pro-before-storage2.zip). The previous build cannot read all new archive formats.

## Choose a mode

In **Saving, privacy & backups**, stop active jobs, choose a mode and apply it. The policy applies to subsequent reader work in both interfaces. In-progress operations may use their earlier policy. Switching interfaces through Experimentation keeps the selected storage mode in effect, including private or encrypted storage.

| Mode | What happens |
|---|---|
| Compatible | Original read, write, cache and checkpoint rules. Existing storage limits remain. |
| Optimized | Repeated hits within five minutes avoid timestamp rewrites. Metrics are combined over 60 ms. Abrupt termination can omit recent counters. |
| Private | Suppresses new reader database writes, including translation history, checkpoints, saved subtitle timelines and usage counters. Existing data stays readable. Explicit exports, configuration changes, browser history, third-party requests and credentials are separate. |
| Auto-encrypt | Encrypts new reader records in the archive. Exact key reads can use protected entries from the current session, with an 8 MiB estimated in-memory cache per context. List views, recovery by prefix and other versions may require restoring the records. Usage counters are skipped. |

Use a unique random passphrase of at least 16 characters. Each application of Auto-encrypt starts a new batch with a fresh salt. The extension uses PBKDF2-HMAC-SHA-256 with 600,000 iterations. The first 32 derived bytes are the AES-256-GCM key, the next 32 mask record identifiers using HMAC. Each write uses a fresh 96-bit nonce. Key material is held in trusted Chrome session storage. If it disappears the encrypted policy falls back to Private. Reapply to start a new encrypted session. Prior entries can be previewed or restored with their passphrase. Current data is never silently re-encrypted or moved by switching modes.

**Optional cleanup** runs when you open Storage in an active encrypted session. It moves old cached translations to the archive after verifying the encrypted copy. Set a day threshold, an active translation cache target in MiB, or both. Zero disables that rule. The target uses estimated JSON bytes and excludes the archive, other categories and records without access times. Archiving can increase total disk use. Matching data is unavailable to ordinary cache lookup until restored. Use Delete selected for deliberate permanent removal.

## Search, health and analytics

Choose **Analyze & index** to build a temporary Rust/WASM index in a dedicated worker. It normalizes multilingual text, filters candidates using hashed byte trigrams and verifies the exact substring. Fuzzy mode accepts 3–64 Unicode characters with up to one edit. It can be slower because it examines all eligible text. The next page of exact results is prefetched. Matching content is a review hint and may be intentional. No automatic deletion follows a duplicate or orphan finding.

The report estimates bytes by engine, category and site, with up to 100 rows per breakdown. It checks basic record structure, repeated translation or caption payloads and fingerprints without cached panels. It is a snapshot. Refresh and rebuild after new work. **Index protected text** decrypts matching entries into the temporary worker. Closing the index or leaving Storage discards this index. Locked records and credential values are excluded from content searches. Settings and sessions retain ordinary filtered browsing.

The estimated memory budget applies to the index, not the entire browser process. Choose 128 or 192 MiB for large libraries. If the build exceeds budget, regular paged search remains available. The worker is ephemeral. The browser can reclaim it. No plaintext index is written to disk.

## Recovery and backup

For automatic encrypted rewrites, the previous encrypted generation is retained when it is at most 4 MiB. On a failed authentication, a readable previous generation can be recovered automatically on the next cold read or passphrase preview. The damaged copy is retained for inspection until a subsequent rewrite. This cannot recover an unreadable first generation, missing files or an entire lost browser profile. Manual archive moves authenticate the saved copy before deleting the source. An interruption can leave both copies.

**Export encrypted backup** creates a local .mps2 file including active reader records, offline files and encrypted archives. It excludes settings and credentials. It uses authenticated blocks, Rust compression when beneficial and SHA-256 deduplication of identical blocks. Keep the backup passphrase and any archive passphrases separately. Import authenticates the catalog and blocks first. It adds missing records only, skipping existing keys and full reader stores. Active data returns as readable records. Interrupted imports can be rerun. Stop concurrent work for a consistent snapshot. Avoid importing files you did not create.

## Reproduce the benchmarks

Install Rust with the wasm32-unknown-unknown target and the project build dependencies. Run `npm run build`, then `node --test tests/*.test.cjs`. Set NODE_PATH to the folder containing playwright-core and CHROMIUM_PATH to Chrome or Brave. Run `node tests/ink.cjs` in a disposable profile. Set MP_STORAGE_BENCH=1 to run the separate benchmark, or MP_LITE_TEST=1 for the Lite installation check. Use `npm run package` followed by `npm run package:models` to produce all builds.

The benchmark writes synthetic multilingual records directly into a temporary IndexedDB database so the 10k and 100k tests can exceed the original 1,000-entry cache policy. It measures a unique final-record match. Scan times are medians of three runs. Warm index times are medians of 21 runs including worker messaging. The separate read measurement includes loading the matched record. Build times are single measurements. No network requests, translation latency, screen painting, actual process RAM or external drive performance are measured.

| Browser | Records | Scan | Build | Warm lookup | Lookup + read | Estimated index |
|---|---:|---:|---:|---:|---:|---:|
| Chrome | 1,000 | 26.9 ms | 34 ms | 0.1 ms | 0.4 ms | 2.4 MiB |
| Chrome | 10,000 | 239.4 ms | 195.1 ms | 0.2 ms | 0.6 ms | 11.8 MiB |
| Chrome | 100,000 | 2505.2 ms | 2211.2 ms | 0.7 ms | 1.1 ms | 108.2 MiB |
| Brave | 1,000 | 64.1 ms | 46.2 ms | 0.4 ms | 1.3 ms | 2.4 MiB |
| Brave | 10,000 | 309.8 ms | 219.4 ms | 0.2 ms | 0.5 ms | 11.8 MiB |
| Brave | 100,000 | 3889.4 ms | 2172.6 ms | 2.3 ms | 4.1 ms | 108.2 MiB |

[Chrome data](../../release/benchmarks/storage-benchmark-chrome.json) · [Brave data](../../release/benchmarks/storage-benchmark-brave.json)

