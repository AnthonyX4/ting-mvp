"use client";

import Link from "next/link";
import { useState, useTransition, type FormEvent } from "react";
import type { Word } from "../lib/words/schema";
import { generateAction, saveAction } from "./actions";

export function AddWords() {
  const [topic, setTopic] = useState("");
  const [words, setWords] = useState<Word[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState("");
  const [generating, startGeneration] = useTransition();
  const [saving, startSave] = useTransition();
  const busy = generating || saving;

  function generate(event: FormEvent) {
    event.preventDefault();
    setError("");
    setReceipt("");
    setWords([]);
    setSelected([]);
    startGeneration(async () => {
      try {
        const result = await generateAction(topic);
        if (result.words) setWords(result.words);
        else setError(result.error);
      } catch {
        setError("The request was interrupted. Try generating again.");
      }
    });
  }

  function save() {
    setError("");
    setReceipt("");
    startSave(async () => {
      try {
        const result = await saveAction(selected.map(index => words[index]));
        if ("error" in result) setError(result.error);
        else setReceipt(`Added ${result.added}. Already in bank: ${result.skipped}.`);
      } catch {
        setError("Couldn’t confirm the save. You can retry the same selection.");
      }
    });
  }

  function toggle(index: number) {
    setReceipt("");
    setSelected(current => current.includes(index)
      ? current.filter(item => item !== index)
      : [...current, index]);
  }

  return (
    <>
      <form onSubmit={generate} className="panel">
        <label htmlFor="topic">Topic or English words</label>
        <p id="topic-help">Generate up to five Mandarin words, then choose which to save.</p>
        <textarea id="topic" aria-describedby="topic-help" placeholder="e.g. ordering tea"
          value={topic} onChange={event => setTopic(event.target.value)} maxLength={300} required disabled={busy} />
        <button disabled={busy || !topic.trim()}>{generating ? "Generating…" : "Generate words"}</button>
      </form>

      {words.length > 0 && (
        <section className="panel">
          <h2>Choose words to save</h2>
          <ul>
            {words.map((word, index) => (
              <li key={index}>
                <label className="word-row">
                  <input type="checkbox" checked={selected.includes(index)} disabled={busy} onChange={() => toggle(index)} />
                  <strong lang="zh-Hans">{word.hanzi}</strong>
                  <span lang="zh-Latn">{word.pinyin}</span>
                  <span>{word.english}</span>
                </label>
              </li>
            ))}
          </ul>
          <button type="button" onClick={save} disabled={busy || !selected.length}>
            {saving ? "Saving…" : `Save selected (${selected.length})`}
          </button>
        </section>
      )}
      <div role="status">
        {receipt && <p>{receipt} <Link href="/bank">Open Word Bank</Link></p>}
      </div>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
