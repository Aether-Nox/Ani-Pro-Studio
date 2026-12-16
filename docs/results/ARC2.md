# ARC 2.0 and MANA v18 field report

## Scope

The tests used a disposable Chrome profile, English as target, and six distinct user-authorized keys. This is real Gemini traffic and may count toward billing. All six slots returned successful overlapping image generation responses. The harness uses session credentials and reports only numbered slots. No recording of a private tab was taken. The extension was built and tested locally. This report does not establish that one engine consistently has lower latency or higher accuracy.

## Comics

Seven rendered samples came from [The Sound of Your Heart 1](https://comic.naver.com/webtoon/detail?titleId=20853&no=1), [episode 2](https://comic.naver.com/webtoon/detail?titleId=20853&no=2), [Gaus Electronics 1](https://comic.naver.com/webtoon/detail?titleId=799793&no=1), [SPY × FAMILY 1](https://shonenjumpplus.com/episode/10834108156648240735) and [Dandadan 1](https://shonenjumpplus.com/episode/3269632237310729754). Korean samples included dialogue. The Japanese opening artwork included promotional typography. Chrome rendered public readers and captured selected visible canvases and images in memory. The extension processed those on a local canvas page. This does not test whole chapters or site-specific overlay alignment.

Each paired run uses identical captured pixels within the pair. Some captures differ across sessions. Elapsed time runs from pressing Start through the queue summary. Each completed image can involve multiple slices. A completed image can still contain OCR errors.

| Run | ARC elapsed / calls / complete | MANA elapsed / calls / complete |
| --- | --- | --- |
| First paired run, ARC first | 58.371 s / 14 / 7 of 7 | 26.319 s / 16 / 7 of 7 |
| Second paired run, MANA first | 26.946 s / 24 / 6 of 7 | 24.249 s / 17 / 7 of 7 |
| ARC alone after recovery changes | 15.899 s / 13 / 7 of 7 | No matched run |
| Final paired run, ARC first | 13.336 s / 12 / 7 of 7 | 21.309 s / 17 / 7 of 7 |

The first pair exposed a 45-second fallback timeout after HTTP 503. ARC now rotates leases when possible and caps subsequent overload attempts at 15 seconds. The second pair recorded six HTTP 429 responses. The provider identified requests per minute and suggested approximately 57 seconds. ARC preserved progress but the initial 30-second waiting window prevented automatic resumption. The shipped queue accepts up to 120 seconds per recovery wait. The 57-second case was separately tested with a simulated clock, including cancellation. The exact quota dimension of the user's original incident was never logged.

In the final pair the harness waited 66.5 seconds between engines to reduce interference. ARC used ten primary requests and two repairs, all successful. MANA encountered three 503 responses and one timeout. The 37.4% lower elapsed time for ARC includes this difference in provider conditions. It is a sample, not a reliable estimate of the engine difference. The image SHA-256 prefixes for that pair were 8a1c1985a2df, 108b1de3b1dc, 60850d4e9893, d8cf5a6ce7d2, 53b12225e564, 49ae98c4955f and 25c53532698b.

**Accuracy spot checks.** Both engines correctly rendered the next-day transition and the aspiring novelist's line. A repeated Korean comment varied between ongoing and completed action. ARC sometimes split Japanese display type into isolated symbols, and both engines sometimes began from a clipped word on the Dandadan page. Region counts and 100/100 checks cannot establish OCR recall or translation accuracy. No independent bilingual rating or complete aligned reference was available.

## Live captions

A fixture MediaStream plays the real soundtrack in the extension audio document. The tab grant is simulated. The worklet, provider authorization, WebSocket, speaker model and overlay are active. Each session starts playback after Listening. The second column pair measures first displayed fragment from playback start. Subtracting the known 400 ms lead-in on the two annotated recordings gives speech-onset latency. Interview intros contain sound before the first clear greeting. No reliable onset label is available there.

| Material | MANA | ARC | What the comparison shows |
| --- | ---: | ---: | --- |
| [Japanese conversation](https://huggingface.co/datasets/IngCrowd/japanese-themed-dialogue) | 2.559 s | 2.624 s | 2.159 vs 2.224 s from annotated speech |
| [Korean conversation](https://huggingface.co/datasets/Nexdata-kr/290-Hours-Korean-Conversational-Speech-Data-Mobile-Recording) | 2.474 s | 2.580 s | 2.074 vs 2.180 s from annotated speech |
| [Japanese volleyball players](https://commons.wikimedia.org/wiki/File:%28%EC%BD%94%EB%B3%B4%ED%8B%B0%EB%B9%84%29_%EC%9D%BC%EB%B3%B8_%EC%84%A0%EC%88%98%EB%93%A4%EC%9D%B4_%EB%A7%90%ED%95%98%EB%8A%94_V-%EB%A6%AC%EA%B7%B8%21.webm) | 1.733 s | 2.680 s | Jersey numbers 18 and 7 and ages 27 and 30 matched across engines. Surnames differed. |
| [Korean volleyball interview](https://commons.wikimedia.org/wiki/File:%28%EC%9D%B8%ED%84%B0%EB%B7%B0%EC%BA%A0%F0%9F%8E%99%29_%27%EC%B4%88_%EC%96%B4%EC%83%89%3B%3B%3B%27_%EC%84%A0%EB%B0%B0_%EC%A7%AC%EB%B0%94_%ED%99%A9%ED%83%9D%EC%9D%98%EC%99%80_%27%EC%9D%B4_%EC%B9%9C%EA%B5%AC%27_%EA%B9%80%EC%A0%95%ED%98%B8.webm) | 10.588 s | 17.700 s | Intro output varied. The interview greeting appeared at about 17.6 s on both. |

The Japanese transcript supports a question about Obon and a family visit. Both conveyed the topic and missed or merged brief reactions. The Korean reference supports declining mask use, an exception for the bus and anxiety about crowds. Both captured the main topic. Neither reliably separated every reply. The Korean interview produced inconsistent intro text and a name differing from the published title. ARC initially assigned four voice labels during a two-person exchange. The new matcher requires corroboration from non-overlapping audio before creating extra labels. A follow-up produced two labels with several unassigned turns. Its first output appeared at 11.632 seconds and greeting at 17.618 seconds. Counting labels does not prove correct attribution. Manually confirmed names remain preferable.

## Regression coverage and reproduction

A controlled fixture presents 47 distinct panels. The fourteenth distinct upload receives 429 on six simulated keys before succeeding. All 47 completed in 53 calls, including six failures. Each unaffected panel was uploaded once. Other checks exercise billing/access refusal, safety stops, invalid configuration, cache-only restoration, interrupted slices, duplicate speaker candidates, silence, seeking and stop during recovery.

Run **node --test tests/*.test.cjs** locally. For the isolated extension test set **MP_ARC_TEST=1** and **MP_LITE_TEST=1** and run **node tests/ink.cjs** with Playwright Core and CHROMIUM_PATH configured. Clear the flags after the test.

For paid tests see [the integration harness](../../tests/real18.cjs) and [fixture preparation](DIALOGUE_TESTS.md). Set MANGA_REAL_TEST=yes only for these. Run **node tests/real18.cjs chapters** with MANGA_PAIRED=1 for ARC first or 2 for MANA first. MANGA_SPACED=1 adds a 66.5 second gap between engines only in the test. Save the two linked interview WebMs locally as japair.webm and kopair.webm under node_modules/mp18runtime/real. Run **node tests/real18.cjs live japair.webm** or substitute kopair.webm, jatalk.wav or kotalk.wav. Set MANGA_WARM=1 and MANGA_LABELS=1. Use **MANGA_ARC=1** for ARC, or 0 for MANA. The live test consumes one credential per session. Match MANGA_KEY_SLOT across sessions.
