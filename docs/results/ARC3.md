# ARC 3.0 field report

The release keeps ARC 2.0 and MANA selectable. ARC 3.0 offers a choice between buffered synchronization and continuous Live playback. It did not consistently beat either earlier engine. The timings below are individual runs on this laptop. They do not establish accuracy rates or deadlines.

## Subtitles

The real Gemini runs used the two public Japanese and Korean conversations described in [dialogue preparation](DIALOGUE_TESTS.md). Each has an annotated 400 ms lead-in. English was the target. A temporary Chrome profile ran the extension with simulated tab capture for Live and actual video playback for Sync. Each session used the opening excerpt. Live input started after Listening. The Live figures exclude the initial connection. The comparison figures for prior versions come from [ARC 2.0 tests](ARC2.md).

| First text measured from speech onset | Japanese | Korean |
| --- | ---: | ---: |
| MANA Live, earlier test | 2.159 s | 2.074 s |
| ARC 2.0 Live, earlier test | 2.224 s | 2.180 s |
| ARC 3.0 Live | 2.206 s | 2.252 s |
| ARC 3.0 Sync, playback clock after buffering | 0.644 s | 0.315 s |

Live connected in 3.270 s and 2.420 s before the recordings started. Sync rendered its first text **16.050 s and 16.812 s after Start**. Playback paused again on both recordings. The playback-clock figures describe alignment of the opening cue only. Uninterrupted live speech still took more than a second. On a separate local fixture with an English caption already present, the first packaged Lite build showed it 7 ms after its cue in Chrome and 2 ms after its cue in Brave without calling Gemini.

**What changed during testing.** Two initial 12-second requests timed out with no subtitles. Preferring full Flash also caused 503 errors and timeouts. Minimal reasoning produced questionable names. The release uses Flash Lite first for cloud audio, keeps the standard low reasoning setting, allows 24 seconds for the initial request and prepares up to two clips in parallel. Sync detects quiet lead-ins and pauses between phrases. It can pause visible playback for a slow response. A 45-second limit on a continuous hold prevents waiting indefinitely. Future audio can be sent before you watch it. Use Live when that trade-off is unsuitable.

**Accuracy checks.** Both modes conveyed the Japanese Obon break and visit home, and the Korean mask, bus and crowd discussion. One Japanese Sync line described relaxing at an apartment. One Korean fragment introduced stretching. Some short cues were hard to read. The system missed or merged brief replies and left several speakers unlabeled. Live produced two voice labels on each recording, but a label can still be assigned to the wrong person. Verify names manually. No independent full bilingual scoring was performed.

## Comics

The [same public readers and sampling method](ARC2.md) provided seven images from five Japanese and Korean chapters. Each comparison shared the same rendered pixels across engines and waited 66.5 seconds between runs. The six authorized project keys were available. The test measures Start through queue summary for selected images. It does not measure completion of entire chapters. Provider traffic and errors differed. Some audio testing overlapped the comparisons.

| Run | ARC 3.0 | ARC 2.0 | MANA v18 |
| --- | --- | --- | --- |
| ARC 3.0 first | 7/7, 12 calls | 7/7, 19 calls, 30.836 s | 6/7, 35 calls, 49.772 s |
| MANA first | 7/7, 27 calls, 49.157 s | 7/7, 14 calls, 13.642 s | 7/7, 14 calls, 19.072 s |

The first ARC 3.0 elapsed value was truncated in the captured log. Its last HTTP response finished about 16.36 s after the first API request began. That interval excludes setup and rendering. All six slots returned success on that run. In the reverse comparison ARC 3.0 encountered 14 fallbacks and one HTTP 429. After these tests I changed the comic scheduler to prefer the existing alternate model after consecutive 503 responses or timeouts on the same model. The scheduler still checks for safety blocks and retains completed work.

