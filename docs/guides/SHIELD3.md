# Manga Pro 18.2.5 · Shield 3.0

## Install and use

Install the [signed Android APK](../../release/android/Manga-Pro-Shield-3.0.apk) over an earlier build signed with the same key. Back up important data before changing installations. Uninstalling removes private data. The [desktop and mobile extensions](../../release/README.md) have separate storage. Keep Android System WebView updated.

* Standard filters network requests, hides common ads and guards popups.
* Pro adds static lists, per-site cosmetic rules and scriptlets. Android uses a subset of network rules that WebView can represent.
* Fortress adds stricter navigation, popup and redirect checks, plus supplemental Brave domains. Legitimate external windows can require confirmation. Use the compatibility option for affected sites, or pause Shield there. Other blockers such as Brave Shields keep their own settings.
* The dashboard separates static rules and supplemental host counts. Recent request matches depend on tab access. An unavailable count does not mean zero blocked requests.

No blocker catches every ad. In-stream video ads, cross-origin frames and sites that change their code can behave differently. A site can interfere with code in the page's JavaScript environment. Keep credentials in the private Ink workspace.

## Android reader

Open a site from Ink, the address bar or Android sharing. HTTP links are upgraded to HTTPS where possible. No cleartext fallback is enabled.

1. Add Gemini keys in Settings. Use one per line. Do not share them.
2. Open a chapter and choose **Tr → Translate full chapter**. This scrolls the site and sends detected images to Gemini. Keep the page visible. Tap **Tr** again to stop. Restricted images require separate consent for visible page crops, which may include site UI.
3. **Translate visible panels** shares completed image ranges with chapter mode for the current page. Partial results stay eligible. A reload, navigation, changed source or recycled image node can require another pass. Infinite and virtualized readers may need manual intervention. Safety limits are 500 sections and 2,500 scroll or processing steps per sweep.
4. ARC 3.0 is the default for comics. Turn it off in Ink to use MANA v18. A brief temporary throttle may receive one additional attempt. Daily refusals and long waits stop the batch. Successful sections remain visible.
5. **Reader menu → Close site and free memory** discards the open page, its history and unsaved page overlays. Saved settings and files are unaffected. Reopen unsaved files after renderer recovery.

The APK uses Chromium-based Android System WebView. Its local Ink view handles trusted messages separately from websites. The 48 MiB decoded-image budget applies to the translation scheduler only. Chromium, the loaded website, native graphics, caches and other processes use additional memory. Document-start support depends on the WebView provider. Matching site scripts are prepared for known destinations. Unexpected redirects and older providers use a later injection fallback.

## Rebuild

The project keeps the existing filters and uses Brave adblock-rust 0.14.0 at build time for a supplemental host index. It does not ship a second live Brave browser engine. List provenance and licenses are in [NOTICE](../../shield/NOTICE.txt).

* Build tools/shield-brave with Cargo using the lockfile. Run `node scripts/compile-brave.mjs` against the pinned upstream revision or supply an input directory. Rebuild after changing Pro exceptions.
* To update site boundaries, run `node scripts/compile-shield-sites.mjs path/to/public_suffix_list.dat` using the Mozilla Public Suffix List including private suffixes.
* Run `node scripts/android-ink.mjs` and `node scripts/build-android-kotlin.mjs` after shared source changes. Use `--check` to validate outputs. The build extracts site-specific arguments separately from scriptlet functions and indexes cosmetic and procedural data by hostname.
* Follow the [Android signing instructions](SHIELD2.md#android-signing). Run `./scripts/package-android.ps1` locally. Keep signing credentials private.
* See the [validation notes](../results/SHIELD3.md) for test scope.
