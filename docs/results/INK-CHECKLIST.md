# Ink and Browser 2.0 · Shield 3.2

Use the [signed APK, build 34](../../release/android/Manga-Pro-Shield-3.2.apk) and [desktop Lite ZIP](../../release/latest/Manga-Pro-Ink-2-Lite.zip). The existing Whisper Small archive is optional. The mobile CRX and previous full desktop ZIP are separate, earlier builds.

✅ indicates an implementation in the code. 🟡 identifies what remains partial. ⚪ marks a result that needs additional verification. ❌ marks a missing feature. A check does not imply that every combination of device, operating system, website and browser has passed a live test.

| Area | Status | Scope |
|---|:---:|---|
| Native reader home | ✅ | Local artwork, search, Studio, bookmarks and optional continue link |
| Compact address bar with Shield | ✅ | Site controls and loading indicator |
| Bottom toolbar | ✅ | Rounded raised navigation, vector icons, left-handed layout and swipe switching |
| Reading mode | ✅ | Scroll hide and reveal, fullscreen, brightness, volume buttons and auto-scroll |
| Chapter progress | ✅ | Counts translated sections and shows discovery activity while the total is unknown. Fixed selections show a percentage. |
| Tab manager | ✅ | Counter, recent tabs, search, grid with two to five columns and list mode |
| Grouping | ✅ | Drag previews onto groups, pin, hibernate and restore |
| Closing | ✅ | Swipe, collapse, session Undo, recent closures, duplicates and close others. Pins preserved in bulk operations |
| Thumbnail budget | ✅ | Up to ten compressed JPEGs from 160 × 196 RGB565 captures. Decode on visibility. No private captures |
| History | ✅ | Optional, encrypted sensitive fields, searchable title and URL, date grouping, pagination and retention. Extension only records launches |
| Indexed search | ✅ | Bounded in-memory trigram index for repeated queries. Longer and unindexed items are scanned. No disk-based full-text index |
| Resume | 🟡 | Position restoration depends on page layout, delayed loading and existing desktop host permissions |
| History removal | ✅ | Entry, multiple selection, selected sites, preset and custom dates on both platforms |
| Private sessions | ✅ | Separate Android WebView profiles on supported providers. Desktop uses browser incognito with split extension contexts |
| Private storage | ✅ | Adapter tests suppress translation, subtitle, resume, checkpoint and metric writes. Private visits are excluded |
| Complete erasure | ⚪ | Private profile deletion is best effort. No forensic-erasure claim. Intentional exports and cloud requests are separate |
| Suggestions and recent apps | 🟡 | Android private autofill and personalized keyboard learning disabled where supported. Secure activity windows. Desktop suggestions and recent windows are browser-managed |
| Device authentication | 🟡 | Android strong biometric or device credential on API 30+, older credential fallback. No independent desktop biometric gate. Actual biometric challenge untested |
| Clear cookies and cache | ✅ | Confirmation, optional desktop permission, Android all-site controls and compatible providers’ site-specific removal |
| Website storage and permissions | 🟡 | Desktop can clear website storage. Android can clear supported site data, geolocation, SSL and temporary decisions. Browser-wide permission reset remains browser-managed |
| Translation, subtitles and checkpoints | ✅ | Category cleanup across regular engine stores. Keys and preferences preserved. Encrypted desktop archives remain separately managed |
| Saved websites | ✅ | Android saved sites and desktop Manga Pro library. Browser bookmarks are outside the extension |
| Exit and exclusions | 🟡 | Android normal exit can clear history, cookies and cache. Desktop history cleanup at next launch. Automatic retention exceptions apply to history only |
| Reader menu | ✅ | Grouped navigation, quick Shield, save, share, reload, chapter, visible panels, file import, history and private sessions |
| Live audio subtitles | 🟡 | Desktop live controls. Android uses available video caption tracks. No universal live device-audio capture |
| Downloads | ✅ | Android HTTPS download confirmation, system download list and saved-file launch. Browser manages desktop downloads |
| Sheets and dialogs | ✅ | Custom settings and privacy screens, vector icons, tap feedback, animated sheets and drag handles. Some confirmations still use themed Android controls |
| Typography | ✅ | Comic Neue headings and Nunito body, local font licenses, mono metadata, platform CJK fallbacks and existing configurable dialogue fonts |
| Layout and font accessibility | ✅ | Scalable sizes and search hints sized to fit. Tested at 135% on three Android layouts. Desktop UI tests span 320–1440 px. This covers a sample of devices. |
| Font optimization | 🟡 | Bundled font files include licenses and variable weights. No custom glyph subset. |
| Themes | ✅ | Paper, Obsidian, Midnight black, Sakura, Forest and Monochrome. Both platforms offer Seasons |
| Automatic seasonal Android artwork | ✅ | Select Seasons under Appearance. Home chooses one local illustration by month, with December–February winter, March–May spring, June–August daylight and September–November evening. Other themes retain day and night art. |
| Micro-interactions | ✅ | Press compression, entry and exit motion, directional tab change, swipe collapse, bookmark animation, tap feedback, loading placeholder, focus transition and completion indicator. Shield pulses on activation and copying shows a brief checkmark |
| Desktop launcher | ✅ | Page title and chapter inference, language selector, reader, subtitles, engine selection, Shield state and available match counts |
| Reader shortcuts | 🟡 | Popup targets chapter or visible panels. Existing trusted reader click and Gemini consent still required |
| Desktop HUD | ✅ | Dock and snap, position by host, transparency, pill, expand on interaction, minimal subtitle controls, fullscreen hiding, checkpoints and diagnostics |
| Control center | ✅ | Overview, Translation, Subtitles, Appearance, API keys, Library, Checkpoints, Translation history, Glossary, Advanced, Storage, reading tools, Privacy, Color themes, Reading history and Experimentation. The v18 page also includes GPU settings and Shield. Ctrl + K searches available actions. Some links open dedicated pages. |
| Shield | ✅ | Adaptive filtering, compatibility profiles, short incident history, temporary navigation, memory modes, dashboard, rollback and 3.1/3.0 fallbacks |
| Diagnostics | 🟡 | Desktop ruleset and rule IDs when browser feedback is available. Android reports recent matching source, host or path. Automatic attribution of every broken page to one rule is unavailable |
| Incremental loading | ✅ | Desktop shards and Android lazy indexes. Android performance mode also prewarms lists |
| Universal ad prevention | ⚪ | The tested sites are a finite sample. In-stream ads and future website changes remain unverified |

