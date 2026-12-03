import "server-only";
import { database } from "../supabase";
import type { Word } from "../words/schema";

export type TutorContext = { active: Word; recent: Word[] };

export async function readTutorContext(wordId: number): Promise<TutorContext | null> {
  const client = database();
  const fields = "hanzi, pinyin, english";
  const active = await client.from("words").select(fields).eq("id", wordId).maybeSingle();
  if (active.error) throw new Error("Couldn’t read the active word.");
  if (!active.data) return null;

  const recent = await client.from("words").select(fields)
    .neq("id", wordId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(5);
  if (recent.error) throw new Error("Couldn’t read the other saved words.");
  return { active: active.data, recent: recent.data };
}
