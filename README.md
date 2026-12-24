# Manga Pro 18.2.6 · ARC 3.0, ARC 2.0 and MANA

Manga Pro translates artwork and can show live subtitles for web video. It uses your Gemini credentials. This repository includes the browser bundles and the packaged extension. Older update notes and saved test logs describe earlier releases.

[Project directory](PROJECT.md) · [Release guide](release/README.md)

## Ink 2.0 · Browser 2.0 · Shield 3.2

Install the [Ink 2.0 desktop ZIP](release/latest/Manga-Pro-Ink-2-Lite.zip) or [signed Android build](release/android/Manga-Pro-Shield-3.2.apk). See [controls, privacy boundaries and performance measurements](docs/results/INK2.md). History starts off. Desktop records only pages where you launch Manga Pro. Android records eligible reader visits after you opt in.

### Shield 3.2

Open **Ink Control Center → Ad blocker** above Experimentation. The dashboard includes the Shield 3.1 and 3.0 fallbacks, memory profiles, six site controls and local diagnostics. Choose **Standard**, **Pro** or **Fortress** from Shield. Fortress adds navigation protection and supplemental Brave domains. Use site compatibility for sign-in trouble or pause Shield on the site. See the [Shield guide](docs/guides/SHIELD31.md) and [test results](docs/results/SHIELD31.md).

The [Android APK](release/android/Manga-Pro-Shield-3.2.apk) includes Ink v18. Open a chapter, tap the **Translate** icon and choose **Translate full chapter**. The [mobile extension](release/mobile/Manga-Pro-Mobile.crx) requires a browser that accepts local Chromium extensions.

## Choosing a translation engine

Choose **ARC 3.0 → Open ARC 3.0** for the new engine. Both layouts also offer **ARC 2.0** and **MANA**. MANA remains the default with v16, v17.1, v18 and v18.gpu. Save edits and subtitle exports before switching because the tab reloads.

- **Comics** pairs independent bubble repairs and shares identical in-flight panel work within the same chapter run. The existing crop review, checkpoint recovery, limits and six-key scheduling still apply.
- **Sync** is the ARC 3.0 starting mode for subtitles. With spoken language set to Auto it prefers a matching target caption track on the device. Otherwise it can translate available caption text or prepare the next two audio sections of a readable, seekable file. Check the disclosure before starting. Cloud preparation may send audio ahead of playback, incur charges, and pause playback at startup or later. If a hold lasts 45 seconds the session ends and attempts to resume playback.
- **Live** streams tab sound after confirmation. Use it for streams, inaccessible media or when you prefer continuous playback. Wait for Listening before pressing Play. Look ahead, timed captions and local recognition remain selectable. Local speech stays opt-in.

ARC shares v18 preferences, series memory, local reader and storage controls. It uses separate translation and timed-caption cache keys. Choose the engine that created a translation to restore it. ARC 3.0 uses its own cache entries, so a fresh translation can cost additional API calls. Existing storage retention and clearing rules still apply. The v18 local reader takes the engine selection when opened. Reopen it to switch. Previously configured automatic resume rules keep their engine until you update them from that chapter. Select MANA for experimental multi-image batching or the Whisper Small GPU version.

See [ARC 3.0 results and limitations](docs/results/ARC3.md), [ARC design](docs/guides/ARC.md) and the [real API comparison](docs/results/ARC2.md).

## First launch

On a fresh install, including **Load unpacked**, Ink opens a full-tab illustrated tour. Updates and ordinary reloads leave your tabs alone. Already installed? Choose **Tour** in the launcher or **Replay tour** on the Control center overview.

- Click **Start tour** to try a Japanese comic bubble and a silent nine-second subtitle example with two speakers. Both examples are scripted, run locally and use no keys or tab capture.
- Use the arrow keys or the chapter marks to move between steps. In the comic demo, **Alt+Shift+T** switches between the two versions. **Escape** leaves the tour. Use **Finish** to return or **Open API keys** to set up cloud translation.
- The theme changes across Ink as you choose System, Light or Dark. The motion control also applies across Ink and is available under **Control center → Appearance → Reduce Ink motion**. A device preference for reduced motion takes priority.
- The opening scene moves from spring through summer, falling autumn leaves and winter snow into moonlight. It runs once in nine seconds and settles on your chosen brightness. You can start the tour immediately. The subtitle demo pauses when the tab is hidden or you change steps.

[Spring](release/previews/ink-scenes/season-spring.png) · [Autumn](release/previews/ink-scenes/season-autumn.png) · [Winter](release/previews/ink-scenes/season-winter.png) · [Day](release/previews/ink-tour/tour-day.png) · [Night](release/previews/ink-tour/tour-night.png) · [Comic](release/previews/ink-tour/tour-comic.png) · [Subtitles](release/previews/ink-tour/tour-subs.png) · [Setup](release/previews/ink-tour/tour-setup.png)

## Image access and panel clicks

