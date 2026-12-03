# Tīng · MVP development roadmap

**Milestones 1 and 2 approved. Milestone 3 implemented and verified.** The first three milestones deliver the core journey in the [MVP spec](SPEC.md). The next planned milestones are practice navigation, two-speaker dialogue and vocabulary decks, in that order. The standalone project root is `C:\2026 Projects\language-learning-app-mvp`. The planning documents live in `proposed-mvp/`. Build the application and keep its setup files at the project root.

Use the sibling `C:\2026 Projects\language-learning-app` as a read-only reference. Its [handoff](../../language-learning-app/docs/HANDOFF.md) and [full spec](../../language-learning-app/docs/SPEC.md) describe the personal app. The implementation links below open files in that sibling folder.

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

## Four résumé bullets to use after the MVP passes

- Built a Mandarin learning app with Next.js, TypeScript and OpenAI that turns a learner’s chosen topic into audio flashcards for listening practice.
- Generated structured vocabulary with the Vercel AI SDK and Zod, validated each suggestion’s fields, and saved learner-selected words to PostgreSQL.
- Cached synthesized Mandarin audio in Supabase Storage using SHA-256 keys so repeat plays reuse a recording across study sessions.
- Built a streaming AI tutor with the Vercel AI SDK that draws on the active flashcard and recently saved PostgreSQL vocabulary to explain words in context.

The cache test supports a specific replay claim. A percentage needs a workload and a comparison baseline. If reporting tutor latency later, measure from sending the question to the first visible text across a stated set of requests. Neither metric is needed to ship.
