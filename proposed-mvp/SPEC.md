# Tīng · Mandarin practice by ear

**Résumé MVP · December 2, 2026 · Milestones 1 and 2 approved, Milestone 3 verified, Milestones 4–6 planned**

A learner types “ordering tea,” saves a few Mandarin words, then practices recognizing them by ear or saying them from an English cue. On a difficult card, they can ask the tutor to use the word in a sentence with another word from their bank.

**Practice scope.** Use on-demand Practice as the only flashcard mode. This revises the original requirement for FSRS. The learner can repeat a word immediately or come back tomorrow and start a fresh round. They give up personalized intervals and a record of progress across days.

## What ships

| Feature | Learner experience | What the implementation earns |
| --- | --- | --- |
| Generate vocabulary | Enter a topic or English word list. Preview up to five AI suggestions with hanzi, tone-marked pinyin and an English gloss. Select which to save. | High value, modest effort. Vercel AI SDK and Zod turn model output into typed data. The preview lets the learner judge suggestions because schema validation checks structure and a translation can still be wrong. |
| Play a word | Use the same Play button in the bank and on flashcards. The first request for a word and voice generates speech. Later requests reuse the stored clip. | High value, modest effort. The author can demonstrate the difference between calling a paid provider and reading an object from storage. |
| Practice in either direction | Choose **Hear → meaning** to listen before revealing the meaning, hanzi and pinyin. Choose **English → say it** to see the English, try saying the word, then reveal the hanzi and pinyin and hear its pronunciation. **Again** returns the word later in this round. **Got it** removes it. Finish when the queue is empty. | Low effort. Existing React state and Practice logic give the two AI features a useful setting. Ratings last for one round. |
| Ask the tutor | On a revealed card, ask a text question and see the answer stream in. Follow-ups stay with that card. | High value, moderate effort. A bounded PostgreSQL query makes the answer specific to the learner, and streaming makes the response visible while it is being generated. |
| Browse the word bank | Open a single list of saved words, newest first. Play a word or start Practice. | Low effort. The bank gives every saved word a home and makes persistence easy to demonstrate after a reload. |

## Planned milestones

After milestone 3, measure how soon repeat audio starts, test whether caching saved vocabulary speeds up Word Bank visits, and evaluate first-pass flashcard validation. Audio cache reuse and tutor time to first visible text already have recorded results. The [roadmap](ROADMAP.md) gives the comparisons and learning goals for this checkpoint.

| Milestone | Learner experience | Demo |
| --- | --- | --- |
| 4 · Practice navigation | Use Previous and Next to browse a round. Only Again and Got it change which words still need practice. | Go from 茶 to 菜单 and back before grading. Both words are still pending. |
| 5 · Two-speaker dialogue | Choose two or three saved words. Listen to a four-line Mandarin conversation using those words, then reveal the hanzi, pinyin and English transcript. OpenAI writes the script. Gemini reads both parts in one recording. | Choose 茶 and 菜单. Hear a customer and a server use both words, reveal the transcript, then replay the cached recording. |
| 6 · Vocabulary decks | When saving selected words, choose or create a named deck. Existing bank words can also be added to a deck. Browse and practice a deck or the whole bank. A word can belong to several decks. | Add 茶 and 菜单 to “Ordering tea” and 茶 to “Groceries”. Reload, practice each deck and find a single 茶 entry in the full bank. |

## Implementation

- **Screens.** Add Words, Word Bank and Practice. Open the app on Add Words. Mount the tutor on the revealed practice card. Reuse the existing typography, buttons and card layout.
- **Generate and save.** A Next.js server action calls OpenAI through `generateText` and `Output.object`. Ask for tone-marked pinyin directly. Validate the selected rows again on save. PostgreSQL stores `id`, `hanzi`, `pinyin`, `english` and `created_at` in one `words` table. A unique key on `(hanzi, pinyin)` lets repeat saves skip an existing entry.
- **Play and cache.** Use the existing Gemini word voice and the AI SDK speech call. Derive a private Supabase Storage path from a SHA-256 hash of the speech inputs, including text, model, voice and pronunciation instructions. Read the clip there. On a missing object, synthesize and store it. A provider or storage error gives the learner a retry. Generate audio on Play.
- **Retrieve and stream.** The browser sends the question and active word ID. The server reads that word and up to five other recently saved words, excluding the active ID. Pass their hanzi, pinyin and English to `streamText`. Render the text with `useChat` and start a fresh chat when the card changes. “Saved” is the only claim the data supports about those words.
- **Run locally for one learner.** Keep provider and Supabase secrets on the Next.js server. Use a separate Supabase environment for the MVP words and audio. The personal app, its migration history and its hosted data remain available independently.

## What to cut

| Cut from the MVP | Why |
| --- | --- |
| Scheduled Review, mixed-direction rounds, due counts, review logs and mastery badges | Both directions use one queue of saved words per round. Scheduling adds persistent learning state and another answer to “which card comes next?” |
| CC-CEDICT, dictionary verification, ETL, pinyin normalization, phrase and sentence segmentation | These solve dictionary matching. The learning objective here is to generate, validate and save structured model output. |
| Advanced deck management, advanced search, photos and PDFs, tutor tools and spoken tutor replies | Named decks, word membership and deck practice cover the grouping workflow. The card tutor uses text. |
| Daily episodes, quizzes, microphone recording, pitch analysis, transcription and voice settings | The listening milestone uses on-demand dialogues with two fixed voices and one playback control. |
| Audio prewarming, custom quota scheduling, embeddings, accounts and public deployment | On-demand playback, a small SQL result and a local single-user app cover the proposed demo. |

## Definition of done

From an empty bank, generate tea vocabulary, save two words and reload. Play one in the bank, hear the same clip in Practice, reveal the answer and ask the tutor to combine it with the other saved word. Watch the answer arrive, choose Again, then finish the round. Both words remain available for a new round. The bank has an empty state, and generation, playback and chat each show loading and recoverable errors. See the [development roadmap](ROADMAP.md) for the checks behind this demo.
