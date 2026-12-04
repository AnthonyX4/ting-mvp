"use server";

import { updateTag } from "next/cache";
import { generateWords } from "../lib/words/generate";
import { topicSchema, wordListSchema } from "../lib/words/schema";
import { insertWords, savedWordsTag } from "../lib/words/store";

// validate the input, verify the API key exists, and call the generation service.

export async function generateAction(input: unknown) {
  const topic = topicSchema.safeParse(input);
  if (!topic.success) return { error: topic.error.issues[0].message };
  if (!process.env.OPENAI_API_KEY) return { error: "Set OPENAI_API_KEY in the MVP’s .env.local, then retry." };

  try {
    return { words: await generateWords(topic.data) };
  } catch {
    return { error: "Couldn’t generate a valid word list. Try again or rephrase your topic. If this persists, check your OpenAI key and model access." };
  }
}

export async function saveAction(input: unknown) {
  const selection = wordListSchema.safeParse(input);
  if (!selection.success) return { error: "Choose one to five words with hanzi, pinyin and an English meaning." };

  try {
    const result = await insertWords(selection.data);
    updateTag(savedWordsTag);
    return result;
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Couldn’t save the selection. Try again." };
  }
}
