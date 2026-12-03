import { describe, expect, it } from "vitest";
import { modelOutputSchema, topicSchema, wordListSchema } from "./schema";

const tea = { hanzi: "茶", pinyin: "chá", english: "tea" };
const milk = { hanzi: "牛奶", pinyin: "niúnǎi", english: "milk" };

describe("Milestone 1 validation", () => {
  it("trims a topic and rejects a blank one", () => {
    expect(topicSchema.parse(" ordering tea ")).toBe("ordering tea");
    expect(topicSchema.safeParse("  ").success).toBe(false);
  });

  it("rejects a model response missing pinyin", () => {
    const response = { words: [{ hanzi: "茶", english: "tea" }] };
    expect(modelOutputSchema.safeParse(response).success).toBe(false);
  });

  it("accepts two complete words for preview or save", () => {
    expect(wordListSchema.parse([tea, milk])).toEqual([tea, milk]);
  });

  it("rejects empty, oversized and incomplete selections", () => {
    expect(wordListSchema.safeParse([]).success).toBe(false);
    expect(wordListSchema.safeParse(Array(6).fill(tea)).success).toBe(false);
    expect(wordListSchema.safeParse([{ ...tea, pinyin: " " }]).success).toBe(false);
  });
});
