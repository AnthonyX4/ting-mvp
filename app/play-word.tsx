"use client";

import { useEffect, useRef, useState } from "react";

export function PlayWord({ id, label = "Play", onPlay }: {
  id: number;
  label?: string;
  onPlay?: () => void;
}) {
  const player = useRef<HTMLAudioElement>(null);
  const [status, setStatus] = useState<"ready" | "loading" | "playing" | "error">("ready");

  useEffect(() => {
    const audio = player.current;
    return () => {
      audio?.pause();
      audio?.removeAttribute("src");
      audio?.load();
    };
  }, []);

  function play() {
    const audio = player.current;
    if (!audio) return;
    onPlay?.();
    setStatus("loading");
    audio.src = `/api/word-audio?id=${id}`;
    void audio.play().catch(() => setStatus("error"));
  }

  const busy = status === "loading" || status === "playing";
  return (
    <span className="play-word">
      <audio ref={player} preload="none" onPlaying={() => setStatus("playing")}
        onEnded={() => setStatus("ready")} onError={() => setStatus("error")} />
      <button type="button" disabled={busy} onClick={play}>
        {status === "loading" && "Loading…"}
        {status === "playing" && "Playing…"}
        {status === "error" && "Retry audio"}
        {status === "ready" && label}
      </button>
      {status === "error" && <span role="alert">Couldn’t play this word.</span>}
    </span>
  );
}
