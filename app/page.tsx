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
  is_pinned?: boolean;
  project_id?: string | null;
}

interface Project {
  id: string;
  name: string;
}

const MODELS = [
  {
    id: "gemma-4-31b-it",
    label: "Gemma-4-31b",
    tag: "24/7 Cloud",
    subtitle: "",
    image: "/gemma-card.jpg",
  },
  {
    id: "kaggle-gpu",
    label: "Qwen-2.5-3b",
    tag: "Hugging Face",
    subtitle: "",
    image: "/kaggle-card.jpg",
  },
];

const STARTERS = [
  "Summarize a complex topic like I'm 10",
  "Help me debug or optimize a piece of code",
  "Brainstorm 5 creative startup ideas",
  "Write a concise, professional email",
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
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [newProjectName, setNewProjectName] = useState("");
  const [showNewProject, setShowNewProject] = useState(false);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [accountOpen, setAccountOpen] = useState(false);

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [model, setModel] = useState(MODELS[0].id);
  const [cardsFocused, setCardsFocused] = useState(true);
  const [kaggleUrl, setKaggleUrl] = useState("");
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [kaggleStatus, setKaggleStatus] = useState<
    "idle" | "checking" | "online" | "offline"
  >("idle");
  const [kaggleModelName, setKaggleModelName] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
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
    const { data, error: fullErr } = await supabase
      .from("chats")
      .select("id, title, updated_at, is_pinned, project_id")
      .order("updated_at", { ascending: false });

    if (!fullErr && data) {
      setChats(data);
      return;
    }

    const { data: basic } = await supabase
      .from("chats")
      .select("id, title, updated_at")
      .order("updated_at", { ascending: false });
    if (basic) {
      const pinnedIds: string[] = JSON.parse(
        localStorage.getItem(`ysl_pins_${user.id}`) || "[]"
      );
      const projMap: Record<string, string> = JSON.parse(
        localStorage.getItem(`ysl_chat_proj_${user.id}`) || "{}"
      );
      setChats(
        basic.map((c) => ({
          ...c,
          is_pinned: pinnedIds.includes(c.id),
          project_id: projMap[c.id] ?? null,
        }))
      );
    }
  }

  async function loadProjects() {
    if (!supabase || !user) return;
    const { data, error: projErr } = await supabase
      .from("projects")
      .select("id, name")
      .order("created_at", { ascending: true });
    if (!projErr && data) {
      setProjects(data);
    } else {
      const local = JSON.parse(
        localStorage.getItem(`ysl_projects_${user.id}`) || "[]"
      );
      setProjects(local);
    }
  }

  useEffect(() => {
    if (user) {
      loadChats();
      loadProjects();
    } else {
      setChats([]);
      setProjects([]);
      setActiveChatId(null);
      setActiveProjectId(null);
      setMessages([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  async function selectChat(chatId: string) {
    if (!supabase || isLoading) return;
    setActiveChatId(chatId);
    setError(null);
    if (window.innerWidth < 768) setSidebarOpen(false);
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
    setCardsFocused(true);
    if (window.innerWidth < 768) setSidebarOpen(false);
  }

  async function togglePin(chat: ChatThread, e: React.MouseEvent) {
    e.stopPropagation();
    if (!user) return;
    const nextPinned = !chat.is_pinned;
    setChats((prev) =>
      prev.map((c) => (c.id === chat.id ? { ...c, is_pinned: nextPinned } : c))
    );
    const pinnedIds: string[] = JSON.parse(
      localStorage.getItem(`ysl_pins_${user.id}`) || "[]"
    );
    const updatedIds = nextPinned
      ? Array.from(new Set([...pinnedIds, chat.id]))
      : pinnedIds.filter((id) => id !== chat.id);
    localStorage.setItem(`ysl_pins_${user.id}`, JSON.stringify(updatedIds));
    if (supabase) {
      await supabase
        .from("chats")
        .update({ is_pinned: nextPinned })
        .eq("id", chat.id);
    }
  }

  async function createProject(e: React.FormEvent) {
    e.preventDefault();
    const name = newProjectName.trim();
    if (!name || !user) return;
    setNewProjectName("");
    setShowNewProject(false);
    if (supabase) {
      const { data, error: err } = await supabase
        .from("projects")
        .insert({ name })
        .select("id, name")
        .single();
      if (!err && data) {
        setProjects((prev) => [...prev, data]);
        setActiveProjectId(data.id);
        return;
      }
    }
    const localProj = { id: crypto.randomUUID(), name };
    const next = [...projects, localProj];
    setProjects(next);
    setActiveProjectId(localProj.id);
    localStorage.setItem(`ysl_projects_${user.id}`, JSON.stringify(next));
  }

  async function deleteProject(projectId: string, e: React.MouseEvent) {
    e.stopPropagation();
    if (!user) return;
    const next = projects.filter((p) => p.id !== projectId);
    setProjects(next);
    if (activeProjectId === projectId) setActiveProjectId(null);
    setChats((prev) =>
      prev.map((c) =>
        c.project_id === projectId ? { ...c, project_id: null } : c
      )
    );
    localStorage.setItem(`ysl_projects_${user.id}`, JSON.stringify(next));
    if (supabase) {
      await supabase.from("projects").delete().eq("id", projectId);
    }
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
    if (messages.length === 0) return;
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages.length]);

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
          const insertPayload: { title: string; project_id?: string } =
            activeProjectId ? { title, project_id: activeProjectId } : { title };
          let { data: newChat, error: chatErr } = await supabase
            .from("chats")
            .insert(insertPayload)
            .select("id, title, updated_at")
            .single();
          if (chatErr && activeProjectId) {
            const retry = await supabase
              .from("chats")
              .insert({ title })
              .select("id, title, updated_at")
              .single();
            newChat = retry.data;
            chatErr = retry.error;
          }
          if (chatErr || !newChat)
            throw new Error(chatErr?.message || "Failed to create chat");
          const created: ChatThread = {
            ...newChat,
            project_id: activeProjectId,
            is_pinned: false,
          };
          if (activeProjectId) {
            const projMap = JSON.parse(
              localStorage.getItem(`ysl_chat_proj_${user.id}`) || "{}"
            );
            projMap[created.id] = activeProjectId;
            localStorage.setItem(
              `ysl_chat_proj_${user.id}`,
              JSON.stringify(projMap)
            );
          }
          currentChatId = created.id;
          setActiveChatId(created.id);
          setChats((prev) => [created, ...prev]);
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
      <div className="ice-sculpt-bg flex min-h-screen items-center justify-center text-sm font-medium text-slate-200">
        Loading YSL AI...
      </div>
    );
  }

  if (HAS_SUPABASE && !user) {
    return (
      <div className="ice-sculpt-bg flex min-h-screen flex-col items-center justify-center px-4">
        <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#1b232c]/90 p-7 text-center text-slate-100 shadow-2xl backdrop-blur-2xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-sm font-bold text-slate-900 shadow-md">
            AI
          </div>
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-white">
            YSL AI
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
            Private team workspace. Sign in with your authorized Google account.
          </p>

          {authError && (
            <div className="mt-4 rounded-xl border border-red-400/30 bg-red-950/60 px-3 py-2 text-xs text-red-200">
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={signInWithGoogle}
            className="mt-6 flex w-full items-center justify-center gap-2.5 rounded-2xl bg-white px-4 py-3 text-sm font-semibold text-slate-900 shadow-md transition hover:bg-slate-100"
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

  const userInitial = (user?.email?.[0] ?? "Y").toUpperCase();
  const activeModel = MODELS.find((m) => m.id === model) ?? MODELS[0];
  const isPromptActive = isFocused || input.trim().length > 0;

  return (
    <div className="ice-sculpt-bg relative flex min-h-screen overflow-hidden text-slate-100">
      {/* Minimal Smooth Ambient Glow */}
      <div
        className={`animate-subtle-glow pointer-events-none fixed -top-32 left-1/2 h-[420px] w-[760px] rounded-full blur-3xl transition-all duration-1000 ease-out ${
          isLoading
            ? "bg-sky-500/20 opacity-90"
            : isPromptActive
            ? "bg-indigo-500/15 opacity-75"
            : "bg-slate-500/10 opacity-50"
        }`}
      />

      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-20 bg-slate-950/50 backdrop-blur-sm md:hidden"
        />
      )}

      {/* Private Chats Sidebar (collapsible on desktop & mobile) */}
      {HAS_SUPABASE && user && (
        <aside
          className={`fixed inset-y-3 left-3 z-30 flex max-h-[calc(100vh-1.5rem)] flex-col rounded-3xl border border-white/15 bg-[#1b232c]/88 shadow-2xl backdrop-blur-2xl transition-all duration-300 md:sticky md:top-4 md:my-4 md:h-[calc(100vh-2rem)] ${
            sidebarOpen
              ? "w-64 translate-x-0 opacity-100 md:ml-4"
              : "w-64 -translate-x-[120%] opacity-0 md:ml-0 md:w-0 md:translate-x-0 md:overflow-hidden md:border-0 md:p-0"
          }`}
        >
          <div className="flex items-center justify-between border-b border-white/10 p-3.5">
            <button
              type="button"
              onClick={startNewChat}
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-white px-3 py-2 text-xs font-semibold text-slate-900 shadow-sm transition hover:bg-slate-100"
            >
              <span>+</span>
              <span>New Chat</span>
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="ml-2 rounded-xl px-2 py-1 text-xs text-slate-400 hover:text-white"
              title="Close sidebar"
            >
              ✕
            </button>
          </div>

          {/* Projects Section */}
          <div className="border-b border-white/10 px-3 py-2.5">
            <div className="mb-1.5 flex items-center justify-between px-1">
              <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                Projects
              </span>
              <button
                type="button"
                onClick={() => setShowNewProject((v) => !v)}
                className="text-[11px] font-medium text-sky-300 hover:text-sky-200"
              >
                {showNewProject ? "Cancel" : "+ New"}
              </button>
            </div>

            {showNewProject && (
              <form onSubmit={createProject} className="mb-2 flex gap-1.5">
                <input
                  type="text"
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  placeholder="Project name..."
                  autoFocus
                  className="min-w-0 flex-1 rounded-xl border border-white/15 bg-slate-950/60 px-2.5 py-1 text-xs text-white placeholder-slate-400 outline-none focus:border-white/40"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-900 hover:bg-slate-100"
                >
                  Add
                </button>
              </form>
            )}

            <div className="flex flex-col gap-0.5">
              <button
                type="button"
                onClick={() => setActiveProjectId(null)}
                className={`flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs transition ${
                  activeProjectId === null
                    ? "bg-white/15 font-medium text-white"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
                <span className="truncate">All Chats</span>
              </button>
              {projects.map((proj) => (
                <div
                  key={proj.id}
                  onClick={() => setActiveProjectId(proj.id)}
                  className={`group flex cursor-pointer items-center justify-between rounded-xl px-2.5 py-1.5 text-xs transition ${
                    activeProjectId === proj.id
                      ? "bg-white/15 font-medium text-white"
                      : "text-slate-300 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="text-[10px] text-slate-400">/</span>
                    <span className="truncate">{proj.name}</span>
                  </span>
                  <button
                    type="button"
                    onClick={(e) => deleteProject(proj.id, e)}
                    className="ml-1 hidden shrink-0 text-slate-400 hover:text-red-300 group-hover:inline-flex"
                    title="Delete project"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Pinned & Recent Chats */}
          <div className="flex-1 overflow-y-auto px-2.5 py-2">
            {(() => {
              const filtered = activeProjectId
                ? chats.filter((c) => c.project_id === activeProjectId)
                : chats;
              const pinned = filtered.filter((c) => c.is_pinned);
              const recent = filtered.filter((c) => !c.is_pinned);

              if (filtered.length === 0) {
                return (
                  <p className="px-2 py-6 text-center text-xs text-slate-400">
                    {activeProjectId
                      ? "No chats in this project"
                      : "No conversations yet"}
                  </p>
                );
              }

              const renderChatRow = (chat: ChatThread) => {
                const isActive = activeChatId === chat.id;
                return (
                  <div
                    key={chat.id}
                    onClick={() => selectChat(chat.id)}
                    className={`group flex cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-xs transition ${
                      isActive
                        ? "bg-white/15 font-medium text-white"
                        : "text-slate-300 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      {chat.is_pinned && (
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400" />
                      )}
                      <span className="truncate">{chat.title}</span>
                    </span>
                    <div className="ml-1.5 flex shrink-0 items-center gap-1 opacity-0 transition group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={(e) => togglePin(chat, e)}
                        className="rounded px-1 py-0.5 text-[10px] text-slate-400 hover:text-sky-300"
                        title={chat.is_pinned ? "Unpin chat" : "Pin chat"}
                      >
                        {chat.is_pinned ? "Unpin" : "Pin"}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => deleteChat(chat.id, e)}
                        className="rounded p-0.5 text-slate-400 hover:text-red-300"
                        title="Delete chat"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                );
              };

              return (
                <div className="space-y-3">
                  {pinned.length > 0 && (
                    <div>
                      <div className="px-1.5 pb-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                        Pinned
                      </div>
                      <div className="flex flex-col gap-1">
                        {pinned.map(renderChatRow)}
                      </div>
                    </div>
                  )}
                  {recent.length > 0 && (
                    <div>
                      <div className="px-1.5 pb-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                        {activeProjectId ? "Project Chats" : "Recent"}
                      </div>
                      <div className="flex flex-col gap-1">
                        {recent.map(renderChatRow)}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Account & Logout Footer */}
          <div className="border-t border-white/10 p-3">
            <button
              type="button"
              onClick={() => setAccountOpen(true)}
              className="flex w-full items-center gap-2.5 rounded-2xl p-1.5 text-left transition hover:bg-white/10"
            >
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-slate-900">
                {userInitial}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-white">
                  Account
                </p>
                <p className="truncate text-[10px] text-slate-400">
                  {user.email}
                </p>
              </div>
              <span className="text-xs text-slate-400">›</span>
            </button>
            <button
              type="button"
              onClick={signOut}
              className="mt-2 w-full rounded-xl border border-white/10 bg-white/5 py-1.5 text-xs text-slate-300 transition hover:bg-white/15 hover:text-white"
            >
              Logout
            </button>
          </div>
        </aside>
      )}

      {/* Account Modal */}
      {accountOpen && user && (
        <div
          onClick={() => setAccountOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#121822]/95 p-6 text-slate-100 shadow-2xl backdrop-blur-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="text-sm font-semibold text-white">Account</h2>
              <button
                type="button"
                onClick={() => setAccountOpen(false)}
                className="text-xs text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-base font-bold text-slate-900">
                {userInitial}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-white">
                  {user.email}
                </p>
                <p className="text-[11px] text-emerald-400">
                  Authorized Team Member
                </p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2 text-center">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <div className="text-lg font-semibold text-white">
                  {chats.length}
                </div>
                <div className="text-[11px] text-slate-400">Private Chats</div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <div className="text-lg font-semibold text-white">
                  {projects.length}
                </div>
                <div className="text-[11px] text-slate-400">Projects</div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setAccountOpen(false);
                signOut();
              }}
              className="mt-5 w-full rounded-2xl bg-white py-2.5 text-xs font-semibold text-slate-900 transition hover:bg-slate-200"
            >
              Logout
            </button>
          </div>
        </div>
      )}

      {/* Main Centered Stage */}
      <div className="relative flex min-w-0 flex-1 flex-col items-center px-4 py-4 md:py-6">
        {/* Top Floating Pill Header */}
        <div className="mb-4 flex w-full max-w-2xl items-center justify-between">
          <div className="flex items-center gap-2">
            {HAS_SUPABASE && user && (
              <button
                type="button"
                onClick={() => setSidebarOpen((v) => !v)}
                className="rounded-full border border-white/20 bg-[#1b232c]/80 px-3 py-1.5 text-xs text-white shadow-lg backdrop-blur-xl transition hover:border-white/40 hover:bg-[#1b232c]"
                title="Toggle chat menu"
              >
                ☰
              </button>
            )}
            <div className="flex items-center gap-2 rounded-full border border-white/20 bg-[#1b232c]/85 px-3.5 py-1.5 shadow-lg backdrop-blur-xl">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[10px] font-bold text-slate-900">
                AI
              </span>
              <span className="text-xs font-semibold text-white">
                YSL AI
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCardsFocused((v) => !v)}
              className="rounded-full border border-white/20 bg-[#1b232c]/85 px-3.5 py-1.5 text-[11px] font-medium text-slate-100 shadow-lg backdrop-blur-xl transition hover:border-white/40 hover:bg-[#1b232c]"
            >
              {cardsFocused ? "Hide Models" : "Switch Model"}
            </button>
            {HAS_SUPABASE && user && (
              <button
                type="button"
                onClick={() => setAccountOpen(true)}
                className="rounded-full border border-white/20 bg-[#1b232c]/85 px-3 py-1.5 text-[11px] font-medium text-slate-100 shadow-lg backdrop-blur-xl transition hover:border-white/40 hover:bg-[#1b232c]"
              >
                Account
              </button>
            )}
          </div>
        </div>

        {/* Centered Stage Wrapper */}
        <div
          className={`flex w-full max-w-2xl flex-1 flex-col items-center transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            messages.length === 0 ? "justify-center pb-12" : "justify-start"
          }`}
        >
          {/* Floating 3D Model Cards (smoothly pop up on Switch Model, collapse & blur away when selected) */}
          <div
            className={`w-full overflow-hidden transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              cardsFocused
                ? "mb-6 max-h-[360px] translate-y-0 scale-100 opacity-100 blur-0"
                : "pointer-events-none mb-0 max-h-0 -translate-y-6 scale-90 opacity-0 blur-[4px]"
            }`}
          >
            <div className="flex items-center justify-center gap-5 py-3">
              {MODELS.map((m, idx) => {
                const isSelected = model === m.id;
                const tilt = idx === 0 ? "-rotate-3" : "rotate-3";
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setModel(m.id);
                      setCardsFocused(false);
                    }}
                    className={`group relative w-44 overflow-hidden rounded-2xl border bg-[#121923] text-left shadow-2xl transition-all duration-300 sm:w-48 ${tilt} ${
                      isSelected
                        ? "border-sky-300/70 ring-2 ring-sky-400/40"
                        : "border-white/15 hover:border-white/40"
                    } ${
                      cardsFocused
                        ? "hover:-translate-y-2 hover:rotate-0 hover:scale-105"
                        : ""
                    }`}
                  >
                    <div className="relative h-44 w-full overflow-hidden sm:h-48">
                      <img
                        src={m.image}
                        alt={m.label}
                        className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#121923] via-[#121923]/70 to-transparent" />
                    </div>
                    <div className="px-3.5 pb-3.5 pt-1">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-white">
                          {m.label}
                        </span>
                        {isSelected && (
                          <span className="h-2 w-2 rounded-full bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.9)]" />
                        )}
                      </div>
                      {m.subtitle && (
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {m.subtitle}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Chat Stage (glides up to center when cards are closed, glides down when Switch Model is clicked) */}
          <div
            className={`flex w-full flex-col items-center transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              cardsFocused ? "translate-y-3" : "translate-y-0"
            }`}
          >
            {/* Starter Suggestion Pills (when empty & model selected) */}
            {messages.length === 0 && (
              <div
                className={`mb-3 flex w-full flex-wrap justify-center gap-2 transition-all duration-500 ${
                  cardsFocused
                    ? "opacity-55"
                    : "opacity-100"
                }`}
              >
                {STARTERS.map((prompt) => (
                  <button
                    key={prompt}
                    onClick={() => {
                      setCardsFocused(false);
                      sendMessage(prompt);
                    }}
                    className="rounded-full border border-white/20 bg-[#1b232c]/75 px-3.5 py-1.5 text-xs text-slate-100 shadow-md backdrop-blur-xl transition hover:bg-[#1b232c]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {/* Top Floating Card: Dark Frosted Prompt Box */}
            <div className="relative z-10 w-full rounded-3xl border border-white/10 bg-[#121822]/85 p-2 shadow-2xl backdrop-blur-2xl">
          <div className="rounded-2xl border border-white/10 bg-[#0b0f17]/95 p-3 text-slate-100 shadow-inner">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              onKeyDown={handleKeyDown}
              placeholder="Ask anything..."
              className="max-h-36 min-h-[52px] w-full resize-none bg-transparent px-1 text-sm text-slate-100 placeholder-slate-500 outline-none"
            />
            <div className="mt-1 flex items-center justify-between">
              {/* Static Active Model Indicator */}
              <div className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-slate-200">
                {model === "kaggle-gpu" && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      kaggleStatus === "online"
                        ? "bg-emerald-400"
                        : "bg-amber-400"
                    }`}
                  />
                )}
                <span>{activeModel.label}</span>
              </div>

              <button
                onClick={() => sendMessage()}
                disabled={isLoading || !input.trim()}
                title="Send message"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-sm font-bold text-slate-950 shadow-sm transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-30"
              >
                {isLoading ? "…" : "↑"}
              </button>
            </div>
          </div>

          {/* Tray Footer (shown for Kaggle GPU status) */}
          {model === "kaggle-gpu" && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 pt-2 pb-1 text-xs text-slate-300">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white">
                  {activeModel.label}
                </span>
                <span className="flex items-center gap-1.5 text-[11px]">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      kaggleStatus === "online"
                        ? "bg-emerald-400"
                        : kaggleStatus === "checking"
                        ? "animate-pulse bg-slate-300"
                        : "bg-amber-400"
                    }`}
                  />
                  {kaggleStatus === "checking"
                    ? "Checking server..."
                    : kaggleStatus === "online"
                    ? `Server online${kaggleModelName ? ` · ${kaggleModelName}` : ""}`
                    : "Server is offline"}
                </span>
              </div>

              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => checkKaggleStatus()}
                  className="rounded-full bg-white/10 px-2.5 py-0.5 text-slate-200 transition hover:bg-white/20"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => setShowUrlInput((v) => !v)}
                  className="text-slate-300 hover:text-white"
                >
                  {showUrlInput ? "Hide URL" : "Custom URL"}
                </button>
              </div>
            </div>
          )}

          {model === "kaggle-gpu" && showUrlInput && (
            <div className="flex items-center gap-2 px-2 pt-1.5 pb-1 text-xs">
              <input
                type="url"
                value={kaggleUrl}
                onChange={(e) => {
                  setKaggleUrl(e.target.value);
                  localStorage.setItem("ysl_kaggle_url", e.target.value);
                }}
                placeholder="Optional: paste https://... URL"
                className="flex-1 rounded-xl border border-white/15 bg-slate-950/60 px-3 py-1.5 text-xs text-white placeholder-slate-400 outline-none focus:border-white/40"
              />
              <button
                type="button"
                onClick={() => checkKaggleStatus(kaggleUrl)}
                className="rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-100"
              >
                Connect
              </button>
            </div>
          )}
        </div>

        {/* Bottom Floating Dark Frosted Response Card */}
        {(messages.length > 0 || error) && (
          <div className="mt-3 flex w-full max-w-2xl flex-1 flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#1b232c]/90 p-5 text-slate-100 shadow-2xl backdrop-blur-2xl">
            <div ref={bottomRef} />
            <div className="flex-1 space-y-6 overflow-y-auto pr-1">
              {(() => {
                const turns: {
                  user?: Message;
                  assistant?: Message;
                  idx: number;
                }[] = [];
                for (let i = 0; i < messages.length; i++) {
                  const m = messages[i];
                  if (m.role === "user") {
                    const next = messages[i + 1];
                    if (next && next.role === "assistant") {
                      turns.push({ user: m, assistant: next, idx: i + 1 });
                      i++;
                    } else {
                      turns.push({ user: m, idx: i });
                    }
                  } else {
                    turns.push({ assistant: m, idx: i });
                  }
                }
                return turns.reverse().map((turn) => (
                  <div
                    key={turn.idx}
                    className="space-y-3 border-b border-white/10 pb-5 last:border-b-0 last:pb-0"
                  >
                    {turn.user && (
                      <div className="border-b border-white/10 pb-3">
                        <div className="text-base font-medium text-white">
                          {turn.user.content}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-medium text-slate-200">
                            {activeModel.label}
                          </span>
                        </div>
                      </div>
                    )}

                    {turn.assistant && (
                      <div className="group space-y-2">
                        <div className="text-sm leading-relaxed whitespace-pre-wrap text-slate-200">
                          {turn.assistant.content || (
                            <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-300" />
                              Thinking...
                            </span>
                          )}
                        </div>
                        {turn.assistant.content && (
                          <div className="flex items-center gap-3 pt-1">
                            <button
                              type="button"
                              onClick={() =>
                                copyMessage(turn.assistant!.content, turn.idx)
                              }
                              className="text-[11px] text-slate-400 transition hover:text-white"
                            >
                              {copiedIndex === turn.idx ? "Copied ✓" : "Copy"}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ));
              })()}
            </div>

            {error && (
              <div className="mt-3 rounded-2xl border border-red-400/30 bg-red-950/60 px-4 py-2.5 text-xs text-red-200">
                <strong>Error:</strong> {error}
              </div>
            )}
          </div>
        )}
          </div>
        </div>
      </div>
    </div>
  );
}
