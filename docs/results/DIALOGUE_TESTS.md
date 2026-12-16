# Manga Pro 18.2.2 field tests

15 December 2026 · Japanese and Korean to English · Chrome · six Gemini keys

## Live playback

**Live did not reach the one-second target.** Start it with the player paused and press Play once **Listening** appears to avoid dropping opening speech while the connection is established. The indicator now waits for both audio capture and the Gemini socket. Standard v18 streams 20 ms PCM packets, down from 40 ms. The samples, rate and model are unchanged. The UI displays text without waiting for speaker identification.

| Conversation | Connection and capture before playback | First text from playback start | First text from annotated speech onset |
| --- | ---: | ---: | ---: |
| [IngCrowd Japanese dialogue 01](https://huggingface.co/datasets/IngCrowd/japanese-themed-dialogue) | 2.604 s | 2.582 s | 2.182 s |
| [Nexdata Korean mobile conversation 0001_001](https://huggingface.co/datasets/Nexdata-kr/290-Hours-Korean-Conversational-Speech-Data-Mobile-Recording) | 2.415 s | 2.606 s | 2.206 s |

Each test used 0.4 s of lead-in. The Japanese speakers discussed the Obon break and visiting family. The Korean speakers discussed mask use and crowded places. The first Japanese cue was complete about 4.18 s after speech began. The longer Korean opening question finished about 9.19 s after speech began. First text and whole-sentence delay differ substantially. In both recordings Gemini combined or missed some brief acknowledgments. One Japanese question was attributed to the wrong voice.

The earlier build started the audio while connecting and sometimes lost the opening words. Setup and playback conditions differed, so these measurements cannot isolate a speedup from packet size. A separate direct socket experiment with connections already established measured about 1.33 s and 2.33 s from speech onset to first Gemini 4 text. Gemini 3.5 Live Translate Preview was slower in that pair of trials. Live in the extension still uses Gemini 4 Live Translate.

Testing used the extension's offscreen audio worklet, a fixture MediaStream playing real recordings, Gemini Live and the caption overlay in an isolated Chrome profile. The tab grant and the physical audio path were simulated. The times reflect a small sample of English translations, with no guarantee of equivalent performance on a different connection. No independent translator rated the recordings.

## Look ahead on the same recordings

The initial start took 21.036 s in Japanese and 21.976 s in Korean after two eight-second timeouts. The single-key Korean run then stopped on a provider error. The final build gives the initial request 5.5 seconds and tries another advertised Flash Lite model on a transient outage before full Flash. Once a model succeeds, it gets the normal eight-second budget. The final run had all six keys available and recovered on the first key.

| Language | Startup with visible playback held | First caption on the playback clock | Difference from 0.400 s speech onset |
| --- | ---: | ---: | ---: |
| Japanese | 10.045 s | 0.06 s | 0.34 s early |
| Korean | 14.389 s | 1.04 s | 0.64 s late |

Both opening captions were within a second of playback after buffering. This does not hold for every cue. Japanese merged the opening exchange, missed a brief reply and ran low on captions after four cues during another timeout. Korean recovered the discussion about masks and the bus, but one line was awkwardly fragmented. The final Look ahead excerpts showed no speaker tags. Live showed more labels, with some errors. For prerecorded material, prefer a reliable timed track when available.

## Speaker matching and names

| Matcher | Correct | Unlabeled | Incorrect |
| --- | ---: | ---: | ---: |
| 18.2.1 | 17 | 15 | 2 |
| 18.2.2 | 29 | 5 | 0 |

These are **isolated speaker-matching tests** on 14 Japanese and 20 Korean turns, drawn from the first three minutes of the two conversations. We took the first 1.8 seconds or less of each eligible annotated turn. Turns shorter than 1.2 seconds or overlapping another speaker by more than 150 ms were excluded. The same recordings informed threshold tuning. This measures the matcher with known turn boundaries. It cannot predict the accuracy of automatic turn detection or live subtitles.

The matcher retains a small history per speaker in session memory. Live estimates which earlier audio segment matches incoming text and can attach a label after the first word. Short, noisy and overlapping speech may be omitted or misassigned. In Look ahead a cue now needs majority coverage of at least one voice window, preventing one blended window from labeling both short replies.

Enable **Distinguish speakers**. Under **Subtitle names · local corrections**, enter one mapping per line, for example `1 = Yuna` and `Yu-na = Yuna`. These change the display and export without rewriting the cached subtitles or sending aliases to the model. Verify voice numbers after restarting. Names are supplied by the viewer. The extension cannot establish a person's identity from their voice. Use **Save terms** for model guidance on known spellings.

## Comic chapter checks

All six distinct keys returned HTTP 200 on model discovery. All six also returned successful overlapping Gemini image translation responses during the first run. There was no local quota reset, cooldown or project assignment.

| Public chapter | Sampled images | Final mapped text regions |
| --- | ---: | ---: |
| [The Sound of Your Heart 1](https://comic.naver.com/webtoon/detail?titleId=20853&no=1) | 2 | 28 |
| [The Sound of Your Heart 2](https://comic.naver.com/webtoon/detail?titleId=20853&no=2) | 1 | 24 |
| [Gaus Electronics 1](https://comic.naver.com/webtoon/detail?titleId=799793&no=1) | 2 | 14 |
| [SPY × FAMILY 1](https://shonenjumpplus.com/episode/10834108156648240735) | 1 | 7 |
| [Dandadan 1](https://shonenjumpplus.com/episode/3269632237310729754) | 1 | 6 |

Chrome opened the public chapters, captured rendered story elements in memory and drew them on a temporary local canvas reader. The extension then ran its normal panel queue. This covers the sampled artwork and translation pipeline. It does not verify overlay placement on every reader or translation of every page. The Japanese samples were opening pages with title and promotional text. One Dandadan text fragment was clipped. The Naver samples contained longer dialogue. A recurring Korean line was translated inconsistently across early runs and more consistently on the final run. Region counts varied between runs, so queue completion does not establish complete OCR coverage.

| Run | Completed | Wall time | Generation attempts |
| --- | ---: | ---: | ---: |
| First | 7/7 | 52.875 s | 18 |
| Intermediate | 5/7 | 48.161 s | 27 reported by the extension |
| Final | 7/7 | about 42 s | 25 |

The intermediate run exhausted a test-only request cap during provider failures. The final run allowed up to 36 monitored requests and finished despite HTTP 503s and timeouts. The first five panels of the initial run completed in roughly eight seconds, followed by slow retries. Bubble crops now use a seven-second attempt limit even when no neighboring text is available. A fallback model on a small image gets 14 seconds. The full first attempt keeps its original budget. Attempts may still incur API charges, including retries. This comparison combines provider variability, changes in OCR output and different retries. It is not a controlled speed benchmark.

## Reproducing the tests

Install Playwright Core, set CHROMIUM_PATH to Chrome and make a directory named `node_modules/mp18runtime/real`. From the linked datasets place the Japanese dialogue 01 EAF and mixed WAV in that directory as `jp.eaf` and `jp_audio.wav`. Place the Korean 0001_001 transcript and WAV there as `kr.txt` and `kr.wav`. The first 500 seconds of each 16 kHz mono recording suffice. The audio and transcripts are excluded from the extension package.

Run local checks from the repository root.

```powershell
python tests/prepare-conversations.py
node tests/real18.cjs turns jatalk.wav kotalk.wav
node --test tests/*.test.cjs
python scripts/verify18.py
```

The following optional tests send public samples to Google and can use paid API quota. The chapter test expects six distinct keys in `.env`. The Live tests start audio only after the extension reports Listening. Keys are used in an isolated test profile, without editing the installed extension's credentials.

```powershell
$env:MANGA_REAL_TEST='yes'
$env:MANGA_LABELS='1'
$env:MANGA_WARM='1'
$env:MANGA_SIX='1'
try {
  node tests/real18.cjs live jatalk.wav
  node tests/real18.cjs live kotalk.wav
  node tests/real18.cjs ahead jatalk.wav kotalk.wav
  node tests/real18.cjs chapters
} finally {
  Remove-Item Env:MANGA_REAL_TEST,Env:MANGA_LABELS,Env:MANGA_WARM,Env:MANGA_SIX
}
```
