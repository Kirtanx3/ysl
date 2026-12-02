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
  { id: "gemma-4-31b-it", label: "gemma-4-31b", tag: "24/7 Cloud" },
  { id: "kaggle-gpu", label: "Kaggle GPU", tag: "Hugging Face" },
];

const STARTERS = [
  {
    title: "Explain Cloud AI",
    prompt: "Explain how cloud AI works in 3 simple sentences",
    icon: "✨",
  },
  {
    title: "Python Automation",
    prompt: "Write a clean Python script to fetch and format weather data",
    icon: "⚡",
  },
  {
    title: "Project Ideas",
    prompt: "Give me 5 creative web app ideas we can build with Gemma",
    icon: "🚀",
  },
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
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [kaggleUrl, setKaggleUrl] = useState("");
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [kaggleStatus, setKaggleStatus] = useState<
    "idle" | "checking" | "online" | "offline"
  >("idle");
  const [kaggleModelName, setKaggleModelName] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem("ysl_kaggle_url");
    if (saved) setKaggleUrl(saved);

    const params = new URLSearchParams(window.location.search);
    const errParam = params.get("error");
    if (errParam === "unauthorized") {
      setAuthError(
        "Access denied: your Google account is not on the 3-person team list."
      );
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

  function copyMessage(text: string, idx: number) {
    navigator.clipboard.writeText(text);
    setCopiedIndex(idx);
    setTimeout(() => setCopiedIndex(null), 1500);
  }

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
        <div className="flex items-center gap-2.5">
          <span className="h-2.5 w-2.5 animate-ping rounded-full bg-indigo-500" />
          <span>Loading YSL Cloud AI...</span>
        </div>
      </div>
    );
  }

  if (HAS_SUPABASE && !user) {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-zinc-950 px-4 text-zinc-100">
        <div className="pointer-events-none absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-indigo-600/20 blur-3xl" />
        <div className="relative w-full max-w-sm rounded-3xl border border-zinc-800/80 bg-zinc-900/60 p-8 text-center shadow-2xl backdrop-blur-xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-xl font-bold text-white shadow-lg shadow-indigo-500/25">
            AI
          </div>
          <h1 className="mt-5 bg-gradient-to-r from-white to-zinc-400 bg-clip-text text-2xl font-bold tracking-tight text-transparent">
            YSL Cloud AI
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            Private team workspace powered by Gemma 4 &amp; Kaggle Cloud GPUs.
            Sign in with your authorized Google account.
          </p>

          {authError && (
            <div className="mt-4 rounded-xl border border-red-900/60 bg-red-950/50 px-3 py-2 text-xs text-red-300">
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={signInWithGoogle}
            className="mt-6 flex w-full items-center justify-center gap-2.5 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-zinc-900 shadow-lg transition hover:bg-zinc-200 active:scale-[0.99]"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            Continue with Google
          </button>
        </div>
      </div>
    );
  }

  const userInitial = (user?.email?.[0] ?? "U").toUpperCase();

  return (
    <div className="relative flex min-h-screen bg-zinc-950 text-zinc-100">
      {/* Subtle Ambient Glow */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.14),transparent_70%)]" />

      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-20 bg-black/60 backdrop-blur-sm md:hidden"
        />
      )}

      {/* Private Chats Sidebar */}
      {HAS_SUPABASE && user && (
        <aside
          className={`fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r border-zinc-800/80 bg-zinc-950/95 backdrop-blur-xl transition-transform md:static md:translate-x-0 ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex items-center justify-between border-b border-zinc-800/80 p-3">
            <button
              type="button"
              onClick={startNewChat}
              className="flex flex-1 items-center gap-2 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-left text-xs font-medium text-indigo-200 transition hover:border-indigo-500/50 hover:bg-indigo-500/20"
            >
              <span className="text-sm leading-none">+</span>
              <span>New Chat</span>
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="ml-2 rounded-lg px-2 py-1 text-xs text-zinc-400 hover:text-zinc-200 md:hidden"
            >
              ✕
            </button>
          </div>

          <div className="px-3 pt-3 pb-1 text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
            Your Private Chats
          </div>

          <div className="flex-1 overflow-y-auto px-2 pb-2">
            {chats.length === 0 ? (
              <p className="px-2 py-6 text-center text-xs text-zinc-500">
                No conversations yet
              </p>
            ) : (
              <div className="flex flex-col gap-1">
                {chats.map((chat) => {
                  const isActive = activeChatId === chat.id;
                  return (
                    <div
                      key={chat.id}
                      onClick={() => selectChat(chat.id)}
                      className={`group flex cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-xs transition ${
                        isActive
                          ? "border border-zinc-700/80 bg-zinc-800/80 text-white shadow-sm"
                          : "border border-transparent text-zinc-400 hover:bg-zinc-900/80 hover:text-zinc-200"
                      }`}
                    >
                      <span className="truncate">{chat.title}</span>
                      <button
                        type="button"
                        onClick={(e) => deleteChat(chat.id, e)}
                        className="ml-2 hidden shrink-0 rounded p-0.5 text-zinc-500 transition hover:bg-zinc-700 hover:text-red-400 group-hover:inline-flex"
                        title="Delete chat"
                      >
                        ✕
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border-t border-zinc-800/80 p-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-xs font-semibold text-white">
                {userInitial}
              </div>
              <p className="min-w-0 flex-1 truncate text-xs text-zinc-300">
                {user.email}
              </p>
            </div>
            <button
              type="button"
              onClick={signOut}
              className="mt-2.5 w-full rounded-xl border border-zinc-800 bg-zinc-900/50 py-1.5 text-xs text-zinc-400 transition hover:border-zinc-700 hover:bg-zinc-900 hover:text-zinc-200"
            >
              Sign out
            </button>
          </div>
        </aside>
      )}

      {/* Main Column */}
      <div className="relative flex min-w-0 flex-1 flex-col">
        {/* Header */}
        <header className="sticky top-0 z-10 border-b border-zinc-800/80 bg-zinc-950/75 backdrop-blur-xl">
          <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2.5">
              {HAS_SUPABASE && user && (
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  className="rounded-lg border border-zinc-800 bg-zinc-900/70 px-2.5 py-1.5 text-xs text-zinc-300 md:hidden"
                >
                  ☰
                </button>
              )}
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-xs font-bold text-white shadow-md shadow-indigo-500/20">
                AI
              </div>
              <div>
                <h1 className="text-sm font-semibold tracking-tight text-zinc-100">
                  YSL Cloud AI
                </h1>
                <p className="text-[11px] text-zinc-400">
                  {model === "kaggle-gpu"
                    ? "Kaggle Cloud GPU"
                    : "Google AI Studio"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {messages.length > 0 && !HAS_SUPABASE && (
                <button
                  onClick={() => {
                    setMessages([]);
                    setError(null);
                  }}
                  disabled={isLoading}
                  className="rounded-xl border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-200"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {model === "kaggle-gpu" && (
            <div className="border-t border-zinc-800/60 bg-zinc-900/40">
              <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs">
                <div className="flex items-center gap-2">
                  {kaggleStatus === "checking" && (
                    <span className="flex items-center gap-1.5 text-zinc-400">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-zinc-400" />
                      Checking Kaggle GPU server...
                    </span>
                  )}
                  {kaggleStatus === "online" && (
                    <span className="flex items-center gap-1.5 text-emerald-400">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                      Server is online
                      {kaggleModelName ? ` · ${kaggleModelName}` : ""}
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
                    className="rounded-lg border border-zinc-700/80 px-2 py-0.5 text-zinc-300 transition hover:bg-zinc-800"
                  >
                    Retry
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowUrlInput((v) => !v)}
                    className="text-zinc-400 transition hover:text-zinc-200"
                  >
                    {showUrlInput ? "Hide URL" : "Custom URL"}
                  </button>
                </div>
              </div>

              {showUrlInput && (
                <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 pb-2.5 text-xs">
                  <input
                    type="url"
                    value={kaggleUrl}
                    onChange={(e) => {
                      setKaggleUrl(e.target.value);
                      localStorage.setItem("ysl_kaggle_url", e.target.value);
                    }}
                    placeholder="Optional: paste new https://... URL"
                    className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => checkKaggleStatus(kaggleUrl)}
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 font-medium text-white transition hover:bg-indigo-500"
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
            <div className="my-auto flex flex-col items-center py-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-lg font-bold text-white shadow-xl shadow-indigo-500/20">
                AI
              </div>
              <h2 className="mt-5 bg-gradient-to-r from-white via-zinc-200 to-zinc-400 bg-clip-text text-3xl font-bold tracking-tight text-transparent">
                What can I help with?
              </h2>
              <p className="mt-2 max-w-md text-sm text-zinc-400">
                Switch between 24/7 gemma-4-31b or your Kaggle Cloud GPU anytime.
              </p>

              <div className="mt-8 grid w-full max-w-2xl grid-cols-1 gap-3 sm:grid-cols-3">
                {STARTERS.map((item) => (
                  <button
                    key={item.title}
                    onClick={() => sendMessage(item.prompt)}
                    className="group flex flex-col items-start rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-4 text-left transition hover:-translate-y-0.5 hover:border-indigo-500/40 hover:bg-zinc-900"
                  >
                    <span className="text-lg">{item.icon}</span>
                    <span className="mt-2 text-xs font-semibold text-zinc-200 group-hover:text-white">
                      {item.title}
                    </span>
                    <span className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-zinc-400">
                      {item.prompt}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              {messages.map((msg, i) => {
                const isUser = msg.role === "user";
                return (
                  <div
                    key={i}
                    className={`flex gap-3 ${
                      isUser ? "justify-end" : "justify-start"
                    }`}
                  >
                    {!isUser && (
                      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-[10px] font-bold text-white shadow-sm">
                        AI
                      </div>
                    )}
                    <div
                      className={`group relative max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                        isUser
                          ? "bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-950/40"
                          : "border border-zinc-800/80 bg-zinc-900/70 text-zinc-100"
                      }`}
                    >
                      {msg.content ? (
                        <>
                          {msg.content}
                          {!isUser && (
                            <button
                              type="button"
                              onClick={() => copyMessage(msg.content, i)}
                              className="mt-2 block text-[11px] text-zinc-500 opacity-0 transition group-hover:opacity-100 hover:text-zinc-300"
                            >
                              {copiedIndex === i ? "Copied ✓" : "Copy"}
                            </button>
                          )}
                        </>
                      ) : (
                        <div className="flex items-center gap-1.5 py-1">
                          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400 [animation-delay:-0.3s]" />
                          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400 [animation-delay:-0.15s]" />
                          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400" />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-2xl border border-red-900/60 bg-red-950/40 px-4 py-3 text-xs text-red-300">
              <strong>Error:</strong> {error}
            </div>
          )}
        </main>

        {/* Input Bar */}
        <footer className="sticky bottom-0 border-t border-zinc-800/60 bg-zinc-950/80 backdrop-blur-xl">
          <div className="mx-auto max-w-3xl px-4 py-3">
            <div className="relative rounded-2xl border border-zinc-800 bg-zinc-900/80 p-2 shadow-lg transition focus-within:border-indigo-500/60">
              <textarea
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Message YSL Cloud AI..."
                className="max-h-40 min-h-[40px] w-full resize-none bg-transparent px-2.5 py-1.5 text-sm text-zinc-100 placeholder-zinc-500 outline-none"
              />

              <div className="mt-1 flex items-center justify-between px-1">
                {/* Compact Model Picker inside Chat Bar */}
                <div className="relative">
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => setModelMenuOpen((v) => !v)}
                    className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800/80 hover:text-white"
                  >
                    {model === "kaggle-gpu" && (
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          kaggleStatus === "online"
                            ? "bg-emerald-400"
                            : "bg-amber-400"
                        }`}
                      />
                    )}
                    <span>
                      {MODELS.find((m) => m.id === model)?.label ?? "gemma-4-31b"}
                    </span>
                    <span className="text-[10px] text-zinc-500">⌄</span>
                  </button>

                  {modelMenuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-10"
                        onClick={() => setModelMenuOpen(false)}
                      />
                      <div className="absolute bottom-full left-0 z-20 mb-2 w-52 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/95 p-1 shadow-xl backdrop-blur-xl">
                        {MODELS.map((m) => {
                          const selected = model === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                setModel(m.id);
                                setModelMenuOpen(false);
                              }}
                              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition ${
                                selected
                                  ? "bg-indigo-600/20 text-indigo-200"
                                  : "text-zinc-300 hover:bg-zinc-800"
                              }`}
                            >
                              <span className="font-medium">{m.label}</span>
                              <span className="text-[10px] text-zinc-500">
                                {m.tag}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>

                <button
                  onClick={() => sendMessage()}
                  disabled={isLoading || !input.trim()}
                  title="Send message"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-sm font-bold text-white shadow-md transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  {isLoading ? "…" : "↑"}
                </button>
              </div>
            </div>
            <p className="mt-1.5 text-center text-[10px] text-zinc-500">
              Press Enter to send · Shift + Enter for new line
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
