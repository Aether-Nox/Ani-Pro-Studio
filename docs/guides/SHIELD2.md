# Manga Pro Shield 2.0 (archived)

For the current APK and extension, see [Shield 3.0](SHIELD3.md).

[Downloads](../../release/README.md) · [Test results](../results/SHIELD2.md)

## Desktop and mobile extensions

Select **Standard** or **Pro** in the extension popup. The first use requests website access for filtering. Standard uses a bundled domain list, request rules and page protections. Pro adds EasyList, EasyPrivacy, uAssets, mobile filters, site-specific scriptlets and cosmetic rules. The popup shows active filter counts. Hover over the count to see the filter version.

- **Pause site** excludes the current hostname and its subdomains and reloads the current tab. If a parent domain is already paused, resuming from a child removes that parent exception too.
- **Off** disables the extension's network rules and removes reversible page protections. Reload open tabs after switching modes to reset third-party scriptlets, deleted nodes and previously blocked requests. Other blockers and browser privacy settings remain independent.
- Shield and image downloading use the same website permissions. Turning Shield off preserves those grants. Revoke them through the browser if you no longer need them.
- Pro checks available browser rule capacity. If necessary it activates fewer lists or falls back to Standard and reports why. Select Pro again to retry. The page scripts run in the top-level page. Network rules still cover eligible subresources. This avoids injecting code into an unrelated payment or authentication frame on a paused page.
- Ads served inside the same media stream, site access challenges and requests blocked by another extension may persist. Recheck with Shield paused before changing any translation settings.

## Android APK · Ink v18

Install [Manga-Pro-Shield-2.0.apk](../../release/android/Manga-Pro-Shield-2.0.apk). Install over the old app to retain settings if the signing identity matches. The Android app has its own storage and keys. Desktop MANA and ARC installations are independent.

1. Choose **Settings** and enter up to 32 Gemini keys, one per line. Blank keeps existing keys. **Remove saved keys** erases them. The key vault uses Android Keystore and AES-GCM. Old plaintext key preferences migrate after successful access.
2. Search for a title on the home screen, choose a shortcut or use **Share → Manga Pro** in your browser. You can also open HTTPS links directly through Android. Free-text searches go to Google. The browser toolbar cycles Shield through Pro, Standard and Off. In **••• → Settings** you can pause filtering on the current host.
3. **Tr** translates visible panels through the v18 worker. Tap again to stop. One tap queues up to 12 sections. The app uses one or two workers depending on available memory and key count. If an image is restricted, the app asks before sending a visible crop. The permission lasts until navigation. Overlays can appear in the crop.
4. **••• → Read loaded chapter in Ink** imports readable images already loaded on the page. Scroll first on lazy-loading readers. The import skips inaccessible images and stops at 100 sections or about 48 MiB. When a site prevents image access, **Open visible area in Ink** previews what is on screen. You can then decide whether to translate.
5. **Open chapter** accepts up to 100 images, CBZ or ZIP. The app checks archive sizes, limits each image to 12 MiB and 8 megapixels, and limits the combined files to 48 MiB. In **v18 Tools** you can start or pause the queue, edit bubbles, check progress, use series terminology and export CBZ, ZIP or PDF. Reopen the same source to access saved checkpoints. **Close files and free memory** releases the loaded media without deleting saved translations.
6. **Subtitles** opens a local video. Attach SRT or VTT using **Captions**, then choose **v18 Tools → Subtitles**. Look ahead uses audio from a seekable, compatible file. Timed captions use cue text. SRT and VTT exports use Android’s Save dialog. On a website enable captions, then choose **••• → Translate video captions**. Repeat to stop. This needs a readable text track in the main document. Custom players, cross-origin embeds, live streams and protected media may have no accessible track. Chrome tab-audio capture and local Whisper/GPU models are unavailable in the standalone APK.

The app requests only Internet access. Android handles file selection and saving. Only the bundled Ink document receives the private messaging port. Websites have no credential bridge. The app keeps the vault encrypted at rest. Preferences, pinned sites and v18 reader caches live in app storage and are separate from the key vault. The app sends selected pages, timed caption text or audio windows to Gemini as needed for translation. API charges can apply. Saved automatic resume applies only when the same chapter is explicitly loaded into Ink.

## Maintenance

The extension ships bundled filters. The app never downloads executable updates from a filter provider. Run these from the repository root with the pinned npm dependencies and Chrome installed. Set CHROMIUM_PATH if Chrome is in a custom location.

```text
npm run compile:shield -- --dry-run
npm run compile:shield
node scripts/android-ink.mjs --check
node scripts/build-android-kotlin.mjs --check
node --test tests/*.test.cjs
node tests/shield-e2e.cjs
node tests/android-overlay.cjs
node tests/android-ink.cjs
```

The refresh script stages candidate lists and validates CSS before replacing packaged assets. Use `--cached --dry-run` for an offline check when a local source cache exists. The weekly workflow builds a candidate for review after it is committed and enabled on GitHub. Distribution still requires a reviewed extension or APK update. See [source notices](../../shield/NOTICE.txt) and review upstream terms before distributing derived lists and scriptlets.

Run `npm run build:android` to regenerate the APK’s v18 runtime and filters. The Ink build combines the browser background, core and v18 worker scripts into one static file for WebView. The Android filter exporter only writes named generated data files. Kotlin, Gradle and reader-overlay.js are hand-maintained. Android conservatively compiles host rules and supported request constraints. Ambiguous conditions and unsupported exceptions can reduce coverage. A sorted byte index keeps individual domain strings and most unused cosmetic JSON out of the Java heap.

## Android signing

Windows builds use JDK 17, Gradle 8.11.1, Android platform 35 and build tools 35.0.0. Set ANDROID_HOME, JAVA_HOME and PATH. Run `./scripts/package-android.ps1` from PowerShell. The script checks asset consistency, tests the app, signs it, verifies the certificate and writes a SHA-256 file beside the APK.

Keep the **.android-signing** folder private. The signing password uses Windows account protection. Keep a separate secure backup of the keystore and its password before moving machines. Losing the signing identity prevents in-place updates. The local version counter increases after each successful build.

For a GitHub release, configure the protected secrets **MP_RELEASE_STORE_B64** and **MP_RELEASE_PASSWORD** with the same signing identity and alias `mangapro`. The CI build fails closed if credentials are absent. CI and local counters must stay above the highest version already distributed. Never commit keystores, passwords, Gemini credentials or downloaded build tools.
