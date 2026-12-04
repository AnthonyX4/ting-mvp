# Tīng

Generate up to five Mandarin words from a topic or an English word list. Save the words you want, practice in either direction, and ask a text tutor about a revealed card.

## Local setup

1. Use Node.js 22.19 or later and run `npm ci` from this folder.
2. For a new installation, create a separate Supabase project for the MVP. Run [setup.sql](supabase/setup.sql) once in that project’s SQL Editor. It creates the words table and the private `word-audio` bucket. Milestone 1 installations already have both.
3. Copy [.env.example](.env.example) to `.env.local`. Fill in `OPENAI_API_KEY` for generation, `SUPABASE_URL` for the MVP project URL, and `SUPABASE_SECRET_KEY` for that project’s server secret key. The app reads these on the server. Restart the app after changing them.
4. Set `GOOGLE_GENERATIVE_AI_API_KEY` in the same file for Gemini speech.
5. Run `npm run dev` and open [Tīng on port 3100](http://127.0.0.1:3100).

## Follow one save

1. Enter **ordering tea**. The [generate action](app/actions.ts) checks the topic before calling OpenAI. The [generator](lib/words/generate.ts) asks for structured output and checks the returned word list before preview.
2. Review the hanzi, pinyin and English gloss. The [Zod schemas](lib/words/schema.ts) check types, required fields and list length. A plausible-looking mistranslation can pass each check.
3. Select two distinct words and save. The save action validates the incoming selection again because it came from the browser. [The store](lib/words/store.ts) sends one insert request and counts how many rows PostgreSQL accepted.
4. Open the bank and reload. Both words should appear. Submit the same pair again. Expect **Added 0. Already in bank: 2.** The database enforces uniqueness on the stored hanzi and pinyin together. The insert skips a conflicting pair, even if two requests arrive at once. A different pinyin spelling can form a different pair.

## Checks

### Benchmark procedure

#### Word-audio cache

**Measured December 2, 2026.** The local production build on port 3115 served 15 sequential plays with **5 Gemini synthesis calls and 10 Supabase Storage hits**. The dedicated server logged five `[word-audio] Calling Gemini for` entries, one per distinct WAV path. Against 15 syntheses at one per play, the reduction was **66.7%** (`100 × (15 − 5) / 15`, rounded).

Each cell gives the play number and the source reported by the audio route. The three passes represent Word Bank, Hear → meaning and English → say it, in order.

| Saved word | Word Bank | Hear → meaning | English → say it | WAV bytes per play |
| --- | --- | --- | --- | ---: |
| 沙发 (shā fā) | 1 · gemini | 6 · storage | 11 · storage | 60,080 |
| 台灯 (tái dēng) | 2 · gemini | 7 · storage | 12 · storage | 54,320 |
| 书架 (shū jià) | 3 · gemini | 8 · storage | 13 · storage | 56,720 |
| 椅子 (yǐ zi) | 4 · gemini | 9 · storage | 14 · storage | 54,800 |
| 桌子 (zhuō zi) | 5 · gemini | 10 · storage | 15 · storage | 60,560 |

On every play the route looks up the saved word by ID. The audio service builds the same speech request from its hanzi, pinyin and speech settings, hashes the serialized request with SHA-256, and looks for `<hash>.wav` in the private `word-audio` bucket. On the first miss it synthesizes and uploads that file. The second play computes the same filename and downloads the stored recording. [Audio service](lib/audio.ts)

**Reproduce the measurement**

1. Start the local app with `npm run dev` and the real provider credentials from Local setup. In Add Words, save five distinct new words and leave them unplayed. The check selects the five highest saved IDs. Use five fresh words for each cold run so existing clips can stay in Storage.
2. In a second terminal at the project root, run `node --env-file=.env.local scripts/check-tea-audio.mjs --benchmark`. Append the port number if needed. The check requests the same playback endpoint as Word Bank and Practice, making three sequential passes over the five words. Each response prints the word, its `X-Audio-Source` and its WAV size. The first pass must be cold, and each later response must come from Storage and match that word’s first WAV byte for byte.
3. Keep other audio plays off this server during the run. In the server terminal, count the `[word-audio] Calling Gemini for` entries between the start and end of the check. Compare that count with the `gemini` responses. The baseline is one synthesis per play, so the percentage reduction is `100 × (15 − logged calls) / 15`.

For a guided walkthrough, attach [Teach Me Benchmark 1.txt](Benchmark%201%20Upload/Teach%20Me%20Benchmark%201.txt) to ChatGPT. It includes a tutor prompt, the benchmark code, the playback path and the measured results.

#### Word Bank playback start

**Cached pronunciations started playing 2,074 ms sooner at the median.** Across ten words, the cold median was 2,853 ms and the warm median was 779 ms, a **72.7% reduction**. All ten words started sooner on their second play.

| Workload | Verified pairs | Cold median (ms) | Warm median (ms) | Difference (ms) | Reduction |
| --- | ---: | ---: | ---: | ---: | ---: |
| Batch 1 · travel | 5/5 | 3,056 | 781 | 2,275 | 74.4% |
| Batch 2 · outdoors | 5/5 | 2,810 | 777 | 2,033 | 72.3% |
| Both batches pooled | 10/10 | 2,853 | 779 | 2,074 | 72.7% |

Each row below is one saved word clicked twice in succession. The column headings give the observed `X-Audio-Source` for every timing. The dedicated server also logged ten Gemini calls, one per distinct WAV path.

| Batch | Saved word | First click · `gemini` (ms) | Repeat click · `storage` (ms) |
| ---: | --- | ---: | ---: |
| 1 | 桥 · bridge | 3,259 | 1,065 |
| 1 | 站台 · platform | 2,586 | 600 |
| 1 | 指南针 · compass | 3,077 | 541 |
| 1 | 候车室 · waiting room | 3,025 | 903 |
| 1 | 人行天桥 · pedestrian overpass | 3,056 | 781 |
| 2 | 湖 · lake | 2,768 | 777 |
| 2 | 帐篷 · tent | 2,706 | 483 |
| 2 | 望远镜 · telescope | 2,857 | 590 |
| 2 | 登山鞋 · hiking boots | 2,810 | 831 |
| 2 | 自然公园 · nature park | 2,849 | 837 |

**Failures:** 0 of 20 clicks. Every row produced two successful audio responses for the same word ID and two first `playing` events. The script reports failed clicks and calculates medians over complete, source-verified pairs. The pooled percentage uses all ten cold and all ten warm times: `100 × (2853 − 779) / 2853`.

**Environment and timing.** Measured December 3, 2026 on Windows with Node 22.19.0, Next.js 16.4.6 in production mode on localhost port 3117, and headless Edge 158.0.4370.45. The app used live Supabase and Gemini `gemini-3.8-flash-tts` with voice Kore. Each click ran in a fresh browser context with the HTTP cache disabled and service workers blocked. After the bank loaded, a capture listener on the actual Play button started the browser clock. The first `playing` event on that row’s audio element stopped it. Times are rounded to milliseconds. This measures browser playback onset. Speaker output latency is outside the measurement.

**Follow 桥 (*qiáo*, bridge) through both clicks.**

1. In the Word Bank, clicking **Play** starts the timer. The button sets the audio element’s source to `/api/word-audio?id=20` and calls `audio.play()`. [Word Bank](app/bank/page.tsx) · [Play button](app/play-word.tsx)
2. The route looks up ID 20 to get 桥 and *qiáo*. The audio service hashes the speech request, including the pronunciation instructions, model, voice, language and format. Those inputs give both clicks the same WAV filename. [Audio route](app/api/word-audio/route.ts) · [Word lookup](lib/words/store.ts) · [Audio service](lib/audio.ts)
3. On the first click, Storage reports the file missing. Gemini synthesizes 桥, the server uploads the WAV, then returns the audio with `X-Audio-Source: gemini`. Edge buffers enough to start and fires `playing` at **3,259 ms**.
4. On the repeat click, the server still reads the word, computes the hash and contacts Storage. This time it downloads the saved WAV and returns `X-Audio-Source: storage`. Edge starts playback at **1,065 ms**, **2,194 ms sooner**. The cache saves synthesis and upload. The measured difference includes ordinary network and browser variation.

**Reproduce with fresh words**

1. Using the credentials in Local setup, save two batches of five previously unplayed words with unique hanzi and varied lengths. Choose both lists before measuring. The ten words above now have cached clips in the measured bank.
2. Run `npm run build`, then `npm start -- --port 3117` in Git Bash. Leave the production server running.
3. In a second terminal, run the command below with your two comma-separated lists of saved hanzi. It uses installed Edge by default. The runner prints the expected and observed source, elapsed time, and response URL for each click, followed by batch and pooled medians. Stop the server with Ctrl+C after the run. [Playback benchmark](scripts/benchmark-playback.mjs)

   ```bash
   node scripts/benchmark-playback.mjs 3117 "桥,站台,指南针,候车室,人行天桥" "湖,帐篷,望远镜,登山鞋,自然公园"
   ```

For a guided walkthrough, attach [Teach Me Benchmark 3.txt](Benchmark%203%20Upload/Teach%20Me%20Benchmark%203.txt) to ChatGPT. That one file includes a tutor prompt, the measured pairs and the source code.

#### Word Bank time to first visible saved word

**Keep the vocabulary cache for this MVP.** With the same 27 words in live Supabase, caching reduced median navigation-to-first-word time from **452 ms to 174 ms**. That saved **278 ms (61.5%)**. Every warm visit beat its paired baseline, and all ten warm visits avoided a database read.

| Visit on December 3, 2026 | First visible word (ms) | Vocabulary reads per visit |
| --- | ---: | ---: |
| Initial production baseline, measured before editing | 1,636 | 1 |
| Baseline warm-up just before comparison | 2,624 | 1 |
| First cache fill | 1,040 | 1 |
| Baseline, median of 10 | 452 | 1 |
| Warm cache, median of 10 | 174 | 0 |

The first three visits are outside the medians. Each column below is one consecutive pair, baseline first. The reduction is `100 × (452 − 174) / 452`.

| Trial | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline (ms) | 520 | 476 | 464 | 496 | 440 | 440 | 424 | 424 | 540 | 436 |
| Warm (ms) | 180 | 216 | 204 | 112 | 152 | 136 | 132 | 168 | 212 | 188 |

**What the learner waited for.** Two local production servers ran the same Server Components against the same database, with the same 100-row query and ordering. Each visit opened `/bank` directly in a new headless Edge context. The runner blocked link prefetches and service workers. It marked the first saved hanzi before paint and read its in-viewport render time from the browser’s Element Timing API, measured from navigation start. A SHA-256 digest of every rendered hanzi, pinyin and gloss in order matched across visits. A Node diagnostics subscriber on each server counted successful HTTP GET responses for the exact saved-list query, one per database page. All 20 timed visits passed. The environment was Windows, Node 22.19.0, Next.js 16.4.6 and Edge 158.0.4370.45. [Browser runner](scripts/benchmark-word-bank.mjs) · [Read counter](scripts/bank-read-counter.mjs)

**What is cached.** On a miss, `loadWords()` reads all pages from Supabase, newest first with descending ID as the tie-breaker. Next’s Data Cache stores the returned array. Both pages still render on request. Word Bank displays that array newest first, and Practice reverses its copy to start with the oldest card. The existing app uses a single shared bank, so its cache key includes the Supabase project URL. [Shared query](lib/words/store.ts) · [Word Bank](app/bank/page.tsx) · [Practice](app/practice/page.tsx)

**When it expires.** After a successful database save, the Add Words Server Action calls `updateTag(savedWordsTag)`. The next reader waits for the updated list and fills the cache for both pages. There is no time-based refresh. An edit made directly in the database bypasses this action and needs its own invalidation. [Save action](app/actions.ts)

**What the learner saw after saving.** The cache was warm with 27 words and zero reads. Add Words generated **日晷 · rìguǐ · sundial** and confirmed one addition. On the very next direct Word Bank visit, Edge painted 日晷 first at **440 ms**. The server made **one** read, and the previous 27 rows followed in their original order. In a fresh **Hear → meaning** round, the runner clicked Reveal and Got it on every card. All 28 displayed the expected hanzi, pinyin and gloss in order, with 日晷 last. Practice finished the round with **zero** additional vocabulary reads. The word remains in the bank.

**Two-page check.** The live bank fits one 100-row page. For a separate check, the same production builds and runner used 101 synthetic words in an isolated PostgreSQL 15.4 database behind PostgREST 16.6 on localhost. All rows had the same creation timestamp, exercising the ID tie-breaker. All 20 timed visits displayed the same ordered list. Each baseline visit made **two** reads (100 rows, then one), and each warm visit made **zero**. The baseline warm-up took 1,320 ms and the first cache fill took 924 ms, with two reads each.

| Local database trial | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | Median |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline (ms) | 512 | 1,276 | 480 | 520 | 484 | 484 | 508 | 728 | 504 | 488 | 506 |
| Warm (ms) | 520 | 508 | 484 | 484 | 484 | 472 | 524 | 520 | 472 | 460 | 484 |

The local database saved **22 ms (4.3%)** at the median, with six faster pairs, three slower pairs and one tie. Both the database location and row count differed from the live run. The two workloads show that eliminating reads is repeatable, while the visible speedup depends on the workload. To repeat the pagination check, point both builds at the same isolated 101-row bank and run `compare` with a fresh cache.

**Reproduce the comparison**

1. Use two project copies with identical source, dependencies and database settings. In the baseline copy, export the original query directly as `readWords` and use the original `revalidatePath("/bank")` after saving. The pre-cache versions of `lib/words/store.ts` and `app/actions.ts` are available at commit `02e813a`. Use the tagged cache in the comparison copy. Run `npm ci` and `npm run build` in each. Start with a fresh comparison build directory so its Data Cache is empty.
2. In one PowerShell terminal per build, run the following from that copy. Use port 3125 for the baseline and 3126 for the cached build. Each server needs a separate log and no other visitors during the trial.

   ```powershell
   $port = 3125
   $env:BANK_READ_LOG = Join-Path $PWD ".next/word-bank-reads.log"
   [IO.File]::WriteAllText($env:BANK_READ_LOG, "")
   node --env-file=.env.local --import ./scripts/bank-read-counter.mjs ./node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port $port
   ```

3. In a third terminal, set `BASELINE_READ_LOG` and `CACHED_READ_LOG` to the absolute paths of those two logs. Visit each server’s home page once with `Invoke-WebRequest` to warm the server without reading the bank. Run the commands below in order. The final command generates and saves one word through the real UI. Choose a topic missing from the bank.

   ```powershell
   node scripts/benchmark-word-bank.mjs baseline
   node scripts/benchmark-word-bank.mjs compare
   node scripts/benchmark-word-bank.mjs freshness "Give me one Mandarin word for a sextant."
   ```

For a guided walkthrough, upload [Teach Me Word Bank Caching.txt](Benchmark%205%20Upload/Teach%20Me%20Word%20Bank%20Caching.txt). It includes the tutor prompt, measurements and source in one attachment.

#### Tutor time to first visible reply text

**Measured December 3, 2026. Median time to first visible reply text was 1,791.5 ms across 10/10 successful trials.** Headless Edge ran against the local production build on port 3116 with live Supabase vocabulary and OpenAI `gpt-6-luna`.

- Exact question: “Can you use this with another word from my bank?”
- Active card: 茶 (*chá*, tea), in **Hear → meaning**.
- Recent vocabulary, newest first: 牙刷 (*yáshuā*, toothbrush), 毛巾 (*máojīn*, towel), 镜子 (*jìngzi*, mirror), 枕头 (*zhěntou*, pillow), 雨伞 (*yǔsǎn*, umbrella).

| Measured trial | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Time to first visible reply text (ms) | 2139 | 2689 | 1433 | 1545 | 2582 | 1241 | 1626 | 2542 | 1658 | 1925 |

The check excludes the warm-up and reports each elapsed time to the nearest millisecond. The middle two successful times in sorted order were 1,658 and 1,925 ms. Their average gives the median.

**Reproduce in Git Bash**

1. From the project root, use the credentials in `.env.local` from Local setup. The tutor needs `SUPABASE_URL`, `SUPABASE_SECRET_KEY` and an `OPENAI_API_KEY` with access to the route’s model. Keep the saved words fixed during the run. To repeat this workload, 茶 must be the oldest saved card and the five newest other words must match the list above.
2. Start a dedicated production server in one Git Bash terminal and leave it running.

   ```bash
   npm run build && npm start -- --port 3116
   ```

3. In a second Git Bash terminal at the project root, run the check. Stop the server with Ctrl+C when it finishes.

   ```bash
   node scripts/check-tutor.mjs --benchmark 3116
   ```

The check runs one warm-up followed by ten sequential trials. Each trial reloads Practice, reveals the same card in a fresh chat, and submits the question with **Ask**. The check compares the saved vocabulary against the warm-up and verifies that the outgoing request contains the same word ID and only that question.

The browser starts its clock on the form’s `submit` event. On each animation frame it looks for a visible Tutor reply paragraph with non-whitespace text in the viewport. The first matching frame records the elapsed time. This includes the database lookups, model wait, stream delivery and browser update. A loading message or network chunk alone cannot stop the timer. The check waits for reply completion before advancing and reports failed trials separately. [Tutor check](scripts/check-tutor.mjs)

For a guided walkthrough, attach [Teach Me Benchmark 2.txt](Benchmark%202%20Upload/Teach%20Me%20Benchmark%202.txt) to ChatGPT. The file includes the tutor prompt, source code and measured results.

#### Time from topic submission to visible flashcards

On December 3, 2026, the first complete Mandarin flashcard appeared in a median **2,390 ms** across **10 of 10 successful topic submissions**. The previews contained 47 cards in total. Headless Edge ran against a local production build using live OpenAI `gpt-6-luna`.

| Topic | Cards in preview | Time to first card (ms) |
| --- | ---: | ---: |
| Ordering tea | 5 | 2,695 |
| Finding the right train platform | 5 | 2,636 |
| Describing the weather on a mountain hike | 5 | 2,285 |
| Asking a neighbor to turn down the music | 5 | 2,487 |
| Explaining a missed deadline at work | 5 | 2,293 |
| Checking into a hotel after midnight | 5 | 2,623 |
| Buying fruit at a market | 5 | 1,835 |
| Rescheduling a dentist appointment | 3 | 2,265 |
| Asking for directions to a museum | 4 | 2,038 |
| Returning a jacket to a store | 5 | 3,369 |

The browser clock starts when the learner submits the Add Words form. It stops when Element Timing reports that the first card’s hanzi, pinyin, and English meaning have all painted in the viewport. The app generates the whole batch before displaying the preview. Each topic gets one submission in a fresh page. One separate warm-up (3,342 ms) is excluded. Failed trials are reported separately and excluded from the median.

To reproduce, configure the app’s OpenAI key, run `npm run build`, then start the production app with `npm start`. In a second terminal run `npm run benchmark:flashcard-latency`. To target another local port, append `-- 3136` with the desired port. The runner generates previews without saving cards. [Benchmark script](scripts/benchmark-flashcard-latency.mjs)

##### Simple topics compared with the original topics

In a second run on December 3, 2026, the median wait for the first complete card was **1,795 ms** for ten one-word beginner topics and **2,391 ms** for the ten original prompts. The simple set had a **596 ms (24.9%) shorter median wait** and generated 49 cards across its ten previews. The original set generated 46. All 20 submissions succeeded.

| Original topic | Cards | Time (ms) | Simple topic | Cards | Time (ms) |
| --- | ---: | ---: | --- | ---: | ---: |
| Ordering tea | 5 | 2,800 | Drinks | 5 | 1,720 |
| Finding the right train platform | 4 | 2,911 | Trains | 5 | 1,868 |
| Describing the weather on a mountain hike | 5 | 2,134 | Weather | 5 | 1,722 |
| Asking a neighbor to turn down the music | 4 | 3,233 | Pets | 5 | 2,022 |
| Explaining a missed deadline at work | 5 | 2,494 | Colors | 5 | 2,020 |
| Checking into a hotel after midnight | 5 | 2,086 | Family | 4 | 2,370 |
| Buying fruit at a market | 5 | 1,980 | Fruit | 5 | 1,679 |
| Rescheduling a dentist appointment | 3 | 2,421 | Numbers | 5 | 1,721 |
| Asking for directions to a museum | 5 | 2,361 | Places | 5 | 2,056 |
| Returning a jacket to a store | 5 | 2,243 | Clothes | 5 | 1,654 |

The same production build and browser timing method handled both sets. Each row represents two consecutive requests, alternating which group went first. Each topic ran once after a shared warm-up. These figures describe the two prompt sets in this run. Live provider timing and the vocabulary generated can vary.

Run `npm run benchmark:flashcard-latency -- 3100 compare` for both sets, or replace `compare` with `simple` for the beginner topics alone.

#### First-pass flashcard validation

On December 3, 2026, **12 of 12 requests (100%) produced a schema-valid preview on the first attempt** through the live Add Words generator. All six topics and all six English word lists passed. The denominator is the number of input requests. Each returned list contributes one result regardless of its length.

| First-pass validation failures | First-pass provider errors | Requests retried | Succeeded on retry | Still failed after retry |
| ---: | ---: | ---: | ---: | ---: |
| 0 | 0 | 0 | 0 | 0 |

**Workload fixed before the run.** The runner submitted the following inputs sequentially in this order. The last list deliberately contains six words to exercise the five-card preview limit.

| Input type | Exact prompt | Cards on first attempt |
| --- | --- | ---: |
| Topic | ordering tea | 3 |
| English list | cat, rice, door | 3 |
| Topic | finding the right train platform | 5 |
| English list | borrow, return, renew | 3 |
| Topic | describing the weather on a mountain hike | 5 |
| English list | light, spring, watch | 3 |
| Topic | asking a neighbor to turn down the music | 5 |
| English list | red bean paste, sesame oil, rice vinegar | 3 |
| Topic | explaining a missed deadline at work | 5 |
| English list | yesterday, today, tomorrow, next week, last month | 5 |
| Topic | checking into a hotel after midnight | 4 |
| English list | north, south, east, west, left, right | 5 |

**Attempt and retry rules.** A first attempt is the first call to `generateWords` for a fixed input, with no warm-up and `maxRetries: 0`. This disables automatic SDK retries that could conceal a failed provider call. Add Words normally uses the SDK default of up to two retries on eligible errors. The benchmark allows one explicit retry of the identical prompt after a validation failure or provider error. A recovery counts only in the retry column. Those 12 first attempts were the entire live run. [Generator](lib/words/generate.ts) · [Benchmark runner](scripts/benchmark-flashcards.mjs)

**What passed.** The SDK must produce a `words` array of objects with string fields for `hanzi`, `pinyin` and `english`. The preview schema then requires one to five cards and trims each field before checking its length (1–300 characters). Missing or malformed structured output and rejected previews count as validation failures. API, transport and invalid provider-response errors count as provider errors. An unexpected runner error aborts the measurement. [Schemas](lib/words/schema.ts)

**A translation error that passes.** A one-card list containing `{"hanzi":"茶","pinyin":"chá","english":"coffee"}` passes both schemas. 茶 (*chá*) means **tea**. “Coffee” meets every constraint on the English field. This constructed example was checked separately. The 100% result measures structural reliability on these 12 inputs. Translation accuracy would need its own evaluation.

**Reproduce.** Run `npm run benchmark:flashcards` from the project root with the OpenAI key in `.env.local`. The runner calls the generator directly and prints each attempt and the totals. This run used OpenAI `gpt-6-luna`, Node 22.19.0, AI SDK 7.0.186, `@ai-sdk/openai` 4.0.126 and Zod 4.6.7. The generator version was SHA-256 `6244bf33aee1c2b171d68f0af2f7f0b360d0a6d2beacef5723271260bd847ade`, calculated over the working copies of `lib/words/generate.ts` followed by `lib/words/schema.ts` with LF line endings.

For a guided walkthrough, attach [Teach Me Benchmark 4.txt](Benchmark%204%20Upload/Teach%20Me%20Benchmark%204.txt) to ChatGPT. It contains the tutor prompt, relevant source, fixed inputs and results.

### Milestone 3 demo

1. Open Practice, choose either direction and reveal 茶. Ask **“Can you use this with another word from my bank?”** Watch the reply grow. Ask **“Can you explain the word order in that sentence?”** The second request includes the earlier exchange on 茶.
2. In the `npm run dev` terminal, find **Tutor vocabulary**. This is the same JSON the route includes in the model instructions. The server looks up the active ID and selects up to five other rows, newest first. With just 茶 and 菜单 saved, 菜单 is the only other row. Saving newer words can change the example.
3. Choose **Got it** and reveal 菜单. The conversation starts empty. The browser keeps messages inside the current practice turn, so **Again** also gives a repeated card a fresh chat.

With 茶 and 菜单 as the first two practice cards, run `node scripts/check-tutor.mjs` against the running local app. It opens headless Edge, asks four questions across both directions, records intermediate reply text on screen, and inspects the follow-up and first 菜单 request. Append a port number to check a different local server. Set `BROWSER_CHANNEL=chrome` to use installed Chrome. The route test also exercises a two-word bank offline and inspects the vocabulary at the model boundary.

For a guided walkthrough, attach [Teach Me Milestone 3.txt](Milestone%203%20Upload/Teach%20Me%20Milestone%203.txt) to ChatGPT.

### Milestone 2 demo

Use the saved 茶 (tea) and 菜单 (menu). With the app running, use `node --env-file=.env.local scripts/check-tea-audio.mjs` before the first play of 茶. To check a server on a different port, append its port number.

The check sends two separate HTTP requests and compares the WAV bytes. An uncached 茶 produces `gemini` followed by `storage`, with one “Calling Gemini” entry in the server console. Later runs produce `storage` twice. The route test repeats the cold-cache check with an empty in-memory store and counts the speech calls directly.

1. From Word Bank, play 茶. Choose **Start Practice → Hear → meaning**. Play the first card, recall its meaning, reveal and choose **Again**. Reveal and choose **Got it** on the next two cards to finish.
2. Choose **Practice again → English → say it**. Read **tea**, try saying it, then choose **Reveal and play** to compare with 茶 (*chá*). Grade the cards the same way. Both directions finish when the queue is empty.
3. Refresh partway through a round. Choose a direction again to start with both words. The saved words and clips persist in Supabase.

For a guided walkthrough, attach [Teach Me Milestone 2.txt](Milestone%202%20Upload/Teach%20Me%20Milestone%202.txt) to ChatGPT. It includes a tutor prompt, source files and the playback checks.

### Project checks

Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build`. To verify persistence with live providers, use an empty MVP bank and follow the four steps above.
