# Reader image access and click tests

An isolated Chrome profile loaded the extension with test-only host grants and no Gemini credentials. The browser harness opened actual public reader pages. It called the extension's image acquisition and cache-only translation path for three images per chapter. Success means that the worker obtained the image and reported a cache miss in the empty profile. This does not measure OCR, translation or whole-chapter completion. The reader may already have loaded other images. No source images are exported by the harness.

| Site | Sample | Observation |
| --- | --- | --- |
| Comix | One Piece 1201 and 1202 | The original domain led to a new reader domain. Six image hosts across six pages. Empty fixed links covered the viewport. Three direct artwork clicks per chapter after the guard activated, with no popup or navigation. |
| ManhwaBuddy | One Piece 1201 and Solo Leveling 200 | Separate image subdomains. Without host grants the extension reported missing permission. With the test grants all six requests succeeded, including strips over 12,000 pixels tall. |
| MangaForFree | No Man’s Land 101 and 102 | An offer frame in a fixed full-screen container intercepted the hit test. After the fix the artwork received all six test clicks. Pixels came from the existing images. |
| WEBTOON | The Lone Necromancer 1 and 2 | The reader used 1 × 1 placeholders. With host access the first download returned 403 and the recovery attempt succeeded. For three sequential panels per episode, the old path took six requests and the updated path took four. Only one loaded artwork target per episode was clicked. |
| MANGA Plus | Dandadan 256 and Noisering 15 | All six samples used local pixels. A separate visible overlay obscured the second title. No click attempted through that overlay. |
| ToonGod | Landing page in Chrome and Brave | HTTP 403 browser verification before the reader opened. No attempt to bypass it. |

A follow-up Brave run with ARC 3 confirmed image access at the beginning, middle and end of both WEBTOON episodes (including candidates 106 and 211 of episode 1), Solo Leveling 200 and No Man’s Land 101. All 12 checks reached the cache lookup. Brave also passed the separate opening-panel tests for the two Comix and MangaForFree chapters. The first request on each WEBTOON episode needed one retry, followed by two first-attempt successes. Parallel requests already in flight can still each receive a 403.

The live test checks hit targets before clicking. It never deliberately clicks an advertisement. Popups are counted and closed. Off-list top-level destinations are blocked in the test harness. Dynamic ads, site changes, private sessions, viewer settings, login requirements and other locations can give different results. Comix mounted only a few panels at a time. Check the chapter numbering after scrolling a virtualized reader.

## Repeating the checks

Use an installed Chrome or Brave and the Playwright Core test dependency. Set CHROMIUM_PATH and NODE_PATH as in the other browser tests. Build with npm run build first. Run node tests/reader-sites.cjs with the mode followed by quoted public chapter URLs from the allowlist.

- list shows chapter links.
- check probes the first three images with the small test permission set.
- granted includes additional observed image domains in the test copy only.
- spread uses ARC 3 and samples the first, middle and last image in the current set of reader candidates.

The tests use no personal profiles. The deterministic MP_IMAGE_TEST suite in tests/ink.cjs also checks denied origins, cleanup, interactive forms, and synthetic popups across all five engines.
