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