- **CDN permission required** means the browser has not granted download access. Leave the reader open. In Ink, go to **Control center → Data & privacy → Review blocked hosts**, select trusted image origins, and choose **Allow selected hosts**. Return to the chapter and press Start. For embedded readers use **Allow one image host** with the origin in the activity log. Chrome grants access for that scheme and hostname across ports. Only approve hosts you recognize.
- **Image Fetch HTTP 403** comes from the image server. A matching extension request can retry once using the reader origin. After a successful retry, the worker can use that method first for other images on the same host in this document. After three consecutive access denials on a host, the queue leaves further downloads there pending for this run. Other hosts and readable panels continue. Reload the chapter to refresh expired links and press Start. For images you can see but cannot download, use **Tools → Translate visible region**.
- **Settings → Block panel clicks** in the floating reader stops ordinary primary clicks on large artwork in the Comics workspace. It temporarily hides matching empty links and injected full-screen offer frames above artwork. Switching workspace, hiding the HUD or disabling the guard restores them. Disable it for click-to-advance readers. It cannot prevent every popup or remove inline advertising. Readers that mount just a few pages at a time may need another Start after scrolling.

## Ink interface

Manga Pro opens in **Ink** on every engine. Your launcher workspace and theme stay on this device. An older saved layout preference is ignored. Switching engines still reloads the tab.

- **Ink** has an illustrated launcher. Choose Comics or Subtitles, then select an engine. The adjacent gear opens that engine's settings. The bottom links open the active reader and control center, defaulting to v18 on a fresh tab.
- **[Scenes](release/previews/ink-scenes/scene-appearance.png)** in Control center → Appearance offer classic Ink, Four seasons, Sakura, Midnight Tokyo and Monochrome. Four seasons follows the local calendar with winter in December through February. Brightness stays independent. Turn off **Animate backgrounds** to keep the scene still, or enable **Reduce Ink motion** to limit motion across the interface.
- **[Commands](release/previews/ink-scenes/scene-palette.png)** opens with Ctrl+K or Command+K in extension pages. While the floating HUD is visible, use Alt+Shift+K on the site. Search pages, actions or scenes, use the arrow keys to move, press Enter to choose and Escape to close. In the floating reader, focus a workspace button and use Left, Right, Home or End.
- **[Focus view](release/previews/ink-scenes/scene-adaptive.png)** simplifies the HUD while a translation or subtitle session is running. Choose **Show all controls** to expand it or disable **Simplify the HUD** in Appearance.
- **[Continue reading](release/previews/ink-scenes/scene-reading.png)** shows up to three recent chapters from the current version’s Library on Overview. Each card shows the percentage translated and opens the source in a new tab. Private or encrypted libraries have no previews.
- **[Contextual tips](release/previews/ink-scenes/scene-tip.png)** explain common key, rate limit, service and audio errors in the HUD. Dismiss a tip with × to keep that type of suggestion hidden for the rest of the panel session.
- **Local reader** accepts dropped files or a selection from the file picker. Confirm the selection with Open chapter. Select Translate separately when ready.
- **Ink appearance** follows the system by default. Use the monitor, sun or moon in the launcher or reader header to choose **System**, **Light** or **Dark**. This preference applies across open Ink panels, control centers, local readers and GPU settings. Ink keeps matching Studio palettes and uses their accent when the brightness differs. The setting leaves Original, artwork and subtitle styling alone.
- **Chapter checkpoints** in Comics uses a green check for complete panels, an amber half circle for partial panels, a red exclamation mark for failures and a gray ring for pending panels. Choose a count to filter the grid. Select it again or use **Show all panels** to clear the filter. The grid returns to all panels when the last match disappears. When the queue is idle, select a panel to set the starting point, then press **Start**. Filters only affect which panels you see in the grid.
- **Comics** groups the translation queue, editing, chapter controls, series memory and activity. **Subtitles** has language, audio and export controls. **Tools** contains the command palette, selection tools and comic exports. **Settings** includes appearance, quality and key management. Available controls depend on the selected engine.
- **Control center** separates key management into vault, session, import, speed and diagnostic views. The overview initially shows four metrics. Choose **View all metrics** for the complete list. The local reader collapses its file selector once a chapter opens.
- **Appearance** opens a checked menu in the launcher, HUD, reader and settings. Use Up or Down to move, Enter to choose and Escape to dismiss. Native language and model lists take the same styling in browsers with customizable select support.
- **Ink cursors** use a fountain pen nib over the interface, translated panels and subtitle text. Controls use the accent color. Text entry, dragging, resizing, touch and high contrast keep system behavior. The images below show the cursors enlarged.
- **Control center → Experimentation** is the only switch to the original interface. Type exactly `REVERT` and confirm **Switch interface**. Leaving the page clears the input. The experiment applies to this browser session across open extension pages and panels. Use **Return to Ink** in the launcher or settings to finish earlier. Switching layouts preserves engine selection and storage mode.

[Menus](release/previews/ink-details/appearance-dark.png) · [Cursors](release/previews/ink-details/ink-cursors.png) · [Small screens](release/previews/ink-details/hud-compact.png) · [Experimentation](release/previews/ink-details/experimentation.png)

