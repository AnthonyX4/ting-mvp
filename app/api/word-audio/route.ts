import { getWordAudio } from "../../../lib/audio";
import { readPronunciation } from "../../../lib/words/store";

export async function GET(request: Request) {
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isSafeInteger(id) || id < 1) {
    return new Response("Choose a saved word.", { status: 400 });
  }

  try {
    const word = await readPronunciation(id);
    if (!word) return new Response("Word not found.", { status: 404 });
    const { audio, source } = await getWordAudio(word);
    return new Response(audio, { headers: {
      "Content-Type": "audio/wav",
      "Cache-Control": "private, no-store",
      "X-Audio-Source": source,
    } });
  } catch {
    return new Response("Couldn’t load the pronunciation. Try again.", { status: 502 });
  }
}
