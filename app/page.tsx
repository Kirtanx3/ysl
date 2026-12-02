"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

interface Message {
  role: "user" | "assistant";
  content: string;
}

interface ChatThread {
  id: string;
  title: string;
  updated_at: string;
}

const MODELS = [
  { id: "gemma-4-26b-a4b-it", label: "Gemma 4" },
  { id: "kaggle-gpu", label: "Kaggle GPU" },
];

const STARTERS = [
  "Explain how cloud AI works in 3 simple sentences",
  "Write a Python script to scrape weather data",
  "Give me 5 project ideas using Gemma",
];

const HAS_SUPABASE = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

export default function Home() {
  const supabase = useMemo(
    () => (HAS_SUPABASE ? createClient() : null),
    []
  );

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(HAS_SUPABASE);
  const [authError, setAuthError] = useState<string | null>(null);

  const [chats, setChats] = useState<ChatThread[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [model, setModel] = useState(MODELS[0].id);
  const [kaggleUrl, setKaggleUrl] = useState("");
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [kaggleStatus, setKaggleStatus] = useState<
    "idle" | "checking" | "online" | "offline"
  >("idle");
  const [kaggleModelName, setKaggleModelName] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem("ysl_kaggle_url");
    if (saved) setKaggleUrl(saved);

    const params = new URLSearchParams(window.location.search);
    const errParam = params.get("error");
    if (errParam === "unauthorized") {
      setAuthError("Access denied: your Google account is not on the 3-person team list.");
    } else if (errParam === "auth_failed") {
      setAuthError("Google sign-in failed. Please try again.");
    }
  }, []);

  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user ?? null);
      setAuthLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setAuthLoading(false);
    });

    return () => subscription.unsubscribe();
  }, [supabase]);

  async function loadChats() {
    if (!supabase || !user) return;
    const { data } = await supabase
      .from("chats")
      .select("id, title, updated_at")
      .order("updated_at", { ascending: false });
    if (data) setChats(data);
  }

  useEffect(() => {
    if (user) {
      loadChats();
    } else {
      setChats([]);
      setActiveChatId(null);
      setMessages([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  async function selectChat(chatId: string) {
    if (!supabase || isLoading) return;
    setActiveChatId(chatId);
    setError(null);
    setSidebarOpen(false);
    const { data } = await supabase
      .from("messages")
      .select("role, content")
      .eq("chat_id", chatId)
      .order("created_at", { ascending: true });
    setMessages((data as Message[]) ?? []);
  }

  function startNewChat() {
    if (isLoading) return;
    setActiveChatId(null);
    setMessages([]);
    setError(null);
    setSidebarOpen(false);
  }

  async function deleteChat(chatId: string, e: React.MouseEvent) {
    e.stopPropagation();
    if (!supabase || isLoading) return;
    await supabase.from("chats").delete().eq("id", chatId);
    setChats((prev) => prev.filter((c) => c.id !== chatId));
    if (activeChatId === chatId) {
      setActiveChatId(null);
      setMessages([]);
    }
  }

  async function signInWithGoogle() {
    if (!supabase) return;
    setAuthError(null);
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
  }

  async function signOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
    setUser(null);
    setChats([]);
    setActiveChatId(null);
    setMessages([]);
  }

  async function checkKaggleStatus(urlOverride?: string) {
    setKaggleStatus("checking");
    try {
      const targetUrl = (urlOverride ?? kaggleUrl).trim();
      const query = targetUrl ? `?url=${encodeURIComponent(targetUrl)}` : "";
      const res = await fetch(`/api/kaggle-status${query}`);
      const data = await res.json();
      if (data?.online) {
        setKaggleStatus("online");
        setKaggleModelName(data.model || null);
      } else {
        setKaggleStatus("offline");
        setKaggleModelName(null);
      }
    } catch {
      setKaggleStatus("offline");
      setKaggleModelName(null);
    }
  }

  useEffect(() => {
    if (model === "kaggle-gpu" && (!HAS_SUPABASE || user)) {
      checkKaggleStatus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, user]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  async function sendMessage(text?: string) {
    const content = (text ?? input).trim();
    if (!content || isLoading) return;

    setError(null);
    const nextMessages: Message[] = [...messages, { role: "user", content }];
    setMessages([...nextMessages, { role: "assistant", content: "" }]);
    if (!text) setInput("");
    setIsLoading(true);

    let currentChatId = activeChatId;

    try {
      if (supabase && user) {
        if (!currentChatId) {
          const title = content.slice(0, 48) || "New Chat";
          const { data: newChat, error: chatErr } = await supabase
            .from("chats")
            .insert({ title })
            .select("id, title, updated_at")
            .single();
          if (chatErr) throw new Error(chatErr.message);
          currentChatId = newChat.id;
          setActiveChatId(newChat.id);
          setChats((prev) => [newChat, ...prev]);
        }

        await supabase.from("messages").insert({
          chat_id: currentChatId,
          role: "user",
          content,
        });
      }

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextMessages,
          model,
          ...(model === "kaggle-gpu" ? { kaggleUrl } : {}),
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Request failed (${res.status})`);
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error("No response stream received.");

      const decoder = new TextDecoder();
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        accumulated += decoder.decode(value, { stream: true });
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = {
            role: "assistant",
            content: accumulated,
          };
          return updated;
        });
      }

      if (supabase && user && currentChatId && accumulated) {
        await supabase.from("messages").insert({
          chat_id: currentChatId,
          role: "assistant",
          content: accumulated,
        });
        await supabase
          .from("chats")
          .update({ updated_at: new Date().toISOString() })
          .eq("id", currentChatId);
        loadChats();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Something went wrong.";
      setError(msg);
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setIsLoading(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 text-sm text-zinc-400">
        Loading...
      </div>
    );
  }

  if (HAS_SUPABASE && !user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 px-4 text-zinc-100">
        <div className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 text-center shadow-xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 text-lg font-bold text-white">
            AI
          </div>
          <h1 className="mt-4 text-xl font-semibold">YSL Cloud AI</h1>
          <p className="mt-1.5 text-xs text-zinc-400">
            Private team workspace. Sign in with an authorized Google account to
            access your private chats.
          </p>

          {authError && (
            <div className="mt-4 rounded-xl border border-red-900/60 bg-red-950/50 px-3 py-2 text-xs text-red-300">
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={signInWithGoogle}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-medium text-zinc-900 transition hover:bg-zinc-200"
          >
            Continue with Google
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-zinc-950 text-zinc-100">
      {/* Private Chats Sidebar */}
      {HAS_SUPABASE && user && (
        <aside
          className={`fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r border-zinc-800 bg-zinc-950 transition-transform md:static md:translate-x-0 ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex items-center justify-between border-b border-zinc-800 p-3">
            <button
              type="button"
              onClick={startNewChat}
              className="flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-left text-xs font-medium text-zinc-100 transition hover:bg-zinc-800"
            >
              + New Chat
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="ml-2 rounded-lg px-2 py-1 text-xs text-zinc-400 hover:text-zinc-200 md:hidden"
            >
              ✕
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2">
            {chats.length === 0 ? (
              <p className="px-2 py-4 text-center text-xs text-zinc-500">
                No chats yet
              </p>
            ) : (
              <div className="flex flex-col gap-1">
                {chats.map((chat) => (
                  <div
                    key={chat.id}
                    onClick={() => selectChat(chat.id)}
                    className={`group flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-xs transition ${
                      activeChatId === chat.id
                        ? "bg-zinc-800 text-white"
                        : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                    }`}
                  >
                    <span className="truncate">{chat.title}</span>
                    <button
                      type="button"
                      onClick={(e) => deleteChat(chat.id, e)}
                      className="ml-2 hidden text-zinc-500 hover:text-red-400 group-hover:inline"
                      title="Delete chat"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-zinc-800 p-3">
            <p className="truncate text-xs text-zinc-400">{user.email}</p>
            <button
              type="button"
              onClick={signOut}
              className="mt-2 w-full rounded-lg border border-zinc-800 py-1.5 text-xs text-zinc-300 transition hover:bg-zinc-900"
            >
              Sign out
            </button>
          </div>
        </aside>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header */}
        <header className="sticky top-0 z-10 border-b border-zinc-800 bg-zinc-950/80 backdrop-blur">
          <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2.5">
              {HAS_SUPABASE && user && (
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  className="rounded-lg border border-zinc-800 px-2 py-1 text-xs text-zinc-300 md:hidden"
                >
                  ☰
                </button>
              )}
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
                AI
              </div>
              <div>
                <h1 className="text-sm font-semibold text-zinc-100">
                  YSL Cloud AI
                </h1>
                <p className="text-xs text-zinc-400">
                  Powered by Google AI Studio
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex rounded-lg border border-zinc-800 bg-zinc-900 p-0.5">
                {MODELS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setModel(m.id)}
                    disabled={isLoading}
                    className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                      model === m.id
                        ? "bg-indigo-600 text-white"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              {messages.length > 0 && !HAS_SUPABASE && (
                <button
                  onClick={() => {
                    setMessages([]);
                    setError(null);
                  }}
                  disabled={isLoading}
                  className="rounded-lg border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-200"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
          {model === "kaggle-gpu" && (
            <div className="border-t border-zinc-800/80 bg-zinc-900/60">
              <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs">
                <div className="flex items-center gap-2">
                  {kaggleStatus === "checking" && (
                    <span className="text-zinc-400">
                      Checking Kaggle GPU server...
                    </span>
                  )}
                  {kaggleStatus === "online" && (
                    <span className="flex items-center gap-1.5 text-emerald-400">
                      <span className="h-2 w-2 rounded-full bg-emerald-400" />
                      Server is online
                      {kaggleModelName ? ` (${kaggleModelName})` : ""}
                    </span>
                  )}
                  {kaggleStatus === "offline" && (
                    <span className="flex items-center gap-1.5 text-amber-400">
                      <span className="h-2 w-2 rounded-full bg-amber-400" />
                      Server is offline
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => checkKaggleStatus()}
                    className="rounded-md border border-zinc-700 px-2 py-0.5 text-zinc-300 hover:bg-zinc-800"
                  >
                    Retry
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowUrlInput((v) => !v)}
                    className="text-zinc-400 hover:text-zinc-200"
                  >
                    {showUrlInput ? "Hide URL" : "Custom URL"}
                  </button>
                </div>
              </div>

              {showUrlInput && (
                <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 pb-2 text-xs">
                  <input
                    type="url"
                    value={kaggleUrl}
                    onChange={(e) => {
                      setKaggleUrl(e.target.value);
                      localStorage.setItem("ysl_kaggle_url", e.target.value);
                    }}
                    placeholder="Optional: paste new https://....trycloudflare.com URL"
                    className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => checkKaggleStatus(kaggleUrl)}
                    className="rounded-lg bg-indigo-600 px-2.5 py-1 font-medium text-white hover:bg-indigo-500"
                  >
                    Connect
                  </button>
                </div>
              )}
            </div>
          )}
        </header>

        {/* Chat Area */}
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-6">
          {messages.length === 0 ? (
            <div className="my-auto flex flex-col items-center text-center">
              <h2 className="text-2xl font-semibold tracking-tight text-zinc-100">
                Ask anything
              </h2>
              <p className="mt-2 max-w-md text-sm text-zinc-400">
                Running open-weights Gemma &amp; Kaggle GPU models in the cloud
                — private to your account.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {STARTERS.map((prompt) => (
                  <button
                    key={prompt}
                    onClick={() => sendMessage(prompt)}
                    className="rounded-xl border border-zinc-800 bg-zinc-900/60 px-3.5 py-2 text-left text-xs text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-900"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {messages.map((msg, i) => (
                <div
                  key={i}
                  className={`flex ${
                    msg.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === "user"
                        ? "bg-indigo-600 text-white"
                        : "border border-zinc-800 bg-zinc-900 text-zinc-100"
                    }`}
                  >
                    {msg.content || (
                      <span className="inline-block animate-pulse text-zinc-400">
                        Thinking...
                      </span>
                    )}
                  </div>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-xl border border-red-900/60 bg-red-950/40 px-4 py-3 text-xs text-red-300">
              <strong>Error:</strong> {error}
            </div>
          )}
        </main>

        {/* Input Bar */}
        <footer className="sticky bottom-0 border-t border-zinc-800 bg-zinc-950/90 backdrop-blur">
          <div className="mx-auto flex max-w-3xl items-end gap-2 px-4 py-3">
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Message Cloud AI... (Enter to send, Shift+Enter for new line)"
              className="max-h-40 min-h-[44px] flex-1 resize-none rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 outline-none focus:border-indigo-500"
            />
            <button
              onClick={() => sendMessage()}
              disabled={isLoading || !input.trim()}
              className="h-[44px] rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isLoading ? "..." : "Send"}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