[Ink light](release/previews/ink-details/Ink-preview.png) · [Ink dark and checkpoint filters](release/previews/ink-details/Ink-dark.png) · [Control center](release/previews/ink-details/options18.png) · [Dark control center](release/previews/ink-details/options18-dark.png)

## Storage Engine 2.0

[Setup, safeguards, Rust benchmarks and recovery](docs/guides/STORAGE2.md) · [Storage preview](release/previews/Ink-storage2.png)

The engine starts in **Compatible** mode. Choose **Ink → Control center → Storage → Saving, privacy & backups** for optimized reads and batched metrics, private sessions, automatic encryption and portable backup. Choose **Analyze & index** for the dedicated Rust/WASM search worker, duplicate and orphan checks and usage breakdowns.

The [Lite extension](release/latest/Manga-Pro-Ink-2-Lite.zip) omits approximately 924 MiB of Whisper Small files. Extract the [optional model pack](release/latest/Manga-Pro-Whisper-Small.zip) into that same extension folder and reload to enable v18.gpu. The previous [full package](release/latest/Manga-Pro-store.zip) already contains the pack.

## Storage in Ink

Open **Control center → Storage** below Data & privacy in any version. [See the storage browser](release/previews/Ink-storage.png). The view covers this extension installation in this browser profile. It lists the data the app saved, so a live subtitle session that was never saved has no timeline to display.

- v16 uses IndexedDB `manga-pro-v15`, v17.1 uses `manga-pro-v17`, and v18 and v18.gpu share `manga-pro-v18`. Active databases hold translations, slice and chapter checkpoints, bookmarks, terms, statistics, fingerprints and optional offline chapters. The newer versions also store series memory and saved captions.
- Chrome local storage holds settings, resume policies, imported credentials or their vault. Chrome session storage holds temporary credentials. Secret values are masked. The size cards show browser estimates. They exclude the extension package, its bundled models and files exported elsewhere.
- Search titles, dialogue, subtitle text and URLs, or narrow the scan by version and category. Results load in groups of 25. Searching larger collections takes longer. The list skips image bytes and uses no separate plaintext search index.
- Select rows across pages or choose **Select all matches**, then choose **Delete selected**. A chapter checkpoint, its bookmarks and its panel translations are separate records. Changing filters or refreshing clears the selection. A setting or API key collection is one record. Removing an encrypted key vault clears its unlocked session too. **Delete all** ignores filters and requires typing DELETE. Stop active work and close other extension and reader tabs before modifying storage. Active pages can recreate records. Browser permissions and external exports are managed separately.
- **Archive all reader data** or select reader records and choose **Archive**. Use a long, unique, randomly generated passphrase. Save it somewhere safe. There is no password reset or recovery. The archive is local to this installation and can be lost on uninstall. It does not replace a separate backup.
- The archive compresses and encrypts records individually with AES-256-GCM, random nonces and PBKDF2-HMAC-SHA-256 with 600,000 iterations and a random salt per operation. It authenticates a stored copy before removing the active record. Operations across databases can finish partially. Check the list after an interruption. Both copies may remain. The random archive identifier, record counts, sizes and archive times are visible.
- Preview an encrypted row with its passphrase or select matching rows and choose **Restore**. Search by the archive identifier to group a batch. Restoring writes plaintext back to the engine database and keeps the encrypted copy. Existing keys and full stores are skipped. Use one passphrase per restore operation. Active reader data in Compatible and Optimized modes, settings and auto-resume URLs remain outside the archive. Encrypt saved API keys separately in **API keys → Encrypt saved keys** and lock the vault after use.
- Deletion removes logical records. It cannot guarantee removal of previous disk blocks, temporary copies, backups, decrypted memory or data already sent to a provider.

## Quick installation (Chrome, Brave or Edge)

