import "server-only";
import { unstable_cache } from "next/cache";
import { database } from "../supabase";
import type { Word } from "./schema";

export type SavedWord = Word & { id: number; created_at: string };

export async function readPronunciation(id: number) {
  const { data, error } = await database().from("words")
    .select("hanzi, pinyin").eq("id", id).maybeSingle();
  if (error) throw new Error("Couldn’t read the saved word.");
  return data as Pick<Word, "hanzi" | "pinyin"> | null;
}

export async function insertWords(words: Word[]) {
  // The unique constraint decides which rows win, even across simultaneous saves.
  const { data, error } = await database().from("words")
    .upsert(words, { onConflict: "hanzi,pinyin", ignoreDuplicates: true })
    .select("id");
  if (error) throw new Error("Couldn’t save words. Check the MVP database connection and setup, then retry.");
  return { added: data.length, skipped: words.length - data.length };
}

async function loadWords(): Promise<SavedWord[]> {
  const client = database();
  const words: SavedWord[] = [];
  const pageSize = 100;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client.from("words")
      .select("id, hanzi, pinyin, english, created_at")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + pageSize - 1);
    if (error) throw new Error("Couldn’t load the bank. Check the MVP database connection and setup, then retry.");
    words.push(...data);
    if (data.length < pageSize) return words;
  }
}

export const savedWordsTag = "saved-vocabulary";
export const readWords = unstable_cache(loadWords, [savedWordsTag, process.env.SUPABASE_URL ?? ""], {
  tags: [savedWordsTag],
});
