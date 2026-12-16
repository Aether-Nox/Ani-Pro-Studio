# V18.2.1 Gemini field tests

15 December 2026 · Chrome · one real Gemini key · Japanese and Korean to English

The original [18.2.0 build](../../release/history/Manga-Pro-18.2.0.zip) failed to show Look ahead captions on both public videos in the initial runs. After changes to model selection, retries and chunk boundaries, both produced captions. **Names and speech across chunk boundaries still need review.** These are individual observations from a small development set. There is no independent accuracy score or sustained throughput estimate.

## Video results

| Excerpt | Live first text from speech onset, estimated | Look ahead startup after fixes | First three successful Look ahead requests |
| --- | ---: | ---: | --- |
| [Japanese sports news](https://commons.wikimedia.org/wiki/File:Spoken_Wikinews_-_Japanese_001_170103_Hakone_Ekiden.webm) by Akaniji, CC BY 4.0 | 1.8 s | 3.706 s | 1.882, 2.235, 2.400 s |
| [Korean interview](https://commons.wikimedia.org/wiki/File:WIKITONGUES-_Hanbid_speaking_Korean.webm) by Wikitongues and Teddy Nee, CC BY-SA 4.0 | 2.7 s | 4.384 s | 2.299, 2.071, 2.639 s |

- **Live** used real video soundtracks played into the extension through a test MediaStream, the audio worklet and the Gemini Live socket. This avoids capturing private tabs and excludes the browser's tab grant. The first visible text arrived 8.473 s into Japanese playback, including about 6.7 s of music, and 3.135 s into Korean playback, including about 0.45 s before speech. These were baseline readings. The Korean retest with labels took 3.001 s from playback. Finishing a sentence could take longer.
- **Look ahead** measured from starting playback and activating the feature to the first overlay update. It pauses the visible player while a second player reads ahead at up to 4×. The Japanese test started six seconds into the video to skip most of the music. Korean started at zero. Startup includes buffering. It does not measure the delay of every subsequent cue.
- **Japanese** preserved the date, race, route and counts of 20 universities and 21 teams in the Look ahead sample. The broadcast title was generalized, a team description was awkward and the date repeated across a boundary. A narrow overlap fix was added afterward and checked with a regression test only.
- **Korean** covered the greeting, origin, interest in Taiwan, city and family size. The initial short clip cut off the name. Longer context improved the opening, but the name still changed between cues and one question was unsupported. Some captions covered long stretches of speech.
- **Reliability** changed after HTTP 503s and 12-second timeouts prevented startup. Look ahead now tries Flash Lite first, with an eight-second per-attempt timeout and alternate models for transient failures. A later Japanese request still returned 503. Outages can exhaust all candidates. Adaptive mode checks for an early pause after 2.2 seconds and allows 6.8 seconds of continuous opening speech, up from 4.8. Live now splits completed sentences into shorter cues. The Korean retest exported five SRT entries.

## Speaker labels

Choose **Use v18**, leave **Recognize audio locally** off and enable **Distinguish speakers · experimental** in Live or Look ahead. Local WeSpeaker matching runs alongside cloud recognition. It can leave a line unlabeled if the result is uncertain or late. The first Korean Live cue included [Voice 1]. Subsequent labels were intermittent.

| Alternating clips | Correct label | Unlabeled | Wrong label |
| --- | ---: | ---: | ---: |
| Earlier matcher | 11 | 4 | 1 |
| Revised matcher | 15 | 1 | 0 |

The test alternated four excerpts from each video at two lengths, 1.8 and 2.8 seconds. The same 16 examples informed the tuning. Speaker, language and recording conditions all changed together. This cannot establish accuracy for overlapping dialogue, rapid turns, similar voices or two people speaking the same language. Anonymous numbers are session-specific.

## Comic results

Chrome drew the original images on canvases. Times include processing and Gemini requests from pressing Start to the panel result. Each story page was tested separately. Rows combine the most recent successful runs across development builds.

| Public sample | Elapsed | Manual review |
| --- | --- | --- |
| [Shirohage manga](https://commons.wikimedia.org/wiki/File:Sample_of_SHIROHAGE_MANGA.jpg), しんぎんぐきゃっと, CC BY-SA 4.0 | 3.913 s | All three vertical handwritten texts translated sensibly. The 4096 × 3053 canvas previously failed before upload. |
| [Korean webtoon](https://commons.wikimedia.org/wiki/File:Webtoon_second_generation.png), Seoung13, CC BY-SA 4.0 | 5.656 s | Both intended text regions translated and reader controls excluded. The earlier 3.365 s result also covered navigation. The final run used two calls. |
| [Japanese Pepper & Carrot episode 1](https://www.peppercarrot.com/ja/webcomic/ep01_Potion-of-Flight.html) | 3.635, 5.086, 3.082 s | All five dialogue bubbles made sense. One sound effect read awkwardly. |
| [Korean Pepper & Carrot episode 1](https://www.peppercarrot.com/kr/webcomic/ep01_Potion-of-Flight.html) | 4.225, 4.972, 3.463 s | All five dialogue bubbles made sense, including the warning and final question. |

The short localized comic by David Revoy was compared with the [English edition](https://www.peppercarrot.com/en/webcomic/ep01_Potion-of-Flight.html). Each edition had three story pages and a separator. The native manga and webtoon samples are individual images. Full-length native commercial chapters and multi-key throughput remain untested with live Gemini.

The third Japanese page originally took 51.103 s and finished partially after a 503 and a timeout. The revised code limits supplementary context crops to 12 seconds, allows transient image failures to retry and suppresses unchanged decorative numbers alongside real text. The successful retest used one call and skipped a decorative number. Network variability and different responses also affect these timings. Canvas handling now accepts up to 32 megapixels subject to a 16 MiB encoded PNG limit.

## Reproducing the checks

[tests/real18.cjs](../../tests/real18.cjs) runs in a temporary Chrome profile with a loopback server and an instrumented copy of the runtime. Install Playwright Core and set CHROMIUM_PATH to Chrome. Place the linked public fixtures in node_modules/mp18runtime/real as ja.webm, ko.webm, manga.jpg, manhwa0.png, ja1.jpg through ja3.jpg and kr1.jpg through kr3.jpg. No fixtures or credentials are included in the extension ZIP.

Run the two local checks first. Only enable the remaining checks if you authorize billable requests. They use the first supported key from the project .env in temporary session storage.

```powershell
node tests/real18.cjs prepare ja.webm ko.webm
node tests/real18.cjs voices ja.webm ko.webm
$env:MANGA_REAL_TEST='yes'
$env:MANGA_LABELS='1'
node tests/real18.cjs live ja.webm
node tests/real18.cjs live ko.webm
node tests/real18.cjs ahead ko.webm ja.webm
node tests/real18.cjs comic manga.jpg manhwa0.png ja1.jpg ja2.jpg ja3.jpg kr1.jpg kr2.jpg kr3.jpg
Remove-Item Env:MANGA_REAL_TEST
Remove-Item Env:MANGA_LABELS
```

The final build passed 132 automated tests, archive and permission verification, packaged Brave regression tests and a Chrome GPU smoke test including switching back to standard v18. Browser regressions use local fixtures and simulated API responses. Six concurrent synthetic keys were exercised separately from the single-key field tests.