1. **Already using the unpacked extension from this project?** Save your work and back up your keys and v16 cache first. If the project folder is already loaded, reload its existing entry at `chrome://extensions`, `brave://extensions` or `edge://extensions`. Refresh open comic and video tabs. Keep the same folder and extension ID to keep access to existing local data. Avoid uninstalling or running two copies at once.
2. **New installation** — Extract [Ink 2.0 Lite](release/latest/Manga-Pro-Ink-2-Lite.zip) into a permanent folder. Enable Developer mode on the extensions page, choose **Load unpacked**, and select the folder containing `manifest.json`. The [original 16.8.0 ZIP](release/history/Manga-Pro-16.8.0.zip) is a separate fallback.
3. Open a comic or video page and click the toolbar icon. In Ink, choose **v16**, **v17.1**, **v18** or **v18.gpu**. Original labels these choices **Use v16**, **Use v17**, **Use v18** and **GPU → Use v18.gpu**. The [original v17.1 ZIP](release/history/Manga-Pro-17.1.0.zip) is also available. Choosing the active version reopens its controls. **Switching versions reloads the tab**, stops work and may lose playback position or unsaved edits. Stop and export first.
4. The picker links to version settings and a separate **GPU settings** page. Under **Credentials**, import Gemini keys one per line or use a session key. All four choices share keys, vault, request limits, permissions and one active subtitle session. Enable the encrypted vault to protect imported keys at rest. V16, v17 and v18 have separate data. V18.gpu shares the v18 reader settings, library, series memory and storage controls. GPU results have distinct cache keys. A new translation can incur API charges even if another version has a cached result. Select a target language, press **Start Translation** and confirm the upload notice.
5. For CDN images from other origins, open Options and grant optional website access if needed. This is a broad optional permission; only grant it if comfortable. Revoke it at any time. For a restricted or unusual reader, use **Advanced Tools > Translate visible region (any rendering)**, drag a selection, then confirm. Use the main frame for screenshot capture.
6. Turn on **High detail** for dense large pages (more API calls), **Context** for previous-panel dialogue continuity (previous dialogue is sent to Gemini), and **Auto-Scroll** for lazy-loaded panels. **Slice Tall Panels** defaults on. For accessible embedded frames, use **Open embedded reader frames**; those frames have independent HUDs. Crop Area translates a selected part of an HTML image; use visible-region mode for other sources.

## Using Gemini in v18.2.2

Choose **Use v18** in the picker. Leave **Recognize audio locally** unchecked. Set the spoken language to Japanese or Korean for single-language dialogue and choose your target. All audio modes still require confirmation. Switching versions reloads the tab.

- **Timed captions** uses existing subtitle times. Use this first when a track is available. The reader can repair up to four missing, copied or suspicious lines together. Valid translations keep their original cue IDs and timing.
- **Look ahead** uses Gemini for supported prerecorded video. Adaptive mode sends the first clip at a speech pause after 2.2 seconds of source audio or at 6.8 seconds of continuous audio. The extra two seconds of source give names and sentences more time to finish, adding up to half a second of buffering at 4× playback. When the buffer runs low it also checks for pauses after six seconds on later clips. One second of overlap helps with cut sentences. If the website blocks the second player, use Live.
- **Live** streams tab sound to Gemini in 20 ms packets. For a prerecorded video, pause it and press Play when **Listening** appears to avoid losing opening words during connection setup. In two conversation samples the first translated words still took about 2.2 seconds after speech began. The reader indicates whether tab audio is silent or Gemini has received audio without returning text. If that happens, check playback and the selected source language. A silent passage can also cause the warning. A local session never changes to Gemini audio on its own.
- **Distinguish speakers · experimental** optionally adds labels such as **[Voice 1]** in Live and Look ahead. Matching runs locally alongside Gemini. Short replies, similar voices, music or overlapping speech can cause missing or incorrect labels. Voice numbers apply only to the current session. Timed tracks skip voice analysis. In v18.gpu the option is **Label voices on device**.
- **Subtitle names · local corrections** accepts one rule per line. Enter `1 = Yuna` to name Voice 1 or `Yu-na = Yuna` to correct an exact spelling. These rules apply to display and exports in the current tab. Check the numbers when restarting, since they can change. For model guidance use **Save terms**.
- **Manhwa** uses the faster continuous strip layout by default. It is available in both v18 modes. Keep the two parallelism controls on Auto and High detail off for typical pages. Turn off **Optimize long manhwa strips** or use High detail if a dense chapter loses small lettering. Cached panels keep their previous translations.

See the [18.2.2 dialogue and six-key tests](docs/results/DIALOGUE_TESTS.md) and [18.2.1 rollback ZIP](release/history/Manga-Pro-18.2.1.zip). Earlier results include the [18.2.1 Gemini field tests](docs/results/REAL_GEMINI_RESULTS.md), [18.2.0 measurements](docs/results/GEMINI_RESULTS.md) and [18.2.0 rollback ZIP](release/history/Manga-Pro-18.2.0.zip). The [18.1 archive](release/history/Manga-Pro-18.1.0.zip) retains the previous GPU release.

## Using v18.gpu

1. Open **GPU settings** in the picker. Choose **Load Whisper Small and test speech**. It runs two passes on bundled English audio without opening a tab recording. Check the active adapter and the first and warm timings. The GPU option preloads the model when the reader opens on a video. You can turn preloading off.
2. On this laptop Brave selected NVIDIA automatically. Chrome initially chose Intel. If needed, save open work, exit the browser completely including background processes, then run [Chrome-RTX.cmd](release/launchers/Chrome-RTX.cmd) or [Brave-RTX.cmd](release/launchers/Brave-RTX.cmd) from this project. These optional launchers request the high-performance GPU for that browser session. They are outside the extension ZIP. Check **GPU settings** again. Browsers can still select a different adapter.
3. On a video tab, choose **GPU → Use v18.gpu**. Select **Japanese** or **Korean** as the spoken language and choose a target. Use **Timed captions** when available, **Look ahead** for supported prerecorded video and **Live** for streams. Local speech recognition starts enabled for the last two modes. Gemini translates the transcript when the languages differ or the source is Auto. GPU failure falls back to Whisper Base on CPU. **Label voices on device** adds optional anonymous labels to recognized speech. Labels may be omitted or incorrect, especially with rapid speaker changes.
4. For manhwa leave **Optimize continuous strips** on and both concurrency settings on **Auto**. Turn on **High detail** for dense small print. To suggest who speaks, open **Series memory**, enter a series, choose **Use series**, enter a character profile such as `Minsu | round glasses, red scarf = formal with elders` and click **Save terms**. Hover over a translated bubble to see a likely match. This relies on the selected descriptions and Gemini's reading of the art. It is separate from video voice labels.