## Phone and browser checks

| Check | Result | Details |
|---|:---:|---|
| Signed update over the existing app | ✅ | [iQOO I2217, build 34](../../reports/ink-next/phone-34.txt). Cold launch took 540 ms in one run. |
| Home memory | ✅ | 110.8 MiB app-process PSS |
| ONE PIECE, MANGA Plus | ✅ | 247.4 MiB app-process PSS. Reader menu, chapter and tab controls detected. |
| Tower of God, WEBTOON | ✅ | 301.5 MiB app-process PSS with a second tab. Reader menu, chapter and tab controls detected. |
| Gemini rendered a translated WEBTOON sample | ✅ | Three boxes on one tile in 1.818 seconds using the mobile worker in a test browser. |
| Gemini rendered a translated MANGA Plus sample | ❌ | No boxes. Two HTTP 503 responses. The test request budget stopped further calls. |

These are single-run snapshots. PSS is proportional set size. These readings exclude WebView renderer processes, so they understate the total memory used while reading. Opening a chapter and displaying controls does not verify full-chapter translation or text accuracy. No private phone data was cleared during these checks.

## Final release verification

| Test | Result | Scope |
|---|:---:|---|
| [Final integration matrix](../../reports/ink-next/final/shield-master-report-latest.md) | ✅ | 46/46 checks, including 29 security checks. Both desktop browsers loaded five public sites with HTTP 200, no popup or anti-block wall observed. Page JS heap was 1.5–33.3 MiB. DOM load was 931–2,426 ms. |
| [Packaged extension](../../reports/ink-next/ui-final.txt) | ✅ | Launcher, privacy, deletion, themes, fallback, responsive layout. The v16, v17 and v18 Control Centers switched workspaces and returned to Overview at 360 px. |
| [Android tab and display tests](../../reports/ink-next/tabs-34.txt) | ✅ | Build 34 on API 35 emulator. Wikipedia and ONE PIECE, reader menu, tab hibernation and restore, closing and opening Studio. Home, menu and privacy at 135% font size in [narrow portrait](../../reports/ink2/android-900x1690-preview.png), [landscape](../../reports/ink2/android-1920x1080.png) and [tablet portrait](../../reports/ink2/android-2240x3000.png). |

