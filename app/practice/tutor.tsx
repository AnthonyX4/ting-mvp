"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, isTextUIPart, type UIMessage } from "ai";
import { useRef, useState, type FormEvent } from "react";

function messageText(message: UIMessage) {
  return message.parts.filter(isTextUIPart).map(part => part.text).join("");
}

export function Tutor({ wordId }: { wordId: number }) {
  const [question, setQuestion] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const { messages, sendMessage, regenerate, status } = useChat({
    transport: new DefaultChatTransport({
      api: "/api/tutor",
      prepareSendMessagesRequest: ({ messages }) => ({
        body: {
          wordId,
          messages: messages.map(message => ({ role: message.role, content: messageText(message) })),
        },
      }),
    }),
  });
  const busy = status === "submitted" || status === "streaming";

  function ask(event: FormEvent) {
    event.preventDefault();
    if (busy || !question.trim()) return;
    void sendMessage({ text: question.trim() });
    setQuestion("");
    input.current?.focus();
  }

  return (
    <section className="tutor" aria-labelledby="tutor-heading">
      <h3 id="tutor-heading">Ask the tutor</h3>
      {messages.map(message => (
        <div key={message.id} className="tutor-message">
          <strong>{message.role === "user" ? "You" : "Tutor"}</strong>
          <p>{messageText(message)}</p>
        </div>
      ))}
      <div role="status">
        {status === "submitted" && "Waiting for the tutor…"}
        {status === "streaming" && "Tutor is writing…"}
        {status === "ready" && messages.length > 0 && "Reply complete."}
      </div>
      {status === "error" && (
        <div>
          <p role="alert">The tutor couldn’t finish this reply.</p>
          <button onClick={() => void regenerate()}>Retry reply</button>
        </div>
      )}
      <form onSubmit={ask}>
        <label htmlFor="tutor-question">Your question</label>
        <textarea id="tutor-question" ref={input} value={question}
          onChange={event => setQuestion(event.target.value)}
          placeholder="Can you use this with another word from my bank?" />
        <button disabled={busy || !question.trim()}>Ask</button>
      </form>
    </section>
  );
}
