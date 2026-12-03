import "server-only";
import { createHash } from "node:crypto";
import { google } from "@ai-sdk/google";
import { generateSpeech } from "ai";
import { database } from "./supabase";
import type { Word } from "./words/schema";

type Pronunciation = Pick<Word, "hanzi" | "pinyin">;

function speechRequest(word: Pronunciation) {
  return {
    model: "gemini-3.8-flash-tts",
    voice: "Kore",
    language: "cmn-CN",
    outputFormat: "wav",
    text: word.hanzi,
    instructions: `Speak only the given word in Standard Mandarin, pronounced ${word.pinyin}. Say it once, clearly, with accurate tones.`,
  };
}

type Clip = { audio: Blob; source: "storage" | "gemini" };

async function loadClip(path: string, request: ReturnType<typeof speechRequest>): Promise<Clip> {
  const bucket = database().storage.from("word-audio");
  const { data, error } = await bucket.download(path);
  if (data) return { audio: data, source: "storage" };

  // Only a missing object should spend a synthesis call.
  if (!error || !("code" in error) || error.code !== "NoSuchKey") {
    throw new Error("Couldn’t read the audio cache.");
  }

  console.info("[word-audio] Calling Gemini for", path);
  const result = await generateSpeech({
    ...request,
    model: google.speech(request.model),
    maxRetries: 0,
  });
  const audio = new Blob([new Uint8Array(result.audio.uint8Array)], { type: "audio/wav" });
  const saved = await bucket.upload(path, audio, { contentType: "audio/wav" });
  if (saved.error) throw new Error("Couldn’t save the pronunciation.");
  return { audio, source: "gemini" };
}

// Overlapping clicks share the same work on the local server. Finished clips live in Storage.
const pending = new Map<string, Promise<Clip>>();

export function getWordAudio(word: Pronunciation): Promise<Clip> {
  const request = speechRequest(word);
  const hash = createHash("sha256").update(JSON.stringify(request)).digest("hex");
  const path = `${hash}.wav`;
  const existing = pending.get(path);
  if (existing) return existing;

  const clip = loadClip(path, request).finally(() => pending.delete(path));
  pending.set(path, clip);
  return clip;
}