**Follow-up and fix.** A separate ARC 3.0 run after the overload change completed 6/7 in 36.112 s with 25 calls. Three of six slots reported a daily 429 during a repair. The logs showed repeated successful HTTP responses followed by attempts on a second model. The harness did not preserve the raw response bodies. I stopped paid tests. The final fix remembers which model produced unusable output for that single crop. When a fallback model is rate limited, a crop that already received an unusable answer remains eligible for manual repair without pausing unrelated panels. Real access failures across the pool still trigger recovery. This last change was validated with simulated responses only. The isolated test profile was disposable. It did not transfer sample translations to a personal library.

The next-day transition and the aspiring novelist's sentence were correctly conveyed in spot checks. ARC 3.0 consistently used ongoing action for the Korean comment in these comparisons. Japanese display text and clipped words remained ambiguous. Different numbers of regions can reflect grouping or missed text. A completed panel and an internal score of 100 do not prove translation accuracy.

## Local regression checks

- 157 automated tests passed. Checks included out-of-order responses, cancelled audio after seeking, overlapping work, independent crop repair, provider errors, quiet openings and cache isolation.
- In Chrome and Brave the first Lite fixture restored the same cached panel nine times without API work. Median response time was 4 ms and 7 ms respectively, excluding drawing and final overlay painting. The simulated 15-slice workload was slower than MANA in both pre-fix three-sample runs. Chrome medians were 597 ms vs 560 ms and Brave medians were 632 ms vs 561 ms. Other checks ran concurrently.
- A synthetic 47-panel queue received six 429s on one panel. All 47 completed in 53 calls. The other 46 uploaded once. Tests also checked cache-only lookup across ARC versions, native caption selection and restoration, number review, cancellation, stale responses and switching back to MANA.
- Full-package Brave regression checks passed for older versions, local Whisper, subtitle exports and all three local readers. Verification covered the seven historical engine packages, 108 current runtime files, unchanged permissions, and the 34 original release files. The ARC 2.0 reader bundle's SHA-256 matches the backup.

The Lite rerun in both Chrome and Brave after the crop change preserved the valid bubble, saved the partial work, released every key and succeeded on retry in a simulated alternate-model limit across six slots. The warm restore median was 4 ms in Chrome and 2 ms in Brave. The native caption appeared 8 ms and 6 ms after its timestamp respectively. On the synthetic 15-slice case the Chrome median was 285 ms for ARC 3.0 and 294 ms for MANA. Brave measured 284 ms and 285 ms respectively. The variation across runs is larger than this difference.

## Reproduction

See the [build and browser instructions](../guides/ARC.md). Real requests can incur charges. The optional test harness reads credentials from the local project environment file. Use MANGA_REAL_TEST=yes and MANGA_ARC=3. Run **node tests/real18.cjs chapters** with MANGA_PAIRED=3 or 4 and MANGA_SPACED=1. For Live use MANGA_LABELS=1 and MANGA_WARM=1 with **node tests/real18.cjs live jatalk.wav** or **kotalk.wav** in separate runs. For synchronized playback, use MANGA_LABELS=1 and MANGA_SIX=1 with **node tests/real18.cjs sync jatalk.wav kotalk.wav**. The packaged extension contains neither the environment file nor test credentials.

## Subsequent timing work before the Ink refresh

Early Sync is optional. It can send the first clip after sustained voice followed by a quiet interval. Shorter openings can provide less linguistic context. The normal setting remains available. Replaying the recorded PCM frames with **node tests/arc3-opening.cjs** changed ideal 4× collection from 725 to 425 ms for Japanese and from 1,575 to 525 ms for Korean. This excludes browser startup and all provider processing. The earlier cloud measurements above remain the latest paid measurements. These local tests cannot establish faster Gemini replies or equivalent translation accuracy.

Live · existing captions follows the player's target-language track without pausing or sending audio. The displayed cue arrived 2 ms after its timestamp in the packaged Brave fixture. The player determines when text becomes available. Live · tab audio still translates speech. Its on-screen timing estimate starts at the first detected sound, which may include music or noise.

For comics a retry can reuse validated text when the same prompt, image and missing regions match. A simulated failed crop followed by a retry required one additional generation call. A three-sample Brave test of 15-slice synthetic panels measured medians of 276 ms for ARC 3.0, 277 ms for ARC 2.0 and 304 ms for MANA. Other runs reversed this order. No general speed advantage is established.