See [hardware results and limitations](docs/results/GPU_RESULTS.md). The [original 18.0.0 archive](release/history/Manga-Pro-18.0.0.zip) remains available without the additional GPU weights.

## Using v18

The original v16.8 and v17.1 readers, request handlers and worklets remain in the package. The toolbar picker and manifest are shared. V18 has its own cache and settings. It inherits v17.1's queue, preview, checkpoint recovery, editing, local reader, subtitle exports, vocabulary and translation modes.

1. **Detect missed lettering.** Standard mode runs PaddleOCR on unconfirmed empty readings. Enable **V18 · Local AI and review → Check every slice for missed text** for a parallel check on first-pass tiles. WebGPU is attempted for vision when a hardware adapter is available. CPU fallback uses WebAssembly. Detection finds candidate regions. Gemini still reads and translates the text. A detector failure leaves ordinary translation available.
2. **Repair the artwork.** Choose **Edit bubbles**, hover over a text box and press **Repair**. LaMa replaces the selected rectangle from the surrounding artwork and keeps the translation above it. It can erase detail or invent background pixels. Use **Undo** to discard a result. Export the rendered page to keep the repair. The patch belongs to the current overlay and is discarded if its geometry changes, the page reloads or the overlay is replaced. CPU processing can take a minute.
3. **Recognize speech on the device.** Enable **Recognize audio locally** for Live or Look ahead. Select the spoken language explicitly. Using the same spoken and target language keeps recognition local and requires no Gemini key. With different languages or Auto, Gemini receives text for translation. Local recognition errors never cause a fallback to audio upload. The model uses the CPU and can struggle with names, music, accents and rapid dialogue. The silent local player runs at 2×. Cloud look-ahead retains adaptive 2×–4×.
4. **Keep character voices consistent.** Under **Series memory**, select a target language, enter a series, press **Use series**, then enter one line such as `민수 = Polite with teachers, casual with friends`. **Save terms** saves both terms and voice profiles. Use up to 32 profiles. The model gets guidance for identified speakers. This feature does not identify people by their voice or face.
5. **Check the translation.** V18 checks source digits, preferred names, unusually short answers and question punctuation. Each eligible slice or timed text batch can trigger one additional targeted review, with the usual model and key fallback for a crop. This may add cost and delay. A correction must improve the checks. Bad responses leave the first translation available. The score in the panel log measures these rules only. A score of 100 can still contain a mistranslation.

**Fastest subtitles** are usually **Timed captions**. With **Spoken language** set to **Auto** or the target language, v18 can reuse an existing matching track directly, preserving cue times without sending anything to Gemini. Uncheck **Prefer captions already in the target language** to force translation. When translating a track, the first batch normally starts with four cues and up to three more for context. Cloud look-ahead can dispatch the opening audio at a speech pause after 2.2 seconds of source material.

**Manhwa speed** comes from fitting continuous artwork into fewer overlapping slices when the same resolution and overlap fit, avoiding an extra canvas copy, compacting response field names and loading editing controls on demand. Keep deep scan off for normal chapters. Use it for missed lines. See [measurements, accuracy and limitations](docs/results/V18_RESULTS.md).

## What changed in 17.1

- **Faster tall strips.** In standard mode the reader checks for full-width solid gutters on vertical strips 480–1,000 pixels wide. Each new cut without overlap needs 64 uniform rows on each side, checked at original resolution. Other cuts keep the overlapping layout. High detail, model selection, JPEG quality and request limits stay unchanged. The queue can prepare up to two more slices while requests are running.
- **Better small lettering.** Fractional coordinates keep short lines visible on long canvases. Bubbles are measured as a group to reduce page layout work. Mixed untranslated words can trigger a crop retry. Up to two failed bubbles from a tile can be retried together using nearby dialogue for context.
- **Earlier subtitles.** The first batch of an existing subtitle track usually contains six lines, plus up to three following lines for context. V17 checks for clearly copied Japanese or Korean sentences. During adaptive look-ahead, the first clip can finish after 3.6 seconds of source audio if a pause follows sound. The visible player's speed stays the same. Shorter batches and retries can increase request counts.
- **Compatibility.** No new browser permissions. Your v17 cache remains available. Cached results keep their existing translations. For the prior version, the [17.0.0 archive](release/history/Manga-Pro-17.0.0.zip) includes the same v16 picker.

## Using the five v17 features

