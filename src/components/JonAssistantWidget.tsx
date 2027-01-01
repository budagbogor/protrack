import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Database,
  KeyRound,
  Loader2,
  Maximize2,
  Minimize2,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import type { PublicAiConfigStatus } from "./AiProviderModal";
import type { AppSessionUser, ProjectWorkspace } from "../types/actionPlan";

interface JonStats {
  source: "neon_db" | "client_fallback" | "merged";
  totalProjects: number;
  totalTasks: number;
  overdueTasks: number;
  pendingApprovals: number;
  activeInterventions: number;
  bottleneckCount: number;
  totalUsers: number;
}

interface JonMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode?: "ai" | "fallback";
  providerLabel?: string;
  model?: string;
  stats?: JonStats;
  timestamp: string;
}

interface JonAssistantWidgetProps {
  currentUser: AppSessionUser;
  projects: ProjectWorkspace[];
  activeProjectId: string;
  aiConfigStatus: PublicAiConfigStatus | null;
  onOpenAiSettings?: () => void;
}

const QUICK_PROMPTS = [
  "Ringkas kondisi proyek, progres berbobot & capaian KPI saat ini",
  "Tugas mana yang terlambat atau menjadi bottleneck lintas divisi?",
  "Cek rencana yang menunggu review & intervensi aktif saat ini",
  "Analisa jalur kritis & rekomendasi percepatan ala MS Project / PMBOK",
  "Siapa PIC yang overload & bagaimana saran realokasi beban kerjanya?",
];

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[11px] text-slate-800"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function JonMarkdown({ content }: { content: string }) {
  const lines = content.split("\n");
  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-slate-700 break-words">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        if (trimmed.startsWith("### ")) {
          return (
            <h4 key={i} className="text-xs font-bold text-slate-900 pt-1">
              {renderInlineMarkdown(trimmed.slice(4))}
            </h4>
          );
        }
        if (trimmed.startsWith("## ")) {
          return (
            <h3 key={i} className="text-[13px] font-bold text-slate-900 pt-1">
              {renderInlineMarkdown(trimmed.slice(3))}
            </h3>
          );
        }
        if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span className="w-1.5 h-1.5 rounded-full bg-lime-500 mt-1.5 shrink-0" />
              <span>{renderInlineMarkdown(trimmed.slice(2))}</span>
            </div>
          );
        }
        const numMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span className="font-mono font-bold text-blue-700 shrink-0">
                {numMatch[1]}.
              </span>
              <span>{renderInlineMarkdown(numMatch[2])}</span>
            </div>
          );
        }
        return <p key={i}>{renderInlineMarkdown(trimmed)}</p>;
      })}
    </div>
  );
}

