import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

// Run against the local app. Look up the learner's saved 茶 instead of assuming its ID.
const database = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);
const { data: tea, error } = await database.from("words").select("id")
  .eq("hanzi", "茶").eq("pinyin", "chá").single();
assert.ok(tea && !error, "The MVP bank needs a saved 茶 (chá) for this check.");

const port = process.argv[2] ?? "3100";
const endpoint = `http://127.0.0.1:${port}/api/word-audio?id=${tea.id}`;
async function play(number) {
  const response = await fetch(endpoint, { cache: "no-store" });
  assert.equal(response.status, 200, `Request ${number} failed`);
  const source = response.headers.get("X-Audio-Source");
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
  assert.equal(bytes.toString("ascii", 8, 12), "WAVE");
  console.log(`Request ${number}: ${source}, ${bytes.length} WAV bytes`);
  return { source, bytes };
}

const first = await play(1);
const second = await play(2);
assert.ok(first.source === "gemini" || first.source === "storage");
assert.equal(second.source, "storage");
assert.ok(first.bytes.equals(second.bytes), "Both responses should contain the same recording.");
console.log(first.source === "gemini" ? "Cold cache: one synthesis." : "Warm cache: zero syntheses.");