- **Blank regions** — The reader checks original pixels before upload. It skips uniform tiles and trims large solid top and bottom margins with a safety buffer. Even one differing pixel prevents a tile from being skipped as blank. Detailed artwork still goes through the usual translation process.
- **Bubble recovery** — When a response has good translations alongside up to four failed bubbles with valid coordinates, v17 can retry the failed crops. For a manual retry, choose **Edit bubbles**, hover over the bubble and click **↻**. A failed or ambiguous replacement keeps the original. Use **Crop Area** for dialogue the model missed entirely. Retries can incur additional charges.
- **Adaptive look-ahead** — Choose **Look ahead** for a seekable, browser-readable video. **Adaptive 2×–4×** starts fast and slows down as translated audio builds up. Uncheck it for fixed 2×. For a video with readable subtitles, try **Timed captions** first.
- **Subtitle cache and export** — Enable **Save timed subtitles locally** before starting Timed captions or Look ahead. Enable it again when revisiting the same video, language, mode and series. A changed media URL, caption track or corrected term list can trigger new translations. **Export** saves the lines prepared so far as SRT, VTT or ASS. Live exports have approximate timestamps. Stop and select **Clear** to remove the current timeline and its linked saved copy. Use **v17 settings → Storage** for bulk deletion.
- **Series memory** — Open **Series memory**, enter a name and choose **Use series** for each chapter or episode with the same target language. Manga and timed modes can learn names and terms from translation responses. Live uses existing terms. Select **Use series** again to review the latest list. Edit one `original = translation` per line and choose **Save terms** to replace and pin the list. Up to 80 pairs are kept per series and target language. Selected terms are shared with Gemini. Use **Turn off** to deselect the series or **Forget series** to clear its terms.

## Parallel manhwa translation in all versions

To use six saved keys, select **Auto** under **Options → Credentials → Simultaneous manga requests** and **Auto** under **Parallel panels** in the reader settings. Existing preferences are preserved. Keep experimental batching off to give small panels separate requests. No change to image resolution, OCR prompts, model preferences or output validation is required.

Auto allows up to six simultaneous manga requests across tabs when six distinct saved keys are available. With fewer keys the limit is five for five keys and four otherwise. A key may handle multiple requests where there are fewer keys than slots. Lower the request setting if the provider often returns HTTP 429. [Gemini rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) apply per project, so multiple keys may share capacity. Parallel requests can use available capacity and incur charges more quickly.

Leave **Slice Tall Panels** on. Standard mode uses taller sections on narrow vertical strips and reduces overlap while keeping a shared margin around each cut. **High detail** retains the denser layout for difficult lettering. Existing unfinished strips resume using their previous layout when saved slices are found.

The dashboard shows each panel's elapsed time, completed slices and generation attempts. Read-only previews appear while the remaining sections are processing. Only the final overlay supports editing and export. Stop removes temporary previews and keeps successfully saved sections for the next Start. An empty model response still needs confirmation from a different model. V17 bypasses this step for locally verified uniform tiles.

Auto opens up to six panels, subject to the request setting, key count and memory budget. The panel selector controls images in progress. The request setting also covers slices within a panel. **Context** preserves dialogue order by limiting the queue to one panel at a time. Independent slices inside that panel can still run in parallel. The extension gives the first slice of each strip priority and limits large canvas conversions to three at once.

## Key selection

Each independent manga panel or slice starts on an available saved key, rotating among equally busy keys. It stops at the first validated result. On failure it tries remaining distinct saved keys and finally a distinct temporary session key. Each new unit starts with the full list. The extension keeps active assignments in worker memory and releases them on completion or cancellation. Experimental batches of small panels use file order so compatible panels can share a request. Subtitle requests keep their existing order and dialogue context. Manual key tests check the model list only. A list error during translation falls back to direct generation. No synthetic generation probe runs on Start.

