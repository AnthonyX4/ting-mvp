import Link from "next/link";
import { readWords, type SavedWord } from "../../lib/words/store";
import { Practice } from "./practice";

export const dynamic = "force-dynamic";

export default async function PracticePage() {
  let words: SavedWord[];
  try {
    words = await readWords();
  } catch {
    return <><h1>Practice</h1><p role="alert">Couldn’t load your words.</p><a href="/practice">Retry</a></>;
  }

  return (
    <>
      <h1>Practice</h1>
      {words.length > 0 ? <Practice words={words.reverse()} /> : (
        <div className="panel">
          <h2>Your bank is empty</h2>
          <Link href="/">Add your first words</Link>
        </div>
      )}
    </>
  );
}
