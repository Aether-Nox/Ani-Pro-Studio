# Gemini subtitles and manhwa in 18.2

Use **Use v18** and leave **Recognize audio locally** unchecked. This is the default for standard v18. **Use v18.gpu** remains a separate choice with its own local speech preference. See the [setup guide](../../README.md#using-gemini-in-v1822). There is no change to a saved GPU preference or automatic switch from local recognition to cloud audio.

## What changed in subtitles

| Stage | Previous standard v18 | v18.2 |
| --- | --- | --- |
| Gemini Live capture | 100 ms per audio packet | 40 ms per packet |
| Connection setup | Connection followed capture and early audio was discarded | Connection and capture start in parallel with up to 1.2 s of recent unsent audio retained |
| Model list on a cold timed request | Up to 12 s waiting before trying generation | Up to 450 ms before trying the existing fallback aliases. Look ahead can start the lookup while it collects audio |
| Adaptive cloud opening | Earliest speech pause at 2.6 s, otherwise 6 s | Earliest speech pause at 2.2 s, otherwise 4.8 s |
| Timed text corrections | One suspect line per review, entire batch retried on a missing or copied line | Up to four lines per targeted request, with adjacent original text and original cue IDs |

The numbers in the table are code settings. At 4× playback a continuous 4.8-second opening takes about 1.2 seconds of ideal capture time, down from 1.5 seconds. A generated 3.4-second sample with a pause took 1,084 ms to prepare in one Chrome run. Cloud response time, buffering, browser scheduling and recognition still matter. A smaller packet only reduces the capture portion of latency. It cannot guarantee immediate subtitles.

The browser simulation withheld Gemini setup until twelve 40 ms audio packets had arrived. It used a generated audio stream, the actual extension worklet and offscreen port, a simulated socket delivering two text fragments, and a downloaded SRT checked for the complete sentence. Additional tests exercise the bounded queue, a seek during setup, rejection of stale frames, key fallback without quotas or cooldowns, partial Japanese and Korean text repair, and local-only audio. A provider safety block stops the operation. Unresolved missing cues trigger ordinary fallback instead of saving an incomplete batch. Optional reviews can add cost. A matching timed track can run without any model request.

## Manhwa measurement

Chrome ran six alternating trials per layout in a temporary profile. Each trial started with three fresh 600 × 12,000 strips. The test used six synthetic keys, a 300 ms simulated provider delay and eight returned boxes per request. Both arms used the same 18.2 build, with **Optimize long manhwa strips** disabled and enabled. This isolates the layout change. Both reached six simultaneous requests.

| Artwork | Original layout median | Optimized median | Requests | Difference |
| --- | ---: | ---: | ---: | ---: |
| Continuous strip | 2,017 ms | 1,747 ms | 15 → 12 | 13.4% less time |
| Wide white gutters | 1,858 ms | 1,901 ms | 15 → 15 | 2.3% more time |

Continuous runs ranged from 1,714–2,149 ms with the previous layout and 1,519–1,947 ms with the optimized layout. For wide gutters the layout and request count stayed the same. The timing ranges overlap. The optimization preserves width and overlap and keeps verified gutter cuts. For small text, check the results against **High detail**. Only identical, complete first-pass results with matching context within a run are reused. Prior slice layouts can still be resumed.

## Verification and limitations

All 128 automated tests passed. Chrome and Brave both passed the packaged extension checks, including the simulated live audio stream, subtitle exports, seekable video, matching captions, number correction, parallel requests and older readers. The 3.4-second clip took 1,093 ms in Chrome and 1,108 ms in Brave in these final runs. The ZIP has 91 runtime files, no new browser permissions, and the archived v16.8 and v17.1 engines match byte for byte. The [previous 18.1.0 ZIP](../../release/history/Manga-Pro-18.1.0.zip) is available separately. The [18.2.0 ZIP](../../release/history/Manga-Pro-18.2.0.zip) has SHA-256 `1f1e502ae9a3c7d344bd6c8e4a67bb8865bdd629df63b47e73e320da510076de`.

No personal Gemini key, real provider call, production video or human-rated translation was used in these tests. They establish local processing behavior and simulated outcomes. The reported video was unavailable for reproduction. The earlier GPU recognition measurements do not establish real-world subtitle availability.

To reproduce, run `npm test`, `npm run package` and `python scripts/verify18.py`. For browser verification, make `playwright-core` available and run `node tests/browser-live.cjs` with `CHROMIUM_PATH` set to the browser, `MANGA_EXTENSION_TEST=1`, `MANGA_RELEASE=1` and `MANGA_FAKE_LIVE=1`. Set `MANGA_CHROME_TEST=1` for Chrome. For the layout comparison add `MANGA_BENCH=strips`. These checks use a disposable profile and a test copy with host access restricted to a local fixture.