The extension removes obsolete local key restrictions, project labels, manual selection and diagnostic records. Provider limits and charges still apply. Request timeouts prevent a stalled connection from blocking the remaining keys. Cancellation and explicit provider safety blocks end that operation immediately. MANA stops new panels when every key reports invalid credentials, access, billing or rate limiting. Both ARC versions treat HTTP 429 separately, reduce parallelism and attempt bounded recovery. Long or daily limits retain progress for manual resume. No cooldown or credential lockout is stored. A network error, server outage or invalid response on one slice no longer disables other slices or panels. Gemini may be [temporarily unavailable](https://ai.google.dev/gemini-api/docs/troubleshooting) even if your key works. Manga Pro tries another model when available for server errors. Additional attempts can increase API usage. Stop a run if the service stays unavailable. Completed panels and reusable slices remain available. Use Start to try again or Restore for a cache-only pass.

## Video subtitles

Open the extension on the video tab. Select the **target language** for the subtitles and set **Spoken language** to the original dialogue, such as **Japanese** or **Korean**. Choose **Auto** for mixed languages. This setting guides the model. It cannot guarantee recognition. Choose one mode, press its start button and confirm what will be sent to Gemini.

| Mode | When to use it | How it works |
| --- | --- | --- |
| **Timed captions** | First choice for videos with a browser-readable subtitle track | Translates the track text in batches. Preserves the site's cue times and restores the original track setting on Stop. Select a track in the original language if available. Custom captions drawn on the page may be inaccessible. |
| **Look ahead** | Prerecorded video with a readable, seekable media URL | A silent second player reads audio at 2× in v16 or up to 4× in v17 and v18 cloud mode. The extension restores speech to normal speed before sending [audio clips to Gemini](https://ai.google.dev/gemini-api/docs/audio) and uses the returned phrase times. The visible player keeps its playback rate. |
| **Live · tab audio** | Live streams, embedded players or sites that cannot expose the media URL | In cloud mode, streams all audible tab sound to [Gemini Live Translate](https://ai.google.dev/gemini-api/docs/live-api/live-translate). Wait for **Listening** before playing. Captions appear as text arrives. The service requires Live Translate and [temporary token](https://ai.google.dev/gemini-api/docs/live-api/ephemeral-tokens) access. |

The two timed modes work on a visible video in the main frame. They pause a playing video while preparing the first translation and after seeking. A video that was already paused stays paused. The **Timing** slider moves lines up to three seconds earlier (negative) or later (positive). Both modes follow the visible player's clock and discard obsolete responses after a seek.

Look ahead starts with up to 6.8 seconds of audio in v18 adaptive cloud mode or up to six seconds otherwise and then overlaps subsequent clips by one second for context. It reads up to roughly 28 seconds ahead and uses extra bandwidth. It needs a direct HTTP(S) source that permits Web Audio access, including CORS for other origins. Blob or MediaSource players, DRM, some signed URLs and live streams may prevent a second player from reading audio. Use Live mode when this happens. Speech recognition, clip boundaries, music, network delays and fast playback can still cause late or missed lines. Live mode cannot preview speech that has not happened yet.

Only one subtitle session can run at once. Use **Stop** before changing language or mode. Pausing or minimizing the dashboard leaves the session active and can allow further uploads. API charges may apply to each request, including overlapping audio and retries. No version requests microphone input. Saving timed subtitles locally is opt-in in v17 and v18. Live capture follows [Chrome's tab audio guidance](https://developer.chrome.com/docs/extensions/how-to/web-platform/screen-capture).

## Build from source

Install Node.js (20 or newer recommended) and npm. In PowerShell, run:

```powershell
npm install
npm run build
npm test
```

The v16 runtime is checked against the 16.8.0 release fingerprints. The separate v17 worker and reader are built by `scripts/build17.mjs` using shared source and the additions in `src/v17`. Only TypeScript is required as a dev dependency. The `build` script compiles `src/core.ts` and packages the retained and upgraded JavaScript browser integration. There is no Webpack or obfuscator requirement. The TypeScript source is the typed core, not a complete rewrite of every legacy JS file.

The v18 build is layered over those verified inputs by `scripts/build18.mjs`. Model files are included in `vendor/ai18`. See the [model notices](vendor/ai18/NOTICE.md). Packaging verifies their hashes against `scripts/ai18-files.json`. No models have to be downloaded at runtime.

### Rebuild the v17 scanner

The extension ships with `dist/strip_scan.wasm`. With the Rust toolchain installed, these commands build only the new scanner, keeping the v16 binary intact.

```powershell
rustup target add wasm32-unknown-unknown
cargo test --manifest-path rust-v17/Cargo.toml --offline --target-dir "$env:TEMP/manga-pro-17-scan"
npm run build:rust17
npm test
npm run package
```

The scanner processes at most 262,144 RGBA pixels per transfer. A JavaScript implementation performs the same checks if WebAssembly cannot load. Run `node tests/bench-scan.cjs` to compare both implementations including the memory transfer.

### Original Rust/WebAssembly core

The 16.8.0 runtime fingerprint includes its original binary. Rebuilding it with another compiler may change the fingerprint. Preserve the archived binary for releases that include the v16 picker.

Install the Rust toolchain from https://rustup.rs (Windows may need the Microsoft C++ build tools for native tests). Then:

```powershell
rustup target add wasm32-unknown-unknown
cargo test --manifest-path rust-core/Cargo.toml
npm run build:rust
npm run build
npm test
```

`build:rust` compiles `rust-core/src/lib.rs` with Cargo and copies the output into `dist/manga_core.wasm`; a generated config enables it. Reload the extension. The WASM loader falls back to TypeScript if the binary is absent or cannot instantiate. The bundled Rust kernels cover gutter scoring, rectangle overlap and artwork measurements. Browser decoding, rendering, hashing, queues and networking run in JavaScript.

## Implemented behavior

- On-demand injection with optional per-chapter resume. Subtitle capture requires an explicit start each time.
- Normal HTML images, responsive and lazy image URLs, readable Canvas 2D, open shadow roots; simple single CSS backgrounds rendered `100% 100%` without repetition. Explicit iframe injection where permission allows. Screenshot region fallback for rendered WebGL, SVG, complex CSS and inaccessible DOM when browser capture is permitted. Static screenshot overlays are not attached to scrolling content inside a nested reader and may drift when that reader changes; reset and recapture.
- Adaptive horizontal gutter detection, overlapping vertical or horizontal strip slicing, optional high-detail 2-D overlapping grid, normalized coordinate mapping and text-aware duplicate checks. Maximum 32 tiles and 120 accepted boxes per image; large/complex pages may require regions. Higher resolution retry for ordinary model errors.
- Gemini model discovery using the configured key and live `models` endpoint; preference for flash or lite, fallback between eligible discovered models. Direct structured JSON OCR + translation; checks for untranslated output, invalid boxes, truncated responses and partial failures. Context mode retains up to 12 recent translations per document/target language (in worker memory), included in the cache key. No guarantee of perfect OCR, language detection or model compatibility.
- Up to six image jobs can run concurrently. Stop cancels active requests for the initiating document. Completed tiles are checkpointed. Already-sent requests may incur charges.
- SHA-256 of acquired image bytes + settings + page + optional context, IndexedDB with 1,000-record LRU, scoped chapter clearing, no automatic migration of legacy URL cache. Incomplete panels are kept separately from completed translations. Independent empty results from two models can confirm an artwork-only panel. Manual edits are persisted for full-image records with a valid cache key; crop-only edits without a cache record are session-local.
- 18 MiB network download ceiling, approx. 16.5 MiB base64 input ceiling, 32 MP decoded-image ceiling, 24,000 pixel dimension ceiling, pre-decode header checks for PNG/JPEG/GIF/WebP, smaller tile canvases and event-driven overlay updates. AVIF and uncommon image headers use visible-region fallback. Full bitmap decoding, Base64 messages and archive assembly still use RAM. `createImageBitmap` may allocate more memory than estimated. Exports compress and release each canvas, retaining compressed page data; a 128 MiB compressed export budget is enforced per accumulation (individual over-budget pages are skipped with error logs). Large pages may be rejected by design.
- Original editable bubble HUD, drag/resize/font controls and SFX styling; JSON, PDF, ZIP and CBZ export. PDF uses a small image-only writer; ZIP/CBZ use bundled JSZip. Export is limited to translated pages currently present in the DOM. V18 adds manual local inpainting and local text region detection.
- Keys remain in trusted extension contexts. API requests use a key header. The Live socket uses a temporary token. Optional website access enables cross-origin image acquisition, frames and chapter refresh. See [privacy notes](docs/security/PRIVACY_DRAFT.md).

## Verification / manual test checklist

- Run npm test for the Node tests and npm run package to rebuild the ZIP. The optional tests/browser-live.cjs smoke test requires playwright-core and CHROMIUM_PATH pointing to a Chromium browser. It uses a local fixture with synthetic audio and mocked messages. Set MANGA_EXTENSION_TEST=1 to exercise an unpacked extension copy in an isolated profile with a local fixture and simulated Gemini responses. The test holds later sections of a Korean strip until the preview and progress are visible, then checks the final overlay. It also verifies six simultaneous panels using six distinct synthetic keys. The three-version checks cover the version picker, isolated caches, blank detection, bubble recovery, series terms, subtitle replay, export and adaptive audio.
- For a synthetic before/after benchmark set `MANGA_EXTENSION_TEST=1` and run `node tests/browser-live.cjs` with `MANGA_BENCH=baseline` and again with `MANGA_BENCH=current`. The baseline uses the hash-checked 17.0.0 worker, reader content and audio worklet from the ZIP. Each case uses three 600 × 12,000 canvases, six synthetic keys, eight returned text boxes per request and a simulated 300 ms provider delay. The reported times include image preparation and overlay layout. This benchmark does not measure live provider speed or translation quality.
- For a real subtitle test, use a short clip with permission to share its audio. Check language, sound, seeking and Stop. Verify the capture indicator disappears. No live Gemini test is included in automated checks.
- On your own Chrome, first load the extension, check the service worker console for errors, and try a normal manga page. Test image translation, Stop during a request, Start again, change language after Reset, close and reopen the HUD, inspect cache hits, edit/resize a bubble, export each format, and test unusual reader layouts. For a synthetic local reader, run `python -m http.server 8000` from the project and open `http://localhost:8000/fixtures/index.html`. The privileged fetcher deliberately rejects localhost/private image URLs, so the fixture's Canvas and normal same-origin readable images can be tested directly; use screenshot selection for the CSS background if the fetcher rejects its URL. Choose a non-English target if testing the English sample. Use real sites only with permission to access the content.

See [v18 verification](docs/results/V18_RESULTS.md) for the comparison benchmark and optional model tests.

## Important limitations

Browser system pages, extension stores, DRM, permission-restricted frames, unusual image sizes, hostile styles and custom players can prevent translation. V18 bundles local detection, speech recognition and artwork repair. It still relies on Gemini for translating across languages. See the [privacy notes](docs/security/PRIVACY_DRAFT.md) for details.
