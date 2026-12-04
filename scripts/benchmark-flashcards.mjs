import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { APICallError, InvalidResponseDataError, NoObjectGeneratedError, NoOutputGeneratedError } from "ai";
import { ZodError } from "zod";
import { generateWords, wordModel } from "../lib/words/generate.ts";
import { topicSchema } from "../lib/words/schema.ts";

// Fixed before the run. Every row gets one first attempt, in order, with no warm-up.
const inputs = [
  ["topic", "ordering tea"],
  ["list", "cat, rice, door"],
  ["topic", "finding the right train platform"],
  ["list", "borrow, return, renew"],
  ["topic", "describing the weather on a mountain hike"],
  ["list", "light, spring, watch"],
  ["topic", "asking a neighbor to turn down the music"],
  ["list", "red bean paste, sesame oil, rice vinegar"],
  ["topic", "explaining a missed deadline at work"],
  ["list", "yesterday, today, tomorrow, next week, last month"],
  ["topic", "checking into a hotel after midnight"],
  ["list", "north, south, east, west, left, right"],
];

async function attempt(prompt) {
  try {
    const words = await generateWords(prompt, { maxRetries: 0 });
    return { outcome: "valid", words: words.length };
  } catch (error) {
    if (error instanceof ZodError || NoObjectGeneratedError.isInstance(error) || NoOutputGeneratedError.isInstance(error)) {
      return { outcome: "validation", reason: error.name };
    }
    if (APICallError.isInstance(error) || InvalidResponseDataError.isInstance(error)) {
      return { outcome: "provider", reason: error.name, status: error.statusCode };
    }
    throw error; // A harness or programming error invalidates the run.
  }
}

if (!process.env.OPENAI_API_KEY) throw new Error("Set OPENAI_API_KEY before running this benchmark.");
for (const [, input] of inputs) topicSchema.parse(input);

// Fingerprint the working generator and schemas, including uncommitted edits.
const version = createHash("sha256");
for (const file of ["generate.ts", "schema.ts"]) {
  const source = readFileSync(new URL(`../lib/words/${file}`, import.meta.url), "utf8");
  version.update(source.replaceAll("\r\n", "\n"));
}
console.log({ model: wordModel, generatorSHA256: version.digest("hex") });

const rows = [];
for (const [kind, input] of inputs) {
  const first = await attempt(input);
  const retry = first.outcome === "valid" ? null : await attempt(input);
  const row = { kind, input, first, retry };
  rows.push(row);
  console.log(JSON.stringify(row));
}

const firstValid = rows.filter(row => row.first.outcome === "valid").length;
const retried = rows.filter(row => row.retry);
const recovered = retried.filter(row => row.retry.outcome === "valid").length;
console.log({
  requests: rows.length,
  firstValid,
  firstPassPercent: 100 * firstValid / rows.length,
  firstValidationFailures: rows.filter(row => row.first.outcome === "validation").length,
  firstProviderErrors: rows.filter(row => row.first.outcome === "provider").length,
  retries: retried.length,
  recovered,
  stillFailed: retried.length - recovered,
});