export function JonAssistantWidget({
  currentUser,
  projects,
  activeProjectId,
  aiConfigStatus,
  onOpenAiSettings,
}: JonAssistantWidgetProps) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [scope, setScope] = useState<"active" | "all">(
    activeProjectId ? "active" : "all"
  );
  const [messages, setMessages] = useState<JonMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, sending]);

  const sendQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || sending) return;

    setErrorMsg(null);
    const nowTime = new Date().toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });
    const userMsg: JonMessage = {
      id: `jm-u-${Date.now()}`,
      role: "user",
      content: question,
      timestamp: nowTime,
    };

    const nextHistory = [...messages, userMsg].slice(-12).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setSending(true);

    try {
      const res = await fetch("/api/ai/jon-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: question,
          history: nextHistory.slice(0, -1),
          scope: activeProjectId ? scope : "all",
          activeProjectId: activeProjectId || undefined,
          clientProjects: projects,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.reply) {
        throw new Error(data?.error || "Jon gagal memproses pertanyaan.");
      }
      const replyMsg: JonMessage = {
        id: `jm-a-${Date.now()}`,
        role: "assistant",
        content: String(data.reply),
        mode: data.mode === "fallback" ? "fallback" : "ai",
        providerLabel: data.providerLabel,
        model: data.model,
        stats: data.stats as JonStats | undefined,
        timestamp: new Date().toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      };
      setMessages((prev) => [...prev, replyMsg]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Tidak dapat menghubungi server."
      );
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendQuestion(input);
    }
  };

  const handleCopy = (msg: JonMessage) => {
    void navigator.clipboard?.writeText(msg.content);
    setCopiedId(msg.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Buka Jon AI Assistant"
        className="no-print fixed bottom-5 right-5 z-40 group inline-flex items-center gap-2.5 pl-1.5 pr-4 py-1.5 rounded-full bg-slate-950 text-white shadow-xl shadow-slate-900/25 border border-slate-800 hover:bg-slate-900 hover:scale-[1.03] active:scale-[0.99] transition-all cursor-pointer"
      >
        <span className="relative w-10 h-10 rounded-full bg-white flex items-center justify-center overflow-hidden ring-2 ring-lime-400/80 shrink-0">
          <img
            src="/jon-avatar.png"
            alt="Jon AI Assistant"
            className="w-full h-full object-cover scale-105"
          />
          <span
            className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-white ${
              aiConfigStatus?.configured ? "bg-lime-400" : "bg-amber-400"
            }`}
          />
        </span>
        <span className="text-left leading-tight">
          <span className="block text-xs font-bold tracking-tight flex items-center gap-1">
            Tanya Jon
            <Sparkles className="w-3 h-3 text-lime-400" aria-hidden="true" />
          </span>
          <span className="block text-[10px] text-slate-300 font-medium">
            Pakar Proyek AI
          </span>
        </span>
      </button>
    );
  }

  return (
    <section
      aria-label="Jon AI Project Assistant"
      className={`no-print fixed bottom-4 right-4 z-50 flex flex-col bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden transition-all h-[min(680px,calc(100vh-3rem))] ${
        expanded ? "w-[calc(100vw-2rem)] sm:w-[680px]" : "w-[calc(100vw-2rem)] sm:w-[440px]"
      }`}
    >
      {/* Header */}
      <div className="bg-slate-950 text-white px-4 py-3 flex items-center justify-between gap-2 shrink-0 border-b border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="relative w-10 h-10 rounded-full bg-white overflow-hidden ring-2 ring-lime-400/80 shrink-0">
            <img
              src="/jon-avatar.png"
              alt="Jon AI Assistant"
              className="w-full h-full object-cover scale-105"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-display text-sm font-bold tracking-tight">Jon</span>
              <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide rounded-full bg-lime-400/20 text-lime-300 border border-lime-400/40 whitespace-nowrap">
                Pakar 10+ Thn
              </span>
            </div>
            <p className="text-[10px] text-slate-300 truncate">
              PMBOK · MS Project · Live Neon DB
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? "Kecilkan panel" : "Perlebar panel"}
            aria-label={expanded ? "Kecilkan panel" : "Perlebar panel"}
            className="hidden sm:inline-flex p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
          >
            {expanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setMessages([]);
              setErrorMsg(null);
            }}
            title="Mulai percakapan baru"
            aria-label="Reset percakapan"
            className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            title="Tutup Jon"
            aria-label="Tutup Jon"
            className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scope & AI Connection Strip */}
      <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
        <div className="inline-flex items-center p-0.5 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            disabled={!activeProjectId}
            onClick={() => setScope("active")}
            className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer disabled:opacity-40 ${
              scope === "active" && activeProjectId
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Proyek Aktif
          </button>
          <button
            type="button"
            onClick={() => setScope("all")}
            className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
              scope === "all" || !activeProjectId
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Semua Proyek (DB)
          </button>
        </div>

        <div className="flex items-center gap-1.5 min-w-0">
          {aiConfigStatus?.configured ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium truncate max-w-[190px]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              <span className="truncate">
                {aiConfigStatus.providerLabel} · {aiConfigStatus.model}
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-amber-800">
              <KeyRound className="w-3 h-3 shrink-0" />
              <span>AI belum aktif</span>
              {onOpenAiSettings && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenAiSettings();
                  }}
                  className="font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  Atur
                </button>
              )}
            </span>
          )}
        </div>
      </div>

      {/* Chat Body */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-4 py-4 space-y-4 bg-[#f5f7fb]"
      >
        {messages.length === 0 ? (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-xs flex items-start gap-3">
              <img
                src="/jon-avatar.png"
                alt="Jon"
                className="w-12 h-12 rounded-full object-cover bg-slate-50 border border-slate-200 shrink-0"
              />
              <div className="space-y-1 text-xs">
                <div className="font-bold text-slate-900">
                  Halo, {currentUser.name}! Saya Jon 👋
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Saya asisten AI pakar manajemen proyek (pengalaman 10+ tahun: <strong>PMBOK</strong>, <strong>Microsoft Project</strong>, Primavera, Jira, Asana). Saya membaca langsung seluruh aktivitas, Predecessor, KPI, bottleneck, review, dan log di <strong>Neon DB</strong> Anda.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-1">
                Pertanyaan Cepat
              </div>
              <div className="space-y-1.5">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void sendQuestion(q)}
                    className="w-full text-left px-3.5 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200/90 hover:border-blue-400 hover:text-blue-700 rounded-xl transition-colors cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-2.5 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              {msg.role === "assistant" && (
                <img
                  src="/jon-avatar.png"
                  alt="Jon"
                  className="w-7 h-7 rounded-full object-cover bg-white border border-slate-200 shrink-0 mt-0.5"
                />
              )}
              <div
                className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 space-y-2 ${
                  msg.role === "user"
                    ? "bg-slate-900 text-white text-xs leading-relaxed rounded-tr-sm"
                    : "bg-white border border-slate-200/90 shadow-xs rounded-tl-sm"
                }`}
              >
                {msg.role === "user" ? (
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                ) : (
                  <>
                    <JonMarkdown content={msg.content} />
                    <div className="pt-1.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
                      <span className="inline-flex items-center gap-1 min-w-0 truncate">
                        <Database className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate">
                          {msg.stats
                            ? `${msg.stats.source === "client_fallback" ? "Workspace" : "Neon DB"} · ${msg.stats.totalProjects} proyek · ${msg.stats.totalTasks} tugas`
                            : "Live Context"}
                          {msg.mode === "fallback" ? " (Fallback)" : msg.model ? ` · ${msg.model}` : ""}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(msg)}
                        className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 cursor-pointer shrink-0"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span>Tersalin</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Salin</span>
                          </>
                        )}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          ))
        )}

        {sending && (
          <div className="flex items-start gap-2.5">
            <img
              src="/jon-avatar.png"
              alt="Jon"
              className="w-7 h-7 rounded-full object-cover bg-white border border-slate-200 shrink-0"
            />
            <div className="px-3.5 py-2.5 rounded-2xl rounded-tl-sm bg-white border border-slate-200 text-xs text-slate-600 inline-flex items-center gap-2 shadow-xs">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
              <span>Jon sedang membaca database &amp; menganalisa...</span>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Input Footer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendQuestion(input);
        }}
        className="p-3 bg-white border-t border-slate-200 shrink-0"
      >
        <div className="flex items-end gap-2">
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Tanyakan apa saja ke Jon tentang proyek Anda..."
            className="flex-1 resize-none max-h-28 px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-blue-600"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label="Kirim pertanyaan ke Jon"
            className="h-9 w-9 inline-flex items-center justify-center rounded-xl bg-slate-950 text-lime-400 hover:bg-slate-800 disabled:opacity-40 cursor-pointer shrink-0 transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
        <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400 px-0.5">
          <span>Enter kirim · Shift+Enter baris baru</span>
          <span>Terintegrasi API Key AI Global</span>
        </div>
      </form>
    </section>
  );
}