## Visual review

- Android [Reader menu](../../reports/ink2/android-menu-preview.png), [Paper](../../reports/ink2/android-home-preview.png), [Midnight](../../reports/ink2/android-night-preview.png), [Seasons](../../reports/ink2/android-season-preview.png), [Privacy](../../reports/ink2/android-privacy-preview.png) and [Clear data](../../reports/ink2/android-clear-preview.png). Settings uses a protected window, so its save control was checked through the accessibility tree.
- Desktop [active launcher](../../reports/ink-next/active-launcher.png) and [Control Center](../../reports/ink2/desktop-settings.png), including [Translation](../../reports/ink2/desktop-comics.png) and [Subtitles](../../reports/ink2/desktop-subtitles.png).

## Evidence

- [Release file hashes](../../reports/ink-next/checked-builds.txt) identify the tested APK and ZIP. The optional model package is separate.

- [Node regression suite](../../reports/ink-next/node-final.txt) passed 182 of 182. All 13 [Android unit tests](../../reports/ink-next/android-units.json) passed, including season boundaries, multilingual search and budget fallback.
- Public sites were Wikipedia, The Guardian, MANGA Plus, WEBTOON and YouTube Home. The page heap excludes browser process memory and includes the website itself. DOM load measures page loading, not translation latency.

- [Build 33 desktop and Android integration matrix](../../reports/ink-next/shield-master-report-latest.md) and [packaged desktop UI checks](../../reports/ink2/ui.txt).
- [Live reader controls](../../reports/ink-next/hud.txt), [subtitle regression fixtures](../../reports/ink-next/subtitles.txt), [Android tab suite, build 33](../../reports/ink-next/tabs-final.txt) and [private navigation](../../reports/ink-next/private.txt).
- [Earlier I2217 build 33](../../reports/ink-next/phone-33.txt) was installed over the existing signed app. One cold launch took 498 ms. App-process PSS was 119.6 MiB on Home, 256.9 MiB after MANGA Plus and 293.9 MiB after opening WEBTOON as another tab. Reader menu, full chapter and tab controls were detected for both URLs. This does not establish that all images loaded. Separate WebView renderers are excluded. [Build 32](../../reports/ink-next/phone-32.txt) measured 100.4, 232.4 and 272.0 MiB in another run. Memory varies with page state.
- [Build 33 Android privacy and UI](../../reports/ink-next/design-android.txt) tested settings accessibility, two themes, regular restart, private isolation and history deletion on the dedicated emulator. No cookies, history or personal settings were cleared on the physical phone.
- [Earlier emulator run](../../reports/ink-next/android.txt) app PSS at 60 seconds after closing was about 109 MiB. This run resumed after scrolling the longer reader menu to reveal the close action. No automatic device RAM guarantee.
- [Bounded Gemini sample](../../reports/ink-next/gemini-final.txt) used the mobile worker in a disposable browser. WEBTOON rendered three boxes in 1.818 seconds. MANGA Plus failed with two HTTP 503s, and the test harness declined two more attempts after its four-request ceiling. This measures rendering success for one tile, not chapter-wide linguistic accuracy.
