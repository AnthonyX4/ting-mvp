import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const database = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);
const benchmark = process.argv.includes("--benchmark");
const port = process.argv.slice(2).find(arg => arg !== "--benchmark") ?? "3100";
const query = database.from("words").select("id, hanzi, pinyin");
const { data: words, error } = benchmark
  ? await query.order("id", { ascending: false }).limit(5)
  : await query.eq("hanzi", "茶").eq("pinyin", "chá");
if (error) throw new Error(error.message);
assert.equal(words.length, benchmark ? 5 : 1,
  benchmark ? "Save five new words before benchmarking." : "Save 茶 (chá) for this check.");

async function play(number, word) {
  const endpoint = `http://127.0.0.1:${port}/api/word-audio?id=${word.id}`;
  const response = await fetch(endpoint, { cache: "no-store" });
  assert.equal(response.status, 200, `Request ${number} failed`);
  const source = response.headers.get("X-Audio-Source");
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
  assert.equal(bytes.toString("ascii", 8, 12), "WAVE");
  console.log(`Play ${number}: ${word.hanzi} (${word.pinyin}), ${source}, ${bytes.length} WAV bytes`);
  return { source, bytes };
}

const firstClips = new Map();
const counts = { gemini: 0, storage: 0 };
let plays = 0;
for (let pass = 1; pass <= (benchmark ? 3 : 2); pass++) {
  for (const word of words) {
    const { source, bytes } = await play(++plays, word);
    assert.ok(source === "gemini" || source === "storage", "Missing or unknown X-Audio-Source.");
    counts[source]++;
    if (pass === 1) {
      if (benchmark) assert.equal(source, "gemini", `${word.hanzi} was already cached. Save five unplayed words and rerun.`);
      firstClips.set(word.id, bytes);
    } else {
      assert.equal(source, "storage");
      assert.ok(bytes.equals(firstClips.get(word.id)), `The recording for ${word.hanzi} changed.`);
    }
  }
}
console.log(`${plays} plays: ${counts.gemini} Gemini, ${counts.storage} storage.`);
