import Link from "next/link";
import { PlayWord } from "../play-word";
import { readWords, type SavedWord } from "../../lib/words/store";

export const dynamic = "force-dynamic";

export default async function WordBank() {
  let words: SavedWord[];
  try {
    words = await readWords();
  } catch (error) {
    return (
      <>
        <h1>Word Bank</h1>
        <p role="alert">{error instanceof Error ? error.message : "Couldn’t read the word bank."}</p>
        <a href="/bank">Retry</a>
      </>
    );
  }

  return (
    <>
      <h1>Word Bank</h1>
      {words.length === 0 ? (
        <div className="panel">
          <h2>Your bank is empty</h2>
          <Link href="/">Add your first words</Link>
        </div>
      ) : (
        <div className="panel">
          <h2>Saved words</h2>
          <Link href="/practice">Start Practice</Link>
          <ul>
            {words.map(word => (
              <li key={word.id} className="word-row">
                <strong lang="zh-Hans">{word.hanzi}</strong>
                <span lang="zh-Latn">{word.pinyin}</span>
                <span>{word.english}</span>
                <PlayWord id={word.id} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
