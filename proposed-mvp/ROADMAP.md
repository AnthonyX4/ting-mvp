# Tīng · MVP development roadmap

**Milestones 1 and 2 approved. Milestone 3 implemented and verified.** The first three milestones deliver the core journey in the [MVP spec](SPEC.md). The next planned milestones are practice navigation, two-speaker dialogue and vocabulary decks, in that order. The standalone project root is `C:\2026 Projects\language-learning-app-mvp`. The planning documents live in `proposed-mvp/`. Build the application and keep its setup files at the project root.

Use the sibling `C:\2026 Projects\language-learning-app` as a read-only reference. Its [handoff](../../language-learning-app/docs/HANDOFF.md) and [full spec](../../language-learning-app/docs/SPEC.md) describe the personal app. The implementation links below open files in that sibling folder.

## Learning and code readability

Build a working MVP and learn how to explain it. At each milestone, demo one user action, trace it through the code, and explain a design choice using what you observed. Keep the implementation easy to follow on that walkthrough. Use descriptive names and straightforward control flow. Add a helper when its name makes the calling code easier to understand.

## What is worth reusing

| Current implementation | MVP decision |
| --- | --- |
| Add Words already calls `generateText` with a Zod schema, then grounds each word and example. Save requires a dictionary status, creates or selects a deck, and starts audio warming. [Generation](../../language-learning-app/lib/words/generate.ts) · [Save](../../language-learning-app/lib/words/store.ts) · [Actions](../../language-learning-app/app/add/actions.ts) | Keep the structured call, selection UI, server validation and duplicate-safe insert. Reduce a suggestion to three fields. Remove the grounding step and background synthesis. |
| Audio already hashes speech inputs, looks up `audio_assets`, and reads or writes private Storage. The service also handles fallback voices, quota pacing and dialogue. [Hash](../../language-learning-app/lib/audio/keys.ts) · [Service](../../language-learning-app/lib/audio/service.ts) · [Storage](../../language-learning-app/lib/audio/store.ts) | Reuse the word synthesis call, hash and Play control. With one provider and format, the hash determines the path. Use the object itself as the cache entry in the new environment. |
| Practice already implements Again and Got it in memory. Its page requires a deck and its word query joins dictionary definitions. Review adds due/new selection, four grades, persisted FSRS state and review logs. [Practice](../../language-learning-app/lib/review/practice.ts) · [Page](../../language-learning-app/app/practice/page.tsx) · [Queries](../../language-learning-app/lib/review/queue.ts) · [Scheduler](../../language-learning-app/lib/review/scheduler.ts) | Keep the listen-and-reveal interaction and round logic. Read words directly from the bank. Dropping Review saves little algorithm work because `ts-fsrs` already does the math. It saves the work of explaining and testing how grades affect tomorrow’s queue. |
| The tutor already streams through `streamText` and `useChat`. Its context uses dictionary definitions and studied-card state. The bank also joins cards for progress and due dates. [Tutor route](../../language-learning-app/app/api/tutor/route.ts) · [Context](../../language-learning-app/lib/tutor/context.ts) · [Bank query](../../language-learning-app/lib/bank/words.ts) | Keep the streaming path. Replace both reads with queries against saved words. Render plain text, including model-supplied pinyin when requested. |

## Build order

1. **Generate → save → browse.** Work in the standalone project root and use a fresh Supabase environment with its own credentials. Give the MVP its own setup SQL for the words table and private audio bucket. The personal schema requires a deck and a source label and automatically creates two scheduled cards per word. A fresh target avoids changing that contract or migrating anyone’s records. Create a minimal layout with Add Words as the landing page and a link to the Word Bank. To verify, generate five suggestions or fewer, save two, reload the bank, then save the same selection again. There are still two rows. Explain what Zod guarantees and where the database enforces uniqueness.
2. **Play → reveal → practice again.** Wire one word-audio handler to the bank and Practice. Use one queue for both practice directions. In **Hear → meaning**, play the word and reveal its meaning. In **English → say it**, show the English and give the learner time to say the word before reveal starts Mandarin playback. Show an empty bank link to Add Words and an end-of-round action to practice again. To verify, send two sequential server requests for the same uncached speech input, bypassing the browser cache. Observe one synthesis call and the stored clip on the second request. Finish a round with 茶 and 菜单 in each direction using both Again and Got it. Explain the cache key and which state disappears on refresh.
3. **Retrieve → stream → demo.** Attach the text tutor to the revealed word. Supply the current word and a small recent-word list from PostgreSQL. Adapt the existing tutor route and remove attachment, tool and speech-block handling. Finish keyboard focus, loading messages and retry states across the three screens. To verify, start with 茶 (tea) and 牛奶 (milk) saved. Reveal 茶 and ask “Can you use this with another word from my bank?” Inspect the two words in the model input, see the answer arrive incrementally, then switch cards and see the chat reset. Explain which rows entered the prompt and how a streamed chunk reached the browser.

### After milestone 3 · Measure playback and Word Bank load time

