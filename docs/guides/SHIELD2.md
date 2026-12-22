# Manga Pro Shield 2.0

[Downloads](../../release/README.md) · [Test results](../results/SHIELD2.md)

## Desktop and mobile extensions

Select **Standard** or **Pro** in the extension popup. The first use requests website access for filtering. Standard uses a bundled domain list, request rules and page protections. Pro adds EasyList, EasyPrivacy, uAssets, mobile filters, site-specific scriptlets and cosmetic rules. The popup shows active filter counts. Hover over the count to see the filter version.

- **Pause site** excludes the current hostname and its subdomains and reloads the current tab. If a parent domain is already paused, resuming from a child removes that parent exception too.
- **Off** disables the extension's network rules and removes reversible page protections. Reload open tabs after switching modes to reset third-party scriptlets, deleted nodes and previously blocked requests. Other blockers and browser privacy settings remain independent.
- Shield and image downloading use the same website permissions. Turning Shield off preserves those grants. Revoke them through the browser if you no longer need them.
- Pro checks available browser rule capacity. If necessary it activates fewer lists or falls back to Standard and reports why. Select Pro again to retry. The page scripts run in the top-level page. Network rules still cover eligible subresources. This avoids injecting code into an unrelated payment or authentication frame on a paused page.
- Ads served inside the same media stream, site access challenges and requests blocked by another extension may persist. Recheck with Shield paused before changing any translation settings.

## Android APK

Install **Manga-Pro-Shield-2.0.apk** from the Android release directory. This is a standalone HTTPS reader. The Android application and mobile browser extension have separate settings. The APK does not include the desktop's five-engine picker, tab audio, GPU models or desktop translation history.

1. Enter an HTTPS address and press Go. The toolbar cycles through **Pro**, **Std** and **Off**. The settings menu includes a persistent exception for just the current hostname.
2. Enter your own Gemini keys in settings, one per line. Blank keeps existing keys. To erase them, select **Remove saved keys**. Local storage uses an Android Keystore key. The app migrates existing plaintext preferences on successful access.
3. Tap **Tr** to translate visible images. Tap it again to cancel further work. Text and image sections are sent to Gemini for translation. If a website prevents canvas access, the app asks before capturing the visible panel area. The crop can contain overlapping content. A navigation ends that permission.
4. Scroll to the next section and tap **Tr** again. The app processes at most 12 sections per tap. On devices with sufficient free RAM and multiple keys it uses two concurrent workers. Completed tiles stay in the current page while the images remain mounted.

An older debug-signed APK may be incompatible with this release signature. Preserve your keys and settings before removing an old app. Android erases private app data on uninstall. Do not uninstall a previous version just to test the package.

## Maintenance

The extension ships bundled filters. The app never downloads executable updates from a filter provider. Run these from the repository root with the pinned npm dependencies and Chrome installed. Set CHROMIUM_PATH if Chrome is in a custom location.

```text
npm run compile:shield -- --dry-run
npm run compile:shield
node scripts/build-android-kotlin.mjs --check
node --test tests/*.test.cjs
node tests/shield-e2e.cjs
node tests/android-overlay.cjs
```

The refresh script stages candidate lists and validates CSS before replacing packaged assets. Use `--cached --dry-run` for an offline check when a local source cache exists. The weekly workflow builds a candidate for review after it is committed and enabled on GitHub. Distribution still requires a reviewed extension or APK update. See [source notices](../../shield/NOTICE.txt) and review upstream terms before distributing derived lists and scriptlets.

The Android exporter only writes named generated data files. Kotlin, Gradle and reader-overlay.js are hand-maintained. Android conservatively compiles host rules and supported request constraints. Ambiguous conditions and unsupported exceptions can reduce coverage. A sorted byte index keeps individual domain strings and most unused cosmetic JSON out of the Java heap.

## Android signing

Windows builds use JDK 17, Gradle 8.11.1, Android platform 35 and build tools 35.0.0. Set ANDROID_HOME, JAVA_HOME and PATH. Run `./scripts/package-android.ps1` from PowerShell. The script checks asset consistency, tests the app, signs it, verifies the certificate and writes a SHA-256 file beside the APK.

Keep the **.android-signing** folder private. The signing password uses Windows account protection. Keep a separate secure backup of the keystore and its password before moving machines. Losing the signing identity prevents in-place updates. The local version counter increases after each successful build.

For a GitHub release, configure the protected secrets **MP_RELEASE_STORE_B64** and **MP_RELEASE_PASSWORD** with the same signing identity and alias `mangapro`. The CI build fails closed if credentials are absent. CI and local counters must stay above the highest version already distributed. Never commit keystores, passwords, Gemini credentials or downloaded build tools.
