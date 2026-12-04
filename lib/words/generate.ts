import "server-only";
import { openai } from "@ai-sdk/openai";
import { generateText, Output } from "ai";
import { modelOutputSchema, wordListSchema } from "./schema.ts";

export const wordModel = "gpt-6-luna";

export async function generateWords(topic: string, options: { maxRetries?: number } = {}) {
  const { output } = await generateText({
    model: openai(wordModel),
    maxRetries: options.maxRetries,
    instructions: "Suggest one to five distinct Mandarin words for the learner's topic or English word list. Use simplified hanzi, tone-marked pinyin and a short English meaning for each word.",
    prompt: topic,
    output: Output.object({ schema: modelOutputSchema }),
  });

  return wordListSchema.parse(output.words);
}
