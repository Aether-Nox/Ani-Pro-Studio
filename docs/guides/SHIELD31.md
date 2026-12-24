# Shield 3.1 · Manga Pro 18.2.6

[Results and audit](../results/SHIELD31.md) · [Install packages](../../release/README.md) · [Prior version and signing notes](SHIELD3.md)

## Getting started

On desktop open Shield from the popup on a website, then choose **Shield settings & diagnostics**. This opens **Ad blocker** immediately above **Experimentation** in the Ink v18 Control Center. The browser must grant site access for filtering. Opening the Control Center without a site still allows global changes. Open it from the site's popup to review that site.

On Android install the signed 3.1 APK over a build with the same signing identity. Export anything important before changing installations. Open a shared link or use the address bar. Use the Shield mode button and choose **Dashboard**. The tab strip provides a group menu, current group tabs, new tab and overview. Long press a tab for actions. The overview can hibernate background tabs. Closing all tabs discards website state. Use the **Translate** icon for translation.

**Standard** blocks known hosts. **Pro** adds network, scriptlet and page rules. **Fortress** adds a Brave-derived supplement and navigation checks. Change **Version** to Shield 3.0 and save to use the earlier filtering path. Refresh affected pages after a change. Already executed scripts and network requests can survive a rule change. Browser-level blocking, including Brave Shields, has independent settings.

## Android full chapters

Choose **Translate → Translate full chapter → Translate**. Stay on the same tab. You can read and scroll while the reader processes directly accessible panels. It will briefly move the page if a site only creates images when they enter the viewport. Touch during an automatic move to interrupt it. Tap **Translate full chapter** again to retry unfinished sections in the current document. Switching tabs or navigating cancels a running translation. This mode handles the open chapter only.

The reader requests images through the website's browser context. If a site restricts direct access, review the separate visible-crop prompt. Crops can include content covering a panel. Stop the run if anything sensitive is visible. Some protected viewers, cross-origin frames and readers that recycle their page elements may not work. The separate **Import loaded pages into Ink** option still imports only loaded images.

Eco uses one lane. Balanced and Performance can use two with multiple keys and enough free memory. Device pressure reduces parallelism. Automatic translation stops at 500 sections per run. A section can be part of a tall panel. Calls to Gemini can cost money. The reader allows up to two additional retries per chapter run for empty HTTP 502, 503 or 504 failures and at most one per failed section. Existing engine and rate-limit handling still applies.

If you see **Site count includes extras. End unverified.**, the site reports more entries than it loaded and ends with non-comic content. Check the last visible panel. Run full chapter again if more pages appear.

[Read the test results](../results/ANDROID-HYBRID.md)

## Compatibility and privacy

- Each site has six controls for basic visual hiding, procedural filters, scriptlets, Brave domains, popups and navigation. Parent exceptions apply to subdomains. Change an inherited exception on its parent. Existing page scripts may need a reload.
- For a payment or other trusted workflow, temporarily permit requests and links on the current site and tab. Resume in the dashboard. Android clears this permission at the next page load. Desktop uses session rules scoped to the original tab and initiating domain. Visual hiding is separate. Browser popup policy and Android's link confirmation still apply.
- Counts on desktop depend on the browser's permission to report matched rules. An em dash means unavailable. A network match may be an exception or redirect. EasyList and EasyPrivacy attribution uses ruleset names. Android uses an EasyPrivacy host index for classification. Other blocks can include custom rules. Android retains counts for up to 64 recent site hosts in process memory. Diagnostics contain aggregate data. No URL history or request bodies are exported.
- Use one hostname per line for custom blocks. Prefix an exception with `@@`. Allow entries win over matching blocks. Regional options cover .jp, .kr and .cn hostname subsets of the bundled lists. They cannot identify language or geography for all sites.
- Optional supplemental updates require a trusted public HTTPS URL and signing key fingerprint. No third-party feed is enabled by default. A signed payload supplies host data only. Invalid updates leave the previous list active. The daily check runs on startup when enabled and configured, on Android when Ink becomes ready. A successful manual rollback swaps in the previous pack. Keep the signing key fingerprint independent of the feed.

## Memory profiles

To keep a page ready, tap the book icon to return to Ink. To release it, use **Close tab**. In the reader menu, **Close site and free memory** closes the last tab. If multiple tabs are open, check the confirmation before closing all groups. Save any unfinished work on websites first.

When the last tab closes, Shield 3.1 releases spare capture buffers and page filters. On supported devices the app can also retire the WebView renderer and reload an idle Ink home. This can add a short pause on return to Ink. Other tabs, including hibernated tabs, prevent this reset. Ink keeps its renderer when it needs to preserve a workspace or pending work. See the [Android reader measurements](../results/ANDROID-READER.md).

| Profile | Desktop shards / scan interval | Android decision cache / decoded budget | Android reader behavior |
|---|---|---|---|
| Eco | 2 / 380 ms | 128 / 16 MiB | 1 job, on-demand filters, minimal motion, 60-second idle release |
| Balanced | 6 / 160 ms | 512 / 32 MiB | Adaptive up to 2 jobs, active filters, 3-minute idle release |
| Performance | 16 / 95 ms | 2,048 / 48 MiB | Preloaded indexes, up to 2 jobs, 10-minute idle release |

The desktop scan interval applies to the generic overlay inspector. The browser controls page memory. Android caps live tabs separately and can hibernate earlier. Import and memory-constrained paths can run sequentially. Ink home itself uses a trusted WebView. Launching directly into a shared website defers that WebView until needed. Reader snapshots preserve URL and scroll with up to 256 KiB of history per tab in memory. They are not a durable session backup. Interactive page state, form entries and offsets on dynamic content can change. Leave websites in a safe state before hibernating them.

Android compares flat native matching with Kotlin on-device. The faster verified path is used when native filtering is enabled. Other rule types still use Kotlin. The desktop network backend is Chromium DNR. Rust WASM serves indexed page data. Neither implementation replaces MANA or ARC.
