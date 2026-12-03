"use client";

import { useState } from "react";
import type { SavedWord } from "../../lib/words/store";
import { PlayWord } from "../play-word";
import { Tutor } from "./tutor";

type Direction = "Hear → meaning" | "English → say it";
type Grade = "Again" | "Got it";

function focusHeading(heading: HTMLHeadingElement | null) {
  heading?.focus();
}

export function Practice({ words }: { words: SavedWord[] }) {
  const [direction, setDirection] = useState<Direction | null>(null);
  const [queue, setQueue] = useState(words);
  const [turn, setTurn] = useState(0);
  const current = queue[0];

  function start(choice: Direction) {
    setDirection(choice);
    setQueue(words);
    setTurn(0);
  }

  function grade(choice: Grade) {
    const remaining = queue.slice(1);
    if (choice === "Again") remaining.push(current);
    setQueue(remaining);
    // A fresh card resets reveal, audio and tutor history, including on a repeated word.
    setTurn(turn + 1);
  }

  if (!direction) {
    return (
      <section className="panel">
        <h2>Choose a direction</h2>
        <div className="actions">
          <button onClick={() => start("Hear → meaning")}>Hear → meaning</button>
          <button onClick={() => start("English → say it")}>English → say it</button>
        </div>
      </section>
    );
  }

  if (!current) {
    return (
      <section className="panel">
        <h2 tabIndex={-1} ref={focusHeading}>Round complete</h2>
        <button onClick={() => setDirection(null)}>Practice again</button>
      </section>
    );
  }

  return (
    <section className="panel" key={turn}>
      <h2 tabIndex={-1} ref={focusHeading}>{direction}</h2>
      <p>{queue.length} {queue.length === 1 ? "word" : "words"} left</p>
      <PracticeCard word={current} direction={direction} grade={grade} />
    </section>
  );
}

function PracticeCard({ word, direction, grade }: {
  word: SavedWord;
  direction: Direction;
  grade: (choice: Grade) => void;
}) {
  const [revealed, setRevealed] = useState(false);
  const englishFirst = direction === "English → say it";
  return (
    <>
      {englishFirst && <p className="practice-word">{word.english}</p>}
      {revealed && (
        <div aria-live="polite">
          <strong className="practice-word" lang="zh-Hans">{word.hanzi}</strong>
          <p lang="zh-Latn">{word.pinyin}</p>
          {!englishFirst && <p>{word.english}</p>}
        </div>
      )}
      <div className="actions">
        <PlayWord id={word.id}
          label={englishFirst && !revealed ? "Reveal and play" : "Play"}
          onPlay={englishFirst ? () => setRevealed(true) : undefined} />
        {!englishFirst && !revealed && <button onClick={() => setRevealed(true)}>Reveal</button>}
        {revealed && <>
          <button onClick={() => grade("Again")}>Again</button>
          <button onClick={() => grade("Got it")}>Got it</button>
        </>}
      </div>
      {revealed && <Tutor wordId={word.id} />}
    </>
  );
}
