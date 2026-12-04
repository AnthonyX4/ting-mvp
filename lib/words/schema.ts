import { z } from "zod";

// note that "Enter a..." is the error message
export const topicSchema = z.string().trim().min(1, "Enter a topic or a few English words.").max(300);

// The model supplies three strings. PostgreSQL supplies the ID and timestamp later.
const modelWord = z.object({  
  hanzi: z.string(),
  pinyin: z.string(),
  english: z.string(),
});

// what LLM output schema should follow
export const modelOutputSchema = z.object({ words: z.array(modelWord) });

// Apply the same rules before showing a preview and before accepting a save.
// what app accepts
const field = z.string().trim().min(1).max(300);

const wordSchema = z.object({ hanzi: field, pinyin: field, english: field });

export const wordListSchema = z.array(wordSchema).min(1).max(5);

export type Word = z.infer<typeof wordSchema>;