Start with the delay a learner experiences. For each timing comparison, use a local production build and record the baseline and comparison medians in milliseconds. Calculate the percentage reduction as `100 × (baseline median − comparison median) / baseline median`. Keep the workload, raw timings, failures and environment in the [README benchmark section](../README.md#benchmark-procedure).

#### 1. How much sooner does a repeated word start playing? · Measured

Use the existing Word Bank Play button. Start the timer on the click and stop it at the audio element’s first `playing` event. Choose fresh words of varied lengths before the run. For each word, measure a first play that calls Gemini and a repeat play that retrieves the same WAV from Supabase Storage. Disable the browser HTTP cache and verify each response’s `X-Audio-Source`. Repeat with another batch to see whether the difference holds. The existing [API-call check](../README.md#word-audio-cache) verifies which work the cache avoids.

Across two fresh five-word batches, median click-to-playback time fell from **2,853 ms to 779 ms**. All 20 clicks produced the expected audio source and reached the first `playing` event. Batch reductions were **74.4%** and **72.3%**. [Paired timings and reproduction steps](../README.md#word-bank-playback-start)

#### 2. Does caching saved vocabulary speed up the Word Bank? · Measured

Kept the shared vocabulary cache. Across ten alternating pairs with the live 27-word bank, the first visible word arrived in **452 ms** at the baseline median and **174 ms** with a warm cache, a **61.5% reduction**. Reads fell from one per visit to zero. A separate 101-row local database check exercised both query pages and reduced reads from two to zero, with a 4.3% reduction in median visible time. [Raw timings, first fills and reproduction](../README.md#word-bank-time-to-first-visible-saved-word)

After Add Words saved 日晷, the next Word Bank visit showed it first and a fresh Practice round revealed it as card 28. The implementation caches the ordered query result across requests and expires it after a successful save. [Vocabulary query](../lib/words/store.ts) · [Save action](../app/actions.ts)

#### Generation reliability and tutor responsiveness

- **First-pass flashcard validation · Measured December 3, 2026.** The live Add Words generator (`gpt-6-luna`) returned schema-valid previews on **12/12 first attempts (100%)** across six fixed topics and six fixed English word lists. With SDK retries disabled, there were zero validation failures, provider errors or retry recoveries. A card glossing 茶 (*chá*) as “coffee” still passes both schemas. [Fixed inputs, generator version and full results](../README.md#first-pass-flashcard-validation)
- **Tutor time to first visible reply · Measured.** The median was **1,791.5 ms** across ten successful local production trials. This is an absolute latency measurement. [Workload and individual timings](../README.md#tutor-time-to-first-visible-reply-text)

### Milestone 4 · Browse practice cards

Add **Previous** and **Next** before and after reveal in both practice directions. Let the learner browse the round’s original word order, including a word already marked **Got it**. Disable Previous at the first card and Next at the last. Browsing leaves the number of words left and the grading queue unchanged.

Keep **Again** and **Got it** on revealed, pending cards. Again moves the displayed word to the end of the pending queue. Got it removes it. After either grade, show the first pending word. A previously completed word can be replayed and revealed while the round is in progress. Each card change stops audio, hides the answer and starts a fresh tutor chat.

Verify with a two-word round in each direction. Go from 茶 to 菜单 and back before grading; both words should still be pending. Mark 茶 Got it, revisit it from 菜单, then return to 菜单 and finish. Repeat with Again on 茶 and confirm that it comes back after 菜单. Check both navigation boundaries and the one-word case.

### Milestone 5 · Two-speaker dialogue

Start from two or three words selected in the Word Bank. For the 茶 and 菜单 demo, ask OpenAI for four short turns between a customer and a server. Validate the speaker, hanzi, pinyin and English for each turn and check that the dialogue uses the selected words. Show **Play conversation** and a revealable transcript.

On first play, send the ordered Mandarin lines and their speaker labels to Gemini as one speech request using Kore and Charon. Cache the recording by script, speaker assignments, voices, model and speech settings. If playback fails, let the learner retry the same script. The original app has a working reference in its [dialogue audio service](../../language-learning-app/lib/audio/service.ts).

Verify with 茶 and 菜单 selected directly from the bank. Listen for two distinct voices, reveal the transcript and locate both words. Request the same recording again and confirm a storage hit and one total synthesis call from a cold cache.

### Milestone 6 · Vocabulary decks

Let the learner choose or create a named deck when saving a batch from Add Words. Also allow adding a previously saved word from the Word Bank. Store deck names and word memberships separately, with a unique membership for each deck and word pair. Existing words stay available in the full bank, including words that have never been assigned to a deck.

Add a deck filter to the bank and start either practice direction with the filtered words. Verify by saving 茶 and 菜单 to “Ordering tea”, then adding 茶 to “Groceries” twice. After reload, the first deck should have both words and the second should contain 茶 once. Start a round from each deck and confirm the full bank still has one 茶 row with the same ID and audio.

## Focused verification

Use the Vitest cases in the personal app as references for MVP tests for malformed structured output, a cache miss followed by a hit, Again/Got it and a streamed response with the expected context. Check duplicate saves against the MVP database. Run typecheck, lint and build, then do the three exit checks once with the real UI and providers. A short README should let a reviewer reproduce that same demo.

## Résumé bullet drafts

- Cut median Word Bank click-to-playback time by **72.7%** by caching Mandarin pronunciations in Supabase Storage, from **2.85 s to 0.78 s** across ten words in a local production benchmark.

- Built a Mandarin learning app with Next.js, TypeScript and OpenAI that turns a learner’s chosen topic into audio flashcards for listening practice.
- Generated structured vocabulary with the Vercel AI SDK and Zod, validated each suggestion’s fields, and saved learner-selected words to PostgreSQL.
- Built a streaming AI tutor with the Vercel AI SDK that uses the active flashcard and recently saved vocabulary, with a median **time to first visible reply text of 1,791.5 ms** across **10/10 successful local production trials**.

The [audio benchmark](../README.md#word-audio-cache) records the cache measurement. The [tutor benchmark](../README.md#tutor-time-to-first-visible-reply-text) records the workload and individual timings.
