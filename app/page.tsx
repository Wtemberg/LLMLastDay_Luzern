"use client";

import { FormEvent, useEffect, useRef, useState } from "react";

const NAME = "LLM-Last-Day_Luzern";
type Message = { role: string; content: string; name?: string };
type Chat = { id: number; title: string; messages: Message[] };
type Data = { version: string; models: string[]; chats: Chat[] };

class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function api(code: string, method: string, body?: object) {
  const response = await fetch("/api/chat", {
    method,
    body: body ? JSON.stringify(body) : undefined,
    headers: { "X-Access-Code": code, ...(body ? { "Content-Type": "application/json" } : {}) },
  });
  if (!response.ok) throw new ApiError(await response.text(), response.status);
  return response.json();
}

export default function Page() {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [chatId, setChatId] = useState<number | null>(null);
  const [model, setModel] = useState("");
  const [draft, setDraft] = useState("");
  const [waiting, setWaiting] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const session = useRef(0);

  function showError(error: unknown) {
    if (error instanceof ApiError && error.status === 401) {
      session.current++;
      localStorage.removeItem("code");
      setData(null);
    }
    setError(error instanceof Error ? error.message : "Something went wrong. Please try again.");
  }

  async function load(accessCode: string, generation = session.current) {
    const result: Data = await api(accessCode, "GET");
    if (generation === session.current) {
      setData(result);
      setModel((current) => current || result.models[0]);
    }
    return result;
  }

  useEffect(() => {
    const savedName = localStorage.getItem("name") || "";
    const savedCode = localStorage.getItem("code");
    setName(savedName);
    if (savedCode) {
      const generation = session.current;
      setCode(savedCode);
      setConnecting(true);
      load(savedCode, generation).catch((error) => {
        if (generation === session.current) showError(error);
      }).finally(() => setConnecting(false));
    }
    const readHash = () => setChatId(Number(location.hash.slice(1)) || null);
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, []);

  useEffect(() => {
    if (!data) return;
    const timer = setInterval(() => {
      const savedCode = localStorage.getItem("code");
      const generation = session.current;
      if (savedCode) load(savedCode, generation).catch((error) => {
        if (generation === session.current) showError(error);
      });
    }, 3000);
    return () => clearInterval(timer);
  }, [!!data]);

  const saved = data?.chats.find((chat) => chat.id === chatId)?.messages ?? [];
  useEffect(() => {
    if (saved.length || waiting) end.current?.scrollIntoView({ behavior: "smooth" });
  }, [saved.length, chatId, waiting]);

  async function enter(event: FormEvent) {
    event.preventDefault();
    if (connecting) return;
    setConnecting(true);
    setError("");
    const generation = ++session.current;
    try {
      await load(code, generation);
      if (generation !== session.current) return;
      localStorage.setItem("code", code);
      localStorage.setItem("name", name.trim() || "You");
    } catch (error) {
      if (generation === session.current) showError(error);
    } finally {
      setConnecting(false);
    }
  }

  function leave() {
    session.current++;
    localStorage.removeItem("code");
    setCode("");
    setData(null);
    setError("");
    setDraft("");
    location.hash = "";
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    const message = draft.trim();
    const accessCode = localStorage.getItem("code");
    if (!message || waiting || !accessCode) return;
    setError("");
    setDraft("");
    setWaiting(message);
    try {
      const chat: Chat = await api(accessCode, "POST", { id: chatId, name: localStorage.getItem("name") || "You", message, model });
      setData((current) => current && { ...current, chats: [chat, ...current.chats.filter((item) => item.id !== chat.id)] });
      location.hash = String(chat.id);
    } catch (error) {
      setDraft(message);
      showError(error);
    } finally {
      setWaiting("");
    }
  }

  const messages = waiting ? [...saved, { role: "user", name: localStorage.getItem("name") || "You", content: waiting }] : saved;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon"><img src="/icon.svg" width="38" height="38" alt="" /></div>
          <div><strong>{NAME}</strong><span>Your AI workspace</span></div>
        </div>
        <button className="new-chat" disabled={!data || !!waiting} onClick={() => { location.hash = ""; }}>
          <span aria-hidden="true">＋</span> New conversation
        </button>
        <div className="sidebar-label">YOUR CONVERSATIONS</div>
        <nav aria-label="Conversations">
          {data?.chats.map((chat) => (
            <button key={chat.id} className={chat.id === chatId ? "active" : ""} disabled={!!waiting} onClick={() => { location.hash = String(chat.id); }}>
              <span aria-hidden="true">▤</span> {chat.title}
            </button>
          ))}
          {!data?.chats.length && <p className="sidebar-empty">{data ? "Your conversations will appear here." : "Unlock to see your conversations."}</p>}
        </nav>
        <div className="sidebar-footer">
          <span className={data ? "status-dot connected" : "status-dot"} />
          <span>{data ? "Workspace unlocked" : "Access code required"}</span>
          {data && <button disabled={!!waiting} onClick={leave}>Lock</button>}
        </div>
      </aside>

      <main>
        <header className="topbar">
          <div><span className="topbar-kicker">YOUR WORKSPACE</span><h2>{chatId && data?.chats.find((chat) => chat.id === chatId)?.title || "New conversation"}</h2></div>
          <div className="topbar-status"><span className={data ? "status-dot connected" : "status-dot"} />{data ? "Ready to chat" : "Locked"}</div>
        </header>

        <div className="conversation">
          {!data && (
            <form className="unlock" onSubmit={enter}>
              <div className="unlock-copy"><span className="lock-icon" aria-hidden="true">✦</span><div><strong>Let&apos;s get you connected</strong><p>Enter your access code to start chatting.</p></div></div>
              <div className="unlock-fields">
                <input aria-label="Your name (optional)" placeholder="Your name (optional)" value={name} onChange={(event) => setName(event.target.value)} />
                <input aria-label="Access code" type="password" placeholder="Access code" value={code} onChange={(event) => setCode(event.target.value)} required />
                <button disabled={connecting}>{connecting ? "Connecting..." : "Unlock chat"} <span aria-hidden="true">→</span></button>
              </div>
            </form>
          )}

          <div className={`messages ${messages.length ? "" : "empty"}`} aria-live="polite">
            {messages.length === 0 && (
              <div className="welcome">
                <div className="welcome-icon"><img src="/icon.svg" width="72" height="72" alt="" /></div>
                <span className="eyebrow">YOUR SPACE TO EXPLORE</span>
                <h1>Good ideas start<br /><em>with a conversation.</em></h1>
                <p>Ask a question, explore a topic, or turn a rough idea into something great. I&apos;m here to help.</p>
                <div className="suggestions">
                  {["Explain a concept simply", "Help me brainstorm ideas", "Summarize my notes"].map((suggestion) => (
                    <button key={suggestion} disabled={!data || !!waiting} onClick={() => setDraft(suggestion)}>{suggestion} <span aria-hidden="true">↗</span></button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((message, index) => (
              <div key={index} className={`message ${message.role === "assistant" ? "assistant" : "user"}`}>
                <div className="avatar">{message.role === "assistant" ? <img src="/icon.svg" width="30" height="30" alt="" /> : "YOU"}</div>
                <div className="message-content"><small>{message.role === "assistant" ? NAME : message.name || "You"}</small><div className="message-text">{message.content}</div></div>
              </div>
            ))}
            {waiting && <div className="message assistant"><div className="avatar"><img src="/icon.svg" width="30" height="30" alt="" /></div><div className="message-content"><small>{NAME}</small><div className="typing">Thinking<span>...</span></div></div></div>}
            <div ref={end} />
          </div>

          <div className="composer-wrap">
            {error && <p className="error" role="alert">{error}</p>}
            <form className="composer" onSubmit={send}>
              <label className="sr-only" htmlFor="message">Your message</label>
              <textarea id="message" rows={2} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }} placeholder={data ? "Ask me anything..." : "Unlock the chat to start a conversation..."} disabled={!data || !!waiting} />
              <div className="composer-bottom">
                <div className="model-label"><span className="status-dot connected" />{data ? <select aria-label="Model" value={model} onChange={(event) => setModel(event.target.value)}>{data.models.map((item) => <option key={item}>{item}</option>)}</select> : "Your AI assistant"}</div>
                <button className="send" disabled={!data || !draft.trim() || !!waiting} aria-label="Send message">↑</button>
              </div>
            </form>
            <p className="composer-hint">Enter to send · Shift + Enter for a new line</p>
          </div>
        </div>
      </main>
    </div>
  );
}
